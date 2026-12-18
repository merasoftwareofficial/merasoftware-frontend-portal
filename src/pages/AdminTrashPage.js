import { useListState } from '../hooks/useListState';
import { useResource } from '../hooks/useResource';
import { ADMIN_TRASH_CACHE } from '../utils/resourceCache';
import { useListScroll } from '../hooks/useListScroll';
import React, { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { ArrowUpDown, Loader2, RefreshCw, RotateCcw, Search, Trash2 } from "lucide-react";
import SummaryApi from "../common";
import AdminPageHeader from "../components/admin/AdminPageHeader";
import AdminWorkspaceList from "../components/admin/AdminWorkspaceList";
import Surface from "../components/Surface";
import GlassButton from "../components/GlassButton";
import Badge from "../components/Badge";
import Modal from "../components/Modal";
import { leadStatusLabel } from "../helpers/leadStatuses";

const formatDate = (value) => {
  if (!value) return "N/A";
  return new Date(value).toLocaleDateString("en-IN");
};

const sortOptions = [
  { value: "deletedDesc", label: "Deleted: Newest" },
  { value: "deletedAsc", label: "Deleted: Oldest" },
  { value: "daysLeftAsc", label: "Days Left: Least" },
  { value: "nameAsc", label: "Name: A-Z" },
];

const AdminTrashPage = () => {
  const [items, setItems] = useState([]);


  const [{ searchTerm, sortBy }, updateList] = useListState({ searchTerm: "", sortBy: "deletedDesc" });
  const setSearchTerm = value => updateList({ searchTerm: value });
  const setSortBy = value => updateList({ sortBy: value });
  // searchTerm is URL navigation state.
  // sortBy is URL navigation state.
  const [busyKey, setBusyKey] = useState(null); // `${type}:${id}` while restoring/purging
  const [toPurge, setToPurge] = useState(null);

  const { loading, refreshing, error, refresh: fetchTrash } = useResource(SummaryApi.getTrash.url, next => setItems(next || []), { cache: ADMIN_TRASH_CACHE });
  useListScroll(!loading);
  const handleRefresh = () => fetchTrash();
  useEffect(() => { if (error) toast.error(error); }, [error]);

  const handleRestore = async (item) => {
    const key = `${item.type}:${item._id}`;
    if (busyKey) return;
    try {
      setBusyKey(key);
      const response = await fetch(`${SummaryApi.restoreTrash.url}/${item.type}/${item._id}/restore`, {
        method: SummaryApi.restoreTrash.method,
        credentials: "include",
        headers: { "Content-Type": "application/json" },
      });
      const result = await response.json();
      if (!result.success) {
        toast.error(result.message || "Failed to restore");
        return;
      }
      toast.success(item.type === "client" ? "Client restored" : "Lead restored");
      await fetchTrash();
    } catch (error) {
      console.error("Error restoring:", error);
      toast.error("Error restoring");
    } finally {
      setBusyKey(null);
    }
  };

  const confirmPurge = async () => {
    const item = toPurge;
    if (!item || busyKey) return;
    const key = `${item.type}:${item._id}`;
    try {
      setBusyKey(key);
      const response = await fetch(`${SummaryApi.purgeTrash.url}/${item.type}/${item._id}`, {
        method: SummaryApi.purgeTrash.method,
        credentials: "include",
        headers: { "Content-Type": "application/json" },
      });
      const result = await response.json();
      if (!result.success) {
        toast.error(result.message || "Failed to delete permanently");
        return;
      }
      toast.success("Permanently deleted");
      setToPurge(null);
      await fetchTrash();
    } catch (error) {
      console.error("Error purging:", error);
      toast.error("Error deleting permanently");
    } finally {
      setBusyKey(null);
    }
  };

  const displayedItems = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    let result = items;

    if (query) {
      result = result.filter(
        (item) =>
          item.name?.toLowerCase().includes(query) ||
          item.email?.toLowerCase().includes(query) ||
          item.phone?.toLowerCase().includes(query)
      );
    }

    result = [...result].sort((left, right) => {
      const leftName = (left.name || "").toLowerCase();
      const rightName = (right.name || "").toLowerCase();
      const leftDeleted = new Date(left.deletedAt || 0).getTime();
      const rightDeleted = new Date(right.deletedAt || 0).getTime();

      switch (sortBy) {
        case "deletedAsc":
          return leftDeleted - rightDeleted;
        case "daysLeftAsc":
          return (left.daysLeft || 0) - (right.daysLeft || 0);
        case "nameAsc":
          return leftName.localeCompare(rightName, "en", { sensitivity: "base" });
        case "deletedDesc":
        default:
          return rightDeleted - leftDeleted;
      }
    });

    return result;
  }, [items, searchTerm, sortBy]);

  return (
    <div className="relative min-h-[calc(100vh-4rem)] overflow-hidden px-4 py-5 sm:px-6 sm:py-8 lg:px-8">
      <div className="pointer-events-none absolute inset-0 bg-[var(--scrim)]" />

      <div className="relative mx-auto flex max-w-7xl flex-col gap-6 sm:gap-8">
        <AdminPageHeader
          title="Trash"
          subtitle="Deleted leads and clients are kept here for 30 days. Restore anytime, or delete forever. Expired items are removed automatically."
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

        <Surface radius="panel" sheen className="overflow-hidden">
          <div className="relative flex flex-col gap-3 border-b border-[var(--glass-border)] bg-[var(--glass-bg-subtle)] px-4 py-4 sm:flex-row sm:items-center sm:px-6">
            <div className="relative flex-1">
              <Search className="absolute left-3.5 top-3 text-[var(--text-muted)]" size={18} />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search trash by name, email, or phone"
                className="w-full rounded-2xl border border-[var(--glass-border)] bg-[var(--glass-bg)] py-2.5 pl-10 pr-4 text-sm text-[var(--text-primary)] outline-none transition placeholder:text-[var(--text-muted)] focus:border-[var(--nav-active-bg)] focus:bg-[var(--glass-bg-strong)]"
              />
            </div>

            <div className="relative shrink-0">
              <ArrowUpDown className="pointer-events-none absolute left-3.5 top-3 text-[var(--text-muted)]" size={16} />
              <select
                aria-label="Sort trash"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                className="w-full rounded-2xl border border-[var(--glass-border)] bg-[var(--glass-bg)] py-2.5 pl-10 pr-4 text-sm font-semibold text-[var(--text-primary)] outline-none transition focus:border-[var(--nav-active-bg)] focus:bg-[var(--glass-bg-strong)] sm:w-auto"
              >
                {sortOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="relative p-3 sm:p-6">
            <AdminWorkspaceList
              columns={[
                { label: "Name", className: "col-span-12 lg:col-span-3" },
                { label: "Contact", className: "col-span-12 sm:col-span-6 lg:col-span-3" },
                { label: "Type", className: "col-span-6 lg:col-span-1" },
                { label: "Deleted", className: "col-span-6 lg:col-span-1" },
                { label: "Auto-delete", className: "col-span-6 lg:col-span-1" },
                { label: "Action", className: "col-span-12 text-right lg:col-span-3" },
              ]}
              loading={loading}
              updating={refreshing}
              emptyText="Trash is empty. Deleted leads and clients will appear here."
              items={displayedItems}
              footer={`Showing ${displayedItems.length} of ${items.length} items in Trash`}
              renderRow={(item, index) => {
                const key = `${item.type}:${item._id}`;
                const busy = busyKey === key;
                return (
                  <div
                    key={key}
                    className="grid w-full grid-cols-12 items-center gap-2.5 px-4 py-3.5 text-left sm:gap-3 sm:px-6 sm:py-4"
                  >
                    <div className="col-span-12 lg:col-span-3">
                      <p className="truncate text-sm font-bold text-[var(--text-primary)] sm:text-base">{index + 1}. {item.name || "N/A"}</p>
                      <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                        {item.type === "lead" ? `Lead · ${leadStatusLabel(item.status)}` : "Client"}
                      </p>
                    </div>
                    <div className="col-span-12 sm:col-span-6 lg:col-span-3 lg:flex lg:items-center">
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-[var(--text-primary)] sm:text-sm">{item.email || "N/A"}</p>
                        <p className="mt-0.5 truncate text-xs text-[var(--text-muted)]">{item.phone || "N/A"}</p>
                      </div>
                    </div>
                    <div className="col-span-6 lg:col-span-1 lg:flex lg:items-center">
                      <Badge tone={item.type === "client" ? "success" : "pending"} size="sm" className="capitalize">
                        {item.type}
                      </Badge>
                    </div>
                    <div className="col-span-6 lg:col-span-1 lg:flex lg:items-center">
                      <p className="text-xs font-semibold text-[var(--text-secondary)] sm:text-sm">{formatDate(item.deletedAt)}</p>
                    </div>
                    <div className="col-span-6 lg:col-span-1 lg:flex lg:items-center">
                      <Badge tone={item.daysLeft <= 3 ? "error" : "neutral"} size="sm">
                        {item.daysLeft} day{item.daysLeft === 1 ? "" : "s"} left
                      </Badge>
                    </div>

                    <div className="col-span-12 flex flex-wrap items-center justify-end gap-2 lg:col-span-3">
                      <GlassButton
                        size="sm"
                        onClick={() => handleRestore(item)}
                        disabled={busy}
                        className="disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        {busy ? <Loader2 size={14} className="animate-spin" /> : <RotateCcw size={14} />}
                        Restore
                      </GlassButton>
                      <GlassButton
                        size="sm"
                        onClick={() => setToPurge(item)}
                        disabled={busy}
                        className="border-[var(--danger-border)] text-[var(--danger-fg)] hover:bg-[var(--danger-bg)] disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        <Trash2 size={14} />
                        Delete Forever
                      </GlassButton>
                    </div>
                  </div>
                );
              }}
            />
          </div>
        </Surface>

        <Modal
          open={Boolean(toPurge)}
          onClose={() => !busyKey && setToPurge(null)}
          eyebrow="Permanent Deletion"
          title="Delete permanently?"
          size="sm"
          closeOnBackdrop={!busyKey}
        >
          <div className="flex flex-col items-center text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-[var(--danger-border)] bg-[var(--danger-bg)] text-[var(--danger-fg)]">
              <Trash2 size={22} />
            </div>
            <p className="mt-4 text-sm text-[var(--text-secondary)]">
              <span className="font-semibold text-[var(--text-primary)]">{toPurge?.name || "This record"}</span> will be permanently
              deleted. This action cannot be undone.
            </p>
          </div>
          <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <GlassButton
              variant="glass"
              size="md"
              onClick={() => !busyKey && setToPurge(null)}
              disabled={Boolean(busyKey)}
              className="disabled:cursor-not-allowed disabled:opacity-60"
            >
              Cancel
            </GlassButton>
            <GlassButton
              variant="glass"
              size="md"
              onClick={confirmPurge}
              disabled={Boolean(busyKey)}
              className="border-[var(--danger-border)] bg-[var(--danger-bg)] text-[var(--danger-fg)] hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {busyKey ? <Loader2 size={16} className="animate-spin" /> : <Trash2 size={16} />}
              {busyKey ? "Deleting..." : "Delete Forever"}
            </GlassButton>
          </div>
        </Modal>
      </div>
    </div>
  );
};

export default AdminTrashPage;
