/// <reference types="jest" />
import type { SyncedData } from '../backend/types';
import { decideSync, hashSyncedData } from '../sync';

const base = { localHash: 'aaa', syncedVersion: 3, syncedHash: 'aaa', localIsEmpty: false };

describe('decideSync', () => {
  it('saves when the account has nothing yet', () => {
    expect(decideSync({ ...base, syncedVersion: null, syncedHash: null, remote: null })).toBe('push');
  });

  it('does nothing when both sides already match', () => {
    expect(decideSync({ ...base, remote: { version: 3, hash: 'aaa' } })).toBe('none');
  });

  it('remembers the version when the account already holds the same data', () => {
    expect(decideSync({ ...base, syncedVersion: null, remote: { version: 7, hash: 'aaa' } })).toBe('adopt');
  });

  it('saves changes made only on this device', () => {
    expect(decideSync({ ...base, localHash: 'bbb', remote: { version: 3, hash: 'aaa' } })).toBe('push');
  });

  it('loads changes made only on another device', () => {
    expect(decideSync({ ...base, remote: { version: 4, hash: 'ccc' } })).toBe('pull');
  });

  it('asks when both sides changed', () => {
    expect(decideSync({ ...base, localHash: 'bbb', remote: { version: 4, hash: 'ccc' } })).toBe('conflict');
  });

  it('lets a new, empty device take the account list, but asks before replacing a filled one', () => {
    const fresh = { localHash: 'empty', syncedVersion: null, syncedHash: null, remote: { version: 2, hash: 'ccc' } };
    expect(decideSync({ ...fresh, localIsEmpty: true })).toBe('pull');
    expect(decideSync({ ...fresh, localIsEmpty: false })).toBe('conflict');
  });
});

describe('hashSyncedData', () => {
  const data: SyncedData = {
    subscriptions: [],
    homeCurrency: 'PHP',
    paymentMethods: ['GCash', 'Visa'],
  };

  it('ignores key order and undefined fields', () => {
    const reordered = { paymentMethods: ['GCash', 'Visa'], homeCurrency: 'PHP', subscriptions: [] } as SyncedData;
    expect(hashSyncedData(reordered)).toBe(hashSyncedData(data));
    expect(hashSyncedData({ ...data, extra: undefined } as SyncedData)).toBe(hashSyncedData(data));
  });

  it('changes when the data changes', () => {
    expect(hashSyncedData({ ...data, paymentMethods: ['Visa', 'GCash'] })).not.toBe(hashSyncedData(data));
    expect(hashSyncedData(data)).toMatch(/^[0-9a-f]{16}$/);
  });
});
