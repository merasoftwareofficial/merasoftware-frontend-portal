import React from 'react';
import { formatIstDateTime, formatIstDateOnly } from './istDateTime';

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

export const formatUpgradeDateTime = formatIstDateTime;

export const formatUpgradeDateOnly = formatIstDateOnly;

export const formatUpgradeTargetSummary = (upgrade, now = new Date()) => {
  if (!upgrade?.expectedCompletionDate) return null;
  const targetDate = new Date(upgrade.expectedCompletionDate);
  if (!Number.isFinite(targetDate.getTime())) return null;
  const targetDateText = formatUpgradeDateOnly(targetDate);
  const targetDateTimeText = formatUpgradeDateTime(targetDate);
  if (upgrade.status === 'completed') {
    return {
      targetDateText,
      targetDateTimeText,
      statusText: `Target: ${targetDateTimeText}`,
      tone: 'neutral',
    };
  }
  const diffMs = targetDate.getTime() - new Date(now).getTime();
  if (diffMs >= 0) {
    const daysLeft = Math.ceil(diffMs / 86400000);
    return {
      targetDateText,
      targetDateTimeText,
      statusText: daysLeft === 0 ? 'Due today' : `${daysLeft} day${daysLeft === 1 ? '' : 's'} left`,
      tone: daysLeft <= 1 ? 'pending' : 'neutral',
    };
  }
  const overdueDays = Math.max(1, Math.ceil(Math.abs(diffMs) / 86400000));
  return {
    targetDateText,
    targetDateTimeText,
    statusText: `Overdue by ${overdueDays} day${overdueDays === 1 ? '' : 's'}`,
    tone: 'error',
  };
};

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
