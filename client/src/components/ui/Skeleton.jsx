import { Card } from './index';

export function Skeleton({ className = '' }) {
  return (
    <div
      aria-hidden="true"
      className={`animate-pulse rounded-lg bg-subtle ${className}`}
    />
  );
}

export function PageHeaderSkeleton({ hasAction = false }) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="space-y-2">
        <Skeleton className="h-7 w-44 sm:h-8 sm:w-56" />
        <Skeleton className="h-3.5 w-60 max-w-full" />
      </div>
      {hasAction && <Skeleton className="h-9 w-28" />}
    </div>
  );
}

export function StatCardsSkeleton({ count = 4, colsClass = 'grid-cols-2 lg:grid-cols-4' }) {
  return (
    <div className={`grid gap-3 sm:gap-4 ${colsClass}`}>
      {Array.from({ length: count }).map((_, i) => (
        <Card key={i} className="p-4 sm:p-5 space-y-2.5">
          <Skeleton className="h-3 w-16" />
          <Skeleton className="h-7 w-24" />
          <Skeleton className="h-3 w-20" />
        </Card>
      ))}
    </div>
  );
}

export function ListCardSkeleton({ rows = 4, hasAvatar = false, hasHeader = false }) {
  return (
    <Card className="divide-y divide-line overflow-hidden">
      {hasHeader && (
        <div className="flex items-center justify-between px-4 py-3">
          <Skeleton className="h-3.5 w-24" />
          <Skeleton className="h-3 w-28" />
        </div>
      )}
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex items-center justify-between gap-3 px-4 py-3.5">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            {hasAvatar && <Skeleton className="h-8 w-8 shrink-0 rounded-full" />}
            <div className="min-w-0 flex-1 space-y-2">
              <Skeleton className="h-4 w-40 max-w-[75%]" />
              <Skeleton className="h-3 w-52 max-w-[90%]" />
            </div>
          </div>
          <div className="shrink-0 space-y-1.5 flex flex-col items-end">
            <Skeleton className="h-4 w-16" />
            <Skeleton className="h-3 w-12" />
          </div>
        </div>
      ))}
    </Card>
  );
}

export function TripsGridSkeleton({ showHeader = true, cards = 6 }) {
  return (
    <div className="space-y-6">
      {showHeader && <PageHeaderSkeleton hasAction />}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: cards }).map((_, i) => (
          <Card key={i} className="p-5 space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div className="space-y-2">
                <Skeleton className="h-5 w-32" />
                <Skeleton className="h-3 w-44" />
              </div>
              <Skeleton className="h-5 w-16" />
            </div>
            <div className="space-y-2">
              <div className="flex justify-between">
                <Skeleton className="h-4 w-24" />
                <Skeleton className="h-3.5 w-16" />
              </div>
              <Skeleton className="h-1.5 w-full rounded-full" />
            </div>
            <div className="flex justify-between">
              <Skeleton className="h-3.5 w-20" />
              <Skeleton className="h-3.5 w-24" />
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}

export function DashboardSkeleton() {
  return (
    <div className="space-y-6">
      <PageHeaderSkeleton />
      <StatCardsSkeleton count={4} />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-3 lg:col-span-7">
          <div className="flex items-center justify-between">
            <Skeleton className="h-4 w-36" />
            <Skeleton className="h-3 w-14" />
          </div>
          <ListCardSkeleton rows={3} />
        </div>
        <div className="space-y-3 lg:col-span-5">
          <Skeleton className="h-4 w-32" />
          <ListCardSkeleton rows={3} />
        </div>
      </div>
    </div>
  );
}

export function TripDetailsSkeleton() {
  return (
    <div className="space-y-6">
      <PageHeaderSkeleton hasAction />
      <div className="flex flex-wrap gap-1.5">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-8 w-24" />
        ))}
      </div>
      <StatCardsSkeleton count={4} />
      <Card className="p-4 sm:p-5 space-y-2">
        <div className="flex justify-between">
          <Skeleton className="h-3 w-24" />
          <Skeleton className="h-3 w-14" />
        </div>
        <Skeleton className="h-2 w-full rounded-full" />
      </Card>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card className="p-5 lg:col-span-7 space-y-4">
          <Skeleton className="h-4 w-28" />
          <Skeleton className="h-72 w-full" />
        </Card>
        <div className="lg:col-span-5">
          <ListCardSkeleton rows={4} hasHeader />
        </div>
      </div>
    </div>
  );
}

export function FormSkeleton({ fields = 6 }) {
  return (
    <div className="space-y-6">
      <PageHeaderSkeleton />
      <Card className="p-5 sm:p-6 space-y-5">
        <div className="grid gap-4 sm:grid-cols-2">
          {Array.from({ length: fields }).map((_, i) => (
            <div key={i} className="space-y-2">
              <Skeleton className="h-3 w-24" />
              <Skeleton className="h-10 w-full" />
            </div>
          ))}
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <Skeleton className="h-9 w-24" />
          <Skeleton className="h-9 w-32" />
        </div>
      </Card>
    </div>
  );
}

export function AnalyticsSkeleton() {
  return (
    <div className="space-y-6">
      <PageHeaderSkeleton hasAction />
      <StatCardsSkeleton count={3} colsClass="grid-cols-1 sm:grid-cols-3" />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card className="p-5 lg:col-span-8 space-y-4">
          <Skeleton className="h-4 w-40" />
          <Skeleton className="h-80 w-full" />
        </Card>
        <Card className="p-5 lg:col-span-4 space-y-4">
          <Skeleton className="h-4 w-24" />
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="space-y-2">
              <div className="flex justify-between">
                <Skeleton className="h-3 w-20" />
                <Skeleton className="h-3 w-16" />
              </div>
              <Skeleton className="h-1.5 w-full rounded-full" />
            </div>
          ))}
        </Card>
      </div>
    </div>
  );
}

export function MembersPageSkeleton() {
  return (
    <div className="space-y-6">
      <PageHeaderSkeleton />
      <Card className="p-5 space-y-4">
        <div className="flex justify-between">
          <Skeleton className="h-4 w-32" />
          <Skeleton className="h-3 w-24" />
        </div>
        <div className="grid grid-cols-3 gap-4">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="space-y-2">
              <Skeleton className="h-3 w-14" />
              <Skeleton className="h-6 w-20" />
            </div>
          ))}
        </div>
        <Skeleton className="h-1.5 w-full rounded-full" />
      </Card>
      <ListCardSkeleton rows={4} hasAvatar hasHeader />
    </div>
  );
}

export function MemberOverviewSkeleton() {
  return (
    <div className="space-y-5">
      <div className="flex items-center gap-3">
        <Skeleton className="h-10 w-10 rounded-full" />
        <div className="space-y-2">
          <Skeleton className="h-4 w-32" />
          <Skeleton className="h-3 w-44" />
        </div>
      </div>
      <div className="rounded-lg border border-line bg-subtle/40 p-4 space-y-4">
        <div className="grid grid-cols-3 gap-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="space-y-1.5">
              <Skeleton className="h-3 w-14" />
              <Skeleton className="h-5 w-20" />
            </div>
          ))}
        </div>
        <Skeleton className="h-1.5 w-full rounded-full" />
      </div>
      <ListCardSkeleton rows={3} />
    </div>
  );
}

export function SettlementsSkeleton() {
  return (
    <div className="space-y-6">
      <PageHeaderSkeleton />
      <Card className="p-5 space-y-4">
        <div className="flex justify-between">
          <Skeleton className="h-4 w-32" />
          <Skeleton className="h-8 w-44" />
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="space-y-2">
              <Skeleton className="h-3 w-20" />
              <Skeleton className="h-10 w-full" />
            </div>
          ))}
        </div>
      </Card>
      <ListCardSkeleton rows={3} />
      <ListCardSkeleton rows={3} />
    </div>
  );
}

export function SplitDetailsSkeleton() {
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <PageHeaderSkeleton hasAction />
      <Card className="p-5 space-y-4">
        <div className="flex justify-between">
          <Skeleton className="h-7 w-28" />
          <Skeleton className="h-4 w-20" />
        </div>
        <Skeleton className="h-3.5 w-48" />
      </Card>
      <ListCardSkeleton rows={4} hasAvatar />
    </div>
  );
}

export function AppShellSkeleton() {
  return (
    <div className="flex h-[100dvh] w-full overflow-hidden bg-canvas">
      <aside className="hidden h-full shrink-0 flex-col border-r border-line bg-rail p-3 md:flex md:w-16 lg:w-60 space-y-4">
        <Skeleton className="h-8 w-8 lg:w-28" />
        <div className="space-y-2 pt-2">
          <Skeleton className="h-9 w-full" />
          <Skeleton className="h-9 w-full" />
          <Skeleton className="h-9 w-full" />
        </div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex h-14 items-center justify-between border-b border-line bg-surface px-4 sm:px-6">
          <Skeleton className="h-5 w-28" />
          <div className="flex gap-2">
            <Skeleton className="h-8 w-8" />
            <Skeleton className="h-8 w-8 rounded-full md:hidden" />
          </div>
        </div>
        <div className="mx-auto w-full max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8">
          <DashboardSkeleton />
        </div>
      </div>
    </div>
  );
}
