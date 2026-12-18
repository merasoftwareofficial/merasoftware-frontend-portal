import React from "react";
import Badge from "../Badge";

/**
 * Shared unboxed page heading for Admin Panel screens, matching CustomerDashboard / CustomerPageHeader.
 * Title and subtitle are centered on the portal-surface background, with optional right-aligned actions on desktop.
 */
const AdminPageHeader = ({
  badge,
  badgeIcon: BadgeIcon,
  title,
  subtitle,
  actions,
  className = "",
}) => (
  <header className={`relative flex flex-col items-center gap-4 text-center ${className}`}>
    <div className={`w-full min-w-0 break-words ${actions ? "lg:px-40" : ""}`}>
      {badge ? (
        <Badge tone="neutral" size="sm" icon={BadgeIcon} className="mb-2.5">
          {badge}
        </Badge>
      ) : null}
      <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)] sm:text-3xl lg:text-4xl">
        {title}
      </h1>
      {subtitle ? (
        <p className="mx-auto mt-2 max-w-2xl text-sm text-[var(--text-secondary)] sm:text-base">
          {subtitle}
        </p>
      ) : null}
    </div>

    {actions ? (
      <div className="flex shrink-0 flex-wrap items-center justify-center gap-2 lg:absolute lg:right-0 lg:top-1/2 lg:-translate-y-1/2">
        {actions}
      </div>
    ) : null}
  </header>
);

export default AdminPageHeader;
