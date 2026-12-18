import React, { useEffect, useState } from 'react';
import { ExternalLink } from 'lucide-react';
import SummaryApi from '../../common';
import GlassButton from '../GlassButton';

export function getSafeProjectUrl(value) {
  const trimmed = String(value || '').trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? parsed.toString() : '';
  } catch {
    return '';
  }
}

export default function PortfolioSourceSettings({ item, onSaved, inline = false }) {
  const [url, setUrl] = useState(item.projectLink || '');
  const [allowed, setAllowed] = useState(item.portfolioCaptureAllowed !== false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    setUrl(item.projectLink || '');
    setAllowed(item.portfolioCaptureAllowed !== false);
  }, [item._id, item.projectLink, item.portfolioCaptureAllowed]);

  const savedUrl = getSafeProjectUrl(item.projectLink);

  async function save(event) {
    event.preventDefault(); setBusy(true); setMessage(''); setError('');
    try {
      const response = await fetch(`${SummaryApi.portfolioSource.url}/${item._id}/portfolio-source`, {
        method: 'PATCH', credentials: 'include', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ projectLink: url, captureAllowed: allowed }),
      });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.message || 'Could not save website URL.');
      setMessage('Website URL saved.');
      if (onSaved) onSaved();
    } catch (cause) { setError(cause.message || 'Could not save.'); }
    finally { setBusy(false); }
  }
  const form = <form onSubmit={save} className={inline ? 'space-y-4' : 'mt-4 space-y-3'}>
      <label className="block text-sm font-medium text-[var(--text-primary)]">
        Website URL
        <input
          type="url"
          maxLength={2000}
          value={url}
          onChange={event => setUrl(event.target.value)}
          placeholder="https://client-website.com"
          className="mt-1.5 block w-full rounded-xl border border-[var(--glass-border)] bg-[var(--glass-bg)] px-3 py-2.5 text-sm text-[var(--text-primary)] outline-none transition placeholder:text-[var(--text-muted)] focus:border-[var(--glass-border-strong)]"
        />
      </label>
      <label className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
        <input type="checkbox" checked={allowed} onChange={event => setAllowed(event.target.checked)} />
        Automatically capture screenshots from this public website
      </label>
      <div className="flex flex-wrap items-center gap-3">
        <GlassButton type="submit" variant="primary" size="sm" disabled={busy}>
          {busy ? 'Saving…' : 'Save Link'}
        </GlassButton>
        {savedUrl ? (
          <GlassButton
            as="a"
            href={savedUrl}
            target="_blank"
            rel="noopener noreferrer"
            size="sm"
          >
            <ExternalLink size={14} />
            Open Website
          </GlassButton>
        ) : null}
      </div>
      {message ? <p role="status" className="text-sm text-[var(--badge-success-fg)]">{message}</p> : null}
      {error ? <p role="alert" className="text-sm text-[var(--danger-fg)]">{error}</p> : null}
    </form>;
  if (inline) return form;
  return <details className="mb-5 rounded-2xl border border-[var(--glass-border)] bg-[var(--glass-bg-subtle)] p-4">
    <summary className="cursor-pointer font-semibold text-[var(--text-primary)]">Website URL &amp; Portfolio</summary>
    {form}
  </details>;
}
