/**
 * Determines whether Trak's ambient idle timers and CSS loops should run.
 * Pauses idle motion when the browser tab is hidden or the mobile app is
 * backgrounded, saving battery and avoiding off-screen work.
 */
export function isAppForeground(
  platformOs: string,
  visibilityState?: string | null,
  appState?: string | null
): boolean {
  if (platformOs === 'web') {
    return visibilityState !== 'hidden';
  }
  return !appState || appState === 'active';
}
