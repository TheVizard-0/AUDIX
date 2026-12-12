import React from 'react';

interface AudixMonogramProps {
  className?: string;
}

/**
 * AUDIX official brand mark: geometric 'A' frame enclosing three balanced
 * acoustic soundwave pulses inside a tactile circular emblem.
 */
export const AudixMonogram: React.FC<AudixMonogramProps> = ({ className = 'w-6 h-6' }) => {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <circle
        cx="32"
        cy="32"
        r="28"
        stroke="var(--accent)"
        strokeOpacity="0.22"
        strokeWidth="2"
      />
      <path
        d="M18 46L30.6 17.4C31.1 16.2 32.9 16.2 33.4 17.4L46 46"
        stroke="var(--accent)"
        strokeWidth="4.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <line
        x1="26.5"
        y1="34"
        x2="26.5"
        y2="45"
        stroke="var(--accent)"
        strokeWidth="3.2"
        strokeLinecap="round"
      />
      <line
        x1="32"
        y1="28.5"
        x2="32"
        y2="45"
        stroke="var(--accent-secondary)"
        strokeWidth="3.2"
        strokeLinecap="round"
      />
      <line
        x1="37.5"
        y1="34"
        x2="37.5"
        y2="45"
        stroke="var(--accent)"
        strokeWidth="3.2"
        strokeLinecap="round"
      />
    </svg>
  );
};
