import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { getApiError } from '../api/client';
import { AlertBanner, Button, Card, Input } from '../components/ui';

const TURNSTILE_SCRIPT_SRC =
  'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
const TURNSTILE_SITE_KEY = (import.meta.env.VITE_TURNSTILE_SITE_KEY || '').trim();

let turnstileScriptPromise = null;

function loadTurnstileScript() {
  if (typeof window === 'undefined') return Promise.reject(new Error('No window'));
  if (window.turnstile) return Promise.resolve(window.turnstile);
  if (turnstileScriptPromise) return turnstileScriptPromise;

  turnstileScriptPromise = new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[src="${TURNSTILE_SCRIPT_SRC}"]`);
    if (existing) {
      if (window.turnstile) return resolve(window.turnstile);
      existing.addEventListener('load', () => resolve(window.turnstile), { once: true });
      existing.addEventListener(
        'error',
        () => {
          turnstileScriptPromise = null;
          reject(new Error('Failed to load verification script'));
        },
        { once: true }
      );
      return;
    }

    const script = document.createElement('script');
    script.src = TURNSTILE_SCRIPT_SRC;
    script.async = true;
    script.defer = true;
    script.onload = () => resolve(window.turnstile);
    script.onerror = () => {
      turnstileScriptPromise = null;
      reject(new Error('Failed to load verification script'));
    };
    document.head.appendChild(script);
  });

  return turnstileScriptPromise;
}

export function LoginPage() {
  const { login } = useAuth();
  const { theme } = useTheme();
  const navigate = useNavigate();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [turnstileToken, setTurnstileToken] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const turnstileRef = useRef(null);
  const widgetIdRef = useRef(null);

  useEffect(() => {
    if (!TURNSTILE_SITE_KEY) return undefined;
    let active = true;

    loadTurnstileScript()
      .then((turnstile) => {
        if (!active || !turnstile || !turnstileRef.current) return;
        turnstileRef.current.innerHTML = '';
        widgetIdRef.current = turnstile.render(turnstileRef.current, {
          sitekey: TURNSTILE_SITE_KEY,
          action: 'login',
          theme: theme === 'light' ? 'light' : 'dark',
          size: 'flexible',
          callback: (token) => {
            if (!active) return;
            setTurnstileToken(token);
            setError((prev) =>
              prev.toLowerCase().includes('verification') ? '' : prev
            );
          },
          'expired-callback': () => {
            if (!active) return;
            setTurnstileToken('');
            setError('Verification expired. Please verify again.');
            if (widgetIdRef.current !== null) {
              turnstile.reset(widgetIdRef.current);
            }
          },
          'timeout-callback': () => {
            if (!active) return;
            setTurnstileToken('');
            if (widgetIdRef.current !== null) {
              turnstile.reset(widgetIdRef.current);
            }
          },
          'error-callback': () => {
            if (!active) return;
            setTurnstileToken('');
            setError('Verification check failed. Please retry.');
          },
        });
      })
      .catch(() => {
        if (active) setError('Unable to load Cloudflare verification. Please refresh.');
      });

    return () => {
      active = false;
      if (widgetIdRef.current !== null && window.turnstile) {
        try {
          window.turnstile.remove(widgetIdRef.current);
        } catch {
          // ignore cleanup errors on unmount
        }
        widgetIdRef.current = null;
      }
      setTurnstileToken('');
    };
  }, [theme]);

  const resetWidget = () => {
    setTurnstileToken('');
    if (widgetIdRef.current !== null && window.turnstile) {
      try {
        window.turnstile.reset(widgetIdRef.current);
      } catch {
        // ignore reset errors
      }
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!TURNSTILE_SITE_KEY) {
      return setError('Turnstile site key is not configured.');
    }
    if (!turnstileToken) {
      return setError('Please complete the verification check above.');
    }
    setSubmitting(true);
    try {
      await login({ identifier: identifier.trim(), password, turnstileToken });
      navigate('/', { replace: true });
    } catch (err) {
      setError(getApiError(err, 'Unable to sign in'));
      resetWidget();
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
        {TURNSTILE_SITE_KEY ? (
          <div ref={turnstileRef} className="min-h-[65px] w-full overflow-hidden" />
        ) : (
          <AlertBanner tone="warning">
            Cloudflare Turnstile is not configured. Set VITE_TURNSTILE_SITE_KEY.
          </AlertBanner>
        )}
        <Button
          type="submit"
          loading={submitting}
          disabled={!TURNSTILE_SITE_KEY || !turnstileToken}
          className="w-full"
          size="lg"
        >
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
