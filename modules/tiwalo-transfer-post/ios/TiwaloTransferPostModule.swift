import ExpoModulesCore
import Foundation

public final class TiwaloTransferPostModule: Module {
  public func definition() -> ModuleDefinition {
    Name("TiwaloTransferPost")

    Class("TransferCall", TransferCall.self) {
      Constructor { TransferCall() }
      AsyncFunction("post") { (call: TransferCall, url: String, token: String, key: String, body: String, promise: Promise) in
        call.post(url: url, token: token, key: key, body: body, promise: promise)
      }
      Function("cancel") { (call: TransferCall) in call.cancel() }
    }
  }
}

private final class TransferCall: SharedObject {
  private let lock = NSLock()
  private var used = false
  private var session: URLSession?

  func post(url: String, token: String, key: String, body: String, promise: Promise) {
    lock.lock()
    defer { lock.unlock() }
    guard !used, let destination = URLComponents(string: url),
      destination.scheme == "https", destination.host != nil, destination.user == nil, destination.password == nil,
      destination.percentEncodedPath == "/api/v1/transfers", destination.query == nil, destination.fragment == nil,
      let endpoint = destination.url else {
      promise.reject("ERR_TRANSFER_POST", "Transfer response unavailable")
      return
    }
    used = true

    let config = URLSessionConfiguration.ephemeral
    config.waitsForConnectivity = false
    config.urlCache = nil
    config.httpCookieStorage = nil
    config.httpShouldSetCookies = false
    config.urlCredentialStorage = nil
    config.timeoutIntervalForRequest = 15
    config.timeoutIntervalForResource = 15
    let bytes = Data(body.utf8)
    var request = URLRequest(url: endpoint, cachePolicy: .reloadIgnoringLocalCacheData)
    request.httpMethod = "POST"
    request.setValue("application/json", forHTTPHeaderField: "Content-Type")
    request.setValue("application/json, application/problem+json", forHTTPHeaderField: "Accept")
    request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
    request.setValue("no-store", forHTTPHeaderField: "Cache-Control")
    request.setValue(key, forHTTPHeaderField: "Idempotency-Key")
    request.setValue(String(bytes.count), forHTTPHeaderField: "Content-Length")

    // A nil delegate queue gives this dedicated session a serial delegate queue.
    let session = URLSession(configuration: config, delegate: OneShotResponse(body: bytes, promise: promise), delegateQueue: nil)
    self.session = session
    session.uploadTask(withStreamedRequest: request).resume()
  }

  func cancel() {
    lock.lock()
    defer { lock.unlock() }
    used = true
    session?.invalidateAndCancel()
    session = nil
  }
}

private final class OneShotResponse: NSObject, URLSessionDataDelegate, @unchecked Sendable {
  private var body: Data?
  private var received = Data()
  private let promise: Promise

  init(body: Data, promise: Promise) {
    self.body = body
    self.promise = promise
  }

  func urlSession(_ session: URLSession, task: URLSessionTask, needNewBodyStream completion: @escaping (InputStream?) -> Void) {
    let initialBody = body
    body = nil
    completion(initialBody.map { InputStream(data: $0) })
  }

  func urlSession(_ session: URLSession, task: URLSessionTask, needNewBodyStreamFrom offset: Int64,
                  completionHandler: @escaping (InputStream?) -> Void) {
    completionHandler(nil)
  }

  func urlSession(_ session: URLSession, task: URLSessionTask, willPerformHTTPRedirection response: HTTPURLResponse,
                  newRequest request: URLRequest, completionHandler: @escaping (URLRequest?) -> Void) {
    completionHandler(nil)
  }

  func urlSession(_ session: URLSession, task: URLSessionTask, didReceive challenge: URLAuthenticationChallenge,
                  completionHandler: @escaping (URLSession.AuthChallengeDisposition, URLCredential?) -> Void) {
    let trust = challenge.protectionSpace.authenticationMethod == NSURLAuthenticationMethodServerTrust
    completionHandler(trust ? .performDefaultHandling : .cancelAuthenticationChallenge, nil)
  }

  func urlSession(_ session: URLSession, dataTask: URLSessionDataTask, didReceive data: Data) {
    guard data.count <= 65_536 - received.count else { dataTask.cancel(); return }
    received.append(data)
  }

  func urlSession(_ session: URLSession, task: URLSessionTask, didCompleteWithError error: Error?) {
    defer { session.finishTasksAndInvalidate() }
    guard error == nil, let response = task.response as? HTTPURLResponse,
      let responseBody = String(data: received, encoding: .utf8) else {
      promise.reject("ERR_TRANSFER_POST", "Transfer response unavailable")
      return
    }
    var result: [String: Any] = ["status": response.statusCode, "body": responseBody]
    result["contentType"] = response.value(forHTTPHeaderField: "Content-Type")
    result["location"] = response.value(forHTTPHeaderField: "Location")
    promise.resolve(result)
  }
}
