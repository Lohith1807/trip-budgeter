import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { tripsApi } from '../api/endpoints';
import { getApiError } from '../api/client';
import { useToast } from '../context/ToastContext';
import { parseInrInputToPaise } from '../utils/money';
import { AlertBanner, Button, Card, DatePicker, Input, PageHeader } from '../components/ui';

export function CreateTripPage() {
  const navigate = useNavigate();
  const toast = useToast();
  const [form, setForm] = useState({
    name: '',
    description: '',
    budget: '',
    startDate: '2026-12-25',
    endDate: '2026-12-27',
  });
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    const budgetPaise = parseInrInputToPaise(form.budget);
    if (budgetPaise === null || budgetPaise < 0) {
      return setError('Enter a valid INR budget');
    }
    setSubmitting(true);
    try {
      const trip = await tripsApi.create({
        name: form.name.trim(),
        description: form.description.trim(),
        currency: 'INR',
        budgetPaise,
        startDate: form.startDate,
        endDate: form.endDate,
      });
      toast.success(`Created ${trip.name}`);
      navigate(`/trips/${trip.id}`);
    } catch (err) {
      setError(getApiError(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-xl space-y-6">
      <PageHeader title="New trip" subtitle="Set your budget target and dates in INR" />
      <Card className="p-5 sm:p-6 space-y-4">
        {error && <AlertBanner tone="danger">{error}</AlertBanner>}
        <form onSubmit={handleSubmit} className="space-y-4">
          <Input
            label="Trip name"
            placeholder="Enter trip name"
            value={form.name}
            onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
            required
          />
          <Input
            label="Budget (INR)"
            placeholder="Enter budget"
            inputMode="decimal"
            value={form.budget}
            onChange={(e) => setForm((f) => ({ ...f, budget: e.target.value }))}
            required
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <DatePicker
              label="Start date"
              value={form.startDate}
              onChange={(e) => setForm((f) => ({ ...f, startDate: e.target.value }))}
            />
            <DatePicker
              label="End date"
              value={form.endDate}
              onChange={(e) => setForm((f) => ({ ...f, endDate: e.target.value }))}
            />
          </div>
          <Input
            label="Description (optional)"
            placeholder="Enter description"
            value={form.description}
            onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => navigate('/trips')}>
              Cancel
            </Button>
            <Button type="submit" loading={submitting}>
              Create trip
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
