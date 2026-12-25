import { Suspense, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { Outlet, useLocation } from 'react-router-dom';
import { Button, FormSkeleton } from '../components/ui';

export function AuthLayout() {
  const { pathname } = useLocation();
  // Mobile flow: Splash logo -> Mobile Welcome hero ("Get started") -> Login form
  const [started, setStarted] = useState(pathname === '/register');

  const showMobileWelcome = !started && pathname !== '/register';

  return (
    <div className="flex h-[100dvh] w-full overflow-hidden bg-canvas">
      {/* Desktop split hero */}
      <div className="hidden lg:flex lg:w-1/2 flex-col justify-between border-r border-line bg-rail p-12">
        <div className="flex items-center gap-2.5">
          <img
            src="/logo.webp"
            alt="TripSplit"
            className="h-8 w-8 shrink-0 rounded-lg object-cover"
          />
          <span className="text-base font-medium tracking-tight text-ink">TripSplit</span>
        </div>

        <div className="max-w-md space-y-6">
          <h1 className="text-4xl font-medium leading-[1.1] tracking-[-0.02em] text-ink">
            Shared trip budgets without spreadsheet drift
          </h1>
          <p className="text-base text-ink2">
            Track UPI payments, split hotel and fuel bills cleanly, and keep each person&apos;s
            budget private until you settle up.
          </p>
          <div className="grid grid-cols-3 gap-6 border-t border-line pt-6">
            {[
              ['INR', 'Built for UPI'],
              ['Private', 'Personal caps'],
              ['Exact', 'Group splits'],
            ].map(([val, lbl]) => (
              <div key={lbl}>
                <div className="font-mono text-sm font-medium text-ink">{val}</div>
                <div className="mt-1 text-xs text-muted">{lbl}</div>
              </div>
            ))}
          </div>
        </div>

        <div className="text-xs text-muted">
          Shared trip expense tracking for friends and families
        </div>
      </div>

      {/* Right column / Mobile full screen — locked to dvh, scrolls only when content exceeds viewport */}
      <div className="h-full min-w-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-y-contain">
        <div className="flex min-h-full flex-col justify-between p-6 sm:p-10 lg:items-center lg:justify-center">
        {showMobileWelcome && (
          /* Mobile Welcome Screen matching the desktop hero + Get started CTA */
          <div className="flex flex-1 flex-col justify-between py-2 lg:hidden">
            <div className="flex items-center gap-2.5">
              <img
                src="/logo.webp"
                alt="TripSplit"
                className="h-8 w-8 shrink-0 rounded-lg object-cover"
              />
              <span className="text-base font-medium tracking-tight text-ink">TripSplit</span>
            </div>

            <div className="my-auto space-y-6 py-8">
              <h1 className="text-3xl font-medium leading-[1.12] tracking-[-0.02em] text-ink">
                Shared trip budgets without spreadsheet drift
              </h1>
              <p className="text-sm leading-relaxed text-ink2">
                Track UPI payments, split hotel and fuel bills cleanly, and keep each person&apos;s
                budget private until you settle up.
              </p>
              <div className="grid grid-cols-3 gap-4 border-t border-line pt-5">
                {[
                  ['INR', 'Built for UPI'],
                  ['Private', 'Personal caps'],
                  ['Exact', 'Group splits'],
                ].map(([val, lbl]) => (
                  <div key={lbl}>
                    <div className="font-mono text-sm font-medium text-ink">{val}</div>
                    <div className="mt-1 text-xs text-muted">{lbl}</div>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-4">
              <Button
                type="button"
                variant="accent"
                size="lg"
                className="w-full"
                onClick={() => setStarted(true)}
              >
                Get started
                <ArrowRight className="h-4 w-4" />
              </Button>
              <p className="text-center text-xs text-muted">
                Shared trip expense tracking for friends and families
              </p>
            </div>
          </div>
        )}

        <div
          className={`flex-1 flex-col items-center justify-center w-full ${
            showMobileWelcome ? 'hidden lg:flex' : 'flex'
          }`}
        >
          <div className="mb-8 flex items-center gap-2.5 lg:hidden">
            <img
              src="/logo.webp"
              alt="TripSplit"
              className="h-8 w-8 shrink-0 rounded-lg object-cover"
            />
            <span className="text-base font-medium tracking-tight text-ink">TripSplit</span>
          </div>
          <div className="w-full max-w-sm">
            <Suspense fallback={<FormSkeleton fields={2} />}>
              <Outlet />
            </Suspense>
          </div>
        </div>
        </div>
      </div>
    </div>
  );
}
