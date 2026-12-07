'use client';

import React from 'react';
import Link, { LinkProps } from 'next/link';
import { useRouter } from 'next/navigation';
import { useFormSafety } from './FormSafetyContext';

interface SafeLinkProps extends Omit<React.AnchorHTMLAttributes<HTMLAnchorElement>, keyof LinkProps>, LinkProps {
  children: React.ReactNode;
}

export function SafeLink({ href, onClick, children, ...props }: SafeLinkProps) {
  const router = useRouter();
  const { checkUnsavedChanges } = useFormSafety();

  const handleClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (onClick) {
      onClick(e);
    }
    
    // Allow default link behavior for external links or modified clicks (ctrl/cmd click)
    if (e.defaultPrevented || 
        (typeof href === 'string' && href.startsWith('http')) ||
        e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) {
      return;
    }

    e.preventDefault();
    
    checkUnsavedChanges(() => {
      // Proceed with navigation
      router.push(href.toString());
    });
  };

  return (
    <Link href={href} onClick={handleClick} {...props}>
      {children}
    </Link>
  );
}
