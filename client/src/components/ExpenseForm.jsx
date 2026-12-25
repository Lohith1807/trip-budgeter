import { useMemo, useState } from 'react';
import { Upload, CheckCircle2, AlertTriangle } from 'lucide-react';
import { Button, Card, DatePicker, Input, Select, Avatar, AlertBanner } from './ui';
import { PaymentLogo } from './PaymentLogo';
import { compressReceiptFile, formatBytes } from '../utils/imageCompress';
import { EXPENSE_CATEGORIES, PAYMENT_METHODS, SPLIT_TYPES } from '../utils/constants';
import { formatINR, paiseToInput, parseInrInputToPaise } from '../utils/money';

export function ExpenseForm({
  members = [],
  currentUserId,
  initialExpense = null,
  submitting = false,
  onSubmit,
  onCancel,
}) {
  const [title, setTitle] = useState(initialExpense?.title || '');
  const [amountInput, setAmountInput] = useState(
    initialExpense ? paiseToInput(initialExpense.amountPaise) : ''
  );
  const [category, setCategory] = useState(initialExpense?.category || 'Food');
  const [paymentMethod, setPaymentMethod] = useState(initialExpense?.paymentMethod || 'PhonePe');
  const [upiTransactionId, setUpiTransactionId] = useState(initialExpense?.upiTransactionId || '');
  const [paidBy, setPaidBy] = useState(
    initialExpense?.paidBy?.id || initialExpense?.paidBy || currentUserId || members[0]?.userId || ''
  );
  const [expenseDate, setExpenseDate] = useState(
    initialExpense?.expenseDate
      ? new Date(initialExpense.expenseDate).toISOString().slice(0, 10)
      : new Date().toISOString().slice(0, 10)
  );
  const [notes, setNotes] = useState(initialExpense?.notes || '');
  const [splitType, setSplitType] = useState(
    initialExpense?.splitType === 'CUSTOM_PERCENT'
      ? 'CUSTOM_AMOUNT'
      : initialExpense?.splitType || 'EQUAL'
  );
  const [selectedIds, setSelectedIds] = useState(() => {
    if (initialExpense?.splits?.length) return initialExpense.splits.map((s) => s.userId);
    return members.map((m) => m.userId);
  });
  const [unpaidIds, setUnpaidIds] = useState(() => {
    if (initialExpense) return [];
    const defaultPayer = currentUserId || members[0]?.userId || '';
    return members.filter((m) => m.userId !== defaultPayer).map((m) => m.userId);
  });
  const [customAmounts, setCustomAmounts] = useState(() => {
    const init = {};
    if (initialExpense?.splits?.length) {
      for (const s of initialExpense.splits) init[s.userId] = paiseToInput(s.sharePaise);
    }
    return init;
  });
  const [receiptFile, setReceiptFile] = useState(null);
  const [error, setError] = useState('');

  const amountPaise = useMemo(() => parseInrInputToPaise(amountInput) || 0, [amountInput]);

  const preview = useMemo(() => {
    if (splitType === 'INDIVIDUAL') {
      const target = selectedIds[0] || paidBy;
      return {
        valid: amountPaise > 0 && Boolean(target),
        shares: target ? [{ userId: target, sharePaise: amountPaise }] : [],
        message: 'Assigned to one person',
      };
    }
    if (splitType === 'EQUAL') {
      const count = selectedIds.length;
      if (!count || amountPaise <= 0) {
        return { valid: false, shares: [], message: 'Select participants and enter an amount' };
      }
      const base = Math.floor(amountPaise / count);
      const rem = amountPaise - base * count;
      const shares = selectedIds.map((uid, i) => ({
        userId: uid,
        sharePaise: i < rem ? base + 1 : base,
      }));
      return {
        valid: true,
        shares,
        message: `Exact total ${formatINR(amountPaise, { showDecimals: true })}`,
      };
    }
    if (splitType === 'CUSTOM_AMOUNT') {
      const rows = selectedIds.map((uid) => ({
        userId: uid,
        sharePaise: parseInrInputToPaise(customAmounts[uid] || '0') || 0,
      }));
      const sum = rows.reduce((a, r) => a + r.sharePaise, 0);
      const diff = amountPaise - sum;
      return {
        valid: amountPaise > 0 && rows.length > 0 && diff === 0,
        shares: rows,
        message:
          diff === 0
            ? `Matches ${formatINR(sum, { showDecimals: true })}`
            : `${formatINR(Math.abs(diff), { showDecimals: true })} ${diff > 0 ? 'remaining' : 'over'}`,
      };
    }
    return { valid: false, shares: [], message: '' };
  }, [splitType, selectedIds, amountPaise, paidBy, customAmounts]);

  const toggleParticipant = (uid) => {
    if (splitType === 'INDIVIDUAL') {
      setSelectedIds([uid]);
      return;
    }
    setSelectedIds((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]
    );
  };

  const toggleUnpaid = (uid) => {
    setUnpaidIds((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]
    );
  };

  const unpaidSelected = useMemo(
    () =>
      !initialExpense && splitType !== 'INDIVIDUAL'
        ? selectedIds.filter((uid) => uid !== paidBy && unpaidIds.includes(uid))
        : [],
    [initialExpense, splitType, selectedIds, paidBy, unpaidIds]
  );

  const handleSubmit = (e) => {
    e.preventDefault();
    setError('');
    if (!title.trim() || title.trim().length < 2) {
      return setError('Enter a purchase name');
    }
    if (!amountPaise || amountPaise <= 0) {
      return setError('Enter a valid amount greater than zero');
    }
    if (!preview.valid) {
      return setError(preview.message || 'Check the split shares');
    }

    onSubmit(
      {
        title: title.trim(),
        amountPaise,
        category,
        paymentMethod,
        upiTransactionId: upiTransactionId.trim(),
        paidBy,
        expenseDate,
        notes: notes.trim(),
        splitType,
        participantIds: selectedIds,
        ...(!initialExpense && unpaidSelected.length > 0 ? { unpaidUserIds: unpaidSelected } : {}),
        ...(splitType === 'CUSTOM_AMOUNT'
          ? {
              customShares: selectedIds.map((uid) => ({
                userId: uid,
                sharePaise: parseInrInputToPaise(customAmounts[uid] || '0') || 0,
              })),
            }
          : {}),
      },
      receiptFile
    );
  };

  return (
    <form onSubmit={handleSubmit} className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      <Card className="p-5 sm:p-6 lg:col-span-7 space-y-5">
        <h2 className="text-sm font-medium text-ink">Details</h2>
        {error && <AlertBanner tone="danger">{error}</AlertBanner>}

        <div className="grid gap-4 sm:grid-cols-3">
          <div className="sm:col-span-2">
            <Input
              label="Bill name"
              placeholder="Enter bill name"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
            />
          </div>
          <Input
            label="Amount (INR)"
            placeholder="Enter amount"
            inputMode="decimal"
            value={amountInput}
            onChange={(e) => setAmountInput(e.target.value)}
            required
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <Select label="Category" value={category} onChange={(e) => setCategory(e.target.value)}>
            {EXPENSE_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </Select>
          <DatePicker
            label="Date"
            value={expenseDate}
            onChange={(e) => setExpenseDate(e.target.value)}
          />
          <Select label="Paid by" value={paidBy} onChange={(e) => setPaidBy(e.target.value)}>
            {members.map((m) => (
              <option key={m.userId} value={m.userId}>
                {m.name} {m.userId === currentUserId ? '(You)' : ''}
              </option>
            ))}
          </Select>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Select
            label="Payment method"
            value={paymentMethod}
            onChange={(e) => setPaymentMethod(e.target.value)}
            options={PAYMENT_METHODS.map((m) => ({
              value: m,
              label: m,
              icon: <PaymentLogo method={m} size={18} />,
            }))}
          />
          <Input
            label="UPI reference / UTR (optional)"
            placeholder="Enter reference ID"
            value={upiTransactionId}
            onChange={(e) => setUpiTransactionId(e.target.value)}
          />
        </div>

        <Input
          label="Notes (optional)"
          placeholder="Add a short note"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />

        <label className="flex cursor-pointer items-center gap-3 rounded-lg border border-line bg-subtle p-3.5 transition-colors duration-150 ease-calm hover:border-brand/50">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-line bg-surface text-muted">
            <Upload className="h-4 w-4" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-medium text-ink">
              {receiptFile ? receiptFile.name : 'Attach receipt'}
            </div>
            <div className="text-xs text-muted">
              {receiptFile
                ? `Ready (${formatBytes(receiptFile.size)}) · compressed automatically`
                : 'JPG, PNG, WebP or PDF · compressed before saving to MongoDB'}
            </div>
          </div>
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp,application/pdf"
            className="hidden"
            onChange={async (e) => {
              const raw = e.target.files?.[0];
              if (!raw) return setReceiptFile(null);
              const prepared = await compressReceiptFile(raw);
              setReceiptFile(prepared);
            }}
          />
        </label>
      </Card>

      <Card className="flex flex-col gap-4 p-5 sm:p-6 lg:col-span-5">
        <h2 className="text-sm font-medium text-ink">Split</h2>

        <div className="grid grid-cols-3 gap-1 rounded-lg bg-subtle p-1">
          {SPLIT_TYPES.map((st) => (
            <button
              key={st.value}
              type="button"
              onClick={() => {
                setSplitType(st.value);
                if (st.value === 'INDIVIDUAL') setSelectedIds([paidBy || members[0]?.userId]);
                else if (selectedIds.length === 0) setSelectedIds(members.map((m) => m.userId));
              }}
              className={`h-8 rounded-md px-2 text-xs font-medium transition-colors duration-150 ease-calm ${
                splitType === st.value ? 'bg-surface text-ink shadow-card' : 'text-muted hover:text-ink'
              }`}
            >
              {st.label}
            </button>
          ))}
        </div>

        <div className="flex-1 divide-y divide-line overflow-hidden rounded-lg border border-line">
          {members.map((m) => {
            const checked = selectedIds.includes(m.userId);
            const shareRow = preview.shares.find((s) => s.userId === m.userId);
            return (
              <div
                key={m.userId}
                className={`flex items-center gap-3 px-3 py-2.5 ${checked ? '' : 'opacity-50'}`}
              >
                <input
                  type={splitType === 'INDIVIDUAL' ? 'radio' : 'checkbox'}
                  checked={checked}
                  onChange={() => toggleParticipant(m.userId)}
                  className="h-4 w-4 accent-teal-700"
                />
                <Avatar name={m.name} size="sm" />
                <div className="min-w-0 flex-1 truncate text-sm text-ink">
                  {m.name}
                  {m.userId === paidBy && (
                    <span className="ml-1.5 text-xs text-muted">Payer</span>
                  )}
                </div>
                {checked && splitType === 'CUSTOM_AMOUNT' ? (
                  <input
                    inputMode="decimal"
                    placeholder="0"
                    value={customAmounts[m.userId] ?? ''}
                    onChange={(e) =>
                      setCustomAmounts((prev) => ({ ...prev, [m.userId]: e.target.value }))
                    }
                    className="num h-8 w-24 rounded-md border border-line bg-surface px-2 text-right font-mono text-xs text-ink outline-none focus:border-brand"
                  />
                ) : (
                  <span className="num font-mono text-xs font-medium text-ink">
                    {checked && shareRow
                      ? formatINR(shareRow.sharePaise, { showDecimals: true })
                      : '—'}
                  </span>
                )}
              </div>
            );
          })}
        </div>

        <div className="flex items-center gap-2 rounded-lg border border-line bg-subtle px-3 py-2 text-xs text-ink2">
          {preview.valid ? (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-pos" />
          ) : (
            <AlertTriangle className="h-4 w-4 shrink-0 text-warn" />
          )}
          <span className="num">{preview.message}</span>
        </div>

        {/* Before saving, tick who didn't pay yet so it appears on their home screen */}
        {!initialExpense && splitType !== 'INDIVIDUAL' && selectedIds.filter((uid) => uid !== paidBy).length > 0 && (
          <div className="space-y-2 rounded-lg border border-line bg-subtle/60 p-3">
            <div className="text-xs font-medium text-ink">
              Who didn&apos;t pay yet?
            </div>
            <p className="text-xs text-muted">
              Ticked members will see a payment reminder on their home screen
            </p>
            <div className="space-y-1.5 pt-1">
              {selectedIds
                .filter((uid) => uid !== paidBy)
                .map((uid) => {
                  const m = members.find((x) => x.userId === uid);
                  const sr = preview.shares.find((s) => s.userId === uid);
                  if (!m) return null;
                  const checked = unpaidIds.includes(uid);
                  return (
                    <label
                      key={uid}
                      className="flex cursor-pointer items-center gap-2.5 rounded-md px-2 py-1.5 text-xs transition-colors hover:bg-surface"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleUnpaid(uid)}
                        className="h-4 w-4 accent-teal-700"
                      />
                      <span className="flex-1 truncate text-ink">{m.name}</span>
                      <span className="num font-mono text-muted">
                        {sr ? formatINR(sr.sharePaise, { showDecimals: true }) : '—'}
                      </span>
                    </label>
                  );
                })}
            </div>
            {unpaidSelected.length > 0 && (
              <div className="border-t border-line pt-2 text-xs text-ink2">
                Reminder: <span className="font-medium text-ink">You have to pay</span> for{' '}
                <span className="font-medium text-ink">{title.trim() || 'this expense'}</span>
              </div>
            )}
          </div>
        )}

        <div className="flex gap-2">
          {onCancel && (
            <Button variant="secondary" onClick={onCancel} className="flex-1">
              Cancel
            </Button>
          )}
          <Button type="submit" loading={submitting} className="flex-[2]">
            {initialExpense
              ? 'Save changes'
              : `Save ${amountPaise > 0 ? formatINR(amountPaise) : 'expense'}`}
          </Button>
        </div>
      </Card>
    </form>
  );
}
