import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { getApiError } from '../api/client';
import { AlertBanner, Button, Card, Input } from '../components/ui';

export function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: '', phone: '', email: '', password: '', upiHandle: '' });
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!form.phone.trim() && !form.email.trim()) {
      return setError('Enter either your phone number or email');
    }
    if (form.password.length < 8) {
      return setError('Password must be at least 8 characters');
    }
    setSubmitting(true);
    try {
      await register({ ...form, defaultCurrency: 'INR' });
      navigate('/', { replace: true });
    } catch (err) {
      setError(getApiError(err, 'Unable to create account'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Card className="p-6 sm:p-8 space-y-6">
      <div>
        <h2 className="text-xl font-medium tracking-tight text-ink">Create account</h2>
        <p className="mt-1 text-sm text-muted">Sign up with your phone number, email, or both</p>
      </div>
      {error && <AlertBanner tone="danger">{error}</AlertBanner>}
      <form onSubmit={handleSubmit} className="space-y-4">
        <Input
          label="Full name"
          placeholder="Enter full name"
          value={form.name}
          onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
          required
        />
        <Input
          label="Phone number"
          type="tel"
          autoComplete="tel"
          placeholder="Enter phone number"
          value={form.phone}
          onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
        />
        <Input
          label="Email (optional if using phone)"
          type="email"
          autoComplete="email"
          placeholder="Enter email"
          value={form.email}
          onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
        />
        <Input
          label="Password"
          type="password"
          placeholder="Enter password (min 8 characters)"
          value={form.password}
          onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
          required
        />
        <Input
          label="UPI handle (optional)"
          placeholder="Enter UPI handle"
          value={form.upiHandle}
          onChange={(e) => setForm((f) => ({ ...f, upiHandle: e.target.value }))}
        />
        <Button type="submit" loading={submitting} className="w-full" size="lg">
          Create account
        </Button>
      </form>
      <p className="text-center text-xs text-muted">
        Already have an account?{' '}
        <Link to="/login" className="font-medium text-ink underline underline-offset-2">
          Sign in
        </Link>
      </p>
    </Card>
  );
}
