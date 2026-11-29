package com.tiwalo.transferpost

import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.sharedobjects.SharedObject
import java.io.IOException
import java.nio.ByteBuffer
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean
import okhttp3.Call
import okhttp3.Callback
import okhttp3.HttpUrl.Companion.toHttpUrlOrNull
import okhttp3.MediaType
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody
import okhttp3.Response
import okio.BufferedSink

private const val MAX_RESPONSE_BYTES = 65536L

class TiwaloTransferPostModule : Module() {
  private val client = OkHttpClient.Builder()
    .retryOnConnectionFailure(false)
    .followRedirects(false)
    .followSslRedirects(false)
    .callTimeout(15, TimeUnit.SECONDS)
    .build()

  override fun definition() = ModuleDefinition {
    Name("TiwaloTransferPost")

    Class("TransferCall", TransferCall::class) {
      Constructor { -> TransferCall(client) }
      AsyncFunction("post") { call: TransferCall, url: String, token: String, key: String, body: String, promise: Promise ->
        call.post(url, token, key, body, promise)
      }
      Function("cancel") { call: TransferCall -> call.cancel() }
    }

    OnDestroy { client.dispatcher.cancelAll() }
  }
}

private class TransferCall(private val client: OkHttpClient) : SharedObject() {
  private var used = false
  private var call: Call? = null

  @Synchronized
  fun post(url: String, token: String, key: String, body: String, promise: Promise) {
    val destination = url.toHttpUrlOrNull()
    if (used || destination == null || !destination.isHttps || destination.encodedPath != "/api/v1/transfers" ||
      destination.query != null || destination.fragment != null || destination.username.isNotEmpty() ||
      destination.password.isNotEmpty()) {
      reject(promise)
      return
    }
    used = true

    val bytes = body.toByteArray(Charsets.UTF_8)
    val requestBody = object : RequestBody() {
      private val written = AtomicBoolean(false)
      override fun isOneShot() = true
      override fun contentType(): MediaType = "application/json".toMediaType()
      override fun contentLength(): Long = bytes.size.toLong()
      override fun writeTo(sink: BufferedSink) {
        if (!written.compareAndSet(false, true)) throw IOException("Transfer body already sent")
        sink.write(bytes)
      }
    }
    val request = Request.Builder().url(destination).post(requestBody)
      .header("Accept", "application/json, application/problem+json")
      .header("Authorization", "Bearer $token")
      .header("Cache-Control", "no-store")
      .header("Idempotency-Key", key)
      .build()
    call = client.newCall(request).also {
      it.enqueue(object : Callback {
        override fun onFailure(call: Call, e: IOException) = reject(promise)

        override fun onResponse(call: Call, response: Response) {
          response.use {
            try {
              val source = response.body?.source()
              if (source?.request(MAX_RESPONSE_BYTES + 1) == true) {
                reject(promise)
                return
              }
              val body = source?.let { Charsets.UTF_8.newDecoder().decode(ByteBuffer.wrap(it.readByteArray())).toString() }
              promise.resolve(mapOf(
                "status" to response.code,
                "contentType" to response.headers("Content-Type").singleOrNull(),
                "location" to response.headers("Location").takeIf { it.isNotEmpty() }?.joinToString(","),
                "body" to (body ?: "")
              ))
            } catch (_: IOException) {
              reject(promise)
            }
          }
        }
      })
    }
  }

  @Synchronized
  fun cancel() {
    used = true
    call?.cancel()
    call = null
  }

  private fun reject(promise: Promise) {
    promise.reject("ERR_TRANSFER_POST", "Transfer response unavailable", null)
  }
}
