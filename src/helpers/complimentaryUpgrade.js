import React from 'react';

export const WORK_TYPE_OPTIONS = [
  { value: 'ui', label: 'UI' },
  { value: 'backend', label: 'Backend' },
  { value: 'ui_and_backend', label: 'UI & Backend' },
];

export const WORK_TYPE_LABELS = {
  ui: 'UI',
  backend: 'Backend',
  ui_and_backend: 'UI & Backend',
};

export const formatWorkType = (workType) => WORK_TYPE_LABELS[workType] || 'UI & Backend';

export const formatUpgradeDateTime = (value) => (value
  ? new Date(value).toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
  : '');

export const formatUpgradeDuration = (startedAt, completedAt = new Date()) => {
  if (!startedAt) return '';
  const ms = Math.max(0, new Date(completedAt).getTime() - new Date(startedAt).getTime());
  const totalMinutes = Math.floor(ms / 60000);
  if (totalMinutes < 1) return 'Less than a minute';
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const minutes = totalMinutes % 60;
  const parts = [];
  if (days > 0) parts.push(`${days}d`);
  if (hours > 0) parts.push(`${hours}h`);
  if (minutes > 0 && days === 0) parts.push(`${minutes}m`);
  return parts.join(' ') || 'Less than a minute';
};

export const sortComplimentaryUpgrades = (upgrades = []) => (
  [...(Array.isArray(upgrades) ? upgrades : [])].sort((a, b) => {
    if (a?.status === 'in_progress' && b?.status !== 'in_progress') return -1;
    if (b?.status === 'in_progress' && a?.status !== 'in_progress') return 1;
    return new Date(b?.startedAt || 0) - new Date(a?.startedAt || 0);
  })
);

/** Render inline **bold** segments as highlighted spans so admin line-by-line highlights stand out clearly. */
export const renderHighlightedServiceLine = (line) => {
  const parts = String(line || '').split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, index) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong
          key={index}
          className="rounded-md bg-emerald-500/15 px-1.5 py-0.5 font-semibold text-emerald-700 dark:text-emerald-300"
        >
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <React.Fragment key={index}>{part}</React.Fragment>;
  });
};
