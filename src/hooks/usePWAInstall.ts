import { useEffect, useId, useState } from "react";

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

export type InstallResult = "accepted" | "dismissed" | "unavailable";

interface PWAWindow extends Window {
  __elDeferredPrompt?: BeforeInstallPromptEvent | null;
  __elAppInstalled?: boolean;
}

interface SharedPWAState {
  deferredPrompt: BeforeInstallPromptEvent | null;
  isInstalled: boolean;
  isIOS: boolean;
  isInAppBrowser: boolean;
  isInstalling: boolean;
  showInstalledModal: boolean;
  installedModalOwnerId: string | null;
}

const listeners = new Set<() => void>();
let initialized = false;

const sharedState: SharedPWAState = {
  deferredPrompt: null,
  isInstalled: false,
  isIOS: false,
  isInAppBrowser: false,
  isInstalling: false,
  showInstalledModal: false,
  installedModalOwnerId: null,
};

function notifyListeners() {
  listeners.forEach((fn) => fn());
}

function detectStandalone(): boolean {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    window.matchMedia("(display-mode: minimal-ui)").matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true ||
    Boolean((window as PWAWindow).__elAppInstalled)
  );
}

function initGlobalPWAListeners() {
  if (initialized || typeof window === "undefined") return;
  initialized = true;

  const w = window as PWAWindow;
  const ua = window.navigator.userAgent.toLowerCase();

  sharedState.isInstalled = detectStandalone();
  sharedState.isIOS =
    /iphone|ipad|ipod/.test(ua) ||
    (window.navigator.platform === "MacIntel" && window.navigator.maxTouchPoints > 1);
  sharedState.isInAppBrowser =
    /fban|fbav|instagram|telegram|whatsapp|snapchat|line\/|wv\)/.test(ua);

  if (w.__elDeferredPrompt) {
    sharedState.deferredPrompt = w.__elDeferredPrompt;
  }

  const syncFromWindow = () => {
    let changed = false;
    if (w.__elDeferredPrompt && sharedState.deferredPrompt !== w.__elDeferredPrompt) {
      sharedState.deferredPrompt = w.__elDeferredPrompt;
      changed = true;
    }
    if (w.__elAppInstalled && !sharedState.isInstalled) {
      sharedState.isInstalled = true;
      sharedState.deferredPrompt = null;
      sharedState.showInstalledModal = true;
      changed = true;
    }
    if (changed) notifyListeners();
  };

  window.addEventListener("el-pwa-state-change", syncFromWindow);

  window.addEventListener("beforeinstallprompt", (e: Event) => {
    e.preventDefault();
    const promptEvent = e as BeforeInstallPromptEvent;
    w.__elDeferredPrompt = promptEvent;
    sharedState.deferredPrompt = promptEvent;
    notifyListeners();
  });

  window.addEventListener("appinstalled", () => {
    w.__elDeferredPrompt = null;
    w.__elAppInstalled = true;
    sharedState.deferredPrompt = null;
    sharedState.isInstalled = true;
    sharedState.isInstalling = false;
    sharedState.showInstalledModal = true;
    notifyListeners();
  });
}

export function usePWAInstall() {
  const instanceId = useId();
  const [, forceUpdate] = useState(0);

  useEffect(() => {
    initGlobalPWAListeners();
    const onChange = () => forceUpdate((n) => n + 1);
    listeners.add(onChange);

    if (sharedState.showInstalledModal && !sharedState.installedModalOwnerId) {
      sharedState.installedModalOwnerId = instanceId;
      notifyListeners();
    }

    return () => {
      listeners.delete(onChange);
      if (sharedState.installedModalOwnerId === instanceId) {
        sharedState.installedModalOwnerId = null;
      }
    };
  }, [instanceId]);

  initGlobalPWAListeners();

  if (sharedState.showInstalledModal && !sharedState.installedModalOwnerId) {
    sharedState.installedModalOwnerId = instanceId;
  }

  const install = async (): Promise<InstallResult> => {
    const w = typeof window !== "undefined" ? (window as PWAWindow) : null;
    const promptEvent = sharedState.deferredPrompt || w?.__elDeferredPrompt || null;
    if (!promptEvent) return "unavailable";

    sharedState.isInstalling = true;
    sharedState.installedModalOwnerId = instanceId;
    notifyListeners();

    try {
      await promptEvent.prompt();
      const { outcome } = await promptEvent.userChoice;
      sharedState.deferredPrompt = null;
      if (w) w.__elDeferredPrompt = null;
      sharedState.isInstalling = false;

      if (outcome === "accepted") {
        sharedState.isInstalled = true;
        sharedState.showInstalledModal = true;
        sharedState.installedModalOwnerId = instanceId;
        if (w) w.__elAppInstalled = true;
        notifyListeners();
        return "accepted";
      }
      notifyListeners();
      return "dismissed";
    } catch {
      sharedState.isInstalling = false;
      notifyListeners();
      return "unavailable";
    }
  };

  const dismissInstalledModal = () => {
    sharedState.showInstalledModal = false;
    sharedState.installedModalOwnerId = null;
    notifyListeners();
  };

  return {
    isInstallable: Boolean(sharedState.deferredPrompt),
    isInstalled: sharedState.isInstalled,
    isIOS: sharedState.isIOS,
    isInAppBrowser: sharedState.isInAppBrowser,
    isInstalling: sharedState.isInstalling,
    showInstalledModal:
      sharedState.showInstalledModal && sharedState.installedModalOwnerId === instanceId,
    install,
    dismissInstalledModal,
  };
}
