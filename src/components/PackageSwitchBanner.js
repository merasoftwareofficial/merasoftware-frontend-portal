import React from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { ArrowRightLeft, ChevronRight } from 'lucide-react';
import displayINRCurrency from '../helpers/displayCurrency';
import { customerChildState } from '../helpers/customerReturnNavigation';

const formatDate = (date) => {
  if (!date) return '';
  return new Date(date).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
};

export default function PackageSwitchBanner({ order, isAdminView = false, className = '' }) {
  const navigate = useNavigate();
  const location = useLocation();
  const meta = order?.packageSwitchMeta;
  if (!meta) return null;

  const isOut = meta.direction === 'out' || order?.orderVisibility === 'switched';
  const targetOrderId = isOut ? meta.toOrderId || order?.switchedToOrderId : meta.fromOrderId || order?.switchedFromOrderId;
  const targetBilling = isOut ? meta.toBilling : meta.fromBilling;

  const openLinkedOrder = () => {
    if (!targetOrderId || isAdminView) return;
    const path = targetBilling === 'monthly' ? `/plan/${targetOrderId}` : `/order-detail/${targetOrderId}`;
    navigate(path, { state: customerChildState(location) });
  };

  if (isOut) {
    return (
      <div className={`rounded-2xl border border-indigo-300/60 bg-indigo-50/90 p-4 text-slate-900 dark:border-indigo-400/30 dark:bg-indigo-500/10 dark:text-[var(--text-primary)] ${className}`}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <ArrowRightLeft className="mt-0.5 h-5 w-5 shrink-0 text-indigo-600 dark:text-indigo-300" />
            <div>
              <p className="text-base font-semibold">
                Switched to {meta.toPackageName || 'New Package'}
              </p>
              <p className="mt-1 text-sm opacity-85">
                {meta.oldPackageName || 'Previous package'} ({displayINRCurrency(meta.oldTotalAmount || 0)})
                {meta.switchedAt ? ` · Switched on ${formatDate(meta.switchedAt)}` : ''}
                {Number(meta.creditTransferred || 0) > 0
                  ? ` · ${displayINRCurrency(meta.creditTransferred)} adjusted as advance credit`
                  : ''}
                {Number(meta.refundTotal || 0) > 0
                  ? ` · ${displayINRCurrency(meta.refundTotal)} refunded`
                  : ''}
              </p>
              {meta.reason ? <p className="mt-1 text-xs opacity-75">Note: {meta.reason}</p> : null}
            </div>
          </div>
          {!isAdminView && targetOrderId ? (
            <button
              type="button"
              onClick={openLinkedOrder}
              className="inline-flex items-center gap-1 rounded-xl border border-indigo-300 bg-white px-3 py-1.5 text-sm font-semibold text-indigo-700 transition hover:bg-indigo-50 dark:border-indigo-400/40 dark:bg-white/10 dark:text-indigo-200"
            >
              Open new package
              <ChevronRight className="h-4 w-4" />
            </button>
          ) : null}
        </div>
      </div>
    );
  }

  return (
    <div className={`rounded-2xl border border-emerald-300/60 bg-emerald-50/90 p-4 text-slate-900 dark:border-emerald-400/30 dark:bg-emerald-500/10 dark:text-[var(--text-primary)] ${className}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <ArrowRightLeft className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700 dark:text-emerald-300" />
          <div>
            <p className="text-base font-semibold">
              Switched from {meta.fromPackageName || 'Previous Package'}
            </p>
            <p className="mt-1 text-sm opacity-85">
              {meta.fromBoughtAt ? `Originally bought on ${formatDate(meta.fromBoughtAt)} · ` : ''}
              {Number(meta.creditApplied || 0) > 0
                ? `${displayINRCurrency(meta.creditApplied)} advance credited from previous payment`
                : 'Switched without prior payment'}
              {Number(meta.balanceDue || 0) > 0
                ? ` · Balance due: ${displayINRCurrency(meta.balanceDue)}`
                : Number(meta.refundTotal || 0) > 0
                ? ` · Excess settled: ${displayINRCurrency(meta.refundTotal)}`
                : ' · Fully paid'}
            </p>
            {Number(meta.refundTotal || 0) > 0 && Array.isArray(meta.refunds) && meta.refunds.length > 0 ? (
              <p className="mt-1 text-xs opacity-80">
                Settlement:{' '}
                {meta.refunds
                  .map((r) => `${String(r.method).replace('_', ' ')} ${displayINRCurrency(r.amount)}`)
                  .join(' + ')}
              </p>
            ) : null}
            {meta.reason ? <p className="mt-1 text-xs opacity-75">Note: {meta.reason}</p> : null}
          </div>
        </div>
        {!isAdminView && targetOrderId ? (
          <button
            type="button"
            onClick={openLinkedOrder}
            className="inline-flex items-center gap-1 rounded-xl border border-emerald-300 bg-white px-3 py-1.5 text-sm font-semibold text-emerald-800 transition hover:bg-emerald-50 dark:border-emerald-400/40 dark:bg-white/10 dark:text-emerald-200"
          >
            View old order
            <ChevronRight className="h-4 w-4" />
          </button>
        ) : null}
      </div>
    </div>
  );
}
