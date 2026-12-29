import React, { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { ArrowRight, BarChart3, Clock3, Layers3, RefreshCw, Users } from "lucide-react";
import Spinner from "../components/Spinner";
import { useResource } from '../hooks/useResource';
import { DASHBOARD_CACHE } from '../utils/resourceCache';
import SummaryApi from "../common";
import AdminWorkspaceList from "../components/admin/AdminWorkspaceList";
import { AdminClientRow } from "../components/admin/AdminDirectoryRow";
import LeadRemarksModal, { clientLeadPreview } from "../components/admin/LeadRemarksModal";
import AdminPageHeader from "../components/admin/AdminPageHeader";
import AdminStatCard from "../components/admin/AdminStatCard";
import WorkspacePanel from "../components/WorkspacePanel";
import GlassButton from "../components/GlassButton";
import { adminReturnState } from "../helpers/adminReturnNavigation";

const AdminDashboard = () => {
  const navigate = useNavigate();
  const [remarksClient, setRemarksClient] = useState(null);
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
          <div className="relative p-0 sm:p-5">
            <AdminWorkspaceList
              columns={[
                { label: "Client", className: "col-span-12 lg:col-span-5" },
                { label: "Contact", className: "col-span-6 lg:col-span-3" },
                { label: "Joined", className: "col-span-6 lg:col-span-2" },
                { label: "Updated", className: "col-span-12 text-right lg:col-span-2" },
              ]}
              loading={loading}
              emptyText="No clients found."
              items={recentClients}
              renderRow={(client, index) => (
                <AdminClientRow
                  key={client._id}
                  client={client}
                  index={index}
                  onOpenRemarks={setRemarksClient}
                  onClick={() => navigate(`/admin-panel/clients/${client._id}`, {
                    state: { client, ...adminReturnState("/admin-panel/dashboard") },
                  })}
                />
              )}
            />
          </div>
        </WorkspacePanel>
      </div>

      <LeadRemarksModal
        open={Boolean(remarksClient?.leadId)}
        leadId={remarksClient?.leadId}
        leadPreview={clientLeadPreview(remarksClient)}
        onClose={() => setRemarksClient(null)}
      />
    </div>
  );
};

export default AdminDashboard;
