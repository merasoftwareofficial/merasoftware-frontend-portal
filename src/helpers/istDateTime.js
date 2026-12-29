export const INDIA_TIME_ZONE = 'Asia/Kolkata';

function extractIstParts(dateObj) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: INDIA_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(dateObj);
  const map = {};
  for (const part of parts) {
    if (part.type !== 'literal') map[part.type] = part.value;
  }
  const hour = map.hour === '24' ? '00' : (map.hour || '00');
  return {
    date: `${map.year}-${map.month}-${map.day}`,
    time: `${hour}:${map.minute || '00'}`,
  };
}

/** Today's calendar date (YYYY-MM-DD) in IST. */
export const todayIstYmd = (now = new Date()) => extractIstParts(new Date(now)).date;

/** Current wall-clock time (HH:MM) in IST. */
export const nowIstHm = (now = new Date()) => extractIstParts(new Date(now)).time;

/** Convert an ISO/Date value or { date, time } pair into IST { date, time } strings. */
export const toIstParts = (value) => {
  if (!value) return { date: '', time: '' };
  if (typeof value === 'object' && !(value instanceof Date)) {
    return {
      date: typeof value.date === 'string' ? value.date : '',
      time: typeof value.time === 'string' ? value.time : '',
    };
  }
  const parsed = new Date(value);
  if (!Number.isFinite(parsed.getTime())) return { date: '', time: '' };
  return extractIstParts(parsed);
};

/** Parse IST calendar date (YYYY-MM-DD) and time (HH:MM) into a Date object. */
export const fromIstParts = (dateStr, timeStr = '23:59') => {
  const cleanDate = String(dateStr || '').trim();
  const cleanTime = String(timeStr || '23:59').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanDate) || !/^\d{2}:\d{2}$/.test(cleanTime)) return null;
  const parsed = new Date(`${cleanDate}T${cleanTime}:00+05:30`);
  return Number.isFinite(parsed.getTime()) ? parsed : null;
};

/** Format a Date/ISO value as IST date + time (e.g. "3 Jan 2027, 11:59 pm IST"). */
export const formatIstDateTime = (value) => (value && Number.isFinite(new Date(value).getTime())
  ? `${new Intl.DateTimeFormat('en-IN', {
    timeZone: INDIA_TIME_ZONE,
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(new Date(value))} IST`
  : '');

/** Format a Date/ISO value as IST date only (e.g. "3 Jan 2027"). */
export const formatIstDateOnly = (value) => (value && Number.isFinite(new Date(value).getTime())
  ? new Intl.DateTimeFormat('en-IN', {
    timeZone: INDIA_TIME_ZONE,
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date(value))
  : '');
