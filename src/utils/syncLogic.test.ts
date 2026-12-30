import test from 'node:test';
import assert from 'node:assert/strict';
import { deduplicateQueue, generateClientTxId, hasVersionConflict } from './syncLogic';
import type { OfflineQueueItem } from '../types';

function makeItem(overrides: Partial<OfflineQueueItem>): OfflineQueueItem {
  return {
    clientTxId: 'tx-1',
    entityType: 'academicYear',
    operation: 'update',
    schoolId: 'sdn-3-genteng-wetan',
    documentId: 'ta-2025-2026',
    payload: { notes: 'Awal' },
    status: 'pending',
    createdAtIso: '2026-01-01T00:00:00.000Z',
    retries: 0,
    ...overrides,
  };
}

test('generateClientTxId generates unique UUID-like strings', () => {
  const a = generateClientTxId();
  const b = generateClientTxId();
  assert.notEqual(a, b);
  assert.ok(a.length >= 32);
});

test('deduplicateQueue ignores identical clientTxId', () => {
  const first = makeItem({ clientTxId: 'tx-same' });
  const result = deduplicateQueue([first], first);
  assert.equal(result.length, 1);
});

test('deduplicateQueue merges consecutive pending updates for the same document', () => {
  const first = makeItem({ clientTxId: 'tx-1', payload: { notes: 'Satu', activeSemester: 'ganjil' } });
  const second = makeItem({ clientTxId: 'tx-2', payload: { notes: 'Dua' }, createdAtIso: '2026-01-02T00:00:00.000Z' });
  const result = deduplicateQueue([first], second);
  assert.equal(result.length, 1);
  assert.equal(result[0].payload.notes, 'Dua');
  assert.equal(result[0].payload.activeSemester, 'ganjil');
});

test('hasVersionConflict flags newer remote timestamps', () => {
  assert.equal(hasVersionConflict(2000, 1000), true);
  assert.equal(hasVersionConflict(1000, 1000), false);
  assert.equal(hasVersionConflict(900, 1000), false);
  assert.equal(hasVersionConflict(null, 1000), false);
});

test('deduplicateQueue prevents duplicate pending tahfidzRecord creates', () => {
  const first = makeItem({
    clientTxId: 'tx-thf-1',
    entityType: 'tahfidzRecord',
    operation: 'create',
    documentId: 'thf-1',
    payload: {
      input: {
        studentId: 's1',
        date: '2026-12-27',
        entryType: 'setoran',
        surahNumber: 112,
        startVerse: 1,
        endVerse: 4,
      },
    },
  });
  const duplicate = makeItem({
    clientTxId: 'tx-thf-2',
    entityType: 'tahfidzRecord',
    operation: 'create',
    documentId: 'thf-2',
    payload: {
      input: {
        studentId: 's1',
        date: '2026-12-27',
        entryType: 'setoran',
        surahNumber: 112,
        startVerse: 1,
        endVerse: 4,
      },
    },
  });
  const differentVerse = makeItem({
    clientTxId: 'tx-thf-3',
    entityType: 'tahfidzRecord',
    operation: 'create',
    documentId: 'thf-3',
    payload: {
      input: {
        studentId: 's1',
        date: '2026-12-27',
        entryType: 'setoran',
        surahNumber: 113,
        startVerse: 1,
        endVerse: 5,
      },
    },
  });
  assert.equal(deduplicateQueue([first], duplicate).length, 1);
  assert.equal(deduplicateQueue([first], differentVerse).length, 2);
});
