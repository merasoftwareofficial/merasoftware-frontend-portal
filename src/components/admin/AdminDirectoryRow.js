import React from "react";
import { ArrowRight } from "lucide-react";
import AdminDateTime from "./AdminDateTime";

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
  onClick,
  onKeyDown,
  children,
}, ref) => {
  const Tag = as;
  const contactParts = [email, phone, altPhone].filter(Boolean);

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
      {/* Mobile (< lg): 2 compact lines */}
      <div className="col-span-12 space-y-1 lg:hidden">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-bold text-[var(--text-primary)]">
              {index + 1}. {name || "N/A"}
              {businessName ? (
                <span className="ml-1.5 font-medium text-[var(--text-secondary)]">· {businessName}</span>
              ) : null}
            </p>
          </div>
          {badges ? (
            <div className="flex shrink-0 flex-wrap items-center justify-end gap-1">
              {badges}
            </div>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 text-xs">
          <p className="min-w-0 flex-1 break-words text-[var(--text-secondary)]">
            {contactParts.length > 0 ? contactParts.join(" · ") : "N/A"}
          </p>
          <div className="flex shrink-0 items-center gap-1">
            {timestamp ? <AdminDateTime value={timestamp} title={timestampTitle} compact /> : null}
            {showArrow ? <ArrowRight className="h-3.5 w-3.5 text-[var(--text-muted)]" /> : null}
          </div>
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

export default AdminDirectoryRow;
