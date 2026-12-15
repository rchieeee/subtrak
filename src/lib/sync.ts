import type { ListMeta, SyncedData } from './backend/types';

/** JSON with object keys sorted, so the same data always gives the same text. */
function stableStringify(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`;
  if (value && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${stableStringify(v)}`).join(',')}}`;
  }
  return JSON.stringify(value) ?? 'null';
}

/** A short fingerprint of the synced data (FNV-1a, twice, 16 hex characters). */
export function hashSyncedData(data: SyncedData): string {
  const text = stableStringify(data);
  let a = 0x811c9dc5;
  let b = 0x01000193 ^ text.length;
  for (let i = 0; i < text.length; i += 1) {
    const c = text.charCodeAt(i);
    a = Math.imul(a ^ c, 0x01000193) >>> 0;
    b = Math.imul(b ^ c, 0x0100019d) >>> 0;
  }
  return a.toString(16).padStart(8, '0') + b.toString(16).padStart(8, '0');
}

export type SyncAction =
  /** Nothing changed anywhere. */
  | 'none'
  /** Only this device changed: save it to the account. */
  | 'push'
  /** Only the account changed (another device saved): bring it here. */
  | 'pull'
  /** The account already holds exactly this device's data: just remember its version. */
  | 'adopt'
  /** Both changed since they last matched: the person picks which to keep. */
  | 'conflict';

export interface SyncInput {
  localHash: string;
  /** The account version this device last matched, or null if it never has. */
  syncedVersion: number | null;
  /** This device's data at that moment. */
  syncedHash: string | null;
  /** The account's saved list, or null if nothing is saved yet. */
  remote: Pick<ListMeta, 'version' | 'hash'> | null;
  /** This device has no subscriptions yet. */
  localIsEmpty: boolean;
}

/**
 * What to do so this device and the account agree, without ever overwriting
 * changes made on another device unasked.
 */
export function decideSync({
  localHash,
  syncedVersion,
  syncedHash,
  remote,
  localIsEmpty,
}: SyncInput): SyncAction {
  if (!remote) return 'push';
  if (remote.hash === localHash) return remote.version === syncedVersion ? 'none' : 'adopt';
  if (remote.version === syncedVersion) return 'push';
  // The account changed since this device last matched it.
  if (syncedVersion !== null && localHash === syncedHash) return 'pull';
  // A fresh device with nothing on it just takes the account's list.
  if (syncedVersion === null && localIsEmpty) return 'pull';
  return 'conflict';
}
