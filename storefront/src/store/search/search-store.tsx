'use client';

import React, { createContext, useContext, useMemo, useState } from 'react';
import type { SearchFilters } from '@dclub/types';

interface SearchState {
  query: string;
  filters: SearchFilters;
  setQuery(query: string): void;
  setFilters(filters: SearchFilters): void;
}

const SearchContext = createContext<SearchState | undefined>(undefined);

export function SearchProvider({ children }: { children: React.ReactNode }) {
  const [query, setQuery] = useState('');
  const [filters, setFilters] = useState<SearchFilters>({});
  const value = useMemo(() => ({ query, filters, setQuery, setFilters }), [filters, query]);

  return <SearchContext.Provider value={value}>{children}</SearchContext.Provider>;
}

export function useSearchStore() {
  const context = useContext(SearchContext);

  if (!context) {
    throw new Error('useSearchStore must be used within SearchProvider');
  }

  return context;
}
