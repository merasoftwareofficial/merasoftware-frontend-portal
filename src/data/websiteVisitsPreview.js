/**
 * Shared constants and pure row-filtering helper for the Admin Website Visits screen.
 */

export const DATE_RANGES = [
  { value: 'today', label: 'Today' },
  { value: '7d', label: 'Last 7 Days' },
  { value: '30d', label: 'Last 30 Days' },
];

export const VISIT_TABS = [
  { id: 'pages', label: 'Pages & Sections' },
  { id: 'clients', label: 'Clients & Portal' },
  { id: 'locations', label: 'Locations & Sources' },
  { id: 'staff', label: 'Staff & IP Check' },
];

export function filterVisitRows(rows, query, fields) {
  const normalized = String(query || '').trim().toLowerCase();
  if (!normalized) return rows;
  return rows.filter((row) =>
    fields.some((field) => String(row?.[field] || '').toLowerCase().includes(normalized))
  );
}
