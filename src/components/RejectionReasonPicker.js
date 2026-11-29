import React, { useEffect, useState } from "react";
import { toast } from "sonner";
import SummaryApi from "../common";

// Shared SSOT client store so all Package / Project / Plan / Installment / Wallet
// reject boxes stay in sync with zero duplicate fetches.
let cachedReasons = null;
let inflightLoad = null;
const listeners = new Set();

function publishReasons(next) {
  cachedReasons = Array.isArray(next) ? next : [];
  listeners.forEach((fn) => fn(cachedReasons));
}

async function fetchReasons(force = false) {
  if (!force && cachedReasons !== null) return cachedReasons;
  if (!force && inflightLoad) return inflightLoad;
  inflightLoad = fetch(SummaryApi.wallet.paymentRejectionReasons.url, {
    method: "GET",
    credentials: "include",
  })
    .then(async (res) => {
      if (!res.ok) return [];
      const json = await res.json().catch(() => null);
      return json?.success && Array.isArray(json.data) ? json.data : [];
    })
    .catch(() => [])
    .finally(() => {
      inflightLoad = null;
    });
  const rows = await inflightLoad;
  publishReasons(rows);
  return rows;
}

async function apiMutate(pathSuffix, method, body) {
  const res = await fetch(`${SummaryApi.wallet.paymentRejectionReasons.url}${pathSuffix}`, {
    method,
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || !json?.success) {
    throw new Error(json?.message || "Could not save rejection reason");
  }
  return json.data;
}

export default function RejectionReasonPicker({
  value,
  onChange,
  disabled = false,
  label = "Rejection reason",
  placeholder = "Choose a saved reason above or type custom reason…",
  rows = 3,
  className = "",
}) {
  const [reasons, setReasons] = useState(() => cachedReasons || []);
  const [selectedId, setSelectedId] = useState("");
  const [action, setAction] = useState(""); // "" | "new" | "rename" | "delete"
  const [nameInput, setNameInput] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const sub = (next) => setReasons(next);
    listeners.add(sub);
    void fetchReasons(false);
    return () => {
      listeners.delete(sub);
    };
  }, []);

  const selected = reasons.find((item) => String(item._id) === String(selectedId)) || null;
  const trimmedValue = String(value || "").trim();
  const isDirty = Boolean(selected && trimmedValue && trimmedValue !== String(selected.text || "").trim());

  const handleSelect = (nextId) => {
    setAction("");
    setSelectedId(nextId);
    if (!nextId) return;
    const found = reasons.find((item) => String(item._id) === String(nextId));
    if (found) onChange(found.text || "");
  };

  const startAction = (nextAction) => {
    if (nextAction === "rename") {
      setNameInput(selected?.name || "");
    } else if (nextAction === "new") {
      setNameInput(selected ? `${selected.name} copy` : "");
    } else {
      setNameInput("");
    }
    setAction(nextAction);
  };

  const handleUpdate = async () => {
    if (!selected || !trimmedValue || busy) return;
    setBusy(true);
    try {
      const updated = await apiMutate(`/${selected._id}`, "PUT", {
        name: selected.name,
        text: trimmedValue,
      });
      const next = reasons
        .map((item) => (String(item._id) === String(updated._id) ? updated : item))
        .sort((a, b) => a.name.localeCompare(b.name));
      publishReasons(next);
      toast.success("Saved reason updated");
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleSaveNew = async () => {
    const cleanName = nameInput.trim();
    if (!cleanName || !trimmedValue || busy) return;
    setBusy(true);
    try {
      const created = await apiMutate("", "POST", {
        name: cleanName,
        text: trimmedValue,
      });
      const next = [...reasons.filter((item) => String(item._id) !== String(created._id)), created]
        .sort((a, b) => a.name.localeCompare(b.name));
      publishReasons(next);
      setSelectedId(String(created._id));
      setAction("");
      setNameInput("");
      toast.success("New rejection reason saved");
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleRename = async () => {
    const cleanName = nameInput.trim();
    if (!selected || !cleanName || busy) return;
    setBusy(true);
    try {
      const updated = await apiMutate(`/${selected._id}`, "PUT", {
        name: cleanName,
        text: selected.text,
      });
      const next = reasons
        .map((item) => (String(item._id) === String(updated._id) ? updated : item))
        .sort((a, b) => a.name.localeCompare(b.name));
      publishReasons(next);
      setAction("");
      setNameInput("");
      toast.success("Saved reason renamed");
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!selected || busy) return;
    setBusy(true);
    try {
      await apiMutate(`/${selected._id}`, "DELETE");
      const next = reasons.filter((item) => String(item._id) !== String(selected._id));
      publishReasons(next);
      setSelectedId("");
      setAction("");
      toast.success("Saved reason deleted");
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  const locked = disabled || busy;

  return (
    <div className={className}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm font-semibold text-slate-700">{label}</span>
        <select
          aria-label="Saved rejection reasons"
          value={selectedId}
          disabled={locked}
          onChange={(e) => handleSelect(e.target.value)}
          className="max-w-full rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 outline-none focus:border-rose-400 disabled:opacity-60"
        >
          <option value="">
            {reasons.length ? "Choose saved reason…" : "No saved reasons yet"}
          </option>
          {reasons.map((item) => (
            <option key={item._id} value={item._id}>
              {item.name}
            </option>
          ))}
        </select>
      </div>

      <textarea
        value={value}
        onChange={(event) => onChange(event.target.value)}
        disabled={locked}
        rows={rows}
        placeholder={placeholder}
        className="mt-2 w-full resize-none rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-rose-400 disabled:cursor-not-allowed disabled:opacity-60"
      />

      <div className="mt-2 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2">
        {!action ? (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs text-slate-500">
              {selected
                ? isDirty
                  ? `Editing "${selected.name}" — Save to update or Save as new`
                  : `Using "${selected.name}"`
                : "Type a reason and click Save as new to reuse it everywhere."}
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                disabled={locked || !isDirty}
                onClick={() => void handleUpdate()}
                className="rounded-lg bg-slate-900 px-2.5 py-1 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:opacity-40"
              >
                Save
              </button>
              <button
                type="button"
                disabled={locked || !trimmedValue}
                onClick={() => startAction("new")}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 disabled:opacity-40"
              >
                Save as new
              </button>
              <button
                type="button"
                disabled={locked || !selected}
                onClick={() => startAction("rename")}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 disabled:opacity-40"
              >
                Rename
              </button>
              <button
                type="button"
                disabled={locked || !selected}
                onClick={() => startAction("delete")}
                className="rounded-lg border border-rose-200 bg-white px-2.5 py-1 text-xs font-semibold text-rose-700 transition hover:bg-rose-50 disabled:opacity-40"
              >
                Delete
              </button>
            </div>
          </div>
        ) : action === "delete" ? (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-medium text-rose-700">
              Delete &ldquo;{selected?.name}&rdquo;? Text above stays intact.
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={locked}
                onClick={() => void handleDelete()}
                className="rounded-lg bg-rose-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
              >
                Delete
              </button>
              <button
                type="button"
                disabled={locked}
                onClick={() => setAction("")}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                Cancel
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              autoFocus
              maxLength={100}
              disabled={locked}
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  e.preventDefault();
                  setAction("");
                } else if (e.key === "Enter" && nameInput.trim()) {
                  e.preventDefault();
                  if (action === "new") void handleSaveNew();
                  else void handleRename();
                }
              }}
              placeholder={action === "new" ? "Short name (e.g. Wrong UTR)" : "New name"}
              className="min-w-[160px] flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-900 outline-none focus:border-rose-400"
            />
            <button
              type="button"
              disabled={locked || !nameInput.trim() || (action === "new" && !trimmedValue)}
              onClick={() => void (action === "new" ? handleSaveNew() : handleRename())}
              className="rounded-lg bg-slate-900 px-2.5 py-1 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40"
            >
              {action === "new" ? "Save" : "Save name"}
            </button>
            <button
              type="button"
              disabled={locked}
              onClick={() => setAction("")}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              Cancel
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
