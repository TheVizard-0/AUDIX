import React, { useEffect, useState } from 'react';
import { SonyraMonogram } from './SonyraMonogram';

interface SplashScreenProps {
  ready: boolean;
}

export const SplashScreen: React.FC<SplashScreenProps> = ({ ready }) => {
  const [fading, setFading] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if (!ready) return;
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced) {
      setDismissed(true);
      return;
    }

    const fadeTimer = window.setTimeout(() => setFading(true), 420);
    const hideTimer = window.setTimeout(() => setDismissed(true), 820);
    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(hideTimer);
    };
  }, [ready]);

  if (dismissed) return null;

  return (
    <div
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-center px-6 transition-opacity duration-400 ease-out ${
        fading ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
      style={{ backgroundColor: 'var(--bg-canvas)', color: 'var(--text-primary)' }}
      role="status"
      aria-label="Loading SONYRA"
    >
      <div className="flex flex-col items-center gap-6">
        <div className="neu-disc-bezel w-28 h-28 rounded-full flex items-center justify-center">
          <SonyraMonogram className="w-20 h-20" />
        </div>
        <div className="text-center space-y-1.5">
          <p className="font-display text-3xl font-extrabold tracking-[0.14em]">
            SONYRA
          </p>
          <p className="text-sm font-medium tracking-wide" style={{ color: 'var(--text-secondary)' }}>
            Feel Every Beat.
          </p>
        </div>
      </div>
    </div>
  );
};
