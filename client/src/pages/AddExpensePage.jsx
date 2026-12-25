import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { expensesApi, membersApi, tripsApi } from '../api/endpoints';
import { getApiError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { ExpenseForm } from '../components/ExpenseForm';
import { AlertBanner, FormSkeleton, PageHeader } from '../components/ui';

export function AddExpensePage() {
  const { tripId } = useParams();
  const { user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [trip, setTrip] = useState(null);
  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([tripsApi.get(tripId), membersApi.list(tripId)])
      .then(([t, m]) => {
        setTrip(t);
        setMembers(m);
      })
      .catch((err) => setError(getApiError(err)))
      .finally(() => setLoading(false));
  }, [tripId]);

  const handleSubmit = async (payload, receiptFile) => {
    setError('');
    setSubmitting(true);
    try {
      const expense = await expensesApi.create({ ...payload, tripId });
      if (receiptFile) {
        await expensesApi.uploadReceipt(expense.id, receiptFile);
      }
      toast.success(`Added ${expense.title}`);
      navigate(`/trips/${tripId}/expenses`);
    } catch (err) {
      setError(getApiError(err));
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <FormSkeleton fields={6} />;

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Add expense · ${trip?.name || ''}`}
        subtitle="Record a purchase, attach a receipt, and split with the group"
      />
      {error && <AlertBanner tone="danger">{error}</AlertBanner>}
      <ExpenseForm
        tripId={tripId}
        members={members}
        currentUserId={user?.id}
        submitting={submitting}
        onSubmit={handleSubmit}
        onCancel={() => navigate(`/trips/${tripId}/expenses`)}
      />
    </div>
  );
}
