import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, Copy, KeyRound, Plus, RefreshCw, RotateCcw, ShieldOff, Trash2 } from 'lucide-react';
import AdminPageHeader from '../components/admin/AdminPageHeader';
import DataSpinner from '../components/admin/DataSpinner';
import GlassButton from '../components/GlassButton';
import Surface from '../components/Surface';

const STATUS_META = {
  unused: {
    label: 'Unused',
    pill: 'border-emerald-600/30 bg-emerald-500/15 text-emerald-800',
  },
  active: {
    label: 'Active',
    pill: 'border-sky-600/30 bg-sky-500/15 text-sky-800',
  },
  revoked: {
    label: 'Revoked',
    pill: 'border-rose-600/30 bg-rose-500/15 text-rose-800',
  },
};

const inputClassName =
  'w-full min-w-0 rounded-xl border border-[var(--glass-border)] bg-[var(--glass-bg)] px-4 py-2.5 text-sm text-[var(--text-primary)] outline-none transition placeholder:text-[var(--text-muted)] focus:border-[var(--nav-active-bg)] focus:bg-[var(--glass-bg-strong)] disabled:cursor-not-allowed disabled:opacity-60';

export default function AdminSoftwareLicensesPage() {
  const base = process.env.REACT_APP_BACKEND_URL || '';
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [creating, setCreating] = useState(false);
  const [statusFilter, setStatusFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [customerLabel, setCustomerLabel] = useState('');
  const [notes, setNotes] = useState('');
  const [count, setCount] = useState(1);
  const [copiedId, setCopiedId] = useState(null);
  const [feedback, setFeedback] = useState(null);

  const loadLicenses = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`${base}/api/admin/software-licenses`, {
        credentials: 'include',
        cache: 'no-store',
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.message || 'Failed to load license keys.');
      }
      setItems(Array.isArray(json.data) ? json.data : []);
    } catch (err) {
      setFeedback({ type: 'error', text: err.message || 'Failed to load license keys.' });
    } finally {
      setLoading(false);
    }
  }, [base]);

  useEffect(() => {
    loadLicenses();
  }, [loadLicenses]);

  const handleCreate = async (e) => {
    e.preventDefault();
    setCreating(true);
    setFeedback(null);
    try {
      const res = await fetch(`${base}/api/admin/software-licenses`, {
        method: 'POST',
        credentials: 'include',
        cache: 'no-store',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerLabel: customerLabel.trim(),
          notes: notes.trim(),
          count: Math.min(Math.max(Number(count) || 1, 1), 25),
          product: 'schedule-run-full',
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.message || 'Failed to create license key.');
      }
      if (Array.isArray(json.data) && json.data.length > 0) {
        setItems((prev) => [...json.data, ...prev]);
      }
      setCustomerLabel('');
      setNotes('');
      setCount(1);
      setFeedback({ type: 'success', text: json.message || 'License key created.' });
      await loadLicenses();
    } catch (err) {
      setFeedback({ type: 'error', text: err.message || 'Failed to create license key.' });
    } finally {
      setCreating(false);
    }
  };

  const runAction = async (id, action, method = 'POST') => {
    setBusyId(id);
    setFeedback(null);
    try {
      const url =
        action === 'delete'
          ? `${base}/api/admin/software-licenses/${id}`
          : `${base}/api/admin/software-licenses/${id}/${action}`;
      const res = await fetch(url, {
        method,
        credentials: 'include',
        cache: 'no-store',
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.message || 'Action failed.');
      }
      setFeedback({ type: 'success', text: json.message || 'Updated.' });
      await loadLicenses();
    } catch (err) {
      setFeedback({ type: 'error', text: err.message || 'Action failed.' });
    } finally {
      setBusyId(null);
    }
  };

  const copyKey = async (id, key) => {
    try {
      await navigator.clipboard.writeText(key);
      setCopiedId(id);
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
    } catch {
      setFeedback({ type: 'error', text: 'Could not copy to clipboard.' });
    }
  };

  const stats = useMemo(() => {
    const out = { all: items.length, unused: 0, active: 0, revoked: 0 };
    for (const item of items) {
      if (item.status === 'unused') out.unused += 1;
      else if (item.status === 'active') out.active += 1;
      else if (item.status === 'revoked') out.revoked += 1;
    }
    return out;
  }, [items]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      if (!q) return true;
      return (
        String(item.licenseKey || '').toLowerCase().includes(q) ||
        String(item.customerLabel || '').toLowerCase().includes(q) ||
        String(item.activatedMachineId || '').toLowerCase().includes(q) ||
        String(item.notes || '').toLowerCase().includes(q)
      );
    });
  }, [items, statusFilter, search]);

  return (
    <div className="relative min-h-[calc(100vh-4rem)] overflow-hidden px-4 py-5 sm:px-6 sm:py-8 lg:px-8">
      <div className="pointer-events-none absolute inset-0 bg-[var(--scrim)]" />

      <div className="relative mx-auto flex max-w-7xl flex-col gap-6">
        <AdminPageHeader
          title="Software Licenses"
          subtitle="Generate, track, reset, and revoke Schedule Run Full Edition license keys (1-PC activation)."
          actions={(
            <GlassButton type="button" size="md" onClick={loadLicenses} disabled={loading}>
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </GlassButton>
          )}
        />

        {feedback && (
          <div
            className={`rounded-2xl border px-4 py-3 text-sm font-medium ${
              feedback.type === 'error'
                ? 'border-rose-600/30 bg-rose-500/10 text-rose-800'
                : 'border-emerald-600/30 bg-emerald-500/10 text-emerald-800'
            }`}
          >
            {feedback.text}
          </div>
        )}

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            { key: 'all', label: 'Total Keys', value: stats.all },
            { key: 'unused', label: 'Unused', value: stats.unused },
            { key: 'active', label: 'Active (1-PC)', value: stats.active },
            { key: 'revoked', label: 'Revoked', value: stats.revoked },
          ].map((card) => (
            <button
              key={card.key}
              type="button"
              onClick={() => setStatusFilter(card.key)}
              className={`rounded-2xl border p-4 text-left transition ${
                statusFilter === card.key
                  ? 'border-[var(--nav-active-bg)] bg-[var(--glass-bg-strong)] shadow-sm'
                  : 'border-[var(--glass-border)] bg-[var(--glass-bg-subtle)] hover:bg-[var(--glass-bg)]'
              }`}
            >
              <div className="text-xs font-bold uppercase tracking-[0.12em] text-[var(--text-muted)]">
                {card.label}
              </div>
              <div className="mt-1 text-2xl font-bold text-[var(--text-primary)]">{card.value}</div>
            </button>
          ))}
        </div>

        <Surface radius="panel" sheen className="overflow-hidden">
          <form onSubmit={handleCreate} className="relative p-4 sm:p-6">
            <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
              <KeyRound className="h-4 w-4 text-[var(--nav-active-bg)]" />
              <span>Generate New License Key</span>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
              <input
                type="text"
                value={customerLabel}
                onChange={(e) => setCustomerLabel(e.target.value)}
                placeholder="Customer / Buyer label (optional)"
                className={`sm:col-span-4 ${inputClassName}`}
              />
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Notes (e.g. order ID, payment ref)"
                className={`sm:col-span-4 ${inputClassName}`}
              />
              <input
                type="number"
                min={1}
                max={25}
                value={count}
                onChange={(e) => setCount(e.target.value)}
                className={`sm:col-span-2 ${inputClassName}`}
                title="Number of keys to generate (1-25)"
              />
              <GlassButton
                type="submit"
                size="md"
                disabled={creating}
                className="sm:col-span-2 justify-center"
              >
                <Plus className="h-4 w-4" />
                <span>{creating ? 'Creating...' : 'Generate'}</span>
              </GlassButton>
            </div>
          </form>
        </Surface>

        <Surface radius="panel" sheen className="overflow-hidden">
          <div className="relative p-4 sm:p-6">
            <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="text-sm font-semibold text-[var(--text-primary)]">
                License Keys ({filtered.length})
              </div>
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search key, customer, PC ID, notes..."
                className={`sm:w-72 ${inputClassName}`}
              />
            </div>

            {loading ? (
              <DataSpinner />
            ) : filtered.length === 0 ? (
              <div className="py-10 text-center text-sm text-[var(--text-muted)]">
                No license keys found.
              </div>
            ) : (
              <div className="space-y-2.5">
                {filtered.map((item) => {
                  const meta = STATUS_META[item.status] || STATUS_META.unused;
                  const isBusy = busyId === item._id;
                  return (
                    <div
                      key={item._id}
                      className="flex flex-col gap-3 rounded-2xl border border-[var(--glass-border)] bg-[var(--glass-bg-subtle)] p-4 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <code className="rounded-lg border border-[var(--glass-border)] bg-[var(--glass-bg-strong)] px-2.5 py-1 font-mono text-sm font-semibold tracking-wider text-[var(--text-primary)]">
                            {item.licenseKey}
                          </code>
                          <button
                            type="button"
                            onClick={() => copyKey(item._id, item.licenseKey)}
                            className="inline-flex items-center gap-1 rounded-lg border border-[var(--glass-border)] bg-[var(--glass-bg)] px-2.5 py-1 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--glass-bg-strong)]"
                          >
                            {copiedId === item._id ? (
                              <Check className="h-3.5 w-3.5 text-emerald-700" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" />
                            )}
                            <span>{copiedId === item._id ? 'Copied' : 'Copy'}</span>
                          </button>
                          <span className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${meta.pill}`}>
                            {meta.label}
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-[var(--text-secondary)]">
                          {item.customerLabel && (
                            <span>
                              Customer: <strong className="text-[var(--text-primary)]">{item.customerLabel}</strong>
                            </span>
                          )}
                          {item.activatedMachineId && (
                            <span>
                              PC ID: <code className="font-semibold text-sky-800">{item.activatedMachineId}</code>
                            </span>
                          )}
                          {item.activatedAt && (
                            <span>Activated: {new Date(item.activatedAt).toLocaleString()}</span>
                          )}
                          {item.notes && <span>Notes: {item.notes}</span>}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {item.status === 'active' && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => runAction(item._id, 'reset')}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-amber-600/30 bg-amber-500/15 px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-500/25 disabled:opacity-50"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            <span>Reset PC</span>
                          </button>
                        )}
                        {item.status !== 'revoked' && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => runAction(item._id, 'revoke')}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-rose-600/30 bg-rose-500/15 px-3 py-1.5 text-xs font-semibold text-rose-800 hover:bg-rose-500/25 disabled:opacity-50"
                          >
                            <ShieldOff className="h-3.5 w-3.5" />
                            <span>Revoke</span>
                          </button>
                        )}
                        {item.status !== 'active' && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => runAction(item._id, 'delete', 'DELETE')}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--glass-border)] bg-[var(--glass-bg)] px-3 py-1.5 text-xs font-semibold text-[var(--text-secondary)] hover:border-rose-600/30 hover:bg-rose-500/15 hover:text-rose-800 disabled:opacity-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>Delete</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </Surface>
      </div>
    </div>
  );
}
