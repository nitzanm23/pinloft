/**
 * PinLoft: image store.
 *
 * Generated images are kept in IndexedDB, which holds binary files and has far more room than
 * localStorage. A message stores only the image's id. The picture itself is read from here when
 * the message is shown, and deleted with its conversation.
 */

const DB_NAME = "pinloft";
const STORE = "images";

let opening: Promise<IDBDatabase> | null = null;

// --- Database ---
function open(): Promise<IDBDatabase> {
  opening ??= new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => {
      opening = null;
      reject(request.error ?? new Error("Could not open image storage"));
    };
  });
  return opening;
}

async function run<T>(
  mode: IDBTransactionMode,
  action: (store: IDBObjectStore) => IDBRequest<T> | void,
): Promise<T | undefined> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE, mode);
    const request = action(transaction.objectStore(STORE));
    transaction.oncomplete = () =>
      resolve(request ? request.result : undefined);
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error);
  });
}

// --- Public API ---
/**
 * Saves an image under its id.
 */
export async function saveImage(id: string, blob: Blob): Promise<void> {
  await run("readwrite", (store) => store.put(blob, id));
}

/**
 * Reads an image, or undefined if it is gone (for example after the browser cleared site data).
 */
export async function loadImage(id: string): Promise<Blob | undefined> {
  const value = await run<unknown>("readonly", (store) => store.get(id));
  return value instanceof Blob ? value : undefined;
}

/**
 * Deletes images by id. Ids that are not stored are ignored.
 */
export async function deleteImages(ids: string[]): Promise<void> {
  if (!ids.length) return;
  await run("readwrite", (store) => {
    for (const id of ids) store.delete(id);
  });
}

/**
 * Deletes every stored image.
 */
export async function clearImages(): Promise<void> {
  await run("readwrite", (store) => store.clear());
}
