import React from 'react';
import { todayIstYmd, nowIstHm, toIstParts, fromIstParts } from '../helpers/istDateTime';

const THEME_CLASSES = {
  light: {
    normal: 'w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-900 outline-none focus:border-emerald-500 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400',
    compact: 'w-full rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900 outline-none focus:border-emerald-500 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400',
    label: 'mb-1 block text-[11px] font-semibold text-slate-600',
  },
  glass: {
    normal: 'w-full rounded-xl border border-[var(--glass-border)] bg-[var(--glass-bg)] px-3 py-2 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--glass-border-strong)] disabled:cursor-not-allowed disabled:opacity-50',
    compact: 'w-full rounded-xl border border-[var(--glass-border)] bg-[var(--glass-bg)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--glass-border-strong)] disabled:cursor-not-allowed disabled:opacity-50',
    label: 'mb-1 block text-[11px] font-semibold text-[var(--text-secondary)]',
  },
};

const resolveDateBound = (bound) => (bound === 'today' ? todayIstYmd() : (bound || undefined));

/**
 * Shared IST Calendar Date + Time picker used across Portal Admin screens.
 * Accepts either `value` (ISO/Date string) or explicit `date` + `time` strings,
 * and emits `{ date, time, iso, dateObj }` in Asia/Kolkata (IST).
 */
const IstDateTimePicker = ({
  value = '',
  date: dateProp,
  time: timeProp,
  onChange,
  defaultTime = '23:59',
  minDate,
  maxDate,
  theme = 'light',
  compact = false,
  inputClassName = '',
  labelClassName = '',
  showLabels = false,
  dateLabel = 'Date',
  timeLabel = 'Time (IST)',
  dateId,
  timeId,
  dateAriaLabel = 'Date',
  timeAriaLabel = 'Time (IST)',
  mode = 'date_time',
  disabled = false,
  required = false,
  allowClear = false,
  className = '',
}) => {
  const partsFromValue = toIstParts(value);
  const currentDate = dateProp !== undefined ? String(dateProp || '') : partsFromValue.date;
  const currentTime = timeProp !== undefined ? String(timeProp || '') : partsFromValue.time;
  const fallbackTime = defaultTime === 'now' ? nowIstHm() : (defaultTime || '23:59');
  const isTimeOnly = mode === 'time';
  const displayTime = isTimeOnly
    ? (currentTime || fallbackTime)
    : (currentDate ? (currentTime || fallbackTime) : (timeProp !== undefined ? currentTime : fallbackTime));

  const palette = THEME_CLASSES[theme] || THEME_CLASSES.light;
  const resolvedInputCls = inputClassName || (compact ? palette.compact : palette.normal);
  const resolvedLabelCls = labelClassName || palette.label;

  const emit = (nextDate, nextTime) => {
    if (isTimeOnly) {
      onChange?.({ date: '', time: nextTime || fallbackTime, iso: '', dateObj: null });
      return;
    }
    if (!nextDate) {
      onChange?.({ date: '', time: '', iso: '', dateObj: null });
      return;
    }
    const safeTime = nextTime || (defaultTime === 'now' ? nowIstHm() : (defaultTime || '23:59'));
    const dateObj = fromIstParts(nextDate, safeTime);
    onChange?.({
      date: nextDate,
      time: safeTime,
      iso: dateObj ? dateObj.toISOString() : '',
      dateObj,
    });
  };

  return (
    <div className={className}>
      <div className={isTimeOnly ? '' : 'grid grid-cols-2 gap-2'}>
        {!isTimeOnly ? (
          <div>
            {showLabels && (
              <label htmlFor={dateId} className={resolvedLabelCls}>{dateLabel}</label>
            )}
            <input
              id={dateId}
              type="date"
              aria-label={dateAriaLabel}
              min={resolveDateBound(minDate)}
              max={resolveDateBound(maxDate)}
              value={currentDate}
              required={required}
              disabled={disabled}
              onChange={(event) => emit(event.target.value, currentTime || (defaultTime === 'now' ? nowIstHm() : defaultTime))}
              className={resolvedInputCls}
            />
          </div>
        ) : null}
        <div>
          {showLabels && (
            <label htmlFor={timeId} className={resolvedLabelCls}>{timeLabel}</label>
          )}
          <input
            id={timeId}
            type="time"
            aria-label={timeAriaLabel}
            value={displayTime}
            required={required || (!isTimeOnly && Boolean(currentDate))}
            disabled={disabled || (!isTimeOnly && !currentDate)}
            onChange={(event) => emit(currentDate, event.target.value)}
            className={resolvedInputCls}
          />
        </div>
      </div>
      {!isTimeOnly && allowClear && currentDate && !disabled ? (
        <div className="mt-1 flex justify-end">
          <button
            type="button"
            onClick={() => emit('', '')}
            className="text-xs font-semibold text-slate-500 hover:text-slate-800"
          >
            Clear date &amp; time
          </button>
        </div>
      ) : null}
    </div>
  );
};

export default IstDateTimePicker;
