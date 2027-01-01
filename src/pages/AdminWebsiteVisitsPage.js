import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import {
  Activity,
  ArrowRight,
  Globe,
  MapPin,
  MousePointerClick,
  RefreshCw,
  Search,
  ShieldCheck,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import SummaryApi from '../common';
import Spinner from '../components/Spinner';
import AdminPageHeader from '../components/admin/AdminPageHeader';
import AdminStatCard from '../components/admin/AdminStatCard';
import AdminWorkspaceList from '../components/admin/AdminWorkspaceList';
import AdminWorkspaceTabs from '../components/admin/AdminWorkspaceTabs';
import WebsiteVisitDetailModal from '../components/admin/WebsiteVisitDetailModal';
import Badge from '../components/Badge';
import GlassButton from '../components/GlassButton';
import Surface from '../components/Surface';
import WorkspacePanel from '../components/WorkspacePanel';
import { DATE_RANGES, filterVisitRows, VISIT_TABS } from '../data/websiteVisitsPreview';

const TAB_SEARCH_CONFIG = {
  pages: { placeholder: 'Search page or path…', fields: ['title', 'path'] },
  clients: { placeholder: 'Search client, business, or city…', fields: ['name', 'businessName', 'city', 'lastPage'] },
  locations: { placeholder: 'Search city or traffic source…', fields: ['location', 'source', 'topPage'] },
  staff: { placeholder: 'Search IP, label, or city…', fields: ['ipAddress', 'label', 'actorType', 'location'] },
};

const TAB_COLUMNS = {
  pages: [
    { label: 'Public Page', className: 'col-span-4' },
    { label: 'Views', className: 'col-span-2' },
    { label: 'New / Return', className: 'col-span-2' },
    { label: 'Clients', className: 'col-span-2' },
    { label: 'Click Rate', className: 'col-span-2 text-right' },
  ],
  clients: [
    { label: 'Client', className: 'col-span-4' },
    { label: 'Public Visits', className: 'col-span-2' },
    { label: 'Portal Visits', className: 'col-span-2' },
    { label: 'Last Page', className: 'col-span-2' },
    { label: 'Last Seen', className: 'col-span-2 text-right' },
  ],
  locations: [
    { label: 'Location', className: 'col-span-4' },
    { label: 'Source', className: 'col-span-3' },
    { label: 'Visits', className: 'col-span-2' },
    { label: 'New / Client', className: 'col-span-2' },
    { label: 'Share', className: 'col-span-1 text-right' },
  ],
  staff: [
    { label: 'IP / Actor', className: 'col-span-4' },
    { label: 'Category', className: 'col-span-3' },
    { label: 'Visits', className: 'col-span-2' },
    { label: 'Public Status', className: 'col-span-2' },
    { label: 'Last Seen', className: 'col-span-1 text-right' },
  ],
};

const VisitListRow = React.forwardRef(({ onClick, mobileTop, mobileBottom, children }, ref) => (
  <button
    ref={ref}
    type="button"
    tabIndex={0}
    onClick={onClick}
    className="group grid w-full cursor-pointer grid-cols-12 items-center gap-2 px-3 py-3 text-left transition outline-none hover:bg-accent-500/[0.06] hover:ring-1 hover:ring-inset hover:ring-accent-500/60 focus-visible:bg-accent-500/[0.06] focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-accent-500/60 sm:px-4 sm:py-3.5"
  >
    <div className="col-span-12 space-y-1 lg:hidden">
      <div className="flex items-center justify-between gap-2">{mobileTop}</div>
      <div className="flex items-center justify-between gap-2 text-xs text-[var(--text-secondary)]">
        {mobileBottom}
      </div>
    </div>
    <div className="hidden lg:contents">{children}</div>
  </button>
));

function detailKeyForRow(kind, data) {
  if (kind === 'pages') return data.key;
  if (kind === 'clients') return data.clientId || data._id;
  if (kind === 'locations') return data._id;
  return data.ipAddress;
}

const AdminWebsiteVisitsPage = () => {
  const [dateRange, setDateRange] = useState('today');
  const [activeTab, setActiveTab] = useState('pages');
  const [searchTerm, setSearchTerm] = useState('');
  const [includeStaff, setIncludeStaff] = useState(false);
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [staffBusy, setStaffBusy] = useState(false);
  const [selectedItem, setSelectedItem] = useState(null);
  const [detailData, setDetailData] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [ipBusy, setIpBusy] = useState(false);
  const listAreaRef = useRef(null);

  const loadReport = useCallback(async ({ silent = false } = {}) => {
    if (silent) setRefreshing(true);
    else setLoading(true);
    try {
      const params = new URLSearchParams({
        range: dateRange,
        includeStaff: includeStaff ? '1' : '0',
      });
      const response = await fetch(`${SummaryApi.websiteVisitsReport.url}?${params}`, {
        method: SummaryApi.websiteVisitsReport.method,
        credentials: 'include',
        cache: 'no-store',
      });
      const result = await response.json();
      if (!response.ok || !result?.success) {
        throw new Error(result?.message || 'Could not load website visits.');
      }
      setReport(result.data);
    } catch (error) {
      toast.error(error.message || 'Could not load website visits.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [dateRange, includeStaff]);

  useEffect(() => {
    void loadReport({ silent: Boolean(report) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadReport]);

  const openRowDetail = async (kind, data) => {
    setSelectedItem({ kind, data });
    setDetailData(null);
    setDetailLoading(true);
    try {
      const params = new URLSearchParams({
        kind,
        range: dateRange,
        key: detailKeyForRow(kind, data),
      });
      const response = await fetch(`${SummaryApi.websiteVisitsDetail.url}?${params}`, {
        method: SummaryApi.websiteVisitsDetail.method,
        credentials: 'include',
        cache: 'no-store',
      });
      const result = await response.json();
      if (response.ok && result?.success) {
        setDetailData(result.data);
      }
    } catch {
      // Keep summary tiles visible even if detail fetch fails.
    } finally {
      setDetailLoading(false);
    }
  };

  const handleToggleStaffBrowser = async () => {
    const next = !report?.staffBrowserMarked;
    setStaffBusy(true);
    try {
      const response = await fetch(SummaryApi.websiteVisitsStaffBrowser.url, {
        method: SummaryApi.websiteVisitsStaffBrowser.method,
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled: next }),
      });
      const result = await response.json();
      if (!response.ok || !result?.success) {
        throw new Error(result?.message || 'Could not update staff browser status.');
      }
      setReport((prev) => (prev ? { ...prev, staffBrowserMarked: result.data.staffBrowserMarked } : prev));
      toast.success(
        result.data.staffBrowserMarked
          ? 'This browser is marked as Staff across portal and website.'
          : 'Staff browser marker removed.'
      );
    } catch (error) {
      toast.error(error.message || 'Could not update staff browser status.');
    } finally {
      setStaffBusy(false);
    }
  };

  const handleToggleIpExclusion = async (ipRow) => {
    const nextExcluded = !ipRow.excluded;
    setIpBusy(true);
    try {
      const response = await fetch(SummaryApi.websiteVisitsIpRule.url, {
        method: SummaryApi.websiteVisitsIpRule.method,
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ip: ipRow.ipAddress,
          excluded: nextExcluded,
          label: nextExcluded ? 'Staff Excluded IP' : '',
        }),
      });
      const result = await response.json();
      if (!response.ok || !result?.success) {
        throw new Error(result?.message || 'Could not update IP exclusion.');
      }
      toast.success(
        nextExcluded
          ? `${ipRow.ipAddress} will now be excluded as Staff.`
          : `${ipRow.ipAddress} will now count in public visits.`
      );
      setSelectedItem((prev) => (prev ? { ...prev, data: { ...prev.data, excluded: nextExcluded } } : prev));
      void loadReport({ silent: true });
    } catch (error) {
      toast.error(error.message || 'Could not update IP exclusion.');
    } finally {
      setIpBusy(false);
    }
  };

  const summary = report?.summary || {
    totalVisits: 0,
    staffVisits: 0,
    newVisitors: 0,
    returningVisitors: 0,
    clientVisits: 0,
    mainClicks: 0,
    clickRate: '0.0%',
  };
  const sections = report?.sections || [];

  const activeRows = useMemo(() => {
    const rawRows = activeTab === 'pages'
      ? (report?.pages || [])
      : activeTab === 'clients'
        ? (report?.clients || [])
        : activeTab === 'locations'
          ? (report?.locations || [])
          : (report?.staffAndIp || []);
    const config = TAB_SEARCH_CONFIG[activeTab];
    return filterVisitRows(rawRows, searchTerm, config.fields);
  }, [activeTab, report, searchTerm]);

  const count = (value) => (loading ? <Spinner size="inline" className="h-5 w-5 portal-spinner--accent" /> : value);

  const renderTabRow = (row, index) => {
    if (activeTab === 'pages') {
      return (
        <VisitListRow
          key={row._id}
          tabIndex={0}
          onClick={() => void openRowDetail('pages', row)}
          mobileTop={(
            <>
              <span className="truncate text-sm font-bold text-[var(--text-primary)]">
                {index + 1}. {row.title} <span className="font-normal text-[var(--text-muted)]">({row.path})</span>
              </span>
              <Badge tone="success" size="sm">{row.clickRate}</Badge>
            </>
          )}
          mobileBottom={(
            <>
              <span>{row.views} views · {row.newVisitors} new · {row.clientVisits} clients</span>
              <ArrowRight className="h-3.5 w-3.5 text-[var(--text-muted)]" />
            </>
          )}
        >
          <div className="col-span-4 min-w-0">
            <p className="truncate text-sm font-bold text-[var(--text-primary)]">{row.title}</p>
            <p className="truncate text-xs text-[var(--text-secondary)]">{row.path} · Avg stay {row.avgStay}</p>
          </div>
          <div className="col-span-2 text-sm font-semibold text-[var(--text-primary)]">{row.views}</div>
          <div className="col-span-2 text-sm text-[var(--text-secondary)]">
            {row.newVisitors} <span className="text-[var(--text-muted)]">/ {row.returningVisitors}</span>
          </div>
          <div className="col-span-2 text-sm font-semibold text-[var(--text-primary)]">{row.clientVisits}</div>
          <div className="col-span-2 flex items-center justify-end gap-2">
            <Badge tone="success" size="sm">{row.clickRate}</Badge>
            <ArrowRight className="h-4 w-4 text-[var(--text-muted)] opacity-0 transition group-hover:opacity-100" />
          </div>
        </VisitListRow>
      );
    }

    if (activeTab === 'clients') {
      return (
        <VisitListRow
          key={row._id}
          tabIndex={0}
          onClick={() => void openRowDetail('clients', row)}
          mobileTop={(
            <>
              <span className="truncate text-sm font-bold text-[var(--text-primary)]">{row.name}</span>
              <Badge tone="neutral" size="sm">{row.lastSeen}</Badge>
            </>
          )}
          mobileBottom={(
            <>
              <span>{row.publicVisits} website · {row.portalVisits} portal · {row.lastPage}</span>
              <ArrowRight className="h-3.5 w-3.5 text-[var(--text-muted)]" />
            </>
          )}
        >
          <div className="col-span-4 min-w-0">
            <p className="truncate text-sm font-bold text-[var(--text-primary)]">{row.name}</p>
            <p className="truncate text-xs text-[var(--text-secondary)]">
              {[row.businessName, row.city].filter(Boolean).join(' · ') || 'Client'}
            </p>
          </div>
          <div className="col-span-2 text-sm font-semibold text-[var(--text-primary)]">{row.publicVisits}</div>
          <div className="col-span-2 text-sm text-[var(--text-secondary)]">{row.portalVisits}</div>
          <div className="col-span-2 truncate text-sm text-[var(--text-secondary)]">{row.lastPage}</div>
          <div className="col-span-2 flex items-center justify-end gap-2 text-xs font-medium text-[var(--text-secondary)]">
            <span>{row.lastSeen}</span>
            <ArrowRight className="h-4 w-4 text-[var(--text-muted)] opacity-0 transition group-hover:opacity-100" />
          </div>
        </VisitListRow>
      );
    }

    if (activeTab === 'locations') {
      return (
        <VisitListRow
          key={row._id}
          tabIndex={0}
          onClick={() => void openRowDetail('locations', row)}
          mobileTop={(
            <>
              <span className="truncate text-sm font-bold text-[var(--text-primary)]">{row.location}</span>
              <Badge tone="neutral" size="sm">{row.share}</Badge>
            </>
          )}
          mobileBottom={(
            <>
              <span>{row.source} · {row.visits} visits ({row.clientVisits} clients)</span>
              <ArrowRight className="h-3.5 w-3.5 text-[var(--text-muted)]" />
            </>
          )}
        >
          <div className="col-span-4 min-w-0">
            <p className="truncate text-sm font-bold text-[var(--text-primary)]">{row.location}</p>
            <p className="truncate text-xs text-[var(--text-secondary)]">Top page: {row.topPage}</p>
          </div>
          <div className="col-span-3 truncate text-sm text-[var(--text-primary)]">{row.source}</div>
          <div className="col-span-2 text-sm font-semibold text-[var(--text-primary)]">{row.visits}</div>
          <div className="col-span-2 text-sm text-[var(--text-secondary)]">
            {row.newVisitors} <span className="text-[var(--text-muted)]">/ {row.clientVisits}</span>
          </div>
          <div className="col-span-1 flex items-center justify-end gap-1">
            <Badge tone="neutral" size="sm">{row.share}</Badge>
          </div>
        </VisitListRow>
      );
    }

    return (
      <VisitListRow
        key={row._id}
        tabIndex={0}
        onClick={() => void openRowDetail('staff', row)}
        mobileTop={(
          <>
            <span className="truncate text-sm font-bold text-[var(--text-primary)]">{row.ipAddress}</span>
            <Badge tone={row.excluded ? 'pending' : 'success'} size="sm">
              {row.excluded ? 'Excluded' : 'Counted'}
            </Badge>
          </>
        )}
        mobileBottom={(
          <>
            <span>{row.actorType} · {row.visits} visits · {row.lastSeen}</span>
            <ArrowRight className="h-3.5 w-3.5 text-[var(--text-muted)]" />
          </>
        )}
      >
        <div className="col-span-4 min-w-0">
          <p className="truncate text-sm font-bold text-[var(--text-primary)]">{row.ipAddress}</p>
          <p className="truncate text-xs text-[var(--text-secondary)]">{row.label}</p>
        </div>
        <div className="col-span-3 truncate text-sm text-[var(--text-primary)]">{row.actorType}</div>
        <div className="col-span-2 text-sm font-semibold text-[var(--text-primary)]">{row.visits}</div>
        <div className="col-span-2">
          <Badge tone={row.excluded ? 'pending' : 'success'} size="sm">
            {row.excluded ? 'Excluded' : 'Counted'}
          </Badge>
        </div>
        <div className="col-span-1 flex items-center justify-end text-xs text-[var(--text-secondary)]">
          {row.lastSeen}
        </div>
      </VisitListRow>
    );
  };

  return (
    <div className="relative min-h-[calc(100vh-4rem)] overflow-hidden px-4 py-5 sm:px-6 sm:py-8 lg:px-8">
      <div className="pointer-events-none absolute inset-0 bg-[var(--scrim)]" />

      <div className="relative mx-auto flex max-w-7xl flex-col gap-6 sm:gap-8">
        <AdminPageHeader
          badge="Live Backend Analytics"
          badgeIcon={Activity}
          title="Website Visits"
          subtitle="Track public website pages, new vs returning IPs, client visits, and keep staff browsing excluded."
          actions={(
            <>
              <GlassButton
                size="md"
                variant={report?.staffBrowserMarked ? 'primary' : 'glass'}
                disabled={staffBusy}
                onClick={() => void handleToggleStaffBrowser()}
              >
                <ShieldCheck size={16} />
                {report?.staffBrowserMarked ? 'Staff Browser Marked' : 'Mark Browser as Staff'}
              </GlassButton>
              <GlassButton size="md" onClick={() => void loadReport({ silent: true })} disabled={loading || refreshing}>
                <RefreshCw size={16} className={refreshing ? 'animate-spin' : ''} />
                Refresh
              </GlassButton>
            </>
          )}
        />

        <Surface size="compact" radius="panel" className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {DATE_RANGES.map((option) => (
              <GlassButton
                key={option.value}
                size="sm"
                variant={dateRange === option.value ? 'primary' : 'glass'}
                onClick={() => setDateRange(option.value)}
              >
                {option.label}
              </GlassButton>
            ))}
          </div>

          <div className="flex flex-1 flex-wrap items-center justify-end gap-2 sm:flex-initial">
            <div className="relative min-w-[14rem] flex-1 sm:w-64 sm:flex-initial">
              <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
              <input
                type="search"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder={TAB_SEARCH_CONFIG[activeTab].placeholder}
                className="w-full rounded-full border border-[var(--glass-border)] bg-[var(--glass-bg)] py-1.5 pl-9 pr-8 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[var(--nav-active-bg)]"
              />
              {searchTerm ? (
                <button
                  type="button"
                  onClick={() => setSearchTerm('')}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                >
                  <X size={14} />
                </button>
              ) : null}
            </div>

            <GlassButton
              size="sm"
              variant={includeStaff ? 'primary' : 'glass'}
              onClick={() => setIncludeStaff((prev) => !prev)}
            >
              <ShieldCheck size={14} />
              {includeStaff ? `Staff Included (+${summary.staffVisits})` : `Staff Excluded (${summary.staffVisits})`}
            </GlassButton>
          </div>
        </Surface>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5 sm:gap-4">
          <AdminStatCard
            icon={Globe}
            label="Total Public Visits"
            value={count(summary.totalVisits)}
            helper={includeStaff ? 'Includes staff visits' : `${summary.staffVisits} staff visits kept out`}
          />
          <AdminStatCard
            icon={UserPlus}
            label="New Visitors"
            value={count(summary.newVisitors)}
            helper="First-time new IP visits"
          />
          <AdminStatCard
            icon={Users}
            label="Returning Visitors"
            value={count(summary.returningVisitors)}
            helper="Same IP repeat visits"
          />
          <AdminStatCard
            icon={UserCheck}
            label="Client Visits"
            value={count(summary.clientVisits)}
            helper="Signed-in clients on public site"
            onClick={() => setActiveTab('clients')}
          />
          <AdminStatCard
            icon={MousePointerClick}
            label="Main Click Rate"
            value={count(summary.clickRate)}
            helper={`${summary.mainClicks} key CTA clicks`}
          />
        </div>

        <WorkspacePanel
          title="Visitor Breakdown"
          icon={MapPin}
          actions={<Badge tone="neutral" size="sm">Click any row for details</Badge>}
        >
          <AdminWorkspaceTabs
            tabs={VISIT_TABS}
            activeTab={activeTab}
            onChange={(nextTab) => {
              setActiveTab(nextTab);
              setSearchTerm('');
            }}
            onEnterContent={() => listAreaRef.current?.focus()}
            ariaLabel="Website visit sections"
          />

          <div ref={listAreaRef} tabIndex={-1} className="space-y-5 p-0 outline-none sm:p-5">
            <AdminWorkspaceList
              columns={TAB_COLUMNS[activeTab]}
              loading={loading}
              updating={refreshing}
              emptyText="No website visit data recorded for this period yet."
              items={activeRows}
              renderRow={renderTabRow}
            />

            {activeTab === 'pages' && sections.length > 0 ? (
              <Surface tone="subtle" size="compact" radius="panel">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-base font-semibold text-[var(--text-primary)]">
                      Homepage Section Reach &amp; Clicks (/)
                    </h3>
                    <p className="text-xs text-[var(--text-secondary)]">
                      Shows how far visitors scroll across the 7 sections on your homepage and which sections convert best.
                    </p>
                  </div>
                  <Badge tone="neutral" size="sm">7 Homepage Sections</Badge>
                </div>

                <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                  {sections.map((section) => (
                    <Surface key={section._id} tone="base" size="compact" radius="card">
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-sm font-semibold text-[var(--text-primary)]">{section.name}</p>
                        <Badge tone="neutral" size="sm">{section.reachRate}</Badge>
                      </div>
                      <div className="mt-2 flex items-center justify-between text-xs text-[var(--text-secondary)]">
                        <span>{section.views} views</span>
                        <span>{section.clicks} clicks ({section.clickRate})</span>
                      </div>
                    </Surface>
                  ))}
                </div>
              </Surface>
            ) : null}
          </div>
        </WorkspacePanel>
      </div>

      <WebsiteVisitDetailModal
        item={selectedItem}
        detail={detailData}
        loading={detailLoading}
        ipBusy={ipBusy}
        onToggleIpExclusion={(ipRow) => void handleToggleIpExclusion(ipRow)}
        onClose={() => {
          setSelectedItem(null);
          setDetailData(null);
        }}
      />
    </div>
  );
};

export default AdminWebsiteVisitsPage;
