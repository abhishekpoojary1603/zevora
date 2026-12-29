import { requireSupabaseClient } from '../lib/supabase';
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
 * Stores a local draft preview blob in IndexedDB (e.g. Resin Art before checkout).
 * On checkout/submission, blobs are uploaded to the private Supabase bucket via
 * the `validate-upload` Edge Function (magic-byte check, 5 MB limit, no SVG).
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
    tx.onerror = () => reject(tx.error ?? new Error('Failed to store image locally'));
  });

  return id;
}

export async function getMediaRecord(id: string): Promise<StoredMedia | undefined> {
  if (!id || !id.startsWith('media_')) return undefined;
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
  if (!id.startsWith('media_')) return;
  const db = await openMediaDB();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

/**
 * Uploads an image securely through the `validate-upload` Supabase Edge Function
 * into the private `zevora-uploads` bucket.
 */
export async function uploadValidatedImage(
  file: Blob,
  purpose: 'RESIN_ART' | 'PAYMENT_SCREENSHOT' | 'FEEDBACK_PHOTO' | 'QR_CONFIG'
): Promise<{ id: string; storagePath: string }> {
  const sb = requireSupabaseClient();
  const { data: { session } } = await sb.auth.getSession();
  if (!session?.access_token) {
    throw new Error('Please sign in to upload images.');
  }

  const baseUrl = import.meta.env.VITE_SUPABASE_URL as string;
  const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string;
  const res = await fetch(`${baseUrl}/functions/v1/validate-upload?purpose=${purpose}`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${session.access_token}`,
      apikey: anonKey,
      'Content-Type': file.type || 'application/octet-stream',
    },
    body: file,
  });

  const payload = (await res.json().catch(() => ({}))) as {
    id?: string;
    storage_path?: string;
    error?: string;
  };
  if (!res.ok || !payload.id || !payload.storage_path) {
    throw new Error(payload.error || 'Image upload failed validation.');
  }
  return { id: payload.id, storagePath: payload.storage_path };
}

/**
 * Fetches a short-lived signed URL (5 min) for a private `uploads` UUID after RLS check.
 */
export async function getSignedMediaUrl(uploadId: string): Promise<string | null> {
  const sb = requireSupabaseClient();
  const { data: row, error } = await sb
    .from('uploads')
    .select('storage_path')
    .eq('id', uploadId)
    .maybeSingle();
  if (error || !row?.storage_path) return null;

  const { data: signed, error: signErr } = await sb.storage
    .from('zevora-uploads')
    .createSignedUrl(row.storage_path, 300);
  if (signErr || !signed?.signedUrl) return null;
  return signed.signedUrl;
}
