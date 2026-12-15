import { useEffect, useRef } from 'react';
import { POLAR_CONFIG } from '../config/polar';
import { useToast } from '../context/ToastContext';
import { isLicenseCheckDue, isProOnSale, validateLicenseKey } from '../lib/polar';
import { useSubscriptionStore } from '../store/useSubscriptionStore';

/**
 * Once a week while the app is open, asks Polar whether this device's key is
 * still good, so a refunded or revoked key stops unlocking Pro. Being offline
 * never takes Pro away; only a clear "not found" from Polar does.
 */
export function useLicenseRecheck(): void {
  const { showToast } = useToast();
  const hasHydrated = useSubscriptionStore((s) => s.hasHydrated);
  const entitlement = useSubscriptionStore((s) => s.entitlement);
  const clearProLicense = useSubscriptionStore((s) => s.clearProLicense);
  const markLicenseChecked = useSubscriptionStore((s) => s.markLicenseChecked);
  const started = useRef(false);

  useEffect(() => {
    const license = entitlement.license;
    if (!hasHydrated || started.current) return;
    if (entitlement.plan !== 'pro' || !license) return;
    if (license.environment !== POLAR_CONFIG.environment) return;
    if (!isProOnSale(POLAR_CONFIG)) return;
    if (!isLicenseCheckDue(license.lastCheckedAt)) return;

    started.current = true;
    void validateLicenseKey(license.key, license.activationId, POLAR_CONFIG).then((result) => {
      if (result === 'valid') {
        markLicenseChecked(new Date().toISOString());
      } else if (result === 'invalid') {
        clearProLicense();
        showToast({
          message: 'Pro is off on this device',
          detail: 'Polar no longer accepts this license key. It may have been refunded.',
          tone: 'warning',
        });
      }
      // 'network': try again next time the app opens.
    });
  }, [hasHydrated, entitlement, clearProLicense, markLicenseChecked, showToast]);
}
