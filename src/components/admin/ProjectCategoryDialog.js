import React, { useState } from "react";
import { toast } from "sonner";
import SummaryApi from "../../common";
import Modal from "../Modal";
import GlassButton from "../GlassButton";

const formInputClassName =
  "w-full rounded-xl border border-[var(--glass-border)] bg-[var(--glass-bg)] px-4 py-2.5 text-sm text-[var(--text-primary)] outline-none transition placeholder:text-[var(--text-muted)] focus:border-[var(--nav-active-bg)] focus:bg-[var(--glass-bg-strong)] disabled:cursor-not-allowed disabled:opacity-60 sm:text-base";
const formLabelClassName = "mb-1.5 block text-sm font-semibold text-[var(--text-primary)]";
const hintClassName = "mt-1.5 text-xs text-[var(--text-muted)]";

const KEY_PATTERN = /^[a-z][a-z0-9_]{2,39}$/;
const keyFromName = (name) => name.toLowerCase().trim().replace(/[^a-z0-9]+/g, "_").replace(/^[^a-z]+|_+$/g, "").slice(0, 40);
export const ProjectCategoryForm = ({ entry, nextSortOrder, onCancel, onSaved }) => {
  const creating = !entry;
  const locked = Boolean(entry?.locked);
  const [label, setLabel] = useState(entry?.label ?? "");
  const [key, setKey] = useState(entry?.category ?? "");
  const [keyEdited, setKeyEdited] = useState(false);
  const [basePrice, setBasePrice] = useState(entry?.basePrice ?? "");
  const [description, setDescription] = useState(entry?.description ?? "");
  const [termsText, setTermsText] = useState((Array.isArray(entry?.terms) ? entry.terms : []).join("\n"));
  const [startingNodeTitle, setStartingNodeTitle] = useState(entry?.startingNodeTitle ?? "");
  const [sortOrder, setSortOrder] = useState(entry?.sortOrder ?? nextSortOrder);
  const [customerSelectable, setCustomerSelectable] = useState(entry?.customerSelectable ?? false);
  const [status, setStatus] = useState(entry?.status ?? "active");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleLabelChange = (value) => {
    setLabel(value);
    // The key follows the name until the admin edits it; it can never change after creation.
    if (creating && !keyEdited) setKey(keyFromName(value));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    event.stopPropagation();
    if (!label.trim()) return toast.error("Enter a category name.");
    if (creating && !KEY_PATTERN.test(key)) return toast.error("Key must be 3–40 lowercase letters, numbers or underscores, starting with a letter.");
    const price = basePrice === "" || basePrice === null ? null : Number(basePrice);
    if (price !== null && (!Number.isFinite(price) || price < 0)) return toast.error("Base price must be zero or more, or left empty.");
    const order = Number(sortOrder);
    if (!Number.isInteger(order) || order < 0 || order > 9999) return toast.error("Display order must be a whole number from 0 to 9999.");
    const termLines = termsText.split("\n").map((line) => line.trim()).filter(Boolean);
    if (termLines.length > 50 || termLines.some((line) => line.length > 1500)) return toast.error("Terms: at most 50 lines, each at most 1500 characters.");

    setIsSubmitting(true);
    try {
      const response = await fetch(SummaryApi.updateCategoryBasePrice.url, {
        method: SummaryApi.updateCategoryBasePrice.method.toUpperCase(),
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          creating,
          category: key,
          label: label.trim(),
          basePrice: price,
          description: description.trim(),
          terms: termLines,
          startingNodeTitle: startingNodeTitle.trim(),
          sortOrder: order,
          customerSelectable,
          status,
        }),
      });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.message || "Failed to save category");
      toast.success(creating ? "Category created." : "Category saved.");
      onSaved?.(result.data);
    } catch (error) {
      toast.error(error.message || "Failed to save category");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form aria-busy={isSubmitting} onSubmit={handleSubmit}>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label className={formLabelClassName} htmlFor="category-name">Category name</label>
          <input id="category-name" className={formInputClassName} maxLength={60} value={label} onChange={(event) => handleLabelChange(event.target.value)} placeholder="e.g. SEO Services" />
        </div>

        <div className="sm:col-span-2">
          <label className={formLabelClassName} htmlFor="category-key">Key</label>
          <input
            id="category-key"
            className={`${formInputClassName} font-mono`}
            maxLength={40}
            value={key}
            disabled={!creating}
            onChange={(event) => { setKey(event.target.value); setKeyEdited(true); }}
          />
          <p className={hintClassName}>
            {creating ? "Permanent — projects, offers and packages store this. It cannot be changed later." : "Permanent. Rename the category above instead."}
          </p>
        </div>

        <div>
          <label className={formLabelClassName} htmlFor="category-price">Base price (₹)</label>
          <input id="category-price" type="number" min={0} step="0.01" className={formInputClassName} value={basePrice ?? ""} onChange={(event) => setBasePrice(event.target.value)} placeholder="Not configured" />
          <p className={hintClassName}>Leave empty if not decided. Customers cannot order a category without a price.</p>
        </div>

        <div>
          <label className={formLabelClassName} htmlFor="category-order">Display order</label>
          <input id="category-order" type="number" min={0} max={9999} step={1} className={formInputClassName} value={sortOrder} onChange={(event) => setSortOrder(event.target.value)} />
          <p className={hintClassName}>Lower numbers appear first in every list.</p>
        </div>

        <div className="sm:col-span-2">
          <label className={formLabelClassName} htmlFor="category-description">Description</label>
          <textarea id="category-description" className={formInputClassName} rows={3} maxLength={1000} value={description} onChange={(event) => setDescription(event.target.value)} placeholder="Shown to admin when this category is selected" />
        </div>

        <div className="sm:col-span-2">
          <label className={formLabelClassName} htmlFor="category-terms">Terms &amp; conditions (one per line)</label>
          <textarea id="category-terms" className={formInputClassName} rows={4} value={termsText} onChange={(event) => setTermsText(event.target.value)} placeholder="Added automatically to packages and custom projects in this category" />
        </div>

        <div className="sm:col-span-2">
          <label className={formLabelClassName} htmlFor="category-node">Starting node title</label>
          <input id="category-node" className={formInputClassName} maxLength={120} value={startingNodeTitle} onChange={(event) => setStartingNodeTitle(event.target.value)} placeholder="Project Started" />
          <p className={hintClassName}>First step on the project timeline, for both admin-created and customer projects.</p>
        </div>

        <div className="sm:col-span-2 rounded-2xl border border-[var(--glass-border)] bg-[var(--glass-bg-subtle)] p-4">
          <label className="flex cursor-pointer items-start gap-3">
            <input
              type="checkbox"
              className="mt-1 h-4 w-4 rounded border-[var(--glass-border-strong)] accent-[var(--nav-active-bg)]"
              checked={customerSelectable}
              disabled={locked}
              onChange={(event) => setCustomerSelectable(event.target.checked)}
            />
            <span>
              <span className="block text-sm font-semibold text-[var(--text-primary)] sm:text-base">Customers can order this online</span>
              <span className="block text-xs text-[var(--text-muted)] sm:text-sm">Off = only admin can create projects in this category.</span>
            </span>
          </label>
          <div className="mt-4">
            <label className={formLabelClassName} htmlFor="category-status">Status</label>
            <select id="category-status" className={formInputClassName} value={status} disabled={locked} onChange={(event) => setStatus(event.target.value)}>
              <option value="active">Active</option>
              <option value="archived">Archived</option>
            </select>
            <p className={hintClassName}>
              {locked
                ? "Locked: the customer website questionnaire sends customers to this category, so it stays active, open to customers and priced."
                : "Archived categories are not offered for new projects. Existing projects keep their category."}
            </p>
            {!creating && status === "archived" && entry.status !== "archived" && entry.usage?.projects ? (
              <p className="mt-1.5 text-xs font-medium text-amber-700">{entry.usage.projects} existing project(s) keep this category.</p>
            ) : null}
          </div>
        </div>
      </div>

      <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <GlassButton
          variant="glass"
          size="md"
          onClick={onCancel}
          disabled={isSubmitting}
          className="disabled:cursor-not-allowed disabled:opacity-60"
        >
          Cancel
        </GlassButton>
        <GlassButton
          type="submit"
          variant="primary"
          size="md"
          disabled={isSubmitting}
          className="disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isSubmitting ? "Saving..." : creating ? "Create category" : "Save"}
        </GlassButton>
      </div>
    </form>
  );
};

export function ProjectCategoryDialog(props) {
  const creating = !props.entry;
  return (
    <Modal
      open
      onClose={props.onCancel}
      eyebrow={creating ? "Project Setup" : "Edit Category"}
      title={creating ? "New project category" : props.entry.label}
      size="lg"
    >
      <ProjectCategoryForm {...props} />
    </Modal>
  );
}
