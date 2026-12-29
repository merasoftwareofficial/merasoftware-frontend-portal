import React from "react";
import { ArrowRight } from "lucide-react";
import AdminDateTime from "./AdminDateTime";
import { LeadRemarksButton } from "./LeadRemarksModal";
import { leadStatusLabel, leadStatusStyle } from "../../helpers/leadStatuses";

/**
 * Shared SSOT row for Admin Dashboard (Recent Clients), Clients, and Leads.
 * Mobile (< lg): compact 2-line card (Identity + Category on Line 1, Contact + Last Updated on Line 2).
 * Desktop (lg+): preserves each page's exact 12-column grid layout via `children`.
 */
const AdminDirectoryRow = React.forwardRef(({
  as = "button",
  index,
  name,
  businessName,
  email,
  phone,
  altPhone,
  badges,
  timestamp,
  timestampTitle,
  showArrow = false,
  mobileActions = null,
  onClick,
  onKeyDown,
  children,
}, ref) => {
  const Tag = as;

  return (
    <Tag
      ref={ref}
      type={as === "button" ? "button" : undefined}
      role={as === "div" ? "button" : undefined}
      tabIndex={0}
      onClick={onClick}
      onKeyDown={onKeyDown}
      className="group grid w-full cursor-pointer grid-cols-12 items-center gap-2.5 px-4 py-3 text-left transition outline-none hover:bg-[var(--glass-bg-hover)] focus-visible:bg-[var(--glass-bg-hover)] sm:gap-3 sm:px-6 sm:py-4"
    >
      {/* Mobile (< lg): 2-3 line symmetrical layout */}
      <div className="col-span-12 space-y-1 lg:hidden">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 flex-1 items-center gap-1.5">
            <p className="truncate text-sm font-bold text-[var(--text-primary)]">
              {index + 1}. {name || "N/A"}
            </p>
            {badges ? (
              <div className="flex shrink-0 items-center gap-1">
                {badges}
              </div>
            ) : null}
          </div>
          <p className="shrink-0 whitespace-nowrap text-xs font-medium text-[var(--text-secondary)]">
            {phone || "No phone"}
          </p>
        </div>

        {(businessName || altPhone) ? (
          <div className="flex items-center justify-between gap-2">
            <p className="min-w-0 truncate text-xs font-semibold text-[var(--text-secondary)]">
              {businessName || ""}
            </p>
            {altPhone ? (
              <p className="shrink-0 whitespace-nowrap text-xs font-medium text-[var(--text-secondary)]">
                {altPhone}
              </p>
            ) : null}
          </div>
        ) : null}

        <div className="flex items-center justify-between gap-2">
          <p className="min-w-0 truncate text-xs text-[var(--text-secondary)]">
            {email || "N/A"}
          </p>
          {(timestamp || showArrow || mobileActions) ? (
            <div className="flex shrink-0 items-center gap-1.5">
              {timestamp ? <AdminDateTime value={timestamp} title={timestampTitle} compact /> : null}
              {mobileActions}
              {showArrow ? <ArrowRight className="h-3.5 w-3.5 text-[var(--text-muted)]" /> : null}
            </div>
          ) : null}
        </div>
      </div>

      {/* Desktop (lg+): page-specific 12-column cells */}
      <div className="hidden lg:contents">
        {children}
      </div>
    </Tag>
  );
});

AdminDirectoryRow.displayName = "AdminDirectoryRow";

export const getClientLastUpdated = (client) => client?.latestActivityAt || client?.createdAt || null;

/**
 * Shared client row SSOT used by both Admin Dashboard (Recent Clients) and Admin Clients list.
 */
export const AdminClientRow = React.forwardRef(({
  client,
  index,
  onClick,
  onOpenRemarks = null,
  workTags = null,
  showJoined = true,
}, ref) => {
  const categoryBadge = client?.category ? (
    <span className={["inline-flex shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold", leadStatusStyle(client.category)].join(" ")}>
      {leadStatusLabel(client.category)}
    </span>
  ) : null;
  const lastUpdated = getClientLastUpdated(client);
  const lastUpdatedTitle = `IST · ${(client?.latestActivitySource || "client_created").replaceAll("_", " ")}`;
  const hasRemarks = Boolean(onOpenRemarks && client?.leadId && (client.remarksCount > 0 || client.hasLeadNotes));
  const remarksControl = hasRemarks ? (
    <LeadRemarksButton
      remarksCount={client.remarksCount}
      hasLeadNotes={client.hasLeadNotes}
      onClick={() => onOpenRemarks(client)}
    />
  ) : null;

  return (
    <AdminDirectoryRow
      ref={ref}
      as="button"
      index={index}
      name={client?.name}
      businessName={client?.businessName}
      email={client?.email}
      phone={client?.phone}
      altPhone={client?.altPhone}
      badges={categoryBadge}
      timestamp={lastUpdated}
      timestampTitle={lastUpdatedTitle}
      mobileActions={remarksControl}
      onClick={onClick}
    >
      <div className={workTags ? "col-span-12 lg:col-span-3" : "col-span-12 lg:col-span-5"}>
        <div className="flex items-center gap-2">
          <p className="truncate text-sm font-bold text-[var(--text-primary)] sm:text-base">{index + 1}. {client?.name || "N/A"}</p>
          {categoryBadge}
        </div>
        {client?.businessName ? <p className="mt-0.5 truncate text-xs font-semibold text-[var(--text-secondary)]">{client.businessName}</p> : null}
      </div>
      <div className={workTags ? "col-span-12 sm:col-span-6 lg:col-span-2 lg:flex lg:items-center" : "col-span-12 sm:col-span-6 lg:col-span-3 lg:flex lg:items-center"}>
        <div className="min-w-0">
          <p className="truncate text-xs font-semibold text-[var(--text-primary)] sm:text-sm">{client?.email || "N/A"}</p>
          <p className="mt-0.5 truncate text-xs text-[var(--text-muted)]">{client?.phone || "N/A"}</p>
        </div>
      </div>
      {workTags ? (
        <div className="col-span-12 sm:col-span-6 lg:col-span-3 lg:flex lg:items-center">
          {workTags}
        </div>
      ) : null}
      {showJoined ? (
        <div className="col-span-6 lg:col-span-2 lg:flex lg:items-center">
          <AdminDateTime value={client?.createdAt} />
        </div>
      ) : null}
      <div className={showJoined ? "col-span-6 flex items-center justify-end gap-2 lg:col-span-2 lg:justify-between" : "col-span-6 flex items-center justify-end gap-2 lg:col-span-2 lg:justify-end"}>
        <AdminDateTime value={lastUpdated} title={lastUpdatedTitle} />
        {remarksControl}
      </div>
    </AdminDirectoryRow>
  );
});

AdminClientRow.displayName = "AdminClientRow";

export default AdminDirectoryRow;
