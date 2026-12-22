// A chunk the page is fine without (Add recipe's steam): null if it doesn't load. main.tsx loads
// the page again when a chunk is missing, which would lose what's in the paste box, so it asks
// here first. The event doesn't reliably say which chunk failed, so any other that fails in the
// same moment doesn't reload either.
let loading = 0;

export function optionalChunkLoading() {
  return loading > 0;
}

export async function loadOptionalChunk<T>(load: () => Promise<T>) {
  loading += 1;
  try {
    return await load();
  } catch {
    return null;
  } finally {
    loading -= 1;
  }
}
