import { createContext, useContext, useEffect, useState } from 'react';
import { Share, Smartphone, X } from 'lucide-react';
import { Button } from '../components/ui';

const PwaContext = createContext(null);
const DISMISS_KEY = 'tripsplit_install_dismissed';

function detectStandalone() {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia?.('(display-mode: standalone)')?.matches ||
    window.navigator?.standalone === true
  );
}

export function PwaProvider({ children }) {
  const [deferredPrompt, setDeferredPrompt] = useState(null);
  const [isInstalled, setIsInstalled] = useState(detectStandalone);
  const [guideOpen, setGuideOpen] = useState(false);
  const [bannerVisible, setBannerVisible] = useState(false);

  const isIos =
    typeof navigator !== 'undefined' && /iphone|ipad|ipod/i.test(navigator.userAgent);

  useEffect(() => {
    const onBeforeInstall = (e) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };
    const onInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
      setGuideOpen(false);
      setBannerVisible(false);
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  // Show a subtle mobile notification popup once after splash finishes
  useEffect(() => {
    if (isInstalled) return;
    if (typeof sessionStorage !== 'undefined' && sessionStorage.getItem(DISMISS_KEY)) return;
    const timer = setTimeout(() => {
      if (typeof window !== 'undefined' && window.innerWidth < 1024) {
        setBannerVisible(true);
      }
    }, 1400);
    return () => clearTimeout(timer);
  }, [isInstalled]);

  const dismissBanner = () => {
    setBannerVisible(false);
    try {
      sessionStorage.setItem(DISMISS_KEY, '1');
    } catch {
      // ignore storage failure
    }
  };

  const installApp = async () => {
    dismissBanner();
    if (deferredPrompt) {
      deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice?.outcome === 'accepted') {
        setDeferredPrompt(null);
      }
      return;
    }
    setGuideOpen(true);
  };

  return (
    <PwaContext.Provider
      value={{
        isInstalled,
        hasNativePrompt: Boolean(deferredPrompt),
        installApp,
      }}
    >
      {children}

      {/* Mobile floating notification popup to install TripSplit */}
      {bannerVisible && !isInstalled && !guideOpen && (
        <div
          role="dialog"
          aria-label="Install TripSplit app"
          className="fixed bottom-20 left-3 right-3 z-40 mx-auto max-w-sm rounded-2xl border border-line bg-surface p-3.5 shadow-float toast-enter lg:hidden"
        >
          <div className="flex items-center gap-3">
            <img
              src="/logo.webp"
              alt="TripSplit"
              className="h-10 w-10 shrink-0 rounded-xl object-cover"
            />
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-medium text-ink">Install TripSplit app</div>
              <div className="truncate text-xs text-muted">
                Quick access from your home screen
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <Button type="button" variant="accent" size="sm" onClick={installApp}>
                Install
              </Button>
              <button
                type="button"
                onClick={dismissBanner}
                aria-label="Dismiss install notification"
                className="rounded-lg p-1.5 text-muted hover:bg-subtle hover:text-ink"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {guideOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => setGuideOpen(false)}
        >
          <div
            className="w-full max-w-sm space-y-4 rounded-2xl border border-line bg-surface p-5 shadow-float toast-enter"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <img
                  src="/logo.webp"
                  alt="TripSplit"
                  className="h-9 w-9 shrink-0 rounded-lg object-cover"
                />
                <div>
                  <h3 className="text-base font-medium text-ink">Install TripSplit</h3>
                  <p className="text-xs text-muted">Add to your home screen</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setGuideOpen(false)}
                aria-label="Close"
                className="rounded-lg p-1.5 text-muted hover:bg-subtle hover:text-ink"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {isIos ? (
              <ol className="space-y-2 rounded-lg border border-line bg-subtle p-3.5 text-xs text-ink2">
                <li className="flex items-center gap-2">
                  <Share className="h-3.5 w-3.5 shrink-0 text-brand" />
                  <span>
                    1. Tap the <span className="font-medium text-ink">Share</span> button in Safari
                  </span>
                </li>
                <li>
                  2. Scroll down and tap{' '}
                  <span className="font-medium text-ink">Add to Home Screen</span>
                </li>
                <li className="font-medium text-ink">
                  That&apos;s it — now use the web app as your mobile app
                </li>
              </ol>
            ) : (
              <ol className="space-y-2 rounded-lg border border-line bg-subtle p-3.5 text-xs text-ink2">
                <li className="flex items-center gap-2">
                  <Smartphone className="h-3.5 w-3.5 shrink-0 text-brand" />
                  <span>
                    1. Open your browser menu (<span className="font-medium text-ink">⋮</span>)
                  </span>
                </li>
                <li>
                  2. Tap <span className="font-medium text-ink">Install app</span> or{' '}
                  <span className="font-medium text-ink">Add to Home screen</span>
                </li>
                <li className="font-medium text-ink">
                  That&apos;s it — now use the web app as your mobile app
                </li>
              </ol>
            )}

            <div className="flex justify-end">
              <Button size="sm" onClick={() => setGuideOpen(false)}>
                Got it
              </Button>
            </div>
          </div>
        </div>
      )}
    </PwaContext.Provider>
  );
}

export function usePwa() {
  const ctx = useContext(PwaContext);
  if (!ctx) throw new Error('usePwa must be used inside PwaProvider');
  return ctx;
}
