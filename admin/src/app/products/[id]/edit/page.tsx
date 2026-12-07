import React from 'react';
import EditProductClient from './EditProductClient';
import { getBaseApiUrl } from '@/api/client';

export const dynamic = 'force-dynamic';

async function getProduct(id: string) {
  const baseUrls = [
    getBaseApiUrl(),
    'http://localhost:3002/api/v1',
  ].filter(Boolean) as string[];

  const uniqueUrls = Array.from(new Set(baseUrls.map((u) => u.replace(/\/+$/, ''))));

  for (const baseUrl of uniqueUrls) {
    // 1. Try /products/item/:id
    try {
      const res = await fetch(`${baseUrl}/products/item/${encodeURIComponent(id)}`, {
        cache: 'no-store',
        headers: { 'x-admin-override': 'true' },
      });
      if (res.ok) {
        const json = await res.json();
        if (json?.data && !Array.isArray(json.data) && json.data.id) {
          return json.data;
        }
      }
    } catch {
      // try next
    }

    // 2. Try /products/:id fallback
    try {
      const res = await fetch(`${baseUrl}/products/${encodeURIComponent(id)}`, {
        cache: 'no-store',
        headers: { 'x-admin-override': 'true' },
      });
      if (res.ok) {
        const json = await res.json();
        if (json?.data && !Array.isArray(json.data) && json.data.id) {
          return json.data;
        }
      }
    } catch {
      // try next
    }
  }

  return null;
}

export default async function EditProductPage({ params }: { params: { id: string } }) {
  const product = await getProduct(params.id);

  return (
    <div>
      <EditProductClient productId={params.id} initialProduct={product} />
    </div>
  );
}
