import React, { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { QRCodeSVG } from "qrcode.react";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  FileSpreadsheet,
  MapPin,
  MessageCircle,
  Phone,
  PhoneCall,
  Plus,
  QrCode,
  RefreshCw,
  Search,
  Smartphone,
  Trash2,
  X,
} from "lucide-react";
import SummaryApi from "../../common";
import { useResource } from "../../hooks/useResource";
import { invalidatePortalResources, usePortalUpdates } from "../../hooks/usePortalUpdates";
import { CALLING_SHEET_CACHE } from "../../utils/resourceCache";
import GlassButton from "../GlassButton";
import Badge from "../Badge";
import Modal from "../Modal";
import Spinner from "../Spinner";
import KeyboardSelect from "../KeyboardSelect";
import leadSourceOptions from "../../helpers/leadSourceOptions";
import { whatsappChatHref } from "../../helpers/whatsappChat";
import { matchesSearch } from "../../helpers/searchText";
import CallingPhoneField, { normalizeClientPhoneDigits, sanitizePhone10 } from "./CallingPhoneField";
import CreateLeadModal from "./CreateLeadModal";

const EMPTY_ROW = {
  name: "",
  businessName: "",
  phone: "",
  altPhone: "",
  location: "",
  source: "",
  note: "",
};

/**
 * VS Code-style inline ghost autocomplete cell for PC Excel entry:
 * shows the last-used value as faint ghost text and fills it on ArrowRight.
 */
const GhostCellInput = ({
  inputRef,
  value,
  suggestion = "",
  placeholder = "",
  onChange,
  onEnter,
  className = "",
}) => {
  const cleanSuggestion = String(suggestion || "").trim();
  const strValue = String(value || "");
  const canFill = Boolean(
    cleanSuggestion
    && (
      strValue === ""
      || (cleanSuggestion.toLowerCase().startsWith(strValue.toLowerCase()) && cleanSuggestion.length > strValue.length)
    )
  );

  const handleKeyDown = (event) => {
    if (event.key === "ArrowRight" && canFill) {
      const atEnd = event.currentTarget.selectionStart === strValue.length
        && event.currentTarget.selectionEnd === strValue.length;
      if (atEnd) {
        event.preventDefault();
        onChange(cleanSuggestion);
        return;
      }
    }
    if (event.key === "Enter") {
      event.preventDefault();
      onEnter?.();
    }
  };

  return (
    <div className="relative w-full">
      {canFill ? (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 flex items-center overflow-hidden whitespace-pre px-2.5 py-2 text-xs text-[var(--text-muted)]/55 sm:text-sm"
        >
          {strValue ? (
            <>
              <span className="invisible">{strValue}</span>
              <span>{cleanSuggestion.slice(strValue.length)}</span>
            </>
          ) : (
            <span className="truncate">{cleanSuggestion}</span>
          )}
        </div>
      ) : null}
      <input
        ref={inputRef}
        type="text"
        value={strValue}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={handleKeyDown}
        placeholder={canFill ? "" : placeholder}
        className={`relative z-10 ${className}`}
      />
    </div>
  );
};

const isMobileBrowser = () => {
  if (typeof window === "undefined") return false;
  return window.matchMedia?.("(pointer: coarse)")?.matches || /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || "");
};

const toTelHref = (rawPhone) => {
  const cleaned = String(rawPhone || "").replace(/[^\d+]/g, "");
  return cleaned ? `tel:${cleaned}` : "";
};

const buildLeadNotesFromRow = (row) => {
  const parts = [];
  if (row?.location?.trim()) parts.push(`City: ${row.location.trim()}`);
  if (row?.note?.trim()) parts.push(row.note.trim());
  return parts.join("\n");
};

/**
 * Parses pasted Excel (tab-separated), CSV, or plain phone-per-line text into calling rows.
 */
function parseCallingBulkText(rawText, defaultSource = "Outbound Call") {
  const lines = String(rawText || "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  if (!lines.length) return [];

  const looksLikePhone = (cell) => {
    const digits = String(cell || "").replace(/\D/g, "");
    return digits.length >= 10 && digits.length <= 15 && !/[a-zA-Z]{2,}/.test(cell);
  };

  const rows = [];
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const sep = line.includes("\t") ? "\t" : ",";
    const cells = line.split(sep).map((cell) => cell.trim());

    if (i === 0 && cells.some((c) => /^(phone|mobile|client\s*name|name)$/i.test(c)) && !cells.some(looksLikePhone)) {
      continue;
    }

    if (cells.length === 1) {
      rows.push({ ...EMPTY_ROW, phone: cells[0], source: defaultSource });
      continue;
    }

    if (looksLikePhone(cells[2])) {
      const hasAlt = cells[3] && looksLikePhone(cells[3]);
      rows.push({
        name: cells[0] || "",
        businessName: cells[1] || "",
        phone: cells[2] || "",
        altPhone: hasAlt ? cells[3] : "",
        location: hasAlt ? (cells[4] || "") : (cells[3] || ""),
        source: (hasAlt ? cells[5] : cells[4]) || defaultSource,
        note: (hasAlt ? cells[6] : cells[5]) || "",
      });
    } else if (looksLikePhone(cells[1])) {
      rows.push({
        name: cells[0] || "",
        businessName: "",
        phone: cells[1] || "",
        altPhone: "",
        location: cells[2] || "",
        source: cells[3] || defaultSource,
        note: cells[4] || "",
      });
    } else if (looksLikePhone(cells[0])) {
      rows.push({
        name: cells[1] || "",
        businessName: cells[2] || "",
        phone: cells[0] || "",
        altPhone: "",
        location: cells[3] || "",
        source: cells[4] || defaultSource,
        note: cells[5] || "",
      });
    } else {
      rows.push({
        name: cells[0] || "",
        businessName: cells[1] || "",
        phone: cells[2] || "",
        altPhone: cells[3] || "",
        location: cells[4] || "",
        source: cells[5] || defaultSource,
        note: cells[6] || "",
      });
    }
  }
  return rows;
}

const cellInputClass =
  "w-full rounded-xl border border-[var(--glass-border)] bg-[var(--glass-bg)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] outline-none transition placeholder:text-[var(--text-muted)] focus:border-[var(--glass-border-strong)] focus:bg-[var(--glass-bg-strong)] sm:text-sm";

const excelInputClass =
  "w-full rounded-none border-0 bg-transparent px-2.5 py-2 text-xs text-[var(--text-primary)] outline-none transition placeholder:text-[var(--text-muted)] focus:bg-[var(--glass-bg-strong)] focus:ring-2 focus:ring-inset focus:ring-[var(--nav-active-bg)] sm:text-sm";

/**
 * Single reusable Calling Sheet Popup used by both AdminDashboard (Calling Sheet card)
 * and AdminLeadsPage ("Add Data" button).
 */
const CallingSheetModal = ({
  open,
  onClose,
  onLeadCreated,
  returnTo = "/admin-panel/dashboard",
}) => {
  const [entries, setEntries] = useState([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [refreshing, setRefreshing] = useState(false);

  // Top inline Add Row (shared between Desktop table & Mobile Quick Add)
  const [quickRow, setQuickRow] = useState(EMPTY_ROW);
  const [lastUsedMeta, setLastUsedMeta] = useState({ location: "", source: "Outbound Call", note: "" });
  const [quickPhoneConflict, setQuickPhoneConflict] = useState(null);
  const [quickAltConflict, setQuickAltConflict] = useState(null);
  const [quickSaving, setQuickSaving] = useState(false);

  // Paste Excel toggle inside the same popup
  const [showPaste, setShowPaste] = useState(false);
  const [bulkText, setBulkText] = useState("");
  const [bulkSource, setBulkSource] = useState("Outbound Call");
  const [bulkConflicts, setBulkConflicts] = useState({});
  const [bulkChecking, setBulkChecking] = useState(false);
  const [bulkSaving, setBulkSaving] = useState(false);

  // Inline cell editing
  const [editingCell, setEditingCell] = useState(null);
  const [savingCell, setSavingCell] = useState(false);

  // Child popups (Call -> Create Lead, Re-click prompt, Delete confirmation)
  const [callTarget, setCallTarget] = useState(null);
  const [reclickEntry, setReclickEntry] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  // Laptop Call Helper
  const [showQr, setShowQr] = useState(false);
  const [copiedPhone, setCopiedPhone] = useState(false);
  const [sendingToPhone, setSendingToPhone] = useState(false);

  const quickNameRef = useRef(null);
  const quickBusinessRef = useRef(null);
  const quickPhoneRef = useRef(null);
  const quickAltRef = useRef(null);
  const quickCityRef = useRef(null);
  const quickSourceRef = useRef(null);
  const quickNoteRef = useRef(null);

  const { loading, error, refresh: fetchEntries } = useResource(
    open ? SummaryApi.callingSheet.url : null,
    (data) => {
      const list = Array.isArray(data) ? data : [];
      setEntries(list);
      if (list.length > 0) {
        const latest = list[0];
        setLastUsedMeta((prev) => ({
          location: latest.location || prev.location || "",
          source: latest.source || prev.source || "Outbound Call",
          note: latest.note || prev.note || "",
        }));
      }
    },
    { cache: CALLING_SHEET_CACHE }
  );

  usePortalUpdates(() => {
    if (open) void fetchEntries();
  }, ["callingSheet", "leads", "users"]);

  useEffect(() => {
    if (!open) return;
    setShowPaste(false);
    setBulkText("");
    setBulkConflicts({});
  }, [open]);

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await fetchEntries();
    } finally {
      setRefreshing(false);
    }
  };

  const filteredEntries = useMemo(() => {
    if (!searchTerm.trim()) return entries;
    return entries.filter((entry) =>
      matchesSearch(searchTerm, [
        entry.name,
        entry.businessName,
        entry.phone,
        entry.altPhone,
        entry.location,
        entry.source,
        entry.note,
      ])
    );
  }, [entries, searchTerm]);

  const phoneHandoffEntry = useMemo(() => {
    const cutoff = Date.now() - 3 * 60 * 1000;
    return entries.find(
      (entry) => entry.callRequestedAt && new Date(entry.callRequestedAt).getTime() >= cutoff
    ) || null;
  }, [entries]);

  const quickSameNumber = useMemo(() => {
    const p1 = normalizeClientPhoneDigits(quickRow.phone);
    const p2 = normalizeClientPhoneDigits(quickRow.altPhone);
    return Boolean(p1 && p2 && p1 === p2);
  }, [quickRow.phone, quickRow.altPhone]);

  const canQuickAdd = Boolean(
    quickRow.phone.trim()
    && !quickPhoneConflict
    && !quickAltConflict
    && !quickSameNumber
    && !quickSaving
  );

  const parsedBulkRows = useMemo(
    () => (showPaste ? parseCallingBulkText(bulkText, bulkSource) : []),
    [showPaste, bulkText, bulkSource]
  );

  useEffect(() => {
    if (!showPaste || !parsedBulkRows.length) {
      setBulkConflicts({});
      return undefined;
    }
    const phones = parsedBulkRows.flatMap((row) => [row.phone, row.altPhone].filter(Boolean));
    if (!phones.length) {
      setBulkConflicts({});
      return undefined;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        setBulkChecking(true);
        const response = await fetch(SummaryApi.callingSheetCheckPhones.url, {
          method: SummaryApi.callingSheetCheckPhones.method,
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ phones }),
        });
        const result = await response.json();
        if (!cancelled && result?.success) {
          setBulkConflicts(result.data?.results || {});
        }
      } catch {
        if (!cancelled) setBulkConflicts({});
      } finally {
        if (!cancelled) setBulkChecking(false);
      }
    }, 250);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [showPaste, parsedBulkRows]);

  const focusQuickNext = (ref) => (event) => {
    if (event.key !== "Enter") return;
    event.preventDefault();
    ref.current?.focus();
  };

  const handleQuickAddSubmit = async (event) => {
    event?.preventDefault?.();
    if (!canQuickAdd) {
      if (!quickRow.phone.trim()) toast.error("Please enter a phone number");
      return;
    }
    try {
      setQuickSaving(true);
      const payload = {
        ...quickRow,
        source: quickRow.source.trim() || lastUsedMeta.source || "Outbound Call",
      };
      const response = await fetch(SummaryApi.callingSheetCreate.url, {
        method: SummaryApi.callingSheetCreate.method,
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const result = await response.json();
      if (!result.success) {
        toast.error(result.message || "Could not add row");
        return;
      }
      setLastUsedMeta({
        location: payload.location.trim() || lastUsedMeta.location,
        source: payload.source || lastUsedMeta.source || "Outbound Call",
        note: payload.note.trim() || lastUsedMeta.note,
      });
      setQuickRow(EMPTY_ROW);
      setQuickPhoneConflict(null);
      setQuickAltConflict(null);
      invalidatePortalResources(["callingSheet", "users"]);
      await fetchEntries();
      setTimeout(() => quickNameRef.current?.focus(), 0);
    } catch {
      toast.error("Failed to add row");
    } finally {
      setQuickSaving(false);
    }
  };

  const handleBulkImport = async () => {
    if (!parsedBulkRows.length || bulkSaving) return;
    try {
      setBulkSaving(true);
      const response = await fetch(SummaryApi.callingSheetBulkCreate.url, {
        method: SummaryApi.callingSheetBulkCreate.method,
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rows: parsedBulkRows }),
      });
      const result = await response.json();
      if (!result.success) {
        toast.error(result.message || "Bulk import failed");
        return;
      }
      const { createdCount = 0, skippedCount = 0 } = result.data || {};
      if (createdCount > 0) {
        toast.success(`${createdCount} added${skippedCount ? `, ${skippedCount} skipped` : ""}`);
        setBulkText("");
        setShowPaste(false);
        invalidatePortalResources(["callingSheet", "users"]);
        await fetchEntries();
      } else {
        toast.info("No new numbers added (all skipped or duplicates)");
      }
    } catch {
      toast.error("Bulk import failed");
    } finally {
      setBulkSaving(false);
    }
  };

  const saveCellEdit = async (entry, field, nextValue) => {
    if (savingCell) return;
    const trimmed = String(nextValue || "").trim();
    if (String(entry[field] || "").trim() === trimmed) {
      setEditingCell(null);
      return;
    }
    try {
      setSavingCell(true);
      const response = await fetch(`${SummaryApi.callingSheetUpdate.url}/${entry._id}`, {
        method: SummaryApi.callingSheetUpdate.method,
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ [field]: trimmed }),
      });
      const result = await response.json();
      if (!result.success) {
        toast.error(result.message || "Could not update cell");
        return;
      }
      setEditingCell(null);
      invalidatePortalResources(["callingSheet"]);
      await fetchEntries();
    } catch {
      toast.error("Update failed");
    } finally {
      setSavingCell(false);
    }
  };

  const startCallFlow = async (entry, { dialMobile = true } = {}) => {
    setShowQr(false);
    setCopiedPhone(false);
    setCallTarget(entry);

    if (dialMobile && isMobileBrowser()) {
      const telHref = toTelHref(entry.phone);
      if (telHref) {
        window.location.href = telHref;
      }
    }

    try {
      await fetch(`${SummaryApi.callingSheetUpdate.url}/${entry._id}`, {
        method: SummaryApi.callingSheetUpdate.method,
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "initiateCall" }),
      });
      invalidatePortalResources(["callingSheet"]);
      void fetchEntries();
    } catch {
      // Keep popup open
    }
  };

  const handleCallButtonClick = (entry) => {
    if (entry.callInitiatedAt) {
      setReclickEntry(entry);
      return;
    }
    void startCallFlow(entry, { dialMobile: true });
  };

  const handleSendToPhone = async () => {
    if (!callTarget || sendingToPhone) return;
    try {
      setSendingToPhone(true);
      const response = await fetch(`${SummaryApi.callingSheetUpdate.url}/${callTarget._id}`, {
        method: SummaryApi.callingSheetUpdate.method,
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "initiateCall", sendToPhone: true }),
      });
      const result = await response.json();
      if (result.success) {
        toast.success("Sent to your open Mobile Portal");
      } else {
        toast.error(result.message || "Could not send to phone");
      }
    } catch {
      toast.error("Could not send to phone");
    } finally {
      setSendingToPhone(false);
    }
  };

  const dismissPhoneHandoff = async (entry) => {
    if (!entry?._id) return;
    try {
      await fetch(`${SummaryApi.callingSheetUpdate.url}/${entry._id}`, {
        method: SummaryApi.callingSheetUpdate.method,
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "clearCallRequest" }),
      });
      invalidatePortalResources(["callingSheet"]);
      await fetchEntries();
    } catch {
      // Ignore
    }
  };

  const handleCopyPhone = async (phone) => {
    try {
      await navigator.clipboard.writeText(phone);
      setCopiedPhone(true);
      toast.success("Number copied");
      setTimeout(() => setCopiedPhone(false), 2000);
    } catch {
      toast.error("Could not copy number");
    }
  };

  const confirmDeleteEntry = async () => {
    if (!deleteTarget || deleting) return;
    try {
      setDeleting(true);
      const response = await fetch(`${SummaryApi.callingSheetDelete.url}/${deleteTarget._id}`, {
        method: SummaryApi.callingSheetDelete.method,
        credentials: "include",
      });
      const result = await response.json();
      if (!result.success) {
        toast.error(result.message || "Could not remove row");
        return;
      }
      toast.success("Removed from Calling Sheet");
      const removedId = deleteTarget._id;
      setDeleteTarget(null);
      if (callTarget?._id === removedId) setCallTarget(null);
      invalidatePortalResources(["callingSheet", "users"]);
      await fetchEntries();
    } catch {
      toast.error("Could not remove row");
    } finally {
      setDeleting(false);
    }
  };

  const renderEditableCell = (entry, field, placeholder = "—") => {
    const isEditing = editingCell?.id === entry._id && editingCell?.field === field;
    const isPhoneField = field === "phone" || field === "altPhone";
    if (isEditing) {
      return (
        <input
          type={isPhoneField ? "tel" : "text"}
          inputMode={isPhoneField ? "numeric" : "text"}
          maxLength={isPhoneField ? 10 : undefined}
          autoFocus
          value={editingCell.value}
          onChange={(e) => {
            const val = isPhoneField ? sanitizePhone10(e.target.value) : e.target.value;
            setEditingCell((prev) => ({ ...prev, value: val }));
          }}
          onBlur={() => void saveCellEdit(entry, field, editingCell.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              void saveCellEdit(entry, field, editingCell.value);
            } else if (e.key === "Escape") {
              setEditingCell(null);
            }
          }}
          className={excelInputClass}
        />
      );
    }

    return (
      <button
        type="button"
        onClick={() => setEditingCell({ id: entry._id, field, value: entry[field] || "" })}
        title="Click to edit"
        className="w-full px-2.5 py-2 text-left text-xs text-[var(--text-primary)] transition hover:bg-[var(--glass-bg-hover)] sm:text-sm"
      >
        {entry[field] ? (
          <span className="line-clamp-2 break-words">{entry[field]}</span>
        ) : (
          <span className="text-[var(--text-muted)]">{placeholder}</span>
        )}
      </button>
    );
  };

  const callHelperSlot = callTarget ? (
    <div className="rounded-2xl border border-[var(--glass-border-strong)] bg-[var(--glass-bg-subtle)] p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">Call Helper</p>
          <p className="text-sm font-bold text-[var(--text-primary)]">
            {callTarget.phone}
            {callTarget.altPhone ? <span className="ml-2 text-xs font-normal text-[var(--text-secondary)]">Alt: {callTarget.altPhone}</span> : null}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {isMobileBrowser() ? (
            <a
              href={toTelHref(callTarget.phone)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-700"
            >
              <Phone size={13} />
              Dial Now
            </a>
          ) : (
            <GlassButton size="sm" onClick={handleSendToPhone} disabled={sendingToPhone}>
              <Smartphone size={13} />
              {sendingToPhone ? "Sending..." : "Send to Phone"}
            </GlassButton>
          )}
          <GlassButton size="sm" onClick={() => setShowQr((v) => !v)}>
            <QrCode size={13} />
            QR
          </GlassButton>
          <GlassButton size="sm" onClick={() => void handleCopyPhone(callTarget.phone)}>
            {copiedPhone ? <Check size={13} /> : <Copy size={13} />}
            {copiedPhone ? "Copied" : "Copy"}
          </GlassButton>
          {whatsappChatHref(callTarget.phone) ? (
            <a
              href={whatsappChatHref(callTarget.phone)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--glass-border-strong)] bg-[var(--glass-bg)] px-2.5 py-1.5 text-xs font-semibold text-[var(--text-primary)] transition hover:bg-[var(--glass-bg-hover)]"
            >
              <MessageCircle size={13} className="text-emerald-400" />
              WhatsApp
            </a>
          ) : null}
        </div>
      </div>

      {showQr ? (
        <div className="mt-3 flex items-center gap-3 rounded-xl border border-[var(--glass-border)] bg-white p-3 text-slate-900">
          <QRCodeSVG value={toTelHref(callTarget.phone)} size={84} />
          <div className="text-xs">
            <p className="font-bold">Scan with Phone Camera</p>
            <p className="mt-0.5 text-slate-600">Opens your mobile dialer directly with {callTarget.phone}.</p>
          </div>
        </div>
      ) : null}
    </div>
  ) : null;

  const hasChildDialog = Boolean(callTarget || reclickEntry || deleteTarget);

  if (!open) return null;

  return (
    <>
      <Modal
        open
        onClose={() => {
          if (!hasChildDialog) onClose?.();
        }}
        closeOnBackdrop={!hasChildDialog}
        eyebrow="CALLING SHEET"
        title="Calling Sheet"
        size="xl"
        className="!max-w-6xl"
      >
        <div className="space-y-4 pb-2">
          {/* Toolbar: Search + Pending Count + Paste Excel + Refresh */}
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="relative min-w-[200px] flex-1">
              <Search className="absolute left-3.5 top-2.5 text-[var(--text-muted)]" size={16} />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search by name, business, phone, city, or note"
                className="w-full rounded-2xl border border-[var(--glass-border)] bg-[var(--glass-bg)] py-2 pl-9 pr-4 text-sm text-[var(--text-primary)] outline-none transition placeholder:text-[var(--text-muted)] focus:border-[var(--glass-border-strong)]"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="neutral" size="sm">
                {entries.length} Pending
              </Badge>
              <GlassButton
                size="sm"
                variant={showPaste ? "primary" : "default"}
                onClick={() => setShowPaste((v) => !v)}
              >
                <FileSpreadsheet size={14} />
                {showPaste ? "Close Paste" : "Paste Excel"}
              </GlassButton>
              <GlassButton size="sm" onClick={handleRefresh} disabled={loading || refreshing}>
                <RefreshCw size={14} className={refreshing ? "animate-spin" : ""} />
                Refresh
              </GlassButton>
            </div>
          </div>

          {phoneHandoffEntry ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-500/40 bg-emerald-500/15 px-4 py-3 text-sm">
              <div className="flex items-center gap-2.5">
                <PhoneCall size={18} className="shrink-0 text-emerald-400" />
                <div>
                  <p className="font-bold text-[var(--text-primary)]">
                    Call Request: {phoneHandoffEntry.name || phoneHandoffEntry.businessName || phoneHandoffEntry.phone}
                  </p>
                  <p className="text-xs text-[var(--text-secondary)]">{phoneHandoffEntry.phone}</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={toTelHref(phoneHandoffEntry.phone)}
                  onClick={() => {
                    void dismissPhoneHandoff(phoneHandoffEntry);
                    setCallTarget(phoneHandoffEntry);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-emerald-700"
                >
                  <Phone size={14} />
                  Call Now
                </a>
                <GlassButton size="sm" onClick={() => void dismissPhoneHandoff(phoneHandoffEntry)}>
                  Dismiss
                </GlassButton>
              </div>
            </div>
          ) : null}

          {error ? (
            <p role="status" className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2 text-xs text-red-400">
              {error}
            </p>
          ) : null}

          {/* Collapsible Paste Excel Panel */}
          {showPaste ? (
            <div className="space-y-3 rounded-2xl border border-[var(--glass-border-strong)] bg-[var(--glass-bg-subtle)] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-[var(--text-secondary)]">
                  Paste rows from Excel (<strong>Client Name, Business, Phone, Alt Phone, City, Source, Note</strong>) or one phone number per line. Duplicates are automatically skipped.
                </p>
                <div className="flex items-center gap-2">
                  <div className="w-40">
                    <KeyboardSelect
                      value={bulkSource}
                      onChange={setBulkSource}
                      options={leadSourceOptions.map((option) => ({ value: option, label: option }))}
                      className="!py-1.5 !rounded-xl !text-xs"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowPaste(false)}
                    aria-label="Close paste panel"
                    className="rounded-full p-1 text-[var(--text-muted)] hover:bg-[var(--glass-bg-hover)] hover:text-[var(--text-primary)]"
                  >
                    <X size={16} />
                  </button>
                </div>
              </div>

              <textarea
                rows={4}
                value={bulkText}
                onChange={(e) => setBulkText(e.target.value)}
                placeholder={"Rahul Sharma\tABC Traders\t9876543210\t\tDelhi\tOutbound Call\tGoogle Maps\n9811122233"}
                className="w-full rounded-2xl border border-[var(--glass-border)] bg-[var(--glass-bg)] p-3 font-mono text-xs text-[var(--text-primary)] outline-none transition placeholder:text-[var(--text-muted)] focus:border-[var(--glass-border-strong)]"
              />

              {parsedBulkRows.length > 0 ? (
                <div className="rounded-xl border border-[var(--glass-border)] bg-[var(--glass-bg)] p-2.5">
                  <div className="mb-1.5 flex items-center justify-between text-xs">
                    <span className="font-semibold text-[var(--text-primary)]">
                      Preview: {parsedBulkRows.length} row{parsedBulkRows.length === 1 ? "" : "s"}
                    </span>
                    {bulkChecking ? <span className="text-[var(--text-muted)]">Checking duplicates...</span> : null}
                  </div>
                  <div className="max-h-32 space-y-1 overflow-y-auto pr-1 text-xs">
                    {parsedBulkRows.slice(0, 50).map((row, idx) => {
                      const conflict = bulkConflicts[row.phone] || (row.altPhone ? bulkConflicts[row.altPhone] : null);
                      return (
                        <div
                          key={`${row.phone}-${idx}`}
                          className={`flex items-center justify-between gap-2 rounded-lg border px-2 py-1 ${
                            conflict
                              ? "border-red-500/40 bg-red-500/10 text-red-300"
                              : "border-[var(--glass-border)] bg-[var(--glass-bg-subtle)] text-[var(--text-primary)]"
                          }`}
                        >
                          <span className="truncate">
                            <strong>{row.phone || "No phone"}</strong>
                            {row.name ? ` · ${row.name}` : ""}
                            {row.location ? ` · ${row.location}` : ""}
                          </span>
                          {conflict ? (
                            <span className="inline-flex shrink-0 items-center gap-1 font-medium text-red-400">
                              <AlertCircle size={12} />
                              Duplicate ({conflict.label}: {conflict.name})
                            </span>
                          ) : (
                            <span className="inline-flex shrink-0 items-center gap-1 text-emerald-400">
                              <CheckCircle2 size={12} />
                              Ready
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : null}

              <div className="flex justify-end gap-2">
                <GlassButton size="sm" onClick={() => setShowPaste(false)} disabled={bulkSaving}>
                  Cancel
                </GlassButton>
                <GlassButton
                  variant="primary"
                  size="sm"
                  onClick={handleBulkImport}
                  disabled={!parsedBulkRows.length || bulkSaving}
                  className="disabled:opacity-50"
                >
                  {bulkSaving ? "Importing..." : `Import ${parsedBulkRows.length || ""} Rows`}
                </GlassButton>
              </div>
            </div>
          ) : null}

          {/* Laptop / Desktop Excel-Style Grid */}
          <div className="hidden overflow-x-auto rounded-xl border border-[var(--glass-border-strong)] lg:block">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="bg-[var(--glass-bg-subtle)] text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                  <th className="w-10 border-b border-r border-[var(--glass-border)] px-2.5 py-2 text-center">#</th>
                  <th className="min-w-[120px] border-b border-r border-[var(--glass-border)] px-2.5 py-2">Client Name</th>
                  <th className="min-w-[120px] border-b border-r border-[var(--glass-border)] px-2.5 py-2">Business Name</th>
                  <th className="min-w-[140px] border-b border-r border-[var(--glass-border)] px-2.5 py-2">Phone Number *</th>
                  <th className="min-w-[130px] border-b border-r border-[var(--glass-border)] px-2.5 py-2">Alt Number</th>
                  <th className="min-w-[105px] border-b border-r border-[var(--glass-border)] px-2.5 py-2">City</th>
                  <th className="min-w-[120px] border-b border-r border-[var(--glass-border)] px-2.5 py-2">Source</th>
                  <th className="min-w-[200px] border-b border-r border-[var(--glass-border)] px-2.5 py-2">Note</th>
                  <th className="w-32 border-b border-[var(--glass-border)] px-2.5 py-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {/* Inline Quick Add Row (Excel Grid) */}
                <tr className="bg-[var(--glass-bg-subtle)]/60 align-top">
                  <td className="border-b border-r border-[var(--glass-border)] px-2.5 py-2 text-center text-xs font-bold text-[var(--text-muted)]">+</td>
                  <td className="border-b border-r border-[var(--glass-border)] p-0">
                    <input
                      ref={quickNameRef}
                      type="text"
                      value={quickRow.name}
                      onChange={(e) => setQuickRow((prev) => ({ ...prev, name: e.target.value }))}
                      onKeyDown={focusQuickNext(quickBusinessRef)}
                      placeholder="Client name"
                      className={excelInputClass}
                    />
                  </td>
                  <td className="border-b border-r border-[var(--glass-border)] p-0">
                    <input
                      ref={quickBusinessRef}
                      type="text"
                      value={quickRow.businessName}
                      onChange={(e) => setQuickRow((prev) => ({ ...prev, businessName: e.target.value }))}
                      onKeyDown={focusQuickNext(quickPhoneRef)}
                      placeholder="Business"
                      className={excelInputClass}
                    />
                  </td>
                  <td className="border-b border-r border-[var(--glass-border)] p-0">
                    <CallingPhoneField
                      ref={quickPhoneRef}
                      excel
                      value={quickRow.phone}
                      onChange={(val) => setQuickRow((prev) => ({ ...prev, phone: val }))}
                      onConflictChange={setQuickPhoneConflict}
                      onKeyDown={focusQuickNext(quickAltRef)}
                      placeholder="10-digit phone"
                      returnTo={returnTo}
                    />
                  </td>
                  <td className="border-b border-r border-[var(--glass-border)] p-0">
                    <CallingPhoneField
                      ref={quickAltRef}
                      excel
                      value={quickRow.altPhone}
                      onChange={(val) => setQuickRow((prev) => ({ ...prev, altPhone: val }))}
                      onConflictChange={setQuickAltConflict}
                      onKeyDown={focusQuickNext(quickCityRef)}
                      placeholder="Optional alt"
                      returnTo={returnTo}
                    />
                    {quickSameNumber ? (
                      <p className="px-2 pb-1 text-[11px] font-medium text-red-400">Same as main phone</p>
                    ) : null}
                  </td>
                  <td className="border-b border-r border-[var(--glass-border)] p-0">
                    <GhostCellInput
                      inputRef={quickCityRef}
                      value={quickRow.location}
                      suggestion={lastUsedMeta.location}
                      onChange={(val) => setQuickRow((prev) => ({ ...prev, location: val }))}
                      onEnter={() => quickSourceRef.current?.focus()}
                      placeholder="City"
                      className={excelInputClass}
                    />
                  </td>
                  <td className="border-b border-r border-[var(--glass-border)] p-0">
                    <GhostCellInput
                      inputRef={quickSourceRef}
                      value={quickRow.source}
                      suggestion={lastUsedMeta.source}
                      onChange={(val) => setQuickRow((prev) => ({ ...prev, source: val }))}
                      onEnter={() => quickNoteRef.current?.focus()}
                      placeholder="Outbound Call"
                      className={excelInputClass}
                    />
                  </td>
                  <td className="border-b border-r border-[var(--glass-border)] p-0">
                    <GhostCellInput
                      inputRef={quickNoteRef}
                      value={quickRow.note}
                      suggestion={lastUsedMeta.note}
                      onChange={(val) => setQuickRow((prev) => ({ ...prev, note: val }))}
                      onEnter={() => void handleQuickAddSubmit()}
                      placeholder="Note (Enter to add)"
                      className={excelInputClass}
                    />
                  </td>
                  <td className="border-b border-[var(--glass-border)] px-2 py-1 text-right align-middle">
                    <GlassButton
                      variant="primary"
                      size="sm"
                      onClick={() => void handleQuickAddSubmit()}
                      disabled={!canQuickAdd}
                      className="w-full justify-center disabled:opacity-50"
                    >
                      <Plus size={14} />
                      {quickSaving ? "Adding..." : "Add"}
                    </GlassButton>
                  </td>
                </tr>

                {loading && entries.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="py-10 text-center">
                      <Spinner />
                    </td>
                  </tr>
                ) : filteredEntries.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="py-10 text-center text-sm text-[var(--text-muted)]">
                      {searchTerm ? "No matching rows found." : "No pending numbers yet. Type above or use Paste Excel."}
                    </td>
                  </tr>
                ) : (
                  filteredEntries.map((entry, idx) => (
                    <tr key={entry._id} className="transition hover:bg-[var(--glass-bg-hover)]/40">
                      <td className="border-b border-r border-[var(--glass-border)] px-2.5 py-2 text-center text-xs font-semibold text-[var(--text-muted)]">{idx + 1}</td>
                      <td className="border-b border-r border-[var(--glass-border)] p-0">{renderEditableCell(entry, "name", "Add name")}</td>
                      <td className="border-b border-r border-[var(--glass-border)] p-0">{renderEditableCell(entry, "businessName", "—")}</td>
                      <td className="border-b border-r border-[var(--glass-border)] p-0 font-semibold text-[var(--text-primary)]">{renderEditableCell(entry, "phone")}</td>
                      <td className="border-b border-r border-[var(--glass-border)] p-0">{renderEditableCell(entry, "altPhone", "—")}</td>
                      <td className="border-b border-r border-[var(--glass-border)] p-0">{renderEditableCell(entry, "location", "—")}</td>
                      <td className="border-b border-r border-[var(--glass-border)] p-0">{renderEditableCell(entry, "source", "Outbound Call")}</td>
                      <td className="border-b border-r border-[var(--glass-border)] p-0">{renderEditableCell(entry, "note", "—")}</td>
                      <td className="border-b border-[var(--glass-border)] px-2 py-1 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <GlassButton
                            variant={entry.callInitiatedAt ? "default" : "primary"}
                            size="sm"
                            onClick={() => handleCallButtonClick(entry)}
                          >
                            <PhoneCall size={13} />
                            {entry.callInitiatedAt ? "Initiated" : "Call"}
                          </GlassButton>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(entry)}
                            title="Remove from sheet"
                            aria-label="Remove from sheet"
                            className="rounded-xl p-1.5 text-[var(--text-muted)] transition hover:bg-red-500/15 hover:text-red-400"
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Mobile Quick Add + Clean Call Cards */}
          <div className="space-y-3 lg:hidden">
            <form
              onSubmit={handleQuickAddSubmit}
              className="space-y-2.5 rounded-2xl border border-[var(--glass-border-strong)] bg-[var(--glass-bg-subtle)] p-3.5"
            >
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={quickRow.name}
                  onChange={(e) => setQuickRow((prev) => ({ ...prev, name: e.target.value }))}
                  placeholder="Client Name"
                  className={cellInputClass}
                />
                <input
                  type="text"
                  value={quickRow.businessName}
                  onChange={(e) => setQuickRow((prev) => ({ ...prev, businessName: e.target.value }))}
                  placeholder="Business Name"
                  className={cellInputClass}
                />
              </div>

              <CallingPhoneField
                compact
                value={quickRow.phone}
                onChange={(val) => setQuickRow((prev) => ({ ...prev, phone: val }))}
                onConflictChange={setQuickPhoneConflict}
                placeholder="Phone Number *"
                returnTo={returnTo}
              />

              <div className="grid grid-cols-2 gap-2">
                <CallingPhoneField
                  compact
                  value={quickRow.altPhone}
                  onChange={(val) => setQuickRow((prev) => ({ ...prev, altPhone: val }))}
                  onConflictChange={setQuickAltConflict}
                  placeholder="Alt Number (Opt)"
                  returnTo={returnTo}
                />
                <input
                  type="text"
                  value={quickRow.location}
                  onChange={(e) => setQuickRow((prev) => ({ ...prev, location: e.target.value }))}
                  placeholder="Location (City)"
                  className={cellInputClass}
                />
              </div>
              {quickSameNumber ? (
                <p className="text-[11px] font-medium text-red-400">Alternate number cannot match main phone.</p>
              ) : null}

              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={quickRow.source}
                  onChange={(e) => setQuickRow((prev) => ({ ...prev, source: e.target.value }))}
                  placeholder="Outbound Call"
                  className={cellInputClass}
                />
                <input
                  type="text"
                  value={quickRow.note}
                  onChange={(e) => setQuickRow((prev) => ({ ...prev, note: e.target.value }))}
                  placeholder="Note"
                  className={cellInputClass}
                />
              </div>

              <GlassButton
                variant="primary"
                size="sm"
                type="submit"
                disabled={!canQuickAdd}
                className="w-full justify-center disabled:opacity-50"
              >
                <Plus size={14} />
                {quickSaving ? "Adding..." : "Add to Calling Sheet"}
              </GlassButton>
            </form>

            {loading && entries.length === 0 ? (
              <div className="py-8 text-center">
                <Spinner />
              </div>
            ) : filteredEntries.length === 0 ? (
              <div className="py-8 text-center text-sm text-[var(--text-muted)]">
                {searchTerm ? "No matching rows found." : "No pending numbers yet."}
              </div>
            ) : (
              filteredEntries.map((entry, idx) => (
                <div
                  key={entry._id}
                  className="rounded-2xl border border-[var(--glass-border)] bg-[var(--glass-bg-subtle)] p-3.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-[var(--text-primary)]">
                        {idx + 1}. {entry.name || entry.businessName || entry.phone}
                      </p>
                      {entry.name && entry.businessName ? (
                        <p className="truncate text-xs text-[var(--text-secondary)]">{entry.businessName}</p>
                      ) : null}
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      {entry.callInitiatedAt ? (
                        <Badge tone="pending" size="sm">Initiated</Badge>
                      ) : null}
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(entry)}
                        aria-label="Remove row"
                        className="rounded-xl p-1.5 text-[var(--text-muted)] transition hover:bg-red-500/15 hover:text-red-400"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </div>

                  <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-[var(--text-secondary)]">
                    <span className="font-semibold text-[var(--text-primary)]">{entry.phone}</span>
                    {entry.altPhone ? <span>· Alt: {entry.altPhone}</span> : null}
                    {entry.location ? (
                      <span className="inline-flex items-center gap-1">
                        · <MapPin size={11} /> {entry.location}
                      </span>
                    ) : null}
                    {entry.source ? <Badge tone="neutral" size="sm">{entry.source}</Badge> : null}
                  </div>

                  {entry.note ? (
                    <p className="mt-2 rounded-xl bg-[var(--glass-bg)] px-3 py-1.5 text-xs text-[var(--text-secondary)]">
                      {entry.note}
                    </p>
                  ) : null}

                  <div className="mt-3">
                    <GlassButton
                      variant={entry.callInitiatedAt ? "default" : "primary"}
                      size="md"
                      onClick={() => handleCallButtonClick(entry)}
                      className="w-full justify-center"
                    >
                      <PhoneCall size={15} />
                      {entry.callInitiatedAt ? "Call Initiated · Continue" : "Call"}
                    </GlassButton>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </Modal>

      <CreateLeadModal
        open={Boolean(callTarget)}
        callingEntryId={callTarget?._id || null}
        title="Call -> Create Lead"
        submitLabel="Add Lead & Remove"
        initialValues={callTarget ? {
          name: callTarget.name || "",
          businessName: callTarget.businessName || "",
          phone: callTarget.phone || "",
          altPhone: callTarget.altPhone || "",
          email: "",
          source: callTarget.source || "Outbound Call",
          notes: buildLeadNotesFromRow(callTarget),
        } : null}
        headerSlot={callHelperSlot}
        secondaryAction={callTarget ? (
          <GlassButton
            size="md"
            onClick={() => setDeleteTarget(callTarget)}
            className="text-red-400 hover:bg-red-500/15"
          >
            <Trash2 size={15} />
            Remove Only
          </GlassButton>
        ) : null}
        onClose={() => setCallTarget(null)}
        onCreated={async (createdLead) => {
          invalidatePortalResources(["callingSheet", "leads", "users"]);
          await fetchEntries();
          await onLeadCreated?.(createdLead);
        }}
      />

      <Modal
        open={Boolean(reclickEntry)}
        onClose={() => setReclickEntry(null)}
        title="Call already initiated"
        size="sm"
        footer={(
          <div className="flex flex-col gap-2 sm:flex-row">
            <GlassButton
              size="md"
              onClick={() => {
                const target = reclickEntry;
                setReclickEntry(null);
                void startCallFlow(target, { dialMobile: true });
              }}
              className="flex-1 justify-center"
            >
              <PhoneCall size={15} />
              Initiate Call Again
            </GlassButton>
            <GlassButton
              variant="primary"
              size="md"
              onClick={() => {
                const target = reclickEntry;
                setReclickEntry(null);
                setShowQr(false);
                setCopiedPhone(false);
                setCallTarget(target);
              }}
              className="flex-1 justify-center"
            >
              Open Create Lead
            </GlassButton>
          </div>
        )}
      >
        <p className="text-sm text-[var(--text-secondary)]">
          You already initiated a call for{" "}
          <strong className="text-[var(--text-primary)]">
            {reclickEntry?.name || reclickEntry?.businessName || reclickEntry?.phone}
          </strong>
          . Would you like to open the Create Lead form or initiate the call again?
        </p>
      </Modal>

      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => !deleting && setDeleteTarget(null)}
        title="Remove from Calling Sheet?"
        size="sm"
        footer={(
          <div className="flex gap-3">
            <GlassButton size="md" onClick={() => setDeleteTarget(null)} disabled={deleting} className="flex-1">
              Cancel
            </GlassButton>
            <GlassButton
              size="md"
              onClick={() => void confirmDeleteEntry()}
              disabled={deleting}
              className="flex-1 border-transparent bg-red-600 text-white hover:bg-red-700 disabled:opacity-60"
            >
              {deleting ? <Spinner /> : <Trash2 size={15} />}
              {deleting ? "Removing..." : "Remove"}
            </GlassButton>
          </div>
        )}
      >
        <p className="text-sm text-[var(--text-secondary)]">
          <strong className="text-[var(--text-primary)]">
            {deleteTarget?.name || deleteTarget?.businessName || deleteTarget?.phone}
          </strong>{" "}
          will be permanently removed from the Calling Sheet without creating a Lead.
        </p>
      </Modal>
    </>
  );
};

export default CallingSheetModal;
