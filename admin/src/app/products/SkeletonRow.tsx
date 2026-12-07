import React from 'react';
import { Spinner } from '../../components/ui/Spinner';

export default function SkeletonRow() {
  return (
    <tr style={{ borderBottom: '1px solid var(--border)' }}>
      <td colSpan={6} style={{ padding: '2rem 1.25rem', textAlign: 'center' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <Spinner size="md" />
        </div>
      </td>
    </tr>
  );
}
