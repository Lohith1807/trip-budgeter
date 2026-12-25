import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Download, Pencil, Plus, ReceiptText, Split, Trash2 } from 'lucide-react';
import { analyticsApi, expensesApi } from '../api/endpoints';
import { getApiError } from '../api/client';
import { useConfirm } from '../context/ConfirmContext';
import { useToast } from '../context/ToastContext';
import {
  AlertBanner,
  Button,
  Card,
  EmptyState,
  ExpenseStatusSelect,
  ListCardSkeleton,
  PageHeader,
  Select,
  StatusDot,
} from '../components/ui';
import { formatDateShort, formatINR, pluralize } from '../utils/money';
import {
  EXPENSE_CATEGORIES,
  PAYMENT_METHODS,
  TRANSACTION_STATUS_META,
} from '../utils/constants';
import { PaymentLogo } from '../components/PaymentLogo';

const CATEGORY_COLORS = [
  '#0f766e',
  '#0284c7',
  '#d97706',
  '#7c3aed',
  '#059669',
  '#db2777',
  '#4f46e5',
  '#ea580c',
  '#737373',
];

export function ExpensesPage() {
  const { tripId } = useParams();
  const toast = useToast();
  const confirm = useConfirm();
  const [filters, setFilters] = useState({ category: '', paymentMethod: '', status: '', search: '' });
  const initialRes = expensesApi.peekList(tripId, { page: 1, limit: 20 });
  const [trip, setTrip] = useState(initialRes?.data?.trip || null);
  const [expenses, setExpenses] = useState(initialRes?.data?.expenses || []);
  const [categoryTotals, setCategoryTotals] = useState(initialRes?.data?.categoryTotals || []);
  const [totalSpentPaise, setTotalSpentPaise] = useState(initialRes?.data?.totalSpentPaise || 0);
  const [meta, setMeta] = useState(initialRes?.meta || { page: 1, totalPages: 1, total: 0 });
  const [loading, setLoading] = useState(!initialRes);
  const [error, setError] = useState('');

  const load = async (page = 1) => {
    const params = { page, limit: 20 };
    if (filters.category) params.category = filters.category;
    if (filters.paymentMethod) params.paymentMethod = filters.paymentMethod;
    if (filters.status) params.status = filters.status;
    if (filters.search.trim()) params.search = filters.search.trim();

    const hit = expensesApi.peekList(tripId, params);
    if (hit) {
      setTrip(hit.data.trip || null);
      setExpenses(hit.data.expenses || []);
      setCategoryTotals(hit.data.categoryTotals || []);
      setTotalSpentPaise(hit.data.totalSpentPaise || 0);
      setMeta(hit.meta || { page: 1, totalPages: 1, total: 0 });
      setLoading(false);
    } else if (expenses.length === 0) {
      setLoading(true);
    }
    setError('');
    try {
      const res = await expensesApi.list(tripId, params);
      setTrip(res.data.trip || null);
      setExpenses(res.data.expenses);
      setCategoryTotals(res.data.categoryTotals || []);
      setTotalSpentPaise(res.data.totalSpentPaise || 0);
      setMeta(res.meta);
    } catch (err) {
      if (!hit) setError(getApiError(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load(1);
  }, [tripId, filters.category, filters.paymentMethod, filters.status]);

  const handleStatusChange = async (id, nextStatus) => {
    try {
      const updated = await expensesApi.update(id, { status: nextStatus });
      setExpenses((prev) => prev.map((row) => (row.id === id ? updated : row)));
      const label = TRANSACTION_STATUS_META[nextStatus]?.label || nextStatus;
      toast.success(`Status updated to ${label}`);
    } catch (err) {
      setError(getApiError(err));
    }
  };

  const handleDelete = async (id) => {
    const ok = await confirm({
      title: 'Delete expense',
      message: 'Are you sure you want to delete this expense and its splits?',
      confirmLabel: 'Delete',
      danger: true,
    });
    if (!ok) return;
    try {
      await expensesApi.remove(id);
      toast.success('Expense deleted');
      await load(meta.page);
    } catch (err) {
      setError(getApiError(err));
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Expenses · ${trip?.name || ''}`}
        subtitle={pluralize(meta.total, 'expense')}
        actions={
          <>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => analyticsApi.exportCsv(tripId, trip?.name)}
            >
              <Download className="h-4 w-4 text-muted" />
              Export CSV
            </Button>
            <Link to={`/trips/${tripId}/expenses/new`}>
              <Button size="sm">
                <Plus className="h-4 w-4" />
                Add expense
              </Button>
            </Link>
          </>
        }
      />

      <Card className="flex flex-wrap gap-2 p-3">
        <input
          placeholder="Search"
          value={filters.search}
          onChange={(e) => setFilters((f) => ({ ...f, search: e.target.value }))}
          onKeyDown={(e) => e.key === 'Enter' && load(1)}
          className="h-9 min-w-[160px] flex-1 rounded-lg border border-line bg-surface px-3 text-sm text-ink placeholder:text-muted outline-none focus:border-brand"
        />
        <Select
          size="filter"
          className="min-w-[140px]"
          value={filters.category}
          onChange={(e) => setFilters((f) => ({ ...f, category: e.target.value }))}
          options={[
            { value: '', label: 'All categories' },
            ...EXPENSE_CATEGORIES.map((c) => ({ value: c, label: c })),
          ]}
        />
        <Select
          size="filter"
          className="min-w-[148px]"
          value={filters.paymentMethod}
          onChange={(e) => setFilters((f) => ({ ...f, paymentMethod: e.target.value }))}
          options={[
            { value: '', label: 'All payments' },
            ...PAYMENT_METHODS.map((m) => ({
              value: m,
              label: m,
              icon: <PaymentLogo method={m} size={16} />,
            })),
          ]}
        />
        <Select
          size="filter"
          className="min-w-[130px]"
          value={filters.status}
          onChange={(e) => setFilters((f) => ({ ...f, status: e.target.value }))}
          options={[
            { value: '', label: 'All statuses' },
            { value: 'USER_REPORTED', label: 'Reported' },
            { value: 'PENDING_VERIFICATION', label: 'Pending' },
            { value: 'VERIFIED', label: 'Verified' },
            { value: 'REJECTED', label: 'Rejected' },
          ]}
        />
        <Button variant="secondary" size="sm" className="h-9" onClick={() => load(1)}>
          Filter
        </Button>
      </Card>

      {categoryTotals.length > 0 && (
        <Card className="p-3.5 sm:p-4 space-y-3">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-medium text-ink">Category spending</span>
            <span className="num font-mono text-muted">
              Total {formatINR(totalSpentPaise)}
            </span>
          </div>
          <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-subtle gap-0.5">
            {categoryTotals.map((ct, idx) => (
              <div
                key={ct.category}
                title={`${ct.category}: ${formatINR(ct.amountPaise)} (${ct.percent}%)`}
                style={{
                  flexGrow: ct.amountPaise,
                  flexBasis: 0,
                  minWidth: '3px',
                  backgroundColor: CATEGORY_COLORS[idx % CATEGORY_COLORS.length],
                }}
                className="h-full transition-opacity duration-150"
              />
            ))}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {categoryTotals.map((ct, idx) => {
              const active = filters.category === ct.category;
              return (
                <button
                  key={ct.category}
                  type="button"
                  onClick={() =>
                    setFilters((f) => ({
                      ...f,
                      category: f.category === ct.category ? '' : ct.category,
                    }))
                  }
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs transition-colors duration-150 ease-calm ${
                    active
                      ? 'border-brand bg-subtle text-ink font-medium'
                      : 'border-line bg-surface text-ink2 hover:bg-subtle hover:text-ink'
                  }`}
                >
                  <span
                    className="h-2 w-2 shrink-0 rounded-full"
                    style={{ backgroundColor: CATEGORY_COLORS[idx % CATEGORY_COLORS.length] }}
                    aria-hidden="true"
                  />
                  <span>{ct.category}</span>
                  <span className="num font-mono font-medium text-ink">
                    {formatINR(ct.amountPaise)}
                  </span>
                  <span className="num text-muted">{ct.percent}%</span>
                </button>
              );
            })}
          </div>
        </Card>
      )}

      {error && <AlertBanner tone="danger">{error}</AlertBanner>}

      {loading ? (
        <ListCardSkeleton rows={5} />
      ) : expenses.length === 0 ? (
        <EmptyState
          icon={ReceiptText}
          title="No expenses yet"
          description="Record a trip expense to track spending and splits"
          action={
            <Link to={`/trips/${tripId}/expenses/new`}>
              <Button>
                <Plus className="h-4 w-4" />
                Add expense
              </Button>
            </Link>
          }
        />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[740px] text-left text-sm">
              <thead className="border-b border-line bg-subtle/60 text-xs font-medium text-muted">
                <tr>
                  <th className="px-4 py-3">Purchase</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Payment</th>
                  <th className="px-4 py-3">Paid by</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Amount</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {expenses.map((e) => {
                  const st =
                    TRANSACTION_STATUS_META[e.status] || TRANSACTION_STATUS_META.USER_REPORTED;
                  return (
                    <tr
                      key={e.id}
                      className="transition-colors duration-150 ease-calm hover:bg-subtle/40"
                    >
                      <td className="px-4 py-3">
                        <div className="font-medium text-ink">{e.title}</div>
                        <div className="mt-0.5 text-xs text-muted">
                          {formatDateShort(e.expenseDate)}
                          {e.receipt && (
                            <Link
                              to={`/trips/${tripId}/expenses/${e.id}/split`}
                              className="ml-2 text-brand hover:underline"
                            >
                              Receipt
                            </Link>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs text-ink2">{e.category}</td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2 text-xs text-ink">
                          <PaymentLogo method={e.paymentMethod} size={16} />
                          <span>{e.paymentMethod}</span>
                        </div>
                        {e.upiTransactionId && (
                          <div className="mt-0.5 font-mono text-xs text-muted">
                            {e.upiTransactionId}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs text-ink2">{e.paidBy?.name || 'Member'}</td>
                      <td className="px-4 py-3">
                        {e.permissions?.canVerify ? (
                          <ExpenseStatusSelect
                            value={e.status}
                            onChange={(nextStatus) => handleStatusChange(e.id, nextStatus)}
                          />
                        ) : (
                          <StatusDot label={st.label} dot={st.dot} />
                        )}
                      </td>
                      <td className="num px-4 py-3 text-right font-mono text-sm font-medium text-ink">
                        {formatINR(e.amountPaise, { showDecimals: true })}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex justify-end gap-1">
                          <Link
                            to={`/trips/${tripId}/expenses/${e.id}/split`}
                            title="Split details"
                            className="rounded-md p-1.5 text-muted transition-colors hover:bg-subtle hover:text-ink"
                          >
                            <Split className="h-4 w-4" />
                          </Link>
                          {e.permissions?.canEdit !== false && (
                            <Link
                              to={`/trips/${tripId}/expenses/${e.id}/edit`}
                              title="Edit expense"
                              className="rounded-md p-1.5 text-muted transition-colors hover:bg-subtle hover:text-ink"
                            >
                              <Pencil className="h-4 w-4" />
                            </Link>
                          )}
                          {e.permissions?.canDelete !== false && (
                            <button
                              type="button"
                              onClick={() => handleDelete(e.id)}
                              title="Delete expense"
                              className="rounded-md p-1.5 text-muted transition-colors hover:bg-subtle hover:text-neg"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {meta.totalPages > 1 && (
            <div className="flex items-center justify-between border-t border-line px-4 py-3 text-xs text-muted">
              <span className="num">
                Page {meta.page} of {meta.totalPages} · {pluralize(meta.total, 'record')}
              </span>
              <div className="flex gap-2">
                <Button variant="secondary" size="sm" disabled={meta.page <= 1} onClick={() => load(meta.page - 1)}>
                  Previous
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={meta.page >= meta.totalPages}
                  onClick={() => load(meta.page + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </Card>
      )}
    </div>
  );
}
