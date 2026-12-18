import React, { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import SummaryApi from '../../common';
import { packageChoiceText } from '../../helpers/packageChoice';
import Surface from '../Surface';
import Badge from '../Badge';
import GlassButton from '../GlassButton';

// Admin view of one customer's offer reservations: extend a deadline, or force-apply the saved
// reserved price to a project. The backend re-checks every rule; this screen only collects input.
const ist = value => `${new Date(value).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' })} IST`;
const inr = value => `₹${Number(value || 0).toLocaleString('en-IN')}`;
// start_requested: the customer pressed Start my project; the countdown is paused until a project is
// created on it, or Extend deadline resumes it (backend helpers/reservationStart.js).
const STATUS = { reserved: 'Reserved', expired: 'Expired', confirmed: 'Price locked', under_review: 'Payment under review', start_requested: 'Start requested' };
const RESOLUTION = {
  repriced: 'Price revised after the deadline',
  unchanged: 'Deadline passed — price unchanged',
  needs_review: 'Needs admin review',
  force_applied: 'Reserved price applied by admin',
};
// datetime-local wants the admin's local wall-clock time without a zone.
const localInput = date => {
  const d = new Date(date); d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 16);
};
const post = async (path, body) => {
  const response = await fetch(`${SummaryApi.offerReservations.url}${path}`, {
    method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  const result = await response.json();
  if (!response.ok || !result.success) throw new Error(result.message || 'Request failed');
  return result.data;
};
const projectName = project => project?.projectSnapshot?.displayName || project?.projectSnapshot?.categoryLabel || 'Project';

function ExtendForm({ row, onDone }) {
  // A paused reservation resumes from now with the time that was left (at least 24 hours); the admin may shorten it.
  const [until, setUntil] = useState(localInput(row.status === 'start_requested'
    ? Date.now() + Math.max(row.pausedRemainingMs || 0, 24 * 3600000)
    : Math.max(Date.now(), Date.parse(row.deadline)) + 24 * 3600000));
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async event => {
    event.preventDefault();
    setBusy(true);
    try {
      const result = await post(`/${row.id}/extend`, { until: new Date(until).toISOString(), reason });
      // The message goes by the action's Send via (Email Templates → Offer reservation extended).
      toast.success(result.notice === 'sent' ? 'Reservation extended. The customer was sent the new deadline.'
        : result.notice === 'not-sent' ? 'Reservation extended. The new-deadline message could not reach the customer; see Email History.' : 'Reservation extended.');
      onDone();
    } catch (error) { toast.error(error.message); } finally { setBusy(false); }
  };
  return (
    <form onSubmit={submit} className="mt-3 space-y-2.5 rounded-xl border border-[var(--glass-border)] bg-[var(--glass-bg-subtle)] p-3">
      <label className="block text-sm font-medium text-[var(--text-primary)]">New payment deadline
        <input type="datetime-local" value={until} onChange={event => setUntil(event.target.value)} required className="mt-1 w-full rounded-xl border border-[var(--glass-border)] bg-[var(--glass-bg)] px-3 py-2 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--glass-border-strong)]" />
      </label>
      <label className="block text-sm font-medium text-[var(--text-primary)]">Reason (kept in audit history)
        <textarea value={reason} onChange={event => setReason(event.target.value)} required maxLength={300} rows={2} className="mt-1 w-full rounded-xl border border-[var(--glass-border)] bg-[var(--glass-bg)] px-3 py-2 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--glass-border-strong)]" />
      </label>
      <GlassButton type="submit" variant="primary" size="sm" disabled={busy || !reason.trim()} className="disabled:opacity-50">{busy ? 'Saving…' : 'Extend reservation'}</GlassButton>
    </form>
  );
}

function ForceApplyForm({ row, projects, fixedProjectId = '', onDone }) {
  const lockedProjectId = fixedProjectId || row.projectId || '';
  const choices = projects.filter(project => project.orderVisibility !== 'cancelled' && (!lockedProjectId || String(project._id) === String(lockedProjectId)));
  const [orderId, setOrderId] = useState(lockedProjectId);
  const [preview, setPreview] = useState(null);
  const [reason, setReason] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const loadPreview = async () => {
    setBusy(true); setPreview(null);
    try { setPreview(await post(`/${row.id}/force-apply/preview`, { orderId })); }
    catch (error) { toast.error(error.message); } finally { setBusy(false); }
  };
  const apply = async event => {
    event.preventDefault();
    setBusy(true);
    try {
      await post(`/${row.id}/force-apply`, { orderId, reason, confirmSlug: confirm.trim(), expectedRevision: preview.pricingRevision, previewToken: preview.previewToken });
      toast.success('Reserved price applied to the project.');
      onDone();
    } catch (error) { toast.error(error.message); setPreview(null); } finally { setBusy(false); }
  };
  return (
    <div className="mt-3 space-y-2.5 rounded-xl border border-[var(--glass-border)] bg-[var(--glass-bg-subtle)] p-3">
      {!fixedProjectId && (
        <label className="block text-sm font-medium text-[var(--text-primary)]">Project
          <select value={orderId} onChange={event => { setOrderId(event.target.value); setPreview(null); }} disabled={Boolean(row.projectId)} className="mt-1 w-full rounded-xl border border-[var(--glass-border)] bg-[var(--glass-bg)] px-3 py-2 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--glass-border-strong)]">
            <option value="">Choose a project</option>
            {choices.map(project => <option key={project._id} value={project._id}>{projectName(project)} — {inr(project.totalAmount)}</option>)}
          </select>
        </label>
      )}
      <GlassButton type="button" size="sm" onClick={loadPreview} disabled={busy || !orderId} className="disabled:opacity-50">{busy && !preview ? 'Checking…' : 'Preview price change'}</GlassButton>
      {preview && (
        <form onSubmit={apply} className="space-y-2.5 border-t border-[var(--glass-border)] pt-2.5">
          <div className="space-y-0.5 text-sm text-[var(--text-primary)]">
            <p>Project price: <strong>{inr(preview.before.finalPrice)}</strong> → <strong>{inr(preview.after.finalPrice)}</strong></p>
            <p>First bill: {inr(preview.before.firstBill)} → {inr(preview.after.firstBill)}</p>
            {preview.after.walletCredit > 0 && <p>Surplus to customer wallet: {inr(preview.after.walletCredit)}</p>}
            {preview.after.installments.length > 0 && <p>Installments: {preview.after.installments.map(inr).join(' + ')}</p>}
            {preview.note && <p className="text-[var(--text-secondary)]">{preview.note}</p>}
          </div>
          <label className="block text-sm font-medium text-[var(--text-primary)]">Reason (kept in audit history)
            <textarea value={reason} onChange={event => setReason(event.target.value)} required maxLength={300} rows={2} className="mt-1 w-full rounded-xl border border-[var(--glass-border)] bg-[var(--glass-bg)] px-3 py-2 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--glass-border-strong)]" />
          </label>
          <label className="block text-sm font-medium text-[var(--text-primary)]">To confirm, type the offer code <code className="rounded bg-[var(--glass-bg)] px-1.5 py-0.5 font-mono text-xs">{preview.offerSlug}</code>
            <input value={confirm} onChange={event => setConfirm(event.target.value)} required className="mt-1 w-full rounded-xl border border-[var(--glass-border)] bg-[var(--glass-bg)] px-3 py-2 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--glass-border-strong)]" />
          </label>
          <GlassButton type="submit" variant="primary" size="sm" disabled={busy || !reason.trim() || confirm.trim() !== preview.offerSlug} className="disabled:opacity-50">{busy ? 'Applying…' : 'Apply reserved price'}</GlassButton>
        </form>
      )}
    </div>
  );
}

// "Start my project" on a package page without an offer (backend helpers/packageStart.js): no price is held.
// Creating the project on that package closes it; the team can also close it here.
// What the customer did on the package page: started buying it (Get this package) or asked for a callback.
const packageStartStatus = row => row.status === 'requested' ? (row.kind === 'buy' ? 'Purchase started' : 'Callback requested')
  : row.closedReason === 'project_created' ? 'Project created' : row.closedReason === 'callback_requested' ? 'Moved to callback' : 'Closed';

function PackageStarts({ rows, onDone }) {
  const [busy, setBusy] = useState('');
  const close = async row => {
    if (!window.confirm(`Close the start request for ${row.title}? The customer may ask again later.`)) return;
    setBusy(row.id);
    try {
      const response = await fetch(`${SummaryApi.packageStarts.url}/${row.id}/close`, { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: '{}' });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.message || 'Request failed');
      toast.success('Start request closed.'); onDone();
    } catch (error) { toast.error(error.message); } finally { setBusy(''); }
  };
  return (
    <ul className="mb-3 divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white">
      {rows.map(row => (
        <li key={row.id} className="p-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="text-sm font-semibold text-slate-900">{row.title}{row.price !== null ? ` · ${inr(row.price)}` : ''}</p>
            <span className="text-xs font-medium text-slate-500">{packageStartStatus(row)}</span>
          </div>
          {row.choice && <p className="mt-1 text-xs font-medium text-slate-700">Chose: {packageChoiceText(row.choice)}</p>}
          <p className="mt-1 text-xs text-slate-500">Package start request {ist(row.requestedAt)}{row.status === 'requested' ? (row.kind === 'buy' ? ' · started buying on the website; the project is created when they pay, or create it here to close this.' : ' · call them, then create the project on this package to close it.') : row.closedAt ? ` · closed ${ist(row.closedAt)}` : ''}</p>
          {row.status === 'requested' && <div className="mt-2"><button type="button" disabled={busy === row.id} onClick={() => close(row)} className="rounded-lg border border-slate-300 bg-white px-3 py-1 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50">{busy === row.id ? 'Closing…' : 'Close request'}</button></div>}
        </li>
      ))}
    </ul>
  );
}

export default function ReservedOffersPanel({ customerId, projects = [], projectId = '', compact = false, modal = false, onChanged }) {
  const [rows, setRows] = useState(null);
  const [deletedRows, setDeletedRows] = useState([]);
  const [starts, setStarts] = useState([]);
  const [error, setError] = useState('');
  const [open, setOpen] = useState({});
  const [panelTab, setPanelTab] = useState('offers');
  const [selectedIds, setSelectedIds] = useState([]);
  const [deleting, setDeleting] = useState(false);
  const load = useCallback(async () => {
    try {
      const response = await fetch(`${SummaryApi.offerReservations.url}/user/${customerId}`, { credentials: 'include', cache: 'no-store' });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.message || 'Reserved offers could not be loaded');
      setRows(result.data.reservations || []);
      setDeletedRows(result.data.deletedReservations || []);
      setError('');
    } catch (err) { setError(err.message); }
    // Package start requests are optional here: an older backend without them simply shows none.
    if (projectId) { setStarts([]); return; }
    try {
      const response = await fetch(`${SummaryApi.packageStarts.url}/user/${customerId}`, { credentials: 'include', cache: 'no-store' });
      const result = await response.json();
      setStarts(response.ok && result.success ? result.data.requests || [] : []);
    } catch { setStarts([]); }
  }, [customerId, projectId]);
  useEffect(() => { if (customerId) void load(); }, [customerId, load]);
  const done = () => { setOpen({}); setSelectedIds([]); void load(); if (onChanged) onChanged(); };
  if (error) return <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>;
  const visibleRows = projectId
    ? (rows || []).filter(row => !row.reuseNeedsReview && row.status !== 'confirmed' && row.resolution !== 'force_applied' && (!row.projectId || String(row.projectId) === String(projectId)))
    : (rows || []);
  const visibleStarts = projectId ? [] : starts;
  if (!modal && !visibleRows.length && !visibleStarts.length) return null;
  const toggle = (id, form) => setOpen(current => ({ ...current, [id]: current[id] === form ? null : form }));
  const isDeletable = row => !projectId && !row.confirmedAt && !row.projectId && row.status === 'expired';
  const deletableIds = visibleRows.filter(isDeletable).map(row => row.id);
  const toggleSelect = id => setSelectedIds(cur => cur.includes(id) ? cur.filter(item => item !== id) : [...cur, id]);
  const deleteIds = async ids => {
    if (!ids.length) return;
    setDeleting(true);
    try {
      await post('/delete', { ids });
      toast.success(ids.length === 1 ? 'Expired offer deleted.' : `${ids.length} expired offers deleted.`);
      done();
    } catch (err) { toast.error(err.message); }
    finally { setDeleting(false); }
  };

  const listContent = (
    <div className={compact || projectId ? 'pt-3' : ''}>
      {!projectId && deletableIds.length > 0 && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
          <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700">
            <input
              type="checkbox"
              checked={deletableIds.length > 0 && deletableIds.every(id => selectedIds.includes(id))}
              onChange={e => setSelectedIds(e.target.checked ? deletableIds : [])}
            />
            Select all expired ({deletableIds.length})
          </label>
          <button
            type="button"
            disabled={deleting || selectedIds.length === 0}
            onClick={() => deleteIds(selectedIds)}
            className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-rose-700 disabled:opacity-40"
          >
            {deleting ? 'Deleting…' : `Delete Selected (${selectedIds.length})`}
          </button>
        </div>
      )}
      {visibleStarts.length > 0 && <PackageStarts rows={visibleStarts} onDone={done} />}
      {visibleRows.length > 0 ? (
        <ul className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white">
          {visibleRows.map(row => {
            const canExtend = !row.reuseNeedsReview && !row.confirmedAt && row.status !== 'confirmed' && (!row.resolution || row.resolution === 'unchanged');
            const canForce = !row.reuseNeedsReview && row.status !== 'confirmed' && row.resolution !== 'force_applied';
            const canDelete = isDeletable(row);
            const project = projects.find(item => String(item._id) === row.projectId);
            return (
              <li key={row.id} className="p-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    {canDelete && (
                      <input
                        type="checkbox"
                        aria-label={`Select ${row.title}`}
                        checked={selectedIds.includes(row.id)}
                        onChange={() => toggleSelect(row.id)}
                      />
                    )}
                    <p className="text-sm font-semibold text-slate-900">{row.title} · {inr(row.reservedPrice)}</p>
                  </div>
                  <span className="text-xs font-medium text-slate-500">{STATUS[row.status] || row.status}</span>
                </div>
                <p className="mt-1 text-xs text-slate-600">Reserved {ist(row.reservedAt)} · {row.status === 'start_requested'
                  ? `Start requested ${ist(row.startRequestedAt)} · countdown paused.`
                  : `Deadline ${ist(row.deadline)}${row.extendedUntil ? ` (original ${ist(row.expiresAt)})` : ''}`}</p>
                {!projectId && <p className="mt-0.5 text-xs text-slate-500">{project ? `Project: ${projectName(project)}` : row.projectId ? 'Linked to a project' : 'No project linked yet'}</p>}
                {row.reuseNeedsReview && <p className="mt-1 text-xs font-medium text-amber-700">Previous project closed — financial review required before reuse.</p>}
                {row.releases?.length > 0 && <p className="mt-0.5 text-xs text-slate-500">Released from previous project on {ist(row.releases[row.releases.length - 1].at)}.</p>}
                {row.resolution && <p className="mt-1 text-xs font-medium text-amber-700">{RESOLUTION[row.resolution] || row.resolution}{row.resolutionNote ? ` — ${row.resolutionNote}` : ''}</p>}
                {row.walletCredit > 0 && <p className="mt-1 text-xs font-semibold text-emerald-700">Surplus credited to customer wallet: {inr(row.walletCredit)}</p>}
                {row.extensions?.length > 0 && <p className="mt-0.5 text-xs text-slate-500">Extended {row.extensions.length} time(s); last reason: {row.extensions[row.extensions.length - 1].reason}</p>}
                <div className="mt-2.5 flex flex-wrap gap-2">
                  {canExtend && <button type="button" onClick={() => toggle(row.id, 'extend')} className="rounded-lg border border-slate-300 bg-white px-3 py-1 text-xs font-semibold text-slate-800 hover:bg-slate-50">Extend deadline</button>}
                  {canForce && <button type="button" onClick={() => toggle(row.id, 'force')} className="rounded-lg border border-slate-300 bg-white px-3 py-1 text-xs font-semibold text-slate-900 hover:bg-slate-50">Apply reserved price…</button>}
                  {canDelete && <button type="button" disabled={deleting} onClick={() => deleteIds([row.id])} className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50">Delete</button>}
                </div>
                {open[row.id] === 'extend' && <ExtendForm row={row} onDone={done} />}
                {open[row.id] === 'force' && <ForceApplyForm row={row} projects={projects} fixedProjectId={projectId} onDone={done} />}
              </li>
            );
          })}
        </ul>
      ) : modal && !visibleStarts.length ? (
        <p className="rounded-xl border border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-500">No active or expired reserved offers for this client.</p>
      ) : null}
    </div>
  );

  if (modal) {
    return (
      <div>
        <div className="mb-4 inline-flex rounded-xl border border-[var(--glass-border)] bg-[var(--glass-bg-subtle)] p-1" role="tablist" aria-label="Client offers tabs">
          <button
            type="button"
            role="tab"
            aria-selected={panelTab === 'offers'}
            onClick={() => setPanelTab('offers')}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${panelTab === 'offers' ? 'bg-[var(--nav-active-bg)] text-[var(--nav-active-fg)] shadow-sm' : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}`}
          >
            Offers ({visibleRows.length + visibleStarts.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={panelTab === 'deleted'}
            onClick={() => setPanelTab('deleted')}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${panelTab === 'deleted' ? 'bg-[var(--nav-active-bg)] text-[var(--nav-active-fg)] shadow-sm' : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}`}
          >
            Deleted ({deletedRows.length})
          </button>
        </div>
        {panelTab === 'offers' ? listContent : (
          deletedRows.length > 0 ? (
            <ul className="divide-y divide-[var(--glass-border)] rounded-2xl border border-[var(--glass-border)] bg-[var(--glass-bg-subtle)]">
              {deletedRows.map(row => (
                <li key={row.id} className="p-4">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <p className="text-sm font-semibold text-[var(--text-primary)]">{row.title} · {inr(row.reservedPrice)}</p>
                    <Badge tone="neutral" size="sm">Deleted</Badge>
                  </div>
                  <p className="mt-1 text-xs text-[var(--text-muted)]">
                    Reserved {ist(row.reservedAt)} · Deleted {ist(row.deletedAt)}
                  </p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="rounded-2xl border border-[var(--glass-border)] bg-[var(--glass-bg-subtle)] p-6 text-center text-sm text-[var(--text-muted)]">No deleted offers.</p>
          )
        )}
      </div>
    );
  }

  if (projectId) {
    return (
      <details className="rounded-2xl border border-[var(--glass-border)] bg-[var(--glass-bg-subtle)] px-4 py-3">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-2 text-sm font-semibold text-[var(--text-primary)]">
          <span>Apply a reserved offer to this project ({visibleRows.length} available)</span>
          <span className="text-xs font-normal text-[var(--text-muted)]">Expand</span>
        </summary>
        {listContent}
      </details>
    );
  }

  if (compact) {
    const totalCount = visibleRows.length + visibleStarts.length;
    const openCount = visibleRows.filter(row => row.status === 'reserved' || row.status === 'start_requested').length
      + visibleStarts.filter(row => row.status === 'requested').length;
    return (
      <details className="rounded-2xl border border-[var(--glass-border)] bg-[var(--glass-bg-subtle)] px-5 py-3.5">
        <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-2">
          <span className="text-sm font-semibold text-[var(--text-primary)]">
            Reserved Offers &amp; Package Requests ({totalCount})
            {openCount > 0 ? <span className="ml-2 text-xs font-medium text-accent-text">· {openCount} active</span> : null}
          </span>
          <span className="text-xs text-[var(--text-muted)]">View / manage</span>
        </summary>
        {listContent}
      </details>
    );
  }

  return (
    <Surface radius="panel" size="card" sheen>
      <h3 className="relative text-base font-bold text-[var(--text-primary)]">Reserved offers</h3>
      <p className="relative mt-0.5 text-xs text-[var(--text-muted)]">Reservations and package start requests stay here as history. Times are India time.</p>
      <div className="relative mt-3">{listContent}</div>
    </Surface>
  );
}
