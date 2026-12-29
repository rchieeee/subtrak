import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { InstallGuideModal } from '../components/InstallGuideModal';
import { isBrowserDemoMode, type InstallPromptReason } from '../lib/appMode';
import {
  detectDeviceInstallState,
  isWebRuntime,
  type DeviceInstallState,
} from '../lib/pwa';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

interface PwaInstallContextValue {
  installState: DeviceInstallState;
  isInstalled: boolean;
  /** True in a normal browser tab (not installed PWA / not native APK). */
  isBrowserDemo: boolean;
  hasNativePrompt: boolean;
  /** Opens the multi-platform Install Sheet (Android, iPhone, Desktop). */
  triggerInstall: (reason?: InstallPromptReason) => Promise<void>;
  /** Fires the browser's 1-click install dialog directly when available. */
  promptBrowserInstall: () => Promise<boolean>;
  openInstallModal: (reason?: InstallPromptReason) => void;
  closeInstallModal: () => void;
}

const PwaInstallContext = createContext<PwaInstallContextValue>({
  installState: 'desktop-manual',
  isInstalled: false,
  isBrowserDemo: false,
  hasNativePrompt: false,
  triggerInstall: async () => undefined,
  promptBrowserInstall: async () => false,
  openInstallModal: () => undefined,
  closeInstallModal: () => undefined,
});

export function PwaInstallProvider({ children }: { children: React.ReactNode }) {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(Platform.OS !== 'web');
  const [isBrowserDemo, setIsBrowserDemo] = useState(false);
  const [installState, setInstallState] = useState<DeviceInstallState>(
    Platform.OS === 'web' ? 'desktop-manual' : 'native-app'
  );
  const [showInstallModal, setShowInstallModal] = useState(false);
  const [modalReason, setModalReason] = useState<InstallPromptReason | undefined>(undefined);

  useEffect(() => {
    if (!isWebRuntime()) return;

    const syncState = (promptEvent: BeforeInstallPromptEvent | null) => {
      const next = detectDeviceInstallState(Boolean(promptEvent));
      setInstallState(next);
      const standalone = next === 'standalone';
      setIsInstalled(standalone);
      setIsBrowserDemo(isBrowserDemoMode({ platformOs: 'web', standalone }));
    };

    const initialTimer = window.setTimeout(() => {
      syncState(null);
    }, 0);

    const handleBeforeInstall = (event: Event) => {
      event.preventDefault();
      const promptEvent = event as BeforeInstallPromptEvent;
      setDeferredPrompt(promptEvent);
      syncState(promptEvent);
    };

    const handleAppInstalled = () => {
      setDeferredPrompt(null);
      setIsInstalled(true);
      setIsBrowserDemo(false);
      setInstallState('standalone');
      setShowInstallModal(false);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.clearTimeout(initialTimer);
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const promptBrowserInstall = useCallback(async (): Promise<boolean> => {
    if (!deferredPrompt) return false;
    try {
      await deferredPrompt.prompt();
      const result = await deferredPrompt.userChoice;
      if (result.outcome === 'accepted') {
        setDeferredPrompt(null);
        setIsInstalled(true);
        setIsBrowserDemo(false);
        setInstallState('standalone');
        setShowInstallModal(false);
        return true;
      }
    } catch {
      // Fall back to instructions inside the sheet.
    }
    return false;
  }, [deferredPrompt]);

  const openInstallModal = useCallback((reason?: InstallPromptReason) => {
    setModalReason(reason);
    setShowInstallModal(true);
  }, []);

  const triggerInstall = useCallback(
    async (reason?: InstallPromptReason) => {
      setModalReason(reason);
      setShowInstallModal(true);
    },
    []
  );

  const closeInstallModal = useCallback(() => {
    setShowInstallModal(false);
  }, []);

  return (
    <PwaInstallContext.Provider
      value={{
        installState,
        isInstalled,
        isBrowserDemo,
        hasNativePrompt: Boolean(deferredPrompt),
        triggerInstall,
        promptBrowserInstall,
        openInstallModal,
        closeInstallModal,
      }}
    >
      {children}
      <InstallGuideModal
        visible={showInstallModal}
        onClose={closeInstallModal}
        installState={installState}
        hasNativePrompt={Boolean(deferredPrompt)}
        onPromptBrowserInstall={promptBrowserInstall}
        reason={modalReason}
      />
    </PwaInstallContext.Provider>
  );
}

export function usePwaInstall(): PwaInstallContextValue {
  return useContext(PwaInstallContext);
}
