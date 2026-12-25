import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Pencil } from 'lucide-react';
import { expensesApi, membersApi, tripsApi } from '../api/endpoints';
import { getApiError } from '../api/client';
import { useToast } from '../context/ToastContext';
import { ReceiptPreview } from '../components/ReceiptPreview';
import { PaymentLogo } from '../components/PaymentLogo';
import { AlertBanner, Avatar, Button, Card, PageHeader, SplitDetailsSkeleton, StatusDot } from '../components/ui';
import { formatDateShort, formatINR } from '../utils/money';
import { TRANSACTION_STATUS_META } from '../utils/constants';

export function ExpenseSplitPage() {
  const { tripId, expenseId } = useParams();
  const toast = useToast();
  const navigate = useNavigate();
  const [trip, setTrip] = useState(null);
  const [expense, setExpense] = useState(null);
  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = async () => {
    setLoading(true);
    try {
      const [t, e, m] = await Promise.all([
        tripsApi.get(tripId),
        expensesApi.get(expenseId),
        membersApi.list(tripId),
      ]);
      setTrip(t);
      setExpense(e);
      setMembers(m);
    } catch (err) {
      setError(getApiError(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [tripId, expenseId]);

  const handleStatusChange = async (status) => {
    setError('');
    try {
      await expensesApi.update(expenseId, { status });
      const label = TRANSACTION_STATUS_META[status]?.label || status;
      toast.success(`Marked as ${label}`);
      await load();
    } catch (err) {
      setError(getApiError(err));
    }
  };

  if (loading) return <SplitDetailsSkeleton />;
  if (!expense) return <AlertBanner tone="danger">{error || 'Expense not found'}</AlertBanner>;

  const payerId = expense.paidBy?.id || expense.paidBy;
  const payerName =
    expense.paidBy?.name || members.find((m) => m.userId === payerId)?.name || 'Member';
  const st = TRANSACTION_STATUS_META[expense.status] || TRANSACTION_STATUS_META.USER_REPORTED;
  const canVerify = Boolean(expense?.permissions?.canVerify);

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <PageHeader
        title={expense.title}
        subtitle={
          <span className="inline-flex flex-wrap items-center gap-1.5">
            <span>
              {expense.category} · {formatDateShort(expense.expenseDate)} ·
            </span>
            <span className="inline-flex items-center gap-1 text-ink2">
              <PaymentLogo method={expense.paymentMethod} size={14} />
              {expense.paymentMethod}
            </span>
          </span>
        }
        actions={
          expense.permissions?.canEdit ? (
            <Link to={`/trips/${tripId}/expenses/${expenseId}/edit`}>
              <Button variant="secondary" size="sm">
                <Pencil className="h-4 w-4 text-muted" />
                Edit
              </Button>
            </Link>
          ) : null
        }
      />

      {error && <AlertBanner tone="danger">{error}</AlertBanner>}

      <Card className="p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="text-xs text-muted">Amount</div>
            <div className="num mt-1 font-mono text-3xl font-medium tracking-tight text-ink">
              {formatINR(expense.amountPaise, { showDecimals: true })}
            </div>
            <div className="mt-1.5 text-xs text-muted">
              Paid by <span className="text-ink">{payerName}</span>
            </div>
          </div>
          <div className="text-right space-y-1.5">
            <StatusDot label={st.label} dot={st.dot} />
            {expense.upiTransactionId && (
              <div className="font-mono text-xs text-muted">{expense.upiTransactionId}</div>
            )}
          </div>
        </div>

        {canVerify && (
          <div className="flex flex-wrap items-center gap-1.5 border-t border-line pt-4">
            <span className="mr-2 text-xs text-muted">Status</span>
            {['USER_REPORTED', 'PENDING_VERIFICATION', 'VERIFIED', 'REJECTED'].map((s) => (
              <Button
                key={s}
                variant={expense.status === s ? 'primary' : 'secondary'}
                size="sm"
                onClick={() => handleStatusChange(s)}
              >
                {TRANSACTION_STATUS_META[s].label}
              </Button>
            ))}
          </div>
        )}

        {expense.receipt && <ReceiptPreview receipt={expense.receipt} />}
      </Card>

      <Card className="overflow-hidden">
        <div className="border-b border-line px-5 py-3.5 text-sm font-medium text-ink">
          Shares
        </div>
        <div className="divide-y divide-line">
          {expense.splits.map((sp) => {
            const name =
              sp.userName || members.find((m) => m.userId === sp.userId)?.name || 'Member';
            const isPayer = sp.userId === payerId;
            return (
              <div key={sp.id} className="flex items-center gap-3 px-5 py-3">
                <Avatar name={name} size="md" />
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-medium text-ink">{name}</div>
                  <div className="text-xs text-muted">
                    {isPayer
                      ? 'Own share'
                      : `Owes ${payerName}`}
                  </div>
                </div>
                <div className="num font-mono text-sm font-medium text-ink">
                  {formatINR(sp.sharePaise, { showDecimals: true })}
                </div>
              </div>
            );
          })}
        </div>
        <div className="flex justify-end border-t border-line px-5 py-3">
          <Button variant="secondary" size="sm" onClick={() => navigate(`/trips/${tripId}/settlements`)}>
            View settlements
          </Button>
        </div>
      </Card>
    </div>
  );
}
