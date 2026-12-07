'use client';

import React from 'react';

export interface SpinnerProps {
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  color?: string;
  className?: string;
  style?: React.CSSProperties;
}

const sizeMap = {
  xs: 12,
  sm: 16,
  md: 24,
  lg: 36,
  xl: 48,
};

const strokeMap = {
  xs: 2.2,
  sm: 2.5,
  md: 2.8,
  lg: 3,
  xl: 3.2,
};

export function Spinner({
  size = 'md',
  color = 'currentColor',
  className = '',
  style = {},
}: SpinnerProps) {
  const dimension = sizeMap[size];
  const strokeWidth = strokeMap[size];
  const radius = (dimension - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const strokeDasharray = `${circumference * 0.75} ${circumference * 0.25}`;

  return (
    <svg
      width={dimension}
      height={dimension}
      viewBox={`0 0 ${dimension} ${dimension}`}
      className={`admin-spinner ${className}`}
      style={{
        display: 'inline-block',
        verticalAlign: 'middle',
        color,
        ...style,
      }}
      xmlns="http://www.w3.org/2000/svg"
      role="status"
      aria-label="Loading"
    >
      {/* Background Track */}
      <circle
        cx={dimension / 2}
        cy={dimension / 2}
        r={radius}
        fill="none"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        opacity={0.15}
      />
      {/* Active Spinning Arc */}
      <circle
        cx={dimension / 2}
        cy={dimension / 2}
        r={radius}
        fill="none"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeDasharray={strokeDasharray}
      />
    </svg>
  );
}

export function LoadingBlock({
  text,
  size = 'lg',
  minHeight = '240px',
}: {
  text?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  minHeight?: string;
}) {
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '2.5rem 1rem',
        minHeight,
        width: '100%',
        color: 'var(--text-secondary)',
        gap: '0.75rem',
      }}
    >
      <Spinner size={size} color="var(--primary)" />
      {text && (
        <span
          style={{
            fontSize: '0.8125rem',
            fontWeight: 500,
            color: 'var(--text-secondary)',
            letterSpacing: '-0.01em',
          }}
        >
          {text}
        </span>
      )}
    </div>
  );
}

export default Spinner;
