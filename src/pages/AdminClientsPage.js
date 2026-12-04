import React, { useEffect, useMemo, useState } from "react";
import { useNavigate, useLocation, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { RefreshCw, Search, Users2 } from "lucide-react";
import { useResource } from '../hooks/useResource';
import { openedRow, rememberOpenedRow, useListReturn } from '../hooks/useListReturn';
import { CLIENT_CACHE } from '../utils/resourceCache';
import SummaryApi from "../common";
import AdminWorkspaceShell, { AdminWorkspaceHeader } from "../components/admin/AdminWorkspaceShell";
import { adminReturnState, getAdminPath } from "../helpers/adminReturnNavigation";
import AdminWorkspaceList from "../components/admin/AdminWorkspaceList";
import AdminDateTime from "../components/admin/AdminDateTime";
import { DEFAULT_SORT, nextSort, parseSort, sortRows, timeValue } from "../helpers/adminListSort";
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
    activeProjects > 0 && { key: "activeProjects", label: formatCountLabel(activeProjects, "Active Project"), tone: "bg-blue-100 text-blue-800" },
    activePlans > 0 && { key: "activePlans", label: formatCountLabel(activePlans, "Active Plan"), tone: "bg-blue-100 text-blue-800" },
    pendingCount > 0 && { key: "pending", label: `${pendingCount} Pending`, tone: "bg-yellow-100 text-yellow-800" },
    completedTotal > 0 && { key: "completed", label: `${completedTotal} Completed`, tone: "bg-emerald-100 text-emerald-800" },
    deletedProjects > 0 && { key: "deleted", label: `${deletedProjects} Deleted`, tone: "bg-rose-100 text-rose-800" },
  ].filter(Boolean);

  if (tags.length === 0) {
    return <span className="text-xs font-medium text-slate-400">No active work</span>;
  }

  return (
    <div className="flex flex-wrap gap-1.5">
      {tags.map((tag) => (
        <span key={tag.key} className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${tag.tone}`}>
          {tag.label}
        </span>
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
  const sort = parseSort(params.get('sort'), sortColumns);
  const updateParam = (name, value) => setParams(previous => {
    const next = new URLSearchParams(previous);
    if (value) next.set(name, value); else next.delete(name);
    return next;
  }, { replace: true, preventScrollReset: true });
  const setSearchTerm = value => updateParam('q', value);
  const setWorkFilter = value => updateParam('work', value === 'all' ? '' : value);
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

    if (query) {
      // Business name and alternate number come from the client's lead (getAdminClients.js).
      result = result.filter((client) => matchesSearch(query, {
        texts: [client.name, client.businessName, client.email],
        phones: [client.phone, client.altPhone],
      }));
    }

    return sortRows(result, sort, sortColumns);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `sort` is rebuilt from these two strings each render.
  }, [clients, searchTerm, workFilter, sort.key, sort.direction]);

  return (
    <>
      <AdminWorkspaceShell>
        <AdminWorkspaceHeader
          icon={Users2}
          title="Clients"
          subtitle="Customer list ordered by the latest verified client activity."
          actions={
            <div className="flex w-full flex-col gap-3 sm:flex-row lg:min-w-[23rem] lg:justify-end">
              <button
                type="button"
                onClick={handleRefresh}
                disabled={loading || refreshing}
                className="inline-flex items-center justify-center gap-2 rounded-2xl border border-white/10 bg-white/10 px-4 py-3 text-sm font-semibold text-white transition hover:bg-white/15 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <RefreshCw size={16} className={refreshing ? "animate-spin" : ""} />
                Refresh
              </button>
            </div>
          }
        />

        <div className="border-b border-slate-200 bg-white px-5 py-4 sm:px-6">
          <div className="relative w-full">
            <Search className="absolute left-3 top-3 text-slate-400" size={18} />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search clients by name, business, email, or phone"
              className="w-full rounded-2xl border border-slate-200 bg-slate-50 py-3 pl-10 pr-4 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-emerald-400 focus:bg-white focus:ring-4 focus:ring-emerald-100"
            />
          </div>

          <div className="mt-3 flex flex-wrap gap-2">
            {WORK_FILTERS.map((option) => {
              const isActive = workFilter === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={isActive}
                  onClick={() => setWorkFilter(option.value)}
                  className={[
                    "rounded-full px-4 py-1.5 text-xs font-semibold transition",
                    isActive
                      ? "bg-emerald-600 text-white"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200",
                  ].join(" ")}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="p-5 sm:p-6">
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
            renderRow={(client, index) => (
              <button
                key={client._id}
                type="button"
                onClick={() => handleClientOpen(client)}
                className={[
                  "grid w-full grid-cols-12 gap-3 px-5 py-4 text-left transition outline-none hover:bg-slate-100 focus:bg-slate-100 sm:px-6",
                  index % 2 === 0 ? "bg-white" : "bg-slate-50",
                ].join(" ")}
              >
                <div className="col-span-12 lg:col-span-3">
                  <p className="truncate text-base font-bold text-slate-950">{index + 1}. {client.name || "N/A"}</p>
                  {client.businessName ? <p className="mt-0.5 truncate text-xs font-semibold text-slate-500">{client.businessName}</p> : null}
                </div>
                <div className="col-span-12 sm:col-span-6 lg:col-span-2 lg:flex lg:items-center">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-900">{client.email || "N/A"}</p>
                    <p className="mt-1 truncate text-xs text-slate-500">{client.phone || "N/A"}</p>
                  </div>
                </div>
                <div className="col-span-12 sm:col-span-6 lg:col-span-3 lg:flex lg:items-center">
                  <ClientWorkTags summary={getWorkSummary(client)} />
                </div>
                <div className="col-span-6 lg:col-span-2 lg:flex lg:items-center">
                  <AdminDateTime value={client.createdAt} />
                </div>
                <div className="col-span-6 lg:col-span-2 lg:flex lg:items-center">
                  <AdminDateTime value={getClientLastUpdated(client)} title={`IST · ${(client.latestActivitySource || "client_created").replaceAll("_", " ")}`} />
                </div>
              </button>
            )}
          />
        </div>
      </AdminWorkspaceShell>
    </>
  );
};

export default AdminClientsPage;
