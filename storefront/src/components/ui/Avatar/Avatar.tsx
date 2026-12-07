import React from 'react';
import clsx from 'clsx';
import { User } from 'lucide-react';
import styles from './Avatar.module.css';

export interface AvatarProps extends React.HTMLAttributes<HTMLDivElement> {
  src?: string;
  alt?: string;
  initials?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
}

export const Avatar = React.forwardRef<HTMLDivElement, AvatarProps>(
  ({ className, src, alt, initials, size = 'md', ...props }, ref) => {
    const [imageError, setImageError] = React.useState(false);

    return (
      <div ref={ref} className={clsx(styles.avatar, styles[size], className)} {...props}>
        {src && !imageError ? (
          <img
            src={src}
            alt={alt || 'Avatar'}
            className={styles.image}
            onError={() => setImageError(true)}
          />
        ) : initials ? (
          <span className={styles.initials}>{initials.slice(0, 2).toUpperCase()}</span>
        ) : (
          <User className={styles.icon} />
        )}
      </div>
    );
  }
);

Avatar.displayName = 'Avatar';
