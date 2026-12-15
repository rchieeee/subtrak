import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { InstallGuideModal } from '../components/InstallGuideModal';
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
  hasNativePrompt: boolean;
  triggerInstall: () => Promise<void>;
  openInstallModal: () => void;
  closeInstallModal: () => void;
}

const PwaInstallContext = createContext<PwaInstallContextValue>({
  installState: 'desktop-manual',
  isInstalled: false,
  hasNativePrompt: false,
  triggerInstall: async () => undefined,
  openInstallModal: () => undefined,
  closeInstallModal: () => undefined,
});

export function PwaInstallProvider({ children }: { children: React.ReactNode }) {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [installState, setInstallState] = useState<DeviceInstallState>(
    Platform.OS === 'web' ? 'desktop-manual' : 'native-app'
  );
  const [showInstallModal, setShowInstallModal] = useState(false);

  useEffect(() => {
    if (!isWebRuntime()) return;

    const syncState = (promptEvent: BeforeInstallPromptEvent | null) => {
      const next = detectDeviceInstallState(Boolean(promptEvent));
      setInstallState(next);
      setIsInstalled(next === 'standalone');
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

  const triggerInstall = useCallback(async () => {
    if (deferredPrompt) {
      try {
        await deferredPrompt.prompt();
        const result = await deferredPrompt.userChoice;
        if (result.outcome === 'accepted') {
          setDeferredPrompt(null);
          setIsInstalled(true);
          setInstallState('standalone');
          return;
        }
      } catch {
        // Fallback to manual guide modal if native prompt cannot show
      }
    }
    setShowInstallModal(true);
  }, [deferredPrompt]);

  const openInstallModal = useCallback(() => setShowInstallModal(true), []);
  const closeInstallModal = useCallback(() => setShowInstallModal(false), []);

  return (
    <PwaInstallContext.Provider
      value={{
        installState,
        isInstalled,
        hasNativePrompt: Boolean(deferredPrompt),
        triggerInstall,
        openInstallModal,
        closeInstallModal,
      }}
    >
      {children}
      <InstallGuideModal
        visible={showInstallModal}
        onClose={closeInstallModal}
        installState={installState}
      />
    </PwaInstallContext.Provider>
  );
}

export function usePwaInstall(): PwaInstallContextValue {
  return useContext(PwaInstallContext);
}
