import React, { useState } from 'react';
import { toast } from 'sonner';
import SummaryApi from '../../common';
import { useResource } from '../../hooks/useResource';
import { ADMIN_SETTINGS_CACHE } from '../../utils/resourceCache';
import DataSpinner from './DataSpinner';

const empty = { businessName: '', legalName: '', tagline: '', addressLines: [''], email: '', phone: '', websiteUrl: '', termsUrl: '', gstin: '', pan: '' };

export default function InvoiceBusinessSettings() {
  const [data, setData] = useState(empty); const [saving, setSaving] = useState(false);
  const { loading, error } = useResource(
    SummaryApi.invoiceSettings.url,
    value => {
      if (value) setData({ ...empty, ...value, addressLines: value.addressLines?.length ? value.addressLines : [''] });
    },
    { cache: ADMIN_SETTINGS_CACHE }
  );
  React.useEffect(() => { if (error) toast.error(error); }, [error]);
  const update = (key, value) => setData(current => ({ ...current, [key]: value }));
  const save = async event => { event.preventDefault(); setSaving(true); try { const response = await fetch(SummaryApi.updateInvoiceSettings.url, { method: 'PATCH', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) }); const result = await response.json(); if (!response.ok || !result.success) throw new Error(result.message || 'Could not save invoice settings'); setData({ ...empty, ...result.data, addressLines: result.data.addressLines }); toast.success('Invoice settings saved'); } catch (error) { toast.error(error.message); } finally { setSaving(false); } };
  if (loading) return <DataSpinner />;
  return <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6"><h3 className="text-lg font-bold text-slate-900">Invoice &amp; Business Profile</h3><p className="mt-1 text-sm text-slate-500">Used live on every invoice view, download and resend—including historical invoices downloaded again.</p><form className="mt-5 space-y-4" onSubmit={save}><div className="grid gap-4 sm:grid-cols-2">{[['businessName','Business name'],['legalName','Legal name (optional)'],['tagline','Tagline'],['email','Invoice email'],['phone','Invoice phone'],['websiteUrl','Website URL'],['termsUrl','Terms URL'],['gstin','GSTIN (optional)'],['pan','PAN (optional)']].map(([key,label]) => <label key={key} className="block text-sm font-medium text-slate-700">{label}<input required={['businessName','email','phone','websiteUrl','termsUrl'].includes(key)} type={key === 'email' ? 'email' : key.endsWith('Url') ? 'url' : 'text'} value={data[key]} onChange={event => update(key, event.target.value)} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5" /></label>)}</div><fieldset><legend className="text-sm font-medium text-slate-700">Invoice address</legend>{data.addressLines.map((line, index) => <div className="mt-2 flex gap-2" key={index}><input required={index === 0} value={line} onChange={event => update('addressLines', data.addressLines.map((item, i) => i === index ? event.target.value : item))} className="min-w-0 flex-1 rounded-xl border border-slate-200 px-3 py-2.5" aria-label={`Invoice address line ${index + 1}`} />{data.addressLines.length > 1 && <button type="button" onClick={() => update('addressLines', data.addressLines.filter((_, i) => i !== index))} className="rounded-xl border px-3 text-sm text-red-700">Remove</button>}</div>)}{data.addressLines.length < 4 && <button type="button" onClick={() => update('addressLines', [...data.addressLines, ''])} className="mt-2 text-sm font-semibold text-blue-700">Add address line</button>}</fieldset><button disabled={saving} className="rounded-xl bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{saving ? 'Saving…' : 'Save invoice profile'}</button></form></section>;
}
