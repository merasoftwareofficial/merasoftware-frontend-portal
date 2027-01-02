// Presentation & SSOT helpers for Lead & Client categories.
// The authoritative list and rules come from backend helpers/leadStatuses.js (`categoryConfig`).
export const PROPOSAL_SENT = "Proposal Sent";
export const OFFER_SUBSCRIPTION = "OfferSubscription";
export const DEFAULT_LEAD_STATUS = "Contacted";
export const DEFAULT_CLIENT_CATEGORY = "Contacted";
export const DEFAULT_CLIENT_BEHAVIOUR = DEFAULT_CLIENT_CATEGORY;
export const NEW_LEAD_WELCOME_STATUSES = [DEFAULT_LEAD_STATUS, OFFER_SUBSCRIPTION];

const CATEGORY_DISPLAY = {
  Inquiry: { label: "Inquiry", style: "bg-violet-100 text-violet-800 border-violet-200", outline: "border-violet-500", tone: "pending" },
  Contacted: { label: "Ongoing", style: "bg-blue-100 text-blue-800 border-blue-200", outline: "border-blue-500", tone: "pending" },
  Reservation: { label: "Reservation", style: "bg-indigo-100 text-indigo-800 border-indigo-200", outline: "border-indigo-500", tone: "pending" },
  OfferSubscription: { label: "Subscribed", style: "bg-teal-100 text-teal-800 border-teal-200", outline: "border-teal-500", tone: "pending" },
  NoAnswer: { label: "No Answer", style: "bg-orange-100 text-orange-800 border-orange-200", outline: "border-orange-500", tone: "pending" },
  Unreachable: { label: "Unavailable", style: "bg-slate-100 text-slate-700 border-slate-200", outline: "border-slate-500", tone: "pending" },
  NotNow: { label: "Not Now", style: "bg-amber-100 text-amber-800 border-amber-200", outline: "border-amber-500", tone: "pending" },
  NotInterested: { label: "Defaulter", style: "bg-stone-200 text-stone-700 border-stone-300", outline: "border-stone-500", tone: "neutral" },
  Incapable: { label: "Incapable", style: "bg-rose-100 text-rose-800 border-rose-200", outline: "border-rose-500", tone: "neutral" },
  Negative: { label: "Negative", style: "bg-red-100 text-red-800 border-red-200", outline: "border-red-500", tone: "error" },
  Unsubscribed: { label: "Unsubscribed", style: "bg-zinc-200 text-zinc-700 border-zinc-300", outline: "border-zinc-400", tone: "neutral" },
  Dead: { label: "Not Interested", style: "bg-slate-200 text-slate-700 border-slate-300", outline: "border-slate-500", tone: "neutral" },
  Wrong: { label: "Mismatched", style: "bg-zinc-200 text-zinc-700 border-zinc-300", outline: "border-zinc-400", tone: "neutral" },
  // Per-offer purchase stage & historical timeline badges
  Won: { label: "Matured", style: "bg-emerald-100 text-emerald-800 border-emerald-200", outline: "border-emerald-500", tone: "success" },
  [PROPOSAL_SENT]: { label: PROPOSAL_SENT, style: "bg-amber-100 text-amber-800 border-amber-200", outline: "border-amber-500", tone: "pending" },
  Positive: { label: "Positive", style: "bg-cyan-100 text-cyan-800 border-cyan-200", outline: "border-cyan-500", tone: "pending" },
  Active: { label: "Active", style: "bg-teal-100 text-teal-800 border-teal-200", outline: "border-teal-500", tone: "pending" },
  Lazy: { label: "Lazy", style: "bg-yellow-100 text-yellow-800 border-yellow-200", outline: "border-yellow-500", tone: "pending" },
  Tough: { label: "Tough", style: "bg-orange-100 text-orange-800 border-orange-200", outline: "border-orange-500", tone: "pending" },
  Unhappy: { label: "Unhappy", style: "bg-rose-100 text-rose-800 border-rose-200", outline: "border-rose-500", tone: "error" },
};

let serverConfig = null;

export const syncLeadCategoryConfig = (config) => {
  if (config && Array.isArray(config.categories)) serverConfig = config;
};

export const LEAD_STATUSES = ["Inquiry", "Contacted", "Reservation", "OfferSubscription", "NoAnswer", "Unreachable", "NotNow", "NotInterested", "Incapable", "Negative", "Unsubscribed", "Dead", "Wrong"];
export const SELECTABLE_LEAD_STATUSES = ["Contacted", "OfferSubscription", "NoAnswer", "Unreachable", "NotNow", "NotInterested", "Incapable", "Negative", "Unsubscribed", "Dead", "Wrong"];

export const leadStatusLabel = (status) =>
  serverConfig?.labels?.[status] || CATEGORY_DISPLAY[status]?.label || status || "Ongoing";

export const leadStatusStyle = (status) =>
  (CATEGORY_DISPLAY[status] || CATEGORY_DISPLAY[DEFAULT_LEAD_STATUS]).style;

export const leadStatusOutline = (status) =>
  (CATEGORY_DISPLAY[status] || CATEGORY_DISPLAY[DEFAULT_LEAD_STATUS]).outline;

export const leadStatusTone = (status) =>
  CATEGORY_DISPLAY[status]?.tone || "neutral";

const toOption = (status) => ({
  value: status,
  label: leadStatusLabel(status),
  className: leadStatusStyle(status),
  outlineClassName: leadStatusOutline(status),
});

export const getClientCategoryOptions = () =>
  (serverConfig?.selectableClientCategories?.map((c) => c.value) || ["Contacted", "OfferSubscription", "NotNow", "NotInterested", "Incapable", "Negative", "Unsubscribed", "Dead"]).map(toOption);

export const CLIENT_CATEGORY_OPTIONS = getClientCategoryOptions();
export const CLIENT_BEHAVIOUR_OPTIONS = CLIENT_CATEGORY_OPTIONS;
export const CLIENT_BEHAVIOUR_FILTERS = CLIENT_CATEGORY_OPTIONS;

export const clientCategoryOptions = (current) => {
  const base = getClientCategoryOptions();
  return [
    ...(current && !base.some((option) => option.value === current) ? [toOption(current)] : []),
    ...base,
  ];
};
export const clientBehaviourOptions = clientCategoryOptions;

const SELECTABLE_OFFER_STAGES = ["Contacted", "Negative"];
export const offerStageOptions = (targetStage, current) => (targetStage === "Won" ? [toOption(current || "Won")] : [
  ...(targetStage && !SELECTABLE_OFFER_STAGES.includes(targetStage) ? [toOption(targetStage)] : []),
  ...SELECTABLE_OFFER_STAGES.map(toOption),
]);

export const leadStatusOptions = (current) => {
  const values = serverConfig?.selectableLeadCategories?.map((c) => c.value) || SELECTABLE_LEAD_STATUSES;
  const base = values.map(toOption);
  return [
    ...(current && !base.some((option) => option.value === current) ? [toOption(current)] : []),
    ...base,
  ];
};

export const getLeadCategoryList = () => {
  if (serverConfig?.categories) return serverConfig.categories;
  return [
    { value: "Inquiry", label: "Inquiry", systemOnly: true, leadOnly: true },
    { value: "Contacted", label: "Ongoing", systemOnly: false, leadOnly: false },
    { value: "Reservation", label: "Reservation", systemOnly: true, leadOnly: true },
    { value: "OfferSubscription", label: "Subscribed", systemOnly: false, leadOnly: false },
    { value: "NoAnswer", label: "No Answer", systemOnly: false, leadOnly: true },
    { value: "Unreachable", label: "Unavailable", systemOnly: false, leadOnly: true },
    { value: "NotNow", label: "Not Now", systemOnly: false, leadOnly: false },
    { value: "NotInterested", label: "Defaulter", systemOnly: false, leadOnly: false },
    { value: "Incapable", label: "Incapable", systemOnly: false, leadOnly: false },
    { value: "Negative", label: "Negative", systemOnly: false, leadOnly: false },
    { value: "Unsubscribed", label: "Unsubscribed", systemOnly: false, leadOnly: false },
    { value: "Dead", label: "Not Interested", systemOnly: false, leadOnly: false },
    { value: "Wrong", label: "Mismatched", systemOnly: false, leadOnly: true },
  ];
};
