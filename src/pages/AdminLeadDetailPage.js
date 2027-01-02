import { useLeadResource } from '../hooks/useLeadResource';
import { useLeadUpdates } from '../hooks/useLeadUpdates';
import React, { useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import { ArrowLeft, Building2, Loader2, Mail, MapPin, MessageSquarePlus, Pencil, Send, UserCheck, UserPlus, X } from "lucide-react";
import SummaryApi from "../common";
import AdminWorkspaceShell, { AdminWorkspaceHeader } from "../components/admin/AdminWorkspaceShell";
import AdminInfoPill from "../components/admin/AdminInfoPill";
import EditLeadModal from "../components/admin/EditLeadModal";
import Surface from "../components/Surface";
import GlassButton from "../components/GlassButton";
import Modal from "../components/Modal";
import Badge from "../components/Badge";
import KeyboardSelect from "../components/KeyboardSelect";
import KeyboardHint from "../components/KeyboardHint";
import { goToAdminReturn } from "../helpers/adminReturnNavigation";
import { LEAD_CACHE, patchCachedRow } from "../utils/resourceCache";
import DataSpinner from "../components/admin/DataSpinner";
import UpdatingSign from "../components/admin/UpdatingSign";
import isAccountEmail from "../helpers/accountEmail";
import { clientBehaviourOptions, DEFAULT_CLIENT_BEHAVIOUR, DEFAULT_LEAD_STATUS, leadStatusLabel, leadStatusOptions } from "../helpers/leadStatuses";
import LeadProposals from "../components/admin/LeadProposals";
import { LeadFollowUpItemCard } from "../components/admin/LeadRemarksModal";
import LeadRichMessageEditor, { markupToHtml } from "../components/admin/LeadRichMessageEditor";
import ProposalSentBadge from "../components/admin/ProposalSentBadge";
import WhatsAppPhoneBadge from "../components/admin/WhatsAppPhoneBadge";
import { CallNumberModal, PhoneDialButton } from "../components/admin/CallNumberHelper";
import AdminFollowUpControls, { DEFAULT_FOLLOW_UP_STATE, validateFollowUpState, buildFollowUpPayload } from "../components/admin/AdminFollowUpControls";

const AdminLeadDetailPage = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { leadId } = useParams();

  const [lead, setLead] = useState(null);
  const [finalMessageBusy, setFinalMessageBusy] = useState(false);
  const [showStopCountdown, setShowStopCountdown] = useState(false);
  const [stopReason, setStopReason] = useState("");
  const [stoppingCountdown, setStoppingCountdown] = useState(false);
  const [finalCountdown, setFinalCountdown] = useState("");
  const [messageBusy, setMessageBusy] = useState(false);
  const [sendMessageModalOpen, setSendMessageModalOpen] = useState(false);
  const [callModalTarget, setCallModalTarget] = useState(null);
  const [notifyAdmin, setNotifyAdmin] = useState(false);

  // Inline Send Message UI state (SSOT Manual Messages / Client Templates / Reminders vs System/Countdown Messages)
  const [msgSourceMode, setMsgSourceMode] = useState("manual_message"); // "manual_message" | "template" | "reminder" | "system"
  const [savedLibrary, setSavedLibrary] = useState({ manual_message: [], template: [], reminder: [] });
  const [libBusy, setLibBusy] = useState(false);
  const [selectedLibIds, setSelectedLibIds] = useState({ manual_message: "", template: "", reminder: "" });
  const [selectedSysKey, setSelectedSysKey] = useState("lead.message");
  const [msgChannel, setMsgChannel] = useState("whatsapp");
  const [msgSubject, setMsgSubject] = useState("");
  const [msgText, setMsgText] = useState("");
  const [tplPromptMode, setTplPromptMode] = useState(""); // "" | "new" | "save_as" | "rename"
  const [tplPromptName, setTplPromptName] = useState("");
  const [tplPromptError, setTplPromptError] = useState("");
  const [tplNotice, setTplNotice] = useState("");
  const [followUpState, setFollowUpState] = useState(DEFAULT_FOLLOW_UP_STATE);
  const [activeFollowUp, setActiveFollowUp] = useState(null);

  useEffect(() => {
    if (!leadId) return;
    let alive = true;
    fetch(`${SummaryApi.activeFollowUp.url}?leadId=${encodeURIComponent(leadId)}`, { credentials: "include" })
      .then((res) => res.json())
      .then((json) => {
        if (alive && json?.success) setActiveFollowUp(json.data?.activeRule || null);
      })
      .catch(() => {});
    return () => { alive = false; };
  }, [leadId]);

  const [systemMessageOptions, setSystemMessageOptions] = useState([]);
  const [clientOrders, setClientOrders] = useState([]);
  const [selectedOrderId, setSelectedOrderId] = useState("");
  const [customVarValues, setCustomVarValues] = useState({});
  const [msgPreviewOpen, setMsgPreviewOpen] = useState(false);
  const [optOutSettings, setOptOutSettings] = useState({
    trigger: "STOP",
    whatsappText: "Reply {{trigger}} to unsubscribe from future offers.",
    emailText: "No longer want to receive offer updates?",
    confirmText: "You have been unsubscribed from future offer updates.",
  });
  const [stopModalOpen, setStopModalOpen] = useState(false);
  const [stopDraft, setStopDraft] = useState(null);
  const [stopBusy, setStopBusy] = useState(false);
  const [stopError, setStopError] = useState("");
  const msgSourceModeRef = useRef(msgSourceMode);
  msgSourceModeRef.current = msgSourceMode;

  useEffect(() => {
    let cancelled = false;
    const loadLibrary = async () => {
      try {
        const [manRes, tplRes, remRes, optRes] = await Promise.all([
          fetch(`${SummaryApi.messageLibrary.url}?kind=manual_message&audience=client`, { credentials: "include" }),
          fetch(`${SummaryApi.messageLibrary.url}?kind=template&audience=client`, { credentials: "include" }),
          fetch(`${SummaryApi.messageLibrary.url}?kind=reminder&audience=client`, { credentials: "include" }),
          fetch(SummaryApi.optOutSettings.url, { credentials: "include" }),
        ]);
        const [manJson, tplJson, remJson, optJson] = await Promise.all([
          manRes.json().catch(() => null),
          tplRes.json().catch(() => null),
          remRes.json().catch(() => null),
          optRes.json().catch(() => null),
        ]);
        if (!cancelled) {
          setSavedLibrary((curr) => ({
            manual_message: manRes.ok && Array.isArray(manJson?.data) ? manJson.data : curr.manual_message,
            template: tplRes.ok && Array.isArray(tplJson?.data) ? tplJson.data : curr.template,
            reminder: remRes.ok && Array.isArray(remJson?.data) ? remJson.data : curr.reminder,
          }));
          if (optRes.ok && optJson?.data) {
            setOptOutSettings((curr) => ({ ...curr, ...optJson.data }));
          }
        }
      } catch {
        // Keep empty list if offline
      }
    };
    void loadLibrary();
    const onFocus = () => { void loadLibrary(); };
    window.addEventListener("focus", onFocus);
    return () => {
      cancelled = true;
      window.removeEventListener("focus", onFocus);
    };
  }, [leadId]);

  useEffect(() => {
    if (!leadId) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`${SummaryApi.updateLead.url}/${leadId}/message-options`, { credentials: "include" });
        const json = await res.json().catch(() => null);
        if (!cancelled && res.ok && Array.isArray(json?.data)) {
          setSystemMessageOptions(json.data);
          const nextOrders = Array.isArray(json?.clientOrders) ? json.clientOrders : [];
          setClientOrders(nextOrders);
          setSelectedOrderId(curr => (nextOrders.some(o => o.id === curr) ? curr : (nextOrders[0]?.id || "")));
          setSelectedSysKey(curr => {
            const nextKey = json.data.some(o => o.id === curr) ? curr : (json.data[0]?.id || "");
            if (msgSourceModeRef.current === "system" && nextKey) {
              const picked = json.data.find(o => o.id === nextKey);
              if (picked) {
                setMsgChannel(picked.channel || "whatsapp");
                setMsgSubject(picked.subject || "");
                setMsgText(picked.text || "");
              }
            }
            return nextKey;
          });
        }
      } catch {
        // Backend endpoint wired next
      }
    })();
    return () => { cancelled = true; };
  }, [leadId, lead?.proposals?.length, lead?.updatedAt]);

  const activeLibKind = msgSourceMode === "reminder" ? "reminder" : msgSourceMode === "manual_message" ? "manual_message" : "template";
  const activeLibList = savedLibrary[activeLibKind] || [];
  const selectedLibId = selectedLibIds[activeLibKind] || "";
  const activeLibItem = activeLibList.find(t => t.id === selectedLibId) || null;
  const activeSysOpt = systemMessageOptions.find(o => o.id === selectedSysKey) || null;
  const libIsDirty = activeLibItem
    ? activeLibItem.channel !== msgChannel || activeLibItem.subject !== msgSubject || activeLibItem.text !== msgText
    : Boolean(msgText.trim());
  const sysIsDirty = activeSysOpt
    ? activeSysOpt.channel !== msgChannel || activeSysOpt.subject !== msgSubject || activeSysOpt.text !== msgText
    : false;

  const handleSelectLibraryItem = (id, kind = activeLibKind) => {
    setSelectedLibIds(curr => ({ ...curr, [kind]: id }));
    setTplPromptMode("");
    setTplPromptError("");
    setTplNotice("");
    const picked = (savedLibrary[kind] || []).find(t => t.id === id);
    if (picked) {
      setMsgChannel(picked.channel);
      setMsgSubject(picked.subject);
      setMsgText(picked.text);
    }
  };

  const handleSelectSystemMessage = (id) => {
    setSelectedSysKey(id);
    setTplPromptMode("");
    setTplPromptError("");
    setTplNotice("");
    const picked = systemMessageOptions.find(o => o.id === id);
    if (picked) {
      setMsgChannel(picked.channel || "whatsapp");
      setMsgSubject(picked.subject || "");
      setMsgText(picked.text || "");
    }
  };

  const handleSystemSave = async () => {
    if (!activeSysOpt || libBusy) return;
    try {
      setLibBusy(true);
      const res = await fetch(`${SummaryApi.updateLead.url}/${leadId}/message-options/${encodeURIComponent(activeSysOpt.id)}`, {
        method: "PUT",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          channel: msgChannel,
          subject: msgSubject,
          text: msgText,
          name: activeSysOpt.templateName || activeSysOpt.label,
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.data) {
        toast.error(json?.message || "Could not save system message");
        return;
      }
      setSystemMessageOptions(curr => curr.map(o => (o.id === activeSysOpt.id ? { ...o, ...json.data } : o)));
      setTplNotice("Saved ✓");
    } catch {
      toast.error("Could not save system message");
    } finally {
      setLibBusy(false);
    }
  };

  const handleLibrarySave = async () => {
    if (!activeLibItem) {
      setTplPromptMode("save_as");
      setTplPromptName("");
      setTplPromptError("");
      return;
    }
    try {
      setLibBusy(true);
      const res = await fetch(`${SummaryApi.messageLibrary.url}/${activeLibItem.id}`, {
        method: "PUT",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ channel: msgChannel, subject: msgSubject, text: msgText }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.data) {
        toast.error(json?.message || `Could not save ${activeLibKind}`);
        return;
      }
      setSavedLibrary(curr => ({
        ...curr,
        [activeLibKind]: curr[activeLibKind].map(t => (t.id === activeLibItem.id ? json.data : t)),
      }));
      setTplNotice("Saved ✓");
    } catch {
      toast.error(`Could not save ${activeLibKind}`);
    } finally {
      setLibBusy(false);
    }
  };

  const handleConfirmTplPrompt = async () => {
    const clean = tplPromptName.trim();
    if (!clean || libBusy) return;
    const dup = activeLibList.some(t =>
      (tplPromptMode === "rename" && activeLibItem ? t.id !== activeLibItem.id : true)
      && t.name.toLowerCase() === clean.toLowerCase(),
    );
    if (dup) {
      setTplPromptError(`A saved ${activeLibKind} with this name already exists.`);
      return;
    }
    try {
      setLibBusy(true);
      if (tplPromptMode === "rename" && msgSourceMode === "system" && activeSysOpt) {
        const res = await fetch(`${SummaryApi.updateLead.url}/${leadId}/message-options/${encodeURIComponent(activeSysOpt.id)}`, {
          method: "PUT",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: clean,
            channel: msgChannel,
            subject: msgSubject,
            text: msgText,
          }),
        });
        const json = await res.json().catch(() => null);
        if (!res.ok || !json?.data) {
          setTplPromptError(json?.message || "Could not rename system message");
          return;
        }
        setSystemMessageOptions(curr => curr.map(o => (o.id === activeSysOpt.id ? { ...o, ...json.data } : o)));
        setTplNotice("Renamed ✓");
      } else if (tplPromptMode === "rename" && activeLibItem) {
        const res = await fetch(`${SummaryApi.messageLibrary.url}/${activeLibItem.id}`, {
          method: "PUT",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: clean }),
        });
        const json = await res.json().catch(() => null);
        if (!res.ok || !json?.data) {
          setTplPromptError(json?.message || `Could not rename ${activeLibKind}`);
          return;
        }
        setSavedLibrary(curr => ({
          ...curr,
          [activeLibKind]: curr[activeLibKind].map(t => (t.id === activeLibItem.id ? json.data : t)),
        }));
        setTplNotice("Renamed ✓");
      } else {
        const isNew = tplPromptMode === "new";
        const res = await fetch(SummaryApi.messageLibrary.url, {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            kind: activeLibKind,
            audience: "client",
            name: clean,
            channel: msgChannel,
            subject: isNew ? "" : msgSubject,
            text: isNew ? "" : msgText,
          }),
        });
        const json = await res.json().catch(() => null);
        if (!res.ok || !json?.data) {
          setTplPromptError(json?.message || `Could not save ${activeLibKind}`);
          return;
        }
        setSavedLibrary(curr => ({
          ...curr,
          [activeLibKind]: [...curr[activeLibKind], json.data],
        }));
        setSelectedLibIds(curr => ({ ...curr, [activeLibKind]: json.data.id }));
        if (isNew) {
          setMsgSubject("");
          setMsgText("");
          setTplNotice("Created ✓");
        } else {
          setTplNotice("Saved ✓");
        }
      }
      setTplPromptMode("");
      setTplPromptName("");
      setTplPromptError("");
    } catch {
      setTplPromptError(`Could not save ${activeLibKind}`);
    } finally {
      setLibBusy(false);
    }
  };

  const handleDeleteLibraryItem = async () => {
    if (!activeLibItem || libBusy) return;
    try {
      setLibBusy(true);
      const res = await fetch(`${SummaryApi.messageLibrary.url}/${activeLibItem.id}/delete`, {
        method: "POST",
        credentials: "include",
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        toast.error(json?.message || `Could not delete ${activeLibKind}`);
        return;
      }
      setSavedLibrary(curr => ({
        ...curr,
        [activeLibKind]: curr[activeLibKind].filter(t => t.id !== activeLibItem.id),
      }));
      setSelectedLibIds(curr => ({ ...curr, [activeLibKind]: "" }));
      setTplNotice("Deleted");
    } catch {
      toast.error(`Could not delete ${activeLibKind}`);
    } finally {
      setLibBusy(false);
    }
  };

  const selectedClientOrder = useMemo(
    () => clientOrders.find(o => o.id === selectedOrderId) || clientOrders[0] || null,
    [clientOrders, selectedOrderId],
  );

  const baseLeadValues = useMemo(() => ({
    name: lead?.name || lead?.businessName || "",
    customerName: lead?.name || lead?.businessName || "",
    email: lead?.email || "",
    customerEmail: lead?.email || "",
    phone: lead?.phone || "",
    ...(selectedClientOrder?.values || {}),
  }), [lead, selectedClientOrder]);

  const resolvedLeadValues = useMemo(() => {
    const merged = { ...baseLeadValues };
    for (const [k, v] of Object.entries(customVarValues || {})) {
      if (typeof v === "string" && v.trim()) merged[k] = v.trim();
    }
    return merged;
  }, [baseLeadValues, customVarValues]);

  const missingVars = useMemo(() => {
    const tokens = [];
    const seen = new Set();
    const re = /\{\{\s*(\w+)\s*\}\}/g;
    let m;
    while ((m = re.exec(msgText)) !== null) {
      const k = m[1];
      if (k === "name" || seen.has(k)) continue;
      seen.add(k);
      const hasVal = Boolean(String(baseLeadValues[k] ?? "").trim());
      if (!hasVal) tokens.push(k);
    }
    return tokens;
  }, [msgText, baseLeadValues]);

  const stopFooterText = useMemo(() => {
    const trigger = String(optOutSettings?.trigger || "STOP").trim() || "STOP";
    const tpl = String(optOutSettings?.whatsappText || "").trim();
    if (!tpl) return "";
    return tpl.includes("{{trigger}}") ? tpl.split("{{trigger}}").join(trigger) : `${tpl} (${trigger})`;
  }, [optOutSettings]);

  const previewRendered = useMemo(() => {
    const fillLine = (raw) => {
      const lines = String(raw || "").split(/\r?\n/).flatMap((line) => {
        let found = 0;
        let filled = 0;
        const out = line.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, key) => {
          found += 1;
          const val = String(resolvedLeadValues[key] ?? "").trim();
          if (val) filled += 1;
          return val;
        });
        if (found && !filled) return [];
        return [out];
      });
      return lines.join("\n").replace(/\n{3,}/g, "\n\n").trim();
    };
    let renderedText = fillLine(msgText);
    if (followUpState.includeStopFooter && stopFooterText) {
      renderedText = renderedText ? `${renderedText}\n\n${stopFooterText}` : stopFooterText;
    }
    return {
      subject: fillLine(msgSubject),
      text: renderedText,
    };
  }, [msgSubject, msgText, resolvedLeadValues, followUpState.includeStopFooter, stopFooterText]);

  const handleOpenStopModal = () => {
    setStopDraft({ ...optOutSettings });
    setStopError("");
    setStopModalOpen(true);
  };

  const handleSaveStopSettings = async () => {
    if (!stopDraft || stopBusy) return;
    try {
      setStopBusy(true);
      setStopError("");
      const res = await fetch(SummaryApi.optOutSettings.url, {
        method: "PUT",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(stopDraft),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success || !json?.data) {
        setStopError(json?.message || "Could not save stop footer settings.");
        return;
      }
      setOptOutSettings((curr) => ({ ...curr, ...json.data }));
      setStopModalOpen(false);
      toast.success("Stop footer saved");
    } catch {
      setStopError("Could not save stop footer settings.");
    } finally {
      setStopBusy(false);
    }
  };

  const handleInlineSend = async (skipMissing = false) => {
    if (!msgText.trim()) {
      toast.error("Please write a message first");
      return;
    }
    if (msgChannel !== "whatsapp" && !msgSubject.trim()) {
      toast.error("Please enter an email subject");
      return;
    }
    try {
      setMessageBusy(true);
      const response = await fetch(`${SummaryApi.updateLead.url}/${leadId}/message`, {
        method: "post",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          direct: true,
          channel: msgChannel,
          subject: msgSubject,
          text: msgText,
          event: msgSourceMode === "system" ? selectedSysKey : "lead.message",
          ...(selectedClientOrder ? { orderId: selectedClientOrder.id } : {}),
          ...(Object.keys(customVarValues).length ? { customValues: customVarValues } : {}),
          ...(skipMissing ? { skipMissing: true } : {}),
          ...(followUpState.includeStopFooter ? { includeStopFooter: true } : {}),
          ...(notifyAdmin ? { notifyAdmin: true } : {}),
        }),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok || !result?.success) {
        toast.error(result?.message || "Could not send message");
        return;
      }
      toast.success(result?.data?.adminNotice ? `Message sent (${result.data.adminNotice})` : "Message sent");
      setNotifyAdmin(false);
      setSendMessageModalOpen(false);
      await fetchLead();
    } catch (error) {
      console.error("Error sending message:", error);
      toast.error("Could not send message");
    } finally {
      setMessageBusy(false);
    }
  };

  const [followUpNote, setFollowUpNote] = useState("");
  const [followUpBadge, setFollowUpBadge] = useState("");
  const [followUpFile, setFollowUpFile] = useState(null);
  const [followUpSaving, setFollowUpSaving] = useState(false);
  const [converting, setConverting] = useState(false);
  const [showConvertConfirm, setShowConvertConfirm] = useState(false);
  const [showUpgradeConfirm, setShowUpgradeConfirm] = useState(false);
  // The website account the backend found for this lead: by its email, or by its phone (then its own email).
  const [upgradeAccount, setUpgradeAccount] = useState({ email: "", byPhone: false });
  // null = closed; "edit" = Edit Lead button; "convert" = opened by Convert for a missing field.
  const [editLeadMode, setEditLeadMode] = useState(null);
  const [editingFollowUpId, setEditingFollowUpId] = useState(null);
  const [editNote, setEditNote] = useState("");
  const [editBadge, setEditBadge] = useState("");
  const [editSaving, setEditSaving] = useState(false);

  const followUpBadgeRef = useRef(null);
  const followUpFileRef = useRef(null);
  const followUpNoteRef = useRef(null);
  const followUpSubmitRef = useRef(null);
  const editBadgeRef = useRef(null);
  const editNoteRef = useRef(null);
  const editSubmitRef = useRef(null);

  // Enter on a text field moves to the next field; a textarea keeps Shift+Enter
  // for a real newline. Shared with AdminLeadsPage's Add Lead form pattern —
  // see DOCS/context-keyboard.md.
  const focusNextOnEnter = (nextRef) => (event) => {
    if (event.key !== "Enter" || event.shiftKey) return;
    event.preventDefault();
    nextRef.current?.focus();
  };

  // Shown in the header only until the full lead arrives. It never goes into `lead`:
  // the actions below must stay closed until the contact block and final message are known.
  const leadPreview = location.state?.leadPreview?._id === leadId ? location.state.leadPreview : null;
  const badgeChosen = useRef(false);
  const focusedOnce = useRef(false);

  const { refresh: fetchLead, loading, refreshing: updating, error: refreshError, confirmed, expired } = useLeadResource(
    `${SummaryApi.leadDetail.url}/${leadId}`, (data, initial) => {
      setLead(data);
      if (data) {
        const { name, nameFromWhatsapp, businessName, location, phone, altPhone, email, source, status, updatedAt, proposalSentAt, offerSubscribedAt, convertedToUserId } = data;
        patchCachedRow(SummaryApi.adminLeads.url, data._id, { name, nameFromWhatsapp, businessName, location, phone, altPhone, email, source, status, updatedAt, proposalSentAt, offerSubscribedAt, convertedToUserId });
      }
      // Live reads must not overwrite an in-progress follow-up selection. "Initial" is also the first
      // current answer after kept data, which corrects the kept stage unless the admin already chose one.
      if (initial && !badgeChosen.current) setFollowUpBadge(data?.status || DEFAULT_LEAD_STATUS);
    }, { cache: LEAD_CACHE, eventId: leadId });
  const shownLead = expired ? null : lead || leadPreview;
  // Kept data can be read at once, but nothing is acted on until it is confirmed current.
  const actionsOpen = Boolean(lead) && confirmed && !expired;
  // If an unrelated communication event marked the initial read stale mid-flight, recover once automatically
  // so Send Message and lead actions never stay permanently locked until manual refresh.
  const confirmRetryRef = useRef({ leadId: null, count: 0 });
  useEffect(() => {
    if (confirmRetryRef.current.leadId !== leadId) confirmRetryRef.current = { leadId, count: 0 };
    if (confirmed) { confirmRetryRef.current.count = 0; return undefined; }
    if (!lead || loading || updating || refreshError || expired) return undefined;
    if (confirmRetryRef.current.count >= 2) return undefined;
    const timer = window.setTimeout(() => {
      confirmRetryRef.current.count += 1;
      void fetchLead(true);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [leadId, lead, confirmed, loading, updating, refreshError, expired, fetchLead]);
  // A client's phone and email are their account's (getLeadDetail.js sends lead.client); the lead holds a copy.
  const contactPhone = lead?.client?.phone || lead?.phone;
  const contactEmail = lead?.client?.email || lead?.email;
  const liveStatus = useLeadUpdates(() => { void fetchLead(); }, leadId);

  const isConverted = Boolean(lead?.convertedToUserId);
  const currentStatus = lead?.status || (isConverted ? DEFAULT_CLIENT_BEHAVIOUR : DEFAULT_LEAD_STATUS);

  // The server words every outcome other than an opened popup (updateLead.js finalMessageNote).
  const noticeFinalMessage = (note) => {
    if (note) toast.info(note);
  };

  const finalMessage = lead?.finalMessage;
  useEffect(() => {
    if (finalMessage?.status !== "waiting" || !finalMessage.deadlineAt || !lead?.serverNow) { setFinalCountdown(""); return; }
    const remaining = Date.parse(finalMessage.deadlineAt) - Date.parse(lead.serverNow);
    const started = performance.now();
    const update = () => {
      const seconds = Math.max(0, Math.ceil((remaining - (performance.now() - started)) / 1000));
      setFinalCountdown(seconds ? `${Math.floor(seconds / 3600)}h ${Math.floor(seconds / 60) % 60}m ${seconds % 60}s remaining`
        : finalMessage.listening === false ? "Time is up. WhatsApp is offline: Not Interested is decided when it reconnects." : "Time is up. Checking for a reply now…");
    };
    update();
    const timer = setInterval(update, 1000);
    return () => clearInterval(timer);
  }, [finalMessage?.status, finalMessage?.deadlineAt, finalMessage?.listening, lead?.serverNow]);
  const finalMessageAction = !actionsOpen ? null : finalMessage?.status === "review" ? "Review final message" : lead?.finalMessageCanStart ? "Start final message" : null;
  const finalMessageLine = !finalMessage ? (currentStatus === "Negative" ? "Not started. No countdown is running." : "") : {
    review: "Waiting for your Send or Don't Send. The countdown has not started.",
    queued: "Queued on WhatsApp. The countdown starts when it sends.",
    waiting: `Sent. Waiting for a reply; ${isConverted ? "the current status" : "the lead"} moves to Not Interested after ${finalMessage.deadlineAt ? new Date(finalMessage.deadlineAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" }) : "the wait"}.`,
    replied: finalMessage.decision ? `Replied: "${finalMessage.lastReplyText || "Message"}". Decision made.` : `Replied: "${finalMessage.lastReplyText || "Message"}". Decide in Communication → Final Message.`,
    dead: `No reply in time. ${isConverted ? "Current status" : "Stage"} moved to Not Interested.`,
    "not-sent": "Not sent. No countdown is running.",
    "email-only": "Sent by email only, so no countdown runs.",
    stopped: `Stopped${finalMessage.stopReason ? `: ${finalMessage.stopReason}` : "."}`,
  }[finalMessage.status] || "";
  // Shown while it concerns the person now: Negative or Dead, or a cycle that can still be stopped.
  const showFinalMessage = ["Negative", "Dead"].includes(currentStatus) || Boolean(finalMessage?.stopLabel) || ["review", "queued", "waiting"].includes(finalMessage?.status);

  const sendFinalMessage = async () => {
    try {
      setFinalMessageBusy(true);
      const response = await fetch(`${SummaryApi.updateLead.url}/${leadId}/final-message`, { method: "post", credentials: "include" });
      const result = await response.json();
      if (!result.success) toast.error(result.message || "The final message could not be prepared");
      await fetchLead();
    } catch (error) {
      console.error("Error preparing the final message:", error);
      toast.error("The final message could not be prepared");
    } finally {
      setFinalMessageBusy(false);
    }
  };

  const stopCountdown = async (event) => {
    event.preventDefault();
    if (!stopReason.trim()) return;
    setStoppingCountdown(true);
    try {
      const response = await fetch(`${SummaryApi.updateLead.url}/${leadId}/final-message/stop`, { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ draftId: finalMessage.draftId, reason: stopReason.trim() }) });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.message || 'Countdown could not be stopped.');
      setShowStopCountdown(false); setStopReason('');
      toast.success(`${finalMessage.stopLabel === 'Cancel closure message' ? 'Closure message cancelled' : 'Stopped'}. Current status is unchanged.`);
      await fetchLead();
    } catch (error) { toast.error(error.message); }
    finally { setStoppingCountdown(false); }
  };

  const stageChanged = followUpBadge !== currentStatus;
  const handleAddFollowUp = async (event) => {
    event.preventDefault();
    if (!followUpNote.trim() && !stageChanged) {
      toast.error("Please write a follow-up note or choose a new stage");
      return;
    }
    try {
      setFollowUpSaving(true);
      // Multipart so the optional file rides along in the same request; adding the
      // follow-up also moves the lead's stage to the chosen badge (backend merge).
      const formData = new FormData();
      formData.append("action", "followUp");
      formData.append("badge", followUpBadge);
      formData.append("note", followUpNote);
      if (followUpFile) {
        formData.append("attachment", followUpFile);
      }

      const response = await fetch(`${SummaryApi.updateLead.url}/${leadId}`, {
        method: SummaryApi.updateLead.method,
        credentials: "include",
        body: formData,
      });
      const result = await response.json();
      if (!result.success) {
        toast.error(result.message || "Failed to update follow-up");
        return;
      }
      toast.success(followUpNote.trim() ? "Follow-up added" : "Stage updated");
      noticeFinalMessage(result.finalMessageNote);
      setFollowUpNote("");
      setFollowUpFile(null);
      await fetchLead();
    } catch (error) {
      console.error("Error adding follow-up:", error);
      toast.error("Error updating follow-up");
    } finally {
      setFollowUpSaving(false);
    }
  };

  const startEditFollowUp = (item) => {
    setEditingFollowUpId(item._id);
    setEditNote(item.note || "");
    setEditBadge(item.badge || DEFAULT_LEAD_STATUS);
  };

  useEffect(() => {
    if (editingFollowUpId) {
      editBadgeRef.current?.focus();
    }
  }, [editingFollowUpId]);

  // Follow-up entry is this page's main keyboard task, so focus lands there as
  // soon as the lead (and its default Stage selection) has loaded.
  useEffect(() => {
    if (!loading && lead && !focusedOnce.current) {
      // Once per opening: a background refresh must not pull focus from a note being typed.
      focusedOnce.current = true;
      followUpBadgeRef.current?.focus();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, lead]);

  const cancelEditFollowUp = () => {
    if (editSaving) return;
    setEditingFollowUpId(null);
    setEditNote("");
    setEditBadge("");
  };

  const handleSaveEditFollowUp = async (event) => {
    event.preventDefault();
    if (!editBadge) {
      toast.error("Please select a stage badge");
      return;
    }
    if (!editNote.trim()) {
      toast.error("Please write a follow-up note");
      return;
    }
    try {
      setEditSaving(true);
      const formData = new FormData();
      formData.append("action", "editFollowUp");
      formData.append("followUpId", editingFollowUpId);
      formData.append("badge", editBadge);
      formData.append("note", editNote);

      const response = await fetch(`${SummaryApi.updateLead.url}/${leadId}`, {
        method: SummaryApi.updateLead.method,
        credentials: "include",
        body: formData,
      });
      const result = await response.json();
      if (!result.success) {
        toast.error(result.message || "Failed to update follow-up");
        return;
      }
      toast.success("Follow-up updated");
      noticeFinalMessage(result.finalMessageNote);
      setEditingFollowUpId(null);
      setEditNote("");
      setEditBadge("");
      await fetchLead();
    } catch (error) {
      console.error("Error updating follow-up:", error);
      toast.error("Error updating follow-up");
    } finally {
      setEditSaving(false);
    }
  };

  // A client account needs a confirmed name (not one guessed from WhatsApp), a phone and a valid
  // email; when any is missing, Convert opens Edit Lead first and continues to the confirm step on save.
  const isReadyToConvert = (target) => Boolean(target?.name?.trim()) && !target?.nameFromWhatsapp && Boolean(target?.phone?.trim()) && isAccountEmail(target?.email || "");

  const requestConvert = () => {
    if (!actionsOpen || converting || isConverted) return;
    if (!isReadyToConvert(lead)) {
      setEditLeadMode("convert");
      return;
    }
    setShowConvertConfirm(true);
  };

  const handleLeadSaved = async (savedLead) => {
    const continueToConvert = editLeadMode === "convert";
    setEditLeadMode(null);
    await fetchLead();
    if (continueToConvert && isReadyToConvert(savedLead)) {
      setShowConvertConfirm(true);
    }
  };

  const closeConvertConfirm = () => {
    if (converting) return;
    setShowConvertConfirm(false);
    setShowUpgradeConfirm(false);
  };

  // upgradeExisting: the admin confirmed turning an existing blog-only website
  // account with this email into the client account (backend code EXISTING_MEMBER).
  const handleConvert = async (upgradeExisting = false) => {
    if (!actionsOpen || converting) return;

    try {
      setConverting(true);
      const response = await fetch(`${SummaryApi.convertLead.url}/${leadId}/convert`, {
        method: SummaryApi.convertLead.method,
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ upgradeExisting }),
      });
      const result = await response.json();
      if (!result.success) {
        if (result.code === "EXISTING_MEMBER") {
          setUpgradeAccount({ email: result.accountEmail || lead?.email || "", byPhone: result.matchedBy === "phone" });
          setShowConvertConfirm(false);
          setShowUpgradeConfirm(true);
          return;
        }
        toast.error(result.message || "Failed to convert lead");
        return;
      }
      toast.success(
        `${result.data?.upgradedExisting ? "Website account turned into a client." : "Client created."} Login email: ${result.data?.email} · Password: ${result.data?.defaultPassword}`
      );
      setShowConvertConfirm(false);
      setShowUpgradeConfirm(false);
      await fetchLead();
    } catch (error) {
      console.error("Error converting lead:", error);
      toast.error("Error converting lead");
    } finally {
      setConverting(false);
    }
  };

  const followUps = useMemo(() => {
    const list = lead?.followUps || [];
    return [...list].sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
  }, [lead]);

  const stopCountdownControl = actionsOpen && finalMessage?.stopLabel ? <div>
    {showStopCountdown ? <form onSubmit={stopCountdown} className="space-y-2">
      <label className="block text-sm font-semibold">Reason for stopping<textarea aria-label="Reason for stopping" maxLength={500} required value={stopReason} onChange={event => setStopReason(event.target.value)} placeholder="For example: client asked us to stop closure during a phone call" className="mt-1 w-full rounded-xl border border-slate-300 p-2" /></label>
      <p className="text-xs text-slate-500">{finalMessage.stopLabel === 'Cancel closure message' ? 'The closure message will not be sent.' : 'Ends this final message and cancels anything not yet sent.'} Current status stays the same.</p>
      <button type="submit" disabled={stoppingCountdown || !stopReason.trim()} className="rounded-xl border border-red-200 px-3 py-2 text-sm font-semibold text-red-700 disabled:opacity-50">{stoppingCountdown ? 'Stopping…' : 'Confirm stop'}</button>
      <button type="button" disabled={stoppingCountdown} onClick={() => setShowStopCountdown(false)} className="ml-2 px-3 py-2 text-sm">Cancel</button>
    </form> : <button type="button" onClick={() => setShowStopCountdown(true)} className="rounded-xl border border-red-200 px-3 py-2 text-sm font-semibold text-red-700">{finalMessage.stopLabel}</button>}
  </div> : null;

  const finalMessageBlock = showFinalMessage ? (
    <div className="mt-4 space-y-2 border-t border-slate-100 pt-4" aria-label="Final message">
      <h4 className="text-xs font-bold uppercase tracking-wide text-slate-500">Final message</h4>
      {finalMessageLine ? <p className="text-xs font-medium text-slate-700">{finalMessageLine}</p> : null}
      {finalCountdown ? <p className="text-sm font-semibold tabular-nums" aria-label="Final message countdown">{finalCountdown}</p> : null}
      {isConverted && currentStatus === "Negative" && lead?.finalMessageReadiness?.ready === false ? <p role="status" className="text-xs font-medium text-amber-800">{lead.finalMessageReadiness.message}</p> : null}
      {finalMessageAction ? (
        <button
          type="button"
          onClick={sendFinalMessage}
          disabled={finalMessageBusy}
          className="rounded-2xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-100 disabled:opacity-60"
        >
          {finalMessageAction}
        </button>
      ) : null}
      {stopCountdownControl}
    </div>
  ) : null;

  return (
    <>
      <AdminWorkspaceShell>
        <UpdatingSign show={updating && !loading} />
        {(refreshError || liveStatus === 'unavailable') && <p role="status" className="px-5 py-2 text-sm">{refreshError || 'Live updates temporarily unavailable.'} <button type="button" onClick={() => void fetchLead()}>Refresh</button></p>}
        <AdminWorkspaceHeader
          icon={isConverted ? UserCheck : UserPlus}
          eyebrow={isConverted ? "Client" : "Lead"}
          title={shownLead?.name || shownLead?.businessName || shownLead?.phone || (loading ? "Loading..." : "Lead")}
          subtitle={[shownLead?.name ? shownLead?.businessName : "", shownLead?.email || shownLead?.phone].filter(Boolean).join(" · ")}
          leadingAction={
            <GlassButton
              size="sm"
              onClick={() => goToAdminReturn(navigate, location, "/admin-panel/leads")}
              className="h-11 w-11 shrink-0 !p-0"
              aria-label="Go back"
            >
              <ArrowLeft size={18} />
            </GlassButton>
          }
          meta={
            <>
              <AdminInfoPill label="Category" value={shownLead || !loading ? leadStatusLabel(shownLead?.status) : "..."} />
              <AdminInfoPill label="Source" value={shownLead?.source || (loading ? "..." : "N/A")} />
              <AdminInfoPill label="Added" value={lead?.createdAt ? new Date(lead.createdAt).toLocaleDateString("en-IN") : loading ? "..." : "N/A"} />
            </>
          }
          actions={
            actionsOpen ? (
              <GlassButton
                size="md"
                onClick={() => setEditLeadMode("edit")}
                className="w-full lg:w-auto"
              >
                <Pencil size={16} />
                {isConverted ? "Edit Details" : "Edit Lead"}
              </GlassButton>
            ) : null
          }
        />

        {/* Hidden, not removed: a note being typed survives while too-old data is replaced. */}
        {loading ? <DataSpinner floating /> : null}
        <div hidden={expired} data-lead-body="1" className={expired ? "" : "grid grid-cols-1 gap-5 p-4 sm:gap-6 sm:p-6 lg:grid-cols-3"}>
          {/* Left: lead info + pipeline */}
          <div className="space-y-5 sm:space-y-6 lg:col-span-1">
            <Surface size="card" radius="panel" sheen>
              <h3 className="text-xs font-bold uppercase tracking-wide text-[var(--text-secondary)]">Contact</h3>
              <div className="mt-3 space-y-3">
                {lead?.nameFromWhatsapp ? (
                  <p className="text-xs font-medium text-[var(--badge-pending-fg)]">Name taken from WhatsApp, not confirmed. Save it in Edit Lead to confirm.</p>
                ) : null}
                {lead?.businessName ? (
                  <div className="flex items-center gap-3 text-sm text-[var(--text-primary)]">
                    <Building2 size={16} className="shrink-0 text-[var(--text-muted)]" />
                    <span className="truncate">{lead.businessName}</span>
                  </div>
                ) : null}
                {lead?.location ? (
                  <div className="flex items-center gap-3 text-sm text-[var(--text-primary)]">
                    <MapPin size={16} className="shrink-0 text-[var(--text-muted)]" />
                    <span className="truncate">{lead.location}</span>
                  </div>
                ) : null}
                <div className="flex items-center gap-3 text-sm text-[var(--text-primary)]">
                  <Mail size={16} className="shrink-0 text-[var(--text-muted)]" />
                  <span className="truncate">{contactEmail || (loading ? "..." : "N/A")}</span>
                </div>
                <div className="flex flex-col gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <WhatsAppPhoneBadge phone={contactPhone} fallback={loading ? "..." : "N/A"} />
                    <PhoneDialButton phone={contactPhone} onOpenDesktopModal={setCallModalTarget} />
                  </div>
                  {lead?.altPhone ? (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <WhatsAppPhoneBadge phone={lead.altPhone} label="Alternate" />
                      <PhoneDialButton phone={lead.altPhone} label="Alternate" onOpenDesktopModal={setCallModalTarget} />
                    </div>
                  ) : null}
                </div>
              </div>
              {lead?.inquiry ? (
                <div className="mt-4 border-t border-[var(--glass-border)] pt-4 text-sm text-[var(--text-secondary)]">
                  <h4 className="text-xs font-bold uppercase tracking-wide text-[var(--text-secondary)]">WhatsApp ad message</h4>
                  <p className="mt-2 break-words text-[var(--text-primary)]">{lead.inquiry.message}</p>
                  <p className="mt-2 text-xs text-[var(--text-muted)]">
                    {lead.inquiry.firstAt ? new Date(lead.inquiry.firstAt).toLocaleString("en-IN") : ""}
                    {lead.inquiry.lastAt && lead.inquiry.lastAt !== lead.inquiry.firstAt ? ` · last message ${new Date(lead.inquiry.lastAt).toLocaleString("en-IN")}` : ""}
                  </p>
                </div>
              ) : null}
              {isConverted ? (
                <div className="mt-4 border-t border-[var(--glass-border)] pt-4">
                  {lead.clientAvailable !== false ? (
                    <GlassButton
                      size="md"
                      onClick={() => navigate(`/admin-panel/clients/${lead.convertedToUserId}`)}
                      className="w-full"
                    >
                      <UserCheck size={16} />
                      View Client
                    </GlassButton>
                  ) : (
                    <p className="text-xs text-[var(--text-muted)]">Linked client is unavailable.</p>
                  )}
                </div>
              ) : null}
            </Surface>

            <Surface size="card" radius="panel" sheen>
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-bold uppercase tracking-wide text-[var(--text-secondary)]">Send Message</h3>
                {activeFollowUp ? (
                  <Badge tone="neutral" size="sm">
                    {activeFollowUp.mode === "repeat" ? "Repeat Follow-up Active" : "Scheduled"}
                  </Badge>
                ) : null}
              </div>

              <div className="mt-3 space-y-2">
                <GlassButton
                  type="button"
                  variant="primary"
                  size="md"
                  onClick={() => {
                    setTplPromptMode("");
                    setTplPromptError("");
                    setTplNotice("");
                    setNotifyAdmin(false);
                    setSendMessageModalOpen(true);
                  }}
                  className="w-full"
                >
                  <MessageSquarePlus size={15} />
                  Send Message to this lead
                </GlassButton>
                {lead?.contactBlock ? (
                  <p className="text-xs text-[var(--text-muted)]">
                    {lead.contactBlock.label}: {lead.contactBlock.message}
                  </p>
                ) : null}
              </div>
            </Surface>

            {!isConverted ? (
              <LeadProposals lead={lead} loading={loading} readOnly={false} actionsOpen={actionsOpen} onChanged={fetchLead} />
            ) : null}

            {!isConverted ? (
              <Surface size="card" radius="panel" sheen>
                <h3 className="text-xs font-bold uppercase tracking-wide text-[var(--text-secondary)]">Convert</h3>
                <p className="mt-2 text-xs text-[var(--text-muted)]">
                  Creates a customer account. Requires phone and email.
                </p>
                <GlassButton
                  variant="primary"
                  size="md"
                  onClick={requestConvert}
                  disabled={converting || !actionsOpen}
                  className="mt-3 w-full disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <UserCheck size={16} />
                  Convert to Client
                </GlassButton>
                {lead && !isReadyToConvert(lead) ? (
                  <p className="mt-2 text-xs text-[var(--badge-pending-fg)]">
                    {!lead.name?.trim()
                      ? "Name missing — Convert will ask for it."
                      : lead.nameFromWhatsapp
                        ? "Name is from WhatsApp — Convert will ask you to confirm it."
                        : !lead.phone?.trim()
                          ? "Phone missing — Convert will ask for it."
                          : "Valid email missing — Convert will ask for it."}
                  </p>
                ) : null}
              </Surface>
            ) : null}
          </div>

          {/* Right: follow-up log */}
          <div className="lg:col-span-2">
            <Surface size="card" radius="panel" sheen>
              <h3 className="text-xs font-bold uppercase tracking-wide text-[var(--text-secondary)]">Follow-ups</h3>

              {lead ? (
                <form onSubmit={handleAddFollowUp} className="mt-3 space-y-3">
                  {/* Stage + file side by side; remark below (full width). */}
                  <div className="grid grid-cols-1 gap-3 pb-5 sm:grid-cols-2">
                    {/* Stage badge (dropdown) — colored so the timeline flow is readable. */}
                    <div>
                      <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[var(--text-secondary)]">
                        {isConverted ? "Status" : "Stage"}
                      </label>
                      <KeyboardSelect
                        ref={followUpBadgeRef}
                        value={followUpBadge}
                        onChange={(value) => { badgeChosen.current = true; setFollowUpBadge(value); }}
                        options={isConverted ? clientBehaviourOptions(currentStatus) : leadStatusOptions(lead?.status)}
                        onConfirm={() => followUpFileRef.current?.focus()}
                        className="font-semibold"
                      />
                      <KeyboardHint id="hint-followup-stage" hint="Press ↓ or Enter to open · ↑↓ to move · Enter to select" />
                    </div>

                    {/* Optional attachment for this follow-up. */}
                    <div>
                      <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[var(--text-secondary)]">
                        Attachment <span className="font-normal normal-case text-[var(--text-muted)]">(optional)</span>
                      </label>
                      <input
                        ref={followUpFileRef}
                        type="file"
                        onChange={(e) => setFollowUpFile(e.target.files?.[0] || null)}
                        onKeyDown={(event) => {
                          if (event.key !== "Enter") return;
                          event.preventDefault();
                          followUpNoteRef.current?.focus();
                        }}
                        className="peer block w-full rounded-2xl border border-[var(--glass-border)] bg-[var(--glass-bg)] py-2 pl-3 text-sm text-[var(--text-secondary)] file:mr-3 file:rounded-xl file:border-0 file:bg-[var(--glass-bg-strong)] file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-[var(--text-primary)] hover:file:bg-[var(--glass-bg-hover)]"
                      />
                      <KeyboardHint id="hint-followup-attachment" hint="Space to browse files · Enter to continue" />
                    </div>
                  </div>

                  {/* Remark (last, full width). */}
                  <div>
                    <textarea
                      ref={followUpNoteRef}
                      onKeyDown={focusNextOnEnter(followUpSubmitRef)}
                      value={followUpNote}
                      onChange={(e) => setFollowUpNote(e.target.value)}
                      placeholder="Add a follow-up note (optional when changing stage)"
                      rows={3}
                      className="peer w-full rounded-2xl border border-[var(--glass-border)] bg-[var(--glass-bg)] px-4 py-2.5 text-sm text-[var(--text-primary)] outline-none transition placeholder:text-[var(--text-muted)] focus:border-[var(--glass-border-strong)] focus:bg-[var(--glass-bg-strong)]"
                    />
                    <KeyboardHint id="hint-followup-note" hint="Enter for next field · Shift+Enter for new line" />
                  </div>

                  <div className="flex justify-end">
                    <GlassButton
                      ref={followUpSubmitRef}
                      variant="primary"
                      size="md"
                      type="submit"
                      disabled={followUpSaving || !actionsOpen}
                      className="disabled:opacity-60"
                    >
                      <MessageSquarePlus size={16} />
                      {followUpSaving
                        ? "Saving..."
                        : !followUpNote.trim() && stageChanged
                          ? (isConverted ? "Update Status" : "Update Stage")
                          : "Add Follow-up"}
                    </GlassButton>
                  </div>
                </form>
              ) : null}

              <div className="mt-5 space-y-3">
                {followUps.length === 0 ? (
                  <p className="rounded-2xl border border-[var(--glass-border)] bg-[var(--glass-bg-subtle)] px-4 py-6 text-center text-sm text-[var(--text-muted)]">
                    {loading ? "Loading..." : "No follow-ups yet."}
                  </p>
                ) : (
                  followUps.map((item, index) => (
                    editingFollowUpId === item._id ? (
                      <div key={item._id || index} className="rounded-2xl border border-[var(--glass-border)] bg-[var(--glass-bg-subtle)] p-4">
                        <form onSubmit={handleSaveEditFollowUp} className="space-y-3">
                          <div>
                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                              <KeyboardSelect
                                ref={editBadgeRef}
                                value={editBadge}
                                onChange={(value) => setEditBadge(value)}
                                options={isConverted ? clientBehaviourOptions(item.badge) : leadStatusOptions(item.badge)}
                                onConfirm={() => editNoteRef.current?.focus()}
                                className="font-semibold"
                              />
                            </div>
                            <KeyboardHint id="hint-editfollowup-stage" hint="Press ↓ or Enter to open · ↑↓ to move · Enter to select" />
                          </div>
                          <div>
                            <textarea
                              ref={editNoteRef}
                              onKeyDown={focusNextOnEnter(editSubmitRef)}
                              value={editNote}
                              onChange={(e) => setEditNote(e.target.value)}
                              rows={3}
                              className="peer w-full rounded-2xl border border-[var(--glass-border)] bg-[var(--glass-bg)] px-4 py-2.5 text-sm text-[var(--text-primary)] outline-none transition focus:border-[var(--glass-border-strong)]"
                            />
                            <KeyboardHint id="hint-editfollowup-note" hint="Enter for next field · Shift+Enter for new line" />
                          </div>
                          <div className="flex justify-end gap-2">
                            <GlassButton
                              size="sm"
                              onClick={cancelEditFollowUp}
                              disabled={editSaving}
                              className="disabled:opacity-60"
                            >
                              <X size={14} />
                              Cancel
                            </GlassButton>
                            <GlassButton
                              ref={editSubmitRef}
                              variant="primary"
                              size="sm"
                              type="submit"
                              disabled={editSaving}
                              className="disabled:opacity-60"
                            >
                              {editSaving ? "Saving..." : "Save"}
                            </GlassButton>
                          </div>
                        </form>
                      </div>
                    ) : (
                      <LeadFollowUpItemCard
                        key={item._id || index}
                        item={item}
                        isConverted={isConverted}
                        action={actionsOpen && !item.messageDraftId ? (
                          <button
                            type="button"
                            onClick={() => startEditFollowUp(item)}
                            className="inline-flex items-center gap-1 rounded-xl px-2 py-1 text-xs font-semibold text-[var(--text-secondary)] transition hover:bg-[var(--glass-bg-hover)] hover:text-[var(--text-primary)]"
                          >
                            <Pencil size={13} />
                            Edit
                          </button>
                        ) : null}
                      />
                    )
                  ))
                )}
              </div>
            </Surface>
          </div>
        </div>
      </AdminWorkspaceShell>

      {showConvertConfirm && (
        <Modal
          open
          onClose={() => !converting && closeConvertConfirm()}
          title="Convert lead to client?"
          size="sm"
          footer={(
            <div className="flex gap-3">
              <GlassButton
                size="md"
                onClick={closeConvertConfirm}
                disabled={converting}
                className="flex-1 disabled:opacity-60"
              >
                Cancel
              </GlassButton>
              <GlassButton
                variant="primary"
                size="md"
                onClick={() => handleConvert(false)}
                disabled={converting}
                className="flex-1 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {converting ? <Loader2 size={16} className="animate-spin" /> : <UserCheck size={16} />}
                {converting ? "Converting..." : "Convert to Client"}
              </GlassButton>
            </div>
          )}
        >
          <div className="text-center">
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--badge-success-bg)] text-[var(--badge-success-fg)]">
              <UserCheck size={22} />
            </div>
            <p className="text-sm text-[var(--text-secondary)]">
              <span className="font-semibold text-[var(--text-primary)]">{lead?.name || "This lead"}</span> will get a new customer account with the default password <span className="font-semibold text-[var(--text-primary)]">1234</span>. The client can set their own password on first login.
            </p>
          </div>
        </Modal>
      )}

      {showUpgradeConfirm && (
        <Modal
          open
          onClose={() => !converting && closeConvertConfirm()}
          title={upgradeAccount.byPhone ? "Phone already has a website account" : "Email already has a website account"}
          size="sm"
          footer={(
            <div className="flex gap-3">
              <GlassButton
                size="md"
                onClick={closeConvertConfirm}
                disabled={converting}
                className="flex-1 disabled:opacity-60"
              >
                Cancel
              </GlassButton>
              <GlassButton
                variant="primary"
                size="md"
                onClick={() => handleConvert(true)}
                disabled={converting}
                className="flex-1 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {converting ? <Loader2 size={16} className="animate-spin" /> : <UserCheck size={16} />}
                {converting ? "Converting..." : "Use This Account"}
              </GlassButton>
            </div>
          )}
        >
          <div className="text-center">
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--badge-pending-bg)] text-[var(--badge-pending-fg)]">
              <UserCheck size={22} />
            </div>
            <p className="text-sm text-[var(--text-secondary)]">
              <span className="font-semibold text-[var(--text-primary)]">{upgradeAccount.email || lead?.email}</span> already signed up on the website{upgradeAccount.byPhone ? " with this lead's phone number. That email becomes the client's login" : ""}. Turn that account into this client's account? It keeps its website profile, and its password is reset to the default <span className="font-semibold text-[var(--text-primary)]">1234</span> — the client sets their own on first login.
            </p>
          </div>
        </Modal>
      )}

      <Modal
        open={sendMessageModalOpen && Boolean(lead)}
        onClose={() => {
          if (messageBusy || msgPreviewOpen || stopModalOpen) return;
          setSendMessageModalOpen(false);
          setTplPromptMode("");
          setTplPromptError("");
        }}
        eyebrow={lead?.name || lead?.phone || lead?.email || "Lead"}
        title="Send Message"
        size="xl"
        placement="center"
        footer={(
          <div className="flex flex-wrap items-center justify-end gap-2">
            <GlassButton
              type="button"
              size="md"
              disabled={messageBusy}
              onClick={() => {
                setSendMessageModalOpen(false);
                setTplPromptMode("");
                setTplPromptError("");
                setNotifyAdmin(false);
              }}
            >
              Close
            </GlassButton>
            <GlassButton
              type="button"
              size="md"
              onClick={() => setMsgPreviewOpen(true)}
              disabled={!msgText.trim()}
              className="disabled:cursor-not-allowed disabled:opacity-50"
            >
              Message Preview
            </GlassButton>
            {missingVars.some((k) => !String(customVarValues[k] || "").trim()) ? (
              <GlassButton
                type="button"
                size="md"
                onClick={() => handleInlineSend(true)}
                disabled={messageBusy || !actionsOpen || Boolean(lead?.contactBlock) || !msgText.trim()}
                className="disabled:cursor-not-allowed disabled:opacity-50"
              >
                Skip missing variables &amp; send
              </GlassButton>
            ) : null}
            <GlassButton
              type="button"
              variant="primary"
              size="md"
              onClick={async () => {
                const isRepeat = followUpState.mode === "repeat";
                const isScheduledOnce = !isRepeat && Boolean(followUpState.scheduleLater);
                if (isRepeat || isScheduledOnce) {
                  const validationErr = validateFollowUpState(followUpState);
                  if (validationErr) {
                    toast.error(validationErr);
                    return;
                  }
                  setMessageBusy(true);
                  try {
                    const res = await fetch(SummaryApi.startFollowUp.url, {
                      method: "post",
                      credentials: "include",
                      headers: { "content-type": "application/json" },
                      body: JSON.stringify(buildFollowUpPayload({
                        state: followUpState,
                        leadId,
                        orderId: selectedClientOrder?.id,
                        customValues: customVarValues,
                        channel: msgChannel,
                        subject: msgSubject,
                        text: msgText,
                      })),
                    });
                    const json = await res.json();
                    if (!res.ok || !json?.success) throw new Error(json?.message || "Could not schedule message");
                    setActiveFollowUp(json.data);
                    toast.success(isScheduledOnce ? "Message scheduled" : "Repeat follow-up scheduled");
                    setSendMessageModalOpen(false);
                  } catch (err) {
                    toast.error(err?.message || "Could not schedule message");
                  } finally {
                    setMessageBusy(false);
                  }
                  return;
                }
                handleInlineSend(false);
              }}
              disabled={messageBusy || !actionsOpen || Boolean(lead?.contactBlock) || !msgText.trim()}
              className="disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Send size={15} />
              {messageBusy ? "Sending…" : followUpState.mode === "repeat" ? "Start Follow-up" : followUpState.scheduleLater ? "Schedule Message" : "Send Message"}
            </GlassButton>
          </div>
        )}
      >
        <div className="space-y-3">
          {tplNotice ? (
            <div className="flex justify-end">
              <span className="text-xs font-semibold text-accent-text">{tplNotice}</span>
            </div>
          ) : null}

          <div>
            <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">Message source</label>
            <select
              value={msgSourceMode}
              onChange={(e) => {
                const nextMode = e.target.value;
                setMsgSourceMode(nextMode);
                setTplPromptMode("");
                setTplPromptError("");
                setTplNotice("");
                if (nextMode === "system") {
                  handleSelectSystemMessage(selectedSysKey || systemMessageOptions[0]?.id || "");
                } else {
                  const nextKind = nextMode === "reminder" ? "reminder" : nextMode === "manual_message" ? "manual_message" : "template";
                  const nextId = selectedLibIds[nextKind] || "";
                  if (nextId) {
                    handleSelectLibraryItem(nextId, nextKind);
                  } else {
                    setMsgChannel("whatsapp");
                    setMsgSubject("");
                    setMsgText("");
                  }
                }
              }}
              className="w-full rounded-xl border border-[var(--glass-border)] bg-[var(--glass-bg)] px-3 py-2 text-sm text-[var(--text-primary)] focus:border-[var(--glass-border-strong)] focus:outline-none"
            >
              <option value="manual_message">Manual Messages</option>
              <option value="template">Saved Templates</option>
              <option value="reminder">Saved Reminders</option>
              <option value="system">System Messages</option>
            </select>
          </div>

          {msgSourceMode !== "system" ? (
            <>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                    {activeLibKind === "manual_message" ? "Manual message" : activeLibKind === "reminder" ? "Saved reminder" : "Saved template"}
                  </label>
                  <select
                    value={selectedLibId}
                    onChange={(e) => handleSelectLibraryItem(e.target.value)}
                    className="w-full rounded-xl border border-[var(--glass-border)] bg-[var(--glass-bg)] px-3 py-2 text-sm text-[var(--text-primary)] focus:border-[var(--glass-border-strong)] focus:outline-none"
                  >
                    <option value="">Custom / Select saved…</option>
                    {activeLibList.map((t) => (
                      <option key={t.id} value={t.id}>{t.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">Channel</label>
                  <select
                    value={msgChannel}
                    onChange={(e) => { setMsgChannel(e.target.value); setTplNotice(""); }}
                    className="w-full rounded-xl border border-[var(--glass-border)] bg-[var(--glass-bg)] px-3 py-2 text-sm text-[var(--text-primary)] focus:border-[var(--glass-border-strong)] focus:outline-none"
                  >
                    <option value="whatsapp">WhatsApp only</option>
                    <option value="email">Email only</option>
                    <option value="both">Both (WhatsApp + Email)</option>
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  disabled={activeLibItem ? !libIsDirty : !msgText.trim()}
                  onClick={handleLibrarySave}
                  className="rounded-lg bg-[var(--nav-active-bg)] px-2.5 py-1 text-xs font-semibold text-[var(--nav-active-fg)] transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Save
                </button>
                <button
                  type="button"
                  onClick={() => { setTplPromptMode("save_as"); setTplPromptName(activeLibItem ? `${activeLibItem.name} copy` : ""); setTplPromptError(""); }}
                  className="rounded-lg border border-[var(--glass-border)] bg-[var(--glass-bg)] px-2.5 py-1 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--glass-bg-hover)]"
                >
                  Save as new
                </button>
                <button
                  type="button"
                  onClick={() => { setTplPromptMode("new"); setTplPromptName(""); setTplPromptError(""); }}
                  className="rounded-lg border border-[var(--glass-border)] bg-[var(--glass-bg)] px-2.5 py-1 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--glass-bg-hover)]"
                >
                  + New
                </button>
                <button
                  type="button"
                  disabled={!activeLibItem}
                  onClick={() => { if (!activeLibItem) return; setTplPromptMode("rename"); setTplPromptName(activeLibItem.name); setTplPromptError(""); }}
                  className="rounded-lg border border-[var(--glass-border)] bg-[var(--glass-bg)] px-2.5 py-1 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--glass-bg-hover)] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Rename
                </button>
                {activeLibItem ? (
                  <button
                    type="button"
                    disabled={libBusy}
                    onClick={handleDeleteLibraryItem}
                    className="rounded-lg border border-[var(--danger-border)] bg-[var(--danger-bg)] px-2.5 py-1 text-xs font-semibold text-[var(--danger-fg)] hover:bg-[var(--danger-bg-hover)]"
                  >
                    Delete
                  </button>
                ) : null}
              </div>

              {tplPromptMode ? (
                <div className="space-y-2 rounded-xl border border-[var(--glass-border)] bg-[var(--glass-bg-subtle)] p-2.5">
                  <label className="block text-xs font-semibold text-[var(--text-primary)]">
                    {tplPromptMode === "new" ? "New template name" : tplPromptMode === "save_as" ? "Save copy as" : "Rename to"}
                  </label>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      maxLength={80}
                      value={tplPromptName}
                      onChange={(e) => { setTplPromptName(e.target.value); if (tplPromptError) setTplPromptError(""); }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") { e.preventDefault(); handleConfirmTplPrompt(); }
                        if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); e.nativeEvent?.stopImmediatePropagation?.(); setTplPromptMode(""); setTplPromptError(""); }
                      }}
                      placeholder="Enter template name..."
                      className="min-w-0 flex-1 rounded-lg border border-[var(--glass-border)] bg-[var(--glass-bg)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] focus:border-[var(--glass-border-strong)] focus:outline-none"
                    />
                    <button type="button" disabled={!tplPromptName.trim()} onClick={handleConfirmTplPrompt} className="rounded-lg bg-[var(--nav-active-bg)] px-2.5 py-1.5 text-xs font-semibold text-[var(--nav-active-fg)] disabled:opacity-40">Save</button>
                    <button type="button" onClick={() => { setTplPromptMode(""); setTplPromptError(""); }} className="rounded-lg border border-[var(--glass-border)] bg-[var(--glass-bg)] px-2.5 py-1.5 text-xs font-semibold text-[var(--text-secondary)]">Cancel</button>
                  </div>
                  {tplPromptError ? <p className="text-xs font-medium text-[var(--danger-fg)]">{tplPromptError}</p> : null}
                </div>
              ) : null}
            </>
          ) : (
            <div className="space-y-2">
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">System message</label>
                  <select
                    value={selectedSysKey}
                    onChange={(e) => handleSelectSystemMessage(e.target.value)}
                    className="w-full rounded-xl border border-[var(--glass-border)] bg-[var(--glass-bg)] px-3 py-2 text-sm text-[var(--text-primary)] focus:border-[var(--glass-border-strong)] focus:outline-none"
                  >
                    {systemMessageOptions.length === 0 ? (
                      <option value="">No system messages available</option>
                    ) : systemMessageOptions.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.templateName && opt.templateName !== "Standard" && opt.templateName !== opt.label
                          ? `${opt.label} — ${opt.templateName}`
                          : opt.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">Channel</label>
                  <select
                    value={msgChannel}
                    onChange={(e) => { setMsgChannel(e.target.value); setTplNotice(""); }}
                    className="w-full rounded-xl border border-[var(--glass-border)] bg-[var(--glass-bg)] px-3 py-2 text-sm text-[var(--text-primary)] focus:border-[var(--glass-border-strong)] focus:outline-none"
                  >
                    <option value="whatsapp">WhatsApp only</option>
                    <option value="email">Email only</option>
                    <option value="both">Both (WhatsApp + Email)</option>
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  disabled={libBusy || !activeSysOpt || !sysIsDirty || !msgText.trim()}
                  onClick={handleSystemSave}
                  className="rounded-lg bg-[var(--nav-active-bg)] px-2.5 py-1 text-xs font-semibold text-[var(--nav-active-fg)] transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Save
                </button>
                <button
                  type="button"
                  disabled={libBusy || !activeSysOpt || Boolean(activeSysOpt.system)}
                  onClick={() => { if (!activeSysOpt || activeSysOpt.system) return; setTplPromptMode("rename"); setTplPromptName(activeSysOpt.templateName || activeSysOpt.label); setTplPromptError(""); }}
                  className="rounded-lg border border-[var(--glass-border)] bg-[var(--glass-bg)] px-2.5 py-1 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--glass-bg-hover)] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Rename
                </button>
              </div>

              {tplPromptMode === "rename" ? (
                <div className="space-y-2 rounded-xl border border-[var(--glass-border)] bg-[var(--glass-bg-subtle)] p-2.5">
                  <label className="block text-xs font-semibold text-[var(--text-primary)]">Rename to</label>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      maxLength={80}
                      value={tplPromptName}
                      onChange={(e) => { setTplPromptName(e.target.value); if (tplPromptError) setTplPromptError(""); }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") { e.preventDefault(); handleConfirmTplPrompt(); }
                        if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); e.nativeEvent?.stopImmediatePropagation?.(); setTplPromptMode(""); setTplPromptError(""); }
                      }}
                      placeholder="Enter template name..."
                      className="min-w-0 flex-1 rounded-lg border border-[var(--glass-border)] bg-[var(--glass-bg)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] focus:border-[var(--glass-border-strong)] focus:outline-none"
                    />
                    <button type="button" disabled={libBusy || !tplPromptName.trim()} onClick={handleConfirmTplPrompt} className="rounded-lg bg-[var(--nav-active-bg)] px-2.5 py-1.5 text-xs font-semibold text-[var(--nav-active-fg)] disabled:opacity-40">Save</button>
                    <button type="button" onClick={() => { setTplPromptMode(""); setTplPromptError(""); }} className="rounded-lg border border-[var(--glass-border)] bg-[var(--glass-bg)] px-2.5 py-1.5 text-xs font-semibold text-[var(--text-secondary)]">Cancel</button>
                  </div>
                  {tplPromptError ? <p className="text-xs font-medium text-[var(--danger-fg)]">{tplPromptError}</p> : null}
                </div>
              ) : null}

              {activeSysOpt?.note ? (
                <p className="rounded-lg border border-[var(--badge-pending-border)] bg-[var(--badge-pending-bg)] px-2.5 py-1.5 text-xs text-[var(--badge-pending-fg)]">
                  {activeSysOpt.note}
                </p>
              ) : null}
              {lead?.proposalSentAt ? (
                <div className="flex flex-wrap items-center gap-2">
                  <ProposalSentBadge className="px-3 py-1 text-xs" />
                </div>
              ) : null}
              {finalMessageBlock}
            </div>
          )}

          {lead?.contactBlock ? (
            <div className="rounded-xl border border-[var(--glass-border)] bg-[var(--glass-bg-subtle)] p-2.5">
              <Badge tone="neutral" size="sm">{lead.contactBlock.label}</Badge>
              <p className="mt-1.5 text-xs text-[var(--text-muted)]">{lead.contactBlock.message}</p>
            </div>
          ) : null}
          {lead?.nameFromWhatsapp ? <p className="text-xs font-medium text-[var(--badge-pending-fg)]">Name not confirmed: messages go without a name until you save it in Edit Lead.</p> : null}

          {msgChannel !== "whatsapp" ? (
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">Email subject</label>
              <input
                type="text"
                maxLength={300}
                value={msgSubject}
                onChange={(e) => { setMsgSubject(e.target.value); setTplNotice(""); }}
                placeholder="Enter email subject..."
                className="w-full rounded-xl border border-[var(--glass-border)] bg-[var(--glass-bg)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--glass-border-strong)] focus:outline-none"
              />
            </div>
          ) : null}

          {clientOrders.length > 0 ? (
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">Project / Plan (for variables)</label>
              <select
                aria-label="Project or Plan for variables"
                value={selectedClientOrder?.id || ""}
                onChange={(e) => { setSelectedOrderId(e.target.value); setCustomVarValues({}); }}
                className="w-full rounded-xl border border-[var(--glass-border)] bg-[var(--glass-bg)] px-3 py-2 text-sm text-[var(--text-primary)] focus:border-[var(--glass-border-strong)] focus:outline-none"
              >
                {clientOrders.map((ord) => (
                  <option key={ord.id} value={ord.id}>{ord.label}</option>
                ))}
              </select>
            </div>
          ) : null}

          <div>
            <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">Message</label>
            <LeadRichMessageEditor
              value={msgText}
              onChange={(next) => { setMsgText(next); setTplNotice(""); }}
              disabled={messageBusy}
              placeholder="Type a custom message or select a saved template above..."
            />
          </div>

          {missingVars.length > 0 ? (
            <div className="space-y-2 rounded-xl border border-[var(--badge-pending-border)] bg-[var(--badge-pending-bg)] p-3">
              <p className="text-xs font-semibold text-[var(--badge-pending-fg)]">
                Fill missing details (or send without them):
              </p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {missingVars.map((k) => (
                  <label key={k} className="block">
                    <span className="mb-0.5 block text-[11px] font-medium text-[var(--badge-pending-fg)]">{`{{${k}}}`}</span>
                    <input
                      type="text"
                      value={customVarValues[k] || ""}
                      onChange={(e) => setCustomVarValues((curr) => ({ ...curr, [k]: e.target.value }))}
                      placeholder={`Enter ${k}...`}
                      className="w-full rounded-lg border border-[var(--glass-border)] bg-[var(--glass-bg)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] focus:border-[var(--glass-border-strong)] focus:outline-none"
                    />
                  </label>
                ))}
              </div>
            </div>
          ) : null}

          <AdminFollowUpControls
            value={followUpState}
            onChange={setFollowUpState}
            activeRule={activeFollowUp}
            stopFooterPreview={stopFooterText}
            onEditStopFooter={handleOpenStopModal}
            onStopActive={async () => {
              if (!activeFollowUp?.id) return;
              try {
                const res = await fetch(SummaryApi.stopFollowUp.url, {
                  method: "post",
                  credentials: "include",
                  headers: { "content-type": "application/json" },
                  body: JSON.stringify({ runId: activeFollowUp.id }),
                });
                const json = await res.json();
                if (!res.ok || !json?.success) throw new Error(json?.message || "Could not stop follow-up");
                setActiveFollowUp(null);
                toast.success("Follow-up stopped");
              } catch (err) {
                toast.error(err?.message || "Could not stop follow-up");
              }
            }}
          />

          {followUpState.mode !== "repeat" && !followUpState.scheduleLater ? (
            <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-[var(--glass-border)] bg-[var(--glass-bg-subtle)] px-3 py-2.5 text-xs text-[var(--text-primary)]">
              <input
                type="checkbox"
                checked={notifyAdmin}
                disabled={messageBusy}
                onChange={(e) => setNotifyAdmin(e.target.checked)}
                className="mt-0.5 h-4 w-4 shrink-0 rounded border-[var(--glass-border-strong)] accent-[var(--nav-active-bg)]"
              />
              <span>
                <span className="block font-semibold">Notify Admin</span>
                <span className="block text-[11px] text-[var(--text-muted)]">
                  Send an automated WhatsApp alert to Admin with the lead details and exact message sent.
                </span>
              </span>
            </label>
          ) : null}
        </div>
      </Modal>

      {stopModalOpen && stopDraft ? (
        <Modal
          open={stopModalOpen}
          onClose={() => { if (!stopBusy) setStopModalOpen(false); }}
          eyebrow="Stop / Unsubscribe Footer"
          title="Edit Stop Footer"
          size="md"
          placement="center"
          footer={(
            <div className="flex justify-end gap-2">
              <GlassButton type="button" size="sm" disabled={stopBusy} onClick={() => setStopModalOpen(false)}>
                Cancel
              </GlassButton>
              <GlassButton type="button" variant="primary" size="sm" disabled={stopBusy} onClick={() => void handleSaveStopSettings()}>
                {stopBusy ? "Saving..." : "Save"}
              </GlassButton>
            </div>
          )}
        >
          <div className="space-y-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">Trigger word (no spaces)</label>
              <input
                type="text"
                maxLength={40}
                value={stopDraft.trigger || ""}
                onChange={(e) => setStopDraft((curr) => ({ ...curr, trigger: e.target.value }))}
                placeholder="STOP"
                className="w-full rounded-xl border border-[var(--glass-border)] bg-[var(--glass-bg)] px-3 py-2 text-sm text-[var(--text-primary)] focus:border-[var(--glass-border-strong)] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">WhatsApp footer text (supports {"{{trigger}}"})</label>
              <textarea
                rows={2}
                maxLength={300}
                value={stopDraft.whatsappText || ""}
                onChange={(e) => setStopDraft((curr) => ({ ...curr, whatsappText: e.target.value }))}
                className="w-full rounded-xl border border-[var(--glass-border)] bg-[var(--glass-bg)] px-3 py-2 text-sm text-[var(--text-primary)] focus:border-[var(--glass-border-strong)] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">Email footer text</label>
              <input
                type="text"
                maxLength={300}
                value={stopDraft.emailText || ""}
                onChange={(e) => setStopDraft((curr) => ({ ...curr, emailText: e.target.value }))}
                className="w-full rounded-xl border border-[var(--glass-border)] bg-[var(--glass-bg)] px-3 py-2 text-sm text-[var(--text-primary)] focus:border-[var(--glass-border-strong)] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">Auto-reply confirmation text</label>
              <textarea
                rows={2}
                maxLength={300}
                value={stopDraft.confirmText || ""}
                onChange={(e) => setStopDraft((curr) => ({ ...curr, confirmText: e.target.value }))}
                className="w-full rounded-xl border border-[var(--glass-border)] bg-[var(--glass-bg)] px-3 py-2 text-sm text-[var(--text-primary)] focus:border-[var(--glass-border-strong)] focus:outline-none"
              />
            </div>
            {stopError ? (
              <p className="text-xs font-medium text-red-400">{stopError}</p>
            ) : null}
          </div>
        </Modal>
      ) : null}

      {msgPreviewOpen ? (
        <Modal
          open={msgPreviewOpen}
          onClose={() => setMsgPreviewOpen(false)}
          eyebrow="Message Preview"
          title={selectedClientOrder ? selectedClientOrder.label : (lead?.name || lead?.phone || "Lead")}
          size="lg"
          placement="center"
          footer={(
            <div className="flex justify-end">
              <GlassButton type="button" size="md" onClick={() => setMsgPreviewOpen(false)}>
                Close
              </GlassButton>
            </div>
          )}
        >
          <div className="space-y-3">
            {msgChannel !== "whatsapp" ? (
              <div className="rounded-xl border border-[var(--glass-border)] bg-[var(--glass-bg-subtle)] px-3 py-2 text-xs text-[var(--text-secondary)]">
                <strong className="text-[var(--text-primary)]">Subject:</strong>{" "}
                {previewRendered.subject || "(No subject)"}
              </div>
            ) : null}
            <div className="rounded-2xl border border-[var(--glass-border)] bg-[var(--glass-bg-subtle)] p-4">
              {previewRendered.text ? (
                <div
                  className="prose prose-sm max-w-none text-sm leading-relaxed text-[var(--text-primary)] [&_ol]:my-1.5 [&_ol]:list-decimal [&_ol]:pl-5 [&_p]:my-1.5 [&_ul]:my-1.5 [&_ul]:list-disc [&_ul]:pl-5"
                  dangerouslySetInnerHTML={{ __html: markupToHtml(previewRendered.text) }}
                />
              ) : (
                <p className="text-xs italic text-[var(--text-muted)]">
                  (Message is empty or all variables on the lines are missing)
                </p>
              )}
            </div>
            {missingVars.some((k) => !String(customVarValues[k] || "").trim()) ? (
              <p className="text-xs text-[var(--badge-pending-fg)]">
                Note: Lines with unfilled variables are hidden above (same as when sent with Skip missing variables).
              </p>
            ) : null}
          </div>
        </Modal>
      ) : null}

      {editLeadMode && lead ? (
        <EditLeadModal
          lead={lead}
          forConvert={editLeadMode === "convert"}
          onClose={() => setEditLeadMode(null)}
          onSaved={handleLeadSaved}
        />
      ) : null}

      <CallNumberModal
        open={Boolean(callModalTarget)}
        onClose={() => setCallModalTarget(null)}
        phone={callModalTarget?.phone || ""}
        label={callModalTarget?.label || ""}
      />
    </>
  );
};

export default AdminLeadDetailPage;
