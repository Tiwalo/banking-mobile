import { isId, isIdempotencyKey, isTransferRequest } from '@/api/generated/validate.cjs';
import { isDeclineCode, type DeclineCode, type TransferRequest } from '@/api/transfer-response';
import { object } from '@/auth/protocol';

export type PendingTransfer = {
  state: 'pending' | 'busy' | 'conflict';
  key: string;
  request: TransferRequest;
  receiptId?: string;
};

export type SettledTransfer =
  | { state: 'posted'; receiptId: string }
  | { state: 'declined'; code: DeclineCode }
  | { state: 'rejected' };

export type TransferRecord = PendingTransfer | SettledTransfer;

type SecureValues = {
  read(key: string): Promise<string | null>;
  write(key: string, value: string): Promise<void>;
  remove(key: string): Promise<void>;
};

export function isPendingTransfer(record: TransferRecord): record is PendingTransfer {
  return 'request' in record;
}

function decode(raw: string, scope: string): { record: TransferRecord; terminalGuard?: string } {
  const parsed: unknown = JSON.parse(raw);
  if (!object(parsed) || parsed.version !== 1 || parsed.scope !== scope || !object(parsed.record)) throw new Error('Invalid transfer recovery data');
  const { state, key, request, receiptId, code } = parsed.record;
  if ((state === 'pending' || state === 'busy' || state === 'conflict') && isIdempotencyKey(key) &&
    isTransferRequest(request) && !/[\uD800-\uDFFF]/u.test(request.recipientReference) &&
    (receiptId === undefined || isId(receiptId))) {
    return { record: { state, key, request, receiptId } };
  }
  const terminalGuard = parsed.terminalGuard;
  if (typeof terminalGuard !== 'string' || !/^[0-9a-f]{64}$/.test(terminalGuard)) throw new Error('Invalid terminal transfer guard');
  if (state === 'posted' && isId(receiptId)) return { record: { state, receiptId }, terminalGuard };
  if (state === 'declined' && typeof code === 'string' && isDeclineCode(code)) return { record: { state, code }, terminalGuard };
  if (state === 'rejected') return { record: { state }, terminalGuard };
  throw new Error('Invalid transfer recovery data');
}

/** Share the queue across admitted sessions, including a quick sign-out and sign-in by the same actor. */
export function createTransferStore(storage: SecureValues, digest: (value: string) => Promise<string>) {
  let tail: Promise<unknown> = Promise.resolve();
  function serialize<T>(work: () => Promise<T>): Promise<T> {
    const task = tail.then(work);
    tail = task.catch(() => {});
    return task;
  }

  return function forActor(binding: string) {
    async function fingerprint(value: string) {
      const result = await digest(value);
      if (!/^[0-9a-f]{64}$/.test(result)) throw new Error('Invalid transfer recovery digest');
      return result;
    }

    async function keys() {
      const scope = await fingerprint(binding);
      return { scope, slot: `tiwalo.transfer.v1.${scope}`, guard: `tiwalo.transfer.guard.v1.${scope}` };
    }

    return {
      load: () => serialize(async () => {
        const { scope, slot, guard } = await keys();
        const armed = await storage.read(guard);
        const raw = await storage.read(slot);
        if (armed !== null && !/^[0-9a-f]{64}$/.test(armed)) throw new Error('Invalid transfer recovery guard');
        if (raw === null) {
          if (armed !== null) throw new Error('Missing armed transfer');
          return null;
        }
        const { record, terminalGuard } = decode(raw, scope);
        if (isPendingTransfer(record)) {
          if (armed !== null && armed !== await fingerprint(record.key)) throw new Error('Mismatched transfer recovery guard');
        } else if (armed !== null) {
          // A previous session persisted a terminal result before it could remove its guard.
          if (armed !== terminalGuard) throw new Error('Mismatched terminal transfer guard');
          await storage.remove(guard);
        }
        return record;
      }),
      arm: (record: PendingTransfer) => serialize(async () => {
        const { scope, slot, guard } = await keys();
        const expected = await fingerprint(record.key);
        const armed = await storage.read(guard);
        if (armed !== null && armed !== expected) throw new Error('An earlier transfer is armed');
        await storage.write(slot, JSON.stringify({ version: 1, scope, record }));
        if (armed === null) await storage.write(guard, expected);
      }),
      settle: (key: string, record: SettledTransfer) => serialize(async () => {
        const { scope, slot, guard } = await keys();
        const terminalGuard = await fingerprint(key);
        const armed = await storage.read(guard);
        if (armed !== null && armed !== terminalGuard) throw new Error('Mismatched transfer recovery guard');
        await storage.write(slot, JSON.stringify({ version: 1, scope, terminalGuard, record }));
        if (armed !== null) await storage.remove(guard);
      }),
    };
  };
}

export type TransferStore = ReturnType<ReturnType<typeof createTransferStore>>;
