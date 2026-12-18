import React, { useState } from "react";
import { Plus } from "lucide-react";
import { ProjectCategoryDialog } from "../components/admin/ProjectCategoryDialog";
import AdminPageHeader from "../components/admin/AdminPageHeader";
import DataSpinner from "../components/admin/DataSpinner";
import Surface from "../components/Surface";
import GlassButton from "../components/GlassButton";
import Badge from "../components/Badge";
import useProjectCategories from "../hooks/useProjectCategories";

// Project Categories — the admin side of the category SSOT (backend helpers/projectCategories.js).
// A category's key is permanent (orders store it), so it is set once and categories are archived,
// never deleted. Locked categories feed the customer website questionnaire and stay active.

const formatPrice = (value) => `₹${Number(value).toLocaleString("en-IN")}`;
const usageText = (usage = {}) =>
  `${usage.projects || 0} projects · ${usage.features || 0} features · ${usage.packages || 0} packages · ${usage.plans || 0} plans`;

const AdminCategoryBasePricePage = () => {
  const { categories, loading, error, reload } = useProjectCategories("admin");
  const [editing, setEditing] = useState(null); // null = closed, "new" = create, otherwise the entry
  const [showArchived, setShowArchived] = useState(false);

  const archivedCount = categories.filter((entry) => entry.status === "archived").length;
  const visible = categories.filter((entry) => showArchived || entry.status !== "archived");
  const nextSortOrder = Math.min(9999, categories.reduce((max, entry) => Math.max(max, entry.sortOrder < 9999 ? entry.sortOrder : 0), 0) + 1);

  const handleSaved = () => {
    setEditing(null);
    reload();
  };

  return (
    <div className="relative min-h-[calc(100vh-4rem)] overflow-hidden px-4 py-5 sm:px-6 sm:py-8 lg:px-8">
      <div className="pointer-events-none absolute inset-0 bg-[var(--scrim)]" />

      <div className="relative mx-auto flex max-w-7xl flex-col gap-6 sm:gap-8">
        <AdminPageHeader
          title="Project Categories"
          subtitle="Every project category in one place: name, base price, timeline start and who can order it. Used by project creation, features, packages and website offers."
          actions={(
            <GlassButton
              variant="primary"
              size="md"
              onClick={() => setEditing("new")}
            >
              <Plus size={16} />
              Add Category
            </GlassButton>
          )}
        />

        <Surface radius="panel" sheen className="overflow-hidden">
          <div className="relative flex flex-wrap items-center justify-between gap-3 border-b border-[var(--glass-border)] bg-[var(--glass-bg-subtle)] px-4 py-3.5 sm:px-6">
            <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--text-muted)]">
              {loading ? "Loading..." : `${visible.length} ${visible.length === 1 ? "category" : "categories"}`}
            </p>
            {archivedCount ? (
              <label className="flex cursor-pointer items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
                <input
                  type="checkbox"
                  className="h-4 w-4 rounded border-[var(--glass-border-strong)] accent-[var(--nav-active-bg)]"
                  checked={showArchived}
                  onChange={(event) => setShowArchived(event.target.checked)}
                />
                Show archived ({archivedCount})
              </label>
            ) : null}
          </div>

          <div className="relative p-3 sm:p-6">
            {loading ? (
              <DataSpinner label="Loading categories..." />
            ) : error ? (
              <div role="alert" className="space-y-3 rounded-2xl border border-[var(--danger-border)] bg-[var(--danger-bg)] p-4 text-sm text-[var(--danger-fg)]">
                <p>{error}</p>
                <GlassButton size="sm" onClick={reload}>Try again</GlassButton>
              </div>
            ) : (
              <div className="overflow-hidden rounded-2xl border border-[var(--glass-border)] bg-[var(--glass-bg-subtle)]">
                <div className="hidden grid-cols-12 gap-3 border-b border-[var(--glass-border)] bg-[var(--glass-bg)] px-5 py-3 text-xs font-bold uppercase tracking-[0.14em] text-[var(--text-muted)] md:grid">
                  <div className="col-span-5">Category</div>
                  <div className="col-span-2">Base Price</div>
                  <div className="col-span-4">Used in</div>
                  <div className="col-span-1 text-right">Open</div>
                </div>
                <div className="divide-y divide-[var(--glass-border)]">
                  {visible.map((entry) => (
                    <button
                      key={entry.category}
                      type="button"
                      onClick={() => setEditing(entry)}
                      className={`grid w-full grid-cols-1 gap-2 px-4 py-3.5 text-left transition outline-none hover:bg-[var(--glass-bg-hover)] focus-visible:bg-[var(--glass-bg-hover)] sm:px-5 sm:py-4 md:grid-cols-12 md:items-center md:gap-3 ${entry.status === "archived" ? "opacity-60" : ""}`}
                    >
                      <div className="md:col-span-5">
                        <p className="text-sm font-bold text-[var(--text-primary)] sm:text-base">{entry.label}</p>
                        <p className="mt-0.5 font-mono text-xs text-[var(--text-muted)]">{entry.category}</p>
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {entry.status === "archived" ? <Badge tone="neutral" size="sm">Archived</Badge> : null}
                          {entry.locked ? <Badge tone="neutral" size="sm">Locked</Badge> : null}
                          <Badge tone={entry.customerSelectable ? "success" : "neutral"} size="sm">
                            {entry.customerSelectable ? "Customers can order" : "Admin only"}
                          </Badge>
                        </div>
                      </div>
                      <div className="md:col-span-2">
                        {entry.configured
                          ? <p className="text-sm font-semibold text-[var(--text-primary)]">{formatPrice(entry.basePrice)}</p>
                          : <Badge tone="pending" size="sm">Not configured</Badge>}
                      </div>
                      <div className="md:col-span-4">
                        <p className="text-xs text-[var(--text-secondary)]">{usageText(entry.usage)}</p>
                      </div>
                      <div className="hidden justify-end md:col-span-1 md:flex">
                        <span className="text-xs font-semibold text-[var(--text-muted)]">Open</span>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </Surface>

        {editing ? (
          <ProjectCategoryDialog
            entry={editing === "new" ? null : editing}
            nextSortOrder={nextSortOrder}
            onCancel={() => setEditing(null)}
            onSaved={handleSaved}
          />
        ) : null}
      </div>
    </div>
  );
};

export default AdminCategoryBasePricePage;
