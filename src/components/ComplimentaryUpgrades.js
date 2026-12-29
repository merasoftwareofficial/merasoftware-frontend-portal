import React, { useMemo, useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { toast } from 'sonner';
import { Gift, ChevronRight, Plus, CheckCircle2, Clock3, Sparkles } from 'lucide-react';
import SummaryApi from '../common';
import Badge from './Badge';
import IstDateTimePicker from './IstDateTimePicker';
import { customerChildState } from '../helpers/customerReturnNavigation';
import {
  WORK_TYPE_OPTIONS,
  formatWorkType,
  formatUpgradeDateTime,
  formatUpgradeDuration,
  formatUpgradeTargetSummary,
  sortComplimentaryUpgrades,
  renderHighlightedServiceLine,
} from '../helpers/complimentaryUpgrade';

const ComplimentaryUpgrades = ({ order, isAdminView, canSend, onChanged }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const [formOpen, setFormOpen] = useState(false);
  const [workType, setWorkType] = useState('ui_and_backend');
  const [expectedCompletionDate, setExpectedCompletionDate] = useState('');
  const [servicesText, setServicesText] = useState('');
  const [busy, setBusy] = useState(false);

  const upgrades = useMemo(
    () => sortComplimentaryUpgrades(order?.complimentaryUpgrades),
    [order?.complimentaryUpgrades]
  );
  const hasInProgress = upgrades.some((item) => item.status === 'in_progress');
  const showStart = isAdminView && canSend;

  if (!showStart && !upgrades.length) return null;

  const previewLines = servicesText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  const handleStart = async (event) => {
    event.preventDefault();
    if (!previewLines.length) {
      toast.error('Add at least one service or change (one per line).');
      return;
    }
    if (expectedCompletionDate) {
      const parsed = new Date(expectedCompletionDate);
      if (!Number.isFinite(parsed.getTime())) {
        toast.error('Enter a valid expected completion date and time.');
        return;
      }
      if (parsed.getTime() <= Date.now()) {
        toast.error('Expected completion date and time must be in the future.');
        return;
      }
    }
    try {
      setBusy(true);
      const response = await fetch(`${SummaryApi.complimentaryUpgrade.url}/${order._id}/complimentary-upgrades`, {
        method: SummaryApi.complimentaryUpgrade.method,
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          workType,
          servicesText,
          ...(expectedCompletionDate ? { expectedCompletionDate } : {}),
        }),
      });
      const result = await response.json();
      if (!result.success) {
        toast.error(result.message || 'Could not start complimentary upgrade');
        return;
      }
      toast.success('Complimentary upgrade started');
      setFormOpen(false);
      setExpectedCompletionDate('');
      setServicesText('');
      await onChanged?.();
    } catch (error) {
      console.error('Error starting complimentary upgrade:', error);
      toast.error('Could not start complimentary upgrade');
    } finally {
      setBusy(false);
    }
  };

  const handleComplete = async (upgradeId) => {
    try {
      setBusy(true);
      const response = await fetch(`${SummaryApi.complimentaryUpgrade.url}/${order._id}/complimentary-upgrades/${upgradeId}/complete`, {
        method: SummaryApi.complimentaryUpgrade.method,
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      const result = await response.json();
      if (!result.success) {
        toast.error(result.message || 'Could not complete complimentary upgrade');
        return;
      }
      toast.success('Complimentary upgrade marked completed');
      await onChanged?.();
    } catch (error) {
      console.error('Error completing complimentary upgrade:', error);
      toast.error('Could not complete complimentary upgrade');
    } finally {
      setBusy(false);
    }
  };

  const openUpgradePage = (upgradeId) => {
    const path = isAdminView
      ? `/admin-panel/project-details/${order._id}/upgrades/${upgradeId}`
      : `/project-details/${order._id}/upgrades/${upgradeId}`;
    navigate(path, isAdminView ? undefined : { state: customerChildState(location) });
  };

  const shell = isAdminView
    ? 'rounded-[1.75rem] border border-[var(--glass-border)] bg-white p-5 shadow-sm'
    : 'relative overflow-hidden rounded-[1.75rem] border border-[var(--glass-border-strong)] bg-[var(--glass-bg)] p-5 shadow-[var(--card-shadow)] backdrop-blur-2xl backdrop-saturate-150';

  return (
    <section className={shell}>
      {!isAdminView && <div className="pointer-events-none absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-[var(--glass-sheen)] to-transparent" />}
      <div className="relative flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2">
          <Gift className="h-5 w-5 text-[var(--text-primary)]" />
          <h2 className="text-lg font-semibold text-[var(--text-primary)]">
            Complimentary upgrades {upgrades.length > 0 ? `(${upgrades.length})` : ''}
          </h2>
        </div>
        {showStart && (
          <button
            type="button"
            onClick={() => setFormOpen((open) => !open)}
            disabled={busy || hasInProgress}
            title={hasInProgress ? 'Complete the active upgrade before starting a new one' : undefined}
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <Plus className="h-4 w-4" />
            {hasInProgress ? 'Upgrade in progress' : formOpen ? 'Close form' : 'Start Complimentary Upgrade'}
          </button>
        )}
      </div>

      {showStart && formOpen && !hasInProgress && (
        <form onSubmit={handleStart} className="relative mt-4 space-y-4 rounded-2xl border border-slate-200 bg-slate-50 p-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="text-sm font-semibold text-slate-800">Work type</span>
              <select
                value={workType}
                onChange={(event) => setWorkType(event.target.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-900 outline-none focus:border-emerald-500"
              >
                {WORK_TYPE_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </select>
            </label>
            <div className="space-y-1.5">
              <span className="block text-sm font-semibold text-slate-800">Expected completion (optional)</span>
              <IstDateTimePicker
                value={expectedCompletionDate}
                onChange={({ iso }) => setExpectedCompletionDate(iso)}
                defaultTime="23:59"
                minDate="today"
                theme="light"
                allowClear
                dateAriaLabel="Expected completion date"
                timeAriaLabel="Expected completion time (IST)"
              />
              <p className="text-xs text-slate-500">
                {expectedCompletionDate
                  ? `Deadline: ${formatUpgradeDateTime(expectedCompletionDate)}`
                  : 'Leave date blank if no fixed deadline. Picking a date defaults time to 11:59 PM IST.'}
              </p>
            </div>
          </div>
          <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-800">
            No bill or invoice will be created. Start time is recorded automatically, the client gets a direct upgrade link, and the selected deadline connects directly to Automated Message Trails.
          </p>

          <label className="block">
            <span className="text-sm font-semibold text-slate-800">Services / changes included (one per line)</span>
            <textarea
              rows={4}
              value={servicesText}
              onChange={(event) => setServicesText(event.target.value)}
              placeholder={"Faster **page loading** & image optimization\nUpdated **dashboard header** layout\nBug fixes on contact form"}
              className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-emerald-500"
            />
            <span className="mt-1 block text-xs text-slate-500">
              Tip: Wrap key words in **double asterisks** to highlight them for the client.
            </span>
          </label>

          {previewLines.length > 0 && (
            <div className="rounded-xl border border-slate-200 bg-white p-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Client preview</p>
              <ul className="mt-2 space-y-1.5">
                {previewLines.map((line, index) => (
                  <li key={index} className="flex items-start gap-2 text-sm text-slate-800">
                    <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                    <span>{renderHighlightedServiceLine(line)}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              disabled={busy}
              className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="rounded-xl bg-emerald-600 px-5 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
            >
              {busy ? 'Starting…' : 'Start Upgrade'}
            </button>
          </div>
        </form>
      )}

      {upgrades.length > 0 ? (
        <div className="relative mt-4 space-y-3">
          {upgrades.map((upgrade) => {
            const isInProgress = upgrade.status === 'in_progress';
            const duration = formatUpgradeDuration(upgrade.startedAt, upgrade.completedAt || new Date());
            const targetSummary = formatUpgradeTargetSummary(upgrade);
            return (
              <div
                key={upgrade._id}
                role="button"
                tabIndex={0}
                onClick={() => openUpgradePage(upgrade._id)}
                onKeyDown={(event) => { if (event.key === 'Enter') openUpgradePage(upgrade._id); }}
                className={isAdminView
                  ? 'cursor-pointer rounded-2xl border border-slate-200 bg-slate-50 p-4 transition hover:border-emerald-300 hover:bg-emerald-50/40'
                  : 'cursor-pointer rounded-2xl border border-[var(--glass-border)] bg-[var(--glass-bg-subtle)] p-4 transition hover:bg-[var(--glass-bg-hover)]'}
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-base font-semibold text-[var(--text-primary)]">
                        Complimentary Upgrade #{upgrade.upgradeNumber || 1}
                      </span>
                      <Badge tone={isInProgress ? 'pending' : 'success'}>
                        {isInProgress ? 'In Progress' : 'Completed'}
                      </Badge>
                      <Badge tone="neutral">{formatWorkType(upgrade.workType)}</Badge>
                      {targetSummary && (
                        <Badge tone={targetSummary.tone}>{targetSummary.statusText}</Badge>
                      )}
                    </div>
                    <p className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-[var(--text-secondary)]">
                      <Clock3 className="h-3.5 w-3.5" />
                      <span>Started {formatUpgradeDateTime(upgrade.startedAt)}</span>
                      {duration && <span>· {isInProgress ? `Running ${duration}` : `Completed in ${duration}`}</span>}
                      {targetSummary?.targetDateTimeText && <span>· Target {targetSummary.targetDateTimeText}</span>}
                    </p>
                    {Array.isArray(upgrade.services) && upgrade.services.length > 0 && (
                      <ul className="mt-2.5 space-y-1">
                        {upgrade.services.slice(0, 4).map((line, index) => (
                          <li key={index} className="flex items-start gap-2 text-sm text-[var(--text-primary)]">
                            <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500" />
                            <span>{renderHighlightedServiceLine(line)}</span>
                          </li>
                        ))}
                        {upgrade.services.length > 4 && (
                          <li className="text-xs font-medium text-[var(--text-secondary)]">
                            +{upgrade.services.length - 4} more item(s) — open to view all
                          </li>
                        )}
                      </ul>
                    )}
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    {isAdminView && isInProgress && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={(event) => { event.stopPropagation(); handleComplete(upgrade._id); }}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-60"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Mark Completed
                      </button>
                    )}
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--text-secondary)]">
                      Open <ChevronRight className="h-4 w-4" />
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <p className="relative mt-3 text-sm text-[var(--text-secondary)]">
          No complimentary upgrades yet. Start one to track progress, list changes, and collect client uploads without creating a bill.
        </p>
      )}
    </section>
  );
};

export default ComplimentaryUpgrades;
