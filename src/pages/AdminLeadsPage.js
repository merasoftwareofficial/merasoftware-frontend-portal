import { useLeadResource } from '../hooks/useLeadResource';
import { openedRow, rememberOpenedRow, useListReturn } from '../hooks/useListReturn';
import { LEAD_CACHE } from '../utils/resourceCache';
import { useLeadUpdates } from '../hooks/useLeadUpdates';
import React, { useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { PhoneCall, Plus, RefreshCw, Search, Send, Trash2 } from "lucide-react";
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
import { adminReturnState } from "../helpers/adminReturnNavigation";
import { DEFAULT_SORT, nextSort, parseSort, sortRows, timeValue } from "../helpers/adminListSort";
import { DEFAULT_LEAD_STATUS, getLeadCategoryList, LEAD_STATUSES, leadStatusLabel, leadStatusStyle, PROPOSAL_SENT } from "../helpers/leadStatuses";
import ProposalSentBadge from "../components/admin/ProposalSentBadge";
import LeadRemarksModal, { LeadRemarksBox, LeadRemarksButton } from "../components/admin/LeadRemarksModal";
import CreateLeadModal from "../components/admin/CreateLeadModal";
import CallingSheetModal from "../components/admin/CallingSheetModal";
import { matchesSearch } from "../helpers/searchText";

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
  const [showAddDataModal, setShowAddDataModal] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [leadToDelete, setLeadToDelete] = useState(null);
  const [remarksLead, setRemarksLead] = useState(null);
  const [finalMessageCount, setFinalMessageCount] = useState(0);
  const [clientFinalMessageCount, setClientFinalMessageCount] = useState(0);
  const [finalMessageScope, setFinalMessageScope] = useState("lead");
  const [finalMessageConfirm, setFinalMessageConfirm] = useState(false);
  const [finalMessageBusy, setFinalMessageBusy] = useState(false);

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
    setShowAddModal(true);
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
        texts: [lead.name, lead.businessName, lead.location, lead.email],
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
                  size="md"
                  onClick={() => setShowAddDataModal(true)}
                >
                  <PhoneCall size={16} />
                  Calling Sheet
                </GlassButton>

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

            <div className="relative p-0 sm:p-4">
          <AdminWorkspaceList
            desktopGridClass="lg:grid-cols-[minmax(150px,1.2fr)_minmax(130px,0.9fr)_108px_58px_100px_100px_minmax(210px,2fr)_20px]"
            columns={[
              { label: "Lead", sortKey: "name", className: "col-span-12 lg:col-span-1" },
              { label: "Contact", sortKey: "contact", className: "col-span-6 lg:col-span-1" },
              { label: "Status", sortKey: "status", className: "col-span-6 lg:col-span-1" },
              { label: "Type", sortKey: "type", className: "col-span-6 lg:col-span-1" },
              { label: "Added", sortKey: "added", className: "col-span-6 lg:col-span-1" },
              { label: "Modified", sortKey: "lastUpdated", className: "col-span-6 lg:col-span-1" },
              { label: "Remarks", className: "col-span-6 lg:col-span-1 lg:text-center" },
              { label: "", className: "col-span-6 lg:col-span-1 text-right" },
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
              const isNeutralOrInquiry = !lead.status || lead.status === "Contacted" || lead.status === "Inquiry";
              const blockReason = lead.contactBlock?.reason;
              let primaryStatusBadge = categoryBadge;

              if (isNeutralOrInquiry) {
                if (blockReason === "final-message" || blockReason === "needs-decision") {
                  primaryStatusBadge = (
                    <Badge tone="neutral" size="sm" title={lead.contactBlock.label}>
                      Final message...
                    </Badge>
                  );
                } else if (blockReason === "client-dead") {
                  primaryStatusBadge = (
                    <span className={["inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold sm:px-2.5 sm:text-xs", leadStatusStyle("Dead")].join(" ")}>
                      {leadStatusLabel("Dead")}
                    </span>
                  );
                } else if (blockReason === "client-unsubscribed") {
                  primaryStatusBadge = (
                    <span className={["inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold sm:px-2.5 sm:text-xs", leadStatusStyle("Unsubscribed")].join(" ")}>
                      {leadStatusLabel("Unsubscribed")}
                    </span>
                  );
                } else if (lead.proposalSentAt) {
                  primaryStatusBadge = <ProposalSentBadge />;
                }
              }

              const statusBadges = primaryStatusBadge;

              const remarksControl = (
                <LeadRemarksButton
                  remarksCount={lead.remarksCount}
                  hasLeadNotes={lead.hasLeadNotes}
                  onClick={() => setRemarksLead(lead)}
                />
              );

              const remarksBoxControl = (
                <LeadRemarksBox
                  remarksCount={lead.remarksCount}
                  hasLeadNotes={lead.hasLeadNotes}
                  latestRemark={lead.latestRemark}
                  onClick={() => setRemarksLead(lead)}
                />
              );

              return (
                <AdminDirectoryRow
                  key={lead._id}
                  as="div"
                  index={index}
                  desktopGridClass="lg:grid-cols-[minmax(150px,1.2fr)_minmax(130px,0.9fr)_108px_58px_100px_100px_minmax(210px,2fr)_20px]"
                  name={lead.name || lead.businessName || lead.phone}
                  businessName={lead.name && lead.businessName ? lead.businessName : null}
                  email={lead.email}
                  phone={lead.phone}
                  altPhone={lead.altPhone}
                  badges={primaryStatusBadge}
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
                  <div className="col-span-12 min-w-0 lg:col-span-1">
                    <p className="truncate text-sm font-bold text-[var(--text-primary)] transition-colors group-hover:text-accent-text sm:text-base">{index + 1}. {lead.name || lead.businessName || lead.phone || "N/A"}</p>
                    {lead.name && lead.businessName ? <p className="mt-0.5 truncate text-xs font-semibold text-[var(--text-secondary)]">{lead.businessName}</p> : null}
                  </div>
                  <div className="col-span-6 min-w-0 lg:col-span-1 lg:flex lg:items-center">
                    <div className="min-w-0">
                      <p className="truncate text-xs text-[var(--text-primary)]" title={lead.email || undefined}>{lead.email || "N/A"}</p>
                      <p className="mt-0.5 truncate text-xs text-[var(--text-muted)]">{lead.phone || "N/A"}</p>
                    </div>
                  </div>
                  <div className="col-span-6 flex min-w-0 flex-wrap items-center justify-end gap-1.5 lg:col-span-1 lg:justify-start">
                    {statusBadges}
                  </div>
                  <div className="col-span-6 min-w-0 lg:col-span-1 lg:flex lg:items-center">
                    <Badge tone={lead.convertedToUserId ? "success" : "neutral"} size="sm">
                      {lead.convertedToUserId ? "Client" : "Lead"}
                    </Badge>
                  </div>
                  <div className="col-span-6 min-w-0 lg:col-span-1 lg:flex lg:items-center">
                    <AdminDateTime value={lead.createdAt} />
                  </div>
                  <div className="col-span-6 min-w-0 lg:col-span-1 lg:flex lg:items-center">
                    <AdminDateTime value={lastUpdated} />
                  </div>
                  <div className="col-span-6 min-w-0 lg:col-span-1 lg:-my-3.5 lg:flex lg:items-stretch lg:self-stretch">
                    {remarksBoxControl}
                  </div>
                  <div className="col-span-12 flex items-center justify-end lg:col-span-1 lg:-my-3.5 lg:-ml-2 lg:-mr-4 lg:flex lg:items-stretch lg:self-stretch">
                    {(!lead.convertedToUserId || lead.clientInTrash) ? (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          requestDeleteLead(lead);
                        }}
                        disabled={deletingId === lead._id}
                        aria-label={`Delete lead ${lead.name || ""}`}
                        title="Delete lead"
                        className="row-action-trigger inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-xl bg-red-600 text-white opacity-100 transition hover:bg-red-700 focus:opacity-100 focus:outline-none focus:ring-2 focus:ring-red-300 disabled:cursor-not-allowed disabled:opacity-100 lg:h-full lg:min-h-[48px] lg:w-full lg:rounded-none lg:opacity-0 lg:group-hover:opacity-100 lg:group-focus:opacity-100"
                      >
                        {deletingId === lead._id ? (
                          <Spinner />
                        ) : (
                          <Trash2 size={18} />
                        )}
                      </button>
                    ) : null}
                  </div>
                </AdminDirectoryRow>
              );
            }}
          />
            </div>
          </Surface>
        </div>
      </div>

      <CreateLeadModal
        open={showAddModal}
        onClose={() => setShowAddModal(false)}
        onCreated={fetchLeads}
      />

      <CallingSheetModal
        open={showAddDataModal}
        onClose={() => setShowAddDataModal(false)}
        onLeadCreated={fetchLeads}
        returnTo="/admin-panel/leads"
      />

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
