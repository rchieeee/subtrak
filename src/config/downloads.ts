/**
 * Direct install & download URLs shown in Subtrak's Multi-Platform Install Sheet.
 *
 * - Android: build a free signed `.apk` via
 *     `npx eas-cli@latest build --platform android --profile preview`
 *   upload the `.apk` to a GitHub Release, and paste its direct download URL
 *   into `androidApkUrl` (e.g.
 *   `https://github.com/rchieeee/subtrak/releases/latest/download/subtrak.apk`).
 * - iPhone / iPad: leave `iosAppStoreUrl` empty for $0 Safari Home Screen
 *   install + Apple Calendar (.ics) reminders; paste an App Store or TestFlight
 *   public link here later if you publish on Apple Developer.
 */
export interface DownloadConfig {
  version: string;
  androidApkUrl: string;
  androidReleasesPageUrl: string;
  iosAppStoreUrl: string;
}

export const DOWNLOAD_CONFIG: DownloadConfig = {
  version: '1.0.0',
  androidApkUrl: 'https://github.com/rchieeee/subtrak/releases/latest/download/subtrak.apk',
  androidReleasesPageUrl: 'https://github.com/rchieeee/subtrak/releases',
  iosAppStoreUrl: '',
};
