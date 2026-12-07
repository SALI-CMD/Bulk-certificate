import type { FontEntry, ProjectData } from '../types';

const DB_NAME = 'bulk_certificate_generator_db';
const DB_VERSION = 1;

const STORE_PROJECTS = 'projects';
const STORE_TEMPLATES = 'templateAssets';
const STORE_FONTS = 'customFonts';
const STORE_META = 'meta';

export interface StoredTemplateAsset {
  templateId: string;
  bytes: ArrayBuffer;
}

export interface StoredFontAsset {
  id: string;
  entry: FontEntry;
  bytes: ArrayBuffer;
}

let cachedDbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (cachedDbPromise) return cachedDbPromise;

  cachedDbPromise = new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_PROJECTS)) {
        db.createObjectStore(STORE_PROJECTS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_TEMPLATES)) {
        db.createObjectStore(STORE_TEMPLATES, { keyPath: 'templateId' });
      }
      if (!db.objectStoreNames.contains(STORE_FONTS)) {
        db.createObjectStore(STORE_FONTS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_META)) {
        db.createObjectStore(STORE_META, { keyPath: 'key' });
      }
    };

    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => {
        db.close();
        cachedDbPromise = null;
      };
      db.onclose = () => {
        cachedDbPromise = null;
      };
      resolve(db);
    };

    request.onerror = () => {
      cachedDbPromise = null;
      reject(request.error ?? new Error('Failed to open IndexedDB'));
    };

    request.onblocked = () => {
      cachedDbPromise = null;
      reject(new Error('IndexedDB open was blocked by another tab'));
    };
  });

  return cachedDbPromise;
}

function withStore<T>(
  storeName: string,
  mode: IDBTransactionMode,
  fn: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  return openDb().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const tx = db.transaction(storeName, mode);
        const store = tx.objectStore(storeName);
        const req = fn(store);
        let settled = false;
        req.onsuccess = () => {
          if (!settled) {
            settled = true;
            resolve(req.result);
          }
        };
        req.onerror = () => {
          if (!settled) {
            settled = true;
            reject(req.error);
          }
        };
        tx.onerror = () => {
          if (!settled) {
            settled = true;
            reject(tx.error);
          }
        };
        tx.onabort = () => {
          if (!settled) {
            settled = true;
            reject(tx.error ?? new Error('IndexedDB transaction aborted'));
          }
        };
      }),
  );
}

export async function listProjects(): Promise<ProjectData[]> {
  const items = await withStore<ProjectData[]>(STORE_PROJECTS, 'readonly', (s) =>
    s.getAll(),
  );
  return items.sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function getProject(id: string): Promise<ProjectData | undefined> {
  return withStore<ProjectData | undefined>(STORE_PROJECTS, 'readonly', (s) =>
    s.get(id),
  );
}

export async function saveProject(project: ProjectData): Promise<void> {
  await withStore(STORE_PROJECTS, 'readwrite', (s) => s.put(project));
}

export async function deleteProject(id: string): Promise<void> {
  await withStore(STORE_PROJECTS, 'readwrite', (s) => s.delete(id));
}

export async function saveTemplateAsset(
  templateId: string,
  bytes: Uint8Array,
): Promise<void> {
  const copy = new Uint8Array(bytes).buffer;
  await withStore(STORE_TEMPLATES, 'readwrite', (s) =>
    s.put({ templateId, bytes: copy } satisfies StoredTemplateAsset),
  );
}

export async function getTemplateAsset(
  templateId: string,
): Promise<Uint8Array | undefined> {
  const record = await withStore<StoredTemplateAsset | undefined>(
    STORE_TEMPLATES,
    'readonly',
    (s) => s.get(templateId),
  );
  return record ? new Uint8Array(record.bytes) : undefined;
}

export async function deleteTemplateAsset(templateId: string): Promise<void> {
  await withStore(STORE_TEMPLATES, 'readwrite', (s) => s.delete(templateId));
}

export async function listCustomFonts(): Promise<StoredFontAsset[]> {
  return withStore<StoredFontAsset[]>(STORE_FONTS, 'readonly', (s) =>
    s.getAll(),
  );
}

export async function saveCustomFont(
  entry: FontEntry,
  bytes: Uint8Array,
): Promise<void> {
  const copy = new Uint8Array(bytes).buffer;
  await withStore(STORE_FONTS, 'readwrite', (s) =>
    s.put({ id: entry.id, entry, bytes: copy } satisfies StoredFontAsset),
  );
}

export async function deleteCustomFont(id: string): Promise<void> {
  await withStore(STORE_FONTS, 'readwrite', (s) => s.delete(id));
}

export async function getMeta(key: string): Promise<string | undefined> {
  const res = await withStore<{ key: string; value: string } | undefined>(
    STORE_META,
    'readonly',
    (s) => s.get(key),
  );
  return res?.value;
}

export async function setMeta(key: string, value: string): Promise<void> {
  await withStore(STORE_META, 'readwrite', (s) => s.put({ key, value }));
}

export async function clearAllStorage(): Promise<void> {
  const db = await openDb();
  await Promise.all(
    [STORE_PROJECTS, STORE_TEMPLATES, STORE_FONTS, STORE_META].map(
      (storeName) =>
        new Promise<void>((resolve, reject) => {
          const tx = db.transaction(storeName, 'readwrite');
          tx.objectStore(storeName).clear();
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
        }),
    ),
  );
}
