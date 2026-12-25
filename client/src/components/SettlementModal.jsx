import { useEffect, useState } from 'react';
import { Check, Copy, ExternalLink, X } from 'lucide-react';
import { settlementsApi } from '../api/endpoints';
import { getApiError } from '../api/client';
import { useToast } from '../context/ToastContext';
import { PaymentLogo } from './PaymentLogo';
import { Button, Select, StatusDot } from './ui';
import { formatDateShort, formatINR } from '../utils/money';
import { TRANSACTION_STATUS_META } from '../utils/constants';
import { buildUpiLink, SETTLE_METHOD_OPTIONS, UPI_APP_OPTIONS } from '../utils/upi';

export function SettlementModal({ settlement, onClose, onUpdated }) {
  const toast = useToast();
  const [payApp, setPayApp] = useState('PhonePe');
  const [acting, setActing] = useState(false);

  useEffect(() => {
    if (!settlement) return;
    setPayApp(
      SETTLE_METHOD_OPTIONS.includes(settlement.paymentMethod)
        ? settlement.paymentMethod
        : 'PhonePe'
    );
  }, [settlement?.id]);

  if (!settlement) return null;

  const isCompleted = settlement.status === 'COMPLETED';
  const isRejected = settlement.status === 'REJECTED';
  const isOpen = !isCompleted && !isRejected;
  const stMeta =
    TRANSACTION_STATUS_META[settlement.status] || TRANSACTION_STATUS_META.USER_REPORTED;

  const isUpiMethod = UPI_APP_OPTIONS.includes(payApp);
  const upiLink =
    settlement.direction === 'YOU_OWE' && isOpen && isUpiMethod
      ? buildUpiLink({
          upiHandle: settlement.counterpartyUpiHandle,
          name: settlement.counterpartyName,
          amountPaise: settlement.amountPaise,
          note: settlement.notes || `${settlement.tripName || 'Trip'} settlement`,
          method: payApp,
        })
      : null;

  const handleMarkPaid = async () => {
    setActing(true);
    try {
      await settlementsApi.updateStatus(settlement.id, {
        action: 'MARK_PAID',
        paymentMethod: payApp,
      });
      toast.success(
        `Marked paid (${payApp}) — waiting for ${settlement.counterpartyName} to confirm`
      );
      onClose();
      onUpdated?.();
    } catch (err) {
      toast.error(getApiError(err));
    } finally {
      setActing(false);
    }
  };

  const handleConfirmReceived = async () => {
    setActing(true);
    try {
      await settlementsApi.updateStatus(settlement.id, 'CONFIRM');
      toast.success('Payment confirmed as received');
      onClose();
      onUpdated?.();
    } catch (err) {
      toast.error(getApiError(err));
    } finally {
      setActing(false);
    }
  };

  const handleCopyUpi = async () => {
    if (!settlement.counterpartyUpiHandle) return;
    try {
      await navigator.clipboard.writeText(settlement.counterpartyUpiHandle);
      toast.success('UPI ID copied');
    } catch {
      toast.error('Could not copy UPI ID');
    }
  };

  const heading =
    isCompleted
      ? 'Payment completed'
      : isRejected
        ? 'Payment rejected'
        : settlement.direction === 'YOU_OWE'
          ? 'Payment to send'
          : settlement.direction === 'OWED_TO_YOU'
            ? 'Confirm payment received'
            : 'Settlement details';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      onClick={() => !acting && onClose()}
    >
      <div
        className="w-full max-w-md space-y-5 rounded-2xl border border-line bg-surface p-6 shadow-float toast-enter"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-base font-medium text-ink">{heading}</h3>
            {settlement.tripName && (
              <p className="mt-0.5 text-xs text-muted">{settlement.tripName}</p>
            )}
          </div>
          <button
            type="button"
            disabled={acting}
            onClick={onClose}
            aria-label="Close popup"
            className="rounded-lg p-1.5 text-muted transition-colors hover:bg-subtle hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-2 rounded-lg border border-line bg-subtle p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-muted">
              {settlement.direction === 'YOU_OWE'
                ? `You should pay ${settlement.counterpartyName}`
                : settlement.direction === 'OWED_TO_YOU'
                  ? `${settlement.counterpartyName} should pay you`
                  : `${settlement.fromName} → ${settlement.toName}`}
            </span>
            <StatusDot label={stMeta.label} dot={stMeta.dot} />
          </div>
          <div className="num font-mono text-2xl font-medium tracking-tight text-ink">
            {formatINR(settlement.amountPaise, { showDecimals: true })}
          </div>
          {settlement.notes && (
            <div className="text-xs font-medium text-ink">
              {settlement.direction === 'YOU_OWE'
                ? `Paid for ${settlement.notes}`
                : `For ${settlement.notes}`}
            </div>
          )}
          <div className="flex items-center gap-1.5 text-xs text-muted">
            <PaymentLogo method={settlement.paymentMethod} size={14} />
            <span>{settlement.paymentMethod}</span>
            {settlement.settledDate && <span>· {formatDateShort(settlement.settledDate)}</span>}
            {settlement.upiTransactionId && <span>· Ref {settlement.upiTransactionId}</span>}
          </div>
        </div>

        {isOpen && (settlement.direction === 'OWED_TO_YOU' || settlement.canConfirmAsOwner) ? (
          <>
            <p className="text-sm text-ink2">
              {settlement.status === 'USER_REPORTED'
                ? `${settlement.fromName || settlement.counterpartyName} marked this paid via ${settlement.paymentMethod}. Confirm if received.`
                : `If ${settlement.fromName || settlement.counterpartyName} already paid (Cash or UPI), confirm receipt below`}
            </p>
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button variant="secondary" disabled={acting} onClick={onClose}>
                Not received
              </Button>
              <Button variant="accent" loading={acting} onClick={handleConfirmReceived}>
                <Check className="h-4 w-4" />
                Confirm received
              </Button>
            </div>
          </>
        ) : isOpen && settlement.direction === 'YOU_OWE' ? (
          <div className="space-y-4">
            <Select
              label="How are you paying?"
              value={payApp}
              onChange={(e) => setPayApp(e.target.value)}
              options={SETTLE_METHOD_OPTIONS.map((m) => ({
                value: m,
                label: m,
                icon: <PaymentLogo method={m} size={18} />,
              }))}
            />

            {isUpiMethod &&
              (settlement.counterpartyUpiHandle ? (
                <div className="flex items-center justify-between gap-2 rounded-lg border border-line bg-subtle/60 px-3 py-2 text-xs">
                  <div className="min-w-0">
                    <span className="text-muted">UPI ID: </span>
                    <span className="truncate font-mono text-ink">
                      {settlement.counterpartyUpiHandle}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyUpi}
                    className="inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-ink2 transition-colors hover:bg-surface hover:text-ink"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    Copy
                  </button>
                </div>
              ) : (
                <p className="text-xs text-muted">
                  {settlement.counterpartyName} hasn&apos;t added a UPI ID in Settings yet — you
                  can still pay in Cash and mark it paid below
                </p>
              ))}

            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:flex-wrap sm:justify-end">
              <Button variant="secondary" disabled={acting} onClick={onClose}>
                Close
              </Button>
              {settlement.status === 'PENDING' && (
                <Button variant="secondary" loading={acting} onClick={handleMarkPaid}>
                  <Check className="h-4 w-4 text-pos" />
                  Mark paid ({payApp})
                </Button>
              )}
              {isUpiMethod && upiLink && (
                <a
                  href={upiLink}
                  className="inline-flex h-9 shrink-0 items-center justify-center gap-2 rounded-lg bg-brand px-4 text-sm font-medium text-brand-ink transition-opacity duration-150 ease-calm hover:bg-brand-hover active:scale-[0.98]"
                >
                  <ExternalLink className="h-4 w-4" />
                  Pay now · {formatINR(settlement.amountPaise, { showDecimals: true })}
                </a>
              )}
            </div>
          </div>
        ) : (
          <div className="flex justify-end">
            <Button variant="secondary" onClick={onClose}>
              Close
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
