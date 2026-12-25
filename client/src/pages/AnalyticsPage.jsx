import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Download } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { analyticsApi } from '../api/endpoints';
import { getApiError } from '../api/client';
import { useTheme } from '../context/ThemeContext';
import { ChartTooltip } from '../components/ChartTooltip';
import { AlertBanner, AnalyticsSkeleton, Button, Card, PageHeader } from '../components/ui';
import { formatINR } from '../utils/money';

export function AnalyticsPage() {
  const { tripId } = useParams();
  const { theme } = useTheme();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    analyticsApi
      .get(tripId)
      .then(setData)
      .catch((err) => setError(getApiError(err)))
      .finally(() => setLoading(false));
  }, [tripId]);

  if (loading) return <AnalyticsSkeleton />;
  if (error) return <AlertBanner tone="danger">{error}</AlertBanner>;

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Analytics · ${data.tripName}`}
        subtitle={`${formatINR(data.spentPaise)} spent of ${formatINR(data.budgetPaise)}`}
        actions={
          <Button
            variant="secondary"
            size="sm"
            onClick={() => analyticsApi.exportCsv(tripId, data.tripName)}
          >
            <Download className="h-4 w-4 text-muted" />
            Export CSV
          </Button>
        }
      />

      {/* Budget threshold row — quiet neutral cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {[75, 90, 100].map((t) => {
          const hit = data.usagePercent >= t;
          return (
            <Card key={t} className="p-4 sm:p-5">
              <div className="text-xs text-muted">{t}% budget mark</div>
              <div className="num mt-2 font-mono text-2xl font-medium tracking-tight text-ink">
                {formatINR(Math.floor((data.budgetPaise * t) / 100))}
              </div>
              <div
                className={`mt-2 text-xs ${
                  hit ? (t >= 90 ? 'text-neg' : 'text-warn') : 'text-muted'
                }`}
              >
                {hit ? `Reached at ${data.usagePercent}%` : 'Not reached'}
              </div>
            </Card>
          );
        })}
      </div>

      {/* One lead chart (8 cols) + quiet ranked category list (4 cols) */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card className="min-w-0 p-5 lg:col-span-8 space-y-4">
          <h2 className="text-sm font-medium text-ink">Member paid vs share</h2>
          <div className="h-80">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={data.members.map((m) => ({
                  name: m.name.split(' ')[0],
                  Paid: m.paidPaise / 100,
                  Share: m.sharePaise / 100,
                }))}
              >
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(115,115,115,0.14)" />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#85858b' }} axisLine={false} tickLine={false} />
                <YAxis
                  tick={{ fontSize: 11, fill: '#85858b' }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => `₹${Number(v).toLocaleString('en-IN')}`}
                />
                <Tooltip
                  cursor={{ fill: 'rgba(115, 115, 115, 0.08)' }}
                  content={<ChartTooltip />}
                />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar
                  dataKey="Paid"
                  fill={theme === 'dark' ? '#2dd4bf' : '#0f766e'}
                  radius={[6, 6, 0, 0]}
                  maxBarSize={44}
                />
                <Bar
                  dataKey="Share"
                  fill={theme === 'dark' ? '#52525b' : '#a1a1aa'}
                  radius={[6, 6, 0, 0]}
                  maxBarSize={44}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="min-w-0 p-5 lg:col-span-4 space-y-4">
          <h2 className="text-sm font-medium text-ink">Categories</h2>
          {data.categories.length === 0 ? (
            <p className="py-12 text-center text-xs text-muted">No category data yet</p>
          ) : (
            <div className="space-y-4">
              {data.categories.map((c, idx) => {
                const pct =
                  data.spentPaise > 0 ? Math.round((c.amountPaise * 100) / data.spentPaise) : 0;
                return (
                  <div key={c.category} className="space-y-1.5">
                    <div className="flex items-baseline justify-between text-xs">
                      <span className="text-ink">{c.category}</span>
                      <span className="num font-mono text-muted">
                        {formatINR(c.amountPaise)} · {pct}%
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-subtle">
                      <div
                        className={`h-1.5 rounded-full ${idx === 0 ? 'bg-brand' : 'bg-muted/50'}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      </div>

      {/* Quiet payment method ranked breakdown */}
      <Card className="p-5 space-y-4">
        <h2 className="text-sm font-medium text-ink">Payment methods</h2>
        {data.paymentMethods.length === 0 ? (
          <p className="py-8 text-center text-xs text-muted">No payments yet</p>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {data.paymentMethods.map((pm, idx) => {
              const pct =
                data.spentPaise > 0 ? Math.round((pm.amountPaise * 100) / data.spentPaise) : 0;
              return (
                <div key={pm.paymentMethod} className="space-y-1.5">
                  <div className="text-xs text-muted">{pm.paymentMethod}</div>
                  <div className="num font-mono text-lg font-medium text-ink">
                    {formatINR(pm.amountPaise)}
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-subtle">
                    <div
                      className={`h-1.5 rounded-full ${idx === 0 ? 'bg-brand' : 'bg-muted/50'}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <div className="num text-xs text-muted">{pct}% of spend</div>
                </div>
              );
            })}
          </div>
        )}
      </Card>
    </div>
  );
}
