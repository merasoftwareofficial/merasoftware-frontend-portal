import { useResource } from '../hooks/useResource';
import { ADMIN_PAYMENT_RECORD_CACHE } from '../utils/resourceCache';
import React, { useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, Download, Eye, Mail, Send, Share2, Wallet } from "lucide-react";
import { toast } from "sonner";
import SummaryApi from "../common";
import { downloadAuthenticatedFile } from "../helpers/downloadFile";
import { getTransactionPaymentLabel } from "../helpers/paymentLedger";
import { getOrderDisplayName } from "../helpers/orderPresentation";
import { getPaymentMethodText, isFreeInvoice, isComplimentaryInvoice, COMPLIMENTARY_INVOICE_LABEL } from "../helpers/invoicePresentation";
import PaymentMethodFields from "../components/PaymentMethodFields";
import RejectionReasonPicker from "../components/RejectionReasonPicker";
import DataSpinner from "../components/admin/DataSpinner";
import Surface from "../components/Surface";
import GlassButton from "../components/GlassButton";
import Badge from "../components/Badge";
import Modal from "../components/Modal";
import { createPaymentEntry, getPaymentEntryError, toPaymentRequest } from "../helpers/paymentMethodRules";
import { adminReturnState, getAdminReturnTarget } from "../helpers/adminReturnNavigation";

const safeDateTime = (value) => {
  if (!value) return null;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
};

const formatDateTime = (value) => {
  const parsed = safeDateTime(value);
  return parsed ? parsed.toLocaleString("en-IN") : "N/A";
};

const formatCurrency = (value) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(Number(value || 0));

const getLedgerStatusLabel = (status) => {
  const normalizedStatus = String(status || "").toLowerCase();
  if (["completed", "paid", "approved"].includes(normalizedStatus)) return "Paid";
  if (["pending", "pending-approval", "unpaid", "overdue"].includes(normalizedStatus)) return "Pending";
  if (["rejected", "failed", "cancelled", "canceled"].includes(normalizedStatus)) return "Rejected";
  return status ? String(status).replace(/_/g, " ") : "N/A";
};

const ORDINALS = ["1st", "2nd", "3rd", "4th", "5th", "6th", "7th", "8th", "9th", "10th"];
const getOrdinal = (n) => ORDINALS[n - 1] || `${n}th`;

const getPaymentLabel = (transaction, invoice) => {
  if (transaction) return getTransactionPaymentLabel(transaction);
  if (isComplimentaryInvoice(invoice)) return COMPLIMENTARY_INVOICE_LABEL;
  if (invoice?.invoiceType === "plan_renewal") return "Plan Renewal";
  if (invoice?.installmentNumber) return `${getOrdinal(invoice.installmentNumber)} Installment`;
  return "Invoice";
};

const getBadgeTone = (label) => {
  switch ((label || "").toLowerCase()) {
    case "paid":
      return "success";
    case "pending":
      return "pending";
    case "rejected":
      return "error";
    default:
      return "neutral";
  }
};

const reminderTemplates = {
  gentle: "This is a friendly reminder that your invoice payment is still pending. Please clear the payment at your earliest convenience.",
  overdue: "Your invoice is overdue. Please clear the pending payment to avoid interruption in service processing.",
  final: "This is a final reminder for your pending invoice payment. Please complete the payment as soon as possible.",
};

const InfoLine = ({ label, value }) => (
  <div className="rounded-2xl border border-[var(--glass-border)] bg-[var(--glass-bg-subtle)] px-4 py-3">
    <p className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">{label}</p>
    <p className="mt-1 break-words text-sm font-semibold text-[var(--text-primary)]">{value || "N/A"}</p>
  </div>
);

const SinglePaymentRecordDetail = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { customerId, recordType, recordId } = useParams();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [record, setRecord] = useState(null);
  const [actionLoading, setActionLoading] = useState("");
  const [template, setTemplate] = useState("gentle");
  const [customMessage, setCustomMessage] = useState(reminderTemplates.gentle);
  const [markPaidEntry, setMarkPaidEntry] = useState(() => createPaymentEntry());
  const [markPaidNote, setMarkPaidNote] = useState("");
  const [rejectionReason, setRejectionReason] = useState("");
  const [confirmAction, setConfirmAction] = useState(null);

  const transaction = record?.transaction || null;
  const invoice = record?.invoice || null;
  const primaryStatus = getLedgerStatusLabel(transaction?.status || invoice?.status);
  const canUseInvoiceActions = Boolean(invoice?._id);
  const canSendReminder = Boolean(invoice?._id && ["unpaid", "overdue"].includes(invoice?.status));
  const canMarkPaid = Boolean(invoice?._id && ["unpaid", "overdue"].includes(invoice?.status));
  const canApproveReject = Boolean(transaction?.transactionId && transaction?.status === "pending");
  const serviceName = getOrderDisplayName(transaction?.orderId || invoice?.orderId, "");
  const paymentLabel = getPaymentLabel(transaction, invoice);
  const title = serviceName ? `${serviceName} — ${paymentLabel}` : paymentLabel;
  const amount = transaction?.amount ?? invoice?.amount ?? 0;

  const baseActionUrl = useMemo(
    () => `${SummaryApi.adminPaymentRecord.url}/${customerId}/payment-records/${recordType}/${recordId}`,
    [customerId, recordType, recordId]
  );

  const recordResource = useResource(baseActionUrl, (next, initial) => {
    setRecord(next || null);
    if (initial && next?.invoice) {
      setMarkPaidEntry(createPaymentEntry(next.invoice.paymentMethod || 'upi', next.invoice.transactionReference || ''));
      setMarkPaidNote(next.invoice.internalNote || '');
    }
  }, { cache: ADMIN_PAYMENT_RECORD_CACHE });
  useEffect(() => { setLoading(recordResource.loading); setError(recordResource.error); }, [recordResource.loading, recordResource.error]);

  const handleDownloadInvoice = async () => {
    if (!canUseInvoiceActions || actionLoading) return;

    try {
      setActionLoading("download");
      await downloadAuthenticatedFile(
        `${baseActionUrl}/download-invoice`,
        `${(serviceName || "Invoice").replace(/[^\w\s-]/g, "").trim()}.pdf`,
      );
      toast.success("Invoice download started");
    } catch (downloadError) {
      console.error("Error downloading invoice:", downloadError);
      toast.error(downloadError.message || "Failed to download invoice");
    } finally {
      setActionLoading("");
    }
  };

  const handleResendInvoice = async () => {
    if (!canUseInvoiceActions || actionLoading) return;

    try {
      setActionLoading("resend");
      const response = await fetch(`${baseActionUrl}/resend-invoice`, {
        method: "post",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
      });
      const result = await response.json();

      if (!result.success) {
        throw new Error(result.message || "Failed to resend invoice");
      }

      toast.success(result.message || "Invoice email resent");
    } catch (resendError) {
      console.error("Error resending invoice:", resendError);
      toast.error(resendError.message || "Failed to resend invoice");
    } finally {
      setActionLoading("");
    }
  };

  const handleApproveTransaction = async () => {
    if (!canApproveReject || actionLoading) return;

    try {
      setActionLoading("approve");
      const response = await fetch(SummaryApi.wallet.approveTransaction.url, {
        method: SummaryApi.wallet.approveTransaction.method,
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ transactionId: transaction.transactionId }),
      });
      const result = await response.json();

      if (!result.success) {
        throw new Error(result.message || "Failed to approve payment");
      }

      setRecord((prev) => ({
        ...prev,
        transaction: result.data?.transaction || prev?.transaction,
        invoice: result.data?.invoice || prev?.invoice,
      }));
      toast.success(result.message || "Payment approved");
    } catch (approveError) {
      console.error("Error approving transaction:", approveError);
      toast.error(approveError.message || "Failed to approve payment");
    } finally {
      setActionLoading("");
    }
  };

  const handleRejectTransaction = async () => {
    if (!canApproveReject || actionLoading) return;

    if (!rejectionReason.trim()) {
      toast.error("Rejection reason is required");
      return;
    }

    try {
      setActionLoading("reject");
      const response = await fetch(SummaryApi.wallet.rejectTransaction.url, {
        method: SummaryApi.wallet.rejectTransaction.method,
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          transactionId: transaction.transactionId,
          rejectionReason: rejectionReason.trim(),
        }),
      });
      const result = await response.json();

      if (!result.success) {
        throw new Error(result.message || "Failed to reject payment");
      }

      setRecord((prev) => ({
        ...prev,
        transaction: result.data?.transaction || prev?.transaction,
      }));
      setRejectionReason("");
      toast.success(result.message || "Payment rejected");
    } catch (rejectError) {
      console.error("Error rejecting transaction:", rejectError);
      toast.error(rejectError.message || "Failed to reject payment");
    } finally {
      setActionLoading("");
    }
  };

  const handleMarkPaid = async () => {
    if (!canMarkPaid || actionLoading) return;
    const entryError = getPaymentEntryError(markPaidEntry);
    if (entryError) {
      toast.error(entryError);
      return;
    }
    const payment = toPaymentRequest(markPaidEntry);

    try {
      setActionLoading("markPaid");
      const response = await fetch(`${SummaryApi.invoices.markInvoiceAsPaid.url}/${invoice._id}/mark-paid`, {
        method: SummaryApi.invoices.markInvoiceAsPaid.method,
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          paymentMethod: payment.paymentMethod,
          transactionReference: payment.reference,
          paymentDetails: payment.paymentDetails,
          internalNote: markPaidNote.trim(),
        }),
      });
      const result = await response.json();

      if (!result.success) {
        throw new Error(result.message || "Failed to mark invoice as paid");
      }

      setRecord((prev) => ({
        ...prev,
        transaction: result.data?.transaction || prev?.transaction,
        invoice: result.data?.invoice || prev?.invoice,
      }));
      toast.success(result.message || "Invoice marked as paid");
    } catch (markPaidError) {
      console.error("Error marking invoice paid:", markPaidError);
      toast.error(markPaidError.message || "Failed to mark invoice as paid");
    } finally {
      setActionLoading("");
    }
  };

  const handleTemplateChange = (event) => {
    const nextTemplate = event.target.value;
    setTemplate(nextTemplate);
    setCustomMessage(reminderTemplates[nextTemplate] || reminderTemplates.gentle);
  };

  const handleSendReminder = async () => {
    if (!canSendReminder || actionLoading) return;

    try {
      setActionLoading("reminder");
      const response = await fetch(`${baseActionUrl}/reminder`, {
        method: "post",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          template,
          message: customMessage.trim(),
        }),
      });
      const result = await response.json();

      if (!result.success) {
        throw new Error(result.message || "Failed to send reminder");
      }

      setRecord((prev) => ({
        ...prev,
        invoice: result.data?.invoice || prev?.invoice,
      }));
      toast.success(result.message || "Payment reminder sent");
    } catch (reminderError) {
      console.error("Error sending reminder:", reminderError);
      toast.error(reminderError.message || "Failed to send reminder");
    } finally {
      setActionLoading("");
    }
  };

  // Returning to the workspace's Payments tab is a step BACK, not a new screen, so it
  // replaces this entry instead of pushing another one. Pushing was why Back appeared to
  // do nothing on the first press and then jumped past the workspace on the second.
  // The workspace's own return target is carried through, so Back from there still
  // reaches whichever parent opened the client (clients list or dashboard).
  const backTargetUrl = location.state?.backToUrl || `/admin-panel/clients/${customerId}?tab=payments`;
  const backButtonLabel = location.state?.backLabel || "Back to Payments";

  const handleBackToPayments = () => {
    navigate(backTargetUrl, {
      replace: true,
      state: adminReturnState(getAdminReturnTarget(location, "/admin-panel/clients")),
    });
  };

  return (
    <>
      <div className="relative min-h-[calc(100vh-4rem)] overflow-hidden px-4 py-5 sm:px-6 sm:py-8 lg:px-8">
        <div className="pointer-events-none absolute inset-0 bg-[var(--scrim)]" />
        <div className="relative mx-auto max-w-6xl space-y-5">
          <GlassButton size="sm" onClick={() => handleBackToPayments()}>
            <ArrowLeft size={16} />
            {backButtonLabel}
          </GlassButton>

          {loading ? (
            <Surface radius="panel" size="card" sheen>
              <DataSpinner label="Loading payment record..." />
            </Surface>
          ) : error ? (
            <Surface radius="panel" size="card" className="border-[var(--danger-border)] bg-[var(--danger-bg)] text-sm text-[var(--danger-fg)]">
              {error}
            </Surface>
          ) : (
            <>
              <Surface radius="panel" size="card" sheen>
                <div className="relative flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                  <div>
                    <Badge tone="neutral" size="sm" icon={Wallet}>
                      {recordType === "transaction" ? "Transaction Detail" : "Invoice Detail"}
                    </Badge>
                    <h1 className="mt-3 break-words text-2xl font-bold text-[var(--text-primary)]">{title}</h1>
                  </div>
                  <div className="text-left lg:text-right">
                    <Badge tone={getBadgeTone(primaryStatus)} size="md">
                      {primaryStatus}
                    </Badge>
                    <p className="mt-3 text-3xl font-bold text-[var(--text-primary)]">{!transaction && isFreeInvoice(invoice) ? "FREE" : formatCurrency(amount)}</p>
                  </div>
                </div>
              </Surface>

              <section className="grid grid-cols-1 gap-5 lg:grid-cols-[1.15fr_0.85fr]">
                <div className="space-y-5">
                  <Surface radius="panel" size="card" sheen>
                    <h2 className="relative text-lg font-bold text-[var(--text-primary)]">Transaction</h2>
                    {transaction ? (
                      <div className="relative mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <InfoLine label="Status" value={getLedgerStatusLabel(transaction.status)} />
                        <InfoLine label="Payment Method" value={getPaymentMethodText(transaction.paymentMethod)} />
                        <InfoLine label="Date" value={formatDateTime(transaction.date || transaction.createdAt)} />
                        <InfoLine label="Verified By" value={transaction.verifiedBy?.name || transaction.verifiedBy?.email} />
                        <InfoLine label="Rejection Reason" value={transaction.rejectionReason} />
                      </div>
                    ) : (
                      <p className="relative mt-3 rounded-2xl border border-[var(--badge-pending-border)] bg-[var(--badge-pending-bg)] p-4 text-sm text-[var(--badge-pending-fg)]">
                        Transaction is not created yet for this pending invoice.
                      </p>
                    )}
                  </Surface>

                  <Surface radius="panel" size="card" sheen>
                    <h2 className="relative text-lg font-bold text-[var(--text-primary)]">Invoice</h2>
                    {invoice ? (
                      <div className="relative mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <InfoLine label="Status" value={getLedgerStatusLabel(invoice.status)} />
                        <InfoLine label="Plan" value={getOrderDisplayName(invoice.orderId, "N/A")} />
                        <InfoLine label="Due Date" value={formatDateTime(invoice.dueDate)} />
                        <InfoLine label="Invoice Date" value={formatDateTime(invoice.invoiceDate)} />
                        <InfoLine label="Paid Date" value={formatDateTime(invoice.paidDate)} />
                        <InfoLine label="Reminders Sent" value={invoice.remindersSent ?? 0} />
                        <InfoLine label="Last Reminder" value={formatDateTime(invoice.lastReminderDate)} />
                        <InfoLine label="Admin Note (internal only)" value={invoice.internalNote} />
                      </div>
                    ) : (
                      <p className="relative mt-3 rounded-2xl border border-[var(--glass-border)] bg-[var(--glass-bg-subtle)] p-4 text-sm text-[var(--text-secondary)]">
                        No invoice is linked with this legacy payment record.
                      </p>
                    )}
                  </Surface>
                </div>

                <div className="space-y-5">
                  <Surface radius="panel" size="card" sheen>
                    <h2 className="relative text-lg font-bold text-[var(--text-primary)]">Actions</h2>
                    <div className="relative mt-4 space-y-3">
                      <GlassButton
                        variant="primary"
                        size="lg"
                        onClick={handleDownloadInvoice}
                        disabled={!canUseInvoiceActions || Boolean(actionLoading)}
                        className="w-full disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        <Download size={16} />
                        {actionLoading === "download" ? "Preparing..." : "Download Invoice"}
                      </GlassButton>
                      <GlassButton
                        size="lg"
                        onClick={handleResendInvoice}
                        disabled={!canUseInvoiceActions || Boolean(actionLoading)}
                        className="w-full disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        <Mail size={16} />
                        {actionLoading === "resend" ? "Sending..." : "Resend Invoice Email"}
                      </GlassButton>
                    </div>
                  </Surface>

                  <Surface radius="panel" size="card" sheen>
                    <h2 className="relative text-lg font-bold text-[var(--text-primary)]">Payment Status Action</h2>
                    {canApproveReject ? (
                      <div className="relative mt-4 space-y-4">
                        <GlassButton
                          variant="primary"
                          size="lg"
                          onClick={() => setConfirmAction("approve")}
                          disabled={Boolean(actionLoading)}
                          className="w-full disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          {actionLoading === "approve" ? "Approving..." : "Accept Payment"}
                        </GlassButton>
                        <RejectionReasonPicker
                          label="Reject reason"
                          value={rejectionReason}
                          onChange={setRejectionReason}
                          disabled={Boolean(actionLoading)}
                          placeholder="Wrong UPI reference, amount mismatch, duplicate payment, etc."
                        />
                        <GlassButton
                          size="lg"
                          onClick={() => setConfirmAction("reject")}
                          disabled={Boolean(actionLoading) || !rejectionReason.trim()}
                          className="w-full border-[var(--danger-border)] bg-[var(--danger-bg)] text-[var(--danger-fg)] hover:bg-[var(--danger-bg-hover)] disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          {actionLoading === "reject" ? "Rejecting..." : "Reject Payment"}
                        </GlassButton>
                      </div>
                    ) : canMarkPaid ? (
                      <div className="relative mt-4 space-y-4">
                        <PaymentMethodFields
                          entry={markPaidEntry}
                          onChange={setMarkPaidEntry}
                          disabled={Boolean(actionLoading)}
                          inputClassName="mt-2 w-full rounded-2xl border border-[var(--glass-border)] bg-[var(--glass-bg)] px-4 py-3 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--glass-border-strong)] disabled:cursor-not-allowed disabled:opacity-60"
                        />
                        <label className="block">
                          <span className="text-sm font-semibold text-[var(--text-primary)]">Admin note (internal only, not shown to customer)</span>
                          <textarea
                            value={markPaidNote}
                            onChange={(event) => setMarkPaidNote(event.target.value)}
                            disabled={Boolean(actionLoading)}
                            rows={3}
                            placeholder="e.g. Collected cash in person, verified by phone"
                            className="mt-2 w-full resize-none rounded-2xl border border-[var(--glass-border)] bg-[var(--glass-bg)] px-4 py-3 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--glass-border-strong)] disabled:cursor-not-allowed disabled:opacity-60"
                          />
                        </label>
                        <GlassButton
                          variant="primary"
                          size="lg"
                          onClick={handleMarkPaid}
                          disabled={Boolean(actionLoading)}
                          className="w-full disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          {actionLoading === "markPaid" ? "Saving..." : "Record Payment"}
                        </GlassButton>
                      </div>
                    ) : (
                      <p className="relative mt-3 rounded-2xl border border-[var(--glass-border)] bg-[var(--glass-bg-subtle)] p-4 text-sm text-[var(--text-secondary)]">
                        No payment approval action is available for this record status.
                      </p>
                    )}
                  </Surface>

                  <Surface radius="panel" size="card" sheen>
                    <h2 className="relative text-lg font-bold text-[var(--text-primary)]">Payment Reminder</h2>
                    <div className="relative mt-4 space-y-4">
                      <label className="block">
                        <span className="text-sm font-semibold text-[var(--text-primary)]">Template</span>
                        <select
                          value={template}
                          onChange={handleTemplateChange}
                          disabled={!canSendReminder || Boolean(actionLoading)}
                          className="mt-2 w-full rounded-2xl border border-[var(--glass-border)] bg-[var(--glass-bg)] px-4 py-3 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--glass-border-strong)] disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          <option value="gentle">Gentle reminder</option>
                          <option value="overdue">Overdue reminder</option>
                          <option value="final">Final reminder</option>
                        </select>
                      </label>
                      <label className="block">
                        <span className="text-sm font-semibold text-[var(--text-primary)]">Message</span>
                        <textarea
                          value={customMessage}
                          onChange={(event) => setCustomMessage(event.target.value)}
                          disabled={!canSendReminder || Boolean(actionLoading)}
                          rows={5}
                          className="mt-2 w-full resize-none rounded-2xl border border-[var(--glass-border)] bg-[var(--glass-bg)] px-4 py-3 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--glass-border-strong)] disabled:cursor-not-allowed disabled:opacity-60"
                        />
                      </label>
                      <GlassButton
                        variant="primary"
                        size="lg"
                        onClick={handleSendReminder}
                        disabled={!canSendReminder || Boolean(actionLoading) || !customMessage.trim()}
                        className="w-full disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        <Send size={16} />
                        {actionLoading === "reminder" ? "Sending..." : "Send Reminder"}
                      </GlassButton>
                    </div>
                    {!canSendReminder ? (
                      <p className="relative mt-3 text-xs text-[var(--text-muted)]">
                        Reminder is available only for unpaid or overdue invoices.
                      </p>
                    ) : null}
                  </Surface>
                </div>
              </section>
            </>
          )}
        </div>
      </div>

      {confirmAction ? (
        <Modal
          open
          onClose={() => !actionLoading && setConfirmAction(null)}
          title={confirmAction === "approve" ? "Approve this payment?" : "Reject this payment?"}
          size="sm"
          footer={(
            <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
              <GlassButton
                size="md"
                onClick={() => setConfirmAction(null)}
                disabled={Boolean(actionLoading)}
                className="disabled:opacity-60"
              >
                Cancel
              </GlassButton>
              <GlassButton
                variant={confirmAction === "approve" ? "primary" : "glass"}
                size="md"
                onClick={async () => {
                  if (confirmAction === "approve") {
                    await handleApproveTransaction();
                  } else {
                    await handleRejectTransaction();
                  }
                  setConfirmAction(null);
                }}
                disabled={Boolean(actionLoading)}
                className={confirmAction === "approve" ? "disabled:opacity-60" : "border-transparent bg-red-600 text-white hover:bg-red-700 disabled:opacity-60"}
              >
                {actionLoading ? "Please wait..." : "Yes, Confirm"}
              </GlassButton>
            </div>
          )}
        >
          <p className="text-sm text-[var(--text-secondary)]">
            {confirmAction === "approve"
              ? `This will accept the payment of ${formatCurrency(amount)} and cannot be undone from here.`
              : "This will reject the payment with the reason entered above."}
          </p>
        </Modal>
      ) : null}
    </>
  );
};

const getOrderReference = (value) => String(value?._id || value || "");

const getInvoiceLabel = (invoice) => {
  if (isComplimentaryInvoice(invoice)) return COMPLIMENTARY_INVOICE_LABEL;
  if (invoice?.invoiceType === "project_final") return "Final Project Invoice";
  if (invoice?.invoiceType === "service_statement") return "Service Billing Statement";
  if (invoice?.installmentNumber) return `${getOrdinal(invoice.installmentNumber)} Installment Invoice`;
  if (invoice?.invoiceType === "plan_renewal") return "Plan Renewal Invoice";
  return "Invoice";
};

const PaymentOrderHistory = ({ customerId, orderId }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [workspace, setWorkspace] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [actionTarget, setActionTarget] = useState(null);
  const [actionSubmitting, setActionSubmitting] = useState(false);
  const [paymentEntry, setPaymentEntry] = useState(() => createPaymentEntry());
  const [paymentNote, setPaymentNote] = useState("");
  const [rejectionReason, setRejectionReason] = useState("");
  const [finalInvoiceAction, setFinalInvoiceAction] = useState("");
  const isGeneralPayments = orderId === "general";

  const historyResource = useResource(`${SummaryApi.adminUserWorkspace.url}?${new URLSearchParams({ customerId, orderId })}`, next => setWorkspace(next || null), { revision: reloadKey, cache: ADMIN_PAYMENT_RECORD_CACHE });
  useEffect(() => { setLoading(historyResource.loading); setError(historyResource.error); }, [historyResource.loading, historyResource.error]);

  const { order, invoices, finalInvoice, transactions, serviceName, invoiceValue, recordedPayments, pendingRecords, initialProjectInvoiceId } = useMemo(() => {
    const allOrders = workspace?.orders || [];
    const allInvoices = workspace?.invoices || [];
    const allTransactions = workspace?.transactions || [];
    const matchesOrder = (record) => {
      const linkedOrderId = getOrderReference(record?.orderId);
      return isGeneralPayments ? !linkedOrderId : linkedOrderId === String(orderId);
    };
    const matchingInvoices = allInvoices.filter(matchesOrder).sort(
      (left, right) => new Date(right.invoiceDate || right.createdAt || 0) - new Date(left.invoiceDate || left.createdAt || 0)
    );
    const matchingTransactions = allTransactions.filter(matchesOrder).sort(
      (left, right) => new Date(right.date || right.createdAt || 0) - new Date(left.date || left.createdAt || 0)
    );
    const matchingOrder = isGeneralPayments
      ? null
      : allOrders.find((candidate) => String(candidate?._id) === String(orderId)) || null;
    const resolvedServiceName = isGeneralPayments
      ? "Wallet & General Payments"
      : getOrderDisplayName(matchingOrder || matchingInvoices[0]?.orderId || matchingTransactions[0]?.orderId, "Payment History");
    const projectFinalInvoice = matchingInvoices.find((current) => current.invoiceType === "project_final") || null;
    const serviceStatement = matchingInvoices.find((current) => current.invoiceType === "service_statement") || null;
    const paymentInvoices = matchingInvoices.filter((current) => !["project_final", "service_statement"].includes(current.invoiceType));
    const totalInvoiceValue = paymentInvoices.reduce((sum, current) => sum + Number(current.amount || 0), 0);
    const totalRecordedPayments = matchingTransactions
      .filter((current) => current.status === "completed")
      .reduce((sum, current) => sum + Number(current.amount || 0), 0);
    const totalPendingRecords = matchingInvoices.filter((current) => ["unpaid", "partially_paid", "overdue"].includes(current.status)).length
      + matchingTransactions.filter((current) => current.status === "pending").length;
    const firstPendingProjectInvoice = matchingInvoices
      .filter((current) => current.invoiceType === "project" && ["unpaid", "overdue"].includes(current.status))
      .sort((left, right) => Number(left.installmentNumber || 1) - Number(right.installmentNumber || 1))[0];

    return {
      order: matchingOrder,
      invoices: paymentInvoices,
      finalInvoice: projectFinalInvoice || serviceStatement,
      transactions: matchingTransactions,
      serviceName: resolvedServiceName,
      invoiceValue: totalInvoiceValue,
      recordedPayments: totalRecordedPayments,
      pendingRecords: totalPendingRecords,
      initialProjectInvoiceId: firstPendingProjectInvoice?._id || null,
    };
  }, [isGeneralPayments, orderId, workspace]);

  // Opening another record from this list is sideways movement at the same level, not a
  // drill-down, so it replaces this entry rather than stacking one per record viewed.
  // Back then still returns to Payments in a single press, however many records were opened.
  const openRecord = (kind, recordId) => {
    navigate(`/admin-panel/clients/${customerId}/payments/${kind}/${recordId}`, {
      replace: true,
      state: adminReturnState(getAdminReturnTarget(location, "/admin-panel/clients")),
    });
  };

  const handleFinalInvoiceDownload = async () => {
    if (!finalInvoice || finalInvoiceAction) return;
    try {
      setFinalInvoiceAction("download");
      // One document endpoint for every invoice type — the backend decides the layout from the
      // invoice's own type, so the admin and the customer download the identical PDF.
      await downloadAuthenticatedFile(
        `${SummaryApi.invoices.downloadDocument.url}/${finalInvoice._id}/download`,
        `${(serviceName || "Invoice").replace(/[^\w\s-]/g, "").trim()} - Summary.pdf`,
      );
      toast.success("Final invoice download started");
    } catch (error) {
      toast.error(error.message || "Failed to download final invoice");
    } finally {
      setFinalInvoiceAction("");
    }
  };

  const handleFinalInvoiceView = () => {
    if (!finalInvoice || finalInvoiceAction) return;
    window.open(`${SummaryApi.invoices.viewDocument.url}/${finalInvoice._id}/view`, "_blank", "noopener,noreferrer");
  };

  const handleFinalInvoiceNativeShare = async () => {
    if (!finalInvoice || finalInvoiceAction) return;
    if (!navigator.share || !navigator.canShare) {
      toast.error("Native PDF sharing is not supported on this browser. Use Download instead.");
      return;
    }
    try {
      setFinalInvoiceAction("nativeShare");
      const response = await fetch(`${SummaryApi.invoices.downloadDocument.url}/${finalInvoice._id}/download`, { credentials: "include" });
      if (!response.ok) throw new Error((await response.json().catch(() => ({}))).message || "Failed to prepare final invoice");
      const file = new File([await response.blob()], `${(serviceName || "Invoice").replace(/[^\w\s-]/g, "").trim()} - Summary.pdf`, { type: "application/pdf" });
      if (!navigator.canShare({ files: [file] })) throw new Error("Native PDF sharing is not supported on this device");
      await navigator.share({ title: serviceName || "Invoice", files: [file] });
    } catch (error) {
      if (error.name !== "AbortError") toast.error(error.message || "Failed to share final invoice");
    } finally {
      setFinalInvoiceAction("");
    }
  };

  const handleFinalInvoiceShare = async () => {
    if (!finalInvoice || finalInvoiceAction) return;
    if (finalInvoice.invoiceType !== "project_final") return;
    try {
      setFinalInvoiceAction("share");
      const response = await fetch(`${SummaryApi.projectFinalInvoice.url}/${finalInvoice._id}/resend`, { method: "post", credentials: "include" });
      const result = await response.json();
      if (!result.success) throw new Error(result.message || "Failed to share final invoice");
      toast.success(result.message || "Final invoice shared by email");
    } catch (error) {
      toast.error(error.message || "Failed to share final invoice");
    } finally {
      setFinalInvoiceAction("");
    }
  };

  const openAction = (type, record) => {
    setActionTarget({ type, record });
    setPaymentEntry(createPaymentEntry(
      record?.paymentMethod || "upi",
      record?.transactionReference || record?.upiTransactionId || ""
    ));
    setPaymentNote("");
    setRejectionReason("");
  };

  const closeAction = () => {
    if (!actionSubmitting) setActionTarget(null);
  };

  const completeAction = async (decision) => {
    if (!actionTarget || actionSubmitting) return;
    const { type, record } = actionTarget;

    if (["transaction", "projectApproval"].includes(type) && decision === "reject" && !rejectionReason.trim()) {
      toast.error("Rejection reason is required");
      return;
    }

    // Recording a payment (plan invoice, or a project approval) needs that method's own details.
    const recordsPayment = type !== "transaction" && decision !== "reject";
    const entryError = recordsPayment ? getPaymentEntryError(paymentEntry) : "";
    if (entryError) {
      toast.error(entryError);
      return;
    }
    const payment = toPaymentRequest(paymentEntry);

    try {
      setActionSubmitting(true);
      let response;

      if (type === "transaction") {
        const settleId = record.transactionId;
        response = await fetch(
          decision === "approve" ? SummaryApi.wallet.approveTransaction.url : SummaryApi.wallet.rejectTransaction.url,
          {
            method: decision === "approve" ? SummaryApi.wallet.approveTransaction.method : SummaryApi.wallet.rejectTransaction.method,
            credentials: "include",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(
              decision === "approve"
                ? { transactionId: settleId }
                : { transactionId: settleId, rejectionReason: rejectionReason.trim() }
            ),
          }
        );
      } else if (type === "planInvoice") {
        response = await fetch(`${SummaryApi.invoices.markInvoiceAsPaid.url}/${record._id}/mark-paid`, {
          method: SummaryApi.invoices.markInvoiceAsPaid.method,
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            paymentMethod: payment.paymentMethod,
            transactionReference: payment.reference,
            paymentDetails: payment.paymentDetails,
            internalNote: paymentNote.trim(),
          }),
        });
      } else {
        response = await fetch(`${SummaryApi.approveProjectOrder.url}/${order._id}/approval`, {
          method: SummaryApi.approveProjectOrder.method,
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(
            decision === "record"
              ? {
                  mode: "approve_with_payment",
                  paymentMethod: payment.paymentMethod,
                  transactionReference: payment.reference,
                  paymentDetails: payment.paymentDetails,
                  notes: paymentNote.trim(),
                }
              : { mode: "reject", rejectionReason: rejectionReason.trim() }
          ),
        });
      }

      const result = await response.json();
      if (!result.success) throw new Error(result.message || "Payment action failed");

      toast.success(result.message || "Payment record updated");
      setActionTarget(null);
      setReloadKey((current) => current + 1);
    } catch (actionError) {
      console.error("Error updating payment record:", actionError);
      toast.error(actionError.message || "Payment action failed");
    } finally {
      setActionSubmitting(false);
    }
  };

  // Same contract as the single-record view: Back to Payments is a step back, so it
  // replaces this history entry and forwards the workspace's own return target.
  const backTargetUrl = location.state?.backToUrl || `/admin-panel/clients/${customerId}?tab=payments`;
  const backButtonLabel = location.state?.backLabel || "Back to Payments";

  const handleBackToPayments = () => {
    navigate(backTargetUrl, {
      replace: true,
      state: adminReturnState(getAdminReturnTarget(location, "/admin-panel/clients")),
    });
  };

  return (
    <>
      <div className="relative min-h-[calc(100vh-4rem)] overflow-hidden px-4 py-5 sm:px-6 sm:py-8 lg:px-8">
        <div className="pointer-events-none absolute inset-0 bg-[var(--scrim)]" />
        <div className="relative mx-auto max-w-6xl space-y-5">
          <GlassButton size="sm" onClick={() => handleBackToPayments()}>
            <ArrowLeft size={16} />
            {backButtonLabel}
          </GlassButton>

          {loading ? (
            <Surface radius="panel" size="card" sheen>
              <DataSpinner label="Loading payment history..." />
            </Surface>
          ) : error ? (
            <Surface radius="panel" size="card" className="border-[var(--danger-border)] bg-[var(--danger-bg)] text-sm text-[var(--danger-fg)]">
              {error}
            </Surface>
          ) : (
            <>
              <Surface radius="panel" size="card" sheen>
                <div className="relative">
                  <p className="text-xs font-bold uppercase tracking-wide text-[var(--text-muted)]">Project / Plan Payment History</p>
                  <h1 className="mt-2 text-2xl font-bold text-[var(--text-primary)]">{serviceName}</h1>
                  <p className="mt-2 text-sm text-[var(--text-secondary)]">All invoices and payment requests linked to this {isGeneralPayments ? "customer account" : "project or plan"}.</p>
                  <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <InfoLine label="Invoice value" value={formatCurrency(invoiceValue)} />
                    <InfoLine label="Recorded payments" value={formatCurrency(recordedPayments)} />
                    <InfoLine label="Pending records" value={pendingRecords} />
                  </div>
                </div>
              </Surface>

              {finalInvoice ? (
                <Surface radius="panel" size="card" sheen className="border-[var(--badge-success-border)] bg-[var(--badge-success-bg)]">
                  <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <p className="text-xs font-bold uppercase tracking-wide text-[var(--badge-success-fg)]">Summary</p>
                      <h2 className="mt-2 text-lg font-bold text-[var(--text-primary)]">{finalInvoice.invoiceType === "service_statement" ? "Total for this plan" : "Total for this project"}</h2>
                      <p className="mt-1 text-sm text-[var(--text-secondary)]">Paid {formatCurrency(finalInvoice.amountPaid)} of {formatCurrency(finalInvoice.amount)}</p>
                      <p className="mt-1 text-sm font-semibold text-[var(--badge-success-fg)]">{Number(finalInvoice.amount || 0) - Number(finalInvoice.amountPaid || 0) > 0 ? `${formatCurrency(Number(finalInvoice.amount || 0) - Number(finalInvoice.amountPaid || 0))} still to come` : "Fully paid"}</p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <GlassButton size="sm" onClick={handleFinalInvoiceView} disabled={Boolean(finalInvoiceAction)} className="disabled:opacity-60"><Eye size={15} />View</GlassButton>
                      <GlassButton variant="primary" size="sm" onClick={handleFinalInvoiceDownload} disabled={Boolean(finalInvoiceAction)} className="disabled:opacity-60"><Download size={15} />{finalInvoiceAction === "download" ? "Preparing..." : "Download"}</GlassButton>
                      <GlassButton size="sm" onClick={handleFinalInvoiceNativeShare} disabled={Boolean(finalInvoiceAction)} className="disabled:opacity-60"><Share2 size={15} />{finalInvoiceAction === "nativeShare" ? "Preparing..." : "Share PDF"}</GlassButton>
                      {finalInvoice.invoiceType === "project_final" ? <GlassButton size="sm" onClick={handleFinalInvoiceShare} disabled={Boolean(finalInvoiceAction)} className="disabled:opacity-60"><Mail size={15} />{finalInvoiceAction === "share" ? "Sharing..." : "Email"}</GlassButton> : null}
                    </div>
                  </div>
                </Surface>
              ) : null}

              <Surface radius="panel" size="card" sheen>
                <div className="relative">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <h2 className="text-lg font-bold text-[var(--text-primary)]">Invoices</h2>
                      <p className="mt-1 text-sm text-[var(--text-secondary)]">Every invoice for this project or plan.</p>
                    </div>
                  </div>
                  {invoices.length === 0 ? (
                    <p className="mt-4 rounded-2xl border border-[var(--glass-border)] bg-[var(--glass-bg-subtle)] p-4 text-sm text-[var(--text-muted)]">No invoices found.</p>
                  ) : (
                    <div className="mt-4 divide-y divide-[var(--glass-border)] overflow-hidden rounded-2xl border border-[var(--glass-border)] bg-[var(--glass-bg-subtle)]">
                      {invoices.map((current) => {
                        const isRecurringPlanInvoice = current.invoiceType !== "project";
                        const canRecordPlanInvoice = isRecurringPlanInvoice && ["unpaid", "overdue"].includes(current.status);
                        const canResolvePendingProject = current.invoiceType === "project"
                          && order?.orderVisibility === "pending-approval"
                          && transactions.length === 0
                          && String(current._id) === String(initialProjectInvoiceId);

                        return (
                          <div key={current._id} className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
                            <div>
                              <div className="flex flex-wrap items-center gap-2">
                                <p className="font-semibold text-[var(--text-primary)]">{getInvoiceLabel(current)}</p>
                                <Badge tone={getBadgeTone(getLedgerStatusLabel(current.status))} size="sm">{getLedgerStatusLabel(current.status)}</Badge>
                              </div>
                              <p className="mt-1 text-xs text-[var(--text-muted)]">Due {formatDateTime(current.dueDate)} · Issued {formatDateTime(current.invoiceDate)}</p>
                            </div>
                            <div className="text-left sm:text-right">
                              <p className="text-base font-bold text-[var(--text-primary)]">{formatCurrency(current.amount)}</p>
                              {canRecordPlanInvoice ? (
                                <GlassButton variant="primary" size="sm" onClick={() => openAction("planInvoice", current)} className="mt-2">Review & Record Payment</GlassButton>
                              ) : canResolvePendingProject ? (
                                <GlassButton variant="primary" size="sm" onClick={() => openAction("projectApproval", current)} className="mt-2">Review Initial Payment</GlassButton>
                              ) : isRecurringPlanInvoice ? (
                                <button type="button" onClick={() => openRecord("invoice", current._id)} className="mt-1 text-xs font-semibold text-accent-text hover:underline">Open record</button>
                              ) : null}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </Surface>

              <Surface radius="panel" size="card" sheen>
                <div className="relative">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <h2 className="text-lg font-bold text-[var(--text-primary)]">Payment Requests & History</h2>
                      <p className="mt-1 text-sm text-[var(--text-secondary)]">Every submitted, completed, rejected, or wallet payment record.</p>
                    </div>
                  </div>
                  {transactions.length === 0 ? (
                    <p className="mt-4 rounded-2xl border border-[var(--glass-border)] bg-[var(--glass-bg-subtle)] p-4 text-sm text-[var(--text-muted)]">No payment requests found.</p>
                  ) : (
                    <div className="mt-4 divide-y divide-[var(--glass-border)] overflow-hidden rounded-2xl border border-[var(--glass-border)] bg-[var(--glass-bg-subtle)]">
                      {transactions.map((current) => (
                        <div key={current._id} className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="font-semibold text-[var(--text-primary)]">{getPaymentLabel(current)}</p>
                              <Badge tone={getBadgeTone(getLedgerStatusLabel(current.status))} size="sm">{getLedgerStatusLabel(current.status)}</Badge>
                            </div>
                            <p className="mt-1 text-xs text-[var(--text-muted)]">{getPaymentMethodText(current.paymentMethod)} · {formatDateTime(current.date || current.createdAt)}</p>
                            {current.rejectionReason ? <p className="mt-1 text-xs text-[var(--danger-fg)]">Reason: {current.rejectionReason}</p> : null}
                          </div>
                          <div className="text-left sm:text-right">
                            <p className="text-base font-bold text-[var(--text-primary)]">{formatCurrency(current.amount)}</p>
                            {current.status === "pending" ? (
                              <GlassButton variant="primary" size="sm" onClick={() => openAction("transaction", current)} className="mt-2">Review Payment</GlassButton>
                            ) : (
                              <button type="button" onClick={() => openRecord("transaction", current._id)} className="mt-1 text-xs font-semibold text-accent-text hover:underline">Open record</button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </Surface>

              {actionTarget ? (
                <Modal
                  open
                  onClose={() => !actionSubmitting && closeAction()}
                  title={
                    actionTarget.type === "transaction"
                      ? "Review submitted payment"
                      : actionTarget.type === "planInvoice"
                      ? "Record plan invoice payment"
                      : "Review initial project payment"
                  }
                  size="md"
                  footer={(
                    <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
                      <GlassButton size="md" onClick={closeAction} disabled={actionSubmitting} className="disabled:opacity-60">Cancel</GlassButton>
                      {["transaction", "projectApproval"].includes(actionTarget.type) ? (
                        <GlassButton
                          size="md"
                          onClick={() => completeAction("reject")}
                          disabled={actionSubmitting || !rejectionReason.trim()}
                          className="border-[var(--danger-border)] bg-[var(--danger-bg)] text-[var(--danger-fg)] hover:bg-[var(--danger-bg-hover)] disabled:opacity-60"
                        >
                          {actionSubmitting ? "Saving..." : "Reject"}
                        </GlassButton>
                      ) : null}
                      <GlassButton
                        variant="primary"
                        size="md"
                        onClick={() => completeAction(actionTarget.type === "transaction" ? "approve" : "record")}
                        disabled={actionSubmitting}
                        className="disabled:opacity-60"
                      >
                        {actionSubmitting ? "Saving..." : actionTarget.type === "transaction" ? "Accept Payment" : actionTarget.type === "planInvoice" ? "Record Payment" : "Record Payment & Approve"}
                      </GlassButton>
                    </div>
                  )}
                >
                  <p className="text-sm text-[var(--text-secondary)]">
                    {actionTarget.type === "transaction"
                      ? `${formatCurrency(actionTarget.record.amount)} submitted via ${getPaymentMethodText(actionTarget.record.paymentMethod)}. Verify the reference before accepting.`
                      : `${formatCurrency(actionTarget.record.amount)} · ${getInvoiceLabel(actionTarget.record)}`}
                  </p>

                  {actionTarget.type !== "transaction" ? (
                    <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <PaymentMethodFields
                        entry={paymentEntry}
                        onChange={setPaymentEntry}
                        disabled={actionSubmitting}
                        fieldClassName=""
                      />
                      <label className="sm:col-span-2">
                        <span className="text-sm font-semibold text-[var(--text-primary)]">Internal note</span>
                        <textarea value={paymentNote} onChange={(event) => setPaymentNote(event.target.value)} disabled={actionSubmitting} rows={3} placeholder="Optional internal verification note" className="mt-2 w-full resize-none rounded-xl border border-[var(--glass-border)] bg-[var(--glass-bg)] px-3 py-2.5 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--glass-border-strong)]" />
                      </label>
                    </div>
                  ) : null}

                  {["transaction", "projectApproval"].includes(actionTarget.type) ? (
                    <RejectionReasonPicker
                      className="mt-4"
                      label="Rejection reason"
                      value={rejectionReason}
                      onChange={setRejectionReason}
                      disabled={actionSubmitting}
                      placeholder="Required only when rejecting"
                    />
                  ) : null}
                </Modal>
              ) : null}
            </>
          )}
        </div>
      </div>
    </>
  );
};

const AdminPaymentRecordDetail = () => {
  const { customerId, recordType, recordId } = useParams();
  if (recordType === "order") {
    return <PaymentOrderHistory customerId={customerId} orderId={recordId} />;
  }
  return <SinglePaymentRecordDetail />;
};

export default AdminPaymentRecordDetail;
