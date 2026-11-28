import React from 'react';
import { BadgeCheck } from 'lucide-react';

interface VerifiedBadgeProps {
  verified?: boolean;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export function VerifiedBadge({ verified, size = 'sm', className = '' }: VerifiedBadgeProps) {
  if (!verified) return null;

  const sizeClass =
    size === 'lg'
      ? 'h-5 w-5'
      : size === 'md'
      ? 'h-4 w-4'
      : 'h-3.5 w-3.5';

  return (
    <span
      title="Verified VIBOOK Account"
      aria-label="Verified account"
      className={`inline-flex items-center justify-center shrink-0 text-blue-600 dark:text-blue-400 ${className}`}
    >
      <BadgeCheck className={`${sizeClass} fill-blue-600 text-white dark:fill-blue-500`} />
    </span>
  );
}
