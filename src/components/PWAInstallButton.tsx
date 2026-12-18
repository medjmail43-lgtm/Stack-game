import { Download, Share, X } from 'lucide-react';
import { useState } from 'react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export function PWAInstallButton() {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-cyan-400/35 bg-cyan-500/15 px-4 text-sm font-medium text-cyan-200 transition hover:bg-cyan-500/25 active:scale-[0.98] whitespace-nowrap shrink-0"
      >
        <Download className="h-4 w-4" />
        Install App
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-white/15 bg-[#0b1029]/85 px-4 text-sm font-medium text-slate-200 transition hover:bg-white/10 active:scale-[0.98] whitespace-nowrap shrink-0"
        >
          <Share className="h-4 w-4" />
          Install on iOS
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#030511]/80 p-5">
            <div className="w-full max-w-xs rounded-2xl border border-white/12 bg-[#0b1029] p-6 text-slate-100 shadow-2xl">
              <div className="flex items-center justify-between gap-4">
                <h3 className="font-display text-lg font-semibold">Add to Home Screen</h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Close"
                  className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-400 hover:bg-white/10 hover:text-white"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <ol className="mt-4 space-y-2.5 text-sm leading-relaxed text-slate-300">
                <li>1. Tap the Share button in Safari.</li>
                <li>2. Scroll down and select Add to Home Screen.</li>
                <li>3. Launch Sky Neon fullscreen directly from your home screen.</li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 min-h-[44px] w-full rounded-xl bg-cyan-400 px-4 text-sm font-semibold text-[#060919] transition hover:bg-cyan-300 active:scale-[0.98]"
              >
                Got it
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}
