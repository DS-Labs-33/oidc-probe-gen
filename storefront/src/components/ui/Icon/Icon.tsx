import React from 'react';
import * as LucideIcons from 'lucide-react';

export type IconName = keyof typeof LucideIcons;

export interface IconProps extends LucideIcons.LucideProps {
  name: IconName;
}

export const Icon = React.forwardRef<SVGSVGElement, IconProps>(
  ({ name, size = 24, ...props }, ref) => {
    const LucideIcon = LucideIcons[name] as React.FC<LucideIcons.LucideProps>;

    if (!LucideIcon) {
      return null;
    }

    return <LucideIcon ref={ref} size={size} {...props} />;
  }
);

Icon.displayName = 'Icon';
