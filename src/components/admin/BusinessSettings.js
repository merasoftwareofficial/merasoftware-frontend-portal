'use client';
import React, { useEffect, useState } from 'react';
import Surface from '../Surface';
import GlassButton from '../GlassButton';

const inputClassName =
  'w-full min-w-0 rounded-xl border border-[var(--glass-border)] bg-[var(--glass-bg)] px-4 py-2.5 text-sm text-[var(--text-primary)] outline-none transition placeholder:text-[var(--text-muted)] focus:border-[var(--nav-active-bg)] focus:bg-[var(--glass-bg-strong)] disabled:cursor-not-allowed disabled:opacity-60 sm:text-base';
const labelClassName = 'flex min-w-0 flex-col gap-1.5 text-sm font-semibold text-[var(--text-primary)]';

async function request(url, body) {
  const response = await fetch(url, {
    method: body ? 'PATCH' : 'GET', credentials: 'include', cache: 'no-store',
    ...(body ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}),
  });
  const result = await response.json();
  if (!response.ok || !result.success) throw new Error(result.message || 'Settings request failed. Please retry.');
  return result.data;
}

export default function BusinessSettings({ contactEndpoint, invoiceEndpoint }) {
  const [contacts, setContacts] = useState(null);
  const [profile, setProfile] = useState(null);
  const [address, setAddress] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  async function load() {
    setLoading(true); setError('');
    try {
      const [contact, invoice] = await Promise.all([request(contactEndpoint), request(invoiceEndpoint)]);
      setContacts(contact); setProfile(invoice); setAddress(invoice.addressLines.join('\n'));
    } catch (failure) { setError(failure.message); }
    finally { setLoading(false); }
  }
  useEffect(() => {
    let active = true;
    Promise.all([request(contactEndpoint), request(invoiceEndpoint)]).then(([contact, invoice]) => {
      if (active) { setContacts(contact); setProfile(invoice); setAddress(invoice.addressLines.join('\n')); }
    }).catch(failure => { if (active) setError(failure.message); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [contactEndpoint, invoiceEndpoint]);

  async function save(event) {
    event.preventDefault(); setError(''); setNotice('');
    const lines = address.split('\n').map(line => line.trim()).filter(Boolean);
    if (!lines.length || lines.length > 4 || lines.some(line => line.length > 160)) {
      setError('Enter 1–4 address lines, with no more than 160 characters per line.'); return;
    }
    setBusy(true);
    const results = await Promise.allSettled([
      request(invoiceEndpoint, { ...profile, addressLines: lines }),
      request(contactEndpoint, { name: contacts.name, contactEmail: contacts.contactEmail, whatsappNumbers: contacts.whatsappNumbers.filter(Boolean) }),
    ]);
    if (results[0].status === 'fulfilled') { setProfile(results[0].value); setAddress(results[0].value.addressLines.join('\n')); }
    if (results[1].status === 'fulfilled') setContacts(results[1].value);
    const failed = results.flatMap((result, i) => result.status === 'rejected' ? [(i === 0 ? 'Invoice details: ' : 'Team contacts: ') + result.reason.message] : []);
    if (failed.length) setError((failed.length === 1 ? 'Some changes were saved. ' : 'Changes could not be saved. ') + failed.join(' ') + ' Your entered values are retained; retry Save changes.');
    else setNotice('All changes saved.');
    setBusy(false);
  }

  function field(key, label, type = 'text', required = false) {
    return (
      <label className={labelClassName} key={key}>
        <span>{label}</span>
        <input
          className={inputClassName}
          type={type}
          required={required}
          value={profile[key] || ''}
          onChange={event => setProfile({ ...profile, [key]: event.target.value })}
        />
      </label>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-4">
      {error && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--danger-border)] bg-[var(--danger-bg)] p-4 text-sm text-[var(--danger-fg)]">
          <span>{error}</span>
          {!profile && <GlassButton size="sm" onClick={load}>Retry loading</GlassButton>}
        </div>
      )}
      {notice && (
        <div role="status" className="rounded-2xl border border-emerald-300/60 bg-emerald-500/10 p-4 text-sm font-medium text-emerald-800">
          {notice}
        </div>
      )}

      <Surface radius="panel" sheen className="overflow-hidden">
        {loading ? (
          <p role="status" className="relative py-12 text-center text-sm text-[var(--text-muted)]">
            Loading settings…
          </p>
        ) : profile && contacts && (
          <form onSubmit={save} className="relative divide-y divide-[var(--glass-border)]">
            <fieldset disabled={busy} className="p-5 sm:p-7">
              <h2 className="text-lg font-bold text-[var(--text-primary)]">Business &amp; invoice details</h2>
              <p className="mt-1 text-sm text-[var(--text-secondary)]">
                These details appear on new invoices and existing invoices downloaded again.
              </p>

              <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
                {field('businessName', 'Business name', 'text', true)}
                {field('tagline', 'Tagline')}
              </div>

              <label className={`${labelClassName} mt-4`}>
                <span>Invoice address</span>
                <textarea
                  aria-label="Invoice address"
                  required
                  rows={4}
                  value={address}
                  onChange={event => setAddress(event.target.value)}
                  className={`${inputClassName} min-h-[112px] resize-y`}
                />
                <small className="text-xs font-normal text-[var(--text-muted)]">
                  Enter the complete address, using up to four lines.
                </small>
              </label>

              <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                {field('email', 'Invoice email', 'email', true)}
                {field('phone', 'Invoice phone', 'tel', true)}
              </div>
            </fieldset>

            <fieldset disabled={busy} className="p-5 sm:p-7">
              <h2 className="text-lg font-bold text-[var(--text-primary)]">Team notifications</h2>
              <p className="mt-1 text-sm text-[var(--text-secondary)]">
                Manage the contact email and WhatsApp numbers saved for your admin account.
              </p>

              <label className={`${labelClassName} mt-5`}>
                <span>Team contact email</span>
                <input
                  className={inputClassName}
                  type="email"
                  maxLength={254}
                  value={contacts.contactEmail}
                  onChange={event => setContacts({ ...contacts, contactEmail: event.target.value })}
                />
              </label>

              <div className="mt-4 grid gap-3">
                {contacts.whatsappNumbers.map((number, index) => {
                  const code = [...contacts.countries].sort((a, b) => b.code.length - a.code.length).find(country => number.startsWith(country.code))?.code || '+91';
                  return (
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-[180px_minmax(0,1fr)_auto] sm:items-end" key={index}>
                      <label className={labelClassName}>
                        <span>Country code {index + 1}</span>
                        <select
                          className={inputClassName}
                          value={code}
                          onChange={event => setContacts({ ...contacts, whatsappNumbers: contacts.whatsappNumbers.map((n, i) => i === index ? event.target.value + n.slice(code.length) : n) })}
                        >
                          {contacts.countries.map(country => <option key={country.code} value={country.code}>{country.label} ({country.code})</option>)}
                        </select>
                      </label>
                      <label className={labelClassName}>
                        <span>WhatsApp number {index + 1}</span>
                        <input
                          className={inputClassName}
                          type="tel"
                          required
                          value={number.slice(code.length)}
                          onChange={event => setContacts({ ...contacts, whatsappNumbers: contacts.whatsappNumbers.map((n, i) => i === index ? code + event.target.value.replace(/\D/g, '') : n) })}
                        />
                      </label>
                      <button
                        type="button"
                        onClick={() => setContacts({ ...contacts, whatsappNumbers: contacts.whatsappNumbers.filter((_, i) => i !== index) })}
                        className="justify-self-end px-2 py-2.5 text-xs font-semibold text-[var(--danger-fg)] transition hover:underline sm:justify-self-auto"
                      >
                        Remove
                      </button>
                    </div>
                  );
                })}
              </div>

              {contacts.whatsappNumbers.length < 2 && (
                <div className="mt-4">
                  <GlassButton
                    size="sm"
                    onClick={() => setContacts({ ...contacts, whatsappNumbers: [...contacts.whatsappNumbers, '+91'] })}
                  >
                    Add WhatsApp number
                  </GlassButton>
                </div>
              )}

              <p className="mt-4 break-words text-xs text-[var(--text-muted)]">
                Signed in as {contacts.name} · {contacts.loginEmail}
              </p>
            </fieldset>

            <fieldset disabled={busy} className="p-5 sm:p-7">
              <details className="group">
                <summary className="cursor-pointer text-sm font-bold text-[var(--text-primary)] sm:text-base">
                  Additional business details
                </summary>
                <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
                  {field('legalName', 'Legal name (optional)')}
                  {field('gstin', 'GSTIN (optional)')}
                  {field('pan', 'PAN (optional)')}
                  {field('websiteUrl', 'Website URL', 'url', true)}
                  {field('termsUrl', 'Terms URL', 'url', true)}
                  <label className={labelClassName}>
                    <span>Admin display name</span>
                    <input
                      className={inputClassName}
                      required
                      maxLength={120}
                      value={contacts.name}
                      onChange={event => setContacts({ ...contacts, name: event.target.value })}
                    />
                  </label>
                </div>
              </details>
            </fieldset>

            <div className="flex flex-col gap-3 bg-[var(--glass-bg-subtle)] px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-7">
              <small className="text-xs text-[var(--text-muted)]">
                Website and portal use the same saved settings.
              </small>
              <GlassButton
                type="submit"
                variant="primary"
                size="md"
                disabled={busy}
                className="disabled:cursor-not-allowed disabled:opacity-60"
              >
                {busy ? 'Saving…' : 'Save changes'}
              </GlassButton>
            </div>
          </form>
        )}
      </Surface>
    </div>
  );
}

