import React from 'react';
import clsx from 'clsx';
import { Star, StarHalf } from 'lucide-react';
import styles from './Rating.module.css';

export interface RatingProps extends React.HTMLAttributes<HTMLDivElement> {
  value: number;
  max?: number;
  count?: number;
  readonly?: boolean;
}

export const Rating = React.forwardRef<HTMLDivElement, RatingProps>(
  ({ className, value, max = 5, count, readonly = true, ...props }, ref) => {
    const renderStars = () => {
      const stars = [];
      for (let i = 1; i <= max; i++) {
        const isFilled = i <= value;
        const isHalf = !isFilled && i - 0.5 <= value;
        
        stars.push(
          <span key={i} className={clsx(styles.star, (isFilled || isHalf) && styles.filled)}>
            {isHalf ? <StarHalf size={16} fill="currentColor" /> : <Star size={16} fill={isFilled ? 'currentColor' : 'none'} />}
          </span>
        );
      }
      return stars;
    };

    return (
      <div
        ref={ref}
        className={clsx(styles.ratingWrapper, className)}
        role="img"
        aria-label={`Rating: ${value} out of ${max}`}
        {...props}
      >
        <div className={styles.stars}>{renderStars()}</div>
        {count !== undefined && <span className={styles.count}>({count})</span>}
      </div>
    );
  }
);

Rating.displayName = 'Rating';
