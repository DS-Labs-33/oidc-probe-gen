import React from 'react';
import { EmptyState } from '@dclub/ui';

export function EmptyStateView({ title, description }: { title: string; description?: string }) {
  return <EmptyState title={title} description={description} />;
}
