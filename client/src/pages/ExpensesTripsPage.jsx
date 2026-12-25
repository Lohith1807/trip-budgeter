import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, Plus, ReceiptText } from 'lucide-react';
import { tripsApi } from '../api/endpoints';
import { getApiError } from '../api/client';
import {
  AlertBanner,
  Button,
  Card,
  EmptyState,
  PageHeader,
  ProgressBar,
  StatusDot,
  TripsGridSkeleton,
} from '../components/ui';
import { formatDateShort, formatINR, pluralize } from '../utils/money';

/**
 * Dedicated /expenses landing view:
 * Lists every trip so the user picks one to open its expense list & add expenses.
 */
export function ExpensesTripsPage() {
  const cached = tripsApi.peekList();
  const [trips, setTrips] = useState(cached || []);
  const [loading, setLoading] = useState(!cached);
  const [error, setError] = useState('');

  useEffect(() => {
    tripsApi
      .list()
      .then((list) => {
        setTrips(list);
        setError('');
      })
      .catch((err) => {
        if (!cached) setError(getApiError(err));
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <TripsGridSkeleton showHeader cards={6} />;
  if (error) return <AlertBanner tone="danger">{error}</AlertBanner>;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Expenses"
        subtitle="Select a trip to view or add expenses"
      />

      {trips.length === 0 ? (
        <EmptyState
          icon={ReceiptText}
          title="No trips yet"
          description="Create a trip first to start recording expenses"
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
        <Card className="divide-y divide-line overflow-hidden">
          {trips.map((t) => {
            const dot =
              t.status === 'COMPLETED'
                ? { label: 'Completed', color: '#15803d' }
                : t.usagePercent >= 90
                  ? { label: `${t.usagePercent}% used`, color: '#dc2626' }
                  : t.usagePercent >= 75
                    ? { label: `${t.usagePercent}% used`, color: '#b45309' }
                    : { label: `${t.usagePercent}% used`, color: '#15803d' };
            return (
              <Link
                key={t.id}
                to={`/trips/${t.id}/expenses`}
                className="flex items-center gap-4 p-4 transition-colors duration-150 ease-calm hover:bg-subtle/60 sm:p-5"
              >
                <div className="min-w-0 flex-1 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="truncate text-sm font-medium text-ink">{t.name}</div>
                      <div className="mt-0.5 text-xs text-muted">
                        {formatDateShort(t.startDate)} – {formatDateShort(t.endDate)} ·{' '}
                        {pluralize(t.expenseCount || 0, 'expense')}
                      </div>
                    </div>
                    <StatusDot label={dot.label} dot={dot.color} />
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
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 text-muted" />
              </Link>
            );
          })}
        </Card>
      )}
    </div>
  );
}
