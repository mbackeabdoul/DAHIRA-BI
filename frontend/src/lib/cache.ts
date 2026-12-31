/**
 * Lot 1 cache rule (@L1-cache):
 * - Only static app shell is cached by the Service Worker (no personal/financial API data).
 * - Logging out explicitly clears all Cache Storage entries.
 */
export async function clearAppCaches(): Promise<void> {
  if (typeof window !== 'undefined' && 'caches' in window) {
    try {
      const keys = await window.caches.keys();
      await Promise.all(keys.map((key) => window.caches.delete(key)));
    } catch {
      // Ignore cache API errors in restricted contexts
    }
  }
}
