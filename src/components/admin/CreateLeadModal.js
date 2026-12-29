import React, { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { X } from "lucide-react";
import SummaryApi from "../../common";
import Modal from "../Modal";
import GlassButton from "../GlassButton";
import KeyboardSelect from "../KeyboardSelect";
import KeyboardHint from "../KeyboardHint";
import leadSourceOptions from "../../helpers/leadSourceOptions";
import isAccountEmail from "../../helpers/accountEmail";
import { whatsappChatHref } from "../../helpers/whatsappChat";
import { emailApi, reviewEmail } from "../../helpers/emailReview";

const emptyLeadForm = {
  name: "",
  businessName: "",
  phone: "",
  altPhone: "",
  email: "",
  source: "",
  notes: "",
  referredByUserId: "",
};

const inputClass =
  "peer w-full rounded-2xl border border-[var(--glass-border)] bg-[var(--glass-bg)] px-4 py-2.5 text-sm text-[var(--text-primary)] outline-none transition placeholder:text-[var(--text-muted)] focus:border-[var(--glass-border-strong)] focus:bg-[var(--glass-bg-strong)]";

/**
 * Shared SSOT Create Lead modal used by both AdminLeadsPage ("Add Lead")
 * and AdminCallingSheetPage ("Call -> Create Lead").
 */
const CreateLeadModal = ({
  open,
  onClose,
  onCreated,
  initialValues = null,
  callingEntryId = null,
  title = "Add Lead",
  submitLabel = "Create Lead",
  headerSlot = null,
  secondaryAction = null,
}) => {
  const [form, setForm] = useState(emptyLeadForm);
  const [saving, setSaving] = useState(false);
  const [referenceQuery, setReferenceQuery] = useState("");
  const [referenceResults, setReferenceResults] = useState([]);
  const [referenceSearching, setReferenceSearching] = useState(false);
  const [selectedReference, setSelectedReference] = useState(null);
  const [referenceHighlightIndex, setReferenceHighlightIndex] = useState(-1);

  const nameFieldRef = useRef(null);
  const businessFieldRef = useRef(null);
  const phoneFieldRef = useRef(null);
  const altPhoneFieldRef = useRef(null);
  const emailFieldRef = useRef(null);
  const sourceFieldRef = useRef(null);
  const referenceFieldRef = useRef(null);
  const notesFieldRef = useRef(null);
  const submitButtonRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    setForm({
      ...emptyLeadForm,
      ...(initialValues || {}),
    });
    setReferenceQuery("");
    setReferenceResults([]);
    setSelectedReference(null);
    setReferenceHighlightIndex(-1);
    const focusTimer = setTimeout(() => nameFieldRef.current?.focus(), 0);
    return () => clearTimeout(focusTimer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, callingEntryId]);

  const closeModal = () => {
    if (saving) return;
    onClose?.();
  };

  useEffect(() => {
    if (!open) return undefined;
    const handleEscape = (event) => {
      if (event.key === "Escape") closeModal();
    };
    document.addEventListener("keydown", handleEscape);
    return () => document.removeEventListener("keydown", handleEscape);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, saving]);

  const focusNextField = (nextRef) => (event) => {
    if (event.key !== "Enter") return;
    event.preventDefault();
    nextRef.current?.focus();
  };

  const focusNextOnEnter = (nextRef) => (event) => {
    if (event.key !== "Enter" || event.shiftKey) return;
    event.preventDefault();
    nextRef.current?.focus();
  };

  const handleFormChange = (field, value) => {
    setForm((prev) => ({
      ...prev,
      [field]: value,
      ...(field === "source" && value !== "Reference" ? { referredByUserId: "" } : {}),
    }));
    if (field === "source" && value !== "Reference") {
      setReferenceQuery("");
      setReferenceResults([]);
      setSelectedReference(null);
    }
  };

  const pickReference = (customer) => {
    setSelectedReference(customer);
    setForm((prev) => ({ ...prev, referredByUserId: customer._id }));
    setReferenceResults([]);
    setReferenceQuery("");
    setReferenceHighlightIndex(-1);
    notesFieldRef.current?.focus();
  };

  const handleReferenceKeyDown = (event) => {
    if (referenceResults.length === 0) {
      if (event.key === "Enter") {
        event.preventDefault();
        notesFieldRef.current?.focus();
      }
      return;
    }

    if (event.key === "ArrowDown") {
      event.preventDefault();
      setReferenceHighlightIndex((prev) => Math.min(prev + 1, referenceResults.length - 1));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setReferenceHighlightIndex((prev) => Math.max(prev - 1, 0));
    } else if (event.key === "Enter") {
      event.preventDefault();
      const index = referenceHighlightIndex >= 0 ? referenceHighlightIndex : 0;
      pickReference(referenceResults[index]);
    }
  };

  const focusAfterSource = () => {
    if (form.source === "Reference") {
      referenceFieldRef.current?.focus();
    } else {
      notesFieldRef.current?.focus();
    }
  };

  const clearReference = () => {
    setSelectedReference(null);
    setForm((prev) => ({ ...prev, referredByUserId: "" }));
  };

  useEffect(() => {
    if (form.source !== "Reference" || selectedReference || !referenceQuery.trim()) {
      setReferenceResults([]);
      return undefined;
    }

    const handle = setTimeout(async () => {
      try {
        setReferenceSearching(true);
        const response = await fetch(
          `${SummaryApi.searchCustomers.url}?q=${encodeURIComponent(referenceQuery.trim())}`,
          {
            method: SummaryApi.searchCustomers.method,
            credentials: "include",
          }
        );
        const result = await response.json();
        setReferenceResults(result.success ? result.data : []);
      } catch (error) {
        console.error("Error searching customers:", error);
        setReferenceResults([]);
      } finally {
        setReferenceSearching(false);
      }
    }, 350);

    return () => clearTimeout(handle);
  }, [referenceQuery, form.source, selectedReference]);

  const handleSubmit = async (event) => {
    event.preventDefault();

    if (!form.name.trim()) {
      toast.error("Please provide lead name");
      nameFieldRef.current?.focus();
      return;
    }
    if (!form.phone.trim()) {
      toast.error("Please provide a phone number");
      phoneFieldRef.current?.focus();
      return;
    }
    if (form.email.trim() && !isAccountEmail(form.email.trim())) {
      toast.error("Please provide a valid email address");
      emailFieldRef.current?.focus();
      return;
    }

    try {
      setSaving(true);
      let emailReview = { choice: "skip" };
      if (form.email.trim() || form.phone.trim()) {
        const preview = await emailApi("/lead-preview", {
          method: "POST",
          body: JSON.stringify({
            name: form.name.trim(),
            email: form.email.trim(),
            phone: form.phone.trim(),
            altPhone: form.altPhone.trim(),
          }),
        });
        if (preview) {
          emailReview = await reviewEmail(
            preview,
            "Choose whether to send this welcome message. The lead is added with either choice; sending starts only after saving succeeds."
          );
        }
      }

      const response = await fetch(SummaryApi.createLead.url, {
        method: SummaryApi.createLead.method,
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          ...(callingEntryId ? { callingEntryId } : {}),
          emailReview,
        }),
      });

      const result = await response.json();
      if (!result.success) {
        toast.error(result.message || "Failed to create lead");
        return;
      }

      toast.success(callingEntryId ? "Lead created & removed from Calling Sheet" : "Lead created successfully");
      if (result.messageDelivery) {
        const delivery = result.messageDelivery;
        const completed = [
          delivery.email === "sent" ? "Email sent" : "",
          delivery.whatsapp === "queued" ? "WhatsApp queued" : "",
        ].filter(Boolean).join(" · ");
        if (completed) toast.success(completed);
        if (delivery.failure) {
          toast.error(`Lead saved. ${delivery.failure} Review unfinished delivery in Communication.`);
        }
      } else {
        if (result.emailStatus === "sent") toast.success("Welcome email sent");
        if (["failed", "unavailable"].includes(result.emailStatus)) {
          toast.error("Lead saved. Message delivery needs review in Communication.");
        }
      }

      await onCreated?.(result.data);
      onClose?.();
    } catch (error) {
      console.error("Error creating lead:", error);
      toast.error("Error creating lead");
    } finally {
      setSaving(false);
    }
  };

  if (!open) return null;

  return (
    <Modal open onClose={closeModal} title={title} size="md">
      {headerSlot ? <div className="mb-4">{headerSlot}</div> : null}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-sm font-semibold text-[var(--text-primary)]">
              Name<span className="text-red-500"> *</span>
            </label>
            <input
              ref={nameFieldRef}
              type="text"
              value={form.name}
              onChange={(e) => handleFormChange("name", e.target.value)}
              onKeyDown={focusNextField(businessFieldRef)}
              placeholder="Lead full name"
              className={inputClass}
            />
            <KeyboardHint id="hint-lead-name" hint="Press Enter to go to next field" />
          </div>
          <div>
            <label className="mb-1 block text-sm font-semibold text-[var(--text-primary)]">Business name</label>
            <input
              ref={businessFieldRef}
              type="text"
              value={form.businessName}
              onChange={(e) => handleFormChange("businessName", e.target.value)}
              onKeyDown={focusNextField(phoneFieldRef)}
              placeholder="Optional"
              className={inputClass}
            />
            <KeyboardHint id="hint-lead-business" hint="Press Enter to go to next field" />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-sm font-semibold text-[var(--text-primary)]">
              Phone<span className="text-red-500"> *</span>
            </label>
            <input
              ref={phoneFieldRef}
              type="text"
              value={form.phone}
              onChange={(e) => handleFormChange("phone", e.target.value)}
              onKeyDown={focusNextField(altPhoneFieldRef)}
              placeholder="Phone number"
              className={inputClass}
            />
            <KeyboardHint id="hint-lead-phone" hint="Press Enter to go to next field" />
          </div>
          <div>
            <label className="mb-1 block text-sm font-semibold text-[var(--text-primary)]">Alternate number</label>
            <input
              ref={altPhoneFieldRef}
              type="text"
              value={form.altPhone}
              onChange={(e) => handleFormChange("altPhone", e.target.value)}
              onKeyDown={focusNextField(emailFieldRef)}
              placeholder="Optional"
              className={inputClass}
            />
            {form.altPhone.trim() && !whatsappChatHref(form.altPhone) ? (
              <p className="mt-1 text-xs text-[var(--badge-pending-fg)]">
                This doesn't look like a WhatsApp number, so no chat button will show. Add the country code if it is from outside India.
              </p>
            ) : null}
            <KeyboardHint id="hint-lead-alt-phone" hint="Press Enter to go to next field" />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-sm font-semibold text-[var(--text-primary)]">Email</label>
          <input
            ref={emailFieldRef}
            type="email"
            value={form.email}
            onChange={(e) => handleFormChange("email", e.target.value)}
            onKeyDown={(event) => {
              if (event.key !== "Enter") return;
              event.preventDefault();
              sourceFieldRef.current?.focus();
            }}
            placeholder="Email address"
            className={inputClass}
          />
          <KeyboardHint id="hint-lead-email" hint="Press Enter to go to next field" />
        </div>

        <p className="text-xs text-[var(--text-muted)]">
          Phone is required. Email is needed later to convert this lead into a client.
        </p>

        <div>
          <label className="mb-1 block text-sm font-semibold text-[var(--text-primary)]">Source</label>
          <KeyboardSelect
            ref={sourceFieldRef}
            value={form.source}
            onChange={(value) => handleFormChange("source", value)}
            options={leadSourceOptions.map((option) => ({ value: option, label: option }))}
            placeholder="Select source"
            onConfirm={focusAfterSource}
          />
          <KeyboardHint id="hint-lead-source" hint="Press ↓ or Enter to open · ↑↓ to move · Enter to select" />
        </div>

        {form.source === "Reference" && (
          <div>
            <label className="mb-1 block text-sm font-semibold text-[var(--text-primary)]">Referred By</label>
            {selectedReference ? (
              <div className="flex items-center justify-between rounded-2xl border border-[var(--badge-success-border)] bg-[var(--badge-success-bg)] px-4 py-3">
                <div>
                  <p className="text-sm font-semibold text-[var(--badge-success-fg)]">{selectedReference.name}</p>
                  <p className="text-xs text-[var(--badge-success-fg)] opacity-85">{selectedReference.phone || selectedReference.email}</p>
                </div>
                <button
                  type="button"
                  onClick={clearReference}
                  className="rounded-full p-1 text-[var(--badge-success-fg)] transition hover:bg-[var(--glass-bg-hover)]"
                  aria-label="Remove reference"
                >
                  <X size={16} />
                </button>
              </div>
            ) : (
              <div className="relative">
                <input
                  ref={referenceFieldRef}
                  type="text"
                  value={referenceQuery}
                  onChange={(e) => {
                    setReferenceQuery(e.target.value);
                    setReferenceHighlightIndex(-1);
                  }}
                  onKeyDown={handleReferenceKeyDown}
                  placeholder="Search existing customer by name, phone or email"
                  className="w-full rounded-2xl border border-[var(--glass-border)] bg-[var(--glass-bg)] px-4 py-2.5 text-sm text-[var(--text-primary)] outline-none transition placeholder:text-[var(--text-muted)] focus:border-[var(--glass-border-strong)] focus:bg-[var(--glass-bg-strong)]"
                />
                {referenceSearching && <p className="mt-1 text-xs text-[var(--text-muted)]">Searching...</p>}
                {referenceResults.length > 0 && (
                  <div className="absolute z-10 mt-1 w-full overflow-hidden rounded-2xl border border-[var(--glass-border)] bg-[var(--menu-bg)] shadow-lg backdrop-blur-xl">
                    {referenceResults.map((customer, index) => (
                      <button
                        key={customer._id}
                        type="button"
                        onClick={() => pickReference(customer)}
                        onMouseEnter={() => setReferenceHighlightIndex(index)}
                        className={`flex w-full flex-col px-4 py-2 text-left text-sm ${
                          index === referenceHighlightIndex ? "bg-[var(--glass-bg-hover)]" : "hover:bg-[var(--glass-bg-hover)]"
                        }`}
                      >
                        <span className="font-medium text-[var(--text-primary)]">{customer.name}</span>
                        <span className="text-xs text-[var(--text-secondary)]">{customer.phone || customer.email}</span>
                      </button>
                    ))}
                  </div>
                )}
                <p className="mt-1 text-xs text-[var(--text-muted)]">
                  No match? The name you type in Notes will be saved as plain text instead.
                </p>
              </div>
            )}
          </div>
        )}

        <div>
          <label className="mb-1 block text-sm font-semibold text-[var(--text-primary)]">Notes</label>
          <textarea
            ref={notesFieldRef}
            value={form.notes}
            onChange={(e) => handleFormChange("notes", e.target.value)}
            onKeyDown={focusNextOnEnter(submitButtonRef)}
            placeholder="Any context about this lead"
            rows={3}
            className="w-full rounded-2xl border border-[var(--glass-border)] bg-[var(--glass-bg)] px-4 py-2.5 text-sm text-[var(--text-primary)] outline-none transition placeholder:text-[var(--text-muted)] focus:border-[var(--glass-border-strong)] focus:bg-[var(--glass-bg-strong)]"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
          <div>{secondaryAction}</div>
          <div className="flex items-center gap-2">
            <GlassButton size="md" onClick={closeModal} disabled={saving}>
              Cancel
            </GlassButton>
            <GlassButton
              ref={submitButtonRef}
              variant="primary"
              size="md"
              type="submit"
              disabled={saving}
              className="disabled:opacity-60"
            >
              {saving ? "Saving..." : submitLabel}
            </GlassButton>
          </div>
        </div>
      </form>
    </Modal>
  );
};

export default CreateLeadModal;
