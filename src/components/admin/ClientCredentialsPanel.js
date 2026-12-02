import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Check,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  History,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  MessageSquare,
  Pencil,
  Plus,
  RotateCcw,
  Save,
  Send,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import SummaryApi from "../../common";

function copyText(value, label = "Copied") {
  if (!value) return;
  if (navigator?.clipboard?.writeText) {
    navigator.clipboard.writeText(value).then(
      () => toast.success(`${label} copied`),
      () => toast.error("Could not copy")
    );
  }
}

function formatCredentialBlock(items) {
  return items
    .map((item, idx) => {
      const lines = [
        `${idx + 1}. *${item.platform}*`,
        `   Username: ${item.username}`,
        `   Password: ${item.password}`,
      ];
      if (item.url) lines.push(`   Login URL: ${item.url}`);
      if (item.note) lines.push(`   Note: ${item.note}`);
      return lines.join("\n");
    })
    .join("\n\n");
}

function formatHistoryDate(isoDate) {
  if (!isoDate) return "";
  const dt = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(dt.getTime())) return isoDate;
  return dt.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

function formatUpdatedLabel(value) {
  if (!value) return "";
  const dt = new Date(value);
  if (Number.isNaN(dt.getTime())) return String(value);
  return dt.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

async function apiJson(url, options = {}) {
  const res = await fetch(url, {
    credentials: "include",
    headers: { "Content-Type": "application/json", ...(options.headers || {}) },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.success === false) {
    throw new Error(data.message || `Request failed (${res.status})`);
  }
  return data;
}

/**
 * Live Credential Manager UI wired to MongoDB (AES-256-GCM encrypted) + Portal Login.
 */
export const ClientCredentialsPanel = ({
  customerId,
  customer,
  accessData,
  accessLoading,
  accessError,
  showPassword,
  setShowPassword,
  onCopyPassword,
  newPasswordInput,
  setNewPasswordInput,
  resetting,
  onResetPassword,
}) => {
  const [platforms, setPlatforms] = useState([]); // { id, name, isDefault }
  const [credentials, setCredentials] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [revealedIds, setRevealedIds] = useState(() => new Set());

  // Portal password inline reset toggle
  const [showResetBox, setShowResetBox] = useState(false);

  // Add / edit credential popup form state
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [platform, setPlatform] = useState("");
  const [platformEditor, setPlatformEditor] = useState(null); // { mode: "add" | "edit", value: string }
  const [platformSaving, setPlatformSaving] = useState(false);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showFormPassword, setShowFormPassword] = useState(false);
  const [url, setUrl] = useState("");
  const [note, setNote] = useState("");

  // Live Send Modal state
  const [sendModal, setSendModal] = useState(null); // { mode: 'single' | 'all', items: [] }
  const [sendChannel, setSendChannel] = useState("whatsapp");
  const [draftMessage, setDraftMessage] = useState("");
  const [sending, setSending] = useState(false);

  const hasPlainPortal = Boolean(accessData?.plainPassword);

  const loadData = useCallback(async () => {
    if (!customerId) return;
    try {
      setLoading(true);
      const [platRes, credRes] = await Promise.all([
        apiJson(SummaryApi.adminCredentialPlatforms.url),
        apiJson(`${SummaryApi.adminClientVaultCredentials.url}/${customerId}/vault-credentials`),
      ]);
      setPlatforms(Array.isArray(platRes.data) ? platRes.data : []);
      setCredentials(Array.isArray(credRes.data) ? credRes.data : []);
    } catch (err) {
      toast.error(err.message || "Failed to load credentials");
    } finally {
      setLoading(false);
    }
  }, [customerId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const portalSendItem = useMemo(() => {
    if (!accessData || accessLoading || accessError || !accessData.email || !hasPlainPortal) {
      return null;
    }
    return {
      id: "portal-login",
      platform: "Client Portal (Website)",
      username: accessData.email,
      password: accessData.plainPassword,
      url: typeof window !== "undefined" ? window.location.origin : "",
      note: "Website client portal login",
    };
  }, [accessData, accessLoading, accessError, hasPlainPortal]);

  const allSendItems = useMemo(
    () => (portalSendItem ? [portalSendItem, ...credentials] : credentials),
    [portalSendItem, credentials]
  );

  const toggleReveal = (id) => {
    setRevealedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const openAddForm = () => {
    setEditingId(null);
    setPlatform("");
    setPlatformEditor(null);
    setUsername("");
    setPassword("");
    setShowFormPassword(false);
    setUrl("");
    setNote("");
    setFormOpen(true);
  };

  const openEditForm = (item) => {
    setEditingId(item.id);
    setPlatform(item.platform || "");
    setPlatformEditor(null);
    setUsername(item.username || "");
    setPassword(item.password || "");
    setShowFormPassword(false);
    setUrl(item.url || "");
    setNote(item.note || "");
    setFormOpen(true);
  };

  const handleSavePlatformEditor = async () => {
    if (!platformEditor) return;
    const clean = platformEditor.value.trim();
    if (!clean) {
      toast.error("Enter a platform name");
      return;
    }

    try {
      setPlatformSaving(true);
      if (platformEditor.mode === "add") {
        const res = await apiJson(SummaryApi.adminCredentialPlatforms.url, {
          method: "POST",
          body: JSON.stringify({ name: clean }),
        });
        const saved = res.data;
        if (!platforms.some((p) => p.id === saved.id)) {
          setPlatforms((prev) => [...prev, saved]);
        }
        setPlatform(saved.name);
        setPlatformEditor(null);
        toast.success(res.duplicate ? `"${saved.name}" is already in the list` : `Platform "${saved.name}" added`);
        return;
      }

      const target = platforms.find((p) => p.name === platform);
      if (!target) {
        setPlatformEditor(null);
        return;
      }
      if (target.name === clean) {
        setPlatformEditor(null);
        return;
      }

      const res = await apiJson(`${SummaryApi.adminCredentialPlatforms.url}/${target.id}`, {
        method: "PUT",
        body: JSON.stringify({ name: clean }),
      });
      const oldName = res.data.oldName || target.name;
      const newName = res.data.name || clean;
      setPlatforms((prev) =>
        prev.map((p) => (p.id === target.id ? { ...p, name: newName } : p))
      );
      setCredentials((prev) =>
        prev.map((c) => (c.platform === oldName ? { ...c, platform: newName } : c))
      );
      setPlatform(newName);
      setPlatformEditor(null);
      toast.success(`Platform renamed to "${newName}"`);
    } catch (err) {
      toast.error(err.message || "Failed to save platform");
    } finally {
      setPlatformSaving(false);
    }
  };

  const handleSaveCredential = async (e) => {
    e.preventDefault();
    if (!platform.trim()) {
      toast.error("Select a platform");
      return;
    }
    if (!username.trim() || !password.trim()) {
      toast.error("Username and password are required");
      return;
    }

    try {
      setSaving(true);
      const payload = {
        platform: platform.trim(),
        username: username.trim(),
        password: password.trim(),
        url: url.trim(),
        note: note.trim(),
      };

      if (editingId) {
        const res = await apiJson(
          `${SummaryApi.adminClientVaultCredentials.url}/${customerId}/vault-credentials/${editingId}`,
          { method: "PUT", body: JSON.stringify(payload) }
        );
        setCredentials((prev) => prev.map((item) => (item.id === editingId ? res.data : item)));
        toast.success("Credential updated");
      } else {
        const res = await apiJson(
          `${SummaryApi.adminClientVaultCredentials.url}/${customerId}/vault-credentials`,
          { method: "POST", body: JSON.stringify(payload) }
        );
        setCredentials((prev) => [res.data, ...prev]);
        toast.success("Credential saved");
      }

      setFormOpen(false);
      setEditingId(null);
    } catch (err) {
      toast.error(err.message || "Failed to save credential");
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteCredential = async (id) => {
    try {
      await apiJson(
        `${SummaryApi.adminClientVaultCredentials.url}/${customerId}/vault-credentials/${id}`,
        { method: "DELETE" }
      );
      setCredentials((prev) => prev.filter((item) => item.id !== id));
      toast.success("Credential deleted");
    } catch (err) {
      toast.error(err.message || "Failed to delete credential");
    }
  };

  const openSendModal = (mode, items) => {
    const clientName = customer?.name || customer?.businessName || "Client";
    const block = formatCredentialBlock(items);
    const initialMsg =
      mode === "all"
        ? `Hi ${clientName},\n\nHere are all your saved account credentials:\n\n${block}\n\nPlease keep these details safe.`
        : `Hi ${clientName},\n\nHere are your ${items[0]?.platform || ""} login details:\n\n${block}\n\nLet us know if you need any help.`;
    setDraftMessage(initialMsg);
    setSendModal({ mode, items });
  };

  const handleSendCredentials = async () => {
    if (!sendModal || !draftMessage.trim()) {
      toast.error("Message cannot be empty");
      return;
    }
    try {
      setSending(true);
      await apiJson(
        `${SummaryApi.adminClientVaultCredentials.url}/${customerId}/vault-credentials/send`,
        {
          method: "POST",
          body: JSON.stringify({
            channel: sendChannel,
            message: draftMessage.trim(),
            subject:
              sendModal.mode === "all"
                ? "Your Account Credentials"
                : `${sendModal.items[0]?.platform || "Account"} Login Credentials`,
          }),
        }
      );
      toast.success(`Credentials sent via ${sendChannel.toUpperCase()}`);
      setSendModal(null);
    } catch (err) {
      toast.error(err.message || "Failed to send credentials");
    } finally {
      setSending(false);
    }
  };

  const platformNames = useMemo(() => {
    const names = platforms.map((p) => p.name);
    if (platform && !names.includes(platform)) names.push(platform);
    return names;
  }, [platforms, platform]);

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-900 text-white">
            <KeyRound size={17} />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-base font-bold text-slate-900">Credentials Manager</h3>
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-600">
                {credentials.length + (accessData ? 1 : 0)}
              </span>
            </div>
            <p className="text-xs text-slate-500">
              Website portal login &amp; encrypted client credentials with quick send.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => openSendModal("all", allSendItems)}
            disabled={allSendItems.length === 0}
            className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Send size={14} />
            Send All ({allSendItems.length})
          </button>
          <button
            type="button"
            onClick={openAddForm}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-slate-800"
          >
            <Plus size={14} />
            Add Credential
          </button>
        </div>
      </div>

      {/* Add / Edit Credential Popup Modal */}
      {formOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-sm"
          onClick={() => setFormOpen(false)}
        >
          <form
            onSubmit={handleSaveCredential}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-5 shadow-xl space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h4 className="text-base font-bold text-slate-900">
                  {editingId ? "Edit Credential" : "Add New Credential"}
                </h4>
                <p className="mt-0.5 text-xs text-slate-500">
                  Save encrypted login details for{" "}
                  <span className="font-semibold text-slate-700">
                    {customer?.name || customer?.businessName || "this client"}
                  </span>
                  .
                </p>
              </div>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X size={16} />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {/* Platform Dropdown + Add / Edit Platform */}
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-600">Platform</label>
                <div className="mt-1 flex items-center gap-2">
                  <select
                    value={platform}
                    onChange={(e) => {
                      setPlatform(e.target.value);
                      if (platformEditor?.mode === "edit") setPlatformEditor(null);
                    }}
                    className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-slate-400"
                  >
                    <option value="">Select platform...</option>
                    {platformNames.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() =>
                      setPlatformEditor((prev) =>
                        prev?.mode === "add" ? null : { mode: "add", value: "" }
                      )
                    }
                    className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 transition hover:bg-slate-100"
                    title="Add new platform"
                  >
                    <Plus size={15} />
                  </button>
                  <button
                    type="button"
                    disabled={!platform}
                    onClick={() =>
                      setPlatformEditor((prev) =>
                        prev?.mode === "edit" ? null : { mode: "edit", value: platform }
                      )
                    }
                    className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
                    title="Edit selected platform name"
                  >
                    <Pencil size={14} />
                  </button>
                </div>

                {platformEditor ? (
                  <div className="mt-2 flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 p-2.5">
                    <input
                      type="text"
                      value={platformEditor.value}
                      onChange={(e) =>
                        setPlatformEditor((prev) =>
                          prev ? { ...prev, value: e.target.value } : null
                        )
                      }
                      placeholder={
                        platformEditor.mode === "edit"
                          ? "Rename platform"
                          : "e.g. LinkedIn, Shopify, AWS"
                      }
                      className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-800 outline-none focus:border-slate-400"
                    />
                    <button
                      type="button"
                      disabled={platformSaving}
                      onClick={handleSavePlatformEditor}
                      className="inline-flex items-center gap-1 rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
                    >
                      <Check size={13} />
                      {platformSaving ? "Saving…" : "Save"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setPlatformEditor(null)}
                      className="rounded-xl px-2.5 py-1.5 text-xs font-semibold text-slate-500 hover:bg-slate-200"
                    >
                      Cancel
                    </button>
                  </div>
                ) : null}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600">
                  Username / Email / ID
                </label>
                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="e.g. @brandname or email@domain.com"
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-slate-400"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600">Password / Key</label>
                <div className="relative mt-1">
                  <input
                    type={showFormPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter password or API key"
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 pr-10 text-sm text-slate-800 outline-none focus:border-slate-400"
                  />
                  <button
                    type="button"
                    onClick={() => setShowFormPassword((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                    title={showFormPassword ? "Hide" : "Show"}
                  >
                    {showFormPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600">
                  Login URL <span className="font-normal text-slate-400">(optional)</span>
                </label>
                <input
                  type="text"
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  placeholder="https://..."
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-slate-400"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600">
                  Note <span className="font-normal text-slate-400">(optional)</span>
                </label>
                <input
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="e.g. 2FA on client phone"
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-slate-400"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-3">
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
              >
                {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                {saving ? "Saving…" : editingId ? "Save Changes" : "Save Credential"}
              </button>
            </div>
          </form>
        </div>
      ) : null}

      {/* Saved Credentials List */}
      <div className="mt-4 space-y-2.5">
        {/* Website / Client Portal Login Row (first-class credential) */}
        <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 transition hover:border-slate-300">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-0.5 text-xs font-semibold text-white">
                  <Lock size={11} />
                  Client Portal (Website)
                </span>
                <span className="rounded-md border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-700">
                  Website Login
                </span>
              </div>

              {accessLoading ? (
                <p className="text-xs text-slate-500">Loading portal login…</p>
              ) : accessError ? (
                <p className="text-xs text-rose-600">{accessError}</p>
              ) : accessData ? (
                <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-sm">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs text-slate-400">Email:</span>
                    <span className="font-semibold text-slate-800">{accessData.email}</span>
                    <button
                      type="button"
                      onClick={() => copyText(accessData.email, "Login email")}
                      className="inline-flex h-6 w-6 items-center justify-center rounded-md text-slate-400 hover:bg-slate-200/70 hover:text-slate-700"
                      title="Copy login email"
                    >
                      <Copy size={12} />
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <span className="text-xs text-slate-400">Pass:</span>
                    {hasPlainPortal ? (
                      <>
                        <span className="rounded-md border border-slate-200 bg-white px-2 py-0.5 font-mono text-xs text-slate-800">
                          {showPassword ? accessData.plainPassword : "••••••••"}
                        </span>
                        <button
                          type="button"
                          onClick={() => setShowPassword((v) => !v)}
                          className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                          title={showPassword ? "Hide password" : "Show password"}
                        >
                          {showPassword ? <EyeOff size={12} /> : <Eye size={12} />}
                        </button>
                        <button
                          type="button"
                          onClick={onCopyPassword}
                          className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                          title="Copy portal password"
                        >
                          <Copy size={12} />
                        </button>
                      </>
                    ) : (
                      <span className="text-xs text-slate-500">
                        Not available yet — set via Reset
                      </span>
                    )}
                  </div>
                </div>
              ) : (
                <p className="text-xs text-slate-500">Portal login not available</p>
              )}
            </div>

            {accessData && !accessLoading && !accessError ? (
              <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                {portalSendItem ? (
                  <button
                    type="button"
                    onClick={() => openSendModal("single", [portalSendItem])}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-100"
                  >
                    <Send size={13} />
                    Send
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() => setShowResetBox((v) => !v)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
                >
                  <RotateCcw size={12} />
                  {showResetBox ? "Close Reset" : "Reset Password"}
                </button>
              </div>
            ) : null}
          </div>

          {showResetBox ? (
            <div className="mt-3 flex flex-col gap-2 border-t border-slate-200 pt-3 sm:flex-row sm:items-center">
              <input
                type="text"
                value={newPasswordInput}
                onChange={(e) => setNewPasswordInput(e.target.value)}
                placeholder="New portal password (min 4 characters)"
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-800 outline-none focus:border-slate-400 sm:max-w-xs"
              />
              <button
                type="button"
                onClick={onResetPassword}
                disabled={resetting}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60"
              >
                <Save size={13} />
                {resetting ? "Saving…" : "Set Password"}
              </button>
            </div>
          ) : null}
        </div>

        {loading ? (
          <div className="rounded-xl border border-slate-200 px-4 py-6 text-center text-xs text-slate-500">
            Loading saved credentials…
          </div>
        ) : credentials.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 px-4 py-6 text-center text-sm text-slate-500">
            No extra credentials saved yet. Click <strong>Add Credential</strong> to store the first one.
          </div>
        ) : (
          credentials.map((item) => {
            const isRevealed = revealedIds.has(item.id);
            return (
              <div
                key={item.id}
                className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3.5 transition hover:border-slate-300 lg:flex-row lg:items-center lg:justify-between"
              >
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-lg bg-slate-900 px-2.5 py-0.5 text-xs font-semibold text-white">
                      {item.platform}
                    </span>
                    {item.url ? (
                      <a
                        href={item.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-800"
                      >
                        <ExternalLink size={12} />
                        Open link
                      </a>
                    ) : null}
                    {item.updatedAt ? (
                      <span className="text-[11px] text-slate-400">
                        Updated {formatUpdatedLabel(item.updatedAt)}
                      </span>
                    ) : null}
                  </div>

                  <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-sm">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs text-slate-400">User:</span>
                      <span className="font-semibold text-slate-800">{item.username}</span>
                      <button
                        type="button"
                        onClick={() => copyText(item.username, "Username")}
                        className="inline-flex h-6 w-6 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                        title="Copy username"
                      >
                        <Copy size={12} />
                      </button>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <span className="text-xs text-slate-400">Pass:</span>
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-xs text-slate-800">
                        {isRevealed ? item.password : "••••••••"}
                      </span>
                      <button
                        type="button"
                        onClick={() => toggleReveal(item.id)}
                        className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-slate-200 text-slate-500 hover:bg-slate-50 hover:text-slate-800"
                        title={isRevealed ? "Hide password" : "Show password"}
                      >
                        {isRevealed ? <EyeOff size={12} /> : <Eye size={12} />}
                      </button>
                      <button
                        type="button"
                        onClick={() => copyText(item.password, "Password")}
                        className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-slate-200 text-slate-500 hover:bg-slate-50 hover:text-slate-800"
                        title="Copy password"
                      >
                        <Copy size={12} />
                      </button>
                    </div>
                  </div>

                  {item.note ? <p className="text-xs text-slate-500">{item.note}</p> : null}
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => openSendModal("single", [item])}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-100"
                  >
                    <Send size={13} />
                    Send
                  </button>
                  <button
                    type="button"
                    onClick={() => openEditForm(item)}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200 text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"
                    title="Edit"
                  >
                    <Pencil size={13} />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteCredential(item.id)}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-rose-200 text-rose-600 transition hover:bg-rose-50"
                    title="Delete"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Live Send Modal */}
      {sendModal ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-sm"
          onClick={() => setSendModal(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-5 shadow-xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h4 className="text-base font-bold text-slate-900">
                  {sendModal.mode === "all"
                    ? "Send All Credentials"
                    : `Send ${sendModal.items[0]?.platform || ""} Credential`}
                </h4>
                <p className="mt-0.5 text-xs text-slate-500">
                  Send directly to{" "}
                  <span className="font-semibold text-slate-700">
                    {customer?.name || customer?.businessName || "Client"}
                  </span>{" "}
                  via WhatsApp or Email.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSendModal(null)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X size={16} />
              </button>
            </div>

            <div className="mt-4 flex items-center gap-2">
              <span className="text-xs font-semibold text-slate-500">Channel:</span>
              {[
                { id: "whatsapp", label: "WhatsApp", icon: MessageSquare },
                { id: "email", label: "Email", icon: Mail },
                { id: "both", label: "Both", icon: Send },
              ].map((ch) => {
                const Icon = ch.icon;
                const active = sendChannel === ch.id;
                return (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => setSendChannel(ch.id)}
                    className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                      active
                        ? "border-slate-900 bg-slate-900 text-white"
                        : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    <Icon size={13} />
                    {ch.label}
                  </button>
                );
              })}
            </div>

            <div className="mt-3">
              <label className="mb-1 block text-[11px] font-bold uppercase tracking-wide text-slate-400">
                Message (editable before sending)
              </label>
              <textarea
                rows={7}
                value={draftMessage}
                onChange={(e) => setDraftMessage(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 font-sans text-xs leading-relaxed text-slate-800 outline-none focus:border-slate-400 focus:bg-white"
              />
            </div>

            <div className="mt-4 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setSendModal(null)}
                className="rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={sending}
                onClick={handleSendCredentials}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-60"
              >
                {sending ? <Loader2 size={13} className="animate-spin" /> : <Send size={13} />}
                {sending ? "Sending…" : "Send Message"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
};

/**
 * Compact 1-Line Client Work History Diary wired to MongoDB.
 */
export const ClientWorkHistoryPanel = ({ customerId }) => {
  const todayIso = new Date().toISOString().slice(0, 10);
  const [entries, setEntries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [dateInput, setDateInput] = useState(todayIso);
  const [summaryInput, setSummaryInput] = useState("");
  const [editingId, setEditingId] = useState(null);
  const [editSummary, setEditSummary] = useState("");

  const loadHistory = useCallback(async () => {
    if (!customerId) return;
    try {
      setLoading(true);
      const res = await apiJson(
        `${SummaryApi.adminClientWorkHistory.url}/${customerId}/work-history`
      );
      setEntries(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      toast.error(err.message || "Failed to load work history");
    } finally {
      setLoading(false);
    }
  }, [customerId]);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  const handleAdd = async (e) => {
    e.preventDefault();
    const clean = summaryInput.trim();
    if (!clean) {
      toast.error("Write a 1-line summary first");
      return;
    }
    try {
      setSaving(true);
      const res = await apiJson(
        `${SummaryApi.adminClientWorkHistory.url}/${customerId}/work-history`,
        {
          method: "POST",
          body: JSON.stringify({ date: dateInput || todayIso, summary: clean }),
        }
      );
      setEntries((prev) => [res.data, ...prev]);
      setSummaryInput("");
      toast.success("Work history added");
    } catch (err) {
      toast.error(err.message || "Failed to add work history");
    } finally {
      setSaving(false);
    }
  };

  const handleSaveEdit = async (id) => {
    const clean = editSummary.trim();
    if (!clean) return;
    try {
      const res = await apiJson(
        `${SummaryApi.adminClientWorkHistory.url}/${customerId}/work-history/${id}`,
        {
          method: "PUT",
          body: JSON.stringify({ summary: clean }),
        }
      );
      setEntries((prev) => prev.map((e) => (e.id === id ? res.data : e)));
      setEditingId(null);
      setEditSummary("");
      toast.success("Entry updated");
    } catch (err) {
      toast.error(err.message || "Failed to update entry");
    }
  };

  const handleDelete = async (id) => {
    try {
      await apiJson(
        `${SummaryApi.adminClientWorkHistory.url}/${customerId}/work-history/${id}`,
        { method: "DELETE" }
      );
      setEntries((prev) => prev.filter((x) => x.id !== id));
      toast.success("Entry deleted");
    } catch (err) {
      toast.error(err.message || "Failed to delete entry");
    }
  };

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
            <History size={16} />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-base font-bold text-slate-900">Work History</h3>
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-600">
                {entries.length}
              </span>
            </div>
            <p className="text-xs text-slate-500">
              Simple 1-line record of what the client sent and what we delivered.
            </p>
          </div>
        </div>
      </div>

      {/* Inline Add Bar */}
      <form onSubmit={handleAdd} className="mt-3 flex flex-col gap-2 sm:flex-row">
        <input
          type="date"
          value={dateInput}
          onChange={(e) => setDateInput(e.target.value)}
          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 outline-none focus:border-slate-400 sm:w-40"
        />
        <input
          type="text"
          value={summaryInput}
          onChange={(e) => setSummaryInput(e.target.value)}
          placeholder="e.g. Client sent raw data -> Processed and delivered final files"
          className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-slate-400"
        />
        <button
          type="submit"
          disabled={saving}
          className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60"
        >
          {saving ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />}
          {saving ? "Adding…" : "Add"}
        </button>
      </form>

      {/* 1-Line Timeline List */}
      <div className="mt-3 divide-y divide-slate-100 rounded-xl border border-slate-200">
        {loading ? (
          <p className="px-4 py-4 text-center text-xs text-slate-500">Loading work history…</p>
        ) : entries.length === 0 ? (
          <p className="px-4 py-4 text-center text-xs text-slate-500">No work history entries yet.</p>
        ) : (
          entries.map((entry) => (
            <div
              key={entry.id}
              className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-sm"
            >
              <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2.5">
                <span className="shrink-0 rounded-lg bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700">
                  {formatHistoryDate(entry.date)}
                </span>
                {editingId === entry.id ? (
                  <div className="flex flex-1 items-center gap-1.5">
                    <input
                      type="text"
                      value={editSummary}
                      onChange={(e) => setEditSummary(e.target.value)}
                      className="flex-1 rounded-lg border border-slate-300 px-2.5 py-1 text-xs text-slate-800 outline-none focus:border-slate-500"
                    />
                    <button
                      type="button"
                      onClick={() => handleSaveEdit(entry.id)}
                      className="inline-flex h-7 items-center rounded-lg bg-slate-900 px-2.5 text-xs font-semibold text-white"
                    >
                      Save
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingId(null)}
                      className="inline-flex h-7 items-center rounded-lg px-2 text-xs text-slate-500 hover:bg-slate-100"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <span className="truncate text-slate-700">{entry.summary}</span>
                )}
              </div>

              {editingId !== entry.id ? (
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingId(entry.id);
                      setEditSummary(entry.summary);
                    }}
                    className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                    title="Edit"
                  >
                    <Pencil size={12} />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(entry.id)}
                    className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-rose-500 hover:bg-rose-50"
                    title="Delete"
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              ) : null}
            </div>
          ))
        )}
      </div>
    </div>
  );
};
