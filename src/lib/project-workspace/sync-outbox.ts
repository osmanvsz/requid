import type { WorkspaceSyncEntry, WorkspaceSyncOperation } from './sync-types';

const OUTBOX_DB_NAME = 'requid-workspace-sync';
const OUTBOX_STORE_NAME = 'entries';
export function outboxId(projectId: string, entityKey: string) {
  return `${projectId}:${entityKey}`;
}

export function serializeOperation(operation: WorkspaceSyncOperation) {
  return JSON.stringify(operation);
}

function getIndexedDb() {
  if (typeof window === 'undefined') {
    return null;
  }

  return window.indexedDB;
}

function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB request failed.'));
  });
}

function transactionDone(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error ?? new Error('IndexedDB transaction failed.'));
    transaction.onabort = () => reject(transaction.error ?? new Error('IndexedDB transaction aborted.'));
  });
}

function openOutboxDb(): Promise<IDBDatabase | null> {
  const indexedDb = getIndexedDb();
  if (!indexedDb) {
    return Promise.resolve(null);
  }

  return new Promise((resolve, reject) => {
    const request = indexedDb.open(OUTBOX_DB_NAME, 1);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(OUTBOX_STORE_NAME)) {
        const store = db.createObjectStore(OUTBOX_STORE_NAME, { keyPath: 'id' });
        store.createIndex('projectId', 'projectId', { unique: false });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('No se pudo abrir IndexedDB.'));
  });
}

export async function readProjectEntries(projectId: string) {
  const db = await openOutboxDb();
  if (!db) {
    return [];
  }

  try {
    const transaction = db.transaction(OUTBOX_STORE_NAME, 'readonly');
    const store = transaction.objectStore(OUTBOX_STORE_NAME);
    const index = store.index('projectId');
    const entries = await requestToPromise(index.getAll(projectId) as IDBRequest<WorkspaceSyncEntry[]>);
    await transactionDone(transaction);
    return entries;
  } finally {
    db.close();
  }
}

export async function saveOutboxEntry(entry: WorkspaceSyncEntry) {
  const db = await openOutboxDb();
  if (!db) {
    return;
  }

  try {
    const transaction = db.transaction(OUTBOX_STORE_NAME, 'readwrite');
    transaction.objectStore(OUTBOX_STORE_NAME).put(entry);
    await transactionDone(transaction);
  } finally {
    db.close();
  }
}

export async function deleteOutboxEntry(entryId: string) {
  const db = await openOutboxDb();
  if (!db) {
    return;
  }

  try {
    const transaction = db.transaction(OUTBOX_STORE_NAME, 'readwrite');
    transaction.objectStore(OUTBOX_STORE_NAME).delete(entryId);
    await transactionDone(transaction);
  } finally {
    db.close();
  }
}
