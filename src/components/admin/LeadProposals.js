import React, { useRef, useState } from "react";
import { toast } from "sonner";
import { Download, FilePlus2 } from "lucide-react";
import SummaryApi from "../../common";
import { reviewEmail } from "../../helpers/emailReview";
import Surface from "../Surface";
import GlassButton from "../GlassButton";
import Modal from "../Modal";
import DataSpinner from "./DataSpinner";

const MAX_FILE_BYTES = 5 * 1024 * 1024; // backend config/uploadLimits.js checks this too
const inputClass =
  "w-full rounded-2xl border border-[var(--glass-border)] bg-[var(--glass-bg)] px-4 py-2.5 text-sm text-[var(--text-primary)] outline-none transition placeholder:text-[var(--text-muted)] focus:border-[var(--glass-border-strong)] focus:bg-[var(--glass-bg-strong)]";

const formatAmount = (amount) => (amount === null || amount === undefined ? null : `₹${Number(amount).toLocaleString("en-IN")}`);

/**
 * A lead's proposals: every version, and Add Proposal. The backend sets the status, versions and timeline
 * entry. A lead with an email gets the usual review popup from the response; a phone-only lead's message
 * is reviewed here and added to the WhatsApp queue. `onChanged` reloads the lead.
 */
const LeadProposals = ({ lead, loading = false, readOnly, actionsOpen = true, onChanged }) => {
  const [open, setOpen] = useState(false);
  const [file, setFile] = useState(null);
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const fileRef = useRef(null);
  const proposals = [...(lead?.proposals || [])].sort((a, b) => b.version - a.version);
  const url = `${SummaryApi.uploadProposal.url}/${lead?._id}/proposal`;

  const close = () => {
    if (saving) return;
    setOpen(false); setFile(null); setAmount(""); setNote("");
  };

  const sendWhatsapp = async (version, preview) => {
    // A name guessed from WhatsApp is left out of the message (helpers/leadProposalMessage.js).
    const nameNote = lead?.nameFromWhatsapp ? " The name came from WhatsApp and is not confirmed, so the message goes without a name." : "";
    const decision = await reviewEmail(preview, `The proposal is saved. Choose whether to send this WhatsApp message.${nameNote}`);
    if (decision.choice !== "send") return;
    const response = await fetch(`${url}/${version}/whatsapp`, {
      method: SummaryApi.uploadProposal.method,
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(decision),
    });
    const result = await response.json();
    if (result.success) toast.success("WhatsApp message queued");
    else toast.error(result.message || "The WhatsApp message was not queued");
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!file) { toast.error("Please attach the proposal file"); return; }
    if (file.size > MAX_FILE_BYTES) { toast.error("The file must be 5 MB or smaller"); return; }
    try {
      setSaving(true);
      const formData = new FormData();
      formData.append("attachment", file);
      formData.append("amount", amount);
      formData.append("note", note);
      const response = await fetch(url, { method: SummaryApi.uploadProposal.method, credentials: "include", body: formData });
      const result = await response.json();
      if (!result.success) { toast.error(result.message || "Failed to add the proposal"); return; }
      toast.success(`Proposal v${result.data.version} added`);
      setOpen(false); setFile(null); setAmount(""); setNote("");
      await onChanged();
      if (result.data.messageBlocked) toast.info(`Proposal saved. No message goes: ${result.data.messageBlocked}`);
      else if (result.data.whatsappPreview) await sendWhatsapp(result.data.version, result.data.whatsappPreview);
      else if (result.data.messageUnavailable) toast.error("Proposal saved, but its message could not be prepared.");
      else if (!result.emailDraftIds?.length) toast.info("Proposal saved. No message was prepared: check this lead's email and WhatsApp number, and the Proposal sent action.");
    } catch (error) {
      console.error("Error adding proposal:", error);
      toast.error("Error adding proposal");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Surface size="card" radius="panel" sheen>
      <h3 className="text-xs font-bold uppercase tracking-wide text-[var(--text-secondary)]">Proposals</h3>
      {proposals.length === 0 ? (
        loading ? <DataSpinner /> : <p className="mt-3 text-xs text-[var(--text-muted)]">No proposals yet.</p>
      ) : (
        <ul className="mt-3 space-y-2">
          {proposals.map((item) => (
            <li key={item.version} className="rounded-2xl border border-[var(--glass-border)] bg-[var(--glass-bg-subtle)] p-3 text-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-[var(--text-primary)]">
                  v{item.version}{formatAmount(item.amount) ? ` · ${formatAmount(item.amount)}` : ""}
                </span>
                {item.downloadLink ? (
                  <a href={item.downloadLink} target="_blank" rel="noopener noreferrer" aria-label={`Download proposal v${item.version}`} className="text-accent-text hover:opacity-80">
                    <Download size={16} />
                  </a>
                ) : null}
              </div>
              <p className="mt-1 text-xs text-[var(--text-muted)]">
                {item.uploadedAt ? new Date(item.uploadedAt).toLocaleDateString("en-IN") : ""}{item.name ? ` · ${item.name}` : ""}
              </p>
              {item.note ? <p className="mt-1 whitespace-pre-wrap text-xs text-[var(--text-secondary)]">{item.note}</p> : null}
            </li>
          ))}
        </ul>
      )}
      {!readOnly ? (
        <GlassButton
          variant="primary"
          size="md"
          onClick={() => setOpen(true)}
          disabled={!lead || !actionsOpen}
          className="mt-3 w-full disabled:cursor-not-allowed disabled:opacity-60"
        >
          <FilePlus2 size={16} />
          Add Proposal
        </GlassButton>
      ) : null}

      {open ? (
        <Modal open onClose={close} title="Add Proposal" size="md">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="proposal-file" className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[var(--text-secondary)]">Proposal file</label>
              <input id="proposal-file" ref={fileRef} type="file" accept=".pdf,.doc,.docx" autoFocus onChange={(e) => setFile(e.target.files?.[0] || null)} className={inputClass} />
              <p className="mt-1 text-xs text-[var(--text-muted)]">PDF or Word, up to 5 MB.</p>
            </div>
            <div>
              <label htmlFor="proposal-amount" className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[var(--text-secondary)]">
                Amount (₹) <span className="font-normal normal-case text-[var(--text-muted)]">(optional)</span>
              </label>
              <input id="proposal-amount" type="number" min="0" step="any" value={amount} onChange={(e) => setAmount(e.target.value)} className={inputClass} />
            </div>
            <div>
              <label htmlFor="proposal-note" className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[var(--text-secondary)]">
                Note <span className="font-normal normal-case text-[var(--text-muted)]">(optional)</span>
              </label>
              <textarea id="proposal-note" rows={3} value={note} onChange={(e) => setNote(e.target.value)} className={inputClass} />
            </div>
            <div className="flex justify-end gap-3">
              <GlassButton size="md" onClick={close} disabled={saving} className="disabled:opacity-60">Cancel</GlassButton>
              <GlassButton variant="primary" size="md" type="submit" disabled={saving} className="disabled:cursor-not-allowed disabled:opacity-60">
                {saving ? "Adding..." : "Add Proposal"}
              </GlassButton>
            </div>
          </form>
        </Modal>
      ) : null}
    </Surface>
  );
};

export default LeadProposals;
