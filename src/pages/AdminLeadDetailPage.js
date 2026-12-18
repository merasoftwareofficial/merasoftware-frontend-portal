import { useLeadResource } from '../hooks/useLeadResource';
import { useLeadUpdates } from '../hooks/useLeadUpdates';
import React, { useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import { ArrowLeft, Building2, Download, Loader2, Mail, MessageSquarePlus, Pencil, Send, UserCheck, UserPlus, X } from "lucide-react";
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
import { clientBehaviourOptions, DEFAULT_CLIENT_BEHAVIOUR, DEFAULT_LEAD_STATUS, leadStatusLabel, leadStatusOptions, leadStatusStyle, offerStageOptions } from "../helpers/leadStatuses";
import LeadProposals from "../components/admin/LeadProposals";
import LeadRichMessageEditor from "../components/admin/LeadRichMessageEditor";
import ProposalSentBadge from "../components/admin/ProposalSentBadge";
import OfferSubscribedBadge from "../components/admin/OfferSubscribedBadge";
import WhatsAppPhoneBadge from "../components/admin/WhatsAppPhoneBadge";
import AdminFollowUpControls, { DEFAULT_FOLLOW_UP_STATE } from "../components/admin/AdminFollowUpControls";

const formatDateTime = (value) => {
  if (!value) return "N/A";
  return new Date(value).toLocaleString("en-IN");
};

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

  // Inline Send Message UI state (SSOT Client Templates vs System/Countdown Messages)
  const [msgSourceMode, setMsgSourceMode] = useState("template"); // "template" | "system"
  const [savedClientTemplates, setSavedClientTemplates] = useState([]);
  const [libBusy, setLibBusy] = useState(false);
  const [selectedTplId, setSelectedTplId] = useState("");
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
  const msgSourceModeRef = useRef(msgSourceMode);
  msgSourceModeRef.current = msgSourceMode;

  useEffect(() => {
    let cancelled = false;
    const loadTemplates = async () => {
      try {
        const res = await fetch(`${SummaryApi.messageLibrary.url}?kind=template&audience=client`, { credentials: "include" });
        const json = await res.json().catch(() => null);
        if (!cancelled && res.ok && Array.isArray(json?.data)) {
          setSavedClientTemplates(json.data);
        }
      } catch {
        // Keep empty list if offline
      }
    };
    void loadTemplates();
    const onFocus = () => { void loadTemplates(); };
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

  const activeClientTpl = savedClientTemplates.find(t => t.id === selectedTplId) || null;
  const activeSysOpt = systemMessageOptions.find(o => o.id === selectedSysKey) || null;
  const tplIsDirty = activeClientTpl
    ? activeClientTpl.channel !== msgChannel || activeClientTpl.subject !== msgSubject || activeClientTpl.text !== msgText
    : Boolean(msgText.trim());
  const sysIsDirty = activeSysOpt
    ? activeSysOpt.channel !== msgChannel || activeSysOpt.subject !== msgSubject || activeSysOpt.text !== msgText
    : false;

  const handleSelectClientTemplate = (id) => {
    setSelectedTplId(id);
    setTplPromptMode("");
    setTplPromptError("");
    setTplNotice("");
    const picked = savedClientTemplates.find(t => t.id === id);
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

  const handleTemplateSave = async () => {
    if (!activeClientTpl) {
      setTplPromptMode("save_as");
      setTplPromptName("");
      setTplPromptError("");
      return;
    }
    try {
      setLibBusy(true);
      const res = await fetch(`${SummaryApi.messageLibrary.url}/${activeClientTpl.id}`, {
        method: "PUT",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ channel: msgChannel, subject: msgSubject, text: msgText }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.data) {
        toast.error(json?.message || "Could not save template");
        return;
      }
      setSavedClientTemplates(curr => curr.map(t => (t.id === activeClientTpl.id ? json.data : t)));
      setTplNotice("Saved ✓");
    } catch {
      toast.error("Could not save template");
    } finally {
      setLibBusy(false);
    }
  };

  const handleConfirmTplPrompt = async () => {
    const clean = tplPromptName.trim();
    if (!clean || libBusy) return;
    const dup = savedClientTemplates.some(t =>
      (tplPromptMode === "rename" && activeClientTpl ? t.id !== activeClientTpl.id : true)
      && t.name.toLowerCase() === clean.toLowerCase(),
    );
    if (dup) {
      setTplPromptError("A saved template with this name already exists.");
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
      } else if (tplPromptMode === "rename" && activeClientTpl) {
        const res = await fetch(`${SummaryApi.messageLibrary.url}/${activeClientTpl.id}`, {
          method: "PUT",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: clean }),
        });
        const json = await res.json().catch(() => null);
        if (!res.ok || !json?.data) {
          setTplPromptError(json?.message || "Could not rename template");
          return;
        }
        setSavedClientTemplates(curr => curr.map(t => (t.id === activeClientTpl.id ? json.data : t)));
        setTplNotice("Renamed ✓");
      } else {
        const isNew = tplPromptMode === "new";
        const res = await fetch(SummaryApi.messageLibrary.url, {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            kind: "template",
            audience: "client",
            name: clean,
            channel: msgChannel,
            subject: isNew ? "" : msgSubject,
            text: isNew ? "" : msgText,
          }),
        });
        const json = await res.json().catch(() => null);
        if (!res.ok || !json?.data) {
          setTplPromptError(json?.message || "Could not save template");
          return;
        }
        setSavedClientTemplates(curr => [...curr, json.data]);
        setSelectedTplId(json.data.id);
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
      setTplPromptError("Could not save template");
    } finally {
      setLibBusy(false);
    }
  };

  const handleDeleteClientTemplate = async () => {
    if (!activeClientTpl || libBusy) return;
    try {
      setLibBusy(true);
      const res = await fetch(`${SummaryApi.messageLibrary.url}/${activeClientTpl.id}/delete`, {
        method: "POST",
        credentials: "include",
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        toast.error(json?.message || "Could not delete template");
        return;
      }
      setSavedClientTemplates(curr => curr.filter(t => t.id !== activeClientTpl.id));
      setSelectedTplId("");
      setTplNotice("Deleted");
    } catch {
      toast.error("Could not delete template");
    } finally {
      setLibBusy(false);
    }
  };

  const selectedClientOrder = useMemo(
    () => clientOrders.find(o => o.id === selectedOrderId) || clientOrders[0] || null,
    [clientOrders, selectedOrderId],
  );

  const missingVars = useMemo(() => {
    const tokens = [];
    const seen = new Set();
    const re = /\{\{\s*(\w+)\s*\}\}/g;
    let m;
    while ((m = re.exec(msgText)) !== null) {
      const k = m[1];
      if (k === "name" || seen.has(k)) continue;
      seen.add(k);
      const orderVals = selectedClientOrder?.values || {};
      const safeDefaults = new Set(["package", "packageName", "plan", "planName", "project", "portalLink", "link"]);
      const hasOrderVal = Boolean(String(orderVals[k] ?? "").trim());
      if (!hasOrderVal && !safeDefaults.has(k)) tokens.push(k);
    }
    return tokens;
  }, [msgText, selectedClientOrder]);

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
        }),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok || !result?.success) {
        toast.error(result?.message || "Could not send message");
        return;
      }
      toast.success("Message sent");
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
  const [followUpOffer, setFollowUpOffer] = useState("");
  const [timelineTab, setTimelineTab] = useState("all");
  const [followUpSaving, setFollowUpSaving] = useState(false);
  const [offerSubSaving, setOfferSubSaving] = useState(false);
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
        const { name, nameFromWhatsapp, businessName, phone, altPhone, email, source, status, updatedAt, proposalSentAt, offerSubscribedAt, clientBehaviour, convertedToUserId } = data;
        patchCachedRow(SummaryApi.adminLeads.url, data._id, { name, nameFromWhatsapp, businessName, phone, altPhone, email, source, status, updatedAt, proposalSentAt, offerSubscribedAt, clientBehaviour, convertedToUserId });
      }
      // Live reads must not overwrite an in-progress follow-up selection. "Initial" is also the first
      // current answer after kept data, which corrects the kept stage unless the admin already chose one.
      if (initial && !badgeChosen.current) setFollowUpBadge(data?.convertedToUserId ? data.clientBehaviour || DEFAULT_CLIENT_BEHAVIOUR : data?.status || DEFAULT_LEAD_STATUS);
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
  const isMatured = isConverted || lead?.status === "Won";
  // One current status for the panel and the follow-up form: a client's status, or a lead's stage.
  const currentStatus = isConverted ? lead?.clientBehaviour || DEFAULT_CLIENT_BEHAVIOUR : lead?.status;

  const offerTargets = useMemo(() => lead?.offerTargets || [], [lead]);
  const targetFor = (slug) => offerTargets.find((row) => row.offerSlug === slug);
  const chosenTarget = targetFor(followUpOffer);

  // Choosing an offer means the stage below is that offer's. General goes back to the lead's own.
  const chooseFollowUpOffer = (slug) => {
    badgeChosen.current = true;
    setFollowUpOffer(slug);
    setFollowUpBadge(targetFor(slug)?.stage || currentStatus || DEFAULT_LEAD_STATUS);
  };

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
        : finalMessage.listening === false ? "Time is up. WhatsApp is offline: Dead is decided when it reconnects." : "Time is up. Checking for a reply now…");
    };
    update();
    const timer = setInterval(update, 1000);
    return () => clearInterval(timer);
  }, [finalMessage?.status, finalMessage?.deadlineAt, finalMessage?.listening, lead?.serverNow]);
  const finalMessageAction = !actionsOpen ? null : finalMessage?.status === "review" ? "Review final message" : lead?.finalMessageCanStart ? "Start final message" : null;
  const finalMessageLine = !finalMessage ? (currentStatus === "Negative" ? "Not started. No countdown is running." : "") : {
    review: "Waiting for your Send or Don't Send. The countdown has not started.",
    queued: "Queued on WhatsApp. The countdown starts when it sends.",
    waiting: `Sent. Waiting for a reply; ${isConverted ? "the current status" : "the lead"} moves to Dead after ${finalMessage.deadlineAt ? new Date(finalMessage.deadlineAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" }) : "the wait"}.`,
    replied: finalMessage.decision ? `Replied: "${finalMessage.lastReplyText || "Message"}". Decision made.` : `Replied: "${finalMessage.lastReplyText || "Message"}". Decide in Communication → Final Message.`,
    dead: `No reply in time. ${isConverted ? "Current status" : "Stage"} moved to Dead.`,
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

  const handleToggleOfferSubscription = async () => {
    if (!actionsOpen || offerSubSaving) return;
    const nextSubscribed = !Boolean(lead?.offerSubscribedAt);
    try {
      setOfferSubSaving(true);
      const response = await fetch(`${SummaryApi.updateLead.url}/${leadId}`, {
        method: SummaryApi.updateLead.method,
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "setOfferSubscription", subscribed: nextSubscribed }),
      });
      const result = await response.json();
      if (!result.success) {
        toast.error(result.message || "Failed to update offer subscription");
        return;
      }
      toast.success(nextSubscribed ? "Added to Offer Subscription" : "Removed from Offer Subscription");
      await fetchLead();
    } catch (error) {
      console.error("Error updating offer subscription:", error);
      toast.error("Error updating offer subscription");
    } finally {
      setOfferSubSaving(false);
    }
  };

  const handleAddFollowUp = async (event) => {
    event.preventDefault();
    if (!followUpNote.trim()) {
      toast.error("Please write a follow-up note");
      return;
    }
    try {
      setFollowUpSaving(true);
      // Multipart so the optional file rides along in the same request; adding the
      // follow-up also moves the lead's stage to the chosen badge (backend merge).
      const formData = new FormData();
      formData.append("action", "followUp");
      formData.append("badge", chosenTarget || isConverted ? followUpBadge : isMatured ? "Won" : followUpBadge);
      formData.append("note", followUpNote);
      if (chosenTarget) formData.append("offerSlug", chosenTarget.offerSlug);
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
        toast.error(result.message || "Failed to add follow-up");
        return;
      }
      toast.success("Follow-up added");
      noticeFinalMessage(result.finalMessageNote);
      setFollowUpNote("");
      setFollowUpFile(null);
      await fetchLead();
    } catch (error) {
      console.error("Error adding follow-up:", error);
      toast.error("Error adding follow-up");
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
    const list = (lead?.followUps || []).filter((item) => timelineTab === "all" || (timelineTab === "general" ? !item.offerSlug : item.offerSlug === timelineTab));
    return [...list].sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
  }, [lead, timelineTab]);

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
              <AdminInfoPill label={isConverted ? "Identity" : "Status"} value={isConverted ? "Client" : shownLead || !loading ? leadStatusLabel(shownLead?.status) : "..."} />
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
                <div className="flex items-center gap-3 text-sm text-[var(--text-primary)]">
                  <Mail size={16} className="shrink-0 text-[var(--text-muted)]" />
                  <span className="truncate">{contactEmail || (loading ? "..." : "N/A")}</span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <WhatsAppPhoneBadge phone={contactPhone} fallback={loading ? "..." : "N/A"} />
                  {lead?.altPhone ? (
                    <WhatsAppPhoneBadge phone={lead.altPhone} label="Alternate" />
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
                  {lead.inquiry.profileName ? <p className="mt-1 text-xs text-[var(--text-muted)]">WhatsApp name: {lead.inquiry.profileName} (may not be their real name)</p> : null}
                </div>
              ) : null}
              {lead?.notes ? (
                <div className="mt-4 border-t border-[var(--glass-border)] pt-4">
                  <h4 className="text-xs font-bold uppercase tracking-wide text-[var(--text-secondary)]">Notes</h4>
                  <p className="mt-2 whitespace-pre-wrap text-sm text-[var(--text-primary)]">{lead.notes}</p>
                </div>
              ) : null}
              {shownLead ? (
                <div className="mt-4 border-t border-[var(--glass-border)] pt-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h4 className="text-xs font-bold uppercase tracking-wide text-[var(--text-secondary)]">Offer Subscription</h4>
                      <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                        {shownLead.offerSubscribedAt ? "Subscribed to offer campaigns." : "Not in offer subscription."}
                      </p>
                    </div>
                    <GlassButton
                      size="sm"
                      variant={shownLead.offerSubscribedAt ? "glass" : "primary"}
                      disabled={!actionsOpen || offerSubSaving}
                      onClick={handleToggleOfferSubscription}
                      className="disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {offerSubSaving ? "Saving..." : shownLead.offerSubscribedAt ? "Remove" : "Add to Offer Subscription"}
                    </GlassButton>
                  </div>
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
                {tplNotice ? <span className="text-xs font-semibold text-accent-text">{tplNotice}</span> : null}
              </div>

              <div className="mt-3 space-y-3">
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
                      } else if (selectedTplId) {
                        handleSelectClientTemplate(selectedTplId);
                      } else {
                        setMsgChannel("whatsapp");
                        setMsgSubject("");
                        setMsgText("");
                      }
                    }}
                    className="w-full rounded-xl border border-[var(--glass-border)] bg-[var(--glass-bg)] px-3 py-2 text-sm text-[var(--text-primary)] focus:border-[var(--glass-border-strong)] focus:outline-none"
                  >
                    <option value="template">Saved Templates (Client)</option>
                    <option value="system">System Messages</option>
                  </select>
                </div>

                {msgSourceMode === "template" ? (
                  <>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">Saved template</label>
                        <select
                          value={selectedTplId}
                          onChange={(e) => handleSelectClientTemplate(e.target.value)}
                          className="w-full rounded-xl border border-[var(--glass-border)] bg-[var(--glass-bg)] px-3 py-2 text-sm text-[var(--text-primary)] focus:border-[var(--glass-border-strong)] focus:outline-none"
                        >
                          <option value="">Custom / Select saved…</option>
                          {savedClientTemplates.map((t) => (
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
                        disabled={activeClientTpl ? !tplIsDirty : !msgText.trim()}
                        onClick={handleTemplateSave}
                        className="rounded-lg bg-[var(--nav-active-bg)] px-2.5 py-1 text-xs font-semibold text-[var(--nav-active-fg)] transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        Save
                      </button>
                      <button
                        type="button"
                        onClick={() => { setTplPromptMode("save_as"); setTplPromptName(activeClientTpl ? `${activeClientTpl.name} copy` : ""); setTplPromptError(""); }}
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
                        disabled={!activeClientTpl}
                        onClick={() => { if (!activeClientTpl) return; setTplPromptMode("rename"); setTplPromptName(activeClientTpl.name); setTplPromptError(""); }}
                        className="rounded-lg border border-[var(--glass-border)] bg-[var(--glass-bg)] px-2.5 py-1 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--glass-bg-hover)] disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        Rename
                      </button>
                      {activeClientTpl ? (
                        <button
                          type="button"
                          onClick={handleDeleteClientTemplate}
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
                              if (e.key === "Escape") { e.preventDefault(); setTplPromptMode(""); setTplPromptError(""); }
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
                              if (e.key === "Escape") { e.preventDefault(); setTplPromptMode(""); setTplPromptError(""); }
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
                    {(lead?.proposalSentAt || lead?.offerSubscribedAt) ? (
                      <div className="flex flex-wrap items-center gap-2">
                        {lead?.proposalSentAt ? <ProposalSentBadge className="px-3 py-1 text-xs" /> : null}
                        {lead?.offerSubscribedAt ? <OfferSubscribedBadge className="px-3 py-1 text-xs" /> : null}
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

                <div className="flex flex-col gap-2">
                  <GlassButton
                    variant="primary"
                    size="md"
                    onClick={async () => {
                      if (followUpState.mode === "repeat") {
                        setMessageBusy(true);
                        try {
                          const res = await fetch(SummaryApi.startFollowUp.url, {
                            method: "post",
                            credentials: "include",
                            headers: { "content-type": "application/json" },
                            body: JSON.stringify({
                              leadId,
                              orderId: followUpState.orderId || undefined,
                              channel: msgChannel,
                              subject: msgSubject,
                              text: msgText,
                              everyDays: followUpState.everyDays,
                              sendTime: followUpState.sendTime,
                              limitMode: followUpState.limitMode,
                              maxTimes: followUpState.maxTimes,
                              stopOn: followUpState.stopOn,
                              includeStopFooter: followUpState.includeStopFooter,
                            }),
                          });
                          const json = await res.json();
                          if (!res.ok || !json?.success) throw new Error(json?.message || "Could not start follow-up");
                          setActiveFollowUp(json.data);
                          toast.success("Repeat follow-up scheduled");
                        } catch (err) {
                          toast.error(err?.message || "Could not start follow-up");
                        } finally {
                          setMessageBusy(false);
                        }
                        return;
                      }
                      handleInlineSend(false);
                    }}
                    disabled={messageBusy || !actionsOpen || Boolean(lead?.contactBlock) || !msgText.trim()}
                    className="w-full disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Send size={15} />
                    {messageBusy ? "Sending…" : followUpState.mode === "repeat" ? "Start Follow-up" : "Send Message"}
                  </GlassButton>
                  {missingVars.some((k) => !String(customVarValues[k] || "").trim()) ? (
                    <GlassButton
                      size="sm"
                      onClick={() => handleInlineSend(true)}
                      disabled={messageBusy || !actionsOpen || Boolean(lead?.contactBlock) || !msgText.trim()}
                      className="w-full disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      Skip missing variables &amp; send
                    </GlassButton>
                  ) : null}
                </div>
              </div>
            </Surface>

            {offerTargets.length ? (
              <Surface size="card" radius="panel" sheen>
                <h3 className="text-xs font-bold uppercase tracking-wide text-[var(--text-secondary)]">Offers</h3>
                <ul className="mt-3 space-y-2">
                  {offerTargets.map((row) => (
                    <li key={row.offerSlug} className="flex items-center justify-between gap-2 text-sm text-[var(--text-primary)]">
                      <span className="min-w-0 break-words">{row.offerTitle || row.offerSlug}</span>
                      <span className={["inline-flex shrink-0 rounded-full border px-3 py-1 text-xs font-semibold", leadStatusStyle(row.stage)].join(" ")}>{leadStatusLabel(row.stage)}</span>
                    </li>
                  ))}
                </ul>
              </Surface>
            ) : null}

            <LeadProposals lead={lead} loading={loading} readOnly={isConverted} actionsOpen={actionsOpen} onChanged={fetchLead} />

            {!isConverted ? (
              <Surface size="card" radius="panel" sheen>
                <h3 className="text-xs font-bold uppercase tracking-wide text-[var(--text-secondary)]">Convert</h3>
                <p className="mt-2 text-xs text-[var(--text-muted)]">
                  Creates a customer account (default password <span className="font-semibold text-[var(--text-primary)]">1234</span>). Requires phone and email.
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
                  {offerTargets.length ? (
                    <div>
                      <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[var(--text-secondary)]">For</label>
                      <KeyboardSelect
                        value={followUpOffer}
                        onChange={chooseFollowUpOffer}
                        options={[{ value: "", label: "General" }, ...offerTargets.map((row) => ({ value: row.offerSlug, label: row.offerTitle || row.offerSlug }))]}
                        onConfirm={() => followUpBadgeRef.current?.focus()}
                      />
                    </div>
                  ) : null}
                  {/* Stage + file side by side; remark below (full width). */}
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {/* Stage badge (dropdown) — colored so the timeline flow is readable. */}
                    <div>
                      <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[var(--text-secondary)]">
                        {isConverted && !chosenTarget ? "Status" : "Stage"}
                      </label>
                      <KeyboardSelect
                        ref={followUpBadgeRef}
                        value={chosenTarget || isConverted ? followUpBadge : isMatured ? "Won" : followUpBadge}
                        onChange={(value) => { badgeChosen.current = true; setFollowUpBadge(value); }}
                        options={chosenTarget ? offerStageOptions(chosenTarget.stage) : isConverted ? clientBehaviourOptions(currentStatus) : isMatured ? [{ value: "Won", label: "Matured", className: leadStatusStyle("Won") }] : leadStatusOptions(lead?.status)}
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
                      placeholder="Add a follow-up note (call summary, next step, etc.)"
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
                      {followUpSaving ? "Adding..." : "Add Follow-up"}
                    </GlassButton>
                  </div>
                </form>
              ) : null}

              {offerTargets.length ? (
                <div className="mt-5 flex flex-wrap gap-2" role="group" aria-label="Show follow-ups for">
                  {[{ id: "all", label: "All" }, { id: "general", label: "General" }, ...offerTargets.map((row) => ({ id: row.offerSlug, label: row.offerTitle || row.offerSlug }))].map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      aria-pressed={timelineTab === tab.id}
                      onClick={() => setTimelineTab(tab.id)}
                      className={[
                        "rounded-full px-3.5 py-1.5 text-xs font-semibold transition",
                        timelineTab === tab.id
                          ? "bg-[var(--nav-active-bg)] text-[var(--nav-active-fg)] shadow-[var(--nav-active-shadow)]"
                          : "border border-[var(--glass-border)] bg-[var(--glass-bg)] text-[var(--text-secondary)] hover:bg-[var(--glass-bg-hover)] hover:text-[var(--text-primary)]",
                      ].join(" ")}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              ) : null}

              <div className="mt-5 space-y-3">
                {followUps.length === 0 ? (
                  <p className="rounded-2xl border border-[var(--glass-border)] bg-[var(--glass-bg-subtle)] px-4 py-6 text-center text-sm text-[var(--text-muted)]">
                    {loading ? "Loading..." : "No follow-ups yet."}
                  </p>
                ) : (
                  followUps.map((item, index) => (
                    <div key={item._id || index} className="rounded-2xl border border-[var(--glass-border)] bg-[var(--glass-bg-subtle)] p-4">
                      {editingFollowUpId === item._id ? (
                        <form onSubmit={handleSaveEditFollowUp} className="space-y-3">
                          <div>
                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                              <KeyboardSelect
                                ref={editBadgeRef}
                                value={editBadge}
                                onChange={(value) => setEditBadge(value)}
                                options={item.offerSlug ? offerStageOptions(targetFor(item.offerSlug)?.stage, item.badge) : isMatured ? [{ value: item.badge, label: leadStatusLabel(item.badge), className: leadStatusStyle(item.badge) }] : leadStatusOptions(item.badge)}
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
                      ) : (
                        <>
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                              {item.badge ? (
                                <span
                                  className={[
                                    "inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold",
                                    leadStatusStyle(item.badge),
                                  ].join(" ")}
                                >
                                  {isConverted && item.badge === "Won" && !item.offerSlug ? "Client" : leadStatusLabel(item.badge)}
                                </span>
                              ) : null}
                              {item.offerSlug ? (
                                <Badge tone="neutral" size="sm">
                                  {targetFor(item.offerSlug)?.offerTitle || item.offerSlug}
                                </Badge>
                              ) : null}
                            </div>
                            {actionsOpen && !item.messageDraftId ? (
                              <button
                                type="button"
                                onClick={() => startEditFollowUp(item)}
                                className="inline-flex items-center gap-1 rounded-xl px-2 py-1 text-xs font-semibold text-[var(--text-secondary)] transition hover:bg-[var(--glass-bg-hover)] hover:text-[var(--text-primary)]"
                              >
                                <Pencil size={13} />
                                Edit
                              </button>
                            ) : null}
                          </div>
                          <p className="mt-2 whitespace-pre-wrap text-sm text-[var(--text-primary)]">{item.note}</p>
                          {item.attachment?.downloadLink ? (
                            <a
                              href={item.attachment.downloadLink}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="mt-3 inline-flex items-center gap-1.5 rounded-xl border border-[var(--glass-border)] bg-[var(--glass-bg)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] transition hover:bg-[var(--glass-bg-hover)]"
                            >
                              <Download size={14} />
                              <span className="max-w-[200px] truncate">{item.attachment.name || "Attachment"}</span>
                            </a>
                          ) : null}
                          <p className="mt-2 text-xs text-[var(--text-muted)]">
                            {item.createdBy?.name ? `${item.createdBy.name} · ` : ""}
                            {formatDateTime(item.createdAt)}
                          </p>
                        </>
                      )}
                    </div>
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

      {editLeadMode && lead ? (
        <EditLeadModal
          lead={lead}
          forConvert={editLeadMode === "convert"}
          onClose={() => setEditLeadMode(null)}
          onSaved={handleLeadSaved}
        />
      ) : null}
    </>
  );
};

export default AdminLeadDetailPage;
