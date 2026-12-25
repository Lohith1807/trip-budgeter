import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Compass, Plus } from 'lucide-react';
import { tripsApi } from '../api/endpoints';
import { getApiError } from '../api/client';
import {
  AlertBanner,
  Badge,
  Button,
  Card,
  EmptyState,
  PageHeader,
  ProgressBar,
  StatusDot,
  TripsGridSkeleton,
} from '../components/ui';
import { formatDateShort, formatINR, pluralize } from '../utils/money';
import { ROLE_LABEL } from '../utils/constants';

export function TripsPage() {
  const [trips, setTrips] = useState([]);
  const [filter, setFilter] = useState('ALL');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    setLoading(true);
    tripsApi
      .list(filter === 'ALL' ? undefined : { status: filter })
      .then(setTrips)
      .catch((err) => setError(getApiError(err)))
      .finally(() => setLoading(false));
  }, [filter]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Trips"
        subtitle="Manage budgets, members, and expense history per trip"
        actions={
          <Link to="/trips/new" className="hidden sm:block">
            <Button>
              <Plus className="h-4 w-4" />
              New trip
            </Button>
          </Link>
        }
      />

      <div className="flex flex-wrap gap-1.5">
        {[
          ['ALL', 'All'],
          ['ACTIVE', 'Active'],
          ['COMPLETED', 'Completed'],
        ].map(([tab, label]) => (
          <button
            key={tab}
            type="button"
            onClick={() => setFilter(tab)}
            className={`h-8 rounded-lg border px-3 text-xs font-medium transition-colors duration-150 ease-calm ${
              filter === tab
                ? 'border-line bg-subtle text-ink'
                : 'border-transparent bg-transparent text-muted hover:text-ink'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {error && <AlertBanner tone="danger">{error}</AlertBanner>}

      {loading ? (
        <TripsGridSkeleton showHeader={false} cards={6} />
      ) : trips.length === 0 ? (
        <EmptyState
          icon={Compass}
          title="No trips found"
          description="Create a trip to begin tracking shared expenses"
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
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {trips.map((t) => (
            <Card key={t.id} className="flex flex-col gap-4 p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="truncate text-base font-medium text-ink">{t.name}</h2>
                  <p className="mt-0.5 text-xs text-muted">
                    {formatDateShort(t.startDate)} – {formatDateShort(t.endDate)} ·{' '}
                    {pluralize(t.memberCount, 'member')}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  {t.role && <Badge>{ROLE_LABEL[t.role]}</Badge>}
                  {t.status === 'COMPLETED' && <StatusDot label="Completed" dot="#15803d" />}
                </div>
              </div>
              <ProgressBar percent={t.usagePercent} />
              <div className="flex items-center justify-between text-xs">
                <span className="num font-mono text-ink">
                  {formatINR(t.spentPaise)}{' '}
                  <span className="text-muted">of {formatINR(t.budgetPaise)}</span>
                </span>
                <span className="num font-mono text-muted">{t.usagePercent}% used</span>
              </div>
              <div className="flex gap-2">
                <Link to={`/trips/${t.id}`} className="flex-1">
                  <Button variant="secondary" className="w-full" size="sm">
                    Open trip
                  </Button>
                </Link>
                <Link to={`/trips/${t.id}/expenses/new`}>
                  <Button variant="ghost" size="sm">
                    Add expense
                  </Button>
                </Link>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
