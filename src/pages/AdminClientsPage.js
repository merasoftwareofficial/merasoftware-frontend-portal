import React, { useEffect, useMemo, useState } from "react";
import { useNavigate, useLocation, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { RefreshCw, Search } from "lucide-react";
import { useResource } from '../hooks/useResource';
import { openedRow, rememberOpenedRow, useListReturn } from '../hooks/useListReturn';
import { CLIENT_CACHE } from '../utils/resourceCache';
import SummaryApi from "../common";
import AdminPageHeader from "../components/admin/AdminPageHeader";
import Surface from "../components/Surface";
import GlassButton from "../components/GlassButton";
import Badge from "../components/Badge";
import KeyboardSelect from "../components/KeyboardSelect";
import { adminReturnState, getAdminPath } from "../helpers/adminReturnNavigation";
import AdminWorkspaceList from "../components/admin/AdminWorkspaceList";
import AdminDirectoryRow from "../components/admin/AdminDirectoryRow";
import AdminDateTime from "../components/admin/AdminDateTime";
import { DEFAULT_SORT, nextSort, parseSort, sortRows, timeValue } from "../helpers/adminListSort";
import { CLIENT_CATEGORY_OPTIONS, DEFAULT_CLIENT_CATEGORY, leadStatusLabel, leadStatusStyle } from "../helpers/leadStatuses";

import { matchesSearch } from "../helpers/searchText";

const getClientLastUpdated = (client) => client?.latestActivityAt || client?.createdAt || null;

const getWorkSummary = (client) => client?.workSummary || {};

const getWorkSortScore = (client) => {
  const work = getWorkSummary(client);
  return ((work.activeProjects || 0) + (work.activePlans || 0)) * 1000 + (work.pendingCount || 0);
};

const WORK_FILTERS = [
  { value: "all", label: "All", matches: () => true },
  { value: "active", label: "Active Package", matches: (w) => (w.activeProjects || 0) + (w.activePlans || 0) > 0 },
  { value: "pending", label: "Pending", matches: (w) => (w.pendingCount || 0) > 0 },
  { value: "deleted", label: "Deleted", matches: (w) => (w.deletedProjects || 0) > 0 },
];

const formatCountLabel = (count, singular, plural = `${singular}s`) =>
  `${count} ${count === 1 ? singular : plural}`;

const ClientWorkTags = ({ summary }) => {
  const activeProjects = summary.activeProjects || 0;
  const activePlans = summary.activePlans || 0;
  const pendingCount = summary.pendingCount || 0;
  const completedTotal = (summary.completedProjects || 0) + (summary.completedPlans || 0);
  const deletedProjects = summary.deletedProjects || 0;

  const tags = [
    activeProjects > 0 && { key: "activeProjects", label: formatCountLabel(activeProjects, "Active Project"), tone: "neutral" },
    activePlans > 0 && { key: "activePlans", label: formatCountLabel(activePlans, "Active Plan"), tone: "neutral" },
    pendingCount > 0 && { key: "pending", label: `${pendingCount} Pending`, tone: "pending" },
    completedTotal > 0 && { key: "completed", label: `${completedTotal} Completed`, tone: "success" },
    deletedProjects > 0 && { key: "deleted", label: `${deletedProjects} Deleted`, tone: "error" },
  ].filter(Boolean);

  if (tags.length === 0) {
    return <span className="text-xs font-medium text-[var(--text-muted)]">No active work</span>;
  }

  return (
    <div className="flex flex-wrap gap-1.5">
      {tags.map((tag) => (
        <Badge key={tag.key} tone={tag.tone} size="sm">
          {tag.label}
        </Badge>
      ))}
    </div>
  );
};

const sortColumns = [
  { key: "name", first: "Asc", value: (client) => client.name || "" },
  { key: "contact", first: "Asc", value: (client) => client.email || "" },
  { key: "work", first: "Desc", value: (client) => getWorkSortScore(client) },
  { key: "added", first: "Desc", value: (client) => timeValue(client.createdAt) },
  { key: "lastUpdated", first: "Desc", value: (client) => timeValue(getClientLastUpdated(client)) },
];

const AdminClientsPage = () => {
  const navigate = useNavigate();
  const [clients, setClients] = useState([]);
  const location = useLocation();
  const [params, setParams] = useSearchParams();
  const searchTerm = params.get('q') || '';
  const workFilter = WORK_FILTERS.some((f) => f.value === params.get('work')) ? params.get('work') : 'all';
  const categoryFilter = params.get('category') || 'all';
  const sort = parseSort(params.get('sort'), sortColumns);
  const updateParam = (name, value) => setParams(previous => {
    const next = new URLSearchParams(previous);
    if (value) next.set(name, value); else next.delete(name);
    return next;
  }, { replace: true, preventScrollReset: true });
  const setSearchTerm = value => updateParam('q', value);
  const setWorkFilter = value => updateParam('work', value === 'all' ? '' : value);
  const setCategoryFilter = value => updateParam('category', value === 'all' ? '' : value);
  const sortByColumn = key => {
    const next = nextSort(sort, sortColumns.find(column => column.key === key));
    updateParam('sort', next === DEFAULT_SORT ? '' : next);
  };

  const { loading, refreshing, error, expired, refresh: handleRefresh } = useResource(SummaryApi.adminClients.url, next => setClients(Array.isArray(next) ? next : []), { cache: CLIENT_CACHE });
  useListReturn(!loading);
  useEffect(() => { if (error) toast.error(error); }, [error]);

  // The workspace is reachable from here and from the dashboard, so it is told where
  // Back should return to rather than being left to guess from history.
  // `client` stays as the workspace's fallback display data — unrelated to navigation.
  const handleClientOpen = (client) => {
    if (!client?._id) return;
    rememberOpenedRow("/admin-panel/clients", client._id);
    navigate(`/admin-panel/clients/${client._id}`, {
      state: { client, ...adminReturnState(getAdminPath(location)) },
    });
  };

  const displayedClients = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    const activeFilter = WORK_FILTERS.find((f) => f.value === workFilter) || WORK_FILTERS[0];
    let result = clients;

    if (workFilter !== 'all') {
      result = result.filter((client) => activeFilter.matches(getWorkSummary(client)));
    }

    if (categoryFilter !== 'all') {
      result = result.filter((client) => (client.category || DEFAULT_CLIENT_CATEGORY) === categoryFilter);
    }

    if (query) {
      // Business name and alternate number come from the client's lead (getAdminClients.js).
      result = result.filter((client) => matchesSearch(query, {
        texts: [client.name, client.businessName, client.email],
        phones: [client.phone, client.altPhone],
      }));
    }

    return sortRows(result, sort, sortColumns);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `sort` is rebuilt from these two strings each render.
  }, [categoryFilter, clients, searchTerm, workFilter, sort.key, sort.direction]);

  return (
    <div className="relative min-h-[calc(100vh-4rem)] overflow-hidden px-4 py-5 sm:px-6 sm:py-8 lg:px-8">
      <div className="pointer-events-none absolute inset-0 bg-[var(--scrim)]" />

      <div className="relative mx-auto flex max-w-7xl flex-col gap-6 sm:gap-8">
        <AdminPageHeader
          title="Clients"
          subtitle="Customers ordered by their latest verified activity."
          actions={(
            <GlassButton
              size="md"
              onClick={handleRefresh}
              disabled={loading || refreshing}
              className="disabled:cursor-not-allowed disabled:opacity-60"
            >
              <RefreshCw size={16} className={refreshing ? "animate-spin" : ""} />
              Refresh
            </GlassButton>
          )}
        />

        <Surface radius="panel" sheen>
          <div className="relative z-10 border-b border-[var(--glass-border)] bg-[var(--glass-bg-subtle)] px-4 py-4 sm:px-6">
            <div className="relative w-full">
              <Search className="absolute left-3.5 top-3 text-[var(--text-muted)]" size={18} />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search clients by name, business, email, or phone"
                className="w-full rounded-2xl border border-[var(--glass-border)] bg-[var(--glass-bg)] py-2.5 pl-10 pr-4 text-sm text-[var(--text-primary)] outline-none transition placeholder:text-[var(--text-muted)] focus:border-[var(--glass-border-strong)] focus:bg-[var(--glass-bg-strong)]"
              />
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2 sm:flex sm:items-center sm:justify-between">
              <div className="sm:w-48">
                <KeyboardSelect
                  value={workFilter}
                  onChange={setWorkFilter}
                  options={WORK_FILTERS.map(({ value, label }) => ({ value, label }))}
                  className="!py-2 !rounded-xl"
                />
              </div>
              <div className="sm:w-52">
                <KeyboardSelect
                  value={categoryFilter}
                  onChange={setCategoryFilter}
                  options={[{ value: "all", label: "All Categories" }, ...CLIENT_CATEGORY_OPTIONS]}
                  className="!py-2 !rounded-xl"
                />
              </div>
            </div>
          </div>

          <div className="relative p-0 sm:p-6">
            <AdminWorkspaceList
              columns={[
                { label: "Client", sortKey: "name", className: "col-span-12 lg:col-span-3" },
                { label: "Contact", sortKey: "contact", className: "col-span-12 sm:col-span-6 lg:col-span-2" },
                { label: "Projects & Plans", sortKey: "work", className: "col-span-12 sm:col-span-6 lg:col-span-3" },
                { label: "Joined", sortKey: "added", className: "col-span-6 lg:col-span-2" },
                { label: "Updated", sortKey: "lastUpdated", className: "col-span-6 lg:col-span-2" },
              ]}
              loading={loading}
              updating={refreshing}
              sort={sort}
              onSort={sortByColumn}
              focusId={openedRow("/admin-panel/clients")}
              emptyText={expired ? error : "No clients found."}
              items={expired ? [] : displayedClients}
              footer={expired ? null : `Showing ${displayedClients.length} of ${clients.length} clients`}
              renderRow={(client, index) => {
                const categoryBadge = client.category ? (
                  <span className={["inline-flex shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold", leadStatusStyle(client.category)].join(" ")}>
                    {leadStatusLabel(client.category)}
                  </span>
                ) : null;
                const lastUpdated = getClientLastUpdated(client);
                const lastUpdatedTitle = `IST · ${(client.latestActivitySource || "client_created").replaceAll("_", " ")}`;

                return (
                  <AdminDirectoryRow
                    key={client._id}
                    as="button"
                    index={index}
                    name={client.name}
                    businessName={client.businessName}
                    email={client.email}
                    phone={client.phone}
                    altPhone={client.altPhone}
                    badges={categoryBadge}
                    timestamp={lastUpdated}
                    timestampTitle={lastUpdatedTitle}
                    onClick={() => handleClientOpen(client)}
                  >
                    <div className="col-span-12 lg:col-span-3">
                      <div className="flex items-center gap-2">
                        <p className="truncate text-sm font-bold text-[var(--text-primary)] sm:text-base">{index + 1}. {client.name || "N/A"}</p>
                        {categoryBadge}
                      </div>
                      {client.businessName ? <p className="mt-0.5 truncate text-xs font-semibold text-[var(--text-secondary)]">{client.businessName}</p> : null}
                    </div>
                    <div className="col-span-12 sm:col-span-6 lg:col-span-2 lg:flex lg:items-center">
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-[var(--text-primary)] sm:text-sm">{client.email || "N/A"}</p>
                        <p className="mt-0.5 truncate text-xs text-[var(--text-muted)]">{client.phone || "N/A"}</p>
                      </div>
                    </div>
                    <div className="col-span-12 sm:col-span-6 lg:col-span-3 lg:flex lg:items-center">
                      <ClientWorkTags summary={getWorkSummary(client)} />
                    </div>
                    <div className="col-span-6 lg:col-span-2 lg:flex lg:items-center">
                      <AdminDateTime value={client.createdAt} />
                    </div>
                    <div className="col-span-6 flex justify-end lg:col-span-2 lg:justify-start">
                      <AdminDateTime value={lastUpdated} title={lastUpdatedTitle} />
                    </div>
                  </AdminDirectoryRow>
                );
              }}
            />
          </div>
        </Surface>
      </div>
    </div>
  );
};

export default AdminClientsPage;
