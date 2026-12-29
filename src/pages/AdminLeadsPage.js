import { useLeadResource } from '../hooks/useLeadResource';
import { openedRow, rememberOpenedRow, useListReturn } from '../hooks/useListReturn';
import { LEAD_CACHE } from '../utils/resourceCache';
import { useLeadUpdates } from '../hooks/useLeadUpdates';
import { emailApi, reviewEmail } from '../helpers/emailReview';
import React, { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { Plus, RefreshCw, Search, Send, Trash2, X } from "lucide-react";
import Spinner from "../components/Spinner";
import AdminDirectoryRow from "../components/admin/AdminDirectoryRow";
import SummaryApi from "../common";
import AdminPageHeader from "../components/admin/AdminPageHeader";
import Surface from "../components/Surface";
import AdminWorkspaceList from "../components/admin/AdminWorkspaceList";
import AdminDateTime from "../components/admin/AdminDateTime";
import GlassButton from "../components/GlassButton";
import Modal from "../components/Modal";
import Badge from "../components/Badge";
import KeyboardSelect from "../components/KeyboardSelect";
import KeyboardHint from "../components/KeyboardHint";
import { adminReturnState } from "../helpers/adminReturnNavigation";
import leadSourceOptions from "../helpers/leadSourceOptions";
import { DEFAULT_SORT, nextSort, parseSort, sortRows, timeValue } from "../helpers/adminListSort";
import { DEFAULT_LEAD_STATUS, getLeadCategoryList, LEAD_STATUSES, leadStatusLabel, leadStatusStyle, PROPOSAL_SENT } from "../helpers/leadStatuses";
import ProposalSentBadge from "../components/admin/ProposalSentBadge";
import LeadRemarksModal, { LeadRemarksButton } from "../components/admin/LeadRemarksModal";
import isAccountEmail from "../helpers/accountEmail";
import { matchesSearch } from "../helpers/searchText";
import { whatsappChatHref } from "../helpers/whatsappChat";

const getLeadLastUpdated = (lead) => lead?.updatedAt || lead?.createdAt || null;

const sortColumns = [
  { key: "name", first: "Asc", value: (lead) => lead.name || lead.phone || "" },
  { key: "contact", first: "Asc", value: (lead) => lead.email || "" },
  // The same order as the status filter above the list, not alphabetical.
  { key: "status", first: "Asc", value: (lead) => { const rank = LEAD_STATUSES.indexOf(lead.status || DEFAULT_LEAD_STATUS); return rank < 0 ? null : rank; } },
  { key: "type", first: "Asc", value: (lead) => (lead.convertedToUserId ? "Client" : "Lead") },
  { key: "source", first: "Asc", value: (lead) => lead.source || "" },
  { key: "added", first: "Desc", value: (lead) => timeValue(lead.createdAt) },
  { key: "lastUpdated", first: "Desc", value: (lead) => timeValue(getLeadLastUpdated(lead)) },
];

const emptyForm = { name: "", businessName: "", phone: "", altPhone: "", email: "", source: "", notes: "", referredByUserId: "" };

const AdminLeadsPage = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [leads, setLeads] = useState([]);

  const [refreshing, setRefreshing] = useState(false);
  // URL is the single source for list selection and the explicit return target.
  const setFilter = (key, value, fallback = '') => setSearchParams(current => {
    const next = new URLSearchParams(current);
    if (value && value !== fallback) next.set(key, value); else next.delete(key);
    return next;
  }, { replace: true, preventScrollReset: true });
  const searchTerm = searchParams.get("q") || "";
  const setSearchTerm = value => setFilter("q", value);
  const sort = parseSort(searchParams.get("sort"), sortColumns);
  const sortByColumn = key => setFilter("sort", nextSort(sort, sortColumns.find(column => column.key === key)), DEFAULT_SORT);
  const typeFilter = ["leads", "clients"].includes(searchParams.get("type")) ? searchParams.get("type") : "all";
  const setTypeFilter = value => setFilter("type", value, "all");
  const statusFilter = searchParams.get("status") || "all";
  const setStatusFilter = value => setFilter("status", value, "all");
  const proposalSentOnly = searchParams.get("proposal") === "1";
  const setProposalSentOnly = value => setFilter("proposal", (typeof value === 'function' ? value(proposalSentOnly) : value) ? "1" : "");
  const [showAddModal, setShowAddModal] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [leadToDelete, setLeadToDelete] = useState(null);
  const [remarksLead, setRemarksLead] = useState(null);
  const [finalMessageCount, setFinalMessageCount] = useState(0);
  const [clientFinalMessageCount, setClientFinalMessageCount] = useState(0);
  const [finalMessageScope, setFinalMessageScope] = useState("lead");
  const [finalMessageConfirm, setFinalMessageConfirm] = useState(false);
  const [finalMessageBusy, setFinalMessageBusy] = useState(false);
  const [referenceQuery, setReferenceQuery] = useState("");
  const [referenceResults, setReferenceResults] = useState([]);
  const [referenceSearching, setReferenceSearching] = useState(false);
  const [selectedReference, setSelectedReference] = useState(null);
  const [referenceHighlightIndex, setReferenceHighlightIndex] = useState(-1);

  const nameFieldRef = useRef(null);
  const businessFieldRef = useRef(null);
  const phoneFieldRef = useRef(null);
  const altPhoneFieldRef = useRef(null);
  const emailFieldRef = useRef(null);
  const sourceFieldRef = useRef(null);
  const referenceFieldRef = useRef(null);
  const notesFieldRef = useRef(null);
  const submitButtonRef = useRef(null);

  const { refresh: fetchLeads, loading, refreshing: updating, error: refreshError, expired } = useLeadResource(SummaryApi.adminLeads.url, data => setLeads(data || []), { cache: LEAD_CACHE });
  useListReturn(!loading);
  const { refresh: fetchFinalMessageCount, error: countError } = useLeadResource(SummaryApi.finalMessageCount.url, data => { setFinalMessageCount(data.count); setClientFinalMessageCount(data.clientCount || 0); }, { cache: LEAD_CACHE });
  const liveStatus = useLeadUpdates(() => { void fetchLeads(); void fetchFinalMessageCount(); });

  // The popup opens once per lead, one after another: this request resolves when the last is decided.
  const prepareFinalMessages = async () => {
    try {
      setFinalMessageBusy(true);
      const response = await fetch(`${SummaryApi.prepareFinalMessages.url}${finalMessageScope === "client" ? "?scope=client" : ""}`, { method: SummaryApi.prepareFinalMessages.method, credentials: "include" });
      const result = await response.json();
      setFinalMessageConfirm(false);
      if (!result.success) toast.error(result.message || "The final messages could not be prepared");
      else if (!result.data.prepared) toast.info("No final message was prepared: check the Final message action in Email Templates.");
      await Promise.all([fetchLeads(), fetchFinalMessageCount()]);
    } catch (error) {
      console.error("Error preparing final messages:", error);
      toast.error("The final messages could not be prepared");
    } finally {
      setFinalMessageBusy(false);
    }
  };

  // Lead detail is told where Back should return to instead of relying on history,
  // matching how the clients list opens the client workspace.
  const openLead = (lead) => {
    if (!lead?._id) return;
    rememberOpenedRow("/admin-panel/leads", lead._id);
    navigate(`/admin-panel/leads/${lead._id}`, {
      state: {
        ...adminReturnState(`/admin-panel/leads${searchParams.size ? `?${searchParams}` : ""}`),
        leadPreview: { _id: lead._id, name: lead.name, phone: lead.phone, email: lead.email, status: lead.status, source: lead.source },
      },
    });
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    try { await Promise.all([fetchLeads(), fetchFinalMessageCount()]); } finally { setRefreshing(false); }
  };

  const openAddModal = () => {
    setForm(emptyForm);
    setShowAddModal(true);
  };

  const closeAddModal = () => {
    if (saving) return;
    setShowAddModal(false);
    setReferenceQuery("");
    setReferenceResults([]);
    setSelectedReference(null);
    setReferenceHighlightIndex(-1);
  };

  // Modal opens with focus already in the Name field so lead entry needs no mouse.
  useEffect(() => {
    if (showAddModal) {
      nameFieldRef.current?.focus();
    }
  }, [showAddModal]);

  useEffect(() => {
    if (!showAddModal) return undefined;
    const handleEscape = (event) => {
      if (event.key === "Escape") {
        closeAddModal();
      }
    };
    document.addEventListener("keydown", handleEscape);
    return () => document.removeEventListener("keydown", handleEscape);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showAddModal, saving]);

  // Enter on a text field moves to the next field instead of submitting the form.
  const focusNextField = (nextRef) => (event) => {
    if (event.key !== "Enter") return;
    event.preventDefault();
    nextRef.current?.focus();
  };

  // Same idea for a textarea: plain Enter moves to the next field, Shift+Enter
  // keeps the browser's normal newline behavior.
  const focusNextOnEnter = (nextRef) => (event) => {
    if (event.key !== "Enter" || event.shiftKey) return;
    event.preventDefault();
    nextRef.current?.focus();
  };

  const handleFormChange = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    if (field === "source" && value !== "Reference") {
      setReferenceQuery("");
      setReferenceResults([]);
      setSelectedReference(null);
      setForm((prev) => ({ ...prev, referredByUserId: "" }));
    }
  };

  const pickReference = (customer) => {
    setSelectedReference(customer);
    setForm((prev) => ({ ...prev, referredByUserId: customer._id }));
    setReferenceResults([]);
    setReferenceQuery("");
    setReferenceHighlightIndex(-1);
    notesFieldRef.current?.focus();
  };

  const handleReferenceKeyDown = (event) => {
    if (referenceResults.length === 0) {
      if (event.key === "Enter") {
        // No match picked — Enter just moves on, name stays as free-text notes context.
        event.preventDefault();
        notesFieldRef.current?.focus();
      }
      return;
    }

    if (event.key === "ArrowDown") {
      event.preventDefault();
      setReferenceHighlightIndex((prev) => Math.min(prev + 1, referenceResults.length - 1));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setReferenceHighlightIndex((prev) => Math.max(prev - 1, 0));
    } else if (event.key === "Enter") {
      event.preventDefault();
      const index = referenceHighlightIndex >= 0 ? referenceHighlightIndex : 0;
      pickReference(referenceResults[index]);
    }
  };

  // After Source, the chain branches: Reference search field when source is
  // "Reference", otherwise straight to Notes.
  const focusAfterSource = () => {
    if (form.source === "Reference") {
      referenceFieldRef.current?.focus();
    } else {
      notesFieldRef.current?.focus();
    }
  };

  const clearReference = () => {
    setSelectedReference(null);
    setForm((prev) => ({ ...prev, referredByUserId: "" }));
  };

  useEffect(() => {
    if (form.source !== "Reference" || selectedReference || !referenceQuery.trim()) {
      setReferenceResults([]);
      return;
    }

    const handle = setTimeout(async () => {
      try {
        setReferenceSearching(true);
        const response = await fetch(
          `${SummaryApi.searchCustomers.url}?q=${encodeURIComponent(referenceQuery.trim())}`,
          {
            method: SummaryApi.searchCustomers.method,
            credentials: "include",
          }
        );
        const result = await response.json();
        setReferenceResults(result.success ? result.data : []);
      } catch (error) {
        console.error("Error searching customers:", error);
        setReferenceResults([]);
      } finally {
        setReferenceSearching(false);
      }
    }, 350);

    return () => clearTimeout(handle);
  }, [referenceQuery, form.source, selectedReference]);

  const handleCreateLead = async (event) => {
    event.preventDefault();

    if (!form.name.trim()) {
      toast.error("Please provide lead name");
      return;
    }
    if (!form.phone.trim()) {
      toast.error("Please provide a phone number");
      return;
    }
    if (form.email.trim() && !isAccountEmail(form.email.trim())) {
      toast.error("Please provide a valid email address");
      return;
    }

    try {
      setSaving(true);
      let emailReview = { choice: 'skip' };
      if (form.email.trim() || form.phone.trim()) {
        const preview = await emailApi('/lead-preview', { method: 'POST', body: JSON.stringify({ name: form.name.trim(), email: form.email.trim(), phone: form.phone.trim(), altPhone: form.altPhone.trim() }) });
        if (preview) emailReview = await reviewEmail(preview, 'Choose whether to send this welcome message. The lead is added with either choice; sending starts only after saving succeeds.');
      }
      const response = await fetch(SummaryApi.createLead.url, {
        method: SummaryApi.createLead.method,
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, emailReview }),
      });

      const result = await response.json();
      if (!result.success) {
        toast.error(result.message || "Failed to create lead");
        return;
      }

      toast.success("Lead created successfully");
      if (result.messageDelivery) {
        const delivery = result.messageDelivery;
        const completed = [delivery.email === 'sent' ? 'Email sent' : '', delivery.whatsapp === 'queued' ? 'WhatsApp queued' : ''].filter(Boolean).join(' · ');
        if (completed) toast.success(completed);
        if (delivery.failure) toast.error(`Lead saved. ${delivery.failure} Review unfinished delivery in Communication.`);
      } else {
        if (result.emailStatus === 'sent') toast.success('Welcome email sent');
        if (['failed', 'unavailable'].includes(result.emailStatus)) toast.error('Lead saved. Message delivery needs review in Communication.');
      }
      setShowAddModal(false);
      setReferenceQuery("");
      setReferenceResults([]);
      setSelectedReference(null);
      await fetchLeads();
    } catch (error) {
      console.error("Error creating lead:", error);
      toast.error("Error creating lead");
    } finally {
      setSaving(false);
    }
  };

  const requestDeleteLead = (lead) => {
    if (deletingId) return;
    if (lead.convertedToUserId) {
      toast.error("Converted leads cannot be deleted");
      return;
    }
    setLeadToDelete(lead);
  };

  const closeDeleteModal = () => {
    if (deletingId) return;
    setLeadToDelete(null);
  };

  const confirmDeleteLead = async () => {
    const lead = leadToDelete;
    if (!lead || deletingId) return;

    try {
      setDeletingId(lead._id);
      const response = await fetch(`${SummaryApi.deleteLead.url}/${lead._id}`, {
        method: SummaryApi.deleteLead.method,
        credentials: "include",
        headers: { "Content-Type": "application/json" },
      });
      const result = await response.json();
      if (!result.success) {
        toast.error(result.message || "Failed to delete lead");
        return;
      }
      toast.success("Lead moved to Trash");
      setLeadToDelete(null);
      await fetchLeads();
    } catch (error) {
      console.error("Error deleting lead:", error);
      toast.error("Error deleting lead");
    } finally {
      setDeletingId(null);
    }
  };

  const displayedLeads = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    let result = leads;

    if (typeFilter === "leads") {
      result = result.filter((lead) => !lead.convertedToUserId);
    } else if (typeFilter === "clients") {
      result = result.filter((lead) => Boolean(lead.convertedToUserId));
    }

    if (statusFilter !== "all") {
      result = result.filter((lead) => (lead.status || DEFAULT_LEAD_STATUS) === statusFilter);
    }

    if (proposalSentOnly) {
      result = result.filter((lead) => lead.proposalSentAt);
    }

    if (query) {
      result = result.filter((lead) => matchesSearch(query, {
        texts: [lead.name, lead.businessName, lead.email],
        phones: [lead.phone, lead.altPhone],
      }));
    }

    return sortRows(result, sort, sortColumns);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `sort` is rebuilt from these two strings each render.
  }, [leads, proposalSentOnly, searchTerm, sort.key, sort.direction, statusFilter, typeFilter]);

  const statusFilterOptions = useMemo(() => {
    const scoped = typeFilter === "leads"
      ? leads.filter((l) => !l.convertedToUserId)
      : typeFilter === "clients"
        ? leads.filter((l) => Boolean(l.convertedToUserId))
        : leads;
    const counts = new Map();
    for (const l of scoped) {
      const s = l.status || DEFAULT_LEAD_STATUS;
      counts.set(s, (counts.get(s) || 0) + 1);
    }
    return [
      { value: "all", label: "All Categories" },
      ...getLeadCategoryList()
        .filter((cat) => !cat.attributeManaged)
        .filter((cat) => typeFilter !== "clients" || !cat.leadOnly)
        .filter((cat) => !cat.systemOnly || (counts.get(cat.value) || 0) > 0 || statusFilter === cat.value)
        .map((cat) => ({ value: cat.value, label: cat.label })),
    ];
  }, [leads, statusFilter, typeFilter]);

  const filterPillClass = (isActive) => [
    "rounded-full px-3.5 py-1.5 text-xs font-semibold transition",
    isActive
      ? "bg-[var(--nav-active-bg)] text-[var(--nav-active-fg)] shadow-[var(--nav-active-shadow)]"
      : "border border-[var(--glass-border-strong)] bg-[var(--badge-neutral-bg)] text-[var(--text-primary)] hover:bg-[var(--glass-bg-hover)]",
  ].join(" ");

  return (
    <>
      <div className="relative min-h-[calc(100vh-4rem)] overflow-hidden px-4 py-5 sm:px-6 sm:py-8 lg:px-8">
        <div className="pointer-events-none absolute inset-0 bg-[var(--scrim)]" />

        <div className="relative mx-auto flex max-w-7xl flex-col gap-6 sm:gap-8">
          <AdminPageHeader
            title="Leads"
            subtitle="Manage prospects and follow-ups."
            actions={
              <div className="flex w-full flex-wrap items-center justify-center gap-2 sm:w-auto sm:justify-end">
                <GlassButton
                  size="md"
                  onClick={handleRefresh}
                  disabled={loading || refreshing}
                  className="disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <RefreshCw size={16} className={refreshing ? "animate-spin" : ""} />
                  Refresh
                </GlassButton>

                {finalMessageCount > 0 ? (
                  <GlassButton
                    size="md"
                    onClick={() => { setFinalMessageScope("lead"); setFinalMessageConfirm(true); }}
                  >
                    <Send size={16} />
                    Final message ({finalMessageCount})
                  </GlassButton>
                ) : null}

                {clientFinalMessageCount > 0 ? (
                  <GlassButton
                    size="md"
                    onClick={() => { setFinalMessageScope("client"); setFinalMessageConfirm(true); }}
                  >
                    <Send size={16} />
                    Client final message ({clientFinalMessageCount})
                  </GlassButton>
                ) : null}

                <GlassButton
                  variant="primary"
                  size="md"
                  onClick={openAddModal}
                >
                  <Plus size={16} />
                  Add Lead
                </GlassButton>
              </div>
            }
          />

          <Surface radius="panel" sheen>
            {(refreshError || countError || liveStatus === 'unavailable') && (
              <p role="status" className="relative border-b border-[var(--glass-border)] bg-[var(--glass-bg-subtle)] px-5 py-2.5 text-sm text-[var(--text-secondary)]">
                {refreshError || countError || 'Live updates temporarily unavailable.'}{" "}
                <button type="button" className="font-semibold underline" onClick={() => { void fetchLeads(); void fetchFinalMessageCount(); }}>
                  Refresh
                </button>
              </p>
            )}

            <div className="relative z-10 border-b border-[var(--glass-border)] bg-[var(--glass-bg-subtle)] px-4 py-4 sm:px-6">
              <div className="relative w-full">
                <Search className="absolute left-3.5 top-3 text-[var(--text-muted)]" size={18} />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Search leads by name, business, email, or phone"
                  className="w-full rounded-2xl border border-[var(--glass-border)] bg-[var(--glass-bg)] py-2.5 pl-10 pr-4 text-sm text-[var(--text-primary)] outline-none transition placeholder:text-[var(--text-muted)] focus:border-[var(--glass-border-strong)] focus:bg-[var(--glass-bg-strong)]"
                />
              </div>

              <div className="mt-3 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center">
                  <div className="sm:w-44">
                    <KeyboardSelect
                      value={typeFilter}
                      onChange={setTypeFilter}
                      options={[
                        { value: "all", label: "All" },
                        { value: "leads", label: "Leads Only" },
                        { value: "clients", label: "Clients Only" },
                      ]}
                      className="!py-2 !rounded-xl"
                    />
                  </div>
                  <div className="sm:hidden">
                    <KeyboardSelect
                      value={statusFilter}
                      onChange={setStatusFilter}
                      options={statusFilterOptions}
                      className="!py-2 !rounded-xl"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 sm:justify-end">
                  <button
                    type="button"
                    aria-pressed={proposalSentOnly}
                    onClick={() => setProposalSentOnly((current) => !current)}
                    className={filterPillClass(proposalSentOnly)}
                  >
                    {PROPOSAL_SENT}
                  </button>
                  <div className="hidden sm:block sm:w-52">
                    <KeyboardSelect
                      value={statusFilter}
                      onChange={setStatusFilter}
                      options={statusFilterOptions}
                      className="!py-2 !rounded-xl"
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="relative p-0 sm:p-6">
          <AdminWorkspaceList
            columns={[
              { label: "Lead", sortKey: "name", className: "col-span-12 lg:col-span-2" },
              { label: "Contact", sortKey: "contact", className: "col-span-6 lg:col-span-2" },
              { label: "Status", sortKey: "status", className: "col-span-6 lg:col-span-2" },
              { label: "Type", sortKey: "type", className: "col-span-6 lg:col-span-1" },
              { label: "Source", sortKey: "source", className: "col-span-6 lg:col-span-1" },
              { label: "Added", sortKey: "added", className: "col-span-6 lg:col-span-2" },
              { label: "Modified", sortKey: "lastUpdated", className: "col-span-6 lg:col-span-2" },
            ]}
            loading={loading}
            updating={updating}
            sort={sort}
            onSort={sortByColumn}
            focusId={openedRow("/admin-panel/leads")}
            emptyText={expired ? refreshError : "No leads yet. Use Add Lead to create one."}
            items={expired ? [] : displayedLeads}
            footer={expired ? null : `Showing ${displayedLeads.length} of ${leads.length} leads`}
            renderRow={(lead, index) => {
              const lastUpdated = getLeadLastUpdated(lead);
              const categoryBadge = (
                <span className={["inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold sm:px-2.5 sm:text-xs", leadStatusStyle(lead.status)].join(" ")}>
                  {leadStatusLabel(lead.status)}
                </span>
              );
              const statusBadges = (
                <>
                  {categoryBadge}
                  {lead.proposalSentAt ? <ProposalSentBadge /> : null}
                  {lead.contactBlock && !["dead", "wrong"].includes(lead.contactBlock.reason) ? (
                    <Badge tone="neutral" size="sm">{lead.contactBlock.label}</Badge>
                  ) : null}
                </>
              );

              const remarksControl = (
                <LeadRemarksButton
                  remarksCount={lead.remarksCount}
                  hasLeadNotes={lead.hasLeadNotes}
                  onClick={() => setRemarksLead(lead)}
                />
              );

              return (
                <AdminDirectoryRow
                  key={lead._id}
                  as="div"
                  index={index}
                  name={lead.name || lead.businessName || lead.phone}
                  businessName={lead.name && lead.businessName ? lead.businessName : null}
                  email={lead.email}
                  phone={lead.phone}
                  altPhone={lead.altPhone}
                  badges={categoryBadge}
                  timestamp={lastUpdated}
                  mobileActions={remarksControl}
                  onClick={() => openLead(lead)}
                  onKeyDown={(e) => {
                    // Only act on keys pressed on the row itself — a keydown on the row's own
                    // Delete button bubbles up here, and preventDefault() on it would cancel the
                    // browser's native click, so the button's action never ran.
                    if (e.target !== e.currentTarget) return;
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      openLead(lead);
                    } else if (e.key === "Delete" && !lead.convertedToUserId) {
                      e.preventDefault();
                      requestDeleteLead(lead);
                    }
                  }}
                >
                  <div className="col-span-12 lg:col-span-2">
                    <p className="truncate text-sm font-bold text-[var(--text-primary)] sm:text-base">{index + 1}. {lead.name || lead.businessName || lead.phone || "N/A"}</p>
                    {lead.name && lead.businessName ? <p className="mt-0.5 truncate text-xs font-semibold text-[var(--text-secondary)]">{lead.businessName}</p> : null}
                  </div>
                  <div className="col-span-6 lg:col-span-2 lg:flex lg:items-center">
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-[var(--text-primary)] sm:text-sm">{lead.email || "N/A"}</p>
                      <p className="mt-0.5 truncate text-xs text-[var(--text-muted)]">{lead.phone || "N/A"}</p>
                    </div>
                  </div>
                  <div className="col-span-6 flex flex-wrap items-center justify-end gap-1.5 lg:col-span-2 lg:justify-start">
                    {statusBadges}
                  </div>
                  <div className="col-span-6 lg:col-span-1 lg:flex lg:items-center">
                    <Badge tone={lead.convertedToUserId ? "success" : "neutral"} size="sm">
                      {lead.convertedToUserId ? "Client" : "Lead"}
                    </Badge>
                  </div>
                  <div className="col-span-6 lg:col-span-1 lg:flex lg:items-center">
                    <p className="truncate text-xs text-[var(--text-secondary)] sm:text-sm">{lead.source || "—"}</p>
                  </div>
                  <div className="col-span-6 lg:col-span-2 lg:flex lg:items-center">
                    <AdminDateTime value={lead.createdAt} />
                  </div>
                  <div className="col-span-12 flex items-center justify-between gap-2 lg:col-span-2">
                    <AdminDateTime value={lastUpdated} />
                    <div className="flex flex-col items-end gap-1">
                      {remarksControl}
                      {(!lead.convertedToUserId || lead.clientInTrash) ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            requestDeleteLead(lead);
                          }}
                          disabled={deletingId === lead._id}
                          aria-label={`Delete lead ${lead.name || ""}`}
                          className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-red-600 px-2.5 py-1.5 text-xs font-semibold text-white opacity-100 transition hover:bg-red-700 focus:opacity-100 focus:outline-none focus:ring-2 focus:ring-red-300 disabled:cursor-not-allowed disabled:opacity-100 lg:opacity-0 lg:group-hover:opacity-100 lg:group-focus:opacity-100"
                        >
                          {deletingId === lead._id ? (
                            <Spinner />
                          ) : (
                            <Trash2 size={14} />
                          )}
                          Delete
                        </button>
                      ) : null}
                    </div>
                  </div>
                </AdminDirectoryRow>
              );
            }}
          />
            </div>
          </Surface>
        </div>
      </div>

      {showAddModal && (
        <Modal
          open
          onClose={closeAddModal}
          title="Add Lead"
          size="md"
        >
          <form onSubmit={handleCreateLead} className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-sm font-semibold text-[var(--text-primary)]">Name<span className="text-red-500"> *</span></label>
                <input
                  ref={nameFieldRef}
                  type="text"
                  value={form.name}
                  onChange={(e) => handleFormChange("name", e.target.value)}
                  onKeyDown={focusNextField(businessFieldRef)}
                  placeholder="Lead full name"
                  className="peer w-full rounded-2xl border border-[var(--glass-border)] bg-[var(--glass-bg)] px-4 py-2.5 text-sm text-[var(--text-primary)] outline-none transition placeholder:text-[var(--text-muted)] focus:border-[var(--glass-border-strong)] focus:bg-[var(--glass-bg-strong)]"
                />
                <KeyboardHint id="hint-lead-name" hint="Press Enter to go to next field" />
              </div>
              <div>
                <label className="mb-1 block text-sm font-semibold text-[var(--text-primary)]">Business name</label>
                <input
                  ref={businessFieldRef}
                  type="text"
                  value={form.businessName}
                  onChange={(e) => handleFormChange("businessName", e.target.value)}
                  onKeyDown={focusNextField(phoneFieldRef)}
                  placeholder="Optional"
                  className="peer w-full rounded-2xl border border-[var(--glass-border)] bg-[var(--glass-bg)] px-4 py-2.5 text-sm text-[var(--text-primary)] outline-none transition placeholder:text-[var(--text-muted)] focus:border-[var(--glass-border-strong)] focus:bg-[var(--glass-bg-strong)]"
                />
                <KeyboardHint id="hint-lead-business" hint="Press Enter to go to next field" />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-sm font-semibold text-[var(--text-primary)]">Phone<span className="text-red-500"> *</span></label>
                <input
                  ref={phoneFieldRef}
                  type="text"
                  value={form.phone}
                  onChange={(e) => handleFormChange("phone", e.target.value)}
                  onKeyDown={focusNextField(altPhoneFieldRef)}
                  placeholder="Phone number"
                  className="peer w-full rounded-2xl border border-[var(--glass-border)] bg-[var(--glass-bg)] px-4 py-2.5 text-sm text-[var(--text-primary)] outline-none transition placeholder:text-[var(--text-muted)] focus:border-[var(--glass-border-strong)] focus:bg-[var(--glass-bg-strong)]"
                />
                <KeyboardHint id="hint-lead-phone" hint="Press Enter to go to next field" />
              </div>
              <div>
                <label className="mb-1 block text-sm font-semibold text-[var(--text-primary)]">Alternate number</label>
                <input
                  ref={altPhoneFieldRef}
                  type="text"
                  value={form.altPhone}
                  onChange={(e) => handleFormChange("altPhone", e.target.value)}
                  onKeyDown={focusNextField(emailFieldRef)}
                  placeholder="Optional"
                  className="peer w-full rounded-2xl border border-[var(--glass-border)] bg-[var(--glass-bg)] px-4 py-2.5 text-sm text-[var(--text-primary)] outline-none transition placeholder:text-[var(--text-muted)] focus:border-[var(--glass-border-strong)] focus:bg-[var(--glass-bg-strong)]"
                />
                {form.altPhone.trim() && !whatsappChatHref(form.altPhone) ? <p className="mt-1 text-xs text-[var(--badge-pending-fg)]">This doesn't look like a WhatsApp number, so no chat button will show. Add the country code if it is from outside India.</p> : null}
                <KeyboardHint id="hint-lead-alt-phone" hint="Press Enter to go to next field" />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-sm font-semibold text-[var(--text-primary)]">Email</label>
              <input
                ref={emailFieldRef}
                type="email"
                value={form.email}
                onChange={(e) => handleFormChange("email", e.target.value)}
                onKeyDown={(event) => {
                  if (event.key !== "Enter") return;
                  event.preventDefault();
                  sourceFieldRef.current?.focus();
                }}
                placeholder="Email address"
                className="peer w-full rounded-2xl border border-[var(--glass-border)] bg-[var(--glass-bg)] px-4 py-2.5 text-sm text-[var(--text-primary)] outline-none transition placeholder:text-[var(--text-muted)] focus:border-[var(--glass-border-strong)] focus:bg-[var(--glass-bg-strong)]"
              />
              <KeyboardHint id="hint-lead-email" hint="Press Enter to go to next field" />
            </div>

            <p className="text-xs text-[var(--text-muted)]">Phone is required. Email is needed later to convert this lead into a client.</p>

            <div>
              <label className="mb-1 block text-sm font-semibold text-[var(--text-primary)]">Source</label>
              <KeyboardSelect
                ref={sourceFieldRef}
                value={form.source}
                onChange={(value) => handleFormChange("source", value)}
                options={leadSourceOptions.map((option) => ({ value: option, label: option }))}
                placeholder="Select source"
                onConfirm={focusAfterSource}
              />
              <KeyboardHint id="hint-lead-source" hint="Press ↓ or Enter to open · ↑↓ to move · Enter to select" />
            </div>

            {form.source === "Reference" && (
              <div>
                <label className="mb-1 block text-sm font-semibold text-[var(--text-primary)]">Referred By</label>
                {selectedReference ? (
                  <div className="flex items-center justify-between rounded-2xl border border-[var(--badge-success-border)] bg-[var(--badge-success-bg)] px-4 py-3">
                    <div>
                      <p className="text-sm font-semibold text-[var(--badge-success-fg)]">{selectedReference.name}</p>
                      <p className="text-xs text-[var(--badge-success-fg)] opacity-85">{selectedReference.phone || selectedReference.email}</p>
                    </div>
                    <button
                      type="button"
                      onClick={clearReference}
                      className="rounded-full p-1 text-[var(--badge-success-fg)] transition hover:bg-[var(--glass-bg-hover)]"
                      aria-label="Remove reference"
                    >
                      <X size={16} />
                    </button>
                  </div>
                ) : (
                  <div className="relative">
                    <input
                      ref={referenceFieldRef}
                      type="text"
                      value={referenceQuery}
                      onChange={(e) => {
                        setReferenceQuery(e.target.value);
                        setReferenceHighlightIndex(-1);
                      }}
                      onKeyDown={handleReferenceKeyDown}
                      placeholder="Search existing customer by name, phone or email"
                      className="w-full rounded-2xl border border-[var(--glass-border)] bg-[var(--glass-bg)] px-4 py-2.5 text-sm text-[var(--text-primary)] outline-none transition placeholder:text-[var(--text-muted)] focus:border-[var(--glass-border-strong)] focus:bg-[var(--glass-bg-strong)]"
                    />
                    {referenceSearching && (
                      <p className="mt-1 text-xs text-[var(--text-muted)]">Searching...</p>
                    )}
                    {referenceResults.length > 0 && (
                      <div className="absolute z-10 mt-1 w-full overflow-hidden rounded-2xl border border-[var(--glass-border)] bg-[var(--menu-bg)] shadow-lg backdrop-blur-xl">
                        {referenceResults.map((customer, index) => (
                          <button
                            key={customer._id}
                            type="button"
                            onClick={() => pickReference(customer)}
                            onMouseEnter={() => setReferenceHighlightIndex(index)}
                            className={`flex w-full flex-col px-4 py-2 text-left text-sm ${
                              index === referenceHighlightIndex ? "bg-[var(--glass-bg-hover)]" : "hover:bg-[var(--glass-bg-hover)]"
                            }`}
                          >
                            <span className="font-medium text-[var(--text-primary)]">{customer.name}</span>
                            <span className="text-xs text-[var(--text-secondary)]">{customer.phone || customer.email}</span>
                          </button>
                        ))}
                      </div>
                    )}
                    <p className="mt-1 text-xs text-[var(--text-muted)]">
                      No match? The name you type in Notes will be saved as plain text instead.
                    </p>
                  </div>
                )}
              </div>
            )}

            <div>
              <label className="mb-1 block text-sm font-semibold text-[var(--text-primary)]">Notes</label>
              <textarea
                ref={notesFieldRef}
                value={form.notes}
                onChange={(e) => handleFormChange("notes", e.target.value)}
                onKeyDown={focusNextOnEnter(submitButtonRef)}
                placeholder="Any context about this lead"
                rows={3}
                className="w-full rounded-2xl border border-[var(--glass-border)] bg-[var(--glass-bg)] px-4 py-2.5 text-sm text-[var(--text-primary)] outline-none transition placeholder:text-[var(--text-muted)] focus:border-[var(--glass-border-strong)] focus:bg-[var(--glass-bg-strong)]"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <GlassButton size="md" onClick={closeAddModal}>
                Cancel
              </GlassButton>
              <GlassButton
                ref={submitButtonRef}
                variant="primary"
                size="md"
                type="submit"
                disabled={saving}
                className="disabled:opacity-60"
              >
                {saving ? "Saving..." : "Create Lead"}
              </GlassButton>
            </div>
          </form>
        </Modal>
      )}

      {finalMessageConfirm && (
        <Modal
          open
          onClose={() => !finalMessageBusy && setFinalMessageConfirm(false)}
          title="Send the final message?"
          size="sm"
          footer={(
            <div className="flex gap-3">
              <GlassButton
                size="md"
                onClick={() => setFinalMessageConfirm(false)}
                disabled={finalMessageBusy}
                className="flex-1 disabled:opacity-60"
              >
                Cancel
              </GlassButton>
              <GlassButton
                variant="primary"
                size="md"
                onClick={prepareFinalMessages}
                disabled={finalMessageBusy}
                className="flex-1 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {finalMessageBusy ? <Spinner /> : <Send size={16} />}
                Start
              </GlassButton>
            </div>
          )}
        >
          <p className="text-sm text-[var(--text-secondary)]">
            {finalMessageScope === "client" ? clientFinalMessageCount : finalMessageCount} Negative {finalMessageScope === "client" ? "clients" : "leads"} are waiting for it. The message opens for each person, one after another, and you choose Send or Don't Send every time.
          </p>
        </Modal>
      )}

      <LeadRemarksModal
        open={Boolean(remarksLead)}
        leadId={remarksLead?._id}
        leadPreview={remarksLead}
        onClose={() => setRemarksLead(null)}
        onOpenLead={openLead}
      />

      {leadToDelete && (
        <Modal
          open
          onClose={() => !deletingId && closeDeleteModal()}
          title="Move lead to Trash?"
          size="sm"
          footer={(
            <div className="flex gap-3">
              <GlassButton
                size="md"
                onClick={closeDeleteModal}
                disabled={Boolean(deletingId)}
                className="flex-1 disabled:opacity-60"
              >
                Cancel
              </GlassButton>
              <GlassButton
                size="md"
                onClick={confirmDeleteLead}
                disabled={Boolean(deletingId)}
                className="flex-1 border-transparent bg-red-600 text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {deletingId ? <Spinner /> : <Trash2 size={16} />}
                {deletingId ? "Moving..." : "Move to Trash"}
              </GlassButton>
            </div>
          )}
        >
          <div className="text-center">
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--danger-bg)] text-[var(--danger-fg)]">
              <Trash2 size={22} />
            </div>
            <p className="text-sm text-[var(--text-secondary)]">
              <span className="font-semibold text-[var(--text-primary)]">{leadToDelete.name || "This lead"}</span> will be moved to Trash and hidden from your leads. You can restore it within 30 days before it is permanently deleted.
            </p>
          </div>
        </Modal>
      )}
    </>
  );
};

export default AdminLeadsPage;
