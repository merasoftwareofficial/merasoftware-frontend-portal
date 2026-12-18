import React from "react";
import Surface from "../Surface";
import Badge from "../Badge";

const AdminWorkspaceShell = ({ children }) => {
  return (
    <div className="relative min-h-[calc(100vh-4rem)] overflow-hidden px-4 py-5 sm:px-6 sm:py-8 lg:px-8">
      <div className="pointer-events-none absolute inset-0 bg-[var(--scrim)]" />
      <div className="relative mx-auto max-w-7xl">
        <Surface radius="panel" sheen className="overflow-hidden">
          {children}
        </Surface>
      </div>
    </div>
  );
};

export const AdminWorkspaceHeader = ({
  icon: Icon,
  eyebrow,
  title,
  subtitle,
  leadingAction,
  meta,
  actions,
  loadingText,
}) => {
  return (
    <div className="relative border-b border-[var(--glass-border)] bg-[var(--glass-bg-subtle)] p-5 text-[var(--text-primary)] sm:p-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="flex min-w-0 items-start gap-3 sm:gap-4">
          {leadingAction}

          {Icon ? (
            <div className="hidden shrink-0 rounded-2xl border border-[var(--glass-border)] bg-[var(--glass-bg)] p-3 text-accent-text sm:block">
              <Icon size={22} />
            </div>
          ) : null}

          <div className="min-w-0">
            {eyebrow ? (
              <Badge tone="neutral" size="sm" className="mb-2">
                {eyebrow}
              </Badge>
            ) : null}
            <h1 className="break-words text-2xl font-bold tracking-tight text-[var(--text-primary)] sm:text-3xl">
              {title}
            </h1>
            {subtitle ? <p className="mt-1.5 text-sm text-[var(--text-secondary)]">{subtitle}</p> : null}
          </div>
        </div>

        {meta ? <div className="grid gap-3 sm:grid-cols-3">{meta}</div> : null}
        {actions ? <div className="w-full lg:w-auto">{actions}</div> : null}
      </div>

      {loadingText ? (
        <Badge tone="neutral" size="sm" className="mt-4">
          {loadingText}
        </Badge>
      ) : null}
    </div>
  );
};

export default AdminWorkspaceShell;
