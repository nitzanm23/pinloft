/**
 * PinLoft: in-memory image store for tests.
 *
 * The test browser has no IndexedDB, so tests/setup.ts replaces the image store with this map.
 */

export const savedImages = new Map<string, Blob>();

export const fakeImageStore = {
  saveImage: async (id: string, blob: Blob) => void savedImages.set(id, blob),
  loadImage: async (id: string) => savedImages.get(id),
  deleteImages: async (ids: string[]) =>
    ids.forEach((id) => savedImages.delete(id)),
  clearImages: async () => savedImages.clear(),
};
