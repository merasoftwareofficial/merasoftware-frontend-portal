import { useListState } from '../hooks/useListState';
import { useResource } from '../hooks/useResource';
import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { FileText } from 'lucide-react';
import SummaryApi from '../common';
import { toast } from 'sonner';
import CustomerWorkspaceTabs from '../components/CustomerWorkspaceTabs';
import Badge from '../components/Badge';
import { getInvoiceStatusText, getInvoicePurposeText, isFreeInvoice, isStatementInvoice, collapseSingleBillOrders, PAYMENT_AWAITING_VERIFICATION_TEXT } from '../helpers/invoicePresentation';
import { getOrderDisplayName } from '../helpers/orderPresentation';

const UserInvoices = () => {
    const [invoices, setInvoices] = useState([]);

    const [{ filter }, updateList] = useListState({ filter: 'all' });
  const setFilter = value => updateList({ filter: value });
  // filter is URL navigation state.
    const navigate = useNavigate();

    const { loading, error } = useResource(SummaryApi.myInvoices.url, next => setInvoices(Array.isArray(next) ? next : []));
    useEffect(() => { if (error) toast.error(error); }, [error]);

    const formatDate = (dateString) => {
        if (!dateString) return '';
        const date = new Date(dateString);
        return date.toLocaleDateString('en-IN', {
            day: '2-digit',
            month: 'short',
            year: 'numeric'
        });
    };

    const isOverdue = (dueDate, status) => {
        if (status === 'paid' || status === 'cancelled') return false;
        return new Date(dueDate) < new Date();
    };

    // A project paid in full is one bill here, not its payment bill and its final invoice together.
    const shownInvoices = collapseSingleBillOrders(invoices);
    const filteredInvoices = filter === 'all'
        ? shownInvoices
        : shownInvoices.filter(inv => inv.status === filter);

    if (loading) {
        return (
            <div
                className="relative min-h-[calc(100vh-4rem)] overflow-hidden px-4 py-6 sm:px-6 sm:py-10 lg:px-8 lg:py-14 flex items-center justify-center"
            >
                <div className="pointer-events-none absolute inset-0 bg-[var(--scrim)]" />
                <div className="relative text-center">
                    <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-accent-text mx-auto"></div>
                    <p className="mt-4 text-base text-[var(--text-primary)]">Loading invoices...</p>
                </div>
            </div>
        );
    }

    return (
        <div
            className="relative min-h-[calc(100vh-4rem)] overflow-hidden px-4 py-6 sm:px-6 sm:py-10 lg:px-8 lg:py-14"
        >
            <div className="pointer-events-none absolute inset-0 bg-[var(--scrim)]" />

            <div className="relative mx-auto max-w-7xl">
                {/* Header */}
                <div className="text-center mb-6">
                    <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)] sm:text-3xl">Your bills</h1>
                    <p className="mt-1 text-base text-[var(--text-secondary)]">See payments for your projects and plans.</p>
                </div>

                {/* Card: filter row + invoice list */}
                <div className="relative overflow-hidden rounded-3xl border border-[var(--glass-border-strong)] bg-[var(--glass-bg)] backdrop-blur-2xl backdrop-saturate-150 shadow-[var(--card-shadow)]">
                    <div className="pointer-events-none absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-[var(--glass-sheen)] to-transparent" />

                    <div className="relative flex flex-wrap items-center justify-between gap-3 border-b border-[var(--glass-border)] px-5 py-4 sm:px-6">
                        <div className="flex items-center gap-2">
                            <FileText className="h-5 w-5 text-[var(--text-primary)]" />
                            <h2 className="text-lg font-semibold text-[var(--text-primary)]">Bills</h2>
                        </div>
                        <CustomerWorkspaceTabs
                            tabs={['all', 'unpaid', 'partially_paid', 'paid', 'overdue', 'cancelled'].map((status) => ({
                                id: status,
                                label: status === 'all'
                                    ? 'All'
                                    : `${getInvoiceStatusText({ status }).label} (${shownInvoices.filter((inv) => inv.status === status).length})`,
                            }))}
                            activeTab={filter}
                            onChange={setFilter}
                            ariaLabel="Invoice status filters"
                            variant="inline"
                        />
                    </div>

                    <div className="relative bg-[var(--glass-bg-subtle)] px-5 py-5 sm:px-6">
                        {filteredInvoices.length === 0 ? (
                            <div className="p-5 text-center sm:p-8">
                                <FileText className="h-12 w-12 mx-auto text-[var(--text-muted)]" />
                                <p className="mt-4 text-lg font-semibold text-[var(--text-primary)]">No invoices found</p>
                                <p className="text-sm text-[var(--text-secondary)] mt-2">
                                    {filter === 'all'
                                        ? 'You don\'t have any invoices yet'
                                        : `No ${filter} invoices`}
                                </p>
                            </div>
                        ) : (
                            <div className="space-y-3">
                                {filteredInvoices.map((invoice, index) => (
                                    <div
                                        key={invoice._id}
                                        className={`rounded-2xl border border-[var(--glass-border)] p-5 ${index % 2 === 0 ? 'bg-[var(--glass-bg-subtle)]' : 'bg-[var(--glass-bg-subtle)]'}`}
                                    >
                                        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
                                            {/* Left Section */}
                                            <div className="flex-1">
                                                <div className="flex items-center gap-3 mb-2 flex-wrap">
                                                    {/* Was the invoice number as the heading and the raw
                                                        status value beside it — "INV-202609-0005" and
                                                        "partially_paid". The row now leads with what the
                                                        bill is for, and the status is worded by the same
                                                        helper every other invoice surface uses. */}
                                                    <h3 className="text-lg font-semibold text-[var(--text-primary)]">
                                                        {getInvoicePurposeText(invoice, getOrderDisplayName(invoice.orderId, ''))}
                                                    </h3>
                                                    <Badge tone={getInvoiceStatusText(invoice).tone}>
                                                        {getInvoiceStatusText(invoice).label}
                                                    </Badge>
                                                    {!isStatementInvoice(invoice) && !invoice.hasPendingPayment && isOverdue(invoice.dueDate, invoice.status) && (
                                                        <Badge tone="error" size="sm">
                                                            Past due
                                                        </Badge>
                                                    )}
                                                </div>

                                                <div className="text-sm text-[var(--text-secondary)] space-y-1">
                                                    {invoice.renewalPeriodStart && invoice.renewalPeriodEnd ? (
                                                        <p><span className="font-medium text-[var(--text-muted)]">Covers:</span>{' '}{formatDate(invoice.renewalPeriodStart)} - {formatDate(invoice.renewalPeriodEnd)}</p>
                                                    ) : null}
                                                    <p>
                                                        <span className="font-medium text-[var(--text-muted)]">Sent:</span> {formatDate(invoice.invoiceDate)}
                                                    </p>
                                                    {/* A final invoice states a project; it has no pay-by date (its dueDate is the day the project began). */}
                                                    {!isStatementInvoice(invoice) && invoice.status !== 'paid' && (
                                                    <p>
                                                        {invoice.hasPendingPayment ? (
                                                            <span className="font-medium text-[var(--badge-pending-fg)]">{PAYMENT_AWAITING_VERIFICATION_TEXT}</span>
                                                        ) : (
                                                            <><span className="font-medium text-[var(--text-muted)]">Pay by:</span> {formatDate(invoice.dueDate)}</>
                                                        )}
                                                    </p>
                                                    )}
                                                    {invoice.paidDate && (
                                                        <p className="text-[var(--badge-success-fg)]">
                                                            <span className="font-medium">Paid:</span> {formatDate(invoice.paidDate)}
                                                        </p>
                                                    )}
                                                </div>
                                            </div>

                                            {/* Right Section */}
                                            <div className="flex flex-col items-end gap-3">
                                                <div className="text-right">
                                                    <p className="text-sm text-[var(--text-secondary)]">Amount</p>
                                                    <p className="text-2xl font-bold text-[var(--text-primary)]">
                                                        {isFreeInvoice(invoice) ? 'FREE' : `₹${invoice.amount.toLocaleString()}`}
                                                    </p>
                                                </div>

                                                {['unpaid', 'partially_paid', 'overdue'].includes(invoice.status) ? (
                                                    <button
                                                        onClick={() => navigate(`/invoice-detail/${invoice._id}`)}
                                                        className={`px-6 py-2 rounded-lg font-medium transition-colors ${
                                                            invoice.status === 'overdue'
                                                                ? 'bg-red-600 hover:bg-red-700 text-[var(--text-primary)]'
                                                                : 'bg-accent-solid hover:bg-accent-solid-hover text-accent-on-solid'
                                                        }`}
                                                    >
                                                        View bill
                                                    </button>
                                                ) : invoice.status === 'paid' ? (
                                                    <div className="flex items-center gap-2 text-[var(--badge-success-fg)]">
                                                        <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20">
                                                            <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
                                                        </svg>
                                                        <span className="font-medium">Paid</span>
                                                    </div>
                                                ) : null}
                                            </div>
                                        </div>

                                        {/* Additional Info */}
                                        {invoice.notes && (
                                            <div className="mt-4 pt-4 border-t border-[var(--glass-border)]">
                                                <p className="text-sm text-[var(--text-secondary)]">
                                                    <span className="font-medium text-[var(--text-muted)]">Note:</span> {invoice.notes}
                                                </p>
                                            </div>
                                        )}
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
};

export default UserInvoices;
