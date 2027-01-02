import React from 'react';
import { CheckCircle, AlertCircle, Clock, PieChart, XCircle, ArrowRightLeft } from 'lucide-react';
import Badge from './Badge';
import { isPlanItem } from '../helpers/orderType';

const getPaymentStatus = (order) => {
  const stateCode = order?.orderState?.code;

  if (stateCode === 'cancelled' || order?.orderVisibility === 'cancelled') {
    return { label: 'Cancelled', tone: 'neutral', icon: XCircle };
  }
  if (stateCode === 'switched' || order?.orderVisibility === 'switched') {
    return { label: 'Switched', tone: 'neutral', icon: ArrowRightLeft };
  }
  if (stateCode === 'rejected' || order?.orderVisibility === 'payment-rejected') {
    return { label: 'Rejected', tone: 'error', icon: AlertCircle };
  }
  if (order?.hasPendingPayment || stateCode === 'pending_approval') {
    return { label: 'Approval Pending', tone: 'pending', icon: Clock };
  }
  if (order?.paymentDueAlert?.kind === 'overdue' || (isPlanItem(order) && order?.autoRenewalStatus === 'paused')) {
    return { label: 'Overdue', tone: 'error', icon: AlertCircle };
  }

  if (order?.isPartialPayment && Array.isArray(order?.installments) && order.installments.length > 0) {
    const hasUnpaid = order.installments.some((installment) => !installment?.paid);
    if (!hasUnpaid) return { label: 'Paid', tone: 'success', icon: CheckCircle };

    const hasPaid = order.installments.some((installment) => installment?.paid);
    if (hasPaid) return { label: 'Partial', tone: 'pending', icon: PieChart };

    return { label: 'Payment Due', tone: 'pending', icon: Clock };
  }

  if ((order?.remainingAmount || 0) > 0 || order?.hasUnpaidInvoice || stateCode === 'payment_due') {
    if ((order?.paidAmount || 0) > 0) {
      return { label: 'Partial', tone: 'pending', icon: PieChart };
    }
    return { label: 'Payment Due', tone: 'pending', icon: Clock };
  }

  return { label: 'Paid', tone: 'success', icon: CheckCircle };
};

// The tone names above are Badge's, not colours. They used to map to
// `bg-emerald-50 text-emerald-700` and friends here — a light tint that is an
// opaque patch on the dark themes, and the exact pairing the badge tokens exist
// to make unwritable.
const PaymentStatusChip = ({ order }) => {
  const status = getPaymentStatus(order);

  return (
    <Badge tone={status.tone} icon={status.icon}>
      {status.label}
    </Badge>
  );
};

export default PaymentStatusChip;
