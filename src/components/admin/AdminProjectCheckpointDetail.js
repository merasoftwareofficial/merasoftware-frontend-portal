import React, { useEffect, useRef, useState } from "react";
import Surface from "../Surface";
import GlassButton from "../GlassButton";
import { toast } from "react-toastify";
import SummaryApi from "../../common";
import AdminInfoPill from "./AdminInfoPill";
import LeadRichMessageEditor from "./LeadRichMessageEditor";

const COMMENT_VARS = ["{{name}}", "{{project}}", "{{progress}}", "{{nodeTitle}}"];

const getStatusLabel = (node) => {
  if (node?.status === "deleted") return "Deleted";
  if (node?.status === "archived") return "Archived";
  return "Active";
};

const getStatusClassName = (node) => {
  const label = getStatusLabel(node).toLowerCase();
  if (label === "active") return "bg-emerald-100 text-emerald-800";
  if (label === "deleted") return "bg-rose-100 text-rose-700";
  return "bg-slate-100 text-slate-700";
};

const AdminProjectCheckpointDetail = ({
  node,
  currentProjectProgress = 0,
  messages = [],
  updateMode = false,
  updateModeLabel = "Add Node",
  formatDateTime,
  onAddNode,
  onPrepareMessage,
  latestNodeId,
  isSubmitting = false,
  // The record is still loading: the form shows, closed, because the valid range needs current data.
  locked = false,
  editingNode = null,
  editBounds = null,
  onSaveCorrection,
  onCancelEdit,
}) => {
  const [newNodeTitle, setNewNodeTitle] = useState("");
  const [newNodePercentage, setNewNodePercentage] = useState("");
  const [savedTitles, setSavedTitles] = useState([]);
  const [selectedTitleId, setSelectedTitleId] = useState("");
  const [titleDropdownOpen, setTitleDropdownOpen] = useState(false);
  const [titleBusy, setTitleBusy] = useState(false);
  const titleBoxRef = useRef(null);
  const [commentText, setCommentText] = useState("");
  const [savedComments, setSavedComments] = useState([]);
  const [selectedCommentId, setSelectedCommentId] = useState("");
  const [commentPromptMode, setCommentPromptMode] = useState("");
  const [commentPromptName, setCommentPromptName] = useState("");
  const [commentPromptError, setCommentPromptError] = useState("");
  const [commentNotice, setCommentNotice] = useState("");
  const [commentBusy, setCommentBusy] = useState(false);

  useEffect(() => {
    setNewNodeTitle(editingNode?.title || "");
    setNewNodePercentage(editingNode ? String(editingNode.cumulativeProgress ?? "") : "");
    setSelectedTitleId("");
    setTitleDropdownOpen(false);
    setCommentText("");
    setSelectedCommentId("");
    setCommentPromptMode("");
    setCommentPromptError("");
    setCommentNotice("");
  }, [editingNode]);

  useEffect(() => {
    if (!updateMode) return undefined;
    let active = true;
    const loadLibrary = async () => {
      try {
        const [commentsRes, titlesRes] = await Promise.all([
          fetch(`${SummaryApi.messageLibrary.url}?kind=node_comment`, { credentials: "include" }),
          fetch(`${SummaryApi.messageLibrary.url}?kind=node_title`, { credentials: "include" }),
        ]);
        const [commentsJson, titlesJson] = await Promise.all([
          commentsRes.json().catch(() => null),
          titlesRes.json().catch(() => null),
        ]);
        if (active && commentsRes.ok && Array.isArray(commentsJson?.data)) setSavedComments(commentsJson.data);
        if (active && titlesRes.ok && Array.isArray(titlesJson?.data)) setSavedTitles(titlesJson.data);
      } catch {
        // Keep empty list if offline
      }
    };
    void loadLibrary();
    return () => { active = false; };
  }, [updateMode]);

  useEffect(() => {
    if (!titleDropdownOpen) return undefined;
    const onOutside = (event) => {
      if (titleBoxRef.current && !titleBoxRef.current.contains(event.target)) {
        setTitleDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", onOutside);
    return () => document.removeEventListener("mousedown", onOutside);
  }, [titleDropdownOpen]);

  const activeSavedTitle = savedTitles.find((t) => t.id === selectedTitleId) || null;
  const cleanTitleInput = newNodeTitle.trim();
  const titleAlreadySaved = !selectedTitleId && savedTitles.some((t) => String(t.name || "").trim().toLowerCase() === cleanTitleInput.toLowerCase());
  const canSaveTitleInline = Boolean(
    cleanTitleInput
    && !titleBusy
    && !isSubmitting
    && !locked
    && (activeSavedTitle ? cleanTitleInput !== String(activeSavedTitle.name || "").trim() : !titleAlreadySaved),
  );
  const filteredSavedTitles = savedTitles.filter((t) => {
    if (!cleanTitleInput || (activeSavedTitle && cleanTitleInput === activeSavedTitle.name)) return true;
    return String(t.name || "").toLowerCase().includes(cleanTitleInput.toLowerCase());
  });

  const handleSaveNodeTitleInline = async () => {
    if (!canSaveTitleInline) return;
    try {
      setTitleBusy(true);
      if (activeSavedTitle) {
        const res = await fetch(`${SummaryApi.messageLibrary.url}/${activeSavedTitle.id}`, {
          method: "PUT",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: cleanTitleInput, text: cleanTitleInput }),
        });
        const json = await res.json().catch(() => null);
        if (!res.ok || !json?.data) {
          toast.error(json?.message || "Could not update node title");
          return;
        }
        setSavedTitles((curr) => curr.map((t) => (t.id === activeSavedTitle.id ? json.data : t)));
        setNewNodeTitle(json.data.name);
        toast.success("Node title updated");
      } else {
        const res = await fetch(SummaryApi.messageLibrary.url, {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ kind: "node_title", audience: "client", name: cleanTitleInput, text: cleanTitleInput }),
        });
        const json = await res.json().catch(() => null);
        if (!res.ok || !json?.data) {
          toast.error(json?.message || "Could not save node title");
          return;
        }
        setSavedTitles((curr) => [...curr, json.data].sort((a, b) => String(a.name).localeCompare(String(b.name))));
        setSelectedTitleId(json.data.id);
        setNewNodeTitle(json.data.name);
        toast.success("Node title saved");
      }
    } catch {
      toast.error("Could not save node title");
    } finally {
      setTitleBusy(false);
    }
  };

  const handleDeleteSavedTitle = async (item) => {
    if (!item?.id || titleBusy) return;
    try {
      setTitleBusy(true);
      const res = await fetch(`${SummaryApi.messageLibrary.url}/${item.id}`, {
        method: "DELETE",
        credentials: "include",
      });
      if (!res.ok) {
        toast.error("Could not delete node title");
        return;
      }
      setSavedTitles((curr) => curr.filter((t) => t.id !== item.id));
      if (selectedTitleId === item.id) setSelectedTitleId("");
    } catch {
      toast.error("Could not delete node title");
    } finally {
      setTitleBusy(false);
    }
  };

  const activeSavedComment = savedComments.find((c) => c.id === selectedCommentId) || null;
  const isCommentDirty = activeSavedComment ? commentText.trim() !== String(activeSavedComment.text || "").trim() : false;

  const handleSelectSavedComment = (id) => {
    setSelectedCommentId(id);
    setCommentPromptMode("");
    setCommentPromptError("");
    setCommentNotice("");
    const picked = savedComments.find((c) => c.id === id);
    if (picked) setCommentText(String(picked.text || ""));
  };

  const handleCommentSave = async () => {
    if (!activeSavedComment) {
      setCommentPromptMode("save_as");
      setCommentPromptName("");
      setCommentPromptError("");
      return;
    }
    if (commentBusy) return;
    try {
      setCommentBusy(true);
      const res = await fetch(`${SummaryApi.messageLibrary.url}/${activeSavedComment.id}`, {
        method: "PUT",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: commentText }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.data) {
        toast.error(json?.message || "Could not save comment");
        return;
      }
      setSavedComments((curr) => curr.map((c) => (c.id === activeSavedComment.id ? json.data : c)));
      setCommentNotice("Saved ✓");
    } catch {
      toast.error("Could not save comment");
    } finally {
      setCommentBusy(false);
    }
  };

  const handleConfirmCommentPrompt = async () => {
    const clean = commentPromptName.trim();
    if (!clean || commentBusy) return;
    const dup = savedComments.some((c) =>
      (commentPromptMode === "rename" && activeSavedComment ? c.id !== activeSavedComment.id : true)
      && String(c.name || "").trim().toLowerCase() === clean.toLowerCase(),
    );
    if (dup) {
      setCommentPromptError(`"${clean}" already exists.`);
      return;
    }
    try {
      setCommentBusy(true);
      if (commentPromptMode === "rename" && activeSavedComment) {
        const res = await fetch(`${SummaryApi.messageLibrary.url}/${activeSavedComment.id}`, {
          method: "PUT",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: clean }),
        });
        const json = await res.json().catch(() => null);
        if (!res.ok || !json?.data) {
          setCommentPromptError(json?.message || "Could not rename comment");
          return;
        }
        setSavedComments((curr) => curr.map((c) => (c.id === activeSavedComment.id ? json.data : c)));
        setCommentNotice("Renamed ✓");
      } else {
        if (!commentText.trim()) {
          setCommentPromptError("Write a comment before saving.");
          return;
        }
        const res = await fetch(SummaryApi.messageLibrary.url, {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ kind: "node_comment", audience: "client", name: clean, text: commentText }),
        });
        const json = await res.json().catch(() => null);
        if (!res.ok || !json?.data) {
          setCommentPromptError(json?.message || "Could not save comment");
          return;
        }
        setSavedComments((curr) => [...curr, json.data]);
        setSelectedCommentId(json.data.id);
        setCommentText(String(json.data.text || ""));
        setCommentNotice("Saved ✓");
      }
      setCommentPromptMode("");
      setCommentPromptName("");
      setCommentPromptError("");
    } catch {
      setCommentPromptError("Could not save comment");
    } finally {
      setCommentBusy(false);
    }
  };

  const handleDeleteSavedComment = async () => {
    if (!activeSavedComment || commentBusy) return;
    if (!window.confirm(`Delete saved comment "${activeSavedComment.name}"?`)) return;
    try {
      setCommentBusy(true);
      const res = await fetch(`${SummaryApi.messageLibrary.url}/${activeSavedComment.id}`, {
        method: "DELETE",
        credentials: "include",
      });
      if (!res.ok) {
        toast.error("Could not delete comment");
        return;
      }
      setSavedComments((curr) => curr.filter((c) => c.id !== activeSavedComment.id));
      setSelectedCommentId("");
      setCommentNotice("Deleted");
    } catch {
      toast.error("Could not delete comment");
    } finally {
      setCommentBusy(false);
    }
  };

  const enteredPercentage = Number(newNodePercentage);
  const isStartingNodeEdit = Boolean(editingNode && editBounds?.isStartingNode);

  // Editing constraints mirror the backend editProjectNode rules exactly:
  //  - starting node: progress is locked at 0%, only title changes
  //  - other node: progress must sit strictly between its neighbours
  //  - new node (not editing): progress must be above current active progress
  let minimumNextPercentage;
  let maximumNextPercentage;
  if (editingNode) {
    minimumNextPercentage = Math.min(100, Number(editBounds?.lowerBound ?? 0) + 0.1);
    maximumNextPercentage = editBounds?.upperBound != null
      ? Math.max(0, Number(editBounds.upperBound) - 0.1)
      : 100;
  } else {
    minimumNextPercentage = Math.min(100, Number(currentProjectProgress || 0) + 0.1);
    maximumNextPercentage = 100;
  }

  const isNewPercentageValid = isStartingNodeEdit
    ? true
    : newNodePercentage !== "" &&
      Number.isFinite(enteredPercentage) &&
      enteredPercentage >= minimumNextPercentage &&
      enteredPercentage <= maximumNextPercentage;
  const validRange = `${minimumNextPercentage.toFixed(1)}–${maximumNextPercentage.toFixed(1)}`;
  const canSubmitNode = Boolean(newNodeTitle.trim() && isNewPercentageValid) && !isSubmitting && !locked;

  if (updateMode) {
    if (!locked && !editingNode && Number(currentProjectProgress) >= 100) return <Surface radius="panel" size="compact" sheen>
      <h3 className="relative text-lg font-semibold text-[var(--text-primary)]">Project complete — 100%</h3>
      <p className="relative mt-2 text-sm text-[var(--text-secondary)]">Review the saved completion update in Communication.</p>
      <GlassButton variant="primary" size="md" disabled={isSubmitting || !latestNodeId} onClick={() => onPrepareMessage?.(latestNodeId)} className="relative mt-4 disabled:opacity-50">Review customer message</GlassButton>
    </Surface>;
    return <Surface radius="panel" size="compact" sheen>
      <h3 className="relative text-lg font-semibold text-[var(--text-primary)]">{editingNode ? "Edit Node" : updateModeLabel}</h3>
      <p className="relative mt-2 text-sm text-[var(--text-secondary)]">Current progress: {locked ? "..." : `${Number(currentProjectProgress || 0)}%`}</p>
      <div className="mt-4 grid gap-4 sm:grid-cols-[9rem_1fr]">
        <label className="text-sm font-medium">New progress %
          <input type="number" min={minimumNextPercentage} max={maximumNextPercentage} step="0.1"
            disabled={isStartingNodeEdit || isSubmitting || locked} value={isStartingNodeEdit ? "0" : newNodePercentage}
            onChange={event => setNewNodePercentage(event.target.value)}
            placeholder={locked ? "..." : `Min ${minimumNextPercentage.toFixed(1)}`}
            className="mt-1 w-full rounded-lg border border-slate-300 p-2" />
        </label>
        <div ref={titleBoxRef} className="relative text-sm font-medium">
          <label htmlFor="admin-node-title-input" className="block">Node title</label>
          <div className="relative mt-1">
            <input
              id="admin-node-title-input"
              value={newNodeTitle}
              disabled={isSubmitting || locked}
              placeholder="Pick saved or type node title..."
              onFocus={() => setTitleDropdownOpen(true)}
              onClick={() => setTitleDropdownOpen(true)}
              onKeyDown={(e) => {
                if (e.key === "Escape") setTitleDropdownOpen(false);
              }}
              onChange={(event) => {
                const next = event.target.value;
                setNewNodeTitle(next);
                if (!next.trim()) setSelectedTitleId("");
                if (!titleDropdownOpen) setTitleDropdownOpen(true);
              }}
              className={`w-full rounded-lg border border-slate-300 p-2 ${canSaveTitleInline ? "pr-16" : ""}`}
            />
            {canSaveTitleInline ? (
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => void handleSaveNodeTitleInline()}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-md bg-slate-900 px-2.5 py-1 text-xs font-semibold text-white transition hover:bg-slate-800"
              >
                Save
              </button>
            ) : null}
          </div>
          {titleDropdownOpen && filteredSavedTitles.length > 0 ? (
            <div className="absolute z-20 mt-1 max-h-48 w-full overflow-y-auto rounded-xl border border-slate-200 bg-white py-1 shadow-lg">
              {filteredSavedTitles.map((item) => (
                <div
                  key={item.id}
                  className={`flex items-center justify-between gap-2 px-3 py-1.5 text-sm hover:bg-slate-50 ${selectedTitleId === item.id ? "bg-slate-100 font-semibold text-slate-900" : "text-slate-700"}`}
                >
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      setNewNodeTitle(item.name);
                      setSelectedTitleId(item.id);
                      setTitleDropdownOpen(false);
                    }}
                    className="min-w-0 flex-1 truncate text-left"
                  >
                    {item.name}
                  </button>
                  <button
                    type="button"
                    title={`Delete "${item.name}"`}
                    aria-label={`Delete ${item.name}`}
                    disabled={titleBusy}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => void handleDeleteSavedTitle(item)}
                    className="shrink-0 rounded-md p-1.5 text-red-600 transition hover:bg-red-50 hover:text-red-700 disabled:opacity-40"
                  >
                    <svg className="h-4 w-4" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                      <path d="M9 3a1 1 0 0 0-1 1v1H4.5a1 1 0 1 0 0 2H5v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7h.5a1 1 0 1 0 0-2H16V4a1 1 0 0 0-1-1H9Zm1 2h4v1h-4V5Zm-.5 5a1 1 0 0 1 1 1v6a1 1 0 1 1-2 0v-6a1 1 0 0 1 1-1Zm5 0a1 1 0 0 1 1 1v6a1 1 0 1 1-2 0v-6a1 1 0 0 1 1-1Z" />
                    </svg>
                  </button>
                </div>
              ))}
            </div>
          ) : null}
        </div>
      </div>
      {/* The minimum is the field's placeholder. Here only what a placeholder cannot say: an edit's
          field is already filled, and a typed number can fall outside the range. */}
      {isStartingNodeEdit ? <p className="mt-2 text-xs text-slate-500">Starting node stays at 0%.</p> : null}
      {editingNode && !isStartingNodeEdit ? <p className="mt-2 text-xs text-slate-500">Allowed: {validRange}%</p> : null}
      {!locked && !editingNode && newNodePercentage !== "" && !isNewPercentageValid ? <p role="alert" className="mt-2 text-xs text-rose-700">{enteredPercentage > maximumNextPercentage ? `Cannot be more than ${maximumNextPercentage.toFixed(1)}.` : `Enter at least ${minimumNextPercentage.toFixed(1)}.`}</p> : null}
      {!editingNode && <p className="mt-3 text-sm text-slate-600">Save this node, then review the customer message in the communication popup.</p>}
      <div className="mt-4 space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="text-xs font-semibold text-slate-700">Developer comment (optional)</label>
          {commentNotice ? <span className="text-xs font-medium text-emerald-700">{commentNotice}</span> : null}
        </div>
        <select
          aria-label="Saved comment"
          value={selectedCommentId}
          disabled={isSubmitting || locked || commentBusy}
          onChange={(e) => handleSelectSavedComment(e.target.value)}
          className="w-full rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-800 focus:border-slate-400 focus:outline-none"
        >
          <option value="">Custom / Select saved…</option>
          {savedComments.map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            disabled={commentBusy || (activeSavedComment ? !isCommentDirty : !commentText.trim())}
            onClick={handleCommentSave}
            className="rounded-lg border border-slate-300 bg-slate-900 px-2.5 py-1 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40"
          >
            Save
          </button>
          <button
            type="button"
            disabled={commentBusy || !commentText.trim()}
            onClick={() => { setCommentPromptMode("save_as"); setCommentPromptName(activeSavedComment ? `${activeSavedComment.name} copy` : ""); setCommentPromptError(""); }}
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
          >
            Save as new
          </button>
          <button
            type="button"
            disabled={commentBusy}
            onClick={() => { setSelectedCommentId(""); setCommentText(""); setCommentPromptMode(""); setCommentPromptError(""); setCommentNotice(""); }}
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            + New
          </button>
          <button
            type="button"
            disabled={!activeSavedComment || commentBusy}
            onClick={() => { if (!activeSavedComment) return; setCommentPromptMode("rename"); setCommentPromptName(activeSavedComment.name); setCommentPromptError(""); }}
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
          >
            Rename
          </button>
          {activeSavedComment ? (
            <button
              type="button"
              disabled={commentBusy}
              onClick={handleDeleteSavedComment}
              className="rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-700 hover:bg-red-100"
            >
              Delete
            </button>
          ) : null}
        </div>
        {commentPromptMode ? (
          <div className="space-y-1.5 rounded-xl border border-slate-200 bg-white p-2.5">
            <label className="block text-xs font-semibold text-slate-700">
              {commentPromptMode === "rename" ? "Rename comment to" : "Save comment as"}
            </label>
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                maxLength={100}
                value={commentPromptName}
                onChange={(e) => { setCommentPromptName(e.target.value); if (commentPromptError) setCommentPromptError(""); }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") { e.preventDefault(); void handleConfirmCommentPrompt(); }
                  if (e.key === "Escape") { e.preventDefault(); setCommentPromptMode(""); setCommentPromptError(""); }
                }}
                placeholder="Enter comment name..."
                className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-800 focus:border-slate-400 focus:outline-none"
              />
              <button type="button" disabled={!commentPromptName.trim() || commentBusy} onClick={() => void handleConfirmCommentPrompt()} className="rounded-lg bg-slate-900 px-2.5 py-1 text-xs font-semibold text-white disabled:opacity-40">Save</button>
              <button type="button" onClick={() => { setCommentPromptMode(""); setCommentPromptError(""); }} className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-600">Cancel</button>
            </div>
            {commentPromptError ? <p className="text-xs font-medium text-red-600">{commentPromptError}</p> : null}
          </div>
        ) : null}
        <LeadRichMessageEditor
          value={commentText}
          onChange={setCommentText}
          disabled={isSubmitting || locked}
          placeholder="Optional developer comment for client (leave blank if none)..."
        />
        <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
          <span>Insert variable:</span>
          {COMMENT_VARS.map((token) => (
            <button
              key={token}
              type="button"
              disabled={isSubmitting || locked}
              onClick={() => setCommentText((curr) => (curr ? `${curr}${/\s$/.test(curr) ? "" : " "}${token}` : token))}
              className="rounded-md border border-slate-200 bg-white px-1.5 py-0.5 font-mono text-[11px] text-slate-700 hover:bg-slate-100 disabled:opacity-40"
            >
              {token}
            </button>
          ))}
        </div>
      </div>
      <div className="relative mt-4 flex gap-3">
        {editingNode && <GlassButton size="md" disabled={isSubmitting} onClick={onCancelEdit}>Cancel Edit</GlassButton>}
        <GlassButton variant="primary" size="md" disabled={!canSubmitNode} className="disabled:opacity-50"
          onClick={async () => {
            const cleanTitle = newNodeTitle.trim();
            const cleanComment = commentText.trim();
            if (editingNode) await onSaveCorrection?.(editingNode, cleanTitle, enteredPercentage, cleanComment);
            else if (await onAddNode?.(cleanTitle, enteredPercentage, cleanComment)) { setNewNodeTitle(""); setSelectedTitleId(""); setNewNodePercentage(""); setCommentText(""); setSelectedCommentId(""); }
          }}>{isSubmitting ? "Saving..." : editingNode ? "Save Correction" : "Add Node"}</GlassButton>
      </div>
    </Surface>;
  }

  if (!node) {
    return (
      <div className="rounded-[1.5rem] border border-slate-200 bg-slate-50 p-5">
        <p className="text-sm text-slate-500">Select a node to view its details.</p>
      </div>
    );
  }

  const linkedMessages = Array.isArray(messages)
    ? messages.filter((message) => message?.nodeId && message.nodeId === node.nodeId)
    : [];
  const statusLabel = getStatusLabel(node);
  return (
    <div className="rounded-[1.5rem] border border-slate-200 bg-slate-50 p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-slate-500">Selected Node</p>
          <h3 className="mt-1 text-lg font-semibold text-slate-900">{node.title}</h3>
        </div>
        <span className={`rounded-full px-3 py-1 text-xs font-semibold ${getStatusClassName(node)}`}>
          {statusLabel}
        </span>
      </div>

      {node.status === "active" && node.visibleToClient !== false && Number(node.cumulativeProgress) > 0 && !node.editedAt &&
        <button type="button" disabled={isSubmitting} onClick={() => onPrepareMessage?.(node.nodeId)} className="mt-4 rounded-lg border border-emerald-300 px-3 py-2 text-sm font-medium text-emerald-700 transition hover:bg-emerald-50">Review customer message</button>}
      <div className="mt-4 grid grid-cols-2 gap-3">
        <AdminInfoPill label="Cumulative Progress" value={`${node.cumulativeProgress || 0}%`} />
        <AdminInfoPill label="Visible To Client" value={node.visibleToClient === false ? "No" : "Yes"} />
        <AdminInfoPill label="Created At" value={formatDateTime(node.createdAt)} />
        <AdminInfoPill label="Related Records" value={linkedMessages.length} />
      </div>

      <div className="mt-4 rounded-[1.25rem] border border-slate-200 bg-white p-4">
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm font-semibold text-slate-900">Node Records</p>
          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-500">
              {linkedMessages.length} record{linkedMessages.length === 1 ? "" : "s"}
            </span>
          </div>
        </div>

        <div className="mt-3 space-y-3">
          {linkedMessages.length === 0 ? (
            <p className="text-sm text-slate-500">No related record available for this node.</p>
          ) : (
            linkedMessages.map((message, index) => (
              <div key={message.id || `${node.nodeId}-${index}`} className="rounded-2xl border border-slate-200 bg-slate-50 p-3">
                <div className="flex items-center justify-between gap-3">
                  <p className="text-sm font-semibold capitalize text-slate-900">{message.sender || "Unknown"}</p>
                  <p className="text-xs text-slate-500">{formatDateTime(message.timestamp)}</p>
                </div>
                <p className="mt-2 whitespace-pre-line text-sm leading-6 text-slate-700">
                  {message.message || "No message details available."}
                </p>
              </div>
            ))
          )}
        </div>
      </div>

    </div>
  );
};

export default AdminProjectCheckpointDetail;
