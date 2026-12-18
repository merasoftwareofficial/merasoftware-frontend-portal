import React, { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import SummaryApi from "../../common";
import Modal from "../Modal";
import GlassButton from "../GlassButton";
import KeyboardSelect from "../KeyboardSelect";
import KeyboardHint from "../KeyboardHint";
import leadSourceOptions, { REFERENCE_SOURCE } from "../../helpers/leadSourceOptions";
import isAccountEmail from "../../helpers/accountEmail";
import { whatsappChatHref } from "../../helpers/whatsappChat";

const inputClass =
  "w-full rounded-2xl border border-[var(--glass-border)] bg-[var(--glass-bg)] px-4 py-2.5 text-sm text-[var(--text-primary)] outline-none transition placeholder:text-[var(--text-muted)] focus:border-[var(--glass-border-strong)] focus:bg-[var(--glass-bg-strong)]";

/**
 * Edits a lead's contact details (backend updateLead action "editDetails").
 * `forConvert` opens it from Convert when the lead is missing what a client
 * account needs: email becomes required and the save hands back to Convert.
 * A Reference lead's source is shown but locked — it is set only at creation.
 * A client's (converted) lead opens here too: its email is the login email and is
 * locked, and the backend writes a new name or phone to the client account as well.
 */
const EditLeadModal = ({ lead, forConvert = false, onClose, onSaved }) => {
  // A client's name, phone and email come from their account (getLeadDetail.js sends lead.client),
  // so an older copy on the lead is never written back over the account. An empty account field
  // falls back to the lead's copy.
  const account = lead?.client || null;
  const [form, setForm] = useState({
    name: account?.name || lead?.name || "",
    businessName: lead?.businessName || "",
    phone: account?.phone || lead?.phone || "",
    altPhone: lead?.altPhone || "",
    email: account?.email || lead?.email || "",
    source: lead?.source || "",
    notes: lead?.notes || "",
  });
  const [saving, setSaving] = useState(false);

  const nameRef = useRef(null);
  const businessRef = useRef(null);
  const phoneRef = useRef(null);
  const altPhoneRef = useRef(null);
  const emailRef = useRef(null);
  const sourceRef = useRef(null);
  const notesRef = useRef(null);
  const submitRef = useRef(null);

  const isReferenceLead = lead?.source === REFERENCE_SOURCE || Boolean(lead?.referredByUserId);
  const isClient = Boolean(lead?.convertedToUserId);
  // A name the auto reply guessed from WhatsApp: saving this form confirms it.
  const nameFromWhatsapp = Boolean(lead?.nameFromWhatsapp);
  const referrer = lead?.referredByUserId && typeof lead.referredByUserId === "object" ? lead.referredByUserId : null;

  // Reference is creation-only. An older lead's free-text source stays selectable
  // so opening and saving the form never changes it by accident.
  const sourceChoices = leadSourceOptions.filter((option) => option !== REFERENCE_SOURCE);
  if (form.source && !sourceChoices.includes(form.source) && !isReferenceLead) {
    sourceChoices.push(form.source);
  }

  useEffect(() => {
    // Convert opens this for a missing field: start there.
    if (forConvert && (!form.name.trim() || nameFromWhatsapp)) nameRef.current?.focus();
    else if (forConvert && !form.phone.trim()) phoneRef.current?.focus();
    else if (forConvert) emailRef.current?.focus();
    else nameRef.current?.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const setField = (field, value) => setForm((prev) => ({ ...prev, [field]: value }));

  const focusNext = (nextRef) => (event) => {
    if (event.key !== "Enter" || event.shiftKey) return;
    event.preventDefault();
    nextRef.current?.focus();
  };

  const closeIfIdle = () => {
    if (!saving) onClose();
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    const email = form.email.trim();
    if (!form.name.trim()) {
      toast.error("Please provide lead name");
      return;
    }
    if (!form.phone.trim()) {
      toast.error("Please provide a phone number");
      return;
    }
    if (forConvert && !email) {
      toast.error("An email is required to create a client account");
      return;
    }
    if (email && !isAccountEmail(email)) {
      toast.error("Please provide a valid email address");
      return;
    }

    try {
      setSaving(true);
      const formData = new FormData();
      formData.append("action", "editDetails");
      formData.append("name", form.name);
      formData.append("businessName", form.businessName);
      formData.append("phone", form.phone);
      formData.append("altPhone", form.altPhone);
      formData.append("email", email);
      formData.append("notes", form.notes);
      if (!isReferenceLead) {
        formData.append("source", form.source);
      }

      const response = await fetch(`${SummaryApi.updateLead.url}/${lead._id}`, {
        method: SummaryApi.updateLead.method,
        credentials: "include",
        body: formData,
      });
      const result = await response.json();
      if (!result.success) {
        toast.error(result.message || "Failed to update lead");
        return;
      }

      toast.success("Lead details updated");
      await onSaved(result.data);
    } catch (error) {
      console.error("Error updating lead:", error);
      toast.error("Error updating lead");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open
      onClose={closeIfIdle}
      title={isClient ? "Edit Client Details" : "Edit Lead"}
      size="md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {forConvert ? (
          <p className="rounded-2xl border border-[var(--badge-pending-border)] bg-[var(--badge-pending-bg)] px-4 py-3 text-sm text-[var(--badge-pending-fg)]">
            A client account needs a confirmed name, a phone and an email. Check them to continue converting this lead.
          </p>
        ) : null}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-sm font-semibold text-[var(--text-primary)]">Name<span className="text-red-500"> *</span></label>
            <input
              ref={nameRef}
              type="text"
              value={form.name}
              onChange={(e) => setField("name", e.target.value)}
              onKeyDown={focusNext(businessRef)}
              placeholder="Lead full name"
              className={`peer ${inputClass}`}
            />
            {nameFromWhatsapp ? <p className="mt-1 text-xs font-medium text-[var(--badge-pending-fg)]">Taken from WhatsApp. Check it; saving confirms it.</p> : null}
            <KeyboardHint id="hint-edit-lead-name" hint="Press Enter to go to next field" />
          </div>
          <div>
            <label className="mb-1 block text-sm font-semibold text-[var(--text-primary)]">Business name</label>
            <input
              ref={businessRef}
              type="text"
              value={form.businessName}
              onChange={(e) => setField("businessName", e.target.value)}
              onKeyDown={focusNext(phoneRef)}
              placeholder="Optional"
              className={`peer ${inputClass}`}
            />
            <KeyboardHint id="hint-edit-lead-business" hint="Press Enter to go to next field" />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-sm font-semibold text-[var(--text-primary)]">Phone<span className="text-red-500"> *</span></label>
            <input
              ref={phoneRef}
              type="text"
              value={form.phone}
              onChange={(e) => setField("phone", e.target.value)}
              onKeyDown={focusNext(altPhoneRef)}
              placeholder="Phone number"
              className={`peer ${inputClass}`}
            />
            <KeyboardHint id="hint-edit-lead-phone" hint="Press Enter to go to next field" />
          </div>
          <div>
            <label className="mb-1 block text-sm font-semibold text-[var(--text-primary)]">Alternate number</label>
            <input
              ref={altPhoneRef}
              type="text"
              value={form.altPhone}
              onChange={(e) => setField("altPhone", e.target.value)}
              onKeyDown={focusNext(isClient ? (isReferenceLead ? notesRef : sourceRef) : emailRef)}
              placeholder="Optional"
              className={`peer ${inputClass}`}
            />
            {form.altPhone.trim() && !whatsappChatHref(form.altPhone) ? <p className="mt-1 text-xs text-[var(--badge-pending-fg)]">This doesn't look like a WhatsApp number, so no chat button will show. Add the country code if it is from outside India.</p> : null}
            <KeyboardHint id="hint-edit-lead-alt-phone" hint="Press Enter to go to next field" />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-sm font-semibold text-[var(--text-primary)]">
            Email{forConvert ? <span className="text-red-500"> *</span> : null}
          </label>
          <input
            ref={emailRef}
            type="email"
            value={form.email}
            onChange={(e) => setField("email", e.target.value)}
            onKeyDown={focusNext(isReferenceLead ? notesRef : sourceRef)}
            placeholder="Email address"
            readOnly={isClient}
            className={`peer ${inputClass} ${isClient ? "cursor-not-allowed opacity-70" : ""}`}
          />
          {isClient ? <p className="mt-1 text-xs text-[var(--text-muted)]">This is the client's login email and cannot be changed here.</p> : null}
          <KeyboardHint id="hint-edit-lead-email" hint="Press Enter to go to next field" />
        </div>

        <div>
          <label className="mb-1 block text-sm font-semibold text-[var(--text-primary)]">Source</label>
          {isReferenceLead ? (
            <div className="rounded-2xl border border-[var(--glass-border)] bg-[var(--glass-bg-subtle)] px-4 py-3">
              <p className="text-sm font-semibold text-[var(--text-primary)]">
                {REFERENCE_SOURCE}
                {referrer?.name ? ` · ${referrer.name}` : ""}
              </p>
              <p className="text-xs text-[var(--text-muted)]">Set when the lead was created and cannot be changed.</p>
            </div>
          ) : (
            <>
              <KeyboardSelect
                ref={sourceRef}
                value={form.source}
                onChange={(value) => setField("source", value)}
                options={sourceChoices.map((option) => ({ value: option, label: option }))}
                placeholder="Select source"
                onConfirm={() => notesRef.current?.focus()}
              />
              <KeyboardHint id="hint-edit-lead-source" hint="Press ↓ or Enter to open · ↑↓ to move · Enter to select" />
            </>
          )}
        </div>

        <div>
          <label className="mb-1 block text-sm font-semibold text-[var(--text-primary)]">Notes</label>
          <textarea
            ref={notesRef}
            value={form.notes}
            onChange={(e) => setField("notes", e.target.value)}
            onKeyDown={focusNext(submitRef)}
            placeholder="Any context about this lead"
            rows={3}
            className={inputClass}
          />
        </div>

        <div className="flex justify-end gap-3 pt-2">
          <GlassButton size="md" onClick={closeIfIdle} disabled={saving} className="disabled:opacity-60">
            Cancel
          </GlassButton>
          <GlassButton
            ref={submitRef}
            variant="primary"
            size="md"
            type="submit"
            disabled={saving}
            className="disabled:opacity-60"
          >
            {saving ? "Saving..." : forConvert ? "Save & Continue" : "Save Changes"}
          </GlassButton>
        </div>
      </form>
    </Modal>
  );
};

export default EditLeadModal;
