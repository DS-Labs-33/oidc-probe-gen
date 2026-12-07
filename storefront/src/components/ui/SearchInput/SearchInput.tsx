import React from 'react';
import clsx from 'clsx';
import { Search } from 'lucide-react';
import { Input, InputProps } from '../Input';
import styles from './SearchInput.module.css';

export interface SearchInputProps extends Omit<InputProps, 'leftIcon'> {
  onSearch?: (query: string) => void;
}

export const SearchInput = React.forwardRef<HTMLInputElement, SearchInputProps>(
  ({ className, onSearch, onChange, onKeyDown, ...props }, ref) => {
    
    const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
      if (e.key === 'Enter' && onSearch) {
        onSearch(e.currentTarget.value);
      }
      if (onKeyDown) onKeyDown(e);
    };

    return (
      <Input
        ref={ref}
        type="search"
        className={clsx(styles.searchInput, className)}
        leftIcon={<Search size={18} />}
        onChange={onChange}
        onKeyDown={handleKeyDown}
        placeholder="Search..."
        {...props}
      />
    );
  }
);

SearchInput.displayName = 'SearchInput';
