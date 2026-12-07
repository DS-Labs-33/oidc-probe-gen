import React from 'react';
import clsx from 'clsx';
import { ChevronLeft, ChevronRight, MoreHorizontal } from 'lucide-react';
import styles from './Pagination.module.css';
import { IconButton } from '../IconButton';

export interface PaginationProps extends React.HTMLAttributes<HTMLElement> {
  currentPage: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  siblingCount?: number;
}

export const Pagination = React.forwardRef<HTMLElement, PaginationProps>(
  ({ className, currentPage, totalPages, onPageChange, siblingCount = 1, ...props }, ref) => {
    // Generate page numbers
    const getPageNumbers = () => {
      const totalPageNumbers = siblingCount + 5;
      
      if (totalPages >= totalPageNumbers) {
        const leftSiblingIndex = Math.max(currentPage - siblingCount, 1);
        const rightSiblingIndex = Math.min(currentPage + siblingCount, totalPages);
        const shouldShowLeftDots = leftSiblingIndex > 2;
        const shouldShowRightDots = rightSiblingIndex < totalPages - 2;

        if (!shouldShowLeftDots && shouldShowRightDots) {
          const leftItemCount = 3 + 2 * siblingCount;
          const leftRange = Array.from({ length: leftItemCount }, (_, i) => i + 1);
          return [...leftRange, '...', totalPages];
        }

        if (shouldShowLeftDots && !shouldShowRightDots) {
          const rightItemCount = 3 + 2 * siblingCount;
          const rightRange = Array.from({ length: rightItemCount }, (_, i) => totalPages - rightItemCount + i + 1);
          return [1, '...', ...rightRange];
        }

        if (shouldShowLeftDots && shouldShowRightDots) {
          const middleRange = Array.from(
            { length: rightSiblingIndex - leftSiblingIndex + 1 },
            (_, i) => leftSiblingIndex + i
          );
          return [1, '...', ...middleRange, '...', totalPages];
        }
      }

      return Array.from({ length: totalPages }, (_, i) => i + 1);
    };

    const pages = getPageNumbers();

    return (
      <nav ref={ref} aria-label="Pagination" className={clsx(styles.pagination, className)} {...props}>
        <ul className={styles.list}>
          <li>
            <IconButton
              icon={<ChevronLeft size={16} />}
              aria-label="Previous page"
              disabled={currentPage <= 1}
              onClick={() => onPageChange(currentPage - 1)}
              variant="outline"
              size="sm"
            />
          </li>
          {pages.map((page, index) => {
            if (page === '...') {
              return (
                <li key={`ellipsis-${index}`} className={styles.ellipsis}>
                  <MoreHorizontal size={16} />
                </li>
              );
            }

            const pageNumber = page as number;
            const isCurrent = pageNumber === currentPage;

            return (
              <li key={pageNumber}>
                <button
                  className={clsx(styles.pageButton, isCurrent && styles.active)}
                  onClick={() => onPageChange(pageNumber)}
                  aria-current={isCurrent ? 'page' : undefined}
                  aria-label={`Page ${pageNumber}`}
                >
                  {pageNumber}
                </button>
              </li>
            );
          })}
          <li>
            <IconButton
              icon={<ChevronRight size={16} />}
              aria-label="Next page"
              disabled={currentPage >= totalPages}
              onClick={() => onPageChange(currentPage + 1)}
              variant="outline"
              size="sm"
            />
          </li>
        </ul>
      </nav>
    );
  }
);

Pagination.displayName = 'Pagination';
