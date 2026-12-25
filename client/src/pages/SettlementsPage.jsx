import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Check, HandCoins, ReceiptText, X } from 'lucide-react';
import { expensesApi, settlementsApi } from '../api/endpoints';
import { getApiError } from '../api/client';
import { useToast } from '../context/ToastContext';
import { PaymentLogo } from '../components/PaymentLogo';
import { ReceiptPreview } from '../components/ReceiptPreview';
import { SettlementModal } from '../components/SettlementModal';
import {
  AlertBanner,
  Button,
  Card,
  EmptyState,
  Input,
  PageHeader,
  Select,
  SettlementsSkeleton,
  StatusDot,
} from '../components/ui';
import { formatDateShort, formatINR, pluralize } from '../utils/money';
import { PAYMENT_METHODS, TRANSACTION_STATUS_META } from '../utils/constants';

export function SettlementsPage() {
  const { tripId } = useParams();
  const toast = useToast();
  const cachedBundle = settlementsApi.peekBundle(tripId);
  const cachedExp = expensesApi.peekList(tripId, { limit: 100 });
  const [trip, setTrip] = useState(cachedBundle?.trip || null);
  const [otherMembers, setOtherMembers] = useState(cachedBundle?.otherMembers || []);
  const [settlements, setSettlements] = useState(cachedBundle?.settlements || []);
  const [payments, setPayments] = useState(cachedExp?.data?.expenses || []);
  const [form, setForm] = useState({
    type: 'SHOULD_GIVE', // SHOULD_GIVE (I pay friend) | SHOULD_GET (friend pays me)
    otherUserId: cachedBundle?.otherMembers?.[0]?.userId || '',
    amount: '',
    paymentMethod: 'PhonePe',
    upiTransactionId: '',
    notes: '',
  });
  const [loading, setLoading] = useState(!(cachedBundle && cachedExp));
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [selectedSettlement, setSelectedSettlement] = useState(null);
  const [selectedPayment, setSelectedPayment] = useState(null);

  const load = async () => {
    const hitBundle = settlementsApi.peekBundle(tripId);
    const hitExp = expensesApi.peekList(tripId, { limit: 100 });
    if (hitBundle && hitExp) {
      setTrip(hitBundle.trip || null);
      setOtherMembers(hitBundle.otherMembers || []);
      setSettlements(hitBundle.settlements || []);
      setPayments(hitExp.data?.expenses || []);
      setLoading(false);
    } else {
      setLoading(true);
    }
    try {
      const [bundle, expRes] = await Promise.all([
        settlementsApi.bundle(tripId),
        expensesApi.list(tripId, { limit: 100 }),
      ]);
      const others = bundle.otherMembers || [];
      setTrip(bundle.trip || null);
      setOtherMembers(others);
      setSettlements(bundle.settlements || []);
      setPayments(expRes?.data?.expenses || []);
      if (!form.otherUserId && others[0]) {
        setForm((f) => ({ ...f, otherUserId: others[0].userId }));
      }
    } catch (err) {
      if (!hitBundle) setError(getApiError(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [tripId]);

  const selectedOther =
    otherMembers.find((m) => m.userId === form.otherUserId) || otherMembers[0];

  const handleRecord = async (e) => {
    e.preventDefault();
    setError('');
    if (!selectedOther) {
      return setError('Add another member to the trip first');
    }
    if (!form.amount.trim()) {
      return setError('Enter a valid amount');
    }

    setSubmitting(true);
    try {
      const created = await settlementsApi.create(tripId, {
        type: form.type,
        otherUserId: selectedOther.userId,
        amount: form.amount.trim(),
        paymentMethod: form.paymentMethod,
        upiTransactionId: form.upiTransactionId.trim(),
        notes: form.notes.trim(),
      });
      setForm((f) => ({ ...f, amount: '', upiTransactionId: '', notes: '' }));
      toast.success(
        form.type === 'SHOULD_GIVE'
          ? `Added: pay ${formatINR(created.amountPaise)} to ${selectedOther.name}`
          : `Added: get ${formatINR(created.amountPaise)} from ${selectedOther.name}`
      );
      await load();
    } catch (err) {
      setError(getApiError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleAction = async (e, id, action, paymentMethod) => {
    e.stopPropagation();
    setError('');
    try {
      await settlementsApi.updateStatus(
        id,
        paymentMethod ? { action, paymentMethod } : { action }
      );
      toast.success(
        action === 'CONFIRM'
          ? 'Settlement confirmed'
          : action === 'MARK_PAID'
            ? `Marked paid (${paymentMethod})`
            : 'Settlement rejected'
      );
      await load();
    } catch (err) {
      setError(getApiError(err));
    }
  };

  const openSettlementModal = (st) => {
    const direction =
      st.direction === 'SHOULD_GIVE'
        ? 'YOU_OWE'
        : st.direction === 'SHOULD_GET'
          ? 'OWED_TO_YOU'
          : 'VIEW';
    setSelectedSettlement({
      id: st.id,
      tripName: trip?.name || '',
      direction,
      canConfirmAsOwner: Boolean(st.permissions?.canConfirm),
      counterpartyName:
        st.counterpartyName || st.toUser?.name || st.fromUser?.name || 'Member',
      counterpartyUpiHandle: st.counterpartyUpiHandle || '',
      fromName: st.fromUser?.name || 'Member',
      toName: st.toUser?.name || 'Member',
      amountPaise: st.amountPaise,
      paymentMethod: st.paymentMethod,
      upiTransactionId: st.upiTransactionId,
      notes: st.notes,
      status: st.status,
      settledDate: st.settledDate,
    });
  };

  if (loading) return <SettlementsSkeleton />;

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Settlements · ${trip?.name || ''}`}
        subtitle="Record who should pay whom and tap any payment to view or settle"
      />

      {error && <AlertBanner tone="danger">{error}</AlertBanner>}

      <Card className="p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-medium text-ink">Record settlement</h2>
          <div className="grid grid-cols-2 gap-1 rounded-lg bg-subtle p-1">
            {[
              ['SHOULD_GIVE', 'Should give'],
              ['SHOULD_GET', 'Should get'],
            ].map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setForm((f) => ({ ...f, type: val }))}
                className={`h-8 rounded-md px-3 text-xs font-medium transition-colors duration-150 ease-calm ${
                  form.type === val ? 'bg-surface text-ink shadow-card' : 'text-muted hover:text-ink'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <form onSubmit={handleRecord} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Select
            label={form.type === 'SHOULD_GIVE' ? 'Pay to' : 'Get from'}
            value={selectedOther?.userId || ''}
            onChange={(e) => setForm((f) => ({ ...f, otherUserId: e.target.value }))}
            disabled={otherMembers.length === 0}
          >
            {otherMembers.length === 0 ? (
              <option value="">No other members</option>
            ) : (
              otherMembers.map((m) => (
                <option key={m.userId} value={m.userId}>
                  {m.name}
                </option>
              ))
            )}
          </Select>

          <Input
            label="Amount (INR)"
            placeholder="Enter amount"
            inputMode="decimal"
            value={form.amount}
            onChange={(e) => setForm((f) => ({ ...f, amount: e.target.value }))}
            required
          />

          <Select
            label="Payment method"
            value={form.paymentMethod}
            onChange={(e) => setForm((f) => ({ ...f, paymentMethod: e.target.value }))}
            options={PAYMENT_METHODS.map((m) => ({
              value: m,
              label: m,
              icon: <PaymentLogo method={m} size={18} />,
            }))}
          />

          <Input
            label="UPI reference (optional)"
            placeholder="Enter reference ID"
            value={form.upiTransactionId}
            onChange={(e) => setForm((f) => ({ ...f, upiTransactionId: e.target.value }))}
          />

          <div className="flex flex-col gap-3 sm:col-span-2 lg:col-span-4 sm:flex-row sm:items-center sm:justify-between border-t border-line pt-4">
            <div className="text-xs text-muted">
              {selectedOther && form.amount.trim() ? (
                form.type === 'SHOULD_GIVE' ? (
                  <>
                    Shows on your home screen as payable to{' '}
                    <span className="font-medium text-ink">{selectedOther.name}</span>
                  </>
                ) : (
                  <>
                    Shows on{' '}
                    <span className="font-medium text-ink">{selectedOther.name}</span>
                    &apos;s home screen as payable to you
                  </>
                )
              ) : form.type === 'SHOULD_GIVE' ? (
                'Choose who you need to send money to'
              ) : (
                'Choose who needs to send money to you'
              )}
            </div>
            <Button type="submit" loading={submitting} disabled={otherMembers.length === 0}>
              {form.type === 'SHOULD_GIVE' ? 'Add should give' : 'Add should get'}
            </Button>
          </div>
        </form>
      </Card>

      {/* Settlements & repayments list — tap any row to open popup */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-medium text-ink">Settlements & repayments</h2>
          <span className="text-xs text-muted">{pluralize(settlements.length, 'item')}</span>
        </div>

        {settlements.length === 0 ? (
          <EmptyState
            icon={HandCoins}
            title="No settlements yet"
            description="Record a payment to send or receive above"
          />
        ) : (
          <Card className="divide-y divide-line overflow-hidden">
            {settlements.map((st) => {
              const meta =
                TRANSACTION_STATUS_META[st.status] || TRANSACTION_STATUS_META.USER_REPORTED;
              const perms = st.permissions || {};

              return (
                <div
                  key={st.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => openSettlementModal(st)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      openSettlementModal(st);
                    }
                  }}
                  className="flex cursor-pointer items-center justify-between gap-3 px-4 py-3.5 transition-colors duration-150 ease-calm hover:bg-subtle/60"
                >
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium text-ink">
                      {st.direction === 'SHOULD_GIVE'
                        ? `You should pay ${st.toUser?.name}`
                        : st.direction === 'SHOULD_GET'
                          ? `${st.fromUser?.name} should pay you`
                          : `${st.fromUser?.name} to ${st.toUser?.name}`}
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-muted">
                      <span>{st.typeLabel || 'Settlement'}</span>
                      <span>· {formatDateShort(st.settledDate)}</span>
                      <span className="inline-flex items-center gap-1">
                        · <PaymentLogo method={st.paymentMethod} size={13} />
                        {st.paymentMethod}
                      </span>
                      {st.notes && <span className="truncate">· {st.notes}</span>}
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2.5">
                    <div className="text-right">
                      <div
                        className={`num font-mono text-sm font-medium ${
                          st.direction === 'SHOULD_GIVE' && st.isOpen
                            ? 'text-neg'
                            : st.direction === 'SHOULD_GET' && st.isOpen
                              ? 'text-pos'
                              : 'text-ink'
                        }`}
                      >
                        {formatINR(st.amountPaise, { showDecimals: true })}
                      </div>
                      <div className="mt-0.5 flex justify-end">
                        <StatusDot label={meta.label} dot={meta.dot} />
                      </div>
                    </div>

                    {/* Desktop quick buttons; mobile taps row to open popup */}
                    <div className="hidden items-center gap-1.5 sm:flex">
                      {perms.canMarkPaid && st.status === 'PENDING' && (
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={(e) => handleAction(e, st.id, 'MARK_PAID', 'Cash')}
                        >
                          <Check className="h-3.5 w-3.5 text-pos" />
                          Paid in cash
                        </Button>
                      )}
                      {perms.canConfirm && (
                        <>
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={(e) => handleAction(e, st.id, 'CONFIRM')}
                          >
                            <Check className="h-3.5 w-3.5 text-pos" />
                            Confirm
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={(e) => handleAction(e, st.id, 'REJECT')}
                            aria-label="Reject settlement"
                          >
                            <X className="h-3.5 w-3.5 text-muted" />
                          </Button>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </Card>
        )}
      </div>

      {/* Trip payments list — all recorded payments for this trip; tap any row for popup */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-medium text-ink">Trip payments</h2>
          <span className="text-xs text-muted">{pluralize(payments.length, 'payment')}</span>
        </div>

        {payments.length === 0 ? (
          <EmptyState
            icon={ReceiptText}
            title="No trip payments yet"
            description="Expenses paid during this trip will appear here"
          />
        ) : (
          <Card className="divide-y divide-line overflow-hidden">
            {payments.map((p) => {
              const stMeta =
                TRANSACTION_STATUS_META[p.status] || TRANSACTION_STATUS_META.USER_REPORTED;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setSelectedPayment(p)}
                  className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors duration-150 ease-calm hover:bg-subtle/60"
                >
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium text-ink">{p.title}</div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-muted">
                      <span>Paid by {p.paidBy?.name || 'Member'}</span>
                      <span>· {formatDateShort(p.expenseDate)}</span>
                      <span className="inline-flex items-center gap-1">
                        · <PaymentLogo method={p.paymentMethod} size={13} />
                        {p.paymentMethod}
                      </span>
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <div className="num font-mono text-sm font-medium text-ink">
                      {formatINR(p.amountPaise, { showDecimals: true })}
                    </div>
                    <div className="mt-0.5 flex justify-end">
                      <StatusDot label={stMeta.label} dot={stMeta.dot} />
                    </div>
                  </div>
                </button>
              );
            })}
          </Card>
        )}
      </div>

      {/* Settlement pay/confirm/details popup */}
      <SettlementModal
        settlement={selectedSettlement}
        onClose={() => setSelectedSettlement(null)}
        onUpdated={load}
      />

      {/* Trip payment details popup */}
      {selectedPayment && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => setSelectedPayment(null)}
        >
          <div
            className="max-h-[88vh] w-full max-w-md space-y-4 overflow-y-auto rounded-2xl border border-line bg-surface p-6 shadow-float toast-enter"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h3 className="truncate text-base font-medium text-ink">
                  {selectedPayment.title}
                </h3>
                <p className="mt-0.5 text-xs text-muted">
                  {selectedPayment.category} · {formatDateShort(selectedPayment.expenseDate)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedPayment(null)}
                aria-label="Close popup"
                className="rounded-lg p-1.5 text-muted transition-colors hover:bg-subtle hover:text-ink"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-2 rounded-lg border border-line bg-subtle p-4">
              <div className="flex items-center justify-between text-xs text-muted">
                <span>Paid by {selectedPayment.paidBy?.name || 'Member'}</span>
                <StatusDot
                  label={
                    (
                      TRANSACTION_STATUS_META[selectedPayment.status] ||
                      TRANSACTION_STATUS_META.USER_REPORTED
                    ).label
                  }
                  dot={
                    (
                      TRANSACTION_STATUS_META[selectedPayment.status] ||
                      TRANSACTION_STATUS_META.USER_REPORTED
                    ).dot
                  }
                />
              </div>
              <div className="num font-mono text-2xl font-medium tracking-tight text-ink">
                {formatINR(selectedPayment.amountPaise, { showDecimals: true })}
              </div>
              <div className="flex items-center gap-1.5 text-xs text-muted">
                <PaymentLogo method={selectedPayment.paymentMethod} size={14} />
                <span>{selectedPayment.paymentMethod}</span>
                {selectedPayment.upiTransactionId && (
                  <span>· Ref {selectedPayment.upiTransactionId}</span>
                )}
              </div>
              {selectedPayment.notes && (
                <p className="text-xs text-ink2">{selectedPayment.notes}</p>
              )}
            </div>

            {selectedPayment.receipt && <ReceiptPreview receipt={selectedPayment.receipt} />}

            {selectedPayment.splits?.length > 0 && (
              <div className="space-y-2">
                <div className="text-xs font-medium text-muted">Split breakdown</div>
                <div className="divide-y divide-line overflow-hidden rounded-lg border border-line">
                  {selectedPayment.splits.map((sp) => (
                    <div
                      key={sp.userId}
                      className="flex items-center justify-between px-3 py-2 text-xs"
                    >
                      <span className="text-ink">{sp.userName || 'Member'}</span>
                      <span className="num font-mono text-ink">
                        {formatINR(sp.sharePaise, { showDecimals: true })}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-1">
              <Link to={`/trips/${tripId}/expenses/${selectedPayment.id}/split`}>
                <Button variant="secondary" size="sm">
                  View split
                </Button>
              </Link>
              <Button size="sm" onClick={() => setSelectedPayment(null)}>
                Close
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
