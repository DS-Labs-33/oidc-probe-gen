'use client';

import React from 'react';
import { LoadingBlock } from '@/components/ui/Spinner';

export default function Loading() {
  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Edit category</h1>
          <p className="page-subtitle">Loading category details</p>
        </div>
      </div>
      <div className="page-container">
        <LoadingBlock size="xl" text="Loading category details..." minHeight="50vh" />
      </div>
    </div>
  );
}
