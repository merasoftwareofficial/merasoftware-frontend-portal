import React from "react";
import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import Surface from "../Surface";

/**
 * Shared light-glass metric tile for Admin Panel screens, matching CustomerDashboard's MetricCard.
 * Supports static display, Link navigation (`to`), or button action (`onClick`).
 */
const AdminStatCard = ({ icon: Icon, label, value, helper, to, state, onClick, className = "" }) => {
  const Wrapper = to ? Link : onClick ? "button" : "div";
  const interactive = Boolean(to || onClick);
  const wrapperProps = to
    ? { to, state }
    : onClick
      ? { type: "button", onClick }
      : {};

  return (
    <Surface
      as={Wrapper}
      tone="metric"
      sheen
      {...wrapperProps}
      className={[
        "group block h-full w-full p-4 text-left transition-all duration-300 sm:p-5",
        interactive ? "hover:-translate-y-0.5 hover:bg-[var(--glass-bg-hover)]" : "",
        className,
      ].filter(Boolean).join(" ")}
    >
      <div className="relative flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-bold uppercase tracking-wide text-[var(--text-secondary)]">
            {label}
          </p>
          <div className="mt-1.5 break-words text-2xl font-bold text-[var(--text-primary)] sm:mt-2 sm:text-3xl">
            {value}
          </div>
          {helper ? (
            <p className="mt-1.5 text-xs text-[var(--text-secondary)] sm:text-sm">
              {helper}
            </p>
          ) : null}
        </div>
        <div className="hidden shrink-0 rounded-2xl border border-[var(--glass-border-strong)] bg-[var(--glass-bg)] p-2.5 text-[var(--text-primary)] sm:block">
          {interactive ? (
            <ArrowRight className="h-5 w-5 transition-transform group-hover:translate-x-0.5" />
          ) : Icon ? (
            <Icon className="h-5 w-5" />
          ) : null}
        </div>
      </div>
    </Surface>
  );
};

export default AdminStatCard;
