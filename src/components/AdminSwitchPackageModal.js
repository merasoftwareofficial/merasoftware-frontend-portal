import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ArrowRightLeft, Loader2, X } from 'lucide-react';
import { toast } from 'sonner';
import SummaryApi from '../common';
import displayINRCurrency from '../helpers/displayCurrency';
import PaymentMethodFields from './PaymentMethodFields';
import IstDateTimePicker from './IstDateTimePicker';
import {
  PAYMENT_METHOD_OPTIONS,
  createPaymentEntry,
  getPaymentEntryError,
  toPaymentRequest,
} from '../helpers/paymentMethodRules';

const REFUND_MODE_OPTIONS = [
  { key: 'wallet', label: 'Client Wallet', hint: 'Instant credit to wallet' },
  { key: 'source', label: 'To source', hint: 'Same proportion it was paid' },
  { key: 'wallet_first', label: 'Wallet first', hint: 'Fill wallet first, then rest' },
  { key: 'manual', label: 'Manual', hint: 'Set each method yourself' },
];

const BILLING_CYCLE_LABELS = {
  monthly: 'Monthly',
  quarterly: 'Quarterly',
  half_yearly: 'Half-yearly',
  yearly: 'Yearly',
};

const createSwitchKey = () =>
  typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : `sw-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

export default function AdminSwitchPackageModal({ order, onClose, onSwitched }) {
  const [step, setStep] = useState(1);
  const [previewLoading, setPreviewLoading] = useState(true);
  const [preview, setPreview] = useState(null);
  const [packages, setPackages] = useState([]);
  const [packagesError, setPackagesError] = useState('');

  const [selectedPackageId, setSelectedPackageId] = useState('');
  const [billingCycle, setBillingCycle] = useState('monthly');
  const [tenureMonths, setTenureMonths] = useState(1);
  const [paymentType, setPaymentType] = useState('full');
  const [installmentCount, setInstallmentCount] = useState(2);

  const [quoteData, setQuoteData] = useState(null);
  const [quoteLoading, setQuoteLoading] = useState(false);
  const [quoteError, setQuoteError] = useState('');

  const [creditInput, setCreditInput] = useState('');
  const [reason, setReason] = useState('');

  // Step 2: Upgrade payment ("Record Payment Now" vs "Just Switch Package, Let Client Pay the Bill")
  const [paymentAction, setPaymentAction] = useState('skip');
  const [paymentEntry, setPaymentEntry] = useState(() => createPaymentEntry());
  const [paymentDate, setPaymentDate] = useState('');
  const [paymentNotes, setPaymentNotes] = useState('');

  // Step 2: Downgrade refund options
  const [refundMode, setRefundMode] = useState('wallet');
  const [sourceEntries, setSourceEntries] = useState({});
  const [manualEntries, setManualEntries] = useState([createPaymentEntry('wallet')]);
  const [manualAmounts, setManualAmounts] = useState(['']);

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [switchKey] = useState(createSwitchKey);

  useEffect(() => {
    if (!order?._id) return;
    let active = true;
    setPreviewLoading(true);
    setPackagesError('');

    Promise.all([
      fetch(`${SummaryApi.adminSwitchPackagePreview.url}/${order._id}/switch-preview`, {
        credentials: 'include',
        cache: 'no-store',
      }).then((r) => r.json()),
      fetch(SummaryApi.adminSalesPackages.url, {
        credentials: 'include',
        cache: 'no-store',
      }).then((r) => r.json()),
    ])
      .then(([prevRes, pkgRes]) => {
        if (!active) return;
        if (!prevRes?.success) {
          throw new Error(prevRes?.message || 'Could not load switch preview');
        }
        setPreview(prevRes.data);
        setCreditInput(String(prevRes.data.suggestedCredit ?? prevRes.data.totalPaid ?? 0));

        const initialSource = {};
        (prevRes.data.legs || []).forEach((leg) => {
          initialSource[leg.method] = createPaymentEntry(leg.method);
        });
        setSourceEntries(initialSource);

        if (!pkgRes?.success) {
          setPackagesError(pkgRes?.message || 'Could not load packages');
        } else {
          const published = (pkgRes.data?.packages || []).filter((p) => p.status === 'published');
          setPackages(published);
        }
      })
      .catch((err) => {
        if (active) setPackagesError(err.message || 'Could not load switch details');
      })
      .finally(() => {
        if (active) setPreviewLoading(false);
      });

    return () => {
      active = false;
    };
  }, [order?._id]);

  const selectedPackage = useMemo(
    () => packages.find((p) => p.id === selectedPackageId) || null,
    [packages, selectedPackageId]
  );

  useEffect(() => {
    if (!selectedPackage) {
      setQuoteData(null);
      setQuoteError('');
      return;
    }
    if (selectedPackage.billing === 'monthly') {
      const firstCycle = selectedPackage.monthly?.billingOptions?.[0]?.billingCycle || 'monthly';
      setBillingCycle((prev) =>
        selectedPackage.monthly?.billingOptions?.some((o) => o.billingCycle === prev) ? prev : firstCycle
      );
      const maxT = Number(selectedPackage.monthly?.maxTenureMonths || 12);
      setTenureMonths((prev) => Math.min(Math.max(1, Number(prev) || 1), maxT));
    } else {
      setPaymentType('full');
    }
  }, [selectedPackage]);

  useEffect(() => {
    if (!selectedPackage) return;
    const controller = new AbortController();
    setQuoteLoading(true);
    setQuoteError('');

    const choice =
      selectedPackage.billing === 'monthly'
        ? { billingCycle, tenureMonths: Number(tenureMonths) || 1 }
        : { paymentOption: paymentType === 'partial' ? `installments_${installmentCount}` : 'full' };

    fetch(SummaryApi.adminSalesPackagesQuote.url, {
      method: SummaryApi.adminSalesPackagesQuote.method,
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ packageId: selectedPackage.id, choice }),
      signal: controller.signal,
    })
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok || !data?.success) {
          throw new Error(data?.message || 'Could not calculate package price');
        }
        setQuoteData(data.data);
      })
      .catch((err) => {
        if (err.name !== 'AbortError') {
          setQuoteError(err.message || 'Could not calculate package price');
          setQuoteData(null);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setQuoteLoading(false);
      });

    return () => controller.abort();
  }, [selectedPackage, billingCycle, tenureMonths, paymentType, installmentCount]);

  const newTotal = useMemo(() => {
    if (!quoteData) return 0;
    return Number(quoteData.quote?.finalPrice ?? quoteData.packageQuote?.quote?.finalPrice ?? 0);
  }, [quoteData]);

  const creditAmount = useMemo(() => {
    const num = Number(creditInput);
    if (!Number.isFinite(num) || num < 0) return 0;
    return Math.min(num, Number(preview?.maxCredit || 0));
  }, [creditInput, preview]);

  const appliedCredit = quoteData ? Math.min(creditAmount, newTotal) : 0;
  const balanceDue = quoteData ? Math.max(0, newTotal - creditAmount) : 0;
  const excessRefund = quoteData ? Math.max(0, creditAmount - newTotal) : 0;

  const isOneTimeInstallments =
    selectedPackage &&
    selectedPackage.billing !== 'monthly' &&
    Array.isArray(selectedPackage.paymentOptions) &&
    selectedPackage.paymentOptions.some((o) => o !== 'full');

  const isSameExactPackage = Boolean(
    preview &&
      selectedPackage &&
      quoteData &&
      preview.packageId === selectedPackage.id &&
      preview.billing === (selectedPackage.billing === 'monthly' ? 'monthly' : 'one_time') &&
      Math.round(Number(preview.oldTotal || 0) * 100) === Math.round(newTotal * 100)
  );

  const handleGoToStep2 = () => {
    setSubmitError('');
    const parsedCredit = Number(creditInput);
    if (!Number.isFinite(parsedCredit) || parsedCredit < 0 || parsedCredit > Number(preview?.maxCredit || 0)) {
      setSubmitError(`Advance credit must be between ₹0 and ₹${preview?.maxCredit || 0}`);
      return;
    }
    if (isSameExactPackage) {
      setSubmitError('Order is already on this exact package and price. Choose another package or option.');
      return;
    }
    setStep(2);
  };

  const handleSubmit = async () => {
    if (!preview || !selectedPackage || !quoteData) return;
    setSubmitError('');

    const parsedCredit = Number(creditInput);
    if (!Number.isFinite(parsedCredit) || parsedCredit < 0 || parsedCredit > Number(preview.maxCredit || 0)) {
      setSubmitError(`Advance credit must be between ₹0 and ₹${preview.maxCredit || 0}`);
      return;
    }

    let recordPaymentPayload = null;
    if (balanceDue > 0 && paymentAction === 'record') {
      const entryErr = getPaymentEntryError(paymentEntry);
      if (entryErr) {
        setSubmitError(entryErr);
        return;
      }
      const reqPay = toPaymentRequest(paymentEntry);
      recordPaymentPayload = {
        paymentMethod: reqPay.paymentMethod,
        transactionReference: reqPay.reference,
        paymentDetails: reqPay.paymentDetails,
        notes: paymentNotes.trim(),
        ...(paymentDate ? { paymentDate } : {}),
      };
    }

    let referenceIds = {};
    let paymentDetailsByMethod = {};
    let manualLegs = null;

    if (excessRefund > 0) {
      if (refundMode === 'source' || refundMode === 'wallet_first') {
        for (const leg of preview.legs || []) {
          if (leg.method === 'wallet' || leg.method === 'cash') continue;
          const entry = sourceEntries[leg.method] || createPaymentEntry(leg.method);
          const err = getPaymentEntryError(entry);
          if (err) {
            setSubmitError(`${leg.method.toUpperCase()}: ${err}`);
            return;
          }
          const reqData = toPaymentRequest(entry);
          referenceIds[leg.method] = reqData.reference;
          paymentDetailsByMethod[leg.method] = reqData.paymentDetails;
        }
      } else if (refundMode === 'manual') {
        manualLegs = {};
        let sum = 0;
        for (let i = 0; i < manualEntries.length; i += 1) {
          const entry = manualEntries[i];
          const amt = Number(manualAmounts[i] || 0);
          if (!(amt > 0)) continue;
          const err = getPaymentEntryError(entry);
          if (err) {
            setSubmitError(`${entry.method.toUpperCase()}: ${err}`);
            return;
          }
          manualLegs[entry.method] = (manualLegs[entry.method] || 0) + amt;
          sum += amt;
          const reqData = toPaymentRequest(entry);
          if (reqData.reference) referenceIds[entry.method] = reqData.reference;
          if (Object.keys(reqData.paymentDetails || {}).length) {
            paymentDetailsByMethod[entry.method] = reqData.paymentDetails;
          }
        }
        if (Math.round(sum * 100) !== Math.round(excessRefund * 100)) {
          setSubmitError(`Refund split must total ${displayINRCurrency(excessRefund)}`);
          return;
        }
      }
    }

    const pkgQuote = quoteData.packageQuote;
    const offer = pkgQuote?.quote?.offer || null;

    const payload = {
      switchKey,
      packageId: selectedPackage.id,
      packageQuoteKey: pkgQuote?.quoteKey,
      ...(offer?.slug ? { offerSlug: offer.slug, offerQuoteKey: offer.quoteKey } : {}),
      sellingPrice: newTotal,
      creditAmount: parsedCredit,
      reason: reason.trim(),
      ...(selectedPackage.billing === 'monthly'
        ? { monthlyChoice: { billingCycle, tenureMonths: Number(tenureMonths) || 1 } }
        : {
            paymentType: paymentType === 'partial' ? 'partial' : 'full',
            ...(paymentType === 'partial' ? { installmentCount } : {}),
          }),
      ...(recordPaymentPayload ? { recordPayment: recordPaymentPayload } : {}),
      ...(excessRefund > 0
        ? {
            refundMode,
            referenceIds,
            paymentDetailsByMethod,
            ...(manualLegs ? { manualLegs } : {}),
            refundReason: reason.trim() || 'Package switch downgrade',
          }
        : {}),
    };

    setSubmitting(true);
    try {
      const response = await fetch(`${SummaryApi.adminSwitchPackage.url}/${order._id}/switch-package`, {
        method: SummaryApi.adminSwitchPackage.method,
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const result = await response.json();
      if (!response.ok || !result?.success) {
        throw new Error(result?.message || 'Could not switch package');
      }
      toast.success('Package switched successfully');
      if (onSwitched) onSwitched(result.data);
      onClose();
    } catch (err) {
      setSubmitError(err.message || 'Could not switch package');
      toast.error(err.message || 'Could not switch package');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 px-4 py-6">
      <div className="max-h-full w-full max-w-2xl overflow-y-auto rounded-[2rem] border border-slate-200 bg-white p-6 text-slate-900 shadow-2xl">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">
              <ArrowRightLeft size={18} />
            </span>
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                Switch Package {step === 2 ? '· Payment & Confirm' : ''}
              </h2>
              <p className="text-sm text-slate-500">
                {step === 1
                  ? 'Step 1 of 2: Choose the new package and advance credit to carry forward.'
                  : 'Step 2 of 2: Review settlement and confirm the switch.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="rounded-xl p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
            aria-label="Close modal"
          >
            <X size={18} />
          </button>
        </div>

        {previewLoading ? (
          <div className="flex items-center justify-center gap-2 py-12 text-sm text-slate-500">
            <Loader2 size={18} className="animate-spin" />
            Checking order and available packages...
          </div>
        ) : packagesError && !preview ? (
          <div className="mt-5 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
            {packagesError}
          </div>
        ) : preview && step === 1 ? (
          <div className="mt-5 space-y-5">
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Current Order</p>
                  <p className="text-base font-bold text-slate-900">
                    {preview.packageName} ({preview.billing === 'monthly' ? 'Monthly' : 'One-Time'})
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-xs text-slate-500">Net Paid</p>
                  <p className="text-base font-bold text-emerald-700">{displayINRCurrency(preview.totalPaid)}</p>
                </div>
              </div>
              {preview.totalPaid > 0 ? (
                <div className="mt-3">
                  <label className="block text-xs font-semibold text-slate-600">
                    Advance credit to carry forward (Max {displayINRCurrency(preview.maxCredit)})
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={preview.maxCredit}
                    step="0.01"
                    value={creditInput}
                    onChange={(e) => setCreditInput(e.target.value)}
                    disabled={submitting}
                    className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500"
                  />
                </div>
              ) : (
                <p className="mt-2 text-xs text-slate-500">No payment received yet — switching without advance credit.</p>
              )}
            </div>

            <div>
              <label className="block text-sm font-semibold text-slate-700">Select New Package</label>
              <select
                value={selectedPackageId}
                onChange={(e) => setSelectedPackageId(e.target.value)}
                disabled={submitting}
                className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-indigo-500"
              >
                <option value="">Choose a published package...</option>
                {packages.map((pkg) => (
                  <option key={pkg.id} value={pkg.id}>
                    {pkg.name} · {pkg.billing === 'monthly' ? 'Monthly' : 'One-Time'} ({displayINRCurrency(pkg.discountedPrice)})
                  </option>
                ))}
              </select>
              {packagesError ? <p className="mt-1 text-xs text-rose-600">{packagesError}</p> : null}
            </div>

            {selectedPackage?.billing === 'monthly' ? (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-600">Billing cycle</label>
                  <select
                    value={billingCycle}
                    onChange={(e) => setBillingCycle(e.target.value)}
                    disabled={submitting}
                    className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
                  >
                    {(selectedPackage.monthly?.billingOptions || []).map((opt) => (
                      <option key={opt.billingCycle} value={opt.billingCycle}>
                        {BILLING_CYCLE_LABELS[opt.billingCycle] || opt.billingCycle}
                        {opt.discountPercent > 0 ? ` (${opt.discountPercent}% off)` : ''}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600">
                    Tenure (months, max {selectedPackage.monthly?.maxTenureMonths || 12})
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={selectedPackage.monthly?.maxTenureMonths || 12}
                    value={tenureMonths}
                    onChange={(e) => setTenureMonths(e.target.value)}
                    disabled={submitting}
                    className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
                  />
                </div>
              </div>
            ) : null}

            {isOneTimeInstallments ? (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-600">Payment schedule</label>
                  <select
                    value={paymentType}
                    onChange={(e) => setPaymentType(e.target.value)}
                    disabled={submitting}
                    className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
                  >
                    <option value="full">Full payment</option>
                    <option value="partial">Installments</option>
                  </select>
                </div>
                {paymentType === 'partial' ? (
                  <div>
                    <label className="block text-xs font-semibold text-slate-600">Installment count</label>
                    <select
                      value={installmentCount}
                      onChange={(e) => setInstallmentCount(Number(e.target.value))}
                      disabled={submitting}
                      className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
                    >
                      {selectedPackage.paymentOptions?.includes('installments_2') ? <option value={2}>2 Installments</option> : null}
                      {selectedPackage.paymentOptions?.includes('installments_3') ? <option value={3}>3 Installments</option> : null}
                    </select>
                  </div>
                ) : null}
              </div>
            ) : null}

            {quoteLoading ? (
              <div className="flex items-center gap-2 text-sm text-slate-500">
                <Loader2 size={15} className="animate-spin" />
                Calculating package quote...
              </div>
            ) : quoteError ? (
              <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{quoteError}</div>
            ) : quoteData ? (
              <div className="rounded-2xl border border-indigo-200 bg-indigo-50/70 p-4 space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-slate-600">
                    New package price
                    {quoteData.packageQuote?.quote?.offer ? ` (${quoteData.packageQuote.quote.offer.title})` : ''}
                  </span>
                  <span className="font-bold text-slate-900">{displayINRCurrency(newTotal)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Advance credit applied</span>
                  <span className="font-semibold text-emerald-700">−{displayINRCurrency(appliedCredit)}</span>
                </div>
                {balanceDue > 0 ? (
                  <div className="flex justify-between border-t border-indigo-200 pt-2 font-bold text-amber-800">
                    <span>Upgrade · Balance due from client</span>
                    <span>{displayINRCurrency(balanceDue)}</span>
                  </div>
                ) : excessRefund > 0 ? (
                  <div className="flex justify-between border-t border-indigo-200 pt-2 font-bold text-emerald-800">
                    <span>Downgrade · Excess to refund / wallet</span>
                    <span>{displayINRCurrency(excessRefund)}</span>
                  </div>
                ) : (
                  <div className="flex justify-between border-t border-indigo-200 pt-2 font-bold text-emerald-700">
                    <span>Fully settled</span>
                    <span>₹0 due</span>
                  </div>
                )}
              </div>
            ) : null}

            <div>
              <label className="block text-xs font-semibold text-slate-600">Switch note / reason (optional)</label>
              <input
                type="text"
                maxLength={300}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                disabled={submitting}
                placeholder="e.g., Client requested upgrade to Startup package"
                className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
              />
            </div>

            {submitError ? (
              <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{submitError}</div>
            ) : null}

            <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-4">
              <button
                type="button"
                onClick={onClose}
                disabled={submitting}
                className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleGoToStep2}
                disabled={quoteLoading || !quoteData || !selectedPackage}
                className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-5 py-2 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {balanceDue > 0
                  ? 'Next: Payment Settings'
                  : excessRefund > 0
                  ? 'Next: Settlement Options'
                  : 'Next: Confirm Switch'}
              </button>
            </div>
          </div>
        ) : preview && step === 2 ? (
          <div className="mt-5 space-y-5">
            {balanceDue > 0 ? (
              <>
                <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3">
                  <p className="text-sm font-semibold text-slate-500">Amount Due Now</p>
                  <p className="mt-1 text-2xl font-bold text-slate-900">{displayINRCurrency(balanceDue)}</p>
                  <p className="mt-1 text-xs text-slate-500">
                    {selectedPackage?.name} ({displayINRCurrency(newTotal)}) minus {displayINRCurrency(appliedCredit)} advance credit from {preview.packageName}.
                  </p>
                </div>

                <div className="flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={() => setPaymentAction('record')}
                    disabled={submitting}
                    className={`rounded-2xl border px-4 py-2.5 text-sm font-semibold transition ${
                      paymentAction === 'record'
                        ? 'border-emerald-400 bg-emerald-50 text-emerald-700'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    Record Payment Now
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaymentAction('skip')}
                    disabled={submitting}
                    className={`rounded-2xl border px-4 py-2.5 text-sm font-semibold transition ${
                      paymentAction === 'skip'
                        ? 'border-emerald-400 bg-emerald-50 text-emerald-700'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    Just Switch Package, Let Client Pay the Bill
                  </button>
                </div>

                {paymentAction === 'record' ? (
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    <PaymentMethodFields
                      entry={paymentEntry}
                      onChange={setPaymentEntry}
                      disabled={submitting}
                      labelClassName="mb-1.5 block text-sm font-semibold text-slate-700"
                      inputClassName="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-emerald-400"
                    />
                    <div className="md:col-span-2">
                      <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                        Payment Date <span className="font-normal text-slate-400">(optional — leave empty for now)</span>
                      </label>
                      <IstDateTimePicker
                        value={paymentDate}
                        onChange={({ iso }) => setPaymentDate(iso)}
                        defaultTime="now"
                        maxDate="today"
                        disabled={submitting}
                        theme="light"
                        inputClassName="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900"
                        allowClear
                        dateAriaLabel="Payment date"
                        timeAriaLabel="Payment time (IST)"
                      />
                    </div>
                    <div className="md:col-span-2">
                      <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                        Internal Note <span className="font-normal text-slate-400">(optional)</span>
                      </label>
                      <textarea
                        rows={2}
                        value={paymentNotes}
                        onChange={(e) => setPaymentNotes(e.target.value)}
                        disabled={submitting}
                        placeholder="e.g. Collected balance via UPI"
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-emerald-400"
                      />
                    </div>
                  </div>
                ) : (
                  <p className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
                    The new package will be switched with {displayINRCurrency(appliedCredit)} advance credit applied, and a bill of {displayINRCurrency(balanceDue)} will remain due for the client to pay (or for you to record later).
                  </p>
                )}
              </>
            ) : excessRefund > 0 ? (
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 space-y-3">
                <p className="text-sm font-semibold text-slate-800">
                  How should the excess {displayINRCurrency(excessRefund)} be settled?
                </p>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {REFUND_MODE_OPTIONS.map((opt) => (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => setRefundMode(opt.key)}
                      disabled={submitting}
                      className={`rounded-xl border px-3 py-2 text-left text-xs transition ${
                        refundMode === opt.key
                          ? 'border-indigo-500 bg-indigo-50 font-semibold text-indigo-800'
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      <div>{opt.label}</div>
                      <div className="mt-0.5 text-[11px] opacity-75">{opt.hint}</div>
                    </button>
                  ))}
                </div>

                {(refundMode === 'source' || refundMode === 'wallet_first') &&
                  (preview.legs || []).some((l) => l.method !== 'wallet' && l.method !== 'cash') ? (
                  <div className="space-y-3 pt-2">
                    {(preview.legs || [])
                      .filter((l) => l.method !== 'wallet' && l.method !== 'cash')
                      .map((leg) => (
                        <div key={leg.method} className="rounded-xl border border-slate-200 bg-white p-3">
                          <p className="text-xs font-semibold uppercase text-slate-600">
                            {leg.method.replace('_', ' ')} refund details
                          </p>
                          <PaymentMethodFields
                            entry={sourceEntries[leg.method] || createPaymentEntry(leg.method)}
                            onChange={(next) =>
                              setSourceEntries((prev) => ({ ...prev, [leg.method]: next }))
                            }
                            hideMethodSelect
                            disabled={submitting}
                            inputClassName="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
                          />
                        </div>
                      ))}
                  </div>
                ) : null}

                {refundMode === 'manual' ? (
                  <div className="space-y-3 pt-2">
                    {manualEntries.map((entry, idx) => (
                      <div key={idx} className="rounded-xl border border-slate-200 bg-white p-3 space-y-2">
                        <div className="flex items-center gap-2">
                          <input
                            type="number"
                            min={0}
                            step="1"
                            placeholder="Amount (₹)"
                            value={manualAmounts[idx] || ''}
                            onChange={(e) =>
                              setManualAmounts((prev) => prev.map((v, i) => (i === idx ? e.target.value : v)))
                            }
                            className="w-36 rounded-xl border border-slate-200 px-3 py-2 text-sm"
                          />
                          {manualEntries.length > 1 ? (
                            <button
                              type="button"
                              onClick={() => {
                                setManualEntries((prev) => prev.filter((_, i) => i !== idx));
                                setManualAmounts((prev) => prev.filter((_, i) => i !== idx));
                              }}
                              className="text-xs font-semibold text-rose-600"
                            >
                              Remove
                            </button>
                          ) : null}
                        </div>
                        <PaymentMethodFields
                          entry={entry}
                          onChange={(next) =>
                            setManualEntries((prev) => prev.map((e, i) => (i === idx ? next : e)))
                          }
                          methods={PAYMENT_METHOD_OPTIONS.map((m) => m.value)}
                          disabled={submitting}
                          inputClassName="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
                        />
                      </div>
                    ))}
                    <button
                      type="button"
                      onClick={() => {
                        setManualEntries((prev) => [...prev, createPaymentEntry('upi')]);
                        setManualAmounts((prev) => [...prev, '']);
                      }}
                      className="text-xs font-semibold text-indigo-600 hover:underline"
                    >
                      + Add another refund method
                    </button>
                  </div>
                ) : null}
              </div>
            ) : (
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 space-y-2 text-sm">
                <p className="font-bold text-emerald-900">Ready to Switch</p>
                <p className="text-emerald-800">
                  Switching <strong>{preview.packageName}</strong> → <strong>{selectedPackage?.name}</strong> ({displayINRCurrency(newTotal)})
                  {appliedCredit > 0 ? ` with ${displayINRCurrency(appliedCredit)} advance credit applied.` : '.'}
                </p>
                <p className="text-xs text-emerald-700">The previous order will be closed as Switched and the new order will become active immediately.</p>
              </div>
            )}

            {submitError ? (
              <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{submitError}</div>
            ) : null}

            <div className="flex items-center justify-between gap-3 border-t border-slate-100 pt-4">
              <button
                type="button"
                onClick={() => { setSubmitError(''); setStep(1); }}
                disabled={submitting}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50"
              >
                <ArrowLeft size={15} />
                Back
              </button>
              <button
                type="button"
                onClick={handleSubmit}
                disabled={submitting}
                className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {submitting ? <Loader2 size={15} className="animate-spin" /> : <ArrowRightLeft size={15} />}
                Confirm Package Switch
              </button>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
