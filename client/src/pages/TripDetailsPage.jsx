import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { BarChart3, CheckCircle2, HandCoins, Plus, ReceiptText, RotateCcw, Trash2, Users } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { expensesApi, tripsApi } from '../api/endpoints';
import { getApiError } from '../api/client';
import { useConfirm } from '../context/ConfirmContext';
import { useTheme } from '../context/ThemeContext';
import { useToast } from '../context/ToastContext';
import { ChartTooltip } from '../components/ChartTooltip';
import { PaymentLogo } from '../components/PaymentLogo';
import {
  AlertBanner,
  Badge,
  Button,
  Card,
  ExpenseStatusSelect,
  Input,
  PageHeader,
  ProgressBar,
  StatusDot,
  TripDetailsSkeleton,
} from '../components/ui';
import {
  formatDateShort,
  formatINR,
  paiseToInput,
  pluralize,
} from '../utils/money';
import { ROLE_LABEL, TRANSACTION_STATUS_META } from '../utils/constants';

export function TripDetailsPage() {
  const { tripId } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const confirm = useConfirm();
  const { theme } = useTheme();
  const cachedSummary = tripsApi.peekSummary(tripId);
  const [summary, setSummary] = useState(cachedSummary);
  const [editingBudget, setEditingBudget] = useState(false);
  const [budgetInput, setBudgetInput] = useState(
    cachedSummary ? paiseToInput(cachedSummary.budgetPaise) : ''
  );
  const [loading, setLoading] = useState(!cachedSummary);
  const [error, setError] = useState('');

  const load = async () => {
    const hit = tripsApi.peekSummary(tripId);
    if (hit) {
      setSummary(hit);
      setBudgetInput(paiseToInput(hit.budgetPaise));
      setLoading(false);
    } else if (!summary) {
      setLoading(true);
    }
    setError('');
    try {
      const s = await tripsApi.summary(tripId);
      setSummary(s);
      setBudgetInput(paiseToInput(s.budgetPaise));
    } catch (err) {
      if (!hit) setError(getApiError(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [tripId]);

  const handleSaveBudget = async (e) => {
    e.preventDefault();
    try {
      await tripsApi.updateBudget(tripId, { budget: budgetInput.trim() });
      setEditingBudget(false);
      toast.success('Trip budget updated');
      await load();
    } catch (err) {
      setError(getApiError(err));
    }
  };

  const handleToggleCompleted = async () => {
    const completing = trip.status === 'ACTIVE';
    try {
      if (completing) {
        await tripsApi.complete(tripId);
        toast.success('Trip marked as completed');
      } else {
        await tripsApi.reopen(tripId);
        toast.success('Trip reopened');
      }
      await load();
    } catch (err) {
      setError(getApiError(err));
    }
  };

  const handleDeleteTrip = async () => {
    const ok = await confirm({
      title: `Delete "${trip.name}"`,
      message: 'This will permanently delete the trip and all its expenses, splits, and settlements.',
      confirmLabel: 'Delete trip',
      danger: true,
    });
    if (!ok) return;
    try {
      await tripsApi.remove(tripId);
      toast.success(`Deleted ${trip.name}`);
      navigate('/trips');
    } catch (err) {
      setError(getApiError(err));
    }
  };

  const handleExpenseStatusChange = async (expenseId, nextStatus) => {
    const prevStatus = summary?.recentExpenses?.find((row) => row.id === expenseId)?.status;
    try {
      const updated = await expensesApi.update(expenseId, { status: nextStatus });
      setSummary((prev) =>
        prev
          ? {
              ...prev,
              recentExpenses: (prev.recentExpenses || []).map((row) =>
                row.id === expenseId ? { ...row, status: updated.status } : row
              ),
            }
          : prev
      );
      const label = TRANSACTION_STATUS_META[nextStatus]?.label || nextStatus;
      toast.success(`Status updated to ${label}`);
      if (prevStatus === 'REJECTED' || nextStatus === 'REJECTED') {
        tripsApi
          .summary(tripId)
          .then((s) => {
            setSummary(s);
            setBudgetInput(paiseToInput(s.budgetPaise));
          })
          .catch(() => {});
      }
    } catch (err) {
      setError(getApiError(err));
    }
  };

  if (loading) return <TripDetailsSkeleton />;
  if (error) return <AlertBanner tone="danger">{error}</AlertBanner>;

  const { trip } = summary;
  const perms = trip.permissions || {};

  return (
    <div className="space-y-6">
      <PageHeader
        title={trip.name}
        subtitle={`${formatDateShort(trip.startDate)} – ${formatDateShort(trip.endDate)} · ${pluralize(summary.memberCount, 'member')}`}
        actions={
          <>
            <Badge>{ROLE_LABEL[trip.role]}</Badge>
            <Link to={`/trips/${tripId}/expenses/new`} className="hidden sm:block">
              <Button>
                <Plus className="h-4 w-4" />
                Add expense
              </Button>
            </Link>
            {perms.canCompleteTrip && (
              <>
                <Button variant="secondary" size="sm" onClick={handleToggleCompleted}>
                  {trip.status === 'ACTIVE' ? (
                    <>
                      <CheckCircle2 className="h-4 w-4 text-pos" />
                      Mark completed
                    </>
                  ) : (
                    <>
                      <RotateCcw className="h-4 w-4 text-muted" />
                      Reopen
                    </>
                  )}
                </Button>
                {perms.canDeleteTrip && (
                  <Button variant="danger" size="sm" onClick={handleDeleteTrip}>
                    <Trash2 className="h-4 w-4" />
                    Delete
                  </Button>
                )}
              </>
            )}
          </>
        }
      />

      {summary.highestWarning && (
        <AlertBanner tone={summary.highestWarning.threshold >= 90 ? 'danger' : 'warning'}>
          Reached {summary.usagePercent}% of the trip budget ({summary.highestWarning.threshold}% alert)
        </AlertBanner>
      )}

      {/* Compact section navigation */}
      <div className="flex flex-wrap gap-1.5">
        {[
          ['Expenses', `/trips/${tripId}/expenses`, ReceiptText],
          ['Settlements', `/trips/${tripId}/settlements`, HandCoins],
          ['Members', `/trips/${tripId}/members`, Users],
          ['Analytics', `/trips/${tripId}/analytics`, BarChart3],
        ].map(([label, to, Icon]) => (
          <Link key={to} to={to}>
            <Button variant="secondary" size="sm">
              <Icon className="h-4 w-4 text-muted" />
              {label}
            </Button>
          </Link>
        ))}
      </div>

      {/* Stat row — clean numbers */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <Card className="p-4 sm:p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs text-muted">Budget</span>
            {perms.canEditBudget && (
              <button
                type="button"
                onClick={() => setEditingBudget((v) => !v)}
                className="text-xs text-brand hover:underline"
              >
                {editingBudget ? 'Cancel' : 'Edit'}
              </button>
            )}
          </div>
          {editingBudget ? (
            <form onSubmit={handleSaveBudget} className="mt-2 flex gap-2">
              <Input
                value={budgetInput}
                onChange={(e) => setBudgetInput(e.target.value)}
                inputMode="decimal"
                className="h-8 text-xs"
              />
              <Button type="submit" size="sm">
                Save
              </Button>
            </form>
          ) : (
            <div className="num mt-2 font-mono text-2xl font-medium tracking-tight text-ink sm:text-[28px] sm:leading-none">
              {formatINR(summary.budgetPaise)}
            </div>
          )}
        </Card>
        <Card className="p-4 sm:p-5">
          <div className="text-xs text-muted">Spent</div>
          <div className="num mt-2 font-mono text-2xl font-medium tracking-tight text-ink sm:text-[28px] sm:leading-none">
            {formatINR(summary.spentPaise)}
          </div>
          <div className="mt-2 text-xs text-muted">{summary.usagePercent}% of budget</div>
        </Card>
        <Card className="p-4 sm:p-5">
          <div className="text-xs text-muted">Remaining</div>
          <div className="num mt-2 font-mono text-2xl font-medium tracking-tight text-ink sm:text-[28px] sm:leading-none">
            {formatINR(summary.remainingPaise)}
          </div>
          <div className={`mt-2 text-xs ${summary.remainingPaise >= 0 ? 'text-pos' : 'text-neg'}`}>
            {summary.remainingPaise >= 0 ? 'Within budget' : 'Over budget'}
          </div>
        </Card>
        <Card className="p-4 sm:p-5">
          <div className="text-xs text-muted">Expenses</div>
          <div className="num mt-2 font-mono text-2xl font-medium tracking-tight text-ink sm:text-[28px] sm:leading-none">
            {summary.transactionCount}
          </div>
          <div className="mt-2 text-xs text-muted">
            {pluralize(summary.pendingSettlementCount ?? 0, 'pending settlement')}
          </div>
        </Card>
      </div>

      {/* Main budget progress bar */}
      <Card className="p-4 sm:p-5 space-y-2">
        <div className="flex items-center justify-between text-xs">
          <span className="text-ink2">Budget progress</span>
          <span className="num font-mono text-muted">{summary.usagePercent}% used</span>
        </div>
        <ProgressBar percent={summary.usagePercent} height="h-2" />
      </Card>

      {/* Lead chart (7 cols) + recent list (5 cols) */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card className="min-w-0 p-5 lg:col-span-7 space-y-4">
          <h2 className="text-sm font-medium text-ink">Daily spending</h2>
          {(summary.daily || []).length === 0 ? (
            <p className="py-16 text-center text-xs text-muted">
              Add expenses to see daily spending
            </p>
          ) : (
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={(summary.daily || []).map((d) => ({
                    date: formatDateShort(d.date),
                    Spent: d.amountPaise / 100,
                  }))}
                >
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(115,115,115,0.16)" />
                  <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#737373' }} axisLine={false} tickLine={false} />
                  <YAxis
                    tick={{ fontSize: 11, fill: '#737373' }}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(v) => `₹${Number(v).toLocaleString('en-IN')}`}
                    width={56}
                  />
                  <Tooltip
                    cursor={{ fill: 'rgba(115, 115, 115, 0.08)' }}
                    content={<ChartTooltip />}
                  />
                  <Bar
                    dataKey="Spent"
                    fill={theme === 'dark' ? '#2dd4bf' : '#0f766e'}
                    radius={[6, 6, 0, 0]}
                    maxBarSize={48}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>

        <Card className="min-w-0 lg:col-span-5 overflow-hidden">
          <div className="flex items-center justify-between border-b border-line px-5 py-4">
            <h2 className="text-sm font-medium text-ink">Recent expenses</h2>
            <Link
              to={`/trips/${tripId}/expenses`}
              className="text-xs text-muted transition-colors hover:text-ink"
            >
              View all
            </Link>
          </div>
          {summary.recentExpenses.length === 0 ? (
            <p className="py-16 text-center text-xs text-muted">No expenses yet</p>
          ) : (
            <div className="divide-y divide-line">
              {summary.recentExpenses.map((e) => {
                const st = TRANSACTION_STATUS_META[e.status] || TRANSACTION_STATUS_META.USER_REPORTED;
                return (
                  <div
                    key={e.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => navigate(`/trips/${tripId}/expenses/${e.id}/split`)}
                    onKeyDown={(ev) => {
                      if (ev.key === 'Enter' || ev.key === ' ') {
                        ev.preventDefault();
                        navigate(`/trips/${tripId}/expenses/${e.id}/split`);
                      }
                    }}
                    className="flex cursor-pointer items-center justify-between gap-3 px-5 py-3 transition-colors duration-150 ease-calm hover:bg-subtle/60"
                  >
                    <div className="min-w-0">
                      <div className="truncate text-sm font-medium text-ink">{e.title}</div>
                      <div className="mt-0.5 flex items-center gap-1.5 text-xs text-muted">
                        <PaymentLogo method={e.paymentMethod} size={14} />
                        <span className="truncate">
                          {e.paymentMethod} · {e.paidBy?.name || 'Member'}
                        </span>
                      </div>
                    </div>
                    <div className="shrink-0 text-right">
                      <div className="num font-mono text-sm font-medium text-ink">
                        {formatINR(e.amountPaise)}
                      </div>
                      <div
                        className="mt-1 flex justify-end"
                        onClick={(ev) => ev.stopPropagation()}
                      >
                        {perms.canVerifyExpenses ? (
                          <ExpenseStatusSelect
                            size="xs"
                            className="w-[108px]"
                            value={e.status}
                            onChange={(nextStatus) => handleExpenseStatusChange(e.id, nextStatus)}
                          />
                        ) : (
                          <StatusDot label={st.label} dot={st.dot} />
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
