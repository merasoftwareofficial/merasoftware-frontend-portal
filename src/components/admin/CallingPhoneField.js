import React, { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { AlertCircle, ExternalLink, Loader2, X } from "lucide-react";
import SummaryApi from "../../common";
import { adminReturnState } from "../../helpers/adminReturnNavigation";
import { normalizeLeadPhone10 } from "../../helpers/leadPhone";

export const sanitizePhone10 = normalizeLeadPhone10;

/**
 * True only once the user has typed an exact 10-digit number (ignoring leading zeros & separators).
 */
export function isCheckablePhone(raw) {
  return normalizeLeadPhone10(raw).length === 10;
}

export function normalizeClientPhoneDigits(raw) {
  const digits = normalizeLeadPhone10(raw);
  if (/^[6-9]\d{9}$/.test(digits)) return `91${digits}`;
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
  onBlur,
  excludeEntryId = null,
  placeholder = "10-digit phone",
  fieldLabel = "Phone number",
  className = "",
  compact = false,
  excel = false,
  autoFocus = false,
  initialTouched = false,
  returnTo = "/admin-panel/calling-sheet",
}, ref) => {
  const [checking, setChecking] = useState(false);
  const [conflict, setConflict] = useState(null);
  const [touched, setTouched] = useState(initialTouched);
  const latestChecked = useRef("");
  const localRef = useRef(null);
  const inputRef = ref || localRef;

  const digits = normalizeLeadPhone10(value);
  const lengthError = digits.length > 10
    ? `${fieldLabel} cannot be more than 10 digits`
    : (touched && digits.length > 0 && digits.length < 10)
      ? `${fieldLabel} must be 10 digits`
      : "";

  const updateConflict = (next) => {
    setConflict(next);
    onConflictChange?.(next);
  };

  useEffect(() => {
    const trimmed = normalizeLeadPhone10(value);
    if (trimmed.length !== 10) {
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
    setTouched(false);
    onChange("");
    updateConflict(null);
    inputRef.current?.focus();
  };

  const isDuplicate = Boolean(conflict);
  const hasError = isDuplicate || Boolean(lengthError);

  return (
    <div className="w-full">
      <div className="relative">
        <input
          ref={inputRef}
          type="tel"
          inputMode="numeric"
          autoFocus={autoFocus}
          value={value}
          onChange={(e) => {
            const cleaned = normalizeLeadPhone10(e.target.value);
            if (cleaned.length >= 10) setTouched(true);
            onChange(cleaned);
          }}
          onBlur={(e) => {
            if (digits.length > 0) setTouched(true);
            onBlur?.(e);
          }}
          onKeyDown={onKeyDown}
          placeholder={placeholder}
          aria-invalid={hasError}
          className={[
            "w-full outline-none transition placeholder:text-[var(--text-muted)]",
            excel
              ? "rounded-none border-0 px-2.5 py-2 pr-7 text-xs sm:text-sm"
              : compact
                ? "rounded-xl border px-3 py-2 pr-8 text-xs sm:text-sm"
                : "rounded-2xl border px-4 py-2.5 pr-9 text-sm",
            hasError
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
        ) : (hasError || value) ? (
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={handleClear}
            title="Clear number"
            aria-label="Clear phone number"
            className={[
              "absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-1 transition",
              hasError
                ? "bg-red-500/20 text-red-500 hover:bg-red-500/30"
                : "text-[var(--text-muted)] hover:bg-[var(--glass-bg-hover)] hover:text-[var(--text-primary)]",
            ].join(" ")}
          >
            <X size={14} />
          </button>
        ) : null}
      </div>

      {lengthError && !isDuplicate ? (
        <p className={`${excel ? "px-2 pb-1" : "mt-1"} text-[11px] font-medium text-red-400`}>
          {lengthError}
        </p>
      ) : null}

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
