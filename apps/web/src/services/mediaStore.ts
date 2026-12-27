import { createId } from '../utils/ids';

const DB_NAME = 'zevora_media_db';
const DB_VERSION = 1;
const STORE_NAME = 'media_files';

export interface StoredMedia {
  id: string;
  blob: Blob;
  fileName: string;
  mimeType: string;
  createdAt: string;
}

let dbPromise: Promise<IDBDatabase> | null = null;

function openMediaDB(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Unable to open IndexedDB'));
  });
  return dbPromise;
}

/**
 * Store an uploaded image file inside IndexedDB (never localStorage).
 * Returns the generated mediaId reference to store on orders, cart items, or feedback.
 */
export async function saveMediaFile(file: File | Blob, fileName = 'upload.png'): Promise<string> {
  const id = createId('media');
  const db = await openMediaDB();
  const record: StoredMedia = {
    id,
    blob: file,
    fileName: file instanceof File ? file.name : fileName,
    mimeType: file.type || 'image/png',
    createdAt: new Date().toISOString(),
  };

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Failed to store image in IndexedDB'));
  });

  return id;
}

export async function getMediaRecord(id: string): Promise<StoredMedia | undefined> {
  if (!id) return undefined;
  const db = await openMediaDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).get(id);
    req.onsuccess = () => resolve(req.result as StoredMedia | undefined);
    req.onerror = () => reject(req.error);
  });
}

export async function getMediaObjectUrl(id: string): Promise<string | null> {
  const record = await getMediaRecord(id);
  if (!record?.blob) return null;
  return URL.createObjectURL(record.blob);
}

export async function deleteMediaFile(id: string): Promise<void> {
  const db = await openMediaDB();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}
