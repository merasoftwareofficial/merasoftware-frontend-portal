import React, { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { AlertCircle, ExternalLink, Loader2, X } from "lucide-react";
import SummaryApi from "../../common";
import { adminReturnState } from "../../helpers/adminReturnNavigation";

export function sanitizePhone10(raw) {
  let digits = String(raw || "").replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) digits = digits.slice(2);
  else if (digits.length === 11 && digits.startsWith("0")) digits = digits.slice(1);
  return digits.slice(0, 10);
}

/**
 * True only once the user has typed at least a full 10-digit number.
 */
export function isCheckablePhone(raw) {
  const digits = sanitizePhone10(raw);
  return digits.length === 10;
}

export function normalizeClientPhoneDigits(raw) {
  const digits = String(raw || "").replace(/\D/g, "");
  if (/^[6-9]\d{9}$/.test(digits)) return `91${digits}`;
  if (/^0[6-9]\d{9}$/.test(digits)) return `91${digits.slice(1)}`;
  if (/^91[6-9]\d{9}$/.test(digits)) return digits;
  return digits;
}

/**
 * Reusable phone input with automatic 10-digit live duplicate checking against
 * Calling Sheet, Leads, Alternate Numbers, Clients, Accounts, and Trash.
 */
const CallingPhoneField = React.forwardRef(({
  value,
  onChange,
  onConflictChange,
  onKeyDown,
  excludeEntryId = null,
  placeholder = "10-digit phone",
  className = "",
  compact = false,
  excel = false,
  autoFocus = false,
  returnTo = "/admin-panel/calling-sheet",
}, ref) => {
  const [checking, setChecking] = useState(false);
  const [conflict, setConflict] = useState(null);
  const latestChecked = useRef("");
  const localRef = useRef(null);
  const inputRef = ref || localRef;

  const updateConflict = (next) => {
    setConflict(next);
    onConflictChange?.(next);
  };

  useEffect(() => {
    const trimmed = String(value || "").trim();
    if (!isCheckablePhone(trimmed)) {
      latestChecked.current = "";
      setChecking(false);
      updateConflict(null);
      return undefined;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        setChecking(true);
        latestChecked.current = trimmed;
        const response = await fetch(SummaryApi.callingSheetCheckPhones.url, {
          method: SummaryApi.callingSheetCheckPhones.method,
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ phones: [trimmed], excludeEntryId }),
        });
        const result = await response.json();
        if (cancelled) return;
        const match = result?.success ? (result.data?.results?.[trimmed] || null) : null;
        updateConflict(match);
      } catch {
        if (!cancelled) updateConflict(null);
      } finally {
        if (!cancelled) setChecking(false);
      }
    }, 150);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, excludeEntryId]);

  const handleClear = () => {
    onChange("");
    updateConflict(null);
    inputRef.current?.focus();
  };

  const isDuplicate = Boolean(conflict);

  return (
    <div className="w-full">
      <div className="relative">
        <input
          ref={inputRef}
          type="tel"
          inputMode="numeric"
          maxLength={10}
          autoFocus={autoFocus}
          value={value}
          onChange={(e) => onChange(sanitizePhone10(e.target.value))}
          onKeyDown={onKeyDown}
          placeholder={placeholder}
          aria-invalid={isDuplicate}
          className={[
            "w-full outline-none transition placeholder:text-[var(--text-muted)]",
            excel
              ? "rounded-none border-0 px-2.5 py-2 pr-7 text-xs sm:text-sm"
              : compact
                ? "rounded-xl border px-3 py-2 pr-8 text-xs sm:text-sm"
                : "rounded-2xl border px-4 py-2.5 pr-9 text-sm",
            isDuplicate
              ? excel
                ? "bg-red-500/15 text-[var(--text-primary)] ring-2 ring-inset ring-red-500"
                : "border-red-500 bg-red-500/10 text-[var(--text-primary)] ring-2 ring-red-500/25 focus:border-red-500"
              : excel
                ? "bg-transparent text-[var(--text-primary)] focus:bg-[var(--glass-bg-strong)] focus:ring-2 focus:ring-inset focus:ring-[var(--nav-active-bg)]"
                : "border-[var(--glass-border)] bg-[var(--glass-bg)] text-[var(--text-primary)] focus:border-[var(--glass-border-strong)] focus:bg-[var(--glass-bg-strong)]",
            className,
          ].join(" ")}
        />
        {checking ? (
          <Loader2
            size={15}
            className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 animate-spin text-[var(--text-muted)]"
          />
        ) : (isDuplicate || value) ? (
          <button
            type="button"
            onClick={handleClear}
            title="Clear number"
            aria-label="Clear phone number"
            className={[
              "absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-1 transition",
              isDuplicate
                ? "bg-red-500/20 text-red-500 hover:bg-red-500/30"
                : "text-[var(--text-muted)] hover:bg-[var(--glass-bg-hover)] hover:text-[var(--text-primary)]",
            ].join(" ")}
          >
            <X size={14} />
          </button>
        ) : null}
      </div>

      {isDuplicate ? (
        <div className={`${excel ? "mx-1.5 mb-1.5 rounded-lg" : "mt-1.5 rounded-xl"} flex flex-wrap items-center justify-between gap-1.5 border border-red-500/40 bg-red-500/10 px-2.5 py-1 text-[11px] text-red-400`}>
          <span className="inline-flex items-center gap-1.5 font-medium">
            <AlertCircle size={13} className="shrink-0" />
            <span>
              Already in {conflict.label}: <strong className="font-semibold text-red-300">{conflict.name}</strong>
              {conflict.status ? ` (${conflict.status})` : ""}
            </span>
          </span>
          {conflict.leadId ? (
            <Link
              to={`/admin-panel/leads/${conflict.leadId}`}
              state={adminReturnState(returnTo)}
              className="inline-flex items-center gap-1 font-semibold underline hover:text-red-200"
            >
              Open
              <ExternalLink size={11} />
            </Link>
          ) : null}
        </div>
      ) : null}
    </div>
  );
});

CallingPhoneField.displayName = "CallingPhoneField";

export default CallingPhoneField;
