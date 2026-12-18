import { useResource } from '../hooks/useResource';
import { ADMIN_SETTINGS_CACHE } from '../utils/resourceCache';
import React, { useEffect, useState } from "react";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import SummaryApi from "../common";
import AdminPageHeader from "../components/admin/AdminPageHeader";
import Surface from "../components/Surface";
import GlassButton from "../components/GlassButton";

const AdminMoneyManagementPage = () => {

  const [saving, setSaving] = useState(false);
  const [rewardAmount, setRewardAmount] = useState("");

  const { loading, error } = useResource(SummaryApi.getAdminSettings.url, (next, initial) => {
    if (initial) setRewardAmount(String(next?.leadReferralRewardAmount ?? 0));
  }, { cache: ADMIN_SETTINGS_CACHE });
  useEffect(() => { if (error) toast.error(error); }, [error]);

  const handleSave = async (event) => {
    event.preventDefault();

    const amount = Number(rewardAmount);
    if (!Number.isFinite(amount) || amount < 0) {
      toast.error("Please enter a valid amount");
      return;
    }

    try {
      setSaving(true);
      const response = await fetch(SummaryApi.updateAdminSettings.url, {
        method: SummaryApi.updateAdminSettings.method,
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ leadReferralRewardAmount: amount }),
      });
      const result = await response.json();
      if (!result.success) {
        toast.error(result.message || "Failed to update settings");
        return;
      }
      toast.success("Settings updated");
      setRewardAmount(String(result.data?.leadReferralRewardAmount ?? amount));
    } catch (error) {
      console.error("Error updating admin settings:", error);
      toast.error("Error updating settings");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="relative min-h-[calc(100vh-4rem)] overflow-hidden px-4 py-5 sm:px-6 sm:py-8 lg:px-8">
      <div className="pointer-events-none absolute inset-0 bg-[var(--scrim)]" />

      <div className="relative mx-auto flex max-w-7xl flex-col gap-6 sm:gap-8">
        <AdminPageHeader
          title="Money Management"
          subtitle="Configure admin-editable amounts used across the platform."
        />

        <Surface radius="panel" sheen className="overflow-hidden">
          <div className="relative p-4 sm:p-6">
            {loading ? (
              <div className="flex items-center justify-center py-12 text-[var(--text-muted)]">
                <Loader2 className="animate-spin" size={28} />
              </div>
            ) : (
              <div className="max-w-xl rounded-2xl border border-[var(--glass-border)] bg-[var(--glass-bg-subtle)] p-5 sm:p-6">
                <h3 className="text-xs font-bold uppercase tracking-[0.12em] text-[var(--text-muted)]">Lead Reference Reward</h3>
                <p className="mt-1.5 text-sm text-[var(--text-secondary)]">
                  Amount instantly credited to a customer&apos;s wallet when a new lead is linked to them via the Add Lead &quot;Reference&quot; source.
                </p>

                <form onSubmit={handleSave} className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
                  <div className="flex-1">
                    <label className="mb-1.5 block text-sm font-semibold text-[var(--text-primary)]">Reward Amount (₹)</label>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      value={rewardAmount}
                      onChange={(e) => setRewardAmount(e.target.value)}
                      className="w-full rounded-xl border border-[var(--glass-border)] bg-[var(--glass-bg)] px-4 py-2.5 text-sm text-[var(--text-primary)] outline-none transition focus:border-[var(--nav-active-bg)] focus:bg-[var(--glass-bg-strong)] sm:text-base"
                    />
                  </div>
                  <GlassButton
                    type="submit"
                    variant="primary"
                    size="md"
                    disabled={saving}
                    className="disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {saving ? "Saving..." : "Save"}
                  </GlassButton>
                </form>
              </div>
            )}
          </div>
        </Surface>
      </div>
    </div>
  );
};

export default AdminMoneyManagementPage;
