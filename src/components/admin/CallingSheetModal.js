import React, { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { QRCodeSVG } from "qrcode.react";
import {
  Check,
  Copy,
  MapPin,
  MessageCircle,
  Pencil,
  Phone,
  PhoneCall,
  Plus,
  QrCode,
  RefreshCw,
  Save,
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
import { whatsappChatHref } from "../../helpers/whatsappChat";
import { matchesSearch } from "../../helpers/searchText";
import { normalizeLeadPhone10, validateLeadPhone10 } from "../../helpers/leadPhone";
import CallingPhoneField, { normalizeClientPhoneDigits } from "./CallingPhoneField";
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

const EDITABLE_FIELDS = ["name", "businessName", "phone", "altPhone", "location", "source", "note"];
const CALL_INITIATED_TTL_MS = 60 * 60 * 1000;
const isRowInitiated = (entry) => Boolean(
  entry?.callInitiatedAt && (Date.now() - new Date(entry.callInitiatedAt).getTime()) < CALL_INITIATED_TTL_MS
);

/**
 * Single SSOT validation helper shared by both Add Row and Inline Row Edit.
 */
function validateCallingRow({
  phone,
  altPhone,
  phoneConflict = null,
  altConflict = null,
  checkPhone = true,
  checkAlt = true,
}) {
  if (checkPhone) {
    const phoneErr = validateLeadPhone10(phone, "Phone number", true);
    if (phoneErr) return { field: "phone", message: phoneErr };
  }
  if (checkAlt && String(altPhone || "").trim()) {
    const altErr = validateLeadPhone10(altPhone, "Alternate number", false);
    if (altErr) return { field: "altPhone", message: altErr };
  }
  const p1 = normalizeClientPhoneDigits(phone);
  const p2 = normalizeClientPhoneDigits(altPhone);
  if (p1 && p2 && p1 === p2) {
    return { field: "altPhone", message: "Alternate number cannot match main phone" };
  }
  if (phoneConflict) {
    return { field: "phone", message: `Already in ${phoneConflict.label}: ${phoneConflict.name}` };
  }
  if (altConflict) {
    return { field: "altPhone", message: `Alternate number already in ${altConflict.label}: ${altConflict.name}` };
  }
  return null;
}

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

const buildLeadNotesFromRow = (row) => (row?.note?.trim() ? row.note.trim() : "");

const cellInputClass =
  "w-full rounded-xl border border-[var(--glass-border)] bg-[var(--glass-bg)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] outline-none transition placeholder:text-[var(--text-muted)] focus:border-[var(--glass-border-strong)] focus:bg-[var(--glass-bg-strong)] sm:text-sm";

const excelInputClass =
  "w-full rounded-none border-0 bg-transparent px-2.5 py-2 text-xs text-[var(--text-primary)] outline-none transition placeholder:text-[var(--text-muted)] focus:bg-[var(--glass-bg-strong)] focus:ring-2 focus:ring-inset focus:ring-[var(--nav-active-bg)] sm:text-sm";

/**
 * Shared SSOT 7-field mobile form reused by both Mobile Quick Add and Mobile Card Edit.
 */
const CallingMobileRowFields = ({
  values,
  onFieldChange,
  onPhoneConflictChange,
  onAltConflictChange,
  excludeEntryId = null,
  returnTo,
}) => {
  const p1 = normalizeClientPhoneDigits(values.phone);
  const p2 = normalizeClientPhoneDigits(values.altPhone);
  const sameNumber = Boolean(p1 && p2 && p1 === p2);

  return (
    <div className="space-y-2">
      <div className="grid grid-cols-2 gap-2">
        <input
          type="text"
          value={values.name}
          onChange={(e) => onFieldChange("name", e.target.value)}
          placeholder="Client Name"
          className={cellInputClass}
        />
        <input
          type="text"
          value={values.businessName}
          onChange={(e) => onFieldChange("businessName", e.target.value)}
          placeholder="Business Name"
          className={cellInputClass}
        />
      </div>

      <CallingPhoneField
        compact
        value={values.phone}
        onChange={(val) => onFieldChange("phone", val)}
        onConflictChange={onPhoneConflictChange}
        excludeEntryId={excludeEntryId}
        initialTouched={Boolean(excludeEntryId && values.phone)}
        placeholder="Phone Number *"
        returnTo={returnTo}
      />

      <div className="grid grid-cols-2 gap-2">
        <CallingPhoneField
          compact
          fieldLabel="Alternate number"
          value={values.altPhone}
          onChange={(val) => onFieldChange("altPhone", val)}
          onConflictChange={onAltConflictChange}
          excludeEntryId={excludeEntryId}
          initialTouched={Boolean(excludeEntryId && values.altPhone)}
          placeholder="Alt Number (Opt)"
          returnTo={returnTo}
        />
        <input
          type="text"
          value={values.location}
          onChange={(e) => onFieldChange("location", e.target.value)}
          placeholder="Location (City)"
          className={cellInputClass}
        />
      </div>
      {sameNumber ? (
        <p className="text-[11px] font-medium text-red-400">Alternate number cannot match main phone.</p>
      ) : null}

      <div className="grid grid-cols-2 gap-2">
        <input
          type="text"
          value={values.source}
          onChange={(e) => onFieldChange("source", e.target.value)}
          placeholder="Outbound Call"
          className={cellInputClass}
        />
        <input
          type="text"
          value={values.note}
          onChange={(e) => onFieldChange("note", e.target.value)}
          placeholder="Note"
          className={cellInputClass}
        />
      </div>
    </div>
  );
};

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

  // Open-edit state: per-row drafts + active focused cell + Save button per modified row
  const [activeCell, setActiveCell] = useState(null);
  const [rowDrafts, setRowDrafts] = useState({});
  const [rowConflicts, setRowConflicts] = useState({});
  const [savingRowId, setSavingRowId] = useState(null);
  const [mobileEditingId, setMobileEditingId] = useState(null);

  // Batch selection & double-confirmed batch delete
  const [selectedIds, setSelectedIds] = useState([]);
  const [bulkDeleteStep, setBulkDeleteStep] = useState(0);
  const [bulkDeleting, setBulkDeleting] = useState(false);
  const selectAllRef = useRef(null);

  // Child popups (Call -> Create Lead, Delete confirmation)
  const [callTarget, setCallTarget] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const callOutcomeRef = useRef("");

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
      const validSet = new Set(list.map((item) => item._id));
      setSelectedIds((prev) => prev.filter((id) => validSet.has(id)));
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
    setSelectedIds([]);
    setBulkDeleteStep(0);
    setActiveCell(null);
    setRowDrafts({});
    setRowConflicts({});
    setMobileEditingId(null);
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
    !validateCallingRow({
      phone: quickRow.phone,
      altPhone: quickRow.altPhone,
      phoneConflict: quickPhoneConflict,
      altConflict: quickAltConflict,
    })
    && !quickSaving
  );

  const selectedIdSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const visibleSelectedCount = useMemo(
    () => filteredEntries.filter((entry) => selectedIdSet.has(entry._id)).length,
    [filteredEntries, selectedIdSet]
  );
  const allVisibleSelected = filteredEntries.length > 0 && visibleSelectedCount === filteredEntries.length;

  useEffect(() => {
    if (!selectAllRef.current) return;
    selectAllRef.current.indeterminate = visibleSelectedCount > 0 && !allVisibleSelected;
  }, [visibleSelectedCount, allVisibleSelected]);

  const toggleSelectAllVisible = () => {
    const visibleIds = filteredEntries.map((entry) => entry._id);
    if (allVisibleSelected) {
      const visibleSet = new Set(visibleIds);
      setSelectedIds((prev) => prev.filter((id) => !visibleSet.has(id)));
    } else {
      setSelectedIds((prev) => [...new Set([...prev, ...visibleIds])]);
    }
  };

  const toggleRowSelection = (entryId) => {
    setSelectedIds((prev) => (prev.includes(entryId) ? prev.filter((id) => id !== entryId) : [...prev, entryId]));
  };

  const focusQuickNext = (ref) => (event) => {
    if (event.key !== "Enter") return;
    event.preventDefault();
    ref.current?.focus();
  };

  const handleQuickAddSubmit = async (event) => {
    event?.preventDefault?.();
    const validationErr = validateCallingRow({
      phone: quickRow.phone,
      altPhone: quickRow.altPhone,
      phoneConflict: quickPhoneConflict,
      altConflict: quickAltConflict,
    });
    if (validationErr) {
      toast.error(validationErr.message);
      if (validationErr.field === "phone") quickPhoneRef.current?.focus();
      else quickAltRef.current?.focus();
      return;
    }
    if (quickSaving) return;

    try {
      setQuickSaving(true);
      const payload = {
        ...quickRow,
        phone: normalizeLeadPhone10(quickRow.phone),
        altPhone: quickRow.altPhone.trim() ? normalizeLeadPhone10(quickRow.altPhone) : "",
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

  const getRowDraftValue = (entry, field) => {
    const draft = rowDrafts[entry._id];
    if (draft && draft[field] !== undefined) return draft[field];
    return entry[field] || "";
  };

  const getRowChanges = (entry) => {
    const draft = rowDrafts[entry._id];
    if (!draft) return { payload: {}, hasChanges: false };
    const payload = {};
    for (const field of EDITABLE_FIELDS) {
      if (draft[field] === undefined) continue;
      const nextTrimmed = String(draft[field] || "").trim();
      const prevTrimmed = String(entry[field] || "").trim();
      if (nextTrimmed !== prevTrimmed) {
        payload[field] = nextTrimmed;
      }
    }
    return { payload, hasChanges: Object.keys(payload).length > 0 };
  };

  const setRowDraftField = (entryId, field, rawVal) => {
    const isPhone = field === "phone" || field === "altPhone";
    const val = isPhone ? normalizeLeadPhone10(rawVal) : rawVal;
    setRowDrafts((prev) => ({
      ...prev,
      [entryId]: {
        ...(prev[entryId] || {}),
        [field]: val,
      },
    }));
  };

  const setRowConflict = (entryId, field, conflict) => {
    setRowConflicts((prev) => ({
      ...prev,
      [entryId]: {
        ...(prev[entryId] || {}),
        [field]: conflict || null,
      },
    }));
  };

  const discardRowDraft = (entryId) => {
    setRowDrafts((prev) => {
      if (!prev[entryId]) return prev;
      const next = { ...prev };
      delete next[entryId];
      return next;
    });
    setRowConflicts((prev) => {
      if (!prev[entryId]) return prev;
      const next = { ...prev };
      delete next[entryId];
      return next;
    });
    setActiveCell((prev) => (prev?.id === entryId ? null : prev));
    setMobileEditingId((prev) => (prev === entryId ? null : prev));
  };

  const saveRowEdits = async (entry) => {
    if (savingRowId === entry._id) return;
    const { payload, hasChanges } = getRowChanges(entry);
    if (!hasChanges) {
      discardRowDraft(entry._id);
      return;
    }

    const rowConflict = rowConflicts[entry._id] || {};
    const validationErr = validateCallingRow({
      phone: payload.phone !== undefined ? payload.phone : entry.phone,
      altPhone: payload.altPhone !== undefined ? payload.altPhone : entry.altPhone,
      phoneConflict: payload.phone !== undefined ? rowConflict.phone : null,
      altConflict: payload.altPhone !== undefined ? rowConflict.altPhone : null,
      checkPhone: payload.phone !== undefined,
      checkAlt: payload.altPhone !== undefined && payload.altPhone !== "",
    });
    if (validationErr) {
      toast.error(validationErr.message);
      return;
    }

    try {
      setSavingRowId(entry._id);
      const response = await fetch(`${SummaryApi.callingSheetUpdate.url}/${entry._id}`, {
        method: SummaryApi.callingSheetUpdate.method,
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const result = await response.json();
      if (!result.success) {
        toast.error(result.message || "Could not update row");
        return;
      }
      toast.success("Row saved");
      discardRowDraft(entry._id);
      invalidatePortalResources(["callingSheet"]);
      await fetchEntries();
    } catch {
      toast.error("Could not update row");
    } finally {
      setSavingRowId(null);
    }
  };

  const startCallFlow = async (entry) => {
    callOutcomeRef.current = "";
    setShowQr(false);
    setCopiedPhone(false);
    setCallTarget(entry);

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
    void startCallFlow(entry);
  };

  const clearCallInitiated = async (entryId) => {
    if (!entryId) return;
    try {
      await fetch(`${SummaryApi.callingSheetUpdate.url}/${entryId}`, {
        method: SummaryApi.callingSheetUpdate.method,
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "clearCallInitiated" }),
      });
      invalidatePortalResources(["callingSheet"]);
      await fetchEntries();
    } catch {
      // Ignore
    }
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
      if (callTarget?._id === removedId) {
        callOutcomeRef.current = "deleted";
        setCallTarget(null);
      }
      invalidatePortalResources(["callingSheet", "users"]);
      await fetchEntries();
    } catch {
      toast.error("Could not remove row");
    } finally {
      setDeleting(false);
    }
  };

  const confirmBulkDelete = async () => {
    if (!selectedIds.length || bulkDeleting) return;
    try {
      setBulkDeleting(true);
      const response = await fetch(SummaryApi.callingSheetBulkDelete.url, {
        method: SummaryApi.callingSheetBulkDelete.method,
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: selectedIds }),
      });
      const result = await response.json();
      if (!result.success) {
        toast.error(result.message || "Could not remove selected rows");
        return;
      }
      toast.success(result.message || "Selected rows removed");
      setBulkDeleteStep(0);
      setSelectedIds([]);
      invalidatePortalResources(["callingSheet", "users"]);
      await fetchEntries();
    } catch {
      toast.error("Could not remove selected rows");
    } finally {
      setBulkDeleting(false);
    }
  };

  const renderEditableCell = (entry, field, placeholder = "—") => {
    const isEditing = activeCell?.id === entry._id && activeCell?.field === field;
    const isPhoneField = field === "phone" || field === "altPhone";
    const draftVal = getRowDraftValue(entry, field);
    const isDirtyField = rowDrafts[entry._id]?.[field] !== undefined
      && String(rowDrafts[entry._id][field] || "").trim() !== String(entry[field] || "").trim();
    const cellConflict = isPhoneField ? rowConflicts[entry._id]?.[field] : null;
    const isTooLong = isPhoneField && isDirtyField && normalizeLeadPhone10(draftVal).length > 10;
    const isTooShort = isPhoneField && isDirtyField && normalizeLeadPhone10(draftVal).length > 0 && normalizeLeadPhone10(draftVal).length < 10;
    const hasCellError = Boolean(cellConflict || isTooLong || isTooShort);

    const handleCellKeyDown = (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        void saveRowEdits(entry);
      } else if (e.key === "Escape") {
        setActiveCell(null);
        setRowDrafts((prev) => {
          if (!prev[entry._id]) return prev;
          const copy = { ...prev[entry._id] };
          delete copy[field];
          const next = { ...prev };
          if (Object.keys(copy).length === 0) delete next[entry._id];
          else next[entry._id] = copy;
          return next;
        });
        if (isPhoneField) setRowConflict(entry._id, field, null);
      } else if (e.key === "Tab") {
        const idx = EDITABLE_FIELDS.indexOf(field);
        const nextField = e.shiftKey ? EDITABLE_FIELDS[idx - 1] : EDITABLE_FIELDS[idx + 1];
        if (nextField) {
          e.preventDefault();
          setActiveCell({ id: entry._id, field: nextField });
        }
      }
    };

    if (isEditing) {
      if (isPhoneField) {
        return (
          <CallingPhoneField
            excel
            autoFocus
            initialTouched={Boolean(draftVal)}
            fieldLabel={field === "altPhone" ? "Alternate number" : "Phone number"}
            value={draftVal}
            excludeEntryId={entry._id}
            onChange={(val) => setRowDraftField(entry._id, field, val)}
            onConflictChange={(c) => setRowConflict(entry._id, field, c)}
            onBlur={() => setActiveCell((prev) => (prev?.id === entry._id && prev?.field === field ? null : prev))}
            onKeyDown={handleCellKeyDown}
            placeholder={placeholder}
            returnTo={returnTo}
          />
        );
      }

      return (
        <input
          type="text"
          autoFocus
          value={draftVal}
          onChange={(e) => setRowDraftField(entry._id, field, e.target.value)}
          onBlur={() => setActiveCell((prev) => (prev?.id === entry._id && prev?.field === field ? null : prev))}
          onKeyDown={handleCellKeyDown}
          className={excelInputClass}
        />
      );
    }

    return (
      <button
        type="button"
        onClick={() => setActiveCell({ id: entry._id, field })}
        title={cellConflict ? `Already in ${cellConflict.label}: ${cellConflict.name}` : "Click to edit"}
        className={`w-full px-2.5 py-2 text-left text-xs transition hover:bg-[var(--glass-bg-hover)] sm:text-sm ${
          hasCellError
            ? "bg-red-500/15 text-red-400 ring-1 ring-inset ring-red-500"
            : isDirtyField
              ? "bg-amber-500/10 text-[var(--text-primary)] ring-1 ring-inset ring-amber-400/50"
              : "text-[var(--text-primary)]"
        }`}
      >
        {draftVal ? (
          <span className="line-clamp-2 break-words">{draftVal}</span>
        ) : (
          <span className="text-[var(--text-muted)]">{placeholder}</span>
        )}
      </button>
    );
  };

  const callHelperSlot = callTarget ? (
    <div className="rounded-2xl border border-[var(--glass-border-strong)] bg-[var(--glass-bg-subtle)] p-3.5">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">Call This Number Using</p>
        <p className="text-sm font-bold text-[var(--text-primary)]">
          {callTarget.phone}
          {callTarget.altPhone ? <span className="ml-2 text-xs font-normal text-[var(--text-secondary)]">Alt: {callTarget.altPhone}</span> : null}
        </p>
      </div>
      <div className={`mt-2.5 grid w-full grid-cols-2 gap-1.5 ${whatsappChatHref(callTarget.phone) ? "sm:grid-cols-4" : "sm:grid-cols-3"}`}>
        {isMobileBrowser() ? (
          <a
            href={toTelHref(callTarget.phone)}
            className="inline-flex w-full min-w-0 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-2.5 py-2 text-xs font-semibold text-white transition hover:bg-emerald-700 sm:px-2 sm:py-1.5"
          >
            <Phone size={13} className="shrink-0" />
            <span className="truncate">Dial Now</span>
          </a>
        ) : (
          <GlassButton size="sm" onClick={handleSendToPhone} disabled={sendingToPhone} className="w-full min-w-0 justify-center !rounded-xl !px-2.5 !py-2 !text-xs sm:!px-2 sm:!py-1.5">
            <Smartphone size={13} className="shrink-0" />
            <span className="truncate">{sendingToPhone ? "Sending..." : "Call"}</span>
          </GlassButton>
        )}
        <GlassButton size="sm" onClick={() => setShowQr((v) => !v)} className="w-full min-w-0 justify-center !rounded-xl !px-2.5 !py-2 !text-xs sm:!px-2 sm:!py-1.5">
          <QrCode size={13} className="shrink-0" />
          <span className="truncate">QR</span>
        </GlassButton>
        <GlassButton size="sm" onClick={() => void handleCopyPhone(callTarget.phone)} className="w-full min-w-0 justify-center !rounded-xl !px-2.5 !py-2 !text-xs sm:!px-2 sm:!py-1.5">
          {copiedPhone ? <Check size={13} className="shrink-0" /> : <Copy size={13} className="shrink-0" />}
          <span className="truncate">{copiedPhone ? "Copied" : "Copy"}</span>
        </GlassButton>
        {whatsappChatHref(callTarget.phone) ? (
          <a
            href={whatsappChatHref(callTarget.phone)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex w-full min-w-0 items-center justify-center gap-1.5 rounded-xl border border-[var(--glass-border-strong)] bg-[var(--glass-bg)] px-2.5 py-2 text-xs font-semibold text-[var(--text-primary)] transition hover:bg-[var(--glass-bg-hover)] sm:px-2 sm:py-1.5"
          >
            <MessageCircle size={13} className="shrink-0 text-emerald-400" />
            <span className="truncate">WhatsApp</span>
          </a>
        ) : null}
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

  const hasChildDialog = Boolean(callTarget || deleteTarget || bulkDeleteStep > 0);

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
        className="!max-w-[96vw] xl:!max-w-7xl"
      >
        <div className="space-y-4 pb-2">
          {/* Toolbar: Search + Pending Count + Batch Delete + Refresh */}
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
              {selectedIds.length > 0 ? (
                <GlassButton
                  size="sm"
                  onClick={() => setBulkDeleteStep(1)}
                  className="border-red-500/40 bg-red-600/90 text-white hover:bg-red-700"
                >
                  <Trash2 size={14} />
                  Delete Selected ({selectedIds.length})
                </GlassButton>
              ) : null}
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

          {/* Laptop / Desktop Excel-Style Grid */}
          <div className="hidden overflow-x-auto rounded-xl border border-[var(--glass-border-strong)] lg:block">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="bg-[var(--glass-bg-subtle)] text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                  <th className="w-10 border-b border-r border-[var(--glass-border)] px-2 py-2 text-center">
                    <input
                      ref={selectAllRef}
                      type="checkbox"
                      checked={allVisibleSelected}
                      onChange={toggleSelectAllVisible}
                      aria-label="Select all rows"
                      title="Select all rows"
                      className="h-4 w-4 cursor-pointer rounded border-[var(--glass-border-strong)] accent-emerald-600"
                    />
                  </th>
                  <th className="min-w-[105px] border-b border-r border-[var(--glass-border)] px-2.5 py-2">Client Name</th>
                  <th className="min-w-[115px] border-b border-r border-[var(--glass-border)] px-2.5 py-2">Business Name</th>
                  <th className="min-w-[125px] border-b border-r border-[var(--glass-border)] px-2.5 py-2">Phone Number *</th>
                  <th className="min-w-[110px] border-b border-r border-[var(--glass-border)] px-2.5 py-2">Alt Number</th>
                  <th className="min-w-[95px] border-b border-r border-[var(--glass-border)] px-2.5 py-2">City</th>
                  <th className="min-w-[100px] border-b border-r border-[var(--glass-border)] px-2.5 py-2">Source</th>
                  <th className="min-w-[155px] border-b border-r border-[var(--glass-border)] px-2.5 py-2">Note</th>
                  <th className="w-[156px] whitespace-nowrap border-b border-[var(--glass-border)] px-2.5 py-2 text-right">Action</th>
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
                      {searchTerm ? "No matching rows found." : "No pending numbers yet. Type in the top row above to add one."}
                    </td>
                  </tr>
                ) : (
                  filteredEntries.map((entry) => {
                    const isSelected = selectedIdSet.has(entry._id);
                    const { hasChanges } = getRowChanges(entry);
                    const isSavingRow = savingRowId === entry._id;
                    return (
                      <tr key={entry._id} className={`transition ${isSelected ? "bg-emerald-500/10" : "hover:bg-[var(--glass-bg-hover)]/40"}`}>
                        <td className="border-b border-r border-[var(--glass-border)] px-2 py-2 text-center">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => toggleRowSelection(entry._id)}
                            aria-label={`Select row ${entry.name || entry.businessName || entry.phone}`}
                            className="h-4 w-4 cursor-pointer rounded border-[var(--glass-border-strong)] accent-emerald-600"
                          />
                        </td>
                        <td className="border-b border-r border-[var(--glass-border)] p-0">{renderEditableCell(entry, "name", "Add name")}</td>
                        <td className="border-b border-r border-[var(--glass-border)] p-0">{renderEditableCell(entry, "businessName", "—")}</td>
                        <td className="border-b border-r border-[var(--glass-border)] p-0 font-semibold text-[var(--text-primary)]">{renderEditableCell(entry, "phone")}</td>
                        <td className="border-b border-r border-[var(--glass-border)] p-0">{renderEditableCell(entry, "altPhone", "—")}</td>
                        <td className="border-b border-r border-[var(--glass-border)] p-0">{renderEditableCell(entry, "location", "—")}</td>
                        <td className="border-b border-r border-[var(--glass-border)] p-0">{renderEditableCell(entry, "source", "Outbound Call")}</td>
                        <td className="border-b border-r border-[var(--glass-border)] p-0">{renderEditableCell(entry, "note", "—")}</td>
                        <td className="border-b border-[var(--glass-border)] px-2 py-1 text-right whitespace-nowrap">
                          {hasChanges ? (
                            <div className="inline-flex items-center justify-end gap-1.5">
                              <GlassButton
                                variant="primary"
                                size="sm"
                                onMouseDown={(e) => e.preventDefault()}
                                onClick={() => void saveRowEdits(entry)}
                                disabled={isSavingRow}
                                className="disabled:opacity-60"
                              >
                                <Save size={13} />
                                {isSavingRow ? "Saving..." : "Save"}
                              </GlassButton>
                              <button
                                type="button"
                                onMouseDown={(e) => e.preventDefault()}
                                onClick={() => discardRowDraft(entry._id)}
                                disabled={isSavingRow}
                                title="Discard changes"
                                aria-label="Discard changes"
                                className="rounded-xl p-1.5 text-[var(--text-muted)] transition hover:bg-[var(--glass-bg-hover)] hover:text-[var(--text-primary)]"
                              >
                                <X size={15} />
                              </button>
                            </div>
                          ) : (
                            <div className="inline-flex items-center justify-end gap-1.5">
                              <GlassButton
                                variant={isRowInitiated(entry) ? "default" : "primary"}
                                size="sm"
                                onClick={() => handleCallButtonClick(entry)}
                              >
                                <PhoneCall size={13} />
                                {isRowInitiated(entry) ? "Initiated" : "Call"}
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
                          )}
                        </td>
                      </tr>
                    );
                  })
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
              <CallingMobileRowFields
                values={quickRow}
                onFieldChange={(field, val) => setQuickRow((prev) => ({ ...prev, [field]: val }))}
                onPhoneConflictChange={setQuickPhoneConflict}
                onAltConflictChange={setQuickAltConflict}
                returnTo={returnTo}
              />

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
              filteredEntries.map((entry, idx) => {
                const isSelected = selectedIdSet.has(entry._id);
                const isCardEditing = mobileEditingId === entry._id;
                const { hasChanges } = getRowChanges(entry);
                const isSavingRow = savingRowId === entry._id;
                const cardValues = {
                  name: getRowDraftValue(entry, "name"),
                  businessName: getRowDraftValue(entry, "businessName"),
                  phone: getRowDraftValue(entry, "phone"),
                  altPhone: getRowDraftValue(entry, "altPhone"),
                  location: getRowDraftValue(entry, "location"),
                  source: getRowDraftValue(entry, "source"),
                  note: getRowDraftValue(entry, "note"),
                };
                return (
                  <div
                    key={entry._id}
                    className={`rounded-2xl border p-3.5 transition ${
                      isSelected
                        ? "border-emerald-500/50 bg-emerald-500/10"
                        : "border-[var(--glass-border)] bg-[var(--glass-bg-subtle)]"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex min-w-0 items-start gap-2.5">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleRowSelection(entry._id)}
                          aria-label={`Select ${entry.name || entry.businessName || entry.phone}`}
                          className="mt-1 h-4 w-4 shrink-0 cursor-pointer rounded border-[var(--glass-border-strong)] accent-emerald-600"
                        />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-bold text-[var(--text-primary)]">
                            {idx + 1}. {entry.name || entry.businessName || entry.phone}
                          </p>
                          {entry.name && entry.businessName ? (
                            <p className="truncate text-xs text-[var(--text-secondary)]">{entry.businessName}</p>
                          ) : null}
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        {isRowInitiated(entry) ? (
                          <Badge tone="pending" size="sm">Initiated</Badge>
                        ) : null}
                        <button
                          type="button"
                          onClick={() => (isCardEditing ? discardRowDraft(entry._id) : setMobileEditingId(entry._id))}
                          aria-label={isCardEditing ? "Close edit" : "Edit row"}
                          className="rounded-xl p-1.5 text-[var(--text-muted)] transition hover:bg-[var(--glass-bg-hover)] hover:text-[var(--text-primary)]"
                        >
                          {isCardEditing ? <X size={15} /> : <Pencil size={15} />}
                        </button>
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

                    {isCardEditing ? (
                      <div className="mt-2.5 space-y-2">
                        <CallingMobileRowFields
                          values={cardValues}
                          onFieldChange={(field, val) => setRowDraftField(entry._id, field, val)}
                          onPhoneConflictChange={(c) => setRowConflict(entry._id, "phone", c)}
                          onAltConflictChange={(c) => setRowConflict(entry._id, "altPhone", c)}
                          excludeEntryId={entry._id}
                          returnTo={returnTo}
                        />
                        <div className="flex gap-2">
                          <GlassButton
                            size="sm"
                            onClick={() => discardRowDraft(entry._id)}
                            disabled={isSavingRow}
                            className="flex-1 justify-center"
                          >
                            Cancel
                          </GlassButton>
                          <GlassButton
                            variant="primary"
                            size="sm"
                            onClick={() => void saveRowEdits(entry)}
                            disabled={!hasChanges || isSavingRow}
                            className="flex-1 justify-center disabled:opacity-50"
                          >
                            <Save size={14} />
                            {isSavingRow ? "Saving..." : "Save"}
                          </GlassButton>
                        </div>
                      </div>
                    ) : (
                      <>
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
                            variant={isRowInitiated(entry) ? "default" : "primary"}
                            size="md"
                            onClick={() => handleCallButtonClick(entry)}
                            className="w-full justify-center"
                          >
                            <PhoneCall size={15} />
                            {isRowInitiated(entry) ? "Call Initiated · Continue" : "Call"}
                          </GlassButton>
                        </div>
                      </>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      </Modal>

      <CreateLeadModal
        open={Boolean(callTarget)}
        callingEntryId={callTarget?._id || null}
        title="Call -> Create Lead"
        submitLabel="Add Lead"
        initialValues={callTarget ? {
          name: callTarget.name || "",
          businessName: callTarget.businessName || "",
          location: callTarget.location || "",
          phone: callTarget.phone || "",
          altPhone: callTarget.altPhone || "",
          email: "",
          source: callTarget.source || "Outbound Call",
          notes: buildLeadNotesFromRow(callTarget),
        } : null}
        headerSlot={callHelperSlot}
        secondaryAction={callTarget ? (
          <GlassButton
            size="sm"
            onClick={() => setDeleteTarget(callTarget)}
            className="whitespace-nowrap !rounded-xl !border-red-600 !bg-red-600 !px-4 !py-2 !text-white hover:!bg-red-700"
          >
            Remove
          </GlassButton>
        ) : null}
        onClose={() => {
          const target = callTarget;
          setCallTarget(null);
          if (!callOutcomeRef.current && target?._id) {
            void clearCallInitiated(target._id);
          }
        }}
        onCreated={async (createdLead) => {
          callOutcomeRef.current = "created";
          invalidatePortalResources(["callingSheet", "leads", "users"]);
          await fetchEntries();
          await onLeadCreated?.(createdLead);
        }}
      />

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

      <Modal
        open={bulkDeleteStep > 0}
        onClose={() => !bulkDeleting && setBulkDeleteStep(0)}
        title={bulkDeleteStep === 1 ? `Delete ${selectedIds.length} selected rows?` : "Confirm Permanent Delete"}
        size="sm"
        footer={(
          <div className="flex gap-3">
            <GlassButton
              size="md"
              onClick={() => (bulkDeleteStep === 2 ? setBulkDeleteStep(1) : setBulkDeleteStep(0))}
              disabled={bulkDeleting}
              className="flex-1"
            >
              {bulkDeleteStep === 2 ? "Back" : "Cancel"}
            </GlassButton>
            {bulkDeleteStep === 1 ? (
              <GlassButton
                size="md"
                onClick={() => setBulkDeleteStep(2)}
                className="flex-1 border-transparent bg-amber-600 text-white hover:bg-amber-700"
              >
                Continue
              </GlassButton>
            ) : (
              <GlassButton
                size="md"
                onClick={() => void confirmBulkDelete()}
                disabled={bulkDeleting}
                className="flex-1 border-transparent bg-red-600 text-white hover:bg-red-700 disabled:opacity-60"
              >
                {bulkDeleting ? <Spinner /> : <Trash2 size={15} />}
                {bulkDeleting ? "Deleting..." : `Yes, Delete ${selectedIds.length}`}
              </GlassButton>
            )}
          </div>
        )}
      >
        {bulkDeleteStep === 1 ? (
          <p className="text-sm text-[var(--text-secondary)]">
            You selected <strong className="text-[var(--text-primary)]">{selectedIds.length}</strong>{" "}
            {selectedIds.length === 1 ? "row" : "rows"} from the Calling Sheet. Click{" "}
            <strong className="text-[var(--text-primary)]">Continue</strong> to proceed to final confirmation.
          </p>
        ) : (
          <p className="text-sm text-red-400">
            Final confirmation: <strong className="font-bold">{selectedIds.length}</strong>{" "}
            {selectedIds.length === 1 ? "row" : "rows"} will be permanently deleted from the Calling Sheet and cannot be undone.
          </p>
        )}
      </Modal>
    </>
  );
};

export default CallingSheetModal;
