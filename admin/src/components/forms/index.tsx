import React from 'react';
import styles from './forms.module.css';

export function FormSection({ title, description, children, className = '' }: { title: string, description?: string, children: React.ReactNode, className?: string }) {
  return (
    <div className={`${styles.formSection} ${className}`}>
      <h3 className={styles.formSectionTitle}>{title}</h3>
      {description && <p className={styles.formSectionDescription}>{description}</p>}
      {children}
    </div>
  );
}

export function FormGrid({ children, columns = 1 }: { children: React.ReactNode, columns?: 1 | 2 }) {
  return (
    <div className={columns === 2 ? styles.formGridTwoColumns : styles.formGrid}>
      {children}
    </div>
  );
}

export function FormField({ 
  label, 
  hint, 
  error, 
  required, 
  children 
}: { 
  label: string; 
  hint?: string; 
  error?: string; 
  required?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className={styles.formField}>
      <label className={styles.formFieldLabel}>
        <span>{label} {required && <span style={{ color: 'var(--danger)' }}>*</span>}</span>
      </label>
      {children}
      {hint && <p className={styles.formFieldHint}>{hint}</p>}
      {error && <p className={styles.formFieldError}>{error}</p>}
    </div>
  );
}

export function FormActions({ children, leftContent }: { children: React.ReactNode, leftContent?: React.ReactNode }) {
  return (
    <div className={styles.formActions}>
      <div>{leftContent}</div>
      <div style={{ display: 'flex', gap: '1rem' }}>
        {children}
      </div>
    </div>
  );
}
