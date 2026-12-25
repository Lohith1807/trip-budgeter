import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { expensesApi, membersApi, tripsApi } from '../api/endpoints';
import { getApiError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { ExpenseForm } from '../components/ExpenseForm';
import { AlertBanner, FormSkeleton, PageHeader } from '../components/ui';

export function EditExpensePage() {
  const { tripId, expenseId } = useParams();
  const { user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [expense, setExpense] = useState(null);
  const [trip, setTrip] = useState(null);
  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([tripsApi.get(tripId), membersApi.list(tripId), expensesApi.get(expenseId)])
      .then(([t, m, e]) => {
        setTrip(t);
        setMembers(m);
        setExpense(e);
      })
      .catch((err) => setError(getApiError(err)))
      .finally(() => setLoading(false));
  }, [tripId, expenseId]);

  const handleSubmit = async (payload, receiptFile) => {
    setError('');
    setSubmitting(true);
    try {
      await expensesApi.update(expenseId, payload);
      if (receiptFile) {
        await expensesApi.uploadReceipt(expenseId, receiptFile);
      }
      toast.success('Expense updated');
      navigate(`/trips/${tripId}/expenses`);
    } catch (err) {
      setError(getApiError(err));
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <FormSkeleton fields={6} />;
  if (!expense) return <AlertBanner tone="danger">{error || 'Expense not found'}</AlertBanner>;

  return (
    <div className="space-y-6">
      <PageHeader title={`Edit expense · ${trip?.name || ''}`} subtitle={expense.title} />
      {error && <AlertBanner tone="danger">{error}</AlertBanner>}
      <ExpenseForm
        tripId={tripId}
        members={members}
        currentUserId={user?.id}
        initialExpense={expense}
        submitting={submitting}
        onSubmit={handleSubmit}
        onCancel={() => navigate(`/trips/${tripId}/expenses`)}
      />
    </div>
  );
}
