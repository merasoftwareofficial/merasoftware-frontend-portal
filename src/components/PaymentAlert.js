import React from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertCircle, Clock } from 'lucide-react';
import Surface from './Surface';
import GlassButton from './GlassButton';
import { installmentName } from '../helpers/projectInstallments';

const formatShortDate = (value) => {
  if (!value) return '';
  const d = new Date(value);
  if (!Number.isFinite(d.getTime())) return '';
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
};

const PaymentAlert = ({
  paymentDueAlert,
  installmentNumber,
  installment,
  installmentCount,
  amount,
  projectId,
  progress,
  paymentStatus,
  onClick
}) => {
  const navigate = useNavigate();

  if (paymentDueAlert) {
    const hasPaymentDue = Number(paymentDueAlert.amountDue || 0) > 0;
    const isDanger = paymentDueAlert.kind === 'overdue' || paymentDueAlert.isPaused || paymentDueAlert.deactivationDaysRemaining !== null;
    const amountText = `\u20B9${Number(paymentDueAlert.amountDue || 0).toLocaleString('en-IN')}`;
    const label = paymentDueAlert.orderName || 'your plan';
    let title;
    let body;
    let ctaLabel = hasPaymentDue ? 'Pay Now' : null;

    if (paymentDueAlert.kind === 'expiring_soon') {
      const d = Math.max(0, Number(paymentDueAlert.daysRemaining || 0));
      title = d === 0 ? `Plan Expires Today — ${label}` : `Plan Expiring in ${d} day${d === 1 ? '' : 's'} — ${label}`;
      body = `Your plan is scheduled to expire on ${formatShortDate(paymentDueAlert.expiryDate)}.`;
    } else if (paymentDueAlert.deactivationDaysRemaining !== null && paymentDueAlert.deactivationDaysRemaining !== undefined) {
      const d = Math.max(0, Number(paymentDueAlert.deactivationDaysRemaining));
      title = d === 0 ? `Deactivating Today — ${label}` : `Deactivating in ${d} day${d === 1 ? '' : 's'} — ${label}`;
      body = hasPaymentDue
        ? `Payment of ${amountText} is overdue. Pay now to keep your plan active.`
        : 'Complete your pending uploads or work to keep your project active.';
    } else if (paymentDueAlert.isPaused) {
      title = `Plan Paused — Payment Overdue (${label})`;
      body = `Your payment due date has passed. Pay ${amountText} to reactivate your plan immediately.`;
      ctaLabel = 'Pay Now to Reactivate';
    } else if (paymentDueAlert.kind === 'overdue') {
      const d = Math.max(1, Number(paymentDueAlert.daysOverdue || 1));
      const g = Number(paymentDueAlert.graceDaysRemaining || 0);
      title = `Payment Overdue — ${label}`;
      if (g > 0 && paymentDueAlert.isServicePlan) {
        body = `Payment of ${amountText} is overdue. Pay within ${g} day${g === 1 ? '' : 's'} before your plan pauses.`;
      } else if (g > 0 && paymentDueAlert.graceEndAction === 'auto_cancel') {
        body = `Payment of ${amountText} is overdue. Pay within ${g} day${g === 1 ? '' : 's'} before this unpaid order expires.`;
      } else {
        body = `Payment of ${amountText} is overdue by ${d} day${d === 1 ? '' : 's'}. Complete payment to avoid interruption.`;
      }
    } else if (paymentDueAlert.kind === 'due_today') {
      title = `Payment Due Today — ${label}`;
      body = `Payment of ${amountText} is due today. Complete payment to keep your service running smoothly.`;
    } else {
      const d = Math.max(1, Number(paymentDueAlert.daysRemaining || 1));
      title = `Payment Due in ${d} day${d === 1 ? '' : 's'} — ${label}`;
      body = `Upcoming payment of ${amountText} is due on ${formatShortDate(paymentDueAlert.dueDate)}.`;
    }

    const handlePayDue = () => {
      if (onClick) {
        onClick(paymentDueAlert);
        return;
      }
      if (paymentDueAlert.installmentNumber && paymentDueAlert.orderId) {
        navigate(`/installment-payment/${paymentDueAlert.orderId}/${paymentDueAlert.installmentNumber}`);
        return;
      }
      if (paymentDueAlert.invoiceId) {
        navigate(`/invoice-detail/${paymentDueAlert.invoiceId}`);
      }
    };

    return (
      <Surface tone="subtle" radius="panel" className="mb-4 p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <span className={`badge ${isDanger ? 'badge-error' : 'badge-pending'} mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full`}>
              <AlertCircle className="h-4 w-4" />
            </span>
            <div className="min-w-0 flex-1">
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">{title}</h3>
              <p className="mt-1 text-sm text-[var(--text-secondary)]">{body}</p>
            </div>
          </div>
          {(ctaLabel || onClick) && (
            <GlassButton variant="primary" onClick={handlePayDue} className="shrink-0 self-start sm:self-center">
              {ctaLabel || 'View Details'}
            </GlassButton>
          )}
        </div>
      </Surface>
    );
  }
 
  const handleMakePayment = () => {
    if (onClick) {
      onClick();
    } else {
      navigate(`/installment-payment/${projectId}/${installmentNumber}`);
    }
  };

  // The name comes from the installment itself (helpers/projectInstallments.js).
  const getInstallmentName = (number) => installmentName(installment || { installmentNumber: number }, installmentCount);
  
  // Both states are real statuses — a payment being verified, and a payment
  // that is due — so colour belongs here. What did not belong was the SHAPE:
  // opaque `bg-blue-50` / `bg-amber-50` fills, which ignore the theme entirely.
  // Against the dark page that fill measures 18.5:1 — it opened as a lit slab.
  // And blue is not in the portal palette at all.
  //
  // The button was `bg-amber-600` with `text-[var(--text-primary)]`: 5.60:1 in
  // light but 3.04:1 in dark, because --text-primary goes near-white there.
  const meta = paymentStatus === 'pending-approval'
    ? {
        tone: 'pending',
        Icon: Clock,
        title: 'Payment Verification Pending',
        body: `Your ${getInstallmentName(installmentNumber)} payment is being verified. This process usually takes 1-4 hours. Project development will continue once your payment is approved.`,
        action: false,
      }
    : {
        tone: 'pending',
        Icon: AlertCircle,
        title: `${getInstallmentName(installmentNumber)} Payment Due`,
        body: `Your project has reached ${Math.round(progress)}% completion. Further progress requires payment of \u20B9${amount.toLocaleString()}. Please make the payment to continue development.`,
        action: true,
      };

  return (
    <Surface tone="subtle" radius="panel" className="mb-6 p-4">
      <div className="flex items-start gap-3">
        <span className="badge badge-pending mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full">
          <meta.Icon className="h-4 w-4" />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-semibold text-[var(--text-primary)]">{meta.title}</h3>
          <p className="mt-2 text-sm text-[var(--text-secondary)]">{meta.body}</p>
          {meta.action && (
            <GlassButton variant="primary" onClick={handleMakePayment} className="mt-4">
              Make Payment Now
            </GlassButton>
          )}
        </div>
      </div>
    </Surface>
  );
};

export default PaymentAlert;
