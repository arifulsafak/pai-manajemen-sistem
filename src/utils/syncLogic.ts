import type { OfflineQueueItem } from '../types';

/**
 * Generates a unique client transaction ID (UUID v4) for idempotent offline sync.
 */
export function generateClientTxId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  const hex = () => Math.floor((1 + Math.random()) * 0x10000).toString(16).slice(1);
  return `${hex()}${hex()}-${hex()}-4${hex().slice(1)}-${hex()}-${hex()}${hex()}${hex()}`;
}

/**
 * Prevents duplicate transactions from being enqueued in IndexedDB.
 */
export function deduplicateQueue(
  existing: OfflineQueueItem[],
  candidate: OfflineQueueItem
): OfflineQueueItem[] {
  if (existing.some((item) => item.clientTxId === candidate.clientTxId)) {
    return existing;
  }

  // If there is already a pending update for the exact same document,
  // merge payloads cleanly to keep the queue compact and avoid redundant writes.
  if (candidate.operation === 'update') {
    const pendingIdx = existing.findIndex(
      (item) =>
        item.status === 'pending' &&
        item.operation === 'update' &&
        item.entityType === candidate.entityType &&
        item.documentId === candidate.documentId
    );
    if (pendingIdx !== -1) {
      const updated = [...existing];
      updated[pendingIdx] = {
        ...updated[pendingIdx],
        payload: {
          ...updated[pendingIdx].payload,
          ...candidate.payload,
        },
        createdAtIso: candidate.createdAtIso,
      };
      return updated;
    }
  }

  // Prevent queuing duplicate pending tahfidzRecord creates for the exact same deposit
  if (candidate.operation === 'create' && candidate.entityType === 'tahfidzRecord') {
    const cInput = (candidate.payload?.input || candidate.payload) as Record<string, unknown>;
    const dupExists = existing.some((item) => {
      if (
        item.status !== 'pending' ||
        item.operation !== 'create' ||
        item.entityType !== 'tahfidzRecord'
      ) {
        return false;
      }
      if (item.documentId === candidate.documentId) return true;
      const eInput = (item.payload?.input || item.payload) as Record<string, unknown>;
      return (
        Boolean(cInput.studentId) &&
        eInput.studentId === cInput.studentId &&
        eInput.date === cInput.date &&
        eInput.entryType === cInput.entryType &&
        Number(eInput.surahNumber) === Number(cInput.surahNumber) &&
        Number(eInput.startVerse) === Number(cInput.startVerse) &&
        Number(eInput.endVerse) === Number(cInput.endVerse)
      );
    });
    if (dupExists) {
      return existing;
    }
  }

  // Merge consecutive pending attendanceSession or mutabaahRecord creates for the same deterministic ID
  if (
    candidate.operation === 'create' &&
    (candidate.entityType === 'attendanceSession' ||
      candidate.entityType === 'mutabaahRecord')
  ) {
    const pendingIdx = existing.findIndex(
      (item) =>
        item.status === 'pending' &&
        item.operation === 'create' &&
        item.entityType === candidate.entityType &&
        item.documentId === candidate.documentId
    );
    if (pendingIdx !== -1) {
      const updated = [...existing];
      updated[pendingIdx] = {
        ...updated[pendingIdx],
        payload: {
          ...updated[pendingIdx].payload,
          ...candidate.payload,
        },
        createdAtIso: candidate.createdAtIso,
      };
      return updated;
    }
  }

  return [...existing, candidate];
}

/**
 * Detects whether a remote Firestore document was updated more recently
 * than the local snapshot recorded when the offline edit was created.
 */
export function hasVersionConflict(
  remoteUpdatedAtMs: number | null | undefined,
  baseUpdatedAtMs: number | null | undefined
): boolean {
  if (!remoteUpdatedAtMs || !baseUpdatedAtMs) {
    return false;
  }
  return remoteUpdatedAtMs > baseUpdatedAtMs;
}

export function formatIndonesianDate(isoOrDate: unknown): string {
  if (!isoOrDate) return '—';
  let date: Date | null = null;

  if (typeof isoOrDate === 'string') {
    const parsed = new Date(isoOrDate.length === 10 ? `${isoOrDate}T00:00:00` : isoOrDate);
    if (!Number.isNaN(parsed.getTime())) date = parsed;
  } else if (isoOrDate instanceof Date) {
    date = isoOrDate;
  } else if (typeof isoOrDate === 'object' && isoOrDate !== null) {
    const maybeTs = isoOrDate as { toDate?: () => Date; seconds?: number };
    if (typeof maybeTs.toDate === 'function') {
      date = maybeTs.toDate();
    } else if (typeof maybeTs.seconds === 'number') {
      date = new Date(maybeTs.seconds * 1000);
    }
  }

  if (!date) return '—';

  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

export function toMillis(ts: unknown): number | null {
  if (!ts) return null;
  if (typeof ts === 'number') return ts;
  if (ts instanceof Date) return ts.getTime();
  if (typeof ts === 'string') {
    const ms = Date.parse(ts);
    return Number.isNaN(ms) ? null : ms;
  }
  if (typeof ts === 'object' && ts !== null) {
    const maybeTs = ts as { toDate?: () => Date; seconds?: number };
    if (typeof maybeTs.toDate === 'function') return maybeTs.toDate().getTime();
    if (typeof maybeTs.seconds === 'number') return maybeTs.seconds * 1000;
  }
  return null;
}
