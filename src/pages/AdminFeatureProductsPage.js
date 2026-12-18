import { useResource } from '../hooks/useResource';
import { ADMIN_CATALOG_CACHE } from '../utils/resourceCache';
import { invalidatePortalResources } from '../hooks/usePortalUpdates';
import React, { useEffect, useState } from "react";
import { toast } from "sonner";
import { Plus } from "lucide-react";
import SummaryApi from "../common";
import AdminPageHeader from "../components/admin/AdminPageHeader";
import DataSpinner from "../components/admin/DataSpinner";
import Surface from "../components/Surface";
import GlassButton from "../components/GlassButton";
import Badge from "../components/Badge";
import Modal from "../components/Modal";
import useProjectCategories from "../hooks/useProjectCategories";

const FEATURE_UPGRADE_CATEGORY = "feature_upgrades";

// compatibleWith[] carries the categories a feature is offered for; an EMPTY array
// means "all categories". The form exposes that as a two-way choice instead of
// making the admin reason about an empty list.
const CATEGORY_SCOPE_ALL = "all";
const CATEGORY_SCOPE_SELECTED = "selected";

const formInputClassName =
  "w-full rounded-xl border border-[var(--glass-border)] bg-[var(--glass-bg)] px-4 py-2.5 text-sm text-[var(--text-primary)] outline-none transition placeholder:text-[var(--text-muted)] focus:border-[var(--nav-active-bg)] focus:bg-[var(--glass-bg-strong)] sm:text-base";
const formLabelClassName = "mb-1.5 block text-sm font-semibold text-[var(--text-primary)]";

const FeatureEditForm = ({ feature, categories, onCancel, onSaved, onDeleted }) => {
  const isEditing = Boolean(feature?._id);
  const [serviceName, setServiceName] = useState(feature?.serviceName ?? "");
  const [sellingPrice, setSellingPrice] = useState(feature?.sellingPrice ?? feature?.price ?? "");
  const [description, setDescription] = useState(feature?.formattedDescriptions?.[0]?.content ?? "");
  const [termsText, setTermsText] = useState((Array.isArray(feature?.terms) ? feature.terms : []).join("\n"));
  const [isHidden, setIsHidden] = useState(Boolean(feature?.isHidden));
  const [isQuantityBased, setIsQuantityBased] = useState(Boolean(feature?.isQuantityBased));
  const existingCategories = Array.isArray(feature?.compatibleWith) ? feature.compatibleWith : [];
  const [categoryScope, setCategoryScope] = useState(
    existingCategories.length > 0 ? CATEGORY_SCOPE_SELECTED : CATEGORY_SCOPE_ALL
  );
  const [selectedCategories, setSelectedCategories] = useState(existingCategories);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  // Active categories, plus any archived one this feature is already tagged with so it stays visible.
  const categoryChoices = categories.filter(
    (entry) => entry.status === "active" || existingCategories.includes(entry.category)
  );

  const handleSubmit = async (event) => {
    event.preventDefault();

    if (!serviceName.trim()) {
      toast.error("Feature name is required.");
      return;
    }
    const numericPrice = Number(sellingPrice);
    if (!Number.isFinite(numericPrice) || numericPrice < 0) {
      toast.error("Price must be a non-negative number.");
      return;
    }
    const isScopedToSelection = categoryScope === CATEGORY_SCOPE_SELECTED;
    if (isScopedToSelection && selectedCategories.length === 0) {
      toast.error("Select at least one category, or choose All Categories.");
      return;
    }
    const termLines = termsText.split("\n").map((line) => line.trim()).filter(Boolean);
    if (termLines.length > 50 || termLines.some((line) => line.length > 1500)) {
      toast.error("Terms: at most 50 lines, each at most 1500 characters.");
      return;
    }

    const payload = {
      serviceName: serviceName.trim(),
      category: FEATURE_UPGRADE_CATEGORY,
      price: numericPrice,
      sellingPrice: numericPrice,
      formattedDescriptions: description.trim() ? [{ content: description.trim() }] : [],
      isHidden,
      // Quantity-based => the project form charges this price per unit and shows a
      // +/- counter. Never inferred from serviceName.
      isQuantityBased,
      // Empty array = offered for every category.
      compatibleWith: isScopedToSelection ? selectedCategories : [],
      // Terms & conditions, one per line: a package or custom project that includes this add-on gets them automatically.
      terms: termLines,
    };
    if (isEditing) payload._id = feature._id;

    setIsSubmitting(true);
    try {
      const apiConfig = isEditing ? SummaryApi.updateProduct : SummaryApi.uploadProduct;
      const response = await fetch(apiConfig.url, {
        method: apiConfig.method.toUpperCase(),
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const result = await response.json();
      if (!result.success) throw new Error(result.message || "Failed to save feature");
      toast.success(isEditing ? "Feature updated." : "Feature added.");
      onSaved?.();
    } catch (error) {
      console.error("Error saving feature:", error);
      toast.error(error.message || "Failed to save feature");
    } finally {
      setIsSubmitting(false);
    }
  };

  const toggleCategory = (value) => {
    setSelectedCategories((current) =>
      current.includes(value) ? current.filter((item) => item !== value) : [...current, value]
    );
  };

  const handleDelete = async () => {
    if (!isEditing) return;
    setIsDeleting(true);
    try {
      const response = await fetch(SummaryApi.deleteProduct.url, {
        method: SummaryApi.deleteProduct.method.toUpperCase(),
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ _id: feature._id }),
      });
      const result = await response.json();
      if (!result.success) throw new Error(result.message || "Failed to delete feature");
      toast.success("Feature deleted.");
      onDeleted?.();
    } catch (error) {
      console.error("Error deleting feature:", error);
      toast.error(error.message || "Failed to delete feature");
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit}>
      <div className="grid grid-cols-1 gap-4">
        <div>
          <label className={formLabelClassName}>Feature Name *</label>
          <input
            type="text"
            className={formInputClassName}
            value={serviceName}
            onChange={(event) => setServiceName(event.target.value)}
            placeholder="e.g. Extra Revision Round"
          />
        </div>

        <div>
          <label className={formLabelClassName}>
            {isQuantityBased ? "Price per unit (₹) *" : "Price (₹) *"}
          </label>
          <input
            type="number"
            min={0}
            className={formInputClassName}
            value={sellingPrice}
            onChange={(event) => setSellingPrice(event.target.value)}
          />
        </div>

        <div>
          <label className={formLabelClassName}>Description</label>
          <textarea
            className={formInputClassName}
            rows={3}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
          />
        </div>

        <div>
          <label className={formLabelClassName}>Terms &amp; conditions (one per line)</label>
          <textarea
            className={formInputClassName}
            rows={4}
            aria-label="Terms and conditions"
            value={termsText}
            onChange={(event) => setTermsText(event.target.value)}
          />
          <p className="mt-1 text-xs text-[var(--text-muted)]">Packages and custom projects that include this add-on show these terms automatically.</p>
        </div>

        <div className="rounded-2xl border border-[var(--glass-border)] bg-[var(--glass-bg-subtle)] p-4">
          <span className={formLabelClassName}>How is this feature charged?</span>
          <div className="mt-1 space-y-2.5">
            <label className="flex cursor-pointer items-start gap-2.5">
              <input
                type="radio"
                name="feature-quantity-mode"
                checked={!isQuantityBased}
                onChange={() => setIsQuantityBased(false)}
                className="mt-1 h-4 w-4 accent-[var(--nav-active-bg)]"
              />
              <span>
                <span className="block text-sm font-semibold text-[var(--text-primary)]">Single feature</span>
                <span className="block text-xs text-[var(--text-muted)]">
                  Selected once and charged at its own price.
                </span>
              </span>
            </label>
            <label className="flex cursor-pointer items-start gap-2.5">
              <input
                type="radio"
                name="feature-quantity-mode"
                checked={isQuantityBased}
                onChange={() => setIsQuantityBased(true)}
                className="mt-1 h-4 w-4 accent-[var(--nav-active-bg)]"
              />
              <span>
                <span className="block text-sm font-semibold text-[var(--text-primary)]">Quantity-based feature</span>
                <span className="block text-xs text-[var(--text-muted)]">
                  The project form shows a +/- counter and charges price x quantity.
                </span>
              </span>
            </label>
          </div>
        </div>

        <div className="rounded-2xl border border-[var(--glass-border)] bg-[var(--glass-bg-subtle)] p-4">
          <span className={formLabelClassName}>Available for</span>
          <div className="mt-1 space-y-2">
            <label className="flex cursor-pointer items-center gap-2.5">
              <input
                type="radio"
                name="feature-category-scope"
                checked={categoryScope === CATEGORY_SCOPE_ALL}
                onChange={() => setCategoryScope(CATEGORY_SCOPE_ALL)}
                className="h-4 w-4 accent-[var(--nav-active-bg)]"
              />
              <span className="text-sm font-semibold text-[var(--text-primary)]">All categories</span>
            </label>
            <label className="flex cursor-pointer items-center gap-2.5">
              <input
                type="radio"
                name="feature-category-scope"
                checked={categoryScope === CATEGORY_SCOPE_SELECTED}
                onChange={() => setCategoryScope(CATEGORY_SCOPE_SELECTED)}
                className="h-4 w-4 accent-[var(--nav-active-bg)]"
              />
              <span className="text-sm font-semibold text-[var(--text-primary)]">Selected categories</span>
            </label>
          </div>

          {categoryScope === CATEGORY_SCOPE_SELECTED ? (
            <div className="mt-3 grid grid-cols-1 gap-2 border-t border-[var(--glass-border)] pt-3 sm:grid-cols-2">
              {categoryChoices.map((option) => (
                <label key={option.category} className="flex cursor-pointer items-center gap-2.5">
                  <input
                    type="checkbox"
                    checked={selectedCategories.includes(option.category)}
                    onChange={() => toggleCategory(option.category)}
                    className="h-4 w-4 rounded border-[var(--glass-border-strong)] accent-[var(--nav-active-bg)]"
                  />
                  <span className="text-sm text-[var(--text-primary)]">{option.label}{option.status === "archived" ? " (archived)" : ""}</span>
                </label>
              ))}
            </div>
          ) : null}
        </div>

        <div className="flex items-center gap-2.5">
          <input
            id="feature-hidden"
            type="checkbox"
            checked={isHidden}
            onChange={(event) => setIsHidden(event.target.checked)}
            className="h-4 w-4 rounded border-[var(--glass-border-strong)] accent-[var(--nav-active-bg)]"
          />
          <label htmlFor="feature-hidden" className="cursor-pointer text-sm font-semibold text-[var(--text-primary)]">
            Hidden (not shown to clients)
          </label>
        </div>
      </div>

      <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
        {isEditing ? (
          <GlassButton
            variant="glass"
            size="md"
            onClick={handleDelete}
            disabled={isDeleting || isSubmitting}
            className="border-[var(--danger-border)] text-[var(--danger-fg)] hover:bg-[var(--danger-bg)] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isDeleting ? "Deleting..." : "Delete"}
          </GlassButton>
        ) : (
          <span />
        )}
        <div className="flex flex-col-reverse gap-3 sm:flex-row">
          <GlassButton
            variant="glass"
            size="md"
            onClick={onCancel}
            disabled={isSubmitting || isDeleting}
            className="disabled:cursor-not-allowed disabled:opacity-60"
          >
            Cancel
          </GlassButton>
          <GlassButton
            type="submit"
            variant="primary"
            size="md"
            disabled={isSubmitting || isDeleting}
            className="disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isSubmitting ? "Saving..." : "Save"}
          </GlassButton>
        </div>
      </div>
    </form>
  );
};

const AdminFeatureProductsPage = () => {

  const [features, setFeatures] = useState([]);

  const [editingFeature, setEditingFeature] = useState(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const { categories } = useProjectCategories("admin");
  const categoryLabel = (key) => categories.find((entry) => entry.category === key)?.label || key;

  const { loading, error, refresh: fetchFeatures } = useResource(SummaryApi.adminFeatureProducts.url, next => setFeatures(Array.isArray(next) ? next : []), { cache: ADMIN_CATALOG_CACHE });
  useEffect(() => { if (error) toast.error(error); }, [error]);

  const handleAddFeature = () => {
    setEditingFeature(null);
    setIsFormOpen(true);
  };

  const handleFeatureOpen = (feature) => {
    setEditingFeature(feature);
    setIsFormOpen(true);
  };

  const closeForm = () => {
    setIsFormOpen(false);
    setEditingFeature(null);
  };

  const handleFeatureSaved = () => {
    closeForm();
    invalidatePortalResources(['catalog']);
    fetchFeatures();
  };

  return (
    <div className="relative min-h-[calc(100vh-4rem)] overflow-hidden px-4 py-5 sm:px-6 sm:py-8 lg:px-8">
      <div className="pointer-events-none absolute inset-0 bg-[var(--scrim)]" />

      <div className="relative mx-auto flex max-w-7xl flex-col gap-6 sm:gap-8">
        <AdminPageHeader
          title="Features"
          subtitle="Manage the Additional Features / Upgrades products (feature_upgrades) used across the customer storefront and the admin Create Project for Client form."
          actions={(
            <GlassButton
              variant="primary"
              size="md"
              onClick={handleAddFeature}
            >
              <Plus size={16} />
              Add Feature
            </GlassButton>
          )}
        />

        <Surface radius="panel" sheen className="overflow-hidden">
          <div className="relative flex items-center justify-between border-b border-[var(--glass-border)] bg-[var(--glass-bg-subtle)] px-4 py-3.5 sm:px-6">
            <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--text-muted)]">
              {loading ? "Loading..." : `${features.length} ${features.length === 1 ? "feature" : "features"}`}
            </p>
          </div>

          <div className="relative p-3 sm:p-6">
            {loading ? (
              <DataSpinner label="Loading features..." />
            ) : features.length === 0 ? (
              <p className="py-8 text-center text-sm text-[var(--text-muted)]">No features yet. Click &quot;Add Feature&quot; above.</p>
            ) : (
              <div className="overflow-hidden rounded-2xl border border-[var(--glass-border)] bg-[var(--glass-bg-subtle)]">
                <div className="hidden grid-cols-12 gap-3 border-b border-[var(--glass-border)] bg-[var(--glass-bg)] px-5 py-3 text-xs font-bold uppercase tracking-[0.14em] text-[var(--text-muted)] md:grid">
                  <div className="col-span-6">Feature</div>
                  <div className="col-span-3">Price (₹)</div>
                  <div className="col-span-2">Status</div>
                  <div className="col-span-1 text-right">Open</div>
                </div>
                <div className="divide-y divide-[var(--glass-border)]">
                  {features.map((feature, index) => (
                    <button
                      key={feature._id}
                      type="button"
                      onClick={() => handleFeatureOpen(feature)}
                      className="grid w-full grid-cols-1 gap-2.5 px-4 py-3.5 text-left transition outline-none hover:bg-[var(--glass-bg-hover)] focus-visible:bg-[var(--glass-bg-hover)] sm:px-5 sm:py-4 md:grid-cols-12 md:items-center md:gap-3"
                    >
                      <div className="md:col-span-6">
                        <p className="text-sm font-bold text-[var(--text-primary)] sm:text-base">{index + 1}. {feature.serviceName}</p>
                        <div className="mt-2 flex flex-wrap items-center gap-1.5">
                          <Badge tone={feature.isQuantityBased ? "pending" : "neutral"} size="sm">
                            {feature.isQuantityBased ? "Quantity-based" : "Single"}
                          </Badge>
                          <Badge tone="neutral" size="sm">
                            {feature.compatibleWith?.length
                              ? feature.compatibleWith.map(categoryLabel).join(", ")
                              : "All categories"}
                          </Badge>
                        </div>
                        {feature.packageIncludes?.length ? (
                          <p className="mt-1.5 truncate text-xs text-[var(--text-secondary)]">{feature.packageIncludes.join(", ")}</p>
                        ) : null}
                      </div>
                      <div className="md:col-span-3">
                        <p className="text-sm font-semibold text-[var(--text-primary)]">
                          ₹{feature.sellingPrice ?? feature.price}
                          {feature.isQuantityBased ? (
                            <span className="ml-1 text-xs font-normal text-[var(--text-muted)]">/ unit</span>
                          ) : null}
                        </p>
                      </div>
                      <div className="md:col-span-2">
                        <Badge tone={feature.isHidden ? "neutral" : "success"} size="sm">
                          {feature.isHidden ? "Hidden" : "Visible"}
                        </Badge>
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

        <Modal
          open={isFormOpen}
          onClose={closeForm}
          eyebrow="Project Setup"
          title={editingFeature ? "Edit Feature" : "Add Feature"}
          size="md"
        >
          <FeatureEditForm
            feature={editingFeature}
            categories={categories}
            onCancel={closeForm}
            onSaved={handleFeatureSaved}
            onDeleted={handleFeatureSaved}
          />
        </Modal>
      </div>
    </div>
  );
};

export default AdminFeatureProductsPage;
