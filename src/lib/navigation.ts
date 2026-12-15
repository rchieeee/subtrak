import { router, type Href } from 'expo-router';

/**
 * `router.back()` does nothing (and warns in dev) when the screen was opened
 * directly: a refreshed web tab, a shared link or a notification deep link.
 * Fall back to a sensible parent instead of leaving the person stuck.
 */
export function goBackOr(fallback: Href = '/app'): void {
  if (router.canGoBack()) {
    router.back();
    return;
  }
  router.replace(fallback);
}
