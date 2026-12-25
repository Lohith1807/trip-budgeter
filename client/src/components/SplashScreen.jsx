import { useEffect, useState } from 'react';

export function SplashScreen({ onDone }) {
  const [fading, setFading] = useState(false);

  useEffect(() => {
    const isDesktop = typeof window !== 'undefined' && window.innerWidth >= 1024;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    if (isDesktop || reduced) {
      onDone();
      return;
    }
    const fadeTimer = setTimeout(() => setFading(true), 800);
    const doneTimer = setTimeout(() => onDone(), 1050);
    return () => {
      clearTimeout(fadeTimer);
      clearTimeout(doneTimer);
    };
  }, [onDone]);

  return (
    <div
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-center bg-canvas transition-opacity duration-200 lg:hidden ${
        fading ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      <div className="flex flex-col items-center gap-4 toast-enter">
        <img
          src="/logo.webp"
          alt="TripSplit"
          className="h-20 w-20 rounded-2xl object-cover shadow-float"
        />
        <div className="text-center">
          <div className="text-xl font-medium tracking-tight text-ink">TripSplit</div>
          <div className="mt-0.5 text-xs text-muted">Trip budgets &amp; expenses</div>
        </div>
      </div>
    </div>
  );
}
