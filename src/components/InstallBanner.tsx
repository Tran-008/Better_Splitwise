import { useEffect, useState } from 'react';
import {
  isIosSafariBrowser,
  isNativeApp,
  isStandaloneDisplayMode,
} from '../utils/platform.ts';
import { CloseIcon, DownloadIcon } from './Icons.tsx';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const DISMISS_KEY = 'bs_install_banner_dismissed_v1';

export function InstallBanner() {
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [showIosGuide, setShowIosGuide] = useState(false);
  const [dismissed, setDismissed] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(DISMISS_KEY) === '1';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    if (isNativeApp() || isStandaloneDisplayMode() || dismissed) return;

    if (isIosSafariBrowser()) {
      setShowIosGuide(true);
    }

    const handler = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, [dismissed]);

  if (dismissed || isNativeApp() || isStandaloneDisplayMode()) return null;
  if (!deferredPrompt && !showIosGuide) return null;

  const dismiss = () => {
    setDismissed(true);
    try {
      window.localStorage.setItem(DISMISS_KEY, '1');
    } catch {
      // Ignore storage block
    }
  };

  const handleInstallAndroid = async () => {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const res = await deferredPrompt.userChoice;
    if (res.outcome === 'accepted') {
      setDeferredPrompt(null);
    }
  };

  return (
    <div className="mb-3 flex items-center justify-between gap-3 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 py-2.5 shadow-[var(--shadow-card)]">
      <div className="min-w-0 flex-1">
        <p className="text-xs font-semibold text-[var(--text-primary)]">
          {deferredPrompt ? 'Install Better Splitwise' : 'Add to iPhone Home Screen'}
        </p>
        <p className="mt-0.5 text-[11px] leading-snug text-[var(--text-secondary)]">
          {deferredPrompt
            ? 'Launch offline in 1 tap with full-screen native speed.'
            : 'Tap Safari Share (□↑) below, then "Add to Home Screen".'}
        </p>
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
        {deferredPrompt && (
          <button
            type="button"
            onClick={handleInstallAndroid}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-[var(--accent)] px-3 text-xs font-semibold text-[var(--accent-fg)] active:opacity-90"
          >
            <DownloadIcon size={14} />
            Install
          </button>
        )}
        <button
          type="button"
          onClick={dismiss}
          aria-label="Dismiss install banner"
          className="flex h-9 w-9 items-center justify-center rounded-xl text-[var(--text-secondary)] active:bg-[var(--bg-elevated)]"
        >
          <CloseIcon size={16} />
        </button>
      </div>
    </div>
  );
}
