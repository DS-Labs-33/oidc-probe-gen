'use client';

import React, { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight, X } from 'lucide-react';
import styles from './DatePicker.module.css';

export interface DatePickerProps {
  value?: string; // 'YYYY-MM-DD'
  onChange: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  minDate?: string; // 'YYYY-MM-DD'
  maxDate?: string; // 'YYYY-MM-DD'
  className?: string;
  id?: string;
}

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

export const DatePicker: React.FC<DatePickerProps> = ({
  value = '',
  onChange,
  placeholder = 'Select date of birth',
  disabled = false,
  minDate = '1920-01-01',
  maxDate,
  className,
  id,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  // Parse value safe from timezone offset
  const parsedValue = useMemo(() => {
    if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
    const [y, m, d] = value.split('-').map(Number);
    return { year: y, month: m - 1, day: d };
  }, [value]);

  const today = useMemo(() => {
    const now = new Date();
    return {
      year: now.getFullYear(),
      month: now.getMonth(),
      day: now.getDate(),
    };
  }, []);

  const defaultViewYear = useMemo(() => {
    if (parsedValue) return parsedValue.year;
    // For date of birth, default view to ~20 years ago so users don't have to scroll from today
    return Math.max(1920, today.year - 20);
  }, [parsedValue, today.year]);

  const [viewYear, setViewYear] = useState<number>(defaultViewYear);
  const [viewMonth, setViewMonth] = useState<number>(parsedValue ? parsedValue.month : 0);

  // Sync view when parsedValue changes
  useEffect(() => {
    if (parsedValue) {
      setViewYear(parsedValue.year);
      setViewMonth(parsedValue.month);
    }
  }, [parsedValue]);

  // Handle outside click to close popover
  useEffect(() => {
    if (!isOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const currentYear = today.year;
  const minYear = useMemo(() => {
    if (minDate && /^\d{4}/.test(minDate)) return Number(minDate.slice(0, 4));
    return 1920;
  }, [minDate]);

  const maxYear = useMemo(() => {
    if (maxDate && /^\d{4}/.test(maxDate)) return Number(maxDate.slice(0, 4));
    return currentYear;
  }, [maxDate, currentYear]);

  // Year choices sorted descending for instant birth year picking
  const yearOptions = useMemo(() => {
    const list: number[] = [];
    for (let y = maxYear; y >= minYear; y--) {
      list.push(y);
    }
    return list;
  }, [minYear, maxYear]);

  const daysInMonth = useMemo(() => {
    return new Date(viewYear, viewMonth + 1, 0).getDate();
  }, [viewYear, viewMonth]);

  const firstDayOfWeek = useMemo(() => {
    return new Date(viewYear, viewMonth, 1).getDay();
  }, [viewYear, viewMonth]);

  const daysInPrevMonth = useMemo(() => {
    return new Date(viewYear, viewMonth, 0).getDate();
  }, [viewYear, viewMonth]);

  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      if (viewYear > minYear) {
        setViewYear(viewYear - 1);
        setViewMonth(11);
      }
    } else {
      setViewMonth(viewMonth - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      if (viewYear < maxYear) {
        setViewYear(viewYear + 1);
        setViewMonth(0);
      }
    } else {
      setViewMonth(viewMonth + 1);
    }
  };

  const handleSelectDay = (day: number) => {
    const formatted = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    onChange(formatted);
    setIsOpen(false);
  };

  const handleClear = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    onChange('');
  };

  const isDayDisabled = useCallback(
    (day: number) => {
      const dateStr = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      if (minDate && dateStr < minDate) return true;
      if (maxDate && dateStr > maxDate) return true;
      return false;
    },
    [viewYear, viewMonth, minDate, maxDate]
  );

  const displayFormattedValue = useMemo(() => {
    if (!parsedValue) return '';
    const monthShort = MONTH_NAMES[parsedValue.month].slice(0, 3);
    return `${String(parsedValue.day).padStart(2, '0')} ${monthShort} ${parsedValue.year}`;
  }, [parsedValue]);

  return (
    <div ref={containerRef} className={`${styles.wrapper} ${className || ''}`}>
      <button
        id={id}
        type="button"
        disabled={disabled}
        onClick={() => !disabled && setIsOpen((prev) => !prev)}
        className={`${styles.trigger} ${isOpen ? styles.triggerOpen : ''}`}
        aria-haspopup="dialog"
        aria-expanded={isOpen}
      >
        <span className={displayFormattedValue ? styles.valueText : styles.placeholder}>
          {displayFormattedValue || placeholder}
        </span>

        <span className={styles.actions}>
          {value && !disabled && (
            <span
              role="button"
              tabIndex={0}
              title="Clear date"
              className={styles.clearBtn}
              onClick={handleClear}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  handleClear();
                }
              }}
            >
              <X size={14} />
            </span>
          )}
          <span className={styles.calendarIcon}>
            <CalendarIcon size={16} />
          </span>
        </span>
      </button>

      {isOpen && (
        <div className={styles.popover} role="dialog" aria-label="Choose date">
          {/* Header with Month & Year Selectors */}
          <div className={styles.header}>
            <button
              type="button"
              className={styles.navBtn}
              onClick={handlePrevMonth}
              disabled={viewYear === minYear && viewMonth === 0}
              aria-label="Previous month"
            >
              <ChevronLeft size={16} />
            </button>

            <div className={styles.selectors}>
              <select
                className={`${styles.select} ${styles.monthSelect}`}
                value={viewMonth}
                onChange={(e) => setViewMonth(Number(e.target.value))}
                aria-label="Month"
              >
                {MONTH_NAMES.map((name, index) => (
                  <option key={name} value={index}>
                    {name}
                  </option>
                ))}
              </select>

              <select
                className={`${styles.select} ${styles.yearSelect}`}
                value={viewYear}
                onChange={(e) => setViewYear(Number(e.target.value))}
                aria-label="Year"
              >
                {yearOptions.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              className={styles.navBtn}
              onClick={handleNextMonth}
              disabled={viewYear === maxYear && viewMonth === 11}
              aria-label="Next month"
            >
              <ChevronRight size={16} />
            </button>
          </div>

          {/* Weekday Row */}
          <div className={styles.weekdays}>
            {WEEKDAYS.map((day) => (
              <span key={day} className={styles.weekday}>
                {day}
              </span>
            ))}
          </div>

          {/* Days Grid */}
          <div className={styles.grid}>
            {/* Leading days from previous month */}
            {Array.from({ length: firstDayOfWeek }).map((_, i) => {
              const prevDay = daysInPrevMonth - firstDayOfWeek + i + 1;
              return (
                <button
                  key={`prev-${i}`}
                  type="button"
                  className={`${styles.dayBtn} ${styles.outsideMonth}`}
                  disabled
                >
                  {prevDay}
                </button>
              );
            })}

            {/* Current month days */}
            {Array.from({ length: daysInMonth }).map((_, i) => {
              const day = i + 1;
              const isSelected =
                parsedValue !== null &&
                parsedValue.year === viewYear &&
                parsedValue.month === viewMonth &&
                parsedValue.day === day;

              const isToday =
                today.year === viewYear && today.month === viewMonth && today.day === day;

              const isDisabled = isDayDisabled(day);

              return (
                <button
                  key={`day-${day}`}
                  type="button"
                  disabled={isDisabled}
                  onClick={() => handleSelectDay(day)}
                  className={`${styles.dayBtn} ${isSelected ? styles.selected : ''} ${
                    isToday ? styles.today : ''
                  }`}
                >
                  {day}
                </button>
              );
            })}
          </div>

          {/* Footer Actions */}
          <div className={styles.footer}>
            <button
              type="button"
              className={styles.footerBtn}
              onClick={() => {
                const todayFormatted = `${today.year}-${String(today.month + 1).padStart(2, '0')}-${String(
                  today.day
                ).padStart(2, '0')}`;
                if (!maxDate || todayFormatted <= maxDate) {
                  onChange(todayFormatted);
                  setIsOpen(false);
                }
              }}
            >
              Today
            </button>

            {value && (
              <button
                type="button"
                className={styles.footerBtn}
                onClick={handleClear}
              >
                Clear
              </button>
            )}

            <button
              type="button"
              className={styles.footerBtn}
              onClick={() => setIsOpen(false)}
            >
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
