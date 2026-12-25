import { useState } from 'react';
import { AlertTriangle, CheckCircle2, Eye, EyeOff, Info, Loader2 } from 'lucide-react';
import { getInitials } from '../../utils/money';

export function Card({ className = '', children, ...props }) {
  return (
    <div
      className={`min-w-0 max-w-full rounded-xl border border-line bg-surface shadow-card transition-colors duration-150 ease-calm ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}

export function Button({
  variant = 'primary',
  size = 'md',
  className = '',
  type = 'button',
  loading = false,
  disabled,
  children,
  ...props
}) {
  const variants = {
    primary:
      'bg-ink text-canvas hover:opacity-90 border border-transparent dark:bg-ink dark:text-canvas',
    accent:
      'bg-brand text-brand-ink hover:bg-brand-hover border border-transparent',
    secondary:
      'bg-surface text-ink border border-line hover:bg-subtle',
    soft:
      'bg-subtle text-ink border border-line hover:opacity-90',
    danger:
      'bg-surface text-neg border border-line hover:bg-subtle',
    ghost:
      'bg-transparent text-ink2 hover:bg-subtle hover:text-ink border border-transparent',
  };
  const sizes = {
    sm: 'h-8 px-3 text-xs rounded-lg gap-1.5',
    md: 'h-9 px-4 text-sm rounded-lg gap-2',
    lg: 'h-11 px-5 text-sm rounded-lg gap-2',
  };
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={`inline-flex shrink-0 items-center justify-center font-medium transition-[background-color,border-color,color,opacity,transform] duration-150 ease-calm active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 disabled:opacity-50 disabled:cursor-not-allowed ${variants[variant]} ${sizes[size]} ${className}`}
      {...props}
    >
      {loading && <Loader2 className="h-4 w-4 animate-spin" />}
      {children}
    </button>
  );
}

/** Quiet signature status indicator: small dot + crisp sentence-case text */
export function StatusDot({ label, dot = '#737373', className = '' }) {
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-normal text-ink2 whitespace-nowrap ${className}`}>
      <span
        className="h-1.5 w-1.5 shrink-0 rounded-full"
        style={{ backgroundColor: dot }}
        aria-hidden="true"
      />
      <span>{label}</span>
    </span>
  );
}

export function Badge({ className = '', children }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border border-line bg-subtle px-2 py-0.5 text-xs font-normal text-ink2 whitespace-nowrap ${className}`}
    >
      {children}
    </span>
  );
}

export function Avatar({ name = '?', size = 'md', className = '' }) {
  const sizes = {
    sm: 'h-7 w-7 text-[11px]',
    md: 'h-8 w-8 text-xs',
    lg: 'h-10 w-10 text-sm',
  };
  return (
    <div
      className={`inline-flex shrink-0 items-center justify-center rounded-full border border-line bg-subtle font-medium text-ink2 ${sizes[size]} ${className}`}
      title={name}
    >
      {getInitials(name)}
    </div>
  );
}

export function ProgressBar({ percent = 0, height = 'h-1.5', className = '' }) {
  const clamped = Math.max(0, Math.min(100, percent));
  const color =
    percent >= 90 ? 'bg-neg' : percent >= 75 ? 'bg-warn' : 'bg-brand';
  return (
    <div className={`w-full overflow-hidden rounded-full bg-subtle ${height} ${className}`}>
      <div
        className={`${height} rounded-full ${color}`}
        style={{ width: `${clamped}%` }}
      />
    </div>
  );
}

export { Select, ExpenseStatusSelect } from './CustomSelect';
export { ActionMenu } from './ActionMenu';
export { DatePicker } from './DatePicker';
export {
  Skeleton,
  PageHeaderSkeleton,
  StatCardsSkeleton,
  ListCardSkeleton,
  TripsGridSkeleton,
  DashboardSkeleton,
  TripDetailsSkeleton,
  FormSkeleton,
  AnalyticsSkeleton,
  MembersPageSkeleton,
  MemberOverviewSkeleton,
  SettlementsSkeleton,
  SplitDetailsSkeleton,
  AppShellSkeleton,
} from './Skeleton';

export function Input({ label, error, type, className = '', ...props }) {
  const [showPassword, setShowPassword] = useState(false);
  const isPassword = type === 'password';
  const inputType = isPassword ? (showPassword ? 'text' : 'password') : type;

  return (
    <label className="block space-y-1.5">
      {label && <span className="block text-xs font-medium text-ink2">{label}</span>}
      <div className="relative">
        <input
          type={inputType}
          className={`h-10 w-full rounded-lg border bg-surface px-3 text-sm text-ink placeholder:text-muted outline-none transition-colors duration-150 ease-calm focus:border-brand focus-visible:ring-2 focus-visible:ring-brand/20 ${
            isPassword ? 'pr-10' : ''
          } ${error ? 'border-neg' : 'border-line'} ${className}`}
          {...props}
        />
        {isPassword && (
          <button
            type="button"
            tabIndex={-1}
            onClick={() => setShowPassword((v) => !v)}
            aria-label={showPassword ? 'Hide password' : 'Show password'}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-muted transition-colors hover:bg-subtle hover:text-ink"
          >
            {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        )}
      </div>
      {error && <span className="block text-xs text-neg">{error}</span>}
    </label>
  );
}

export function AlertBanner({ tone = 'info', children, className = '' }) {
  const accent =
    tone === 'warning'
      ? 'text-warn'
      : tone === 'danger'
        ? 'text-neg'
        : tone === 'success'
          ? 'text-pos'
          : 'text-ink2';
  const Icon =
    tone === 'warning' || tone === 'danger'
      ? AlertTriangle
      : tone === 'success'
        ? CheckCircle2
        : Info;
  return (
    <div
      className={`flex items-start gap-2.5 rounded-lg border border-line bg-subtle px-4 py-3 text-xs sm:text-sm font-normal text-ink2 ${className}`}
    >
      <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${accent}`} />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

export function Spinner({ label = 'Loading' }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-16 text-muted">
      <Loader2 className="h-5 w-5 animate-spin text-ink2" />
      <span className="text-xs">{label}</span>
    </div>
  );
}

export function EmptyState({ icon: Icon, title, description, action }) {
  return (
    <Card className="flex flex-col items-center justify-center p-10 text-center">
      {Icon && (
        <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-lg border border-line bg-subtle text-muted">
          <Icon className="h-5 w-5" />
        </div>
      )}
      <h3 className="text-sm font-medium text-ink">{title}</h3>
      <p className="mt-1 max-w-sm text-xs text-muted">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </Card>
  );
}

export function PageHeader({ title, subtitle, actions }) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <h1 className="truncate text-2xl font-medium tracking-tight text-ink sm:text-[28px] sm:leading-tight">
          {title}
        </h1>
        {subtitle && <p className="mt-1 text-xs sm:text-sm text-muted">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}
