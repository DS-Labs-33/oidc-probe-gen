import React from 'react';
import { theme } from '@dclub/config';

export interface SpacerProps extends React.HTMLAttributes<HTMLDivElement> {
  size: keyof typeof theme.spacing;
  axis?: 'horizontal' | 'vertical';
}

export function Spacer({ size, axis = 'vertical', style, ...props }: SpacerProps) {
  const width = axis === 'horizontal' ? `var(--space-${String(size)})` : '1px';
  const height = axis === 'vertical' ? `var(--space-${String(size)})` : '1px';

  return (
    <div
      style={{
        display: 'block',
        width,
        minWidth: width,
        height,
        minHeight: height,
        ...style,
      }}
      aria-hidden="true"
      {...props}
    />
  );
}
