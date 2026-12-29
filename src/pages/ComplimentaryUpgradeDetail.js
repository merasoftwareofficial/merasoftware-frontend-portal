import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { toast } from 'sonner';
import { ArrowLeft, CheckCircle2, Clock3, Gift, Sparkles, Upload } from 'lucide-react';
import SummaryApi from '../common';
import DashboardLayout from '../components/DashboardLayout';
import Surface from '../components/Surface';
import Badge from '../components/Badge';
import GlassButton from '../components/GlassButton';
import UpdateRequestModal from '../components/UpdateRequestModal';
import UploadedDataList from '../components/UploadedDataList';
import { getOrderDisplayName } from '../helpers/orderPresentation';
import { goToCustomerReturn } from '../helpers/customerReturnNavigation';
import { downloadAuthenticatedFile } from '../helpers/downloadFile';
import {
  formatWorkType,
  formatUpgradeDateTime,
  formatUpgradeDuration,
  formatUpgradeTargetSummary,
  renderHighlightedServiceLine,
} from '../helpers/complimentaryUpgrade';

const ComplimentaryUpgradeDetail = ({ isAdminView = false }) => {
  const { orderId, upgradeId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const user = useSelector((state) => state?.user?.user);

  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [uploads, setUploads] = useState([]);
  const [uploadsLoading, setUploadsLoading] = useState(false);
  const [uploadsError, setUploadsError] = useState('');
  const [downloadingId, setDownloadingId] = useState('');
  const [statusBusyId, setStatusBusyId] = useState('');
  const [completing, setCompleting] = useState(false);
  const [uploadModalOpen, setUploadModalOpen] = useState(false);

  const Shell = isAdminView ? React.Fragment : DashboardLayout;
  const shellProps = isAdminView ? {} : { user };

  const fetchOrder = useCallback(async () => {
    try {
      setLoading(true);
      const response = await fetch(`${SummaryApi.orderDetails.url}/${orderId}`, { credentials: 'include' });
      const result = await response.json();
      if (result.success) setOrder(result.data);
      else setOrder(null);
    } catch (error) {
      console.error('Error loading upgrade details:', error);
      setOrder(null);
    } finally {
      setLoading(false);
    }
  }, [orderId]);

  const fetchUploads = useCallback(async () => {
    if (!orderId) return;
    try {
      setUploadsLoading(true);
      setUploadsError('');
      const response = await fetch(`${SummaryApi.orderUploads.url}/${orderId}/uploads`, { credentials: 'include' });
      const result = await response.json();
      if (!result.success) throw new Error(result.message || 'Could not load uploads');
      const rows = Array.isArray(result.data) ? result.data : [];
      setUploads(rows.filter((item) => String(item.upgradeId || '') === String(upgradeId)));
    } catch (error) {
      setUploadsError(error.message || 'Could not load uploads');
    } finally {
      setUploadsLoading(false);
    }
  }, [orderId, upgradeId]);

  useEffect(() => {
    fetchOrder();
    fetchUploads();
  }, [fetchOrder, fetchUploads]);

  const upgrade = useMemo(
    () => (order?.complimentaryUpgrades || []).find((item) => String(item._id) === String(upgradeId)) || null,
    [order?.complimentaryUpgrades, upgradeId]
  );

  const handleBack = () => {
    if (isAdminView) navigate(-1);
    else goToCustomerReturn(navigate, location, `/project-details/${orderId}`);
  };

  const handleComplete = async () => {
    try {
      setCompleting(true);
      const response = await fetch(`${SummaryApi.complimentaryUpgrade.url}/${orderId}/complimentary-upgrades/${upgradeId}/complete`, {
        method: SummaryApi.complimentaryUpgrade.method,
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      const result = await response.json();
      if (!result.success) {
        toast.error(result.message || 'Could not complete complimentary upgrade');
        return;
      }
      toast.success('Complimentary upgrade completed');
      await fetchOrder();
    } catch (error) {
      console.error('Error completing upgrade:', error);
      toast.error('Could not complete complimentary upgrade');
    } finally {
      setCompleting(false);
    }
  };

  const handleDownloadUpload = async (attempt) => {
    if (!attempt?.id || downloadingId) return;
    try {
      setDownloadingId(attempt.id);
      await downloadAuthenticatedFile(`${SummaryApi.downloadUploadZip.url}/${attempt.id}/download`, `upgrade-data-${attempt.id}.zip`);
    } catch (error) {
      toast.error(error.message || 'Could not download upload');
    } finally {
      setDownloadingId('');
    }
  };

  const handleSetUploadStatus = async (attempt, status, note) => {
    try {
      setStatusBusyId(attempt.id);
      const response = await fetch(`${SummaryApi.adminUploadStatus.url}/${attempt.id}/status`, {
        method: SummaryApi.adminUploadStatus.method,
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status, note }),
      });
      const result = await response.json();
      if (!result.success) throw new Error(result.message || 'Could not update upload status');
      toast.success('Upload status updated');
      await fetchUploads();
      return true;
    } catch (error) {
      toast.error(error.message || 'Could not update upload status');
      return false;
    } finally {
      setStatusBusyId('');
    }
  };

  if (loading) {
    return (
      <Shell {...shellProps}>
        <div className="flex min-h-[60vh] items-center justify-center p-6 text-base text-[var(--text-secondary)]">
          Loading complimentary upgrade…
        </div>
      </Shell>
    );
  }

  if (!order || !upgrade) {
    return (
      <Shell {...shellProps}>
        <div className="mx-auto max-w-3xl px-4 py-12 text-center">
          <Surface tone="strong" radius="panel" className="p-8">
            <h1 className="text-xl font-bold text-[var(--text-primary)]">Complimentary upgrade not found</h1>
            <p className="mt-2 text-sm text-[var(--text-secondary)]">This upgrade may have been removed or you do not have access to it.</p>
            <GlassButton onClick={handleBack} className="mt-5">
              <ArrowLeft className="h-4 w-4" /> Go back
            </GlassButton>
          </Surface>
        </div>
      </Shell>
    );
  }

  const isInProgress = upgrade.status === 'in_progress';
  const duration = formatUpgradeDuration(upgrade.startedAt, upgrade.completedAt || new Date());
  const targetSummary = formatUpgradeTargetSummary(upgrade);
  const projectName = getOrderDisplayName(order, 'Project');

  return (
    <Shell {...shellProps}>
      <div className={isAdminView ? 'w-full bg-slate-50 px-4 py-6 sm:px-6 lg:px-8' : 'relative min-h-[calc(100vh-4rem)] overflow-hidden px-4 py-8 sm:px-6 lg:px-8 lg:py-12'}>
        {!isAdminView && <div className="pointer-events-none absolute inset-0 bg-[var(--scrim)]" />}
        <div className="relative mx-auto flex w-full max-w-5xl flex-col gap-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={handleBack}
              className={isAdminView
                ? 'inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-100'
                : 'inline-flex items-center gap-2 rounded-2xl border border-[var(--glass-border)] bg-[var(--glass-bg)] px-4 py-2.5 text-sm font-semibold text-[var(--text-primary)] backdrop-blur-md transition hover:bg-[var(--glass-bg-strong)]'}
            >
              <ArrowLeft className="h-4 w-4" /> Back
            </button>

            {isAdminView && isInProgress && (
              <button
                type="button"
                disabled={completing}
                onClick={handleComplete}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-60"
              >
                <CheckCircle2 className="h-4 w-4" />
                {completing ? 'Completing…' : 'Mark Completed'}
              </button>
            )}
          </div>

          <Surface tone="strong" radius="panel" className="p-6 sm:p-7">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.16em] text-[var(--eyebrow-fg)]">
                    <Gift className="h-4 w-4" /> {projectName}
                  </span>
                </div>
                <h1 className="mt-2 text-2xl font-bold tracking-tight text-[var(--text-primary)] sm:text-3xl">
                  Complimentary Upgrade #{upgrade.upgradeNumber || 1}
                </h1>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <Badge tone={isInProgress ? 'pending' : 'success'}>
                    {isInProgress ? 'In Progress' : 'Completed'}
                  </Badge>
                  <Badge tone="neutral">{formatWorkType(upgrade.workType)}</Badge>
                  <Badge tone="success">Complimentary · Free</Badge>
                  {targetSummary && <Badge tone={targetSummary.tone}>{targetSummary.statusText}</Badge>}
                </div>
              </div>
            </div>

            <div className={`mt-5 grid grid-cols-1 gap-3 ${targetSummary ? 'sm:grid-cols-2 lg:grid-cols-4' : 'sm:grid-cols-3'}`}>
              <div className="rounded-2xl border border-[var(--glass-border)] bg-[var(--glass-bg-subtle)] px-4 py-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-[var(--text-secondary)]">Started</p>
                <p className="mt-1 flex items-center gap-1.5 text-sm font-semibold text-[var(--text-primary)]">
                  <Clock3 className="h-4 w-4 text-[var(--text-secondary)]" />
                  {formatUpgradeDateTime(upgrade.startedAt)}
                </p>
              </div>
              <div className="rounded-2xl border border-[var(--glass-border)] bg-[var(--glass-bg-subtle)] px-4 py-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-[var(--text-secondary)]">
                  {isInProgress ? 'Time elapsed' : 'Completed'}
                </p>
                <p className="mt-1 text-sm font-semibold text-[var(--text-primary)]">
                  {isInProgress ? (duration || 'Just started') : formatUpgradeDateTime(upgrade.completedAt)}
                </p>
              </div>
              <div className="rounded-2xl border border-[var(--glass-border)] bg-[var(--glass-bg-subtle)] px-4 py-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-[var(--text-secondary)]">Total duration</p>
                <p className="mt-1 text-sm font-semibold text-[var(--text-primary)]">{duration || '—'}</p>
              </div>
              {targetSummary && (
                <div className="rounded-2xl border border-[var(--glass-border)] bg-[var(--glass-bg-subtle)] px-4 py-3">
                  <p className="text-xs font-semibold uppercase tracking-wide text-[var(--text-secondary)]">Expected delivery</p>
                  <p className="mt-1 text-sm font-semibold text-[var(--text-primary)]">
                    {targetSummary.targetDateTimeText}
                  </p>
                  <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                    {targetSummary.statusText}
                  </p>
                </div>
              )}
            </div>

            <div className="mt-6 border-t border-[var(--glass-border)] pt-5">
              <h2 className="text-lg font-semibold text-[var(--text-primary)]">Services &amp; changes included</h2>
              <ul className="mt-3 space-y-2.5">
                {(upgrade.services || []).map((line, index) => (
                  <li
                    key={index}
                    className="flex items-start gap-3 rounded-2xl border border-[var(--glass-border)] bg-[var(--glass-bg-subtle)] px-4 py-3 text-sm sm:text-base text-[var(--text-primary)]"
                  >
                    <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
                    <span>{renderHighlightedServiceLine(line)}</span>
                  </li>
                ))}
              </ul>
            </div>
          </Surface>

          <Surface tone="strong" radius="panel" className="p-6 sm:p-7">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-lg font-semibold text-[var(--text-primary)]">Uploaded data for this upgrade</h2>
                <p className="mt-1 text-sm text-[var(--text-secondary)]">
                  {isInProgress
                    ? 'Send files or instructions needed for this complimentary upgrade.'
                    : 'This complimentary upgrade is complete; uploads are closed.'}
                </p>
              </div>
              {!isAdminView && isInProgress && (
                <GlassButton variant="primary" onClick={() => setUploadModalOpen(true)}>
                  <Upload className="h-4 w-4" /> Upload Data
                </GlassButton>
              )}
            </div>

            <div className="mt-4">
              <UploadedDataList
                uploads={uploads}
                loading={uploadsLoading}
                error={uploadsError}
                theme={isAdminView ? 'light' : 'glass'}
                emptyText="No data uploaded for this upgrade yet."
                onDownload={handleDownloadUpload}
                downloadingId={downloadingId}
                showStatusHistory
                showNew={isAdminView}
                showUpgradeTag={false}
                onSetStatus={isAdminView ? handleSetUploadStatus : undefined}
                statusBusyId={statusBusyId}
              />
            </div>
          </Surface>
        </div>

        {uploadModalOpen && !isAdminView && (
          <UpdateRequestModal
            plan={order}
            upgradeId={upgrade._id}
            onClose={() => setUploadModalOpen(false)}
            onSubmitSuccess={() => {
              setUploadModalOpen(false);
              fetchUploads();
            }}
          />
        )}
      </div>
    </Shell>
  );
};

export default ComplimentaryUpgradeDetail;
