'use client';

import React, { useState, useEffect } from 'react';
import styles from './ColorInput.module.css';

export interface ColorInputProps {
  value: string; // Expected format: "Name|#HEX" or just "Name"
  onChange: (value: string) => void;
  placeholder?: string;
  required?: boolean;
}

// Helper to convert any valid CSS color string (e.g. "red", "white", "#fff") to a 6-digit hex
function resolveColorToHex(colorName: string): string | null {
  if (typeof document === 'undefined') return null; // SSR safety
  
  const ctx = document.createElement('canvas').getContext('2d');
  if (!ctx) return null;
  
  // Set to a highly specific hex to test if the assignment succeeds
  const testHex = '#123456';
  ctx.fillStyle = testHex;
  ctx.fillStyle = colorName;
  
  const computed = ctx.fillStyle;
  
  // If the assignment failed, it falls back to the testHex
  if (computed === testHex && colorName.toLowerCase() !== testHex) {
    return null; // Invalid color name
  }
  
  return computed;
}

export const ColorInput: React.FC<ColorInputProps> = ({ value, onChange, placeholder = 'e.g. Red', required }) => {
  const [name, setName] = useState('');
  const [hex, setHex] = useState('#000000');

  useEffect(() => {
    if (value) {
      if (value.includes('|')) {
        const [n, h] = value.split('|');
        setName(n);
        if (h && h.startsWith('#')) {
          setHex(h);
        } else {
          setHex('#000000');
        }
      } else {
        setName(value);
        const resolved = resolveColorToHex(value);
        if (resolved) {
          setHex(resolved);
        }
      }
    } else {
      setName('');
    }
  }, [value]);

  const handleChange = (newName: string, newHex: string) => {
    // Capitalize first letter of name
    const formattedName = newName ? newName.charAt(0).toUpperCase() + newName.slice(1) : '';
    setName(formattedName);
    setHex(newHex);
    onChange(`${formattedName}|${newHex}`);
  };

  const handleNameChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const newName = e.target.value;
    const resolvedHex = resolveColorToHex(newName);
    handleChange(newName, resolvedHex || hex);
  };

  const handleHexChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    handleChange(name, e.target.value);
  };

  return (
    <div className={styles.colorInputWrapper}>
      <div className={styles.inputGroup}>
        <div className={styles.pickerWrapper} title="Pick color">
          <input 
            type="color" 
            value={hex} 
            onChange={handleHexChange}
          />
        </div>
        <input
          type="text"
          className="form-input"
          style={{ flex: 1 }}
          placeholder={placeholder}
          value={name}
          onChange={handleNameChange}
          required={required}
        />
      </div>
    </div>
  );
};
