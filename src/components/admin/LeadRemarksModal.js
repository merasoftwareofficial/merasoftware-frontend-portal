import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Building2, Download, ExternalLink, Mail, MessageSquareText } from "lucide-react";
import SummaryApi from "../../common";
import Modal from "../Modal";
import Badge from "../Badge";
import GlassButton from "../GlassButton";
import DataSpinner from "./DataSpinner";
import ProposalSentBadge from "./ProposalSentBadge";
import WhatsAppPhoneBadge from "./WhatsAppPhoneBadge";
import { leadStatusLabel, leadStatusStyle } from "../../helpers/leadStatuses";
import { formatIstDateOnly, formatIstDateTime } from "../../helpers/istDateTime";

/**
 * Shared SSOT follow-up remark card rendered on both the Lead Detail page
 * and the quick-view Remarks popup.
 */
export const LeadFollowUpItemCard = ({ item, isConverted = false, action = null }) => (
  <div className="rounded-2xl border border-[var(--glass-border)] bg-[var(--glass-bg-subtle)] p-4">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="flex flex-wrap items-center gap-2">
        {item?.badge ? (
          <span
            className={[
              "inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold",
              leadStatusStyle(item.badge),
            ].join(" ")}
          >
            {isConverted && item.badge === "Won" && !item.offerSlug ? "Client" : leadStatusLabel(item.badge)}
          </span>
        ) : null}
        {item?.offerSlug ? (
          <Badge tone="neutral" size="sm">
            {item.offerSlug}
          </Badge>
        ) : null}
      </div>
      {action}
    </div>
    <p className="mt-2 whitespace-pre-wrap text-sm text-[var(--text-primary)]">{item?.note}</p>
    {item?.attachment?.downloadLink ? (
      <a
        href={item.attachment.downloadLink}
        target="_blank"
        rel="noopener noreferrer"
        className="mt-3 inline-flex items-center gap-1.5 rounded-xl border border-[var(--glass-border)] bg-[var(--glass-bg)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] transition hover:bg-[var(--glass-bg-hover)]"
      >
        <Download size={14} />
        <span className="max-w-[200px] truncate">{item.attachment.name || "Attachment"}</span>
      </a>
    ) : null}
    <p className="mt-2 text-xs text-[var(--text-muted)]">
      {item?.createdBy?.name ? `${item.createdBy.name} · ` : ""}
      {formatIstDateTime(item?.createdAt) || "N/A"}
    </p>
  </div>
);

/**
 * Shared row/header trigger button for opening the Lead Remarks popup.
 * Stops event propagation so row clicks underneath do not fire.
 */
export const LeadRemarksButton = ({
  remarksCount = 0,
  hasLeadNotes = false,
  onClick,
  size = "xs",
  className = "",
}) => {
  const count = Number(remarksCount) || 0;
  const paddingClass = size === "sm"
    ? "px-3 py-1.5 text-xs rounded-xl"
    : "px-2.5 py-1.5 text-xs rounded-xl";

  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onClick?.(e);
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.stopPropagation();
        }
      }}
      className={[
        "inline-flex shrink-0 items-center gap-1.5 border border-[var(--glass-border-strong)] bg-[var(--glass-bg)] font-semibold text-[var(--text-primary)] transition hover:bg-[var(--glass-bg-hover)] focus:outline-none focus:ring-2 focus:ring-[var(--nav-active-bg)]",
        paddingClass,
        className,
      ].join(" ")}
    >
      <MessageSquareText size={13} className="shrink-0 text-accent-text" />
      <span>Remarks</span>
      {count > 0 ? (
        <span className="rounded-full bg-[var(--badge-neutral-bg)] px-1.5 py-0.5 text-[11px] font-bold leading-none text-[var(--text-primary)]">
          {count}
        </span>
      ) : hasLeadNotes ? (
        <span
          aria-label="Initial notes available"
          title="Initial notes available"
          className="h-1.5 w-1.5 rounded-full bg-[var(--nav-active-bg)]"
        />
      ) : null}
    </button>
  );
};

/**
 * Full-width compact 3-line remarks preview box for directory rows (SSOT for Leads & Clients).
 * Renders `latestRemark` when available, or a lightweight count/empty prompt until loaded.
 */
export const LeadRemarksBox = ({
  remarksCount = 0,
  hasLeadNotes = false,
  latestRemark = "",
  onClick,
  className = "",
}) => {
  const count = Number(remarksCount) || 0;
  const trimmedRemark = typeof latestRemark === "string" ? latestRemark.trim() : "";
  const hasContent = Boolean(trimmedRemark || count > 0 || hasLeadNotes);
  const displayText = trimmedRemark
    || (count > 0 ? `${count} ${count === 1 ? "remark" : "remarks"} · Click to view` : null)
    || (hasLeadNotes ? "Initial notes available · Click to view" : "No remark");

  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onClick?.(e);
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.stopPropagation();
        }
      }}
      className={[
        "row-action-trigger group/remark flex h-full min-h-[48px] w-full min-w-0 cursor-pointer items-center justify-between gap-2 rounded-none border border-transparent bg-transparent px-2.5 py-1.5 text-left transition-colors duration-150 hover:border-accent-500/60 focus:outline-none focus:ring-2 focus:ring-[var(--nav-active-bg)]",
        className,
      ].join(" ")}
    >
      <span
        className={[
          "line-clamp-3 min-w-0 flex-1 text-[13px] leading-[18px] transition-colors group-hover/remark:text-accent-text",
          hasContent ? "text-[var(--text-primary)]" : "text-[var(--text-muted)]",
        ].join(" ")}
      >
        {displayText}
      </span>
    </button>
  );
};

/**
 * Normalizes a client record into the lead preview shape expected by LeadRemarksModal.
 */
export const clientLeadPreview = (client, overrides = {}) => (client?.leadId ? {
  _id: client.leadId,
  name: client.name,
  businessName: client.businessName,
  email: client.email,
  phone: client.phone,
  altPhone: client.altPhone,
  status: client.category,
  convertedToUserId: client._id,
  createdAt: client.createdAt,
  ...overrides,
} : null);

/**
 * Centered SSOT popup showing a lead's contact overview, initial notes / inquiry,
 * and complete follow-up remarks history without leaving the current page.
 */
const LeadRemarksModal = ({
  open,
  leadId,
  leadPreview = null,
  onClose,
  onOpenLead = null,
}) => {
  const navigate = useNavigate();
  const [lead, setLead] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  const loadLeadRemarks = useCallback(async (targetId, isAlive) => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch(`${SummaryApi.leadDetail.url}/${targetId}`, {
        method: SummaryApi.leadDetail.method,
        credentials: "include",
      });
      const result = await response.json();
      if (!isAlive()) return;
      if (!response.ok || !result?.success) {
        throw new Error(result?.message || "Could not load lead remarks");
      }
      setLead(result.data || null);
    } catch (err) {
      if (!isAlive()) return;
      setError(err?.message || "Could not load lead remarks");
    } finally {
      if (isAlive()) setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!open || !leadId) {
      setLead(null);
      setError("");
      setLoading(false);
      return undefined;
    }
    let alive = true;
    void loadLeadRemarks(leadId, () => alive);
    return () => { alive = false; };
  }, [open, leadId, reloadKey, loadLeadRemarks]);

  const displayLead = lead || leadPreview || null;
  const isConverted = Boolean(displayLead?.convertedToUserId);
  const followUps = useMemo(() => {
    const list = lead?.followUps || [];
    return [...list].sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
  }, [lead]);

  const handleOpenFullLead = () => {
    if (!leadId) return;
    onClose?.();
    if (typeof onOpenLead === "function") {
      onOpenLead(lead || leadPreview || { _id: leadId });
      return;
    }
    navigate(`/admin-panel/leads/${leadId}`);
  };

  return (
    <Modal
      open={Boolean(open && leadId)}
      onClose={onClose}
      eyebrow={isConverted ? "Client Lead Remarks" : "Lead Remarks"}
      title={displayLead?.name || displayLead?.businessName || displayLead?.phone || "Remarks"}
      size="xl"
      placement="center"
      footer={(
        <div className="flex flex-wrap items-center justify-end gap-2">
          <GlassButton type="button" size="md" onClick={onClose}>
            Close
          </GlassButton>
          {leadId ? (
            <GlassButton type="button" variant="primary" size="md" onClick={handleOpenFullLead}>
              <ExternalLink size={15} />
              Open Full Lead
            </GlassButton>
          ) : null}
        </div>
      )}
    >
      <div className="space-y-4">
        {displayLead ? (
          <div className="space-y-3 rounded-2xl border border-[var(--glass-border)] bg-[var(--glass-bg-subtle)] p-4">
            <div className="flex flex-wrap items-center gap-2">
              {displayLead.status || displayLead.category ? (
                <span
                  className={[
                    "inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold",
                    leadStatusStyle(displayLead.status || displayLead.category),
                  ].join(" ")}
                >
                  {leadStatusLabel(displayLead.status || displayLead.category)}
                </span>
              ) : null}
              <Badge tone={isConverted ? "success" : "neutral"} size="sm">
                {isConverted ? "Client" : "Lead"}
              </Badge>
              {displayLead.proposalSentAt ? <ProposalSentBadge /> : null}
              {displayLead.source ? (
                <Badge tone="neutral" size="sm">Source: {displayLead.source}</Badge>
              ) : null}
              {displayLead.createdAt ? (
                <span className="text-xs text-[var(--text-muted)]">
                  Added {formatIstDateOnly(displayLead.createdAt)}
                </span>
              ) : null}
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-[var(--text-primary)]">
              {displayLead.businessName ? (
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <Building2 size={14} className="text-[var(--text-muted)]" />
                  {displayLead.businessName}
                </span>
              ) : null}
              {displayLead.email ? (
                <span className="inline-flex items-center gap-1.5">
                  <Mail size={14} className="text-[var(--text-muted)]" />
                  {displayLead.email}
                </span>
              ) : null}
              {displayLead.phone ? <WhatsAppPhoneBadge phone={displayLead.phone} /> : null}
              {displayLead.altPhone ? <WhatsAppPhoneBadge phone={displayLead.altPhone} label="Alternate" /> : null}
            </div>
          </div>
        ) : null}

        {loading && !lead ? (
          <DataSpinner />
        ) : error ? (
          <div className="rounded-2xl border border-[var(--danger-border)] bg-[var(--danger-bg)] p-4 text-center">
            <p className="text-sm font-medium text-[var(--danger-fg)]">{error}</p>
            <GlassButton
              type="button"
              size="sm"
              onClick={() => setReloadKey((k) => k + 1)}
              className="mt-3"
            >
              Retry
            </GlassButton>
          </div>
        ) : (
          <>
            {lead?.inquiry?.message ? (
              <div className="rounded-2xl border border-[var(--glass-border)] bg-[var(--glass-bg-subtle)] p-4">
                <h4 className="text-xs font-bold uppercase tracking-wide text-[var(--text-secondary)]">
                  WhatsApp ad message
                </h4>
                <p className="mt-2 whitespace-pre-wrap break-words text-sm text-[var(--text-primary)]">
                  {lead.inquiry.message}
                </p>
                {lead.inquiry.firstAt ? (
                  <p className="mt-2 text-xs text-[var(--text-muted)]">
                    {formatIstDateTime(lead.inquiry.firstAt)}
                    {lead.inquiry.lastAt && lead.inquiry.lastAt !== lead.inquiry.firstAt
                      ? ` · last message ${formatIstDateTime(lead.inquiry.lastAt)}`
                      : ""}
                  </p>
                ) : null}
              </div>
            ) : null}

            {lead?.notes ? (
              <div className="rounded-2xl border border-[var(--glass-border)] bg-[var(--glass-bg-subtle)] p-4">
                <h4 className="text-xs font-bold uppercase tracking-wide text-[var(--text-secondary)]">
                  Initial notes
                </h4>
                <p className="mt-2 whitespace-pre-wrap text-sm text-[var(--text-primary)]">
                  {lead.notes}
                </p>
              </div>
            ) : null}

            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold uppercase tracking-wide text-[var(--text-secondary)]">
                  Follow-up remarks ({followUps.length})
                </h4>
              </div>

              {followUps.length === 0 ? (
                <p className="rounded-2xl border border-[var(--glass-border)] bg-[var(--glass-bg-subtle)] px-4 py-6 text-center text-sm text-[var(--text-muted)]">
                  No follow-up remarks added yet.
                </p>
              ) : (
                <div className="space-y-3">
                  {followUps.map((item, index) => (
                    <LeadFollowUpItemCard
                      key={item._id || index}
                      item={item}
                      isConverted={isConverted}
                    />
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </Modal>
  );
};

export default LeadRemarksModal;
