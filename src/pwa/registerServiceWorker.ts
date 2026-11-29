/**
 * Production-only service worker registration.
 *
 * Development is intentionally excluded so Vite HMR is never served from a
 * stale cache. The SW itself lives at `public/sw.js` and uses runtime caching
 * for the app shell, hashed assets, and surveyed floor/data files.
 */
export const SW_UPDATE_EVENT = 'atlas:sw-update-ready';

export function isServiceWorkerSupported(): boolean {
  return typeof navigator !== 'undefined' && 'serviceWorker' in navigator;
}

export function registerServiceWorker(): void {
  if (!import.meta.env.PROD) return;
  if (typeof window === 'undefined' || !isServiceWorkerSupported()) return;

  window.addEventListener('load', () => {
    const baseUrl = import.meta.env.BASE_URL || '/';
    const swUrl = `${baseUrl}sw.js`;

    navigator.serviceWorker
      .register(swUrl, { scope: baseUrl })
      .then((registration) => {
        registration.addEventListener('updatefound', () => {
          const installing = registration.installing;
          if (!installing) return;

          installing.addEventListener('statechange', () => {
            if (installing.state === 'installed' && navigator.serviceWorker.controller) {
              window.dispatchEvent(new CustomEvent(SW_UPDATE_EVENT));
            }
          });
        });
      })
      .catch((error: unknown) => {
        // Offline support is progressive enhancement; never break the app.
        console.warn('SJEC ATLAS: service worker registration failed', error);
      });
  });
}

/**
 * Activates a waiting service worker and reloads once the new worker takes
 * control. Safe to call when no update is pending.
 */
export function applyServiceWorkerUpdate(): void {
  if (!isServiceWorkerSupported()) return;

  navigator.serviceWorker
    .getRegistration()
    .then((registration) => {
      if (!registration?.waiting) return;

      navigator.serviceWorker.addEventListener(
        'controllerchange',
        () => window.location.reload(),
        { once: true }
      );
      registration.waiting.postMessage({ type: 'SKIP_WAITING' });
    })
    .catch(() => {
      // Ignore — the current worker keeps serving cached data.
    });
}
