'use client';

import React from 'react';
import { LoadingBlock } from '@/components/ui/Spinner';

export default function Loading() {
  return (
    <div className="page-container">
      <LoadingBlock size="xl" text="Loading product details & variants..." minHeight="60vh" />
    </div>
  );
}
