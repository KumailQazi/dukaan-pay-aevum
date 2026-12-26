import React from 'react';
import { ShieldCheck, Store, AlertTriangle } from 'lucide-react';

export type MerchantTrustLevel = 'verified' | 'registered' | 'unregistered';

export function getMerchantTrustLevel(isRegistered: boolean, isVerified: boolean): MerchantTrustLevel {
  if (isRegistered && isVerified) return 'verified';
  if (isRegistered) return 'registered';
  return 'unregistered';
}

interface MerchantTrustBadgeProps {
  isRegistered: boolean;
  isVerified: boolean;
  className?: string;
}

/**
 * Distinct Confirmation-of-Payee trust tiers:
 *  - verified:     admin-vetted merchant (Emerald shield)
 *  - registered:   self-asserted merchant (Amber/neutral pill)
 *  - unregistered: unknown payee (red warning)
 */
export const MerchantTrustBadge: React.FC<MerchantTrustBadgeProps> = ({
  isRegistered,
  isVerified,
  className = '',
}) => {
  const level = getMerchantTrustLevel(isRegistered, isVerified);

  if (level === 'verified') {
    return (
      <span
        data-testid="trust-badge"
        data-trust-level="verified"
        className={`inline-flex items-center gap-1 font-mono text-[11px] uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-[#DBE7E1] text-[#0C3F35] font-semibold ${className}`}
      >
        <ShieldCheck className="w-3.5 h-3.5 text-[#12574A]" />
        Verified Shop · Admin Vetted
      </span>
    );
  }

  if (level === 'registered') {
    return (
      <span
        data-testid="trust-badge"
        data-trust-level="registered"
        className={`inline-flex items-center gap-1 font-mono text-[11px] uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-[#F4E6C8] text-[#7A5410] font-semibold ${className}`}
      >
        <Store className="w-3.5 h-3.5 text-[#9A6A14]" />
        Registered Shop (Self-Asserted)
      </span>
    );
  }

  return (
    <span
      data-testid="trust-badge"
      data-trust-level="unregistered"
      className={`inline-flex items-center gap-1 font-mono text-[11px] uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-[#F2E2DF] text-[#9A2A24] font-semibold ${className}`}
    >
      <AlertTriangle className="w-3.5 h-3.5 text-[#9A2A24]" />
      Unregistered Payee
    </span>
  );
};
