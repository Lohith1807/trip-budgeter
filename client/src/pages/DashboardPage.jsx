import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Compass, Plus } from 'lucide-react';
import { dashboardApi } from '../api/endpoints';
import { getApiError } from '../api/client';
import { SettlementModal } from '../components/SettlementModal';
import { PaymentLogo } from '../components/PaymentLogo';
import {
  AlertBanner,
  Button,
  Card,
  DashboardSkeleton,
  EmptyState,
  PageHeader,
  ProgressBar,
  StatusDot,
} from '../components/ui';
import { formatDateShort, formatINR, pluralize } from '../utils/money';
import { TRANSACTION_STATUS_META } from '../utils/constants';

export function DashboardPage() {
  const cached = dashboardApi.peek();
  const [data, setData] = useState(cached);
  const [loading, setLoading] = useState(!cached);
  const [error, setError] = useState('');
  const [selectedSettlement, setSelectedSettlement] = useState(null);

  const load = () => {
    dashboardApi
      .get()
      .then((res) => {
        setData(res);
        setError('');
      })
      .catch((err) => {
        if (!data) setError(getApiError(err));
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  if (loading) return <DashboardSkeleton />;
  if (error) return <AlertBanner tone="danger">{error}</AlertBanner>;

  const utilized = data.utilizationPercent ?? 0;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Home"
        subtitle={`${pluralize(data.totalTrips, 'trip')} tracked · ${data.activeTrips} active`}
      />

      {data.warnings.map((w) => (
        <AlertBanner key={w.tripId} tone={w.threshold >= 90 ? 'danger' : 'warning'}>
          <span className="font-medium text-ink">{w.tripName}</span> has reached {w.threshold}% of
          its budget.{' '}
          <Link to={`/trips/${w.tripId}`} className="font-medium text-ink underline underline-offset-2">
            Open trip
          </Link>
        </AlertBanner>
      ))}

      {/* Stat cards */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatCard label="Trips" value={String(data.totalTrips)} meta={`${data.activeTrips} active`} />
        <StatCard label="Budgets" value={formatINR(data.totalBudgetPaise)} meta="Active combined" />
        <StatCard
          label="Spent"
          value={formatINR(data.totalSpentPaise)}
          meta={`${utilized}% of budgets`}
        />
        <StatCard
          label="Remaining"
          value={formatINR(data.remainingBudgetPaise)}
          meta={data.remainingBudgetPaise >= 0 ? 'Within combined cap' : 'Over combined cap'}
          tone={data.remainingBudgetPaise >= 0 ? 'text-pos' : 'text-neg'}
        />
      </div>

      {/* Pending settlements — click to open confirmation popup */}
      {data.pendingSettlements?.length > 0 && (
        <div className="space-y-3">
          <h2 className="text-sm font-medium text-ink">Pending settlements</h2>
          <Card className="divide-y divide-line overflow-hidden">
            {data.pendingSettlements.map((ps) => {
              const youOwe = ps.direction === 'YOU_OWE';
              return (
                <button
                  key={ps.id}
                  type="button"
                  onClick={() => setSelectedSettlement(ps)}
                  className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors duration-150 ease-calm hover:bg-subtle/60"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 text-sm font-medium text-ink">
                      <span
                        className={`h-2 w-2 shrink-0 rounded-full ${youOwe ? 'bg-neg' : 'bg-pos'}`}
                        aria-hidden="true"
                      />
                      <span className="truncate">
                        {youOwe
                          ? `You have to pay ${formatINR(ps.amountPaise)} to ${ps.counterpartyName}`
                          : `${ps.counterpartyName} has to pay you ${formatINR(ps.amountPaise)}`}
                      </span>
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-1.5 pl-4 text-xs text-muted">
                      {ps.notes ? (
                        <>
                          <span>
                            {youOwe ? `Paid for ${ps.notes}` : `For ${ps.notes}`} · {ps.tripName}
                          </span>
                          <span>·</span>
                          <span className="inline-flex items-center gap-1">
                            <PaymentLogo method={ps.paymentMethod} size={13} />
                            {ps.paymentMethod}
                          </span>
                        </>
                      ) : (
                        <>
                          <span>{ps.tripName} ·</span>
                          <span className="inline-flex items-center gap-1">
                            <PaymentLogo method={ps.paymentMethod} size={13} />
                            {ps.paymentMethod}
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                  <span className="shrink-0 text-xs font-medium text-brand">
                    {youOwe ? 'Pay now' : 'Confirm'}
                  </span>
                </button>
              );
            })}
          </Card>
        </div>
      )}

      {data.trips.length === 0 ? (
        <EmptyState
          icon={Compass}
          title="No trips yet"
          description="Create a trip to set a budget, add friends, and track shared expenses"
          action={
            <Link to="/trips/new">
              <Button>
                <Plus className="h-4 w-4" />
                New trip
              </Button>
            </Link>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="min-w-0 space-y-3 lg:col-span-7">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-medium text-ink">Active and upcoming trips</h2>
              <Link to="/trips" className="text-xs text-muted transition-colors hover:text-ink">
                View all
              </Link>
            </div>
            {(data.activeTripCards || []).length === 0 ? (
              <Card className="flex flex-col items-center justify-center gap-4 p-8 text-center">
                <div className="space-y-1">
                  <p className="text-sm font-medium text-ink">No active trips</p>
                  <p className="text-xs text-muted">
                    Start a new trip or check your past trips
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <Link to="/trips/new">
                    <Button size="sm">
                      <Plus className="h-4 w-4" />
                      Add a trip
                    </Button>
                  </Link>
                  <Link to="/trips?status=COMPLETED">
                    <Button variant="secondary" size="sm">
                      View past trips
                    </Button>
                  </Link>
                </div>
              </Card>
            ) : (
              <Card className="divide-y divide-line overflow-hidden">
                {(data.activeTripCards || []).slice(0, 5).map((t) => {
                  const statusDot =
                    t.usagePercent >= 90
                      ? { label: `${t.usagePercent}% used`, dot: '#dc2626' }
                      : t.usagePercent >= 75
                        ? { label: `${t.usagePercent}% used`, dot: '#b45309' }
                        : { label: `${t.usagePercent}% used`, dot: '#15803d' };
                  return (
                    <Link
                      key={t.id}
                      to={`/trips/${t.id}`}
                      className="block space-y-3 p-4 transition-colors duration-150 ease-calm hover:bg-subtle/60 sm:p-5"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="truncate text-sm font-medium text-ink">{t.name}</div>
                          <div className="mt-0.5 text-xs text-muted">
                            {formatDateShort(t.startDate)} – {formatDateShort(t.endDate)} ·{' '}
                            {pluralize(t.memberCount, 'member')}
                          </div>
                        </div>
                        <StatusDot label={statusDot.label} dot={statusDot.dot} />
                      </div>
                      <ProgressBar percent={t.usagePercent} />
                      <div className="flex items-center justify-between text-xs">
                        <span className="num font-mono text-ink">
                          {formatINR(t.spentPaise)}{' '}
                          <span className="text-muted">of {formatINR(t.budgetPaise)}</span>
                        </span>
                        <span className="num font-mono text-muted">
                          {formatINR(t.remainingPaise)} left
                        </span>
                      </div>
                    </Link>
                  );
                })}
              </Card>
            )}
          </div>

          <div className="min-w-0 space-y-3 lg:col-span-5">
            <h2 className="text-sm font-medium text-ink">Recent transactions</h2>
            {data.recentTransactions.length === 0 ? (
              <Card className="p-8 text-center text-xs text-muted">
                No expenses recorded yet
              </Card>
            ) : (
              <Card className="divide-y divide-line overflow-hidden">
                {data.recentTransactions.map((tx) => {
                  const st =
                    TRANSACTION_STATUS_META[tx.status] || TRANSACTION_STATUS_META.USER_REPORTED;
                  return (
                    <Link
                      key={tx.id}
                      to={`/trips/${tx.tripId}/expenses`}
                      className="flex items-center justify-between gap-3 px-4 py-3 transition-colors duration-150 ease-calm hover:bg-subtle/60"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-medium text-ink">{tx.title}</div>
                        <div className="mt-0.5 flex items-center gap-1.5 text-xs text-muted">
                          <span className="truncate">{tx.tripName} ·</span>
                          <PaymentLogo method={tx.paymentMethod} size={13} />
                          <span className="shrink-0">{tx.paymentMethod}</span>
                        </div>
                      </div>
                      <div className="shrink-0 text-right">
                        <div className="num font-mono text-sm font-medium text-ink">
                          {formatINR(tx.amountPaise)}
                        </div>
                        <div className="mt-0.5 flex justify-end">
                          <StatusDot label={st.label} dot={st.dot} />
                        </div>
                      </div>
                    </Link>
                  );
                })}
              </Card>
            )}
          </div>
        </div>
      )}

      <SettlementModal
        settlement={selectedSettlement}
        onClose={() => setSelectedSettlement(null)}
        onUpdated={load}
      />
    </div>
  );
}

function StatCard({ label, value, meta, tone = 'text-muted' }) {
  return (
    <Card className="p-4 sm:p-5">
      <div className="text-xs text-muted">{label}</div>
      <div className="num mt-2 font-mono text-2xl font-medium tracking-tight text-ink sm:text-[28px] sm:leading-none">
        {value}
      </div>
      <div className={`mt-2 text-xs ${tone}`}>{meta}</div>
    </Card>
  );
}
