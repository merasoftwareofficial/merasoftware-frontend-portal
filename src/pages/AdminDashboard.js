import React, { useEffect, useMemo } from "react";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { ArrowRight, BarChart3, Clock3, Layers3, RefreshCw, Users } from "lucide-react";
import Spinner from "../components/Spinner";
import { useResource } from '../hooks/useResource';
import { DASHBOARD_CACHE } from '../utils/resourceCache';
import SummaryApi from "../common";
import AdminWorkspaceList from "../components/admin/AdminWorkspaceList";
import AdminDirectoryRow from "../components/admin/AdminDirectoryRow";
import AdminPageHeader from "../components/admin/AdminPageHeader";
import AdminStatCard from "../components/admin/AdminStatCard";
import WorkspacePanel from "../components/WorkspacePanel";
import GlassButton from "../components/GlassButton";
import Badge from "../components/Badge";
import { adminReturnState } from "../helpers/adminReturnNavigation";

const AdminDashboard = () => {
  const navigate = useNavigate();
  const dashboardUrl = useMemo(() => {
    const now = new Date();
    const query = new URLSearchParams({
      monthStart: new Date(now.getFullYear(), now.getMonth(), 1).toISOString(),
      monthEnd: new Date(now.getFullYear(), now.getMonth() + 1, 1).toISOString(),
    });
    return `${SummaryApi.adminDashboard.url}?${query}`;
  }, []);
  const { data: summary, loading, refreshing, error, refresh: handleRefresh } = useResource(dashboardUrl, undefined, { cache: DASHBOARD_CACHE });
  useEffect(() => { if (error) toast.error(error); }, [error]);

  const activeClients = summary?.active || 0;
  const inactiveClients = summary?.inactive || 0;
  const joinedThisMonth = summary?.joinedThisMonth || 0;
  const recentClients = summary?.recentClients || [];

  // A count not yet known must not read as 0.
  const count = (value) => (loading ? <Spinner size="inline" className="h-5 w-5 portal-spinner--accent" /> : value);

  return (
    <div className="relative min-h-[calc(100vh-4rem)] overflow-hidden px-4 py-5 sm:px-6 sm:py-8 lg:px-8">
      <div className="pointer-events-none absolute inset-0 bg-[var(--scrim)]" />

      <div className="relative mx-auto flex max-w-7xl flex-col gap-6 sm:gap-8">
        <AdminPageHeader
          title="Dashboard"
          subtitle="Overview of your clients and recent activity."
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

        <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
          <AdminStatCard icon={Users} label="Total Clients" value={count(summary?.total || 0)} to="/admin-panel/clients" />
          <AdminStatCard icon={Layers3} label="Active Clients" value={count(activeClients)} />
          <AdminStatCard icon={Clock3} label="Inactive Clients" value={count(inactiveClients)} />
          <AdminStatCard icon={BarChart3} label="Joined This Month" value={count(joinedThisMonth)} />
        </div>

        <WorkspacePanel
          title="Recent Clients"
          actions={(
            <GlassButton as={Link} to="/admin-panel/clients" size="sm">
              View all clients
              <ArrowRight size={15} />
            </GlassButton>
          )}
        >
          <div className="p-0 sm:p-5">
            <AdminWorkspaceList
              columns={[
                { label: "Client", className: "col-span-12 lg:col-span-5" },
                { label: "Phone", className: "col-span-6 lg:col-span-3" },
                { label: "Status", className: "col-span-6 lg:col-span-2" },
                { label: "Joined", className: "col-span-12 text-right lg:col-span-2" },
              ]}
              loading={loading}
              emptyText="No clients found."
              items={recentClients}
              renderRow={(client, index) => {
                const isInactive = String(client.status || "Active").toLowerCase() === "inactive";
                const statusBadge = (
                  <Badge tone={isInactive ? "neutral" : "success"} size="sm">
                    {client.status || "Active"}
                  </Badge>
                );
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
                    badges={statusBadge}
                    timestamp={client.createdAt}
                    showArrow
                    onClick={() => navigate(`/admin-panel/clients/${client._id}`, {
                      state: { client, ...adminReturnState("/admin-panel/dashboard") },
                    })}
                  >
                    <div className="col-span-12 lg:col-span-5">
                      <p className="truncate text-sm font-bold text-[var(--text-primary)] sm:text-base">
                        {index + 1}. {client.name || "N/A"}
                      </p>
                      <p className="mt-0.5 truncate text-xs text-[var(--text-secondary)]">
                        {client.email || "N/A"}
                      </p>
                    </div>
                    <div className="col-span-6 lg:col-span-3">
                      <p className="truncate text-xs font-semibold text-[var(--text-primary)] sm:text-sm">
                        {client.phone || "No phone"}
                      </p>
                    </div>
                    <div className="col-span-6 flex justify-end lg:col-span-2 lg:justify-start">
                      {statusBadge}
                    </div>
                    <div className="col-span-12 flex items-center justify-between text-xs text-[var(--text-muted)] lg:col-span-2 lg:justify-end">
                      <span>
                        {client.createdAt ? new Date(client.createdAt).toLocaleDateString("en-IN") : "N/A"}
                      </span>
                      <ArrowRight className="ml-2 h-4 w-4 text-[var(--text-muted)]" />
                    </div>
                  </AdminDirectoryRow>
                );
              }}
            />
          </div>
        </WorkspacePanel>
      </div>
    </div>
  );
};

export default AdminDashboard;
