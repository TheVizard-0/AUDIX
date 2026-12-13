import React from 'react';

interface SonyraMonogramProps {
  className?: string;
}

/**
 * SONYRA official brand mark: geometric 'S' soundwave ribbon
 * seated inside a tactile circular acoustic emblem.
 */
export const SonyraMonogram: React.FC<SonyraMonogramProps> = ({ className = 'w-6 h-6' }) => {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Tactile outer & inner acoustic rings */}
      <circle
        cx="32"
        cy="32"
        r="28"
        stroke="var(--accent)"
        strokeOpacity="0.22"
        strokeWidth="2"
      />
      <circle
        cx="32"
        cy="32"
        r="23"
        stroke="var(--accent)"
        strokeOpacity="0.1"
        strokeWidth="1.25"
      />

      {/* Harmonic echo ribbon behind primary S curve */}
      <path
        d="M42.5 22.5C40 18.2 35.4 16.5 30.2 17.4C24.2 18.5 20.8 22.8 22 27.6C23.1 32 27.9 33.4 33.4 34.8C38.8 36.2 43.2 38 42.3 43.2C41.4 48.2 36.4 51.2 30.2 50.8C25.3 50.5 21.8 48.4 19.8 45.2"
        stroke="var(--accent-secondary)"
        strokeOpacity="0.38"
        strokeWidth="3.2"
        strokeLinecap="round"
        transform="translate(2.2, 0)"
      />

      {/* Primary Geometric 'S' Soundwave Ribbon */}
      <path
        d="M42.2 21.2C39.6 17.6 34.8 16 29.8 16.9C24 18 20.6 22.2 21.8 27C22.9 31.4 27.6 32.8 33.2 34.2C38.8 35.6 43.2 37.6 42.2 42.8C41.2 47.8 36 50.8 29.8 50.2C25.2 49.8 21.8 47.6 19.8 44.4"
        stroke="var(--accent)"
        strokeWidth="4.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Subtle acoustic pulse ticks flanking the inflection point */}
      <line
        x1="15.5"
        y1="29.5"
        x2="15.5"
        y2="34.5"
        stroke="var(--accent-secondary)"
        strokeWidth="2.8"
        strokeLinecap="round"
      />
      <line
        x1="48.5"
        y1="29.5"
        x2="48.5"
        y2="34.5"
        stroke="var(--accent-secondary)"
        strokeWidth="2.8"
        strokeLinecap="round"
      />
    </svg>
  );
};
