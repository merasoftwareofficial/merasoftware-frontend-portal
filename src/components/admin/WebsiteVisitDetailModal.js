import React from 'react';
import { Globe, MousePointerClick, ShieldCheck, UserCheck } from 'lucide-react';
import Modal from '../Modal';
import Surface from '../Surface';
import Badge from '../Badge';
import GlassButton from '../GlassButton';
import Spinner from '../Spinner';

/**
 * Detail dialog for any clicked row on the Admin Website Visits screen
 * (Public Page, Client & Portal, Location & Source, or Staff & IP Activity).
 */
const WebsiteVisitDetailModal = ({ item, detail, loading, ipBusy, onToggleIpExclusion, onClose }) => {
  if (!item) return null;

  const { kind, data } = item;
  const title = data.title || data.name || data.location || data.ipAddress || 'Visit Details';
  const eyebrow = kind === 'pages'
    ? `Public Page · ${data.path || '/'}`
    : kind === 'clients'
      ? `Client & Portal · ${data.businessName || 'Client'}`
      : kind === 'locations'
        ? `Traffic Source · ${data.source || 'Source'}`
        : `IP & Staff Check · ${data.actorType || 'Activity'}`;

  const summaryTiles = buildDetailTiles(kind, data);
  const pagesViewed = detail?.pagesViewed?.length ? detail.pagesViewed : data.pagesViewed;
  const topButtons = detail?.topButtons?.length ? detail.topButtons : data.topButtons;
  const recentEvents = detail?.recentEvents || [];

  return (
    <Modal
      open={Boolean(item)}
      onClose={onClose}
      eyebrow={eyebrow}
      title={title}
      size="lg"
      footer={(
        <div className="flex flex-wrap items-center justify-between gap-3">
          {kind === 'staff' && onToggleIpExclusion ? (
            <GlassButton
              size="md"
              variant={data.excluded ? 'glass' : 'primary'}
              disabled={ipBusy}
              onClick={() => onToggleIpExclusion(data)}
            >
              <ShieldCheck size={16} />
              {data.excluded ? 'Count This IP as Public' : 'Exclude This IP as Staff'}
            </GlassButton>
          ) : (
            <Badge tone="neutral" size="sm">Last 30 days log</Badge>
          )}
          <GlassButton size="md" onClick={onClose}>Close</GlassButton>
        </div>
      )}
    >
      <div className="space-y-5 pb-2">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {summaryTiles.map((tile) => (
            <Surface key={tile.label} tone="subtle" size="compact" radius="card">
              <p className="text-xs font-bold uppercase tracking-wide text-[var(--text-secondary)]">
                {tile.label}
              </p>
              <p className="mt-1 text-lg font-bold text-[var(--text-primary)]">{tile.value}</p>
            </Surface>
          ))}
        </div>

        {Array.isArray(pagesViewed) && pagesViewed.length > 0 ? (
          <Surface tone="subtle" size="compact" radius="card">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-[var(--text-secondary)]">
              <Globe size={14} />
              Pages Checked
            </div>
            <div className="mt-2.5 flex flex-wrap gap-2">
              {pagesViewed.map((pageLabel) => (
                <Badge key={pageLabel} tone="neutral" size="sm">{pageLabel}</Badge>
              ))}
            </div>
          </Surface>
        ) : null}

        {Array.isArray(topButtons) && topButtons.length > 0 ? (
          <Surface tone="subtle" size="compact" radius="card">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-[var(--text-secondary)]">
              <MousePointerClick size={14} />
              Main Button Clicks
            </div>
            <div className="mt-3 space-y-2">
              {topButtons.map((btn) => (
                <div
                  key={btn.label}
                  className="flex items-center justify-between rounded-xl border border-[var(--glass-border)] bg-[var(--glass-bg)] px-3 py-2 text-sm"
                >
                  <span className="font-medium text-[var(--text-primary)]">{btn.label}</span>
                  <Badge tone="success" size="sm">{btn.clicks} clicks</Badge>
                </div>
              ))}
            </div>
          </Surface>
        ) : null}

        <Surface tone="subtle" size="compact" radius="card">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-[var(--text-secondary)]">
            {kind === 'staff' ? <ShieldCheck size={14} /> : <UserCheck size={14} />}
            Recent Visit Timeline
          </div>

          {loading ? (
            <div className="flex items-center justify-center py-6">
              <Spinner size="inline" className="h-5 w-5 portal-spinner--accent" />
            </div>
          ) : recentEvents.length === 0 ? (
            <p className="mt-3 text-xs text-[var(--text-muted)]">
              No recent visit entries found in this date range.
            </p>
          ) : (
            <div className="mt-3 space-y-2">
              {recentEvents.map((event, idx) => (
                <div
                  key={`${event.actor}-${idx}`}
                  className="rounded-xl border border-[var(--glass-border)] bg-[var(--glass-bg)] px-3 py-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-[var(--text-primary)]">{event.actor}</span>
                    <span className="text-xs text-[var(--text-muted)]">{event.time}</span>
                  </div>
                  <p className="mt-1 text-xs text-[var(--text-secondary)]">{event.detail}</p>
                </div>
              ))}
            </div>
          )}
        </Surface>
      </div>
    </Modal>
  );
};

function buildDetailTiles(kind, data) {
  if (kind === 'pages') {
    return [
      { label: 'Total Views', value: data.views ?? 0 },
      { label: 'New Visitors', value: data.newVisitors ?? 0 },
      { label: 'Client Visits', value: data.clientVisits ?? 0 },
      { label: 'Click Rate', value: data.clickRate || '0.0%' },
    ];
  }
  if (kind === 'clients') {
    return [
      { label: 'Public Visits', value: data.publicVisits ?? 0 },
      { label: 'Portal Visits', value: data.portalVisits ?? 0 },
      { label: 'Last Page', value: data.lastPage || '/' },
      { label: 'Last Seen', value: data.lastSeen || '—' },
    ];
  }
  if (kind === 'locations') {
    return [
      { label: 'Total Visits', value: data.visits ?? 0 },
      { label: 'New Visitors', value: data.newVisitors ?? 0 },
      { label: 'Client Visits', value: data.clientVisits ?? 0 },
      { label: 'Traffic Share', value: data.share || '0.0%' },
    ];
  }
  return [
    { label: 'Visits', value: data.visits ?? 0 },
    { label: 'Active Days', value: data.uniqueDays ?? 0 },
    { label: 'Location', value: data.location || 'Unknown' },
    { label: 'Public Count', value: data.excluded ? 'Excluded' : 'Included' },
  ];
}

export default WebsiteVisitDetailModal;
