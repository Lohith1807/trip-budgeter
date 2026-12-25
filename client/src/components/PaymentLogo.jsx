import { Banknote, CreditCard, Landmark, Wallet } from 'lucide-react';
import { PAYMENT_LOGO } from '../utils/constants';

export function PaymentLogo({ method, size = 18, className = '' }) {
  const src = PAYMENT_LOGO[method];
  if (src) {
    return (
      <img
        src={src}
        alt={method}
        width={size}
        height={size}
        loading="eager"
        decoding="async"
        className={`shrink-0 object-contain ${className}`}
        style={{ width: size, height: size }}
      />
    );
  }
  const Icon =
    method === 'Cash'
      ? Banknote
      : method === 'Bank transfer'
        ? Landmark
        : method === 'Card'
          ? CreditCard
          : Wallet;
  return (
    <Icon
      className={`shrink-0 text-muted ${className}`}
      style={{ width: Math.max(14, size - 2), height: Math.max(14, size - 2) }}
      aria-hidden="true"
    />
  );
}
