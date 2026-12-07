'use client';

import React from 'react';
import { LoadingBlock } from '@/components/ui/Spinner';

export default function Loading() {
  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Community reels</h1>
          <p className="page-subtitle">Loading reel library</p>
        </div>
      </div>
      <div className="page-container">
        <LoadingBlock size="xl" text="Loading community reels..." minHeight="50vh" />
      </div>
    </div>
  );
}
