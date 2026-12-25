import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { getApiError } from '../api/client';
import { AlertBanner, Button, Card, Input } from '../components/ui';

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await login({ identifier: identifier.trim(), password });
      navigate('/', { replace: true });
    } catch (err) {
      setError(getApiError(err, 'Unable to sign in'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Card className="p-6 sm:p-8 space-y-6">
      <div>
        <h2 className="text-xl font-medium tracking-tight text-ink">Sign in</h2>
        <p className="mt-1 text-sm text-muted">Use your phone number or email to continue</p>
      </div>
      {error && <AlertBanner tone="danger">{error}</AlertBanner>}
      <form onSubmit={handleSubmit} className="space-y-4">
        <Input
          label="Phone number or email"
          type="text"
          autoComplete="username"
          placeholder="Enter your phone number or email"
          value={identifier}
          onChange={(e) => setIdentifier(e.target.value)}
          required
        />
        <Input
          label="Password"
          type="password"
          autoComplete="current-password"
          placeholder="Enter password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />
        <Button type="submit" loading={submitting} className="w-full" size="lg">
          Sign in
        </Button>
      </form>
      <p className="text-center text-xs text-muted">
        New to TripSplit?{' '}
        <Link to="/register" className="font-medium text-ink underline underline-offset-2">
          Create account
        </Link>
      </p>
    </Card>
  );
}
