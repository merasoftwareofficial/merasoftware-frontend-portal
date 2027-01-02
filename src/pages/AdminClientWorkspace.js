import { getResourceScope } from '../utils/resourceClient';
import RejectionReasonPicker from '../components/RejectionReasonPicker';
import { useResource } from '../hooks/useResource';
import {
  ADMIN_CLIENT_META_CACHE,
  ADMIN_ORDER_DETAIL_CACHE,
  ADMIN_UPLOADS_CACHE,
  ADMIN_WORKSPACE_CACHE,
} from '../utils/resourceCache';
import { useListScroll } from '../hooks/useListScroll';
import { buildCycleInstallmentPreview, buildInstallmentPreview, buildAdvanceInstallmentPreview, installmentName } from '../helpers/projectInstallments';
import { CYCLE_MONTHS, CYCLE_WORDS, defaultMonthlyChoice, packageChoiceText } from '../helpers/packageChoice';
import React, { useEffect, useMemo, useRef, useState } from "react";
import { useBlocker, useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import {
  ArrowLeft,
  FileText,
  Loader2,
  ShieldCheck,
  Wallet,
  Eye,
  EyeOff,
  Pencil,
  RotateCcw,
  Save,
  Trash2,
  Undo2,
  X,
  Copy,
  ShieldAlert,
  Upload,
  Download,
  Share2,
  Ban,
  Info,
  MoreHorizontal,
  Plus,
  ExternalLink,
  ArrowRightLeft,
} from "lucide-react";
import SummaryApi from "../common";
import displayINRCurrency from "../helpers/displayCurrency";
import { isFeatureForCategory } from "../helpers/projectCategoryOptions";
import useProjectCategories from "../hooks/useProjectCategories";
import { downloadAuthenticatedFile } from "../helpers/downloadFile";
import StorageService from "../utils/storageService";
import AdminInfoPill from "../components/admin/AdminInfoPill";
import EditLeadModal from "../components/admin/EditLeadModal";
import LeadRemarksModal, { clientLeadPreview, LeadRemarksButton } from "../components/admin/LeadRemarksModal";
import WhatsAppPhoneBadge from "../components/admin/WhatsAppPhoneBadge";
import AdminWorkspaceList from "../components/admin/AdminWorkspaceList";
import AdminWorkspaceShell, { AdminWorkspaceHeader } from "../components/admin/AdminWorkspaceShell";
import Surface from "../components/Surface";
import GlassButton from "../components/GlassButton";
import Badge from "../components/Badge";
import Modal from "../components/Modal";
import { leadStatusLabel } from "../helpers/leadStatuses";
import AdminWorkspaceTabs from "../components/admin/AdminWorkspaceTabs";
import AdminProjectCheckpointDetail from "../components/admin/AdminProjectCheckpointDetail";
import PortfolioSourceSettings, { getSafeProjectUrl } from "../components/admin/PortfolioSourceSettings";
import WebsitePreviewPanel from "../components/WebsitePreviewPanel";
import ClientSubmissionsPanel from "../components/admin/ClientSubmissionsPanel";
import ClientSetupWorkspacePanel from "../components/admin/ClientSetupWorkspacePanel";
import { ClientWorkHistoryPanel } from "../components/admin/ClientCredentialsPanel";
import { PlanOverviewPanel, StartPlanForClient } from "../components/admin/AdminPlanPanels";
import ReservedOffersPanel from "../components/admin/ReservedOffersPanel";
import AdminFollowUpControls, { DEFAULT_FOLLOW_UP_STATE, validateFollowUpState, buildFollowUpPayload } from "../components/admin/AdminFollowUpControls";
import {
  formatCurrency,
  getLedgerStatusLabel,
  buildLedgerItems,
  groupLedgerItemsByProject,
} from "../helpers/paymentLedger";
import { adminReturnState, getAdminReturnTarget, goToAdminReturn } from "../helpers/adminReturnNavigation";
import DataSpinner from "../components/admin/DataSpinner";
import focusFirstInteractiveElement, { getInteractiveElements } from "../utils/focusFirstInteractiveElement";
import { getItemSummary, getOrderCategoryLabel, getOrderDisplayName } from "../helpers/orderPresentation";
import { isPlanItem, hasActiveComplimentaryUpgrade } from "../helpers/orderType";
import ComplimentaryUpgrades from "../components/ComplimentaryUpgrades";
import IstDateTimePicker from "../components/IstDateTimePicker";
import { toIstParts, fromIstParts } from "../helpers/istDateTime";
import { getPaymentMethodText, isFreeInvoice, isComplimentaryInvoice, COMPLIMENTARY_INVOICE_LABEL } from "../helpers/invoicePresentation";
import PaymentMethodFields from "../components/PaymentMethodFields";
import AdminSwitchPackageModal from "../components/AdminSwitchPackageModal";
import PackageSwitchBanner from "../components/PackageSwitchBanner";
import {
  PAYMENT_METHOD_OPTIONS,
  createPaymentEntry,
  getPaymentEntryError,
  toPaymentRequest,
} from "../helpers/paymentMethodRules";

const CANCEL_REFUND_MODE_OPTIONS = [
  { key: "source", label: "To source", hint: "Same proportion it was paid" },
  { key: "wallet_first", label: "Wallet first", hint: "Fill the wallet, then the rest" },
  { key: "manual", label: "Manual", hint: "Set each method yourself" },
];

const OVERVIEW_TAB = { id: "overview", label: "Client Profile", active: true };
// One tab lists projects and plans together (owner decision 12 Nov 2026). Its id stays "projects" so
// existing links keep working; old ?tab=plans / upload-links / deleted-projects redirect here.
const PROJECTS_TAB = { id: "projects", label: "Projects & Plans", active: true };
const PAYMENTS_TAB = { id: "payments", label: "Wallet & Ledger", active: true };

// Consolidated 3-tab layout: Projects & Plans, Wallet & Ledger, Client Profile (includes Credentials, Documents & Work History).
const WORKSPACE_TABS = [PROJECTS_TAB, PAYMENTS_TAB, OVERVIEW_TAB];

const safeDateTime = (value) => {
  if (!value) return null;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
};

const formatDate = (value) => {
  const parsed = safeDateTime(value);
  return parsed ? parsed.toLocaleDateString("en-IN") : "N/A";
};

const formatDateTime = (value) => {
  const parsed = safeDateTime(value);
  if (!parsed) return "N/A";
  return parsed.toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
};

const getWorkspaceItemName = (item) => getOrderDisplayName(item, "N/A");

const getProjectCategory = (order) =>
  order?.projectSnapshot?.category || order?.productId?.category;

// SSOT with backend offerPaymentPolicy.js & salesPackages.js: package.paymentRule (when mode !== "current")
// overrides offer.paymentPolicy; otherwise offer.paymentPolicy applies.
const resolveEffectivePaymentPolicy = (pkg, offer) => {
  const pkgRule = pkg?.paymentRule;
  if (pkgRule && pkgRule.mode && pkgRule.mode !== "current") {
    return {
      mode: pkgRule.mode,
      dueDays: Number(pkgRule.dueDays || 0),
      minimumAdvance:
        pkgRule.mode === "advance" && Number(pkgRule.advanceValue) > 0
          ? { type: pkgRule.advanceType || "fixed", value: Number(pkgRule.advanceValue) }
          : null,
    };
  }
  const offerPolicy = offer?.paymentPolicy;
  if (offerPolicy && offerPolicy.mode && offerPolicy.mode !== "current") {
    return {
      mode: offerPolicy.mode,
      dueDays: Number(offerPolicy.dueDays || 0),
      minimumAdvance: offerPolicy.mode === "advance" ? offerPolicy.minimumAdvance || null : null,
    };
  }
  return null;
};

const computeMinimumAdvance = (rule, totalAmount) => {
  if (!rule || !(Number(totalAmount) > 0)) return null;
  const totalPaise = Math.round(Number(totalAmount) * 100);
  const paise =
    rule.type === "percentage"
      ? Math.ceil((totalPaise * Number(rule.value)) / 100)
      : Math.round(Number(rule.value) * 100);
  return paise > 0 && paise <= totalPaise ? paise / 100 : null;
};

const resolveOrderMinimumAdvance = (order, totalAmount) => {
  if (!order || order.isServicePlan || order.isPartialPayment || Number(order.paidAmount || 0) > 0) return null;
  if (order.paymentPolicy?.mode !== "advance") return null;
  return computeMinimumAdvance(order.paymentPolicy.minimumAdvance, totalAmount);
};

const parseAndValidateAdvanceInput = (rawValue, minAdvance, totalAmount) => {
  if (minAdvance == null) return { amount: undefined, error: "" };
  const raw = rawValue !== "" && rawValue != null ? Number(rawValue) : minAdvance;
  const rounded = Math.round(raw * 100) / 100;
  if (
    !Number.isFinite(raw) ||
    Math.abs(raw * 100 - Math.round(raw * 100)) > 0.00001 ||
    rounded < minAdvance ||
    rounded > Number(totalAmount)
  ) {
    return {
      amount: null,
      error: `Advance payment must be between ₹${minAdvance} and ₹${Number(totalAmount)}.`,
    };
  }
  return { amount: rounded, error: "" };
};

const AdvancePaymentFields = ({
  idPrefix,
  minAdvance,
  totalAmount,
  advanceAmount,
  onAdvanceAmountChange,
  installmentCount,
  onInstallmentCountChange,
  disabled = false,
}) => {
  if (minAdvance == null) return null;
  const { amount: resolved } = parseAndValidateAdvanceInput(advanceAmount, minAdvance, totalAmount);
  const isSplit = resolved != null && resolved < Number(totalAmount);
  return (
    <div className="sm:col-span-2 rounded-2xl border border-emerald-200 bg-emerald-50/60 p-3.5 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label htmlFor={`${idPrefix}-advance-amount`} className="text-xs font-semibold uppercase tracking-wide text-emerald-900">
          Advance payment (Min ₹{Number(minAdvance).toLocaleString("en-IN")})
        </label>
        <span className="text-xs text-emerald-700">Max ₹{Number(totalAmount).toLocaleString("en-IN")}</span>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <input
          id={`${idPrefix}-advance-amount`}
          type="number"
          min={minAdvance}
          max={totalAmount}
          step="0.01"
          disabled={disabled}
          value={advanceAmount}
          onChange={(event) => onAdvanceAmountChange(event.target.value)}
          className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-emerald-400"
          placeholder={`Min ${minAdvance}`}
        />
        {isSplit ? (
          <select
            aria-label="Number of Installments"
            disabled={disabled}
            value={installmentCount}
            onChange={(event) => onInstallmentCountChange(event.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-emerald-400"
          >
            <option value="2">2 Installments (Advance + Balance)</option>
            <option value="3">3 Installments (Advance + 2 Parts)</option>
          </select>
        ) : null}
      </div>
      <p className="text-xs text-emerald-800">
        {isSplit
          ? `Recording ₹${resolved.toLocaleString("en-IN")} now; remaining ₹${Math.max(0, Math.round((Number(totalAmount) - resolved) * 100) / 100).toLocaleString("en-IN")} splits into installments.`
          : "Recording full amount now."}
      </p>
    </div>
  );
};

// Bucketing for the count tiles and the row sort order. These group by the engine's stable
// `code`, never by the displayed wording, so a label change cannot silently empty a bucket.
//
// The previous versions read order.status directly, including the values "rejected" /
// "cancelled" / "canceled" that are not in the status enum and therefore never matched — which
// is why a cancelled project counted as active and sorted with live work.
const stateCode = (order) => order?.orderState?.code;

const isCompletedOrder = (order) => {
  const code = stateCode(order);
  if (code) return code === "completed" || code === "plan_closed";
  // ── fallback: payloads that predate the engine ──
  return (order?.projectProgress || 0) >= 100 || order?.currentPhase === "completed";
};

const isRejectedOrder = (order) => {
  const code = stateCode(order);
  if (code) return code === "rejected" || code === "cancelled" || code === "switched";
  // ── fallback ──
  return order?.orderVisibility === "payment-rejected" || order?.orderVisibility === "cancelled" || order?.orderVisibility === "switched";
};

// Pending-approval ranks WITH active (both 0) so a brand-new project — which starts life as
// pending-approval — sorts by its own newest-first date instead of always dropping below active
// projects. Completed/rejected still rank below everything (they're finished/closed work), so
// they stay at the bottom regardless of how recently they were touched.
const getProjectSortRank = (order) => {
  if (hasActiveComplimentaryUpgrade(order)) return 0;
  if (isCompletedOrder(order)) return 2;
  if (isRejectedOrder(order)) return 1;
  return 0;
};

const getPlanSortRank = (plan) => {
  const label = getPlanDisplayStatus(plan);
  if (label === "Completed") return 3;
  if (label === "Expired" || label === "Inactive" || label === "Switched" || label === "Cancelled") return 2;
  return 0;
};

const sortWorkspaceItem = (a, b, getRank) => {
  const upgradeDiff = (hasActiveComplimentaryUpgrade(b) ? 1 : 0) - (hasActiveComplimentaryUpgrade(a) ? 1 : 0);
  if (upgradeDiff !== 0) return upgradeDiff;
  const rankDiff = getRank(a) - getRank(b);
  if (rankDiff !== 0) return rankDiff;
  return (safeDateTime(b?.updatedAt || b?.createdAt)?.getTime() || 0) - (safeDateTime(a?.updatedAt || a?.createdAt)?.getTime() || 0);
};

// Projects & Plans tab. The two rank functions above use different scales, so the mixed list ranks on one:
// running work (0) before closed work (1) — a completed, cancelled or rejected project, or a completed,
// expired or inactive plan — then latest first, as each list did on its own.
const getWorkItemSortRank = (order) => ((isPlanItem(order) ? getPlanSortRank(order) : getProjectSortRank(order)) > 0 ? 1 : 0);
const createdTime = (order) => safeDateTime(order?.createdAt)?.getTime() || 0;
const WORK_LIST_SORTS = {
  status: { label: "Status (running first)", compare: (a, b) => sortWorkspaceItem(a, b, getWorkItemSortRank) },
  newest: { label: "Newest first", compare: (a, b) => createdTime(b) - createdTime(a) },
  oldest: { label: "Oldest first", compare: (a, b) => createdTime(a) - createdTime(b) },
  name: { label: "Name (A–Z)", compare: (a, b) => String(getWorkspaceItemName(a) || "").localeCompare(String(getWorkspaceItemName(b) || ""), "en", { sensitivity: "base" }) },
};

// Display label for a project row. Derived by backend/helpers/orderStatusEngine.js and delivered
// on the order as `orderState`, so the admin and the customer can no longer be shown different
// answers for the same order.
//
// What this replaces, and why it was wrong: the previous version tested
// order.status === "rejected" / "cancelled" / "canceled". None of those values is in
// orderProductModel's status enum (['pending','in_progress','completed']), so that branch could
// never match. cancelProjectOrder.js writes orderVisibility only and leaves status at
// 'in_progress' — so a cancelled project fell through every branch and displayed "In Progress"
// to the admin while the customer correctly saw "Cancelled". That is the reported bug.
const getProjectDisplayStatus = (order) => {
  if (order?.orderState?.label) return order.orderState.label;

  // ── fallback: payloads that predate the engine ──
  if (order?.orderVisibility === "cancelled") return "Cancelled";
  if (order?.orderVisibility === "switched") return "Switched";
  if (order?.orderVisibility === "pending-approval") return "Processing";
  if (order?.orderVisibility === "payment-rejected") return "Rejected";
  if ((order?.projectProgress || 0) >= 100 || order?.currentPhase === "completed") return "Completed";
  return "In Progress";
};

// The build phase for a project row. Derived, not read from order.currentPhase: the stored column
// only ever moves to 'completed' (at 100%) or back to 'development' when a finished project drops
// below 100 — ordinary forward progress never advances it, so every running project displayed
// "planning" no matter how far along it was.
const getProjectPhaseLabel = (order) => {
  if (order?.orderState?.phaseLabel) return order.orderState.phaseLabel;
  return getPhaseLabel(order?.currentPhase);
};

const canSwitchOrder = (item) => {
  if (!item || (!item.isWebsiteProject && !item.isServicePlan)) return false;
  if (["cancelled", "switched", "payment-rejected"].includes(item.orderVisibility)) return false;
  if (item.isServicePlan && ["cancelled", "switched", "expired"].includes(item.servicePlanStatus)) return false;
  if (!item.isServicePlan && (Number(item.projectProgress || 0) >= 100 || item.currentPhase === "completed")) return false;
  return true;
};

const getPlanTypeLabel = (plan) => {
  if (plan?.isServicePlan) return "Service Plan";
  if (plan?.productId?.isMonthlyRenewablePlan) return "Monthly Renewable Plan";
  if (plan?.productId?.isMonthlyLimitedPlan) return "Monthly Limited Plan";
  if (plan?.productId?.isUnlimitedUpdates) return "Unlimited Update Plan";
  return "Website Update Plan";
};

// Display label for a plan/service row — same engine, same reason as getProjectDisplayStatus.
//
// The previous version also tested plan.status against values absent from the status enum, and
// never read servicePlanStatus at all — so a paused service read "Active" and an active service
// whose isActive flag was stale read "Inactive".
const getPlanDisplayStatus = (plan) => {
  if (plan?.orderState?.label) return plan.orderState.label;

  // ── fallback: payloads that predate the engine ──
  const expiryDate = safeDateTime(plan?.currentMonthExpiryDate);
  const expired = plan?.autoRenewalStatus === "expired" || Boolean(expiryDate && expiryDate.getTime() < Date.now());

  if (plan?.orderVisibility === "cancelled") return "Cancelled";
  if (plan?.isActive === false) return "Inactive";
  if (expired) return "Expired";
  return "Active";
};

const getBadgeClassName = (label) => {
  switch ((label || "").toLowerCase()) {
    case "active":
      return "bg-emerald-100 text-emerald-800";
    case "paid":
    case "verified":
      return "bg-emerald-100 text-emerald-800";
    case "unpaid":
      return "bg-amber-100 text-amber-800";
    case "overdue":
      return "bg-rose-100 text-rose-800";
    case "inactive":
      return "bg-slate-100 text-slate-700";
    case "expired":
      return "bg-rose-100 text-rose-800";
    case "processing":
    case "pending":
      return "bg-amber-100 text-amber-800";
    case "in progress":
      return "bg-blue-100 text-blue-800";
    case "completed":
      return "bg-emerald-100 text-emerald-800";
    case "rejected":
    case "failed":
      return "bg-rose-100 text-rose-800";
    case "cancelled":
    case "canceled":
      return "bg-slate-100 text-slate-700";
    default:
      return "bg-slate-100 text-slate-700";
  }
};

const toComparableId = (value) => {
  if (!value) return null;
  if (typeof value === "object" && value._id) return String(value._id);
  return String(value);
};

const isSameId = (value, targetId) => {
  const comparable = toComparableId(value);
  return Boolean(comparable && targetId && comparable === String(targetId));
};

const getNodeStatusLabel = (node) => {
  if (node?.status === "deleted") return "Deleted";
  if (node?.status === "archived") return "Archived";
  return "Active";
};

const getNodeSelectionKey = (node) => node?.nodeId;

const getNodeBadgeClass = (node) => {
  const label = getNodeStatusLabel(node).toLowerCase();
  if (label === "active") return "bg-emerald-100 text-emerald-800";
  if (label === "deleted") return "bg-rose-100 text-rose-700";
  return "bg-slate-100 text-slate-700";
};

// What opens over an open project, by the URL's `view`. Anything else means the project itself.
const PROJECT_VIEWS = ["website", "uploads", "payments"];

const AdminClientWorkspace = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { customerId } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();

  // Which tab is open, and which project/plan/payment-group subpage is open inside it, is
  // NAVIGATION state, so it lives in the URL — not in useState. Storing it in component state
  // meant the browser had a single history entry for the whole page, so Alt+Left (which is the
  // browser's own gesture, not ours to intercept) left the workspace entirely instead of closing
  // the open subpage. Opening a subpage now pushes a history entry, so Back steps one layer.
  // Refresh and shareable links come free from the same change.
  const activeTab = searchParams.get("tab") || null;
  const activeProjectId = searchParams.get("project") || null;
  const activePlanId = searchParams.get("plan") || null;
  const requestedProjectView = searchParams.get("view");
  const activeProjectView = activeProjectId && PROJECT_VIEWS.includes(requestedProjectView) ? requestedProjectView : null;
  const activePlanView = activePlanId && ["uploads", "payments"].includes(requestedProjectView) ? requestedProjectView : null;
  const activePaymentGroupId = searchParams.get("group") || null;
  // "Create project" on a package request (website Communication → Reservations): open the create form
  // filled from that request once, then drop the param so a reload or Back does not open it again.
  const startRequestParam = searchParams.get("startRequest") || "";
  const [openedStartRequest, setOpenedStartRequest] = useState("");

  // Single writer for every param above. The four subpage layers reset each other, so this
  // always writes the complete set and drops what the caller omitted — a partial merge would
  // let a stale `project` survive into the plans tab. `location.state` must be carried forward
  // by hand: setSearchParams drops it, and it holds both the preloaded client and the
  // adminReturnState that handleBack reads to find the parent that opened this workspace.
  const setWorkspaceParams = (next, { replace = false } = {}) => {
    const params = new URLSearchParams();
    if (next.tab) params.set("tab", next.tab);
    if (next.project) params.set("project", next.project);
    if (next.plan) params.set("plan", next.plan);
    if (next.group) params.set("group", next.group);
    if (next.view) params.set("view", next.view);
    setSearchParams(params, { replace, state: location.state, preventScrollReset: !next.project && !next.plan && !next.group });
  };
  useEffect(() => {
    if (!startRequestParam) return;
    setOpenedStartRequest(startRequestParam);
    setCreateProjectMode("package"); // a package request is always made from its package
    setShowCreateProjectForm(true);
    const params = new URLSearchParams(searchParams);
    params.delete("startRequest");
    setSearchParams(params, { replace: true, state: location.state });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startRequestParam]);

  // Closing a layer with the header's Back button must be the SAME operation as Alt+Left —
  // a real history step — or Back and Forward stop being symmetric. Writing a "closed" URL
  // instead looks identical on screen but appends a third entry: Alt+Right then has nowhere
  // to go, and Alt+Left reopens the project that was just closed. Only history.back() leaves
  // a forward entry behind, which is exactly what Alt+Right needs.
  //
  // Guarded, because stepping back is only correct when there IS an entry behind us. On a
  // direct load or refresh of a subpage URL there is none, and navigate(-1) would leave the
  // app entirely — that case drops the param instead.
  //
  // The guard reads React Router's own history index rather than counting pushes ourselves.
  // A counter drifts: the user pressing Alt+Left closes a subpage without going through any
  // handler, so our count would say one entry is behind us when none is. The router maintains
  // window.history.state.idx for every entry (initialising it to 0 on a fresh load), so it
  // stays correct no matter which gesture moved us.
  const canStepBackInHistory = () => {
    const index = window.history.state?.idx;
    return typeof index === "number" ? index > 0 : false;
  };

  const stepBackOrReplace = (tab) => {
    if (canStepBackInHistory()) {
      navigate(-1);
      return;
    }
    setWorkspaceParams({ tab }, { replace: true });
  };



  const [customer, setCustomer] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleteScan, setDeleteScan] = useState(null);
  const [deleteScanLoading, setDeleteScanLoading] = useState(false);
  const [deleteSelections, setDeleteSelections] = useState({});
  const [deleteError, setDeleteError] = useState("");
  const [deletingOrderId, setDeletingOrderId] = useState(null);
  const deleteCheckboxRefs = useRef([]);
  const deleteSubmitButtonRef = useRef(null);
  const deleteHasAutoFocused = useRef(false);
  const deletePendingAdvanceIndex = useRef(null);
  // Cancellation flow — mirrors the delete flow above: a target, a read-only preview fetched
  // when the modal opens, and per-method reference ids the admin fills in before confirming.
  const [cancelTarget, setCancelTarget] = useState(null);
  const [cancelPreview, setCancelPreview] = useState(null);
  const [cancelPreviewLoading, setCancelPreviewLoading] = useState(false);
  const [cancelReason, setCancelReason] = useState("");
  const [cancelSourceEntries, setCancelSourceEntries] = useState({});
  // The refund figure the admin will actually give — seeded from the system's suggestion
  // when the preview loads, then editable.
  const [cancelRefundAmount, setCancelRefundAmount] = useState("");
  // How the refund divides across payment methods: source (default) / wallet_first / manual.
  const [cancelRefundMode, setCancelRefundMode] = useState("source");
  const [cancelManualEntries, setCancelManualEntries] = useState([]);
  const [cancelRefundReason, setCancelRefundReason] = useState("");
  // Linked services the admin chose to cancel with the project, and each one's reference ids.
  const [cancelServiceIds, setCancelServiceIds] = useState([]);
  const [cancelServiceRefs, setCancelServiceRefs] = useState({});
  const [cancelError, setCancelError] = useState("");
  const [cancellingOrderId, setCancellingOrderId] = useState(null);
  const [switchTarget, setSwitchTarget] = useState(null);
  const cancelAmountFieldRef = useRef(null);
  const cancelModeButtonRefs = useRef([]);
  const cancelLegRefs = useRef([]);
  const cancelManualLegRefs = useRef([]);
  const cancelRefundReasonFieldRef = useRef(null);
  const cancelServiceCheckboxRefs = useRef([]);
  const cancelServiceRefInputRefs = useRef({});
  const cancelReasonTextareaRef = useRef(null);
  const cancelSubmitButtonRef = useRef(null);
  const cancelHasAutoFocused = useRef(false);
  const cancelPendingServiceAdvanceIndex = useRef(null);
  const [showCreateProjectForm, setShowCreateProjectForm] = useState(false);
  // Which Create button opened the form: "package" (Create from Package) or "custom" (Create Custom Project).
  const [createProjectMode, setCreateProjectMode] = useState("custom");
  // Projects & Plans list: type filter and sort order (page state only — setWorkspaceParams rewrites the URL).
  const [workListType, setWorkListType] = useState("all");
  const [workListSort, setWorkListSort] = useState("status");
  const [workspaceRefreshKey, setWorkspaceRefreshKey] = useState(0);
  // Edit Details: the client's lead, loaded when the button is pressed (EditLeadModal edits the lead
  // and the backend writes a new name or phone to this account too).
  const [editingLead, setEditingLead] = useState(null);
  const [editLeadLoading, setEditLeadLoading] = useState(false);
  const [remarksModalOpen, setRemarksModalOpen] = useState(false);


  const [activeProjectRefreshKey, setActiveProjectRefreshKey] = useState(0);
  const [activePlanRefreshKey, setActivePlanRefreshKey] = useState(0);
  const [uploadsRefreshKey, setUploadsRefreshKey] = useState(0);
  const [uploadStatusBusyId, setUploadStatusBusyId] = useState("");
  const [startPlanOpen, setStartPlanOpen] = useState(false);
  const [selectedProjectCheckpointId, setSelectedProjectCheckpointId] = useState(null);


  // Account & Access section state
  const [accessData, setAccessData] = useState(null);
  const [newPasswordInput, setNewPasswordInput] = useState("");
  const [resetting, setResetting] = useState(false);
  const [workHistoryRefreshKey, setWorkHistoryRefreshKey] = useState(0);
  const [statusUpdating, setStatusUpdating] = useState(false);
  const [showTrashConfirm, setShowTrashConfirm] = useState(false);
  const [trashing, setTrashing] = useState(false);
  // Documents section state (admin-sent documents timeline for this client)
  // Uploaded data for whichever project/plan subpage is open, from the shared
  // GET /api/orders/:orderId/uploads. Derived directly from useResource so cached
  // reads are never wiped on revisit.


  const [documentsList, setDocumentsList] = useState(null);


  const [documentUploading, setDocumentUploading] = useState(false);
  const [offersModalOpen, setOffersModalOpen] = useState(false);
  const [followUpModalOpen, setFollowUpModalOpen] = useState(false);
  const [followUpChannel, setFollowUpChannel] = useState("whatsapp");
  const [followUpSubject, setFollowUpSubject] = useState("");
  const [followUpMessage, setFollowUpMessage] = useState("");
  const [followUpState, setFollowUpState] = useState(DEFAULT_FOLLOW_UP_STATE);
  const [followUpBusy, setFollowUpBusy] = useState(false);
  const [activeFollowUp, setActiveFollowUp] = useState(null);

  useEffect(() => {
    if (!customerId) return;
    let alive = true;
    fetch(`${SummaryApi.activeFollowUp.url}?clientId=${encodeURIComponent(customerId)}`, { credentials: "include" })
      .then((res) => res.json())
      .then((json) => {
        if (alive && json?.success) setActiveFollowUp(json.data?.activeRule || null);
      })
      .catch(() => {});
    return () => { alive = false; };
  }, [customerId]);





  const [uploadLinkMode, setUploadLinkMode] = useState("single");
  const [generatedUploadLink, setGeneratedUploadLink] = useState("");
  const [uploadLinkGenerating, setUploadLinkGenerating] = useState(false);
  const [uploadLinkRevokingId, setUploadLinkRevokingId] = useState("");
  const [allData, setAllData] = useState({
    orders: [],
    renewals: [],
    transactions: [],
    invoices: [],
    updates: [],
    plans: [],
    summary: null,
  });

  // Memoised on the id, not the object. The browser structured-clones history state on
  // every navigation, so `location.state.client` is a NEW object each time even when the
  // client is identical — and this value is a dependency of the workspace load effect,
  // which would then refetch the whole workspace on every Back/Forward.
  const fallbackClientId = location.state?.client?._id ?? null;
  const fallbackClient = useMemo(
    () => location.state?.client ?? null,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [fallbackClientId],
  );
  const client = customer || fallbackClient;
  const clientName = client?.name || "Client";
  const clientEmail = client?.email || "No email available";
  const clientStatus = client?.status || "Active";
  const createdAt = formatDate(client?.createdAt);
  const lastUpdatedAt = formatDateTime(client?.updatedAt || client?.lastUpdated || client?.createdAt);

  const resetDeleteFlow = () => {
    setDeleteTarget(null);
    setDeleteScan(null);
    setDeleteScanLoading(false);
    setDeleteSelections({});
    setDeleteError("");
  };

  const handleRequestDelete = async (item) => {
    if (!item?._id) return;

    setDeleteTarget(item);
    setDeleteScan(null);
    setDeleteSelections({});
    setDeleteError("");
    setDeleteScanLoading(true);

    try {
      const response = await fetch(`${SummaryApi.adminDeleteOrderScan.url}/${item._id}/scan`, {
        method: SummaryApi.adminDeleteOrderScan.method,
        credentials: "include",
        headers: { "Content-Type": "application/json" },
      });

      const result = await response.json();
      if (!result.success) {
        throw new Error(result.message || "Failed to scan project delete plan");
      }

      const scan = result.data || null;
      setDeleteScan(scan);

      const initialSelections = {};
      (scan?.sections || []).forEach((section) => {
        if (section.present) {
          initialSelections[section.key] = false;
        }
      });
      setDeleteSelections(initialSelections);
    } catch (error) {
      console.error("Error scanning delete plan:", error);
      setDeleteError(error.message || "Failed to scan project delete plan");
    } finally {
      setDeleteScanLoading(false);
    }
  };

  // Pushes a history entry, so Alt+Left closes this project and lands back on the projects
  // tab. Writes nothing but the URL: the fetch effect loads the project from the id, and the
  // checkpoint effect picks the selected node from what it loads. Seeding the list's own
  // partial object here would make a mouse click show data that a Back/Forward could not,
  // which is exactly the kind of two-paths-two-behaviours split this page had.
  const handleOpenProject = (project) => {
    if (!project?._id) return;
    setWorkspaceParams({ tab: "projects", project: project._id });
  };

  // Closing a project subpage happens for two unrelated reasons, and they need opposite
  // history behaviour, so they are two named functions rather than one with a flag:
  //
  //   handleBackToProjects   — the user is stepping back a layer. PUSHES, so Alt+Right
  //                            reopens the project, matching Windows Back/Forward symmetry.
  //   closeDeletedProject    — the project no longer exists. REPLACES, so no history entry
  //                            is ever left pointing at a deleted project's URL.
  //
  // Both clear the same cached objects, so that part is shared below. Never collapse these
  // back into one function: a caller would have to remember which history behaviour it wants,
  // and the safe-looking default is wrong for exactly one of them.
  // Neither of these clears activeProject by hand. Dropping the `project` param is what
  // closes the subpage, and the fetch effect clears the cache when that id goes away —
  // including when the user presses Alt+Left, which calls no handler at all.
  const handleBackToProjects = () => {
    stepBackOrReplace("projects");
  };

  // Replace, not a history step: the entry being overwritten is the deleted project's own
  // URL, so nothing must be able to reach it again — not Alt+Right, not Alt+Left.
  const closeDeletedProject = () => {
    setWorkspaceParams({ tab: "projects" }, { replace: true });
  };

  const handleOpenProjectView = (view) => {
    setWorkspaceParams(view ? { tab: "projects", project: activeProjectId, view } : { tab: "projects", project: activeProjectId }, { replace: true });
  };

  const handleCloseProjectView = () => {
    setWorkspaceParams({ tab: "projects", project: activeProjectId }, { replace: true });
  };

  const handleSoftRefreshActiveProject = () => {
    setActiveProjectRefreshKey((current) => current + 1);
  };

  // Plans open inside the Projects & Plans tab, so every plan URL carries tab=projects.
  const handleOpenPlan = (plan, view = null) => {
    if (!plan?._id) return;
    setWorkspaceParams(view ? { tab: "projects", plan: plan._id, view } : { tab: "projects", plan: plan._id });
  };

  const handleOpenPlanView = (view) => {
    setWorkspaceParams(view ? { tab: "projects", plan: activePlanId, view } : { tab: "projects", plan: activePlanId }, { replace: true });
  };

  // Same contract as Projects above.
  const handleBackToPlans = () => {
    stepBackOrReplace("projects");
  };

  const closeDeletedPlan = () => {
    setWorkspaceParams({ tab: "projects" }, { replace: true });
  };

  const handleToggleDeleteSection = (sectionKey) => {
    setDeleteSelections((prev) => ({
      ...prev,
      [sectionKey]: !prev[sectionKey],
    }));
  };

  const removeOrderFromWorkspace = (orderId) => {
    setAllData((prev) => {
      const filteredOrders = prev.orders.filter((order) => !isSameId(order?._id, orderId));
      const filteredTransactions = prev.transactions.filter((transaction) => !isSameId(transaction?.orderId, orderId));
      const filteredInvoices = prev.invoices.filter((invoice) => !isSameId(invoice?.orderId, orderId));
      const filteredUpdates = prev.updates.filter((update) => !isSameId(update?.updatePlanId, orderId));
      const filteredRenewals = prev.renewals.filter((renewal) => !isSameId(renewal?.orderId, orderId) && !isSameId(renewal?.planId, orderId));
      const filteredPlans = prev.plans.filter((plan) => !isSameId(plan?._id, orderId));

      return {
        ...prev,
        orders: filteredOrders,
        transactions: filteredTransactions,
        invoices: filteredInvoices,
        updates: filteredUpdates,
        renewals: filteredRenewals,
        plans: filteredPlans,
        summary: null,
      };
    });
  };

  const projectResource = useResource(activeProjectId ? `${SummaryApi.orderDetails.url}/${activeProjectId}` : null, undefined, { revision: activeProjectRefreshKey, cache: ADMIN_ORDER_DETAIL_CACHE });
  const planResource = useResource(activePlanId ? `${SummaryApi.orderDetails.url}/${activePlanId}` : null, undefined, { revision: activePlanRefreshKey, cache: ADMIN_ORDER_DETAIL_CACHE });
  const activeProject = isSameId(projectResource.data?._id, activeProjectId) ? projectResource.data : null;
  const activePlan = isSameId(planResource.data?._id, activePlanId) ? planResource.data : null;
  const activeProjectLoading = projectResource.loading;
  const activeProjectError = projectResource.error;
  const activePlanLoading = planResource.loading;
  const activePlanError = planResource.error;
  useEffect(() => { setSelectedProjectCheckpointId(null); }, [activeProjectId]);

  useEffect(() => {
    const nodes = activeProject?.projectNodes || [];
    if (!nodes.length) return;

    const selectedExists = nodes.some((node) => getNodeSelectionKey(node) === selectedProjectCheckpointId);
    if (selectedExists) return;

    const activeNodes = nodes.filter((node) => node?.status === "active");
    const lastNode = activeNodes[activeNodes.length - 1];
    setSelectedProjectCheckpointId(lastNode ? getNodeSelectionKey(lastNode) : null);
  }, [activeProject, selectedProjectCheckpointId]);

  // Leaving a subpage is now an explicit action in exactly one place: handleTabChange
  // clears the open project/plan before switching tabs. The two effects that used to
  // watch activeTab and clear the subpage after the fact are gone — they reacted to a
  // state change instead of owning it, so the tab rendered once against a subpage that
  // was still open, and they raced the Back handlers that clear the same state.

  const handleConfirmDelete = async () => {
    if (!deleteTarget?._id || !deleteScan) return;

    const selectedSections = Object.entries(deleteSelections)
      .filter(([, isSelected]) => isSelected)
      .map(([sectionKey]) => sectionKey);

    const orderId = deleteTarget._id;
    setDeletingOrderId(orderId);

    try {
      const response = await fetch(`${SummaryApi.adminDeleteOrder.url}/${orderId}`, {
        method: SummaryApi.adminDeleteOrder.method,
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ selectedSections }),
      });

      const result = await response.json();

      if (!result.success) {
        throw new Error(result.message || "Failed to delete project");
      }

      removeOrderFromWorkspace(orderId);
      // Cleanup, not navigation — the order is gone, so this must not leave a forward
      // history entry pointing at it.
      if (activeProjectId === orderId) {
        closeDeletedProject();
      }
      if (activePlanId === orderId) {
        closeDeletedPlan();
      }
      if (client?._id || customerId) {
        StorageService.clearUserOrders(client?._id || customerId);
      }
      toast.success(result.message || "Project deleted successfully");
      resetDeleteFlow();
    } catch (error) {
      console.error("Error deleting project:", error);
      toast.error(error.message || "Failed to delete project");
    } finally {
      setDeletingOrderId(null);
    }
  };

  const resetCancelFlow = () => {
    setCancelTarget(null);
    setCancelPreview(null);
    setCancelPreviewLoading(false);
    setCancelReason("");
    setCancelSourceEntries({});
    setCancelRefundAmount("");
    setCancelRefundMode("source");
    setCancelManualEntries([]);
    setCancelRefundReason("");
    setCancelServiceIds([]);
    setCancelServiceRefs({});
    setCancelError("");
  };

  // Opens the cancel modal and loads the read-only preview — what will be refunded, split by
  // the method each payment actually came in through. Nothing is written by this call.
  const handleRequestCancel = async (item) => {
    if (!item?._id) return;

    setCancelTarget(item);
    setCancelPreview(null);
    // Clear every per-cancellation choice, not just the first ones added — opening this for a
    // second project must never inherit the previous one's selected services or split mode.
    setCancelReason("");
    setCancelSourceEntries({});
    setCancelRefundAmount("");
    setCancelRefundMode("source");
    setCancelManualEntries([]);
    setCancelRefundReason("");
    setCancelServiceIds([]);
    setCancelServiceRefs({});
    setCancelError("");
    setCancelPreviewLoading(true);

    try {
      const response = await fetch(`${SummaryApi.projectCancelPreview.url}/${item._id}/cancel-preview`, {
        method: SummaryApi.projectCancelPreview.method,
        credentials: "include",
      });
      const result = await response.json();
      if (!result.success) {
        throw new Error(result.message || "Failed to load cancellation details");
      }
      setCancelPreview(result.data);
      setCancelRefundAmount(String(result.data?.suggestion?.suggested ?? result.data?.refundable ?? ""));
    } catch (error) {
      console.error("Error loading cancellation preview:", error);
      setCancelError(error.message || "Failed to load cancellation details");
    } finally {
      setCancelPreviewLoading(false);
    }
  };

  const handleConfirmCancel = async () => {
    if (!cancelTarget?._id || !cancelPreview) return;

    const orderId = cancelTarget._id;
    setCancellingOrderId(orderId);
    setCancelError("");

    try {
      const activeEntries =
        cancelRefundMode === "manual"
          ? cancelManualEntries.filter((entry) => Math.round(Number(entry.amount || 0)) > 0)
          : cancelPayoutLegs.map((leg) => cancelSourceEntries[leg.method] || createPaymentEntry(leg.method));

      const referenceIdsPayload = {};
      const paymentDetailsPayload = {};
      activeEntries.forEach((entry) => {
        if (entry.method === "wallet") return;
        if (entry.method === "cash") {
          const note = String(entry.reference || "").trim();
          if (note) referenceIdsPayload.cash = note;
          return;
        }
        const paymentReq = toPaymentRequest(entry);
        referenceIdsPayload[entry.method] = paymentReq.reference;
        if (paymentReq.paymentDetails && Object.keys(paymentReq.paymentDetails).length > 0) {
          paymentDetailsPayload[entry.method] = paymentReq.paymentDetails;
        }
      });

      const manualLegsPayload =
        cancelRefundMode === "manual"
          ? activeEntries.reduce((acc, entry) => {
              acc[entry.method] = Math.round(Number(entry.amount || 0));
              return acc;
            }, {})
          : null;

      const response = await fetch(`${SummaryApi.cancelProjectOrder.url}/${orderId}/cancel`, {
        method: SummaryApi.cancelProjectOrder.method,
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reason: cancelReason,
          referenceIds: referenceIdsPayload,
          paymentDetailsByMethod: paymentDetailsPayload,
          refundAmount: cancelRefundAmount === "" ? null : Number(cancelRefundAmount),
          refundMode: cancelRefundMode,
          manualLegs: manualLegsPayload,
          refundReason: cancelRefundReason,
          serviceIds: cancelServiceIds,
          serviceRefundOptions: cancelServiceIds.reduce((acc, id) => {
            acc[id] = { referenceIds: cancelServiceRefs[id] || {} };
            return acc;
          }, {}),
        }),
      });

      const result = await response.json();
      if (!result.success) {
        throw new Error(result.message || "Failed to cancel project");
      }

      if (client?._id || customerId) {
        StorageService.clearUserOrders(client?._id || customerId);
      }
      setWorkspaceRefreshKey((key) => key + 1);
      toast.success(result.message || "Project cancelled successfully");
      resetCancelFlow();
    } catch (error) {
      console.error("Error cancelling project:", error);
      setCancelError(error.message || "Failed to cancel project");
      toast.error(error.message || "Failed to cancel project");
    } finally {
      setCancellingOrderId(null);
    }
  };

  // Every non-wallet leg needs the admin's own reference id before the confirm button unlocks —
  // that money is sent by hand outside this system, and the customer is told the reference.
  // A refund may be zero (nothing owed back) but never negative, and never more than was
  // actually received — the server enforces the same rule.
  const cancelRefundValue = cancelRefundAmount === "" ? NaN : Number(cancelRefundAmount);
  const cancelAmountValid =
    Number.isFinite(cancelRefundValue) &&
    cancelRefundValue >= 0 &&
    cancelRefundValue <= Number(cancelPreview?.refundable || 0);
  const seedManualEntriesIfEmpty = (refundTotalValue) => {
    setCancelManualEntries((prev) => {
      if (prev.length > 0) return prev;
      const defaultMethod = cancelPreview?.legs?.[0]?.method || "upi";
      const validDefault = PAYMENT_METHOD_OPTIONS.some((o) => o.value === defaultMethod)
        ? defaultMethod
        : "upi";
      return [
        {
          ...createPaymentEntry(validDefault),
          amount: Number.isFinite(refundTotalValue) && refundTotalValue >= 0 ? String(refundTotalValue) : "",
        },
      ];
    });
  };

  // Mirrors helpers/orderRefundService.js's buildPayoutLegs so the modal shows exactly what the
  // server will pay out per method. The server re-derives and re-validates all of this — this
  // copy exists only so the admin sees the result before committing.
  const cancelSplitFor = (mode) => {
    const legs = cancelPreview?.legs || [];
    const total = Number(cancelPreview?.refundable || 0);
    if (!legs.length || !(total > 0) || !cancelAmountValid) return [];

    if (mode === "manual") {
      return cancelManualEntries.map((entry) => ({
        method: entry.method,
        amount: Math.round(Number(entry.amount || 0)),
        original: Number(legs.find((leg) => leg.method === entry.method)?.amount || 0),
      }));
    }

    if (mode === "wallet_first") {
      let left = cancelRefundValue;
      const walletCap = Number(legs.find((leg) => leg.method === "wallet")?.amount || 0);
      const walletShare = Math.min(walletCap, left);
      left -= walletShare;
      const out = [{ method: "wallet", amount: walletShare, original: walletCap }];
      legs.forEach((leg) => {
        if (leg.method === "wallet") return;
        const share = Math.min(Number(leg.amount || 0), left);
        left -= share;
        out.push({ method: leg.method, amount: share, original: leg.amount });
      });
      return out;
    }

    let allocated = 0;
    return legs.map((leg, index) => {
      const share =
        index === legs.length - 1
          ? cancelRefundValue - allocated
          : Math.round((cancelRefundValue * leg.amount) / total);
      allocated += share;
      return { method: leg.method, amount: share, original: leg.amount };
    });
  };

  const cancelPayoutLegs = cancelSplitFor(cancelRefundMode).filter((leg) => leg.amount > 0);

  // The same three rules the server enforces, checked here so the button locks instead of the
  // request failing: no leg over its original, parts add up, and a wallet top-up needs a reason.
  const cancelSplitTotal = cancelSplitFor(cancelRefundMode).reduce((sum, leg) => sum + leg.amount, 0);
  const cancelSplitOverLeg = cancelSplitFor(cancelRefundMode).some((leg) =>
    cancelRefundMode === "manual"
      ? leg.amount < 0
      : leg.amount > Number(leg.original || 0) || leg.amount < 0
  );
  const cancelSplitValid =
    !cancelAmountValid || (!cancelSplitOverLeg && cancelSplitTotal === cancelRefundValue);

  const cancelSourceWallet = Number(
    cancelSplitFor("source").find((leg) => leg.method === "wallet")?.amount || 0
  );
  const cancelChosenWallet = Number(
    cancelSplitFor(cancelRefundMode).find((leg) => leg.method === "wallet")?.amount || 0
  );
  // Putting more into the wallet than the source split would turns the customer's bank money
  // into credit they cannot withdraw — allowed, but only on the record.
  const cancelNeedsRefundReason = cancelChosenWallet > cancelSourceWallet;
  const cancelReasonSatisfied = !cancelNeedsRefundReason || Boolean(cancelRefundReason.trim());

  // A chosen service refunds on its own suggested figure, so any non-wallet method it was paid
  // by needs its own reference id before the cancel can run.
  const cancelServicesNeedingRefs = (cancelPreview?.services || []).filter(
    (svc) => cancelServiceIds.includes(svc.orderId) && Number(svc.suggestion?.suggested || 0) > 0
  );
  const allCancelServiceRefsFilled = cancelServicesNeedingRefs.every((svc) =>
    (svc.legs || [])
      .filter((leg) => leg.method !== "wallet" && leg.method !== "cash")
      .every((leg) => String(cancelServiceRefs[svc.orderId]?.[leg.method] || "").trim())
  );
  // Only non-wallet, non-cash legs with amount > 0 need method-specific evidence.
  const cancelExternalLegs = cancelPayoutLegs.filter((leg) => leg.method !== "wallet");
  const allCancelReferencesFilled =
    cancelRefundMode === "manual"
      ? cancelManualEntries
          .filter((entry) => Math.round(Number(entry.amount || 0)) > 0)
          .every((entry) => !getPaymentEntryError(entry))
      : cancelExternalLegs.every(
          (leg) => !getPaymentEntryError(cancelSourceEntries[leg.method] || createPaymentEntry(leg.method))
        );

  // Same idea as Add Lead's focusAfterSource — the field after the legs is computed live off
  // form state, never a fixed position, since which fields even exist depends on the mode and
  // on whether a wallet top-up needs a reason. Takes `mode` explicitly (rather than reading
  // cancelRefundMode) because it can be called from the mode button's own onClick, in the same
  // tick as setCancelRefundMode — before that state update has actually re-rendered.
  const cancelServicesList = useMemo(() => cancelPreview?.services || [], [cancelPreview]);
  const focusAfterAllLegs = (mode) => {
    const chosenWallet = Number(cancelSplitFor(mode).find((leg) => leg.method === "wallet")?.amount || 0);
    const needsReason = chosenWallet > cancelSourceWallet;
    if (needsReason) {
      cancelRefundReasonFieldRef.current?.focus();
    } else if (cancelServicesList.length > 0) {
      cancelServiceCheckboxRefs.current[0]?.focus();
    } else {
      cancelReasonTextareaRef.current?.focus();
    }
  };

  const focusAfterAmount = () => {
    cancelModeButtonRefs.current[0]?.focus();
  };

  const focusAfterMode = (mode) => {
    if (mode === "manual") {
      cancelManualLegRefs.current[0]?.focus();
    } else {
      const externalLegs = cancelSplitFor(mode).filter((leg) => leg.method !== "wallet");
      if (externalLegs.length > 0) {
        cancelLegRefs.current[0]?.focus();
      } else {
        focusAfterAllLegs(mode);
      }
    }
  };

  useEffect(() => {
    if (!cancelTarget) return;
    const handleEscape = (event) => {
      if (event.key !== "Escape") return;
      if (cancellingOrderId) return;
      resetCancelFlow();
    };
    document.addEventListener("keydown", handleEscape);
    return () => document.removeEventListener("keydown", handleEscape);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cancelTarget, cancellingOrderId]);

  // Mirrors the delete modal's auto-focus: land on the refund-amount field once the preview has
  // actually loaded, not before — falls back to whatever field is first when there's nothing to
  // refund (no amount field renders in that case).
  useEffect(() => {
    if (!cancelPreview || cancelPreviewLoading) {
      cancelHasAutoFocused.current = false;
      return;
    }
    if (cancelHasAutoFocused.current) return;
    cancelHasAutoFocused.current = true;
    if (cancelPreview.refundable > 0) {
      cancelAmountFieldRef.current?.focus();
    } else if (cancelServicesList.length > 0) {
      cancelServiceCheckboxRefs.current[0]?.focus();
    } else {
      cancelReasonTextareaRef.current?.focus();
    }
  }, [cancelPreview, cancelPreviewLoading, cancelServicesList.length]);

  // Runs after cancelServiceIds has actually re-rendered — same race the delete checklist's
  // Enter handler avoids: focusing the checkbox's sibling/next target synchronously would still
  // see the pre-toggle disabled/enabled state.
  useEffect(() => {
    if (cancelPendingServiceAdvanceIndex.current === null) return;
    const { index, orderId } = cancelPendingServiceAdvanceIndex.current;
    cancelPendingServiceAdvanceIndex.current = null;
    const svc = cancelServicesList[index];
    const isChosen = svc && cancelServiceIds.includes(svc.orderId);
    const hasRefInput =
      isChosen &&
      Number(svc.suggestion?.suggested || 0) > 0 &&
      (svc.legs || []).some((leg) => leg.method !== "wallet");
    if (hasRefInput) {
      const firstExternalLeg = (svc.legs || []).find((leg) => leg.method !== "wallet");
      cancelServiceRefInputRefs.current[`${orderId}-${firstExternalLeg.method}`]?.focus();
      return;
    }
    const nextCheckbox = cancelServiceCheckboxRefs.current[index + 1];
    if (nextCheckbox) {
      nextCheckbox.focus();
    } else {
      cancelReasonTextareaRef.current?.focus();
    }
  }, [cancelServiceIds, cancelServicesList]);

  const deleteChecklistSections = deleteScan?.sections || [];
  const deleteRequiredSections = deleteChecklistSections.filter((section) => section.present);
  // Delete is cleanup only — a project that took money must be cancelled (and refunded) first.
  // The server enforces this too; the UI reads the scan so it can say why the button is locked.
  const deleteNeedsCancelFirst = Boolean(
    deleteScan && !deleteScan.isCancelled && Number(deleteScan.paidTotal || 0) > 0
  );
  const allDeleteSectionsSelected =
    deleteRequiredSections.length > 0 &&
    deleteRequiredSections.every((section) => deleteSelections[section.key]);

  useEffect(() => {
    if (!deleteTarget) return;
    const handleEscape = (event) => {
      if (event.key !== "Escape") return;
      if (deletingOrderId || deleteScanLoading) return;
      resetDeleteFlow();
    };
    document.addEventListener("keydown", handleEscape);
    return () => document.removeEventListener("keydown", handleEscape);
  }, [deleteTarget, deletingOrderId, deleteScanLoading]);

  useEffect(() => {
    if (!deleteScan || deleteScanLoading) {
      deleteHasAutoFocused.current = false;
      return;
    }
    if (deleteHasAutoFocused.current) return;
    if (deleteRequiredSections.length === 0) return;
    deleteHasAutoFocused.current = true;
    deleteCheckboxRefs.current[0]?.focus();
  }, [deleteScan, deleteScanLoading, deleteRequiredSections.length]);

  // Runs after the toggled checkbox's state has actually re-rendered — moving focus inside
  // the same keydown that called handleToggleDeleteSection would target the submit button
  // while its `disabled` prop still reflected the pre-toggle value, and a disabled element
  // silently refuses focus.
  useEffect(() => {
    if (deletePendingAdvanceIndex.current === null) return;
    const index = deletePendingAdvanceIndex.current;
    deletePendingAdvanceIndex.current = null;
    const nextRef = deleteCheckboxRefs.current[index + 1];
    if (nextRef) {
      nextRef.focus();
    } else {
      deleteSubmitButtonRef.current?.focus();
    }
  }, [deleteSelections]);

  // Same URL-param pattern as Projects/Plans, with one difference: a payment group is openable
  // from TWO tabs — Payments and Deleted Projects both pass this as onOpenGroup — so the tab
  // must be carried through, never hardcoded to "payments", or opening a group from Deleted
  // Projects would silently switch tabs. Group keys are `group-<invoiceId>`,
  // `invoice-<id>-txn-<id>`, `transaction-<id>` or the literal "general"; all ASCII, but
  // encoded anyway rather than trusting that to stay true.
  const paymentGroupTab = () => (activeTab === "projects" ? "projects" : "payments");

  const handleOpenPaymentGroup = (group) => {
    if (!group?.key) return;
    setWorkspaceParams({ tab: paymentGroupTab(), group: group.key });
  };

  const handleOpenPaymentRecord = (recordType, recordId, backLabel) => {
    if (!customerId || !recordType || !recordId) return;
    navigate(`/admin-panel/clients/${customerId}/payments/${recordType}/${recordId}`, {
      state: {
        ...adminReturnState(getAdminReturnTarget(location, "/admin-panel/clients")),
        backToUrl: `${location.pathname}${location.search}`,
        backLabel: backLabel || "Back to Project",
      },
    });
  };

  // Navigation only — nothing deletes a payment group, so there is no cleanup twin here.
  const handleBackToPayments = () => {
    stepBackOrReplace(paymentGroupTab());
  };

  const accessResource = useResource(activeTab === 'overview' && customerId ? `${SummaryApi.clientCredentials.url}/${customerId}/credentials` : null, setAccessData, { cache: ADMIN_CLIENT_META_CACHE });
  const { loading: accessLoading, error: accessError, refresh: loadAccessData } = accessResource;
  const documentsResource = useResource(activeTab === 'overview' && customerId ? `${SummaryApi.adminClientDocuments.url}/${customerId}/documents` : null, next => setDocumentsList(next?.documents || []), { cache: ADMIN_CLIENT_META_CACHE });
  const { loading: documentsLoading, error: documentsError, refresh: loadDocuments } = documentsResource;

  const linkOwner = useRef(customerId); linkOwner.current = customerId;
  useEffect(() => { linkOwner.current = customerId; return () => { linkOwner.current = null; }; }, [customerId]);
  const activeUploadLinkOrderId = (activePlanView === "uploads" ? activePlanId : null) || (activeProjectView === "uploads" ? activeProjectId : null);
  const linkHistory = useResource(
    activeUploadLinkOrderId && customerId
      ? `${SummaryApi.adminUploadLinks.url}/${customerId}/upload-links?limit=20&orderId=${encodeURIComponent(activeUploadLinkOrderId)}`
      : null,
    undefined,
    { paginated: true, eventId: `${customerId}:${activeUploadLinkOrderId || ""}` }
  );
  const uploadLinks = linkHistory.data?.items || null;
  const uploadLinksCursor = linkHistory.data?.nextCursor;
  const uploadLinksLoading = linkHistory.loading;
  const uploadLinksLoadingMore = linkHistory.loadingMore || linkHistory.refreshing;
  const uploadLinksError = linkHistory.error;
  const loadUploadLinks = linkHistory.refresh;
  useEffect(() => { setGeneratedUploadLink(''); setUploadLinkGenerating(false); setUploadLinkRevokingId(''); }, [customerId, activeUploadLinkOrderId]);

  const handleGenerateUploadLink = async (targetOrderId = null) => {
    const orderIdToUse = targetOrderId || activeUploadLinkOrderId;
    if (!orderIdToUse || uploadLinkGenerating) return;
    const scope = getResourceScope();
    const current = () => linkOwner.current === customerId && getResourceScope() === scope;
    setUploadLinkGenerating(true);
    setGeneratedUploadLink("");
    try {
      const response = await fetch(`${SummaryApi.generateAdminUploadLink.url}/${customerId}/upload-links`, {
        method: SummaryApi.generateAdminUploadLink.method,
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId: orderIdToUse, mode: uploadLinkMode }),
      });
      const result = await response.json();
      if (!current()) return;
      if (!result.success) throw new Error(result.message || "Could not generate upload link");
      setGeneratedUploadLink(result.data.publicUrl);
      await loadUploadLinks();
      if (current()) toast.success("Secure upload link generated");
    } catch (error) {
      if (current()) toast.error(error.message || "Could not generate upload link");
    } finally {
      if (current()) setUploadLinkGenerating(false);
    }
  };

  const handleRevokeUploadLink = async (linkId) => {
    if (!linkId || uploadLinkRevokingId) return;
    const scope = getResourceScope();
    const current = () => linkOwner.current === customerId && getResourceScope() === scope;
    setUploadLinkRevokingId(linkId);
    try {
      const response = await fetch(`${SummaryApi.revokeAdminUploadLink.url}/${customerId}/upload-links/${linkId}/revoke`, {
        method: SummaryApi.revokeAdminUploadLink.method,
        credentials: "include",
      });
      const result = await response.json();
      if (!current()) return;
      if (!result.success) throw new Error(result.message || "Could not revoke upload link");
      setGeneratedUploadLink("");
      await loadUploadLinks();
      if (current()) toast.success("Upload link revoked");
    } catch (error) {
      if (current()) toast.error(error.message || "Could not revoke upload link");
    } finally {
      if (current()) setUploadLinkRevokingId("");
    }
  };

  const handleCopyGeneratedUploadLink = async () => {
    if (!generatedUploadLink) return;
    try {
      await navigator.clipboard.writeText(generatedUploadLink);
      toast.success("Upload link copied");
    } catch {
      toast.error("Could not copy upload link");
    }
  };

  // A project reads its uploads only when Uploaded Data opens: its button's count arrives with the
  // project's own record.
  const openOrderId = activePlanId || (activeProjectView === "uploads" ? activeProjectId : null);
  const submissionsResource = useResource(openOrderId ? `${SummaryApi.orderUploads.url}/${openOrderId}/uploads` : null, undefined, { revision: uploadsRefreshKey, cache: ADMIN_UPLOADS_CACHE });
  const submissions = openOrderId && Array.isArray(submissionsResource.data) ? submissionsResource.data : [];
  const submissionsLoading = submissionsResource.loading;
  const submissionsError = submissionsResource.error;

  // Plan uploads only (the backend refuses others): In progress / Done / Rejected with the note
  // the client sees. A rejected upload can give its update back, so the open plan reloads too.
  const handleUploadStatus = async (attempt, status, note) => {
    if (!attempt?.id || uploadStatusBusyId) return false;
    try {
      setUploadStatusBusyId(attempt.id);
      const response = await fetch(`${SummaryApi.adminUploadStatus.url}/${attempt.id}/status`, {
        method: SummaryApi.adminUploadStatus.method,
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status, note }),
      });
      const result = await response.json();
      if (!result.success) throw new Error(result.message || "Could not change the upload status");
      toast.success(result.data?.allowanceReturned ? "Saved. The client got this update back and has been told." : "Saved. The client has been told.");
      setUploadsRefreshKey((current) => current + 1);
      if (activePlanId) setActivePlanRefreshKey((current) => current + 1);
      return true;
    } catch (error) {
      toast.error(error.message);
      return false;
    } finally {
      setUploadStatusBusyId("");
    }
  };

  // Files that could not reach Drive wait safely; this sends them to the worker again.
  const handleRetryDelivery = async (attempt) => {
    if (!attempt?.id || uploadStatusBusyId) return;
    try {
      setUploadStatusBusyId(attempt.id);
      const response = await fetch(`${SummaryApi.adminUploadStatus.url}/${attempt.id}/retry-delivery`, {
        method: SummaryApi.adminUploadStatus.method,
        credentials: "include",
      });
      const result = await response.json();
      if (!result.success) throw new Error(result.message || "Could not retry this upload");
      toast.success("Retry started. The files will be available shortly.");
      setUploadsRefreshKey((current) => current + 1);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setUploadStatusBusyId("");
    }
  };

  const handleUploadDocument = async ({ file, source }) => {
    if (!customerId || !file) return;
    try {
      setDocumentUploading(true);
      const formData = new FormData();
      formData.append("document", file);
      formData.append("source", source || "general");
      const response = await fetch(`${SummaryApi.uploadClientDocument.url}/${customerId}/documents`, {
        method: SummaryApi.uploadClientDocument.method,
        credentials: "include",
        body: formData,
      });
      const result = await response.json();
      if (!result.success) throw new Error(result.message || "Failed to upload document");
      toast.success("Document uploaded");
      // Refresh the timeline from the source of truth.
      await loadDocuments();
      setWorkHistoryRefreshKey((k) => k + 1);
    } catch (err) {
      toast.error(err.message || "Failed to upload document");
    } finally {
      setDocumentUploading(false);
    }
  };

  const handleResetPassword = async () => {
    if (!customerId) return;
    if (!newPasswordInput || newPasswordInput.length < 4) {
      toast.error("Password must be at least 4 characters");
      return;
    }
    try {
      setResetting(true);
      const response = await fetch(`${SummaryApi.resetClientPassword.url}/${customerId}/reset-password`, {
        method: SummaryApi.resetClientPassword.method,
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ newPassword: newPasswordInput }),
      });
      const result = await response.json();
      if (!result.success) throw new Error(result.message || "Failed to reset password");
      toast.success("Password reset successfully");
      setNewPasswordInput("");
      await loadAccessData();
    } catch (err) {
      toast.error(err.message || "Failed to reset password");
    } finally {
      setResetting(false);
    }
  };

  const handleToggleAccountStatus = async () => {
    if (!customerId || !accessData) return;
    const nextActive = !accessData.isActive;
    try {
      setStatusUpdating(true);
      const response = await fetch(`${SummaryApi.updateClientAccountStatus.url}/${customerId}/account-status`, {
        method: SummaryApi.updateClientAccountStatus.method,
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: nextActive }),
      });
      const result = await response.json();
      if (!result.success) throw new Error(result.message || "Failed to update account status");
      toast.success(nextActive ? "Account enabled" : "Account disabled");
      setAccessData((prev) => (prev ? { ...prev, isActive: nextActive } : prev));
    } catch (err) {
      toast.error(err.message || "Failed to update account status");
    } finally {
      setStatusUpdating(false);
    }
  };

  // Soft-delete this client into Trash (hidden from lists + login blocked). Restorable
  // for 30 days from the admin Trash page. See 49_TRASH_SYSTEM_SOFT_DELETE.md.
  const handleTrashClient = async () => {
    if (!customerId || trashing) return;
    try {
      setTrashing(true);
      const response = await fetch(`${SummaryApi.trashClient.url}/${customerId}/trash`, {
        method: SummaryApi.trashClient.method,
        credentials: "include",
        headers: { "Content-Type": "application/json" },
      });
      const result = await response.json();
      if (!result.success) throw new Error(result.message || "Failed to move client to Trash");
      toast.success("Client moved to Trash");
      setShowTrashConfirm(false);
      navigate("/admin-panel/clients");
    } catch (err) {
      toast.error(err.message || "Failed to move client to Trash");
    } finally {
      setTrashing(false);
    }
  };

  const workspaceResource = useResource(customerId ? `${SummaryApi.adminUserWorkspace.url}?customerId=${customerId}` : null, workspaceData => {
    setCustomer(workspaceData.customer || fallbackClient || null);
    setAllData({ orders: workspaceData.orders || [], renewals: workspaceData.renewals || [], transactions: workspaceData.transactions || [], invoices: workspaceData.invoices || [], updates: workspaceData.updates || [], plans: workspaceData.plans || [], summary: workspaceData.summary || null });
  }, { revision: workspaceRefreshKey, cache: ADMIN_WORKSPACE_CACHE });
  const dataLoading = workspaceResource.loading;
  useListScroll(!dataLoading);

  const openEditDetails = async () => {
    if (!customer?.leadId || editLeadLoading) return;
    try {
      setEditLeadLoading(true);
      const response = await fetch(`${SummaryApi.leadDetail.url}/${customer.leadId}`, { credentials: "include" });
      const result = await response.json();
      if (!result.success || !result.data) {
        toast.error(result.message || "Could not open this client's details");
        return;
      }
      setEditingLead(result.data);
    } catch (error) {
      console.error("Error loading client lead:", error);
      toast.error("Could not open this client's details");
    } finally {
      setEditLeadLoading(false);
    }
  };

  const handleClientDetailsSaved = () => {
    setEditingLead(null);
    setWorkspaceRefreshKey((key) => key + 1);
  };
  const fetchError = workspaceResource.error;

  const projectOrders = useMemo(
    () => allData.orders.filter((order) => !isPlanItem(order)).slice().sort((a, b) => sortWorkspaceItem(a, b, getProjectSortRank)),
    [allData.orders]
  );

  const planOrders = useMemo(
    () => allData.orders.filter((order) => isPlanItem(order)).slice().sort((a, b) => sortWorkspaceItem(a, b, getPlanSortRank)),
    [allData.orders]
  );

  // Projects & Plans tab: both lists in one, filtered by type and sorted as the admin picks.
  const workListItems = useMemo(() => {
    const list = workListType === "projects" ? projectOrders : workListType === "plans" ? planOrders : [...projectOrders, ...planOrders];
    return list.slice().sort(WORK_LIST_SORTS[workListSort]?.compare || WORK_LIST_SORTS.status.compare);
  }, [projectOrders, planOrders, workListType, workListSort]);

  // Fixed order (user-confirmed, replaces the earlier active-project/active-plan-dependent
  // ordering): Projects, Plans, Payments, Documents, Access, Overview last — same for every
  // client regardless of what they currently have running.
  const tabs = WORKSPACE_TABS;
  const tabContentRef = useRef(null);
  const tabsRef = useRef(null);

  // Moves focus one step at a time through every interactive element in the
  // active tab's content (header buttons, list rows, form fields — whatever
  // order they appear in the DOM), and off the top edge into the tab strip.
  //
  // This only ever runs on events that a nested widget chose not to consume:
  // AdminWorkspaceList's own row-to-row Up/Down already handles in-bounds
  // moves and only lets Up/Down bubble here at its first/last row (see its
  // own handleContainerKeyDown), so there's no double-handling. A tab with no
  // nested list at all (e.g. Overview's single tabIndex=0 stat card) just has
  // a one-element sequence, so Up from it goes straight to the tab strip.
  //
  // Deliberate exception: an open project/plan's checkpoint list
  // (WorkspaceDetailSubpage, rendered when activeProject/activePlan is set)
  // owns a separate checkbox multi-select with Shift-range-select, and
  // clamps Up/Down at its own edges by design so a selection in progress
  // never loses focus out of the list. It does not bubble here, and isn't
  // meant to — reaching the tab strip from inside it isn't supported; back
  // out to the list first.
  const handleTabContentKeyDown = (event) => {
    if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
    const elements = getInteractiveElements(tabContentRef.current);
    const currentIndex = elements.indexOf(document.activeElement);
    if (currentIndex === -1) return;

    if (event.key === "ArrowUp") {
      event.preventDefault();
      if (currentIndex === 0) {
        tabsRef.current?.focus();
      } else {
        elements[currentIndex - 1].focus();
      }
      return;
    }

    if (currentIndex < elements.length - 1) {
      event.preventDefault();
      elements[currentIndex + 1].focus();
    }
  };

  // A URL with no ?tab= gets the default written in, with replace so the bare URL does not
  // become a history entry of its own. Legacy callers that still pass location.state.activeTab
  // (AdminPaymentRecordDetail) are migrated to the param here rather than being special-cased
  // everywhere downstream.
  useEffect(() => {
    if (activeTab === null) {
      setWorkspaceParams({ tab: location.state?.activeTab || tabs[0].id }, { replace: true });
    } else if (activeTab === "plans") {
      setWorkspaceParams({ tab: "projects", plan: activePlanId }, { replace: true });
    } else if (activeTab === "upload-links") {
      setWorkspaceParams({ tab: "projects" }, { replace: true });
    } else if (activeTab === "deleted-projects") {
      setWorkListType("deleted");
      setWorkspaceParams({ tab: "projects" }, { replace: true });
    } else if (activeTab === "access" || activeTab === "documents") {
      setWorkspaceParams({ tab: "overview" }, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab]);

  // Switching tabs closes whatever subpage is open, because setWorkspaceParams writes the
  // complete param set and this call omits project/plan/group — so a subpage cannot survive
  // into a tab that does not render it. Replace, not push: switching tabs should not stack a
  // history entry per tab, or Alt+Left out of a project would walk back through every tab
  // visited on the way in.
  const handleTabChange = (tabId) => {
    if (tabId === activeTab) return;

    setWorkspaceParams({ tab: tabId }, { replace: true });
  };

  // Back is one step, never a history jump. Inside an open project/plan subpage the
  // first Back closes that subpage (the same thing the subpage's own Back does), so the
  // header and in-page Back can never disagree. At workspace level it returns to the
  // parent that opened this client — the clients list or the dashboard, whichever it
  // actually was — instead of navigate(-1), which pointed at whatever happened to be
  // previous in history. A direct URL or refresh has no return target and falls back to
  // the clients list. See helpers/adminReturnNavigation.js.
  // A project opens at once: the row already read from the list fills the header until its full
  // record arrives. A refresh of this URL has no row yet, so the header waits with the id alone.
  const projectReady = isSameId(activeProject?._id, activeProjectId);
  const projectItem = projectReady
    ? activeProject
    : projectOrders.find((order) => isSameId(order?._id, activeProjectId)) || { _id: activeProjectId };
  const planReady = isSameId(activePlan?._id, activePlanId);
  const planItem = planReady
    ? activePlan
    : planOrders.find((order) => isSameId(order?._id, activePlanId)) || { _id: activePlanId };

  const handleBack = () => {
    if (activeProjectId) {
      handleBackToProjects();
      return;
    }

    if (activePlanId) {
      handleBackToPlans();
      return;
    }

    if (activePaymentGroupId) {
      handleBackToPayments();
      return;
    }

    goToAdminReturn(navigate, location, "/admin-panel/clients");
  };

  return (
    <>
      <AdminWorkspaceShell>
        <AdminWorkspaceHeader
          eyebrow="Admin Client Workspace"
          title={dataLoading && !client ? "Loading..." : clientName}
          subtitle={dataLoading && !client ? "" : clientEmail}
          leadingAction={
            <GlassButton
              size="sm"
              onClick={handleBack}
              className="h-11 w-11 shrink-0 !p-0"
              aria-label="Go back"
            >
              <ArrowLeft size={18} />
            </GlassButton>
          }
          meta={
            <>
              <AdminInfoPill label="Status" value={dataLoading && !client ? "..." : clientStatus} />
              {customer?.leadId && (customer.category || customer.clientBehaviour) ? <AdminInfoPill label="Category" value={leadStatusLabel(customer.category || customer.clientBehaviour)} /> : null}
              {customer?.leadId ? (
                <GlassButton size="sm" onClick={() => navigate(`/admin-panel/leads/${customer.leadId}`)}>View Lead</GlassButton>
              ) : null}
              {customer?.leadId && (customer.remarksCount > 0 || customer.hasLeadNotes) ? (
                <LeadRemarksButton
                  size="sm"
                  remarksCount={customer.remarksCount}
                  hasLeadNotes={customer.hasLeadNotes}
                  onClick={() => setRemarksModalOpen(true)}
                />
              ) : null}
              <GlassButton size="sm" onClick={() => setOffersModalOpen(true)}>Offers</GlassButton>
              <GlassButton
                size="sm"
                variant={activeFollowUp ? "primary" : "glass"}
                onClick={() => setFollowUpModalOpen(true)}
              >
                {activeFollowUp ? "Follow-up Active ●" : "Send Follow-up"}
              </GlassButton>
              <AdminInfoPill label="Joined" value={dataLoading && !client ? "..." : createdAt} />
            </>
          }
        />

        <AdminWorkspaceTabs
          ref={tabsRef}
          tabs={tabs}
          activeTab={activeTab || tabs[0].id}
          onChange={handleTabChange}
          onEnterContent={() => focusFirstInteractiveElement(tabContentRef.current)}
          ariaLabel="Client workspace sections"
        />

          {dataLoading ? <DataSpinner floating /> : null}
          <div className="relative p-4 sm:p-6" ref={tabContentRef} onKeyDown={handleTabContentKeyDown}>
        {activeTab === "overview" && (
          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3">
                <h2 className="text-xl font-bold text-[var(--text-primary)]">Client Profile</h2>
                {customer ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <WhatsAppPhoneBadge phone={customer.phone} fallback="N/A" />
                    {customer.altPhone ? (
                      <WhatsAppPhoneBadge phone={customer.altPhone} label="Alternate" />
                    ) : null}
                  </div>
                ) : null}
              </div>

              {accessData && !accessLoading && !accessError ? (
                <div className="flex flex-wrap items-center gap-2">
                  <Badge
                    tone={accessData.isActive !== false ? "success" : "error"}
                    size="sm"
                    icon={accessData.isActive !== false ? ShieldCheck : ShieldAlert}
                  >
                    {accessData.isActive !== false ? "Login Active" : "Login Disabled"}
                  </Badge>
                  <GlassButton
                    size="sm"
                    onClick={handleToggleAccountStatus}
                    disabled={statusUpdating}
                    className={
                      accessData.isActive !== false
                        ? "border-[var(--danger-border)] bg-[var(--danger-bg)] text-[var(--danger-fg)] hover:bg-[var(--danger-bg-hover)] disabled:opacity-60"
                        : "border-transparent bg-[var(--nav-active-bg)] text-[var(--nav-active-fg)] hover:opacity-90 disabled:opacity-60"
                    }
                  >
                    {statusUpdating ? "Updating…" : accessData.isActive !== false ? "Disable Login" : "Enable Login"}
                  </GlassButton>
                  <GlassButton
                    size="sm"
                    onClick={() => setShowTrashConfirm(true)}
                    className="border-transparent bg-red-600 text-white hover:bg-red-700"
                  >
                    <Trash2 size={13} />
                    Move to Trash
                  </GlassButton>
                </div>
              ) : null}
            </div>

            {editingLead ? (
              <EditLeadModal lead={editingLead} onClose={() => setEditingLead(null)} onSaved={handleClientDetailsSaved} />
            ) : null}

            {/* 2. Credentials & Setup (Unified Credentials Manager + Setup Data) */}
            <ClientSetupWorkspacePanel
              customerId={customerId}
              customer={customer}
              accessData={accessData}
              newPasswordInput={newPasswordInput}
              setNewPasswordInput={setNewPasswordInput}
              resetting={resetting}
              onResetPassword={handleResetPassword}
              onEditPortalDetails={customer?.leadId ? openEditDetails : null}
              editPortalLoading={editLeadLoading}
              onActivityChanged={() => setWorkHistoryRefreshKey((k) => k + 1)}
            />

            {/* 3. Documents (Merged into Client Profile) */}
            <ClientDocumentsPanel
              documents={documentsList}
              loading={documentsLoading}
              error={documentsError}
              uploading={documentUploading}
              onUpload={handleUploadDocument}
              formatDateTime={formatDateTime}
            />

            {/* 4. Work History (Dynamic SSOT 1-Line Activity Timeline — always last) */}
            <ClientWorkHistoryPanel
              customerId={customerId}
              refreshKey={workHistoryRefreshKey}
              onNavigate={(entry) => {
                if (!entry?.targetTab) return;
                if (entry.targetTab === "projects" && entry.targetId) {
                  setWorkspaceParams(entry.isPlan ? { tab: "projects", plan: entry.targetId } : { tab: "projects", project: entry.targetId });
                  return;
                }
                setWorkspaceParams({ tab: entry.targetTab });
              }}
            />
          </section>
        )}

        {activeTab === "projects" && (
          <section className="space-y-5">
            {activePaymentGroupId ? (
              <PaymentOrderHistorySubpage
                customerId={customerId}
                orderId={activePaymentGroupId}
                onBack={handleBackToPayments}
                onPaymentChanged={() => setWorkspaceRefreshKey((current) => current + 1)}
              />
            ) : activeProjectId ? (
              <WorkspaceDetailSubpage
                customerId={customerId}
                customer={customer}
                projectOrders={projectOrders}
                item={projectItem}
                ready={projectReady}
                workspaceLoading={dataLoading}
                onRetry={() => projectResource.refresh(false)}
                loading={activeProjectLoading}
                error={activeProjectError}
                onBack={handleBackToProjects}
                onDelete={handleRequestDelete}
                onCancel={handleRequestCancel}
                onSwitch={setSwitchTarget}
                deletingOrderId={deletingOrderId}
                cancellingOrderId={cancellingOrderId}
                getStatusLabel={getProjectDisplayStatus}
                getBadgeClassName={getBadgeClassName}
                formatDateTime={formatDateTime}
                backLabel="Back to Projects & Plans"
                detailLabel="Project"
                view={activeProjectView}
                onOpenView={handleOpenProjectView}
                onCloseView={handleCloseProjectView}
                selectedCheckpointId={selectedProjectCheckpointId}
                onSelectCheckpoint={setSelectedProjectCheckpointId}
                onSoftRefresh={handleSoftRefreshActiveProject}
                onPaymentChanged={() => {
                  setWorkspaceRefreshKey((current) => current + 1);
                  handleSoftRefreshActiveProject();
                }}
                onOpenPaymentRecord={(recordType, recordId) => handleOpenPaymentRecord(recordType, recordId, "Back to Project")}
                allInvoices={allData.invoices}
                allTransactions={allData.transactions}
                submissions={submissions}
                submissionsLoading={submissionsLoading}
                submissionsError={submissionsError}
                onSetUploadStatus={handleUploadStatus}
                onRetryDelivery={handleRetryDelivery}
                uploadStatusBusyId={uploadStatusBusyId}
                onUploadsChanged={() => {
                  setUploadsRefreshKey((current) => current + 1);
                  handleSoftRefreshActiveProject();
                }}
                uploadLinks={uploadLinks}
                uploadLinksLoading={uploadLinksLoading}
                uploadLinksLoadingMore={uploadLinksLoadingMore}
                uploadLinksHasMore={Boolean(uploadLinksCursor)}
                uploadLinksError={uploadLinksError}
                uploadLinkMode={uploadLinkMode}
                setUploadLinkMode={setUploadLinkMode}
                generatedUploadLink={generatedUploadLink}
                uploadLinkGenerating={uploadLinkGenerating}
                uploadLinkRevokingId={uploadLinkRevokingId}
                onGenerateUploadLink={handleGenerateUploadLink}
                onCopyUploadLink={handleCopyGeneratedUploadLink}
                onRevokeUploadLink={handleRevokeUploadLink}
                onLoadMoreUploadLinks={linkHistory.loadMore}
                onRefreshUploadLinks={() => loadUploadLinks()}
              />
            ) : activePlanId ? (
              <WorkspaceDetailSubpage
                customerId={customerId}
                customer={customer}
                projectOrders={projectOrders}
                item={planItem}
                ready={planReady}
                workspaceLoading={dataLoading}
                onRetry={() => planResource.refresh(false)}
                loading={activePlanLoading}
                error={activePlanError}
                onBack={handleBackToPlans}
                onDelete={handleRequestDelete}
                onCancel={handleRequestCancel}
                onSwitch={setSwitchTarget}
                deletingOrderId={deletingOrderId}
                cancellingOrderId={cancellingOrderId}
                getStatusLabel={getPlanDisplayStatus}
                getBadgeClassName={getBadgeClassName}
                formatDateTime={formatDateTime}
                backLabel="Back to Projects & Plans"
                detailLabel="Plan"
                view={activePlanView}
                onOpenView={handleOpenPlanView}
                onSoftRefresh={() => setActivePlanRefreshKey((current) => current + 1)}
                onPaymentChanged={() => {
                  setWorkspaceRefreshKey((current) => current + 1);
                  setActivePlanRefreshKey((current) => current + 1);
                }}
                onOpenPaymentRecord={(recordType, recordId) => handleOpenPaymentRecord(recordType, recordId, "Back to Plan")}
                allInvoices={allData.invoices}
                allTransactions={allData.transactions}
                submissions={submissions}
                submissionsLoading={submissionsLoading}
                submissionsError={submissionsError}
                onSetUploadStatus={handleUploadStatus}
                onRetryDelivery={handleRetryDelivery}
                uploadStatusBusyId={uploadStatusBusyId}
                onUploadsChanged={() => {
                  setUploadsRefreshKey((current) => current + 1);
                  setActivePlanRefreshKey((current) => current + 1);
                }}
                uploadLinks={uploadLinks}
                uploadLinksLoading={uploadLinksLoading}
                uploadLinksLoadingMore={uploadLinksLoadingMore}
                uploadLinksHasMore={Boolean(uploadLinksCursor)}
                uploadLinksError={uploadLinksError}
                uploadLinkMode={uploadLinkMode}
                setUploadLinkMode={setUploadLinkMode}
                generatedUploadLink={generatedUploadLink}
                uploadLinkGenerating={uploadLinkGenerating}
                uploadLinkRevokingId={uploadLinkRevokingId}
                onGenerateUploadLink={handleGenerateUploadLink}
                onCopyUploadLink={handleCopyGeneratedUploadLink}
                onRevokeUploadLink={handleRevokeUploadLink}
                onLoadMoreUploadLinks={linkHistory.loadMore}
                onRefreshUploadLinks={() => loadUploadLinks()}
              />
            ) : (
              <>
              {startPlanOpen ? (
                <StartPlanForClient
                  customerId={customerId}
                  projects={projectOrders.map((order) => ({ _id: order._id, name: getWorkspaceItemName(order) || "Project" }))}
                  walletBalance={Number(allData.summary?.walletBalance ?? customer?.walletBalance ?? 0)}
                  onClose={() => setStartPlanOpen(false)}
                  onStarted={(orderId) => {
                    setStartPlanOpen(false);
                    setWorkspaceRefreshKey((current) => current + 1);
                    if (orderId) handleOpenPlan({ _id: orderId });
                  }}
                />
              ) : null}
              {workListType === "deleted" ? (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div role="group" aria-label="Show" className="inline-flex w-fit rounded-xl border border-[var(--glass-border)] bg-[var(--glass-bg-subtle)] p-1">
                      {[["all", "All"], ["projects", "Projects"], ["plans", "Plans"], ["deleted", "Deleted"]].map(([id, label]) => (
                        <button
                          key={id}
                          type="button"
                          aria-pressed={workListType === id}
                          onClick={() => setWorkListType(id)}
                          className={[
                            "rounded-lg px-3 py-1.5 text-sm font-semibold transition",
                            workListType === id ? "bg-[var(--nav-active-bg)] text-[var(--nav-active-fg)] shadow-sm" : "text-[var(--text-secondary)] hover:bg-[var(--glass-bg-hover)] hover:text-[var(--text-primary)]",
                          ].join(" ")}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <DeletedProjectsPanel
                    loading={dataLoading}
                    transactions={allData.transactions}
                    invoices={allData.invoices}
                    formatDateTime={formatDateTime}
                    onOpenGroup={handleOpenPaymentGroup}
                  />
                </div>
              ) : (
              <CompactWorkspaceCard
                title="Projects & Plans"
                subtitle={`${projectOrders.length} project${projectOrders.length === 1 ? "" : "s"} · ${planOrders.length} plan${planOrders.length === 1 ? "" : "s"}. Last updated ${dataLoading && !client ? "..." : lastUpdatedAt}.`}
                items={workListItems}
                emptyText={dataLoading ? "Loading..." : workListType === "plans" ? "No plans found for this client." : workListType === "projects" ? "No projects found for this client." : "No projects or plans found for this client."}
                onRowClick={(order) => (isPlanItem(order) ? handleOpenPlan(order) : handleOpenProject(order))}
                onDelete={handleRequestDelete}
                onCancel={handleRequestCancel}
                onSwitch={setSwitchTarget}
                deletingOrderId={deletingOrderId}
                cancellingOrderId={cancellingOrderId}
                headerAction={
                  <div className="flex flex-wrap gap-2 sm:justify-end">
                    <GlassButton
                      variant="primary"
                      size="sm"
                      onClick={() => { setCreateProjectMode("package"); setShowCreateProjectForm(true); }}
                    >
                      Create from Package
                    </GlassButton>
                    <GlassButton
                      size="sm"
                      onClick={() => { setCreateProjectMode("custom"); setShowCreateProjectForm(true); }}
                    >
                      Create Custom Project
                    </GlassButton>
                    {!startPlanOpen ? (
                      <GlassButton
                        size="sm"
                        onClick={() => setStartPlanOpen(true)}
                      >
                        Start Service Plan
                      </GlassButton>
                    ) : null}
                  </div>
                }
                toolbar={
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div role="group" aria-label="Show" className="inline-flex w-fit rounded-xl border border-[var(--glass-border)] bg-[var(--glass-bg-subtle)] p-1">
                      {[["all", "All"], ["projects", "Projects"], ["plans", "Plans"], ["deleted", "Deleted"]].map(([id, label]) => (
                        <button
                          key={id}
                          type="button"
                          aria-pressed={workListType === id}
                          onClick={() => setWorkListType(id)}
                          className={[
                            "rounded-lg px-3 py-1.5 text-sm font-semibold transition",
                            workListType === id ? "bg-[var(--nav-active-bg)] text-[var(--nav-active-fg)] shadow-sm" : "text-[var(--text-secondary)] hover:bg-[var(--glass-bg-hover)] hover:text-[var(--text-primary)]",
                          ].join(" ")}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                    <label className="flex items-center gap-2 text-sm font-semibold text-[var(--text-secondary)]">
                      Sort
                      <select
                        value={workListSort}
                        onChange={(event) => setWorkListSort(event.target.value)}
                        className="rounded-xl border border-[var(--glass-border)] bg-[var(--glass-bg)] px-3 py-1.5 text-sm font-semibold text-[var(--text-primary)] focus:border-[var(--glass-border-strong)] focus:outline-none"
                      >
                        {Object.entries(WORK_LIST_SORTS).map(([id, option]) => <option key={id} value={id}>{option.label}</option>)}
                      </select>
                    </label>
                  </div>
                }
                renderMeta={(order) => (isPlanItem(order)
                  ? [
                      `Plan · ${getPlanTypeLabel(order)}`,
                      order.isServicePlan
                        ? (getItemSummary(order) ? `Usage: ${getItemSummary(order)}` : null)
                        : `Usage: ${
                            order.productId?.isMonthlyRenewablePlan || order.productId?.isMonthlyLimitedPlan
                              ? `${order.currentMonthUpdatesUsed || 0} used / ${order.currentMonthUpdatesRemaining ?? "N/A"} remaining`
                              : `${order.updatesUsed || 0} updates used`
                          }`,
                    ].filter(Boolean)
                  : [
                      `Project · ${getCategoryLabel(order)}`,
                      `Phase: ${getProjectPhaseLabel(order)}`,
                      `Progress: ${order.projectProgress || 0}%`,
                    ])}
                renderRight={(order) => {
                  const isPlan = isPlanItem(order);
                  const status = isPlan ? getPlanDisplayStatus(order) : getProjectDisplayStatus(order);
                  const matchesThisOrder = (ref) => isSameId(ref?._id || ref, order._id);
                  const orderTxns = (allData.transactions || []).filter((txn) => matchesThisOrder(txn.orderId));
                  const orderInvs = (allData.invoices || []).filter((inv) => matchesThisOrder(inv.orderId));
                  const pendingTxn = orderTxns.find((txn) => txn.status === "pending");
                  const actionablePlanInv = isPlan
                    ? orderInvs.find((inv) => inv.invoiceType !== "project" && ["unpaid", "partially_paid", "overdue"].includes(inv.status) && Number(inv.amount || 0) > Number(inv.amountPaid || 0))
                    : null;
                  const actionableInitialProjectInv = !isPlan && order.orderVisibility === "pending-approval" && orderTxns.length === 0
                    ? orderInvs
                        .filter((inv) => inv.invoiceType === "project" && ["unpaid", "partially_paid", "overdue"].includes(inv.status))
                        .sort((a, b) => Number(a.installmentNumber || 1) - Number(b.installmentNumber || 1))[0]
                    : null;
                  const actionableProjectBalance = !isPlan && !pendingTxn && !actionableInitialProjectInv && order.orderVisibility === "approved" && !order.paymentComplete && Number(order.remainingAmount || 0) > 0
                    ? Number(order.remainingAmount)
                    : 0;
                  const shortcut = pendingTxn
                    ? { label: `Review payment (${formatCurrency(pendingTxn.amount)})` }
                    : actionablePlanInv
                    ? { label: `Record payment (${formatCurrency(Math.max(0, Number(actionablePlanInv.amount || 0) - Number(actionablePlanInv.amountPaid || 0)))})` }
                    : actionableInitialProjectInv
                    ? { label: `Record payment (${formatCurrency(Math.max(0, Number(actionableInitialProjectInv.amount || 0) - Number(actionableInitialProjectInv.amountPaid || 0)))})` }
                    : actionableProjectBalance > 0
                    ? { label: `Record payment (${formatCurrency(actionableProjectBalance)})` }
                    : null;
                  return (
                    <div className="flex flex-col items-end gap-1">
                      <div className="flex flex-wrap justify-end gap-1.5">
                        {!isPlan && hasActiveComplimentaryUpgrade(order) ? (
                          <span className="inline-flex rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
                            Complimentary Upgrade In Progress
                          </span>
                        ) : null}
                        <span className={["inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold", getBadgeClassName(status)].join(" ")}>
                          {status}
                        </span>
                      </div>
                      <span className="text-xs text-slate-500">{formatDateTime(order.servicePlanStartDate || order.createdAt)}</span>
                      {shortcut ? (
                        <button
                          type="button"
                          tabIndex={-1}
                          onMouseDown={(event) => event.preventDefault()}
                          onClick={(event) => {
                            event.stopPropagation();
                            if (isPlan) handleOpenPlan(order, "payments");
                            else setWorkspaceParams({ tab: "projects", project: order._id, view: "payments" });
                          }}
                          className="mt-0.5 text-xs font-semibold text-emerald-700 underline underline-offset-2 hover:text-emerald-900"
                        >
                          {shortcut.label} →
                        </button>
                      ) : null}
                    </div>
                  );
                }}
              />
              )}
              </>
            )}
          </section>
        )}

        {activeTab === "payments" && (
          activePaymentGroupId ? (
            <PaymentOrderHistorySubpage
              customerId={customerId}
              orderId={activePaymentGroupId}
              onBack={handleBackToPayments}
              onPaymentChanged={() => setWorkspaceRefreshKey((current) => current + 1)}
            />
          ) : (
            <PaymentInvoicesPanel
              loading={dataLoading}
              orders={allData.orders}
              transactions={allData.transactions}
              invoices={allData.invoices}
              getBadgeClassName={getBadgeClassName}
              formatDateTime={formatDateTime}
              onOpenGroup={handleOpenPaymentGroup}
              onOpenOrderPayments={(orderId, isPlan) => {
                if (isPlan) {
                  setWorkspaceParams({ tab: "projects", plan: orderId, view: "payments" });
                } else {
                  setWorkspaceParams({ tab: "projects", project: orderId, view: "payments" });
                }
              }}
              customerId={customerId}
              walletBalance={Number(allData.summary?.walletBalance ?? customer?.walletBalance ?? 0)}
              onRecharged={() => setWorkspaceRefreshKey((current) => current + 1)}
            />
          )
        )}

        {fetchError ? (
          <div className="mt-5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {fetchError}
          </div>
        ) : null}
          </div>
      </AdminWorkspaceShell>

        {offersModalOpen ? (
          <Modal
            open
            onClose={() => setOffersModalOpen(false)}
            title="Client Offers"
            size="lg"
          >
            <p className="mb-4 text-xs text-[var(--text-muted)]">Manage reserved offers, extend deadlines, or delete expired offers.</p>
            <ReservedOffersPanel modal customerId={customerId} projects={projectOrders} onChanged={() => setWorkspaceRefreshKey((current) => current + 1)} />
          </Modal>
        ) : null}

        {followUpModalOpen ? (
          <Modal
            open
            onClose={() => setFollowUpModalOpen(false)}
            title="Send Message / Start Follow-up"
            size="md"
            footer={(
              <div className="flex justify-end gap-2">
                <GlassButton size="md" onClick={() => setFollowUpModalOpen(false)}>
                  Close
                </GlassButton>
                <GlassButton
                  variant="primary"
                  size="md"
                  disabled={followUpBusy || !followUpMessage.trim()}
                  onClick={async () => {
                    const isRepeat = followUpState.mode === "repeat";
                    const isScheduledOnce = !isRepeat && Boolean(followUpState.scheduleLater);
                    const validationErr = validateFollowUpState(followUpState);
                    if (validationErr) {
                      toast.error(validationErr);
                      return;
                    }
                    setFollowUpBusy(true);
                    try {
                      const isOnce = !isRepeat;
                      const res = await fetch(SummaryApi.startFollowUp.url, {
                        method: "post",
                        credentials: "include",
                        headers: { "content-type": "application/json" },
                        body: JSON.stringify(buildFollowUpPayload({
                          state: followUpState,
                          clientId: customerId,
                          channel: followUpChannel,
                          subject: followUpSubject,
                          text: followUpMessage,
                        })),
                      });
                      const json = await res.json();
                      if (!res.ok || !json?.success) throw new Error(json?.message || "Could not schedule follow-up");
                      if (!isOnce || isScheduledOnce) setActiveFollowUp(json.data);
                      toast.success(isOnce ? "Message scheduled" : "Repeat follow-up started");
                      setFollowUpModalOpen(false);
                    } catch (err) {
                      toast.error(err?.message || "Could not schedule follow-up");
                    } finally {
                      setFollowUpBusy(false);
                    }
                  }}
                  className="disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {followUpBusy ? "Saving…" : followUpState.mode === "repeat" ? "Start Follow-up" : followUpState.scheduleLater ? "Schedule Message" : "Send Message"}
                </GlassButton>
              </div>
            )}
          >
            <p className="mb-3 text-xs text-[var(--text-muted)]">Send a one-time message or schedule a repeat follow-up for {customer?.name || "this client"}.</p>
            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">Channel</label>
                <select
                  value={followUpChannel}
                  onChange={(e) => setFollowUpChannel(e.target.value)}
                  className="w-full rounded-xl border border-[var(--glass-border)] bg-[var(--glass-bg)] px-3 py-2 text-sm text-[var(--text-primary)] focus:border-[var(--glass-border-strong)] focus:outline-none"
                >
                  <option value="whatsapp">WhatsApp</option>
                  <option value="email">Email</option>
                  <option value="both">WhatsApp + Email</option>
                </select>
              </div>
              {followUpChannel !== "whatsapp" ? (
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">Email Subject</label>
                  <input
                    type="text"
                    value={followUpSubject}
                    onChange={(e) => setFollowUpSubject(e.target.value)}
                    placeholder="Enter email subject…"
                    className="w-full rounded-xl border border-[var(--glass-border)] bg-[var(--glass-bg)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--glass-border-strong)] focus:outline-none"
                  />
                </div>
              ) : null}
              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">Message</label>
                <textarea
                  rows={4}
                  value={followUpMessage}
                  onChange={(e) => setFollowUpMessage(e.target.value)}
                  placeholder="Write message or warning…"
                  className="w-full rounded-xl border border-[var(--glass-border)] bg-[var(--glass-bg)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--glass-border-strong)] focus:outline-none"
                />
              </div>
              <AdminFollowUpControls
                value={followUpState}
                onChange={setFollowUpState}
                orders={projectOrders || []}
                activeRule={activeFollowUp}
                onStopActive={async () => {
                  if (!activeFollowUp?.id) return;
                  setFollowUpBusy(true);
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
                  } finally {
                    setFollowUpBusy(false);
                  }
                }}
              />
            </div>
          </Modal>
        ) : null}

        <LeadRemarksModal
          open={remarksModalOpen}
          leadId={customer?.leadId}
          leadPreview={clientLeadPreview(customer, {
            _id: customer?.leadId,
            name: clientName,
            email: clientEmail,
            status: customer?.category || customer?.clientBehaviour,
            convertedToUserId: customerId,
          })}
          onClose={() => setRemarksModalOpen(false)}
        />

        {cancelTarget ? (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 px-4 py-6">
            <div className="max-h-full w-full max-w-xl overflow-y-auto rounded-[2rem] border border-slate-200 bg-white p-6 shadow-2xl">
              <div className="flex items-start gap-4">
                <div className="rounded-2xl bg-amber-50 p-3 text-amber-600">
                  <Ban size={20} />
                </div>
                <div className="flex-1">
                  <h3 className="text-xl font-bold text-slate-900">Cancel this project?</h3>
                  <p className="mt-1 text-sm text-slate-500">
                    {cancelPreview?.projectName || getOrderDisplayName(cancelTarget, "Project")}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={resetCancelFlow}
                  disabled={Boolean(cancellingOrderId)}
                  className="rounded-full p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-900 disabled:opacity-50"
                  aria-label="Close"
                >
                  <X size={18} />
                </button>
              </div>

              {cancelPreviewLoading ? (
                <div className="mt-6 flex items-center gap-2 text-sm text-slate-500">
                  <Loader2 size={16} className="animate-spin" /> Loading refund details...
                </div>
              ) : null}

              {cancelPreview && !cancelPreviewLoading ? (
                <div className="mt-6 space-y-5">
                  {cancelPreview.refundable > 0 ? (
                    <>
                    <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                      <p className="text-sm font-bold uppercase tracking-wide text-slate-500">
                        Refund amount
                      </p>
                      {/* The working, not just the number — an unexplained figure gets
                          overridden every time, which defeats the point of calculating it. */}
                      <p className="mt-1 text-sm text-slate-600">
                        {cancelPreview.suggestion?.explanation}
                      </p>
                      <div className="mt-3 flex flex-wrap items-center gap-3">
                        <div className="flex items-center gap-2">
                          <span className="text-base font-bold text-slate-500">₹</span>
                          <input
                            ref={cancelAmountFieldRef}
                            type="number"
                            min="0"
                            max={cancelPreview.refundable}
                            value={cancelRefundAmount}
                            onChange={(event) => setCancelRefundAmount(event.target.value)}
                            onKeyDown={(event) => {
                              if (event.key !== "Enter") return;
                              event.preventDefault();
                              focusAfterAmount();
                            }}
                            className="w-40 rounded-xl border border-slate-200 px-3 py-2 text-base font-bold text-slate-900 outline-none focus:border-emerald-500"
                          />
                        </div>
                        <span className="text-sm text-slate-500">
                          of {displayINRCurrency(cancelPreview.refundable)} received
                        </span>
                        {Number(cancelRefundAmount) !== Number(cancelPreview.suggestion?.suggested ?? -1) ? (
                          <button
                            type="button"
                            onClick={() => setCancelRefundAmount(String(cancelPreview.suggestion?.suggested ?? 0))}
                            className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 transition hover:bg-white"
                          >
                            Use suggested {displayINRCurrency(cancelPreview.suggestion?.suggested || 0)}
                          </button>
                        ) : null}
                      </div>
                      {!cancelAmountValid ? (
                        <p className="mt-2 text-sm font-semibold text-rose-600">
                          Enter an amount between ₹0 and {displayINRCurrency(cancelPreview.refundable)}.
                        </p>
                      ) : null}
                      {cancelPreview.suggestion?.adminDecides ? (
                        <p className="mt-2 text-sm text-amber-700">
                          Work has already started — set this to what was actually spent.
                        </p>
                      ) : null}
                    </div>

                    <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                      <p className="text-sm font-bold uppercase tracking-wide text-slate-500">
                        How it goes back
                      </p>
                      <div
                        role="radiogroup"
                        aria-label="How the refund goes back"
                        className="mt-3 flex flex-wrap gap-2"
                        onKeyDown={(event) => {
                          if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
                          event.preventDefault();
                          const currentIndex = CANCEL_REFUND_MODE_OPTIONS.findIndex(
                            (option) => option.key === cancelRefundMode
                          );
                          if (currentIndex === -1) return;
                          const nextIndex = event.key === "ArrowRight"
                            ? (currentIndex + 1) % CANCEL_REFUND_MODE_OPTIONS.length
                            : (currentIndex - 1 + CANCEL_REFUND_MODE_OPTIONS.length) % CANCEL_REFUND_MODE_OPTIONS.length;
                          const nextMode = CANCEL_REFUND_MODE_OPTIONS[nextIndex].key;
                          setCancelRefundMode(nextMode);
                          if (nextMode === "manual") seedManualEntriesIfEmpty(cancelRefundValue);
                          cancelModeButtonRefs.current[nextIndex]?.focus();
                        }}
                      >
                        {CANCEL_REFUND_MODE_OPTIONS.map((option, optionIndex) => (
                          <button
                            key={option.key}
                            ref={(el) => { cancelModeButtonRefs.current[optionIndex] = el; }}
                            type="button"
                            role="radio"
                            aria-checked={cancelRefundMode === option.key}
                            onClick={() => {
                              setCancelRefundMode(option.key);
                              if (option.key === "manual") seedManualEntriesIfEmpty(cancelRefundValue);
                              focusAfterMode(option.key);
                            }}
                            title={option.hint}
                            className={`rounded-xl border px-3 py-2 text-sm font-semibold transition focus:outline-none focus:ring-2 focus:ring-emerald-300 ${
                              cancelRefundMode === option.key
                                ? "border-emerald-400 bg-emerald-50 text-emerald-700"
                                : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                            }`}
                          >
                            {option.label}
                          </button>
                        ))}
                      </div>
                      <p className="mt-2 text-sm text-slate-500">
                        {cancelRefundMode === "source"
                          ? "Money goes back the way it came in, in the same proportion it was paid."
                          : cancelRefundMode === "wallet_first"
                            ? "The wallet is filled first, up to what it originally paid."
                            : "Choose how much to refund through each method (cash, UPI, bank transfer, cheque, or wallet)."}
                      </p>
                      <div className="mt-4 space-y-3">
                        {cancelRefundMode !== "manual" ? (
                          cancelPayoutLegs.map((leg) => {
                            const entry = cancelSourceEntries[leg.method] || createPaymentEntry(leg.method);
                            const setEntry = (nextEntry) =>
                              setCancelSourceEntries((prev) => ({
                                ...prev,
                                [leg.method]: nextEntry,
                              }));
                            return (
                              <div key={leg.method} className="border-t border-slate-200 pt-3 first:border-t-0 first:pt-0">
                                <div className="flex items-center justify-between">
                                  <span className="text-base font-semibold text-slate-900">
                                    {getPaymentMethodText(leg.method)}
                                  </span>
                                  <span className="text-base font-bold text-slate-900">
                                    {displayINRCurrency(leg.amount)}
                                  </span>
                                </div>
                                {leg.method === "wallet" ? (
                                  <p className="mt-1 text-sm text-emerald-600">
                                    Credited to the wallet automatically.
                                  </p>
                                ) : leg.method === "cash" ? (
                                  <div className="mt-2">
                                    <p className="text-sm text-slate-500">
                                      Pay this amount in cash.
                                    </p>
                                    <input
                                      type="text"
                                      value={entry.reference}
                                      onChange={(event) => setEntry({ ...entry, reference: event.target.value })}
                                      placeholder="Note / receipt (optional)"
                                      className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-emerald-500"
                                    />
                                  </div>
                                ) : (
                                  <div className="mt-2 space-y-2.5">
                                    <PaymentMethodFields
                                      entry={entry}
                                      onChange={setEntry}
                                      hideMethodSelect
                                      disabled={Boolean(cancellingOrderId)}
                                      inputClassName="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-emerald-500"
                                    />
                                  </div>
                                )}
                              </div>
                            );
                          })
                        ) : (
                          <div className="space-y-3">
                            {cancelManualEntries.map((entry, manualIndex) => {
                              const usedElsewhere = cancelManualEntries
                                .filter((_, idx) => idx !== manualIndex)
                                .map((row) => row.method);
                              const availableMethods = PAYMENT_METHOD_OPTIONS
                                .map((o) => o.value)
                                .filter((method) => method === entry.method || !usedElsewhere.includes(method));
                              const updateRow = (patch) =>
                                setCancelManualEntries((prev) =>
                                  prev.map((row, idx) => (idx === manualIndex ? { ...row, ...patch } : row))
                                );
                              return (
                                <div
                                  key={`manual-row-${manualIndex}`}
                                  className="space-y-2.5 rounded-xl border border-slate-200 bg-white p-3"
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="text-xs font-bold uppercase tracking-wide text-slate-400">
                                      Method {manualIndex + 1}
                                    </span>
                                    {cancelManualEntries.length > 1 ? (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setCancelManualEntries((prev) =>
                                            prev.filter((_, idx) => idx !== manualIndex)
                                          )
                                        }
                                        className="text-xs font-semibold text-rose-600 hover:text-rose-700"
                                      >
                                        Remove
                                      </button>
                                    ) : null}
                                  </div>
                                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                                    <label className="block">
                                      <span className="text-sm font-semibold text-slate-700">Amount (₹)</span>
                                      <input
                                        ref={(el) => { cancelManualLegRefs.current[manualIndex] = el; }}
                                        type="number"
                                        min="0"
                                        max={cancelRefundValue || undefined}
                                        value={entry.amount}
                                        onChange={(event) => updateRow({ amount: event.target.value })}
                                        placeholder="0"
                                        className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-900 outline-none focus:border-emerald-500"
                                      />
                                    </label>
                                    <PaymentMethodFields
                                      entry={entry}
                                      onChange={(nextEntry) => updateRow(nextEntry)}
                                      methods={availableMethods}
                                      disabled={Boolean(cancellingOrderId)}
                                      inputClassName="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-emerald-500"
                                    />
                                  </div>
                                  {entry.method === "wallet" ? (
                                    <p className="text-sm text-emerald-600">
                                      Credited to the wallet automatically.
                                    </p>
                                  ) : entry.method === "cash" ? (
                                    <label className="block">
                                      <span className="text-sm font-semibold text-slate-700">
                                        Note <span className="font-normal text-slate-400">(optional)</span>
                                      </span>
                                      <input
                                        type="text"
                                        value={entry.reference}
                                        onChange={(event) => updateRow({ reference: event.target.value })}
                                        placeholder="e.g. Handed over at office"
                                        className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-emerald-500"
                                      />
                                    </label>
                                  ) : null}
                                </div>
                              );
                            })}
                            {cancelManualEntries.length < PAYMENT_METHOD_OPTIONS.length ? (
                              <button
                                type="button"
                                onClick={() => {
                                  const used = new Set(cancelManualEntries.map((row) => row.method));
                                  const nextMethod =
                                    PAYMENT_METHOD_OPTIONS.find((o) => !used.has(o.value))?.value || "cash";
                                  const remaining = Math.max(0, (cancelRefundValue || 0) - cancelSplitTotal);
                                  setCancelManualEntries((prev) => [
                                    ...prev,
                                    {
                                      ...createPaymentEntry(nextMethod),
                                      amount: remaining > 0 ? String(remaining) : "",
                                    },
                                  ]);
                                }}
                                className="inline-flex items-center gap-1.5 rounded-xl border border-dashed border-emerald-400 bg-emerald-50/50 px-3 py-2 text-sm font-semibold text-emerald-700 transition hover:bg-emerald-50"
                              >
                                + Add another method
                              </button>
                            ) : null}
                            {!cancelSplitValid ? (
                              <p className="text-sm font-semibold text-rose-600">
                                The parts must add up to {displayINRCurrency(cancelRefundValue || 0)}.
                              </p>
                            ) : null}
                          </div>
                        )}

                        {cancelNeedsRefundReason ? (
                          <div className="border-t border-slate-200 pt-3">
                            <label className="text-sm font-bold text-amber-800">
                              Why is more going to the wallet?
                            </label>
                            <p className="mt-1 text-sm text-amber-700">
                              This turns the customer's bank money into wallet credit they cannot
                              withdraw — record that they asked for it.
                            </p>
                            <input
                              ref={cancelRefundReasonFieldRef}
                              type="text"
                              value={cancelRefundReason}
                              onChange={(event) => setCancelRefundReason(event.target.value)}
                              onKeyDown={(event) => {
                                if (event.key !== "Enter") return;
                                event.preventDefault();
                                if (cancelServicesList.length > 0) {
                                  cancelServiceCheckboxRefs.current[0]?.focus();
                                } else {
                                  cancelReasonTextareaRef.current?.focus();
                                }
                              }}
                              placeholder="e.g. Customer asked to keep it in the wallet"
                              className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-2 text-base text-slate-900 outline-none focus:border-emerald-500"
                            />
                          </div>
                        ) : null}

                        <div className="flex items-center justify-between border-t border-slate-300 pt-3">
                          <span className="text-base font-bold text-slate-900">Total refund</span>
                          <span className="text-base font-bold text-slate-900">
                            {displayINRCurrency(cancelAmountValid ? cancelRefundValue : 0)}
                          </span>
                        </div>
                      </div>
                    </div>
                    </>
                  ) : (
                    <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-600">
                      No payment was received for this project, so there is nothing to refund.
                    </div>
                  )}

                  {(cancelPreview.services || []).length > 0 ? (
                    <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                      <p className="text-sm font-bold uppercase tracking-wide text-slate-500">
                        Services on this project
                      </p>
                      <p className="mt-1 text-sm text-slate-500">
                        A service left running will keep billing the customer for a project that no
                        longer exists. Choose which to cancel and refund too.
                      </p>
                      <div
                        className="mt-3 space-y-3"
                        onKeyDown={(event) => {
                          if (event.key !== "ArrowDown" && event.key !== "ArrowUp" && event.key !== "Enter") return;
                          const refs = cancelServiceCheckboxRefs.current;
                          const currentIndex = refs.findIndex((el) => el === document.activeElement);
                          if (currentIndex === -1) return;

                          if (event.key === "Enter") {
                            event.preventDefault();
                            const svc = cancelServicesList[currentIndex];
                            cancelPendingServiceAdvanceIndex.current = { index: currentIndex, orderId: svc.orderId };
                            setCancelServiceIds((prev) =>
                              prev.includes(svc.orderId)
                                ? prev.filter((id) => id !== svc.orderId)
                                : [...prev, svc.orderId]
                            );
                            return;
                          }

                          if (event.key === "ArrowDown") {
                            event.preventDefault();
                            refs[currentIndex + 1]?.focus();
                            return;
                          }

                          if (event.key === "ArrowUp") {
                            const prevRef = refs[currentIndex - 1];
                            if (!prevRef) return;
                            event.preventDefault();
                            prevRef.focus();
                          }
                        }}
                      >
                        {cancelPreview.services.map((svc, serviceIndex) => {
                          const chosen = cancelServiceIds.includes(svc.orderId);
                          const externalLegs = (svc.legs || []).filter((leg) => leg.method !== "wallet" && leg.method !== "cash");
                          return (
                            <div key={svc.orderId} className="border-t border-slate-200 pt-3 first:border-t-0 first:pt-0">
                              <label className="flex items-start gap-3">
                                <input
                                  ref={(el) => { cancelServiceCheckboxRefs.current[serviceIndex] = el; }}
                                  type="checkbox"
                                  checked={chosen}
                                  onChange={(event) =>
                                    setCancelServiceIds((prev) =>
                                      event.target.checked
                                        ? [...prev, svc.orderId]
                                        : prev.filter((id) => id !== svc.orderId)
                                    )
                                  }
                                  className="mt-1 h-4 w-4 rounded border-slate-300 text-emerald-600"
                                />
                                <span className="min-w-0 flex-1">
                                  <span className="block text-base font-semibold text-slate-900">{svc.name}</span>
                                  <span className="mt-0.5 block text-sm text-slate-500">
                                    {svc.suggestion?.explanation}
                                  </span>
                                  {Number(svc.suggestion?.suggested || 0) > 0 ? (
                                    <span className="mt-0.5 block text-sm font-semibold text-emerald-700">
                                      Refund {displayINRCurrency(svc.suggestion.suggested)}
                                    </span>
                                  ) : (
                                    <span className="mt-0.5 block text-sm text-slate-500">Nothing to refund</span>
                                  )}
                                </span>
                              </label>

                              {chosen && Number(svc.suggestion?.suggested || 0) > 0 && externalLegs.length > 0 ? (
                                <div className="mt-2 space-y-2 pl-7">
                                  {externalLegs.map((leg, legIndex) => (
                                    <div key={`${svc.orderId}-${leg.method}`}>
                                      <p className="text-sm text-slate-500">
                                        Send the {getPaymentMethodText(leg.method)}{" "}
                                        share yourself, then enter the reference id.
                                      </p>
                                      <input
                                        ref={(el) => { cancelServiceRefInputRefs.current[`${svc.orderId}-${leg.method}`] = el; }}
                                        type="text"
                                        value={cancelServiceRefs[svc.orderId]?.[leg.method] || ""}
                                        onChange={(event) =>
                                          setCancelServiceRefs((prev) => ({
                                            ...prev,
                                            [svc.orderId]: {
                                              ...(prev[svc.orderId] || {}),
                                              [leg.method]: event.target.value,
                                            },
                                          }))
                                        }
                                        onKeyDown={(event) => {
                                          if (event.key !== "Enter") return;
                                          event.preventDefault();
                                          const nextLeg = externalLegs[legIndex + 1];
                                          if (nextLeg) {
                                            cancelServiceRefInputRefs.current[`${svc.orderId}-${nextLeg.method}`]?.focus();
                                          } else {
                                            const nextCheckbox = cancelServiceCheckboxRefs.current[serviceIndex + 1];
                                            if (nextCheckbox) {
                                              nextCheckbox.focus();
                                            } else {
                                              cancelReasonTextareaRef.current?.focus();
                                            }
                                          }
                                        }}
                                        placeholder="Reference / UTR id"
                                        className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-base text-slate-900 outline-none focus:border-emerald-500"
                                      />
                                    </div>
                                  ))}
                                </div>
                              ) : null}
                            </div>
                          );
                        })}
                      </div>
                      {cancelServiceIds.length === 0 ? (
                        <p className="mt-3 text-sm text-amber-700">
                          None selected — these services will keep running and billing.
                        </p>
                      ) : null}
                    </div>
                  ) : null}

                  <div>
                    <label className="text-sm font-bold text-slate-700">Reason (optional)</label>
                    <textarea
                      ref={cancelReasonTextareaRef}
                      value={cancelReason}
                      onChange={(event) => setCancelReason(event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key !== "Enter" || event.shiftKey) return;
                        event.preventDefault();
                        cancelSubmitButtonRef.current?.focus();
                      }}
                      rows={2}
                      placeholder="Shared with the customer"
                      className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-2 text-base text-slate-900 outline-none focus:border-emerald-500"
                    />
                  </div>

                  <p className="text-sm text-slate-500">
                    The customer will be notified by email with the refund details.
                  </p>
                </div>
              ) : null}

              {cancelError ? (
                <div className="mt-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
                  {cancelError}
                </div>
              ) : null}

              <div className="mt-6 flex justify-end">
                <button
                  ref={cancelSubmitButtonRef}
                  type="button"
                  onClick={handleConfirmCancel}
                  disabled={
                    Boolean(cancellingOrderId) ||
                    cancelPreviewLoading ||
                    !cancelPreview ||
                    !allCancelReferencesFilled ||
                    !cancelAmountValid ||
                    !cancelSplitValid ||
                    !cancelReasonSatisfied ||
                    !allCancelServiceRefsFilled
                  }
                  className="inline-flex items-center gap-2 rounded-2xl bg-amber-600 px-5 py-2.5 text-base font-bold text-white transition hover:bg-amber-700 focus:animate-pulse focus:ring-4 focus:ring-amber-300 disabled:opacity-50"
                >
                  {cancellingOrderId ? <Loader2 size={16} className="animate-spin" /> : null}
                  Cancel project
                </button>
              </div>
            </div>
          </div>
        ) : null}

        {switchTarget ? (
          <AdminSwitchPackageModal
            order={switchTarget}
            onClose={() => setSwitchTarget(null)}
            onSwitched={(data) => {
              setWorkspaceRefreshKey((current) => current + 1);
              if (activeProjectId || activePlanId) {
                const next = data?.newOrder;
                if (next?._id) {
                  if (next.isServicePlan) handleOpenPlan(next);
                  else handleOpenProject(next);
                }
              }
            }}
          />
        ) : null}

        {deleteTarget ? (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 px-4 py-6">
            <div className="w-full max-w-xl rounded-[2rem] border border-slate-200 bg-white p-6 shadow-2xl">
              <div className="flex items-start gap-4">
                <div className="rounded-2xl bg-rose-50 p-3 text-rose-600">
                  <Trash2 size={20} />
                </div>
                <div className="flex-1">
                  <h3 className="text-xl font-bold text-slate-900">
                    Delete {deleteScan?.orderType === "plan" ? "plan" : "project"} permanently?
                  </h3>
                  <p className="mt-2 text-sm text-slate-600">
                    Scan linked data, check only active sections, and delete runs only when all present items are selected.
                  </p>
                  <p className="mt-3 text-xs font-medium text-slate-500">
                    {deleteScan?.serviceName || getOrderDisplayName(deleteTarget, "Project")}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={resetDeleteFlow}
                  className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-slate-200 text-slate-500 transition hover:bg-slate-50 hover:text-slate-700"
                  aria-label="Close delete dialog"
                  disabled={Boolean(deletingOrderId) || deleteScanLoading}
                >
                  <X size={16} />
                </button>
              </div>

              <div className="mt-6 space-y-4">
                {(deleteScan?.linkedServices || []).length > 0 ? (
                  <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4">
                    <p className="text-sm font-bold text-amber-800">
                      Delete these services first
                    </p>
                    <p className="mt-1 text-sm text-amber-700">
                      {deleteScan.linkedServices.length} service
                      {deleteScan.linkedServices.length === 1 ? " is" : "s are"} attached to this
                      project. They are separate orders and are not deleted with it — clear them
                      first, or they will be left pointing at a project that no longer exists.
                    </p>
                    <ul className="mt-3 space-y-1.5">
                      {deleteScan.linkedServices.map((service) => (
                        <li key={service.orderId} className="flex items-center justify-between gap-3">
                          <span className="min-w-0 truncate text-sm font-semibold text-amber-900">
                            {service.name}
                          </span>
                          <span className="shrink-0 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold capitalize text-amber-800">
                            {/* Same derivation as every other service badge in the app
                                (backend/helpers/orderStatusEngine.js). The inline version below
                                is the fallback for a linked-service payload that carries only the
                                few columns getOrderDetails selects for it. */}
                            {service.orderState?.label
                              || (service.orderVisibility === "cancelled"
                                ? "Cancelled"
                                : (service.servicePlanStatus || "active").replace("_", " "))}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}

                {deleteNeedsCancelFirst ? (
                  <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4">
                    <p className="text-sm font-bold text-amber-800">Cancel this project first</p>
                    <p className="mt-1 text-sm text-amber-700">
                      Payments were received for this project. Cancel it so the money is refunded
                      and recorded, then delete the record.
                    </p>
                  </div>
                ) : null}
                {deleteScanLoading ? (
                  <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600">
                    Scanning linked records...
                  </div>
                ) : null}

                {deleteError ? (
                  <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
                    {deleteError}
                  </div>
                ) : null}

                {deleteScan && !deleteScanLoading ? (
                  <>
                    <div className="rounded-[1.5rem] border border-slate-200 bg-slate-50 p-4">
                      <div className="flex items-center justify-between gap-3">
                        <div>
                          <p className="text-sm font-semibold text-slate-900">Select every existing section</p>
                          <p className="mt-1 text-xs text-slate-500">
                            Missing sections stay disabled, present sections must be checked.
                          </p>
                        </div>
                        <span className="rounded-full bg-white px-3 py-1 text-xs font-semibold text-slate-500">
                          {deleteRequiredSections.length} active
                        </span>
                      </div>

                      <div
                        className="mt-4 space-y-2"
                        onKeyDown={(event) => {
                          if (event.key !== "ArrowDown" && event.key !== "ArrowUp" && event.key !== "Enter") return;
                          const refs = deleteCheckboxRefs.current;
                          const currentIndex = refs.findIndex((el) => el === document.activeElement);
                          if (currentIndex === -1) return;

                          const focusNext = () => {
                            const nextRef = refs[currentIndex + 1];
                            if (nextRef) {
                              nextRef.focus();
                            } else {
                              deleteSubmitButtonRef.current?.focus();
                            }
                          };

                          if (event.key === "Enter") {
                            event.preventDefault();
                            deletePendingAdvanceIndex.current = currentIndex;
                            handleToggleDeleteSection(deleteRequiredSections[currentIndex]?.key);
                            return;
                          }

                          if (event.key === "ArrowDown") {
                            event.preventDefault();
                            focusNext();
                            return;
                          }

                          if (event.key === "ArrowUp") {
                            const prevRef = refs[currentIndex - 1];
                            if (!prevRef) return;
                            event.preventDefault();
                            prevRef.focus();
                          }
                        }}
                      >
                        {(() => {
                          deleteCheckboxRefs.current = [];
                          let navigableIndex = -1;
                          return deleteChecklistSections.map((section) => {
                            const isLocked = !section.present;
                            const isChecked = isLocked ? true : Boolean(deleteSelections[section.key]);
                            if (!isLocked) navigableIndex += 1;
                            const refIndex = navigableIndex;

                            return (
                              <label
                                key={section.key}
                                className={[
                                  "flex items-center gap-3 rounded-2xl border px-4 py-3 text-sm transition",
                                  isLocked
                                    ? "cursor-not-allowed border-slate-200 bg-white text-slate-400"
                                    : "cursor-pointer border-slate-200 bg-white text-slate-700 hover:border-emerald-200 hover:bg-emerald-50/40 focus-within:border-emerald-400 focus-within:bg-emerald-50/60 focus-within:ring-2 focus-within:ring-emerald-200",
                                ].join(" ")}
                              >
                                <input
                                  type="checkbox"
                                  ref={isLocked ? null : (el) => { deleteCheckboxRefs.current[refIndex] = el; }}
                                  className="h-4 w-4 shrink-0 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                                  checked={isChecked}
                                  disabled={isLocked || Boolean(deletingOrderId)}
                                  onChange={() => handleToggleDeleteSection(section.key)}
                                />
                                <span className="min-w-0 flex-1 truncate font-semibold text-slate-900">
                                  {section.label}
                                </span>
                                <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-500">
                                  {section.count}
                                </span>
                                <span
                                  className={[
                                    "shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold",
                                    section.present ? "bg-emerald-100 text-emerald-700" : "bg-slate-100 text-slate-400",
                                  ].join(" ")}
                                >
                                  {section.present ? "Present" : "Missing"}
                                </span>
                              </label>
                            );
                          });
                        })()}
                      </div>
                    </div>
                  </>
                ) : null}
              </div>

              <div className="mt-6 flex justify-end">
                <button
                  ref={deleteSubmitButtonRef}
                  type="button"
                  onClick={handleConfirmDelete}
                  disabled={Boolean(deletingOrderId) || deleteScanLoading || !allDeleteSectionsSelected || deleteNeedsCancelFirst}
                  className="inline-flex items-center justify-center gap-2 rounded-2xl bg-rose-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-rose-700 focus:animate-pulse focus:ring-4 focus:ring-rose-300 disabled:cursor-not-allowed disabled:opacity-70"
                >
                  {deletingOrderId ? (
                    <>
                      <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                      Deleting...
                    </>
                  ) : (
                    <>
                      <Trash2 size={16} />
                      Delete selected sections
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        ) : null}

        {showCreateProjectForm ? (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 px-4 py-6">
            <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-[2rem] border border-slate-200 bg-white p-6 shadow-2xl">
              <CreateProjectForClientForm
                clientName={clientName}
                customerId={customerId}
                startRequestId={openedStartRequest}
                mode={createProjectMode}
                onCancel={() => { setShowCreateProjectForm(false); setOpenedStartRequest(""); }}
                onCreated={(created) => {
                  setShowCreateProjectForm(false); setOpenedStartRequest("");
                  setWorkspaceRefreshKey((current) => current + 1);
                  // Open what was just made: a monthly package is a plan, the rest a project.
                  if (created?.id) (created.isPlan ? handleOpenPlan : handleOpenProject)({ _id: created.id });
                }}
              />
            </div>
          </div>
        ) : null}

        {showTrashConfirm && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
            <div className="w-full max-w-md rounded-3xl bg-white shadow-2xl">
              <div className="px-6 pt-6">
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-100 text-rose-600">
                  <Trash2 size={24} />
                </div>
                <h2 className="mt-4 text-center text-lg font-bold text-slate-900">Move client to Trash?</h2>
                <p className="mt-2 text-center text-sm text-slate-600">
                  <span className="font-semibold text-slate-900">{customer?.name || "This client"}</span> will be hidden
                  and unable to log in. You can restore it from Trash within 30 days before it is permanently deleted.
                </p>
              </div>
              <div className="flex justify-center gap-3 px-6 py-6">
                <button
                  type="button"
                  onClick={() => !trashing && setShowTrashConfirm(false)}
                  disabled={trashing}
                  className="rounded-2xl border border-slate-200 px-5 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-100 disabled:opacity-60"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleTrashClient}
                  disabled={trashing}
                  className="inline-flex items-center gap-2 rounded-2xl bg-rose-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {trashing ? <Loader2 size={16} className="animate-spin" /> : <Trash2 size={16} />}
                  {trashing ? "Moving…" : "Move to Trash"}
                </button>
              </div>
            </div>
          </div>
        )}

    </>
  );
};

const formatFileSize = (bytes) => {
  const n = Number(bytes) || 0;
  if (n <= 0) return "";
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
};

const getDocKindMeta = (doc) => {
  if (doc?.kind === "proposal") {
    return { label: `Proposal v${doc.version}`, badge: "bg-amber-50 text-amber-700 border-amber-200" };
  }
  if (doc?.kind === "follow-up") {
    return { label: "Follow-up Document", badge: "bg-sky-50 text-sky-700 border-sky-200" };
  }
  if (doc?.source === "agreement") {
    return { label: "Agreement", badge: "bg-emerald-50 text-emerald-700 border-emerald-200" };
  }
  return { label: "Document", badge: "bg-slate-100 text-slate-600 border-slate-200" };
};

const ClientDocumentsPanel = ({ documents, loading, error, uploading, onUpload, formatDateTime }) => {
  const [file, setFile] = useState(null);
  const [source, setSource] = useState("agreement");
  const fileInputRef = useRef(null);

  const submit = async () => {
    if (!file) {
      toast.error("Please choose a file first");
      return;
    }
    await onUpload({ file, source });
    setFile(null);
    setSource("agreement");
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  return (
    <div className="mt-5 space-y-5">
      {/* Upload card */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5">
        <div className="flex items-center gap-2 text-slate-900">
          <Upload size={18} />
          <h3 className="text-base font-bold">Send a Document</h3>
        </div>
        <p className="mt-1 text-sm text-slate-500">
          Upload an agreement or document for this client. It appears in their Documents page even if no project is running.
        </p>
        <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.doc,.docx"
            onChange={(e) => setFile(e.target.files?.[0] || null)}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-800 outline-none file:mr-3 file:rounded-lg file:border-0 file:bg-slate-900 file:px-3 file:py-1 file:text-white focus:border-slate-400 sm:max-w-sm"
          />
          <select
            value={source}
            onChange={(e) => setSource(e.target.value)}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-800 outline-none focus:border-slate-400 sm:max-w-[10rem]"
          >
            <option value="agreement">Agreement</option>
            <option value="general">General</option>
          </select>
          <button
            type="button"
            onClick={submit}
            disabled={uploading}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60"
          >
            <Upload size={15} />
            {uploading ? "Uploading…" : "Upload"}
          </button>
        </div>
      </div>

      {/* Timeline card */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5">
        <div className="flex items-center gap-2 text-slate-900">
          <FileText size={18} />
          <h3 className="text-base font-bold">Documents Timeline</h3>
        </div>

        {loading ? (
          <p className="mt-4 text-sm text-slate-500">Loading documents…</p>
        ) : error ? (
          <p className="mt-4 text-sm text-rose-600">{error}</p>
        ) : !documents || documents.length === 0 ? (
          <p className="mt-4 text-sm text-slate-500">
            No documents yet. Any document sent while this client was a lead, and any document you upload after conversion, will appear here.
          </p>
        ) : (
          <ul className="mt-4 space-y-3">
            {documents.map((doc) => {
              const meta = getDocKindMeta(doc);
              const sizeLabel = formatFileSize(doc.size);
              return (
                <li
                  key={doc.id}
                  className="flex items-start justify-between gap-4 rounded-xl border border-slate-200 bg-slate-50/60 px-4 py-3"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`rounded-full border px-2 py-0.5 text-xs font-semibold ${meta.badge}`}>
                        {meta.label}
                      </span>
                      <span className="truncate text-sm font-semibold text-slate-800">{doc.name || "Document"}</span>
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      {formatDateTime(doc.date)}
                      {sizeLabel ? ` · ${sizeLabel}` : ""}
                    </p>
                  </div>
                  {doc.downloadLink ? (
                    <a
                      href={doc.downloadLink}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                    >
                      <Download size={14} />
                      Download
                    </a>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
};

const PaymentInvoicesPanel = ({
  loading = false,
  orders = [],
  transactions,
  invoices,
  getBadgeClassName,
  formatDateTime,
  onOpenGroup,
  onOpenOrderPayments,
  customerId,
  walletBalance = 0,
  onRecharged,
}) => {
  const activeTransactions = transactions.filter((transaction) => !transaction?.orderDeleted);
  const activeInvoices = invoices.filter((invoice) => !invoice?.orderDeleted);
  const pendingPayments = activeTransactions.filter((transaction) => transaction?.status === "pending");
  const unpaidInvoices = activeInvoices.filter((invoice) => ["unpaid", "partially_paid", "overdue"].includes(invoice?.status));
  const paidInvoices = activeInvoices.filter((invoice) => invoice?.status === "paid");
  const completedPayments = activeTransactions.filter((transaction) => transaction?.status === "completed");
  const ledgerItems = buildLedgerItems(transactions, invoices).sort(
    (left, right) => right.sortDate - left.sortDate
  );
  const allLedgerGroups = groupLedgerItemsByProject(ledgerItems);
  const activeGroups = allLedgerGroups.filter((group) => !group.items.some((item) => item.orderDeleted));
  const generalGroup = activeGroups.find((group) => group.key === "general") || null;
  const orderGroups = activeGroups.filter((group) => group.key !== "general");
  const pendingOrderGroups = orderGroups.filter((group) =>
    group.items.some((item) => item.status === "pending" || item.status === "unpaid" || item.status === "overdue")
  );
  const orderById = new Map((orders || []).map((order) => [String(order._id), order]));

  // Admin wallet recharge — instant credit (creditWalletInstant), shows up in the same ledger.
  const [showRecharge, setShowRecharge] = useState(false);
  const [rechargeAmount, setRechargeAmount] = useState("");
  const [rechargeEntry, setRechargeEntry] = useState(() => createPaymentEntry());
  const [rechargeNote, setRechargeNote] = useState("");
  const [recharging, setRecharging] = useState(false);

  const resetRecharge = () => {
    setShowRecharge(false);
    setRechargeAmount("");
    setRechargeEntry(createPaymentEntry());
    setRechargeNote("");
  };

  const handleRecharge = async () => {
    const amount = Number(rechargeAmount);
    if (!Number.isFinite(amount) || amount <= 0) {
      toast.error("Enter a valid amount");
      return;
    }
    const entryError = getPaymentEntryError(rechargeEntry);
    if (entryError) {
      toast.error(entryError);
      return;
    }
    const payment = toPaymentRequest(rechargeEntry);
    try {
      setRecharging(true);
      const response = await fetch(
        `${SummaryApi.adminRechargeWallet.url}/${customerId}/recharge-wallet`,
        {
          method: SummaryApi.adminRechargeWallet.method,
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            amount,
            paymentMethod: payment.paymentMethod,
            reference: payment.reference,
            paymentDetails: payment.paymentDetails,
            note: rechargeNote.trim(),
          }),
        }
      );
      const result = await response.json();
      if (!result.success) {
        throw new Error(result.message || "Recharge failed");
      }
      toast.success(result.message || "Wallet recharged");
      resetRecharge();
      onRecharged?.();
    } catch (error) {
      console.error("Error recharging wallet:", error);
      toast.error(error.message || "Recharge failed");
    } finally {
      setRecharging(false);
    }
  };

  return (
    <section className="space-y-5">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
        <AdminInfoPill label="Paid Payments" value={completedPayments.length} />
        <AdminInfoPill label="Pending Payments" value={pendingPayments.length} />
        <AdminInfoPill label="Unpaid Invoices" value={unpaidInvoices.length} />
        <AdminInfoPill label="Paid Invoices" value={paidInvoices.length} />
      </div>

      {/* Wallet balance + admin recharge */}
      <Surface radius="panel" size="compact" sheen className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div className="relative flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-[var(--badge-success-border)] bg-[var(--badge-success-bg)] text-[var(--badge-success-fg)]">
            <Wallet size={20} />
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">Wallet balance</p>
            <p className="text-xl font-bold text-[var(--text-primary)]">{loading ? "..." : `₹${walletBalance.toLocaleString("en-IN")}`}</p>
          </div>
        </div>
        <GlassButton
          variant="primary"
          size="md"
          onClick={() => setShowRecharge(true)}
          className="relative"
        >
          <Wallet size={16} />
          Recharge Wallet
        </GlassButton>
      </Surface>

      <div className="space-y-4">
        {pendingOrderGroups.length > 0 ? (
          <Surface radius="panel" className="overflow-hidden">
            <div className="border-b border-[var(--glass-border)] bg-[var(--glass-bg-subtle)] px-5 py-3.5">
              <h2 className="text-xs font-bold uppercase tracking-wide text-[var(--text-secondary)]">Pending Project &amp; Plan Payments ({pendingOrderGroups.length})</h2>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">Opens directly inside the project or plan for review and approval.</p>
            </div>
            <div className="divide-y divide-[var(--glass-border)]">
              {pendingOrderGroups.map((group) => {
                const matchedOrder = orderById.get(String(group.key));
                const isPlan = matchedOrder ? isPlanItem(matchedOrder) : false;
                const pendingCount = group.items.filter((item) => item.status === "pending").length;
                const unpaidCount = group.items.filter((item) => item.status === "unpaid" || item.status === "overdue").length;
                return (
                  <button
                    key={group.key}
                    type="button"
                    onClick={() => (onOpenOrderPayments && matchedOrder ? onOpenOrderPayments(group.key, isPlan) : onOpenGroup?.(group))}
                    className="flex w-full items-center justify-between gap-4 px-5 py-3.5 text-left transition hover:bg-[var(--glass-bg-hover)]"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-[var(--text-primary)]">{group.serviceName}</p>
                      <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                        {[
                          pendingCount > 0 ? `${pendingCount} awaiting approval` : null,
                          unpaidCount > 0 ? `${unpaidCount} unpaid invoice${unpaidCount === 1 ? "" : "s"}` : null,
                          `Last activity ${formatDateTime(group.items[0]?.date)}`,
                        ].filter(Boolean).join(" · ")}
                      </p>
                    </div>
                    <span className="shrink-0 text-xs font-semibold text-accent-text">Review →</span>
                  </button>
                );
              })}
            </div>
          </Surface>
        ) : null}

        <Surface radius="panel" className="overflow-hidden">
          <div className="border-b border-[var(--glass-border)] bg-[var(--glass-bg-subtle)] px-5 py-3.5">
            <h2 className="text-xs font-bold uppercase tracking-wide text-[var(--text-secondary)]">Wallet &amp; Account Ledger</h2>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              Account-level wallet recharges and general payments. Project-specific payments are managed inside each project under Projects &amp; Plans.
            </p>
          </div>
          {generalGroup ? (
            <button
              type="button"
              onClick={() => onOpenGroup?.(generalGroup)}
              className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left transition hover:bg-[var(--glass-bg-hover)]"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-[var(--text-primary)]">{generalGroup.serviceName}</p>
                <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                  {generalGroup.items.length} {generalGroup.items.length === 1 ? "record" : "records"} · Last activity {formatDateTime(generalGroup.items[0]?.date)}
                </p>
              </div>
              <span className="shrink-0 text-xs font-semibold text-accent-text">Open ledger →</span>
            </button>
          ) : (
            <div className="px-5 py-5 text-sm text-[var(--text-muted)]">
              {loading ? "Loading..." : "No general wallet transactions recorded yet."}
            </div>
          )}
        </Surface>
      </div>

      {/* Admin recharge modal */}
      {showRecharge && (
        <Modal
          open
          onClose={() => !recharging && resetRecharge()}
          title="Add money to client wallet"
          size="sm"
          footer={(
            <div className="flex gap-3">
              <GlassButton
                size="md"
                onClick={resetRecharge}
                disabled={recharging}
                className="flex-1 disabled:opacity-60"
              >
                Cancel
              </GlassButton>
              <GlassButton
                variant="primary"
                size="md"
                onClick={handleRecharge}
                disabled={recharging}
                className="flex-1 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {recharging ? "Recharging…" : "Recharge"}
              </GlassButton>
            </div>
          )}
        >
          <p className="mb-4 text-xs text-[var(--text-muted)]">Credited instantly — no approval needed. Appears in the client's wallet history.</p>
          <div className="space-y-4">
            <label className="block">
              <span className="text-sm font-semibold text-[var(--text-primary)]">Amount (₹)</span>
              <input
                type="number"
                min="1"
                value={rechargeAmount}
                onChange={(e) => setRechargeAmount(e.target.value)}
                placeholder="e.g. 500"
                className="mt-2 w-full rounded-2xl border border-[var(--glass-border)] bg-[var(--glass-bg)] px-4 py-2.5 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--glass-border-strong)]"
              />
            </label>
            {/* Wallet is not offered: a wallet cannot be recharged from itself. */}
            <PaymentMethodFields
              entry={rechargeEntry}
              onChange={setRechargeEntry}
              methods={["upi", "bank_transfer", "cheque", "cash", "bonus"]}
              disabled={recharging}
              inputClassName="mt-2 w-full rounded-2xl border border-[var(--glass-border)] bg-[var(--glass-bg)] px-4 py-2.5 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--glass-border-strong)]"
            />
            <label className="block">
              <span className="text-sm font-semibold text-[var(--text-primary)]">Note (optional)</span>
              <textarea
                value={rechargeNote}
                onChange={(e) => setRechargeNote(e.target.value)}
                rows={2}
                placeholder={rechargeEntry.method === "bonus" ? "e.g. Loyalty bonus / Goodwill credit" : "e.g. Cash collected in person"}
                className="mt-2 w-full resize-none rounded-2xl border border-[var(--glass-border)] bg-[var(--glass-bg)] px-4 py-2.5 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--glass-border-strong)]"
              />
            </label>
          </div>
        </Modal>
      )}
    </section>
  );
};

// Shows the payment/invoice history of projects whose order was hard-deleted
// (deleteOrder.js) — their transactions/invoices survive with a broken orderId reference,
// flagged orderDeleted by getAdminUserWorkspace.js. Kept out of PaymentInvoicesPanel so that
// tab stays limited to the client's current projects; this tab is the only place that history
// is still visible. Read-only — no recharge/actions here, matching what a deleted project's
// records actually support.
const DeletedProjectsPanel = ({ loading = false, transactions, invoices, formatDateTime, onOpenGroup }) => {
  const ledgerItems = buildLedgerItems(transactions, invoices);
  const deletedGroups = groupLedgerItemsByProject(ledgerItems).filter((group) =>
    group.items.some((item) => item.orderDeleted)
  );

  return (
    <section className="space-y-5">
      <div>
        <h2 className="text-xl font-bold text-slate-900">Deleted Projects</h2>
        <p className="mt-1 text-sm text-slate-500">
          Payment history for projects that were deleted. The project itself is gone; its
          payment records are kept here for reference.
        </p>
      </div>

      <div className="space-y-5">
        {deletedGroups.length === 0 ? (
          <div className="overflow-hidden rounded-[1.5rem] border border-slate-200 p-6 text-center text-slate-500">
            {loading ? "Loading..." : "No deleted projects with payment records for this client."}
          </div>
        ) : (
          deletedGroups.map((group) => {
            const latestItem = group.items[0];
            const typeLabel = group.deletedProjectType === "plan" ? "Plan" : group.deletedProjectType === "project" ? "Project" : null;
            // Every fact below is read from the snapshot written by deleteOrder.js. Records
            // deleted before that snapshot existed simply have nothing to show, so each line
            // is rendered only when its own value is present.
            const facts = [
              typeLabel,
              group.startDate ? `Purchased ${formatDate(group.startDate)}` : null,
              group.deletedProjectDeletedAt ? `Deleted ${formatDate(group.deletedProjectDeletedAt)}` : null,
              // Falls back to the last payment record's own method for pre-snapshot deletions.
              // latestItem.method is already human text (paymentLedger.js); the raw snapshot
              // field needs its own translation.
              group.deletedProjectPaymentMethod
                ? `Paid by ${getPaymentMethodText(group.deletedProjectPaymentMethod)}`
                : latestItem?.method
                ? `Paid by ${latestItem.method}`
                : null,
            ].filter(Boolean);
            return (
              <button
                key={group.key}
                type="button"
                onClick={() => onOpenGroup?.(group)}
                className="flex w-full items-center justify-between gap-4 rounded-[1.5rem] border border-slate-200 bg-white px-5 py-4 text-left transition hover:border-emerald-300 hover:bg-emerald-50/30"
              >
                <div className="min-w-0">
                  <p className="truncate text-base font-bold text-slate-900">{group.serviceName}</p>
                  <p className="mt-1 text-sm text-slate-500">{facts.join(" · ")}</p>
                </div>
                <span className="shrink-0 rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">
                  Open payments
                </span>
              </button>
            );
          })
        )}
      </div>
    </section>
  );
};

const ORDINALS = ["1st", "2nd", "3rd", "4th", "5th", "6th", "7th", "8th", "9th", "10th"];
const getOrdinal = (n) => ORDINALS[n - 1] || `${n}th`;
const getOrderReference = (value) => String(value?._id || value || "");

const getInvoiceLabel = (invoice) => {
  if (isComplimentaryInvoice(invoice)) return COMPLIMENTARY_INVOICE_LABEL;
  if (invoice?.invoiceType === "project_final") return "Final Project Invoice";
  if (invoice?.invoiceType === "service_statement") return "Service Billing Statement";
  if (invoice?.installmentNumber) return `${getOrdinal(invoice.installmentNumber)} Installment Invoice`;
  if (invoice?.invoiceType === "plan_renewal") return "Plan Renewal Invoice";
  return "Invoice";
};

const getPaymentLabel = (transaction) => {
  if (transaction?.installmentNumber) return `${getOrdinal(transaction.installmentNumber)} Installment`;
  if (transaction?.type === "renewal") return "Renewal Payment";
  if (transaction?.type === "deposit") return "Wallet Recharge";
  return "Payment";
};

// In-place payment-group subpage — same pattern as the Projects/Plans subpages
// (activeProjectId/activePlanId): no route navigation, Back is a simple state-clear via
// the onBack prop. Adapted from AdminPaymentRecordDetail.js's PaymentOrderHistory, which
// remains a standalone routed page (used by any direct link) but is no longer how this
// workspace's own Payments tab opens a project's history.
const PaymentOrderHistorySubpage = ({ customerId, orderId, onBack, embedded = false, onPaymentChanged, onOpenRecordDetail }) => {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [workspace, setWorkspace] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [actionTarget, setActionTarget] = useState(null);
  const [actionSubmitting, setActionSubmitting] = useState(false);
  const [paymentEntry, setPaymentEntry] = useState(() => createPaymentEntry());
  const [paymentNote, setPaymentNote] = useState("");
  const [rejectionReason, setRejectionReason] = useState("");
  const [finalInvoiceAction, setFinalInvoiceAction] = useState("");
  const isGeneralPayments = orderId === "general";

  const paymentResource = useResource(`${SummaryApi.adminUserWorkspace.url}?${new URLSearchParams({ customerId, orderId })}`, next => setWorkspace(next || null), { revision: reloadKey, cache: ADMIN_WORKSPACE_CACHE });
  useEffect(() => { setLoading(paymentResource.loading); setError(paymentResource.error); }, [paymentResource.loading, paymentResource.error]);

  const { order, finalInvoice, transactions, paymentGroups, serviceName, pendingRecords, initialProjectInvoiceId } = useMemo(() => {
    const allOrders = workspace?.orders || [];
    const allInvoices = workspace?.invoices || [];
    const allTransactions = workspace?.transactions || [];
    const matchesOrder = (record) => {
      const linkedOrderId = getOrderReference(record?.orderId);
      return isGeneralPayments ? !linkedOrderId : linkedOrderId === String(orderId);
    };
    const matchingInvoices = allInvoices.filter(matchesOrder).sort(
      (left, right) => new Date(right.invoiceDate || right.createdAt || 0) - new Date(left.invoiceDate || left.createdAt || 0)
    );
    const matchingTransactions = allTransactions.filter(matchesOrder).sort(
      (left, right) => new Date(right.date || right.createdAt || 0) - new Date(left.date || left.createdAt || 0)
    );
    const matchingOrder = isGeneralPayments
      ? null
      : allOrders.find((candidate) => String(candidate?._id) === String(orderId)) || null;
    const resolvedServiceName = isGeneralPayments
      ? "Wallet & General Payments"
      : getOrderDisplayName(matchingOrder || matchingInvoices[0]?.orderId || matchingTransactions[0]?.orderId, "Payment History");
    const projectFinalInvoice = matchingInvoices.find((current) => current.invoiceType === "project_final") || null;
    const serviceStatement = matchingInvoices.find((current) => current.invoiceType === "service_statement") || null;
    const paymentInvoices = matchingInvoices.filter((current) => !["project_final", "service_statement"].includes(current.invoiceType));
    const totalInvoiceValue = paymentInvoices.reduce((sum, current) => sum + Number(current.amount || 0), 0);
    const totalRecordedPayments = matchingTransactions
      .filter((current) => current.status === "completed")
      .reduce((sum, current) => sum + Number(current.amount || 0), 0);
    const totalPendingRecords = matchingInvoices.filter((current) => ["unpaid", "partially_paid", "overdue"].includes(current.status)).length
      + matchingTransactions.filter((current) => current.status === "pending").length;
    const firstPendingProjectInvoice = matchingInvoices
      .filter((current) => current.invoiceType === "project" && ["unpaid", "overdue"].includes(current.status))
      .sort((left, right) => Number(left.installmentNumber || 1) - Number(right.installmentNumber || 1))[0];

    // Combine invoice + transaction into one row per real-world payment event, same intent
    // as paymentLedger.js's buildLedgerItems() dedup (transaction.invoiceId links the two).
    // An invoice with a linked transaction shows the transaction's status/method/reference
    // (the actual payment attempt) alongside the invoice's own number/due date; an invoice
    // with no transaction yet, or a transaction with no invoice (e.g. wallet-only general
    // payment), each get their own row.
    // One invoice can be settled by SEVERAL payments — a combined wallet+UPI purchase puts a
    // completed wallet leg and a pending UPI leg on the SAME invoice. Was: a Map keyed by
    // invoiceId, which holds one transaction per invoice, so the second leg silently overwrote
    // the first and only one row ever rendered. For a ₹2,500 combined purchase that meant the
    // ₹500 wallet row showed while the ₹2,000 UPI payment — the one actually awaiting the
    // admin's approval — had no row and therefore no Review button at all. Now every linked
    // transaction is kept, so each real payment event gets its own row.
    const transactionsByInvoiceId = new Map();
    matchingTransactions.forEach((transaction) => {
      const linkedInvoiceId = getOrderReference(transaction?.invoiceId);
      if (!linkedInvoiceId) return;
      if (!transactionsByInvoiceId.has(linkedInvoiceId)) transactionsByInvoiceId.set(linkedInvoiceId, []);
      transactionsByInvoiceId.get(linkedInvoiceId).push(transaction);
    });
    const linkedTransactionIds = new Set(
      [...transactionsByInvoiceId.values()].flat().map((transaction) => String(transaction._id))
    );

    // An invoice with N linked payments becomes N rows (each showing that payment's own status,
    // method and reference against the shared invoice); an invoice with none still shows once.
    const combinedFromInvoices = paymentInvoices.flatMap((invoice) => {
      const linked = transactionsByInvoiceId.get(String(invoice._id)) || [];
      if (!linked.length) {
        return [{
          key: `invoice-${invoice._id}`,
          invoice,
          transaction: null,
          sortDate: new Date(invoice.invoiceDate || invoice.createdAt || 0).getTime(),
        }];
      }
      return linked.map((transaction) => ({
        key: `invoice-${invoice._id}-txn-${transaction._id}`,
        invoice,
        transaction,
        sortDate: new Date(transaction.date || transaction.createdAt || invoice.invoiceDate || 0).getTime(),
      }));
    });
    const combinedFromUnlinkedTransactions = matchingTransactions
      .filter((transaction) => !linkedTransactionIds.has(String(transaction._id)) && !getOrderReference(transaction?.invoiceId))
      .map((transaction) => ({
        key: `transaction-${transaction._id}`,
        invoice: null,
        transaction,
        sortDate: new Date(transaction.date || transaction.createdAt || 0).getTime(),
      }));
    const combinedRecords = [...combinedFromInvoices, ...combinedFromUnlinkedTransactions].sort(
      (left, right) => right.sortDate - left.sortDate
    );

    // One installment invoice can be settled by several payments (e.g. part wallet, part UPI —
    // see the comment above transactionsByInvoiceId). combinedRecords already gives each leg its
    // own row so nothing about approvals/downloads changes; this only decides how those rows are
    // grouped on screen, so two "3rd Installment" cards don't sit side by side with no way to
    // tell they are the same bill split across two payments.
    const paymentGroups = [];
    const groupByInvoiceId = new Map();
    combinedRecords.forEach((record) => {
      const invoiceId = record.invoice ? String(record.invoice._id) : null;
      if (invoiceId && groupByInvoiceId.has(invoiceId)) {
        const group = groupByInvoiceId.get(invoiceId);
        group.records.push(record);
        group.sortDate = Math.max(group.sortDate, record.sortDate);
        return;
      }
      const group = { key: invoiceId ? `group-${invoiceId}` : record.key, invoice: record.invoice, records: [record], sortDate: record.sortDate };
      if (invoiceId) groupByInvoiceId.set(invoiceId, group);
      paymentGroups.push(group);
    });
    paymentGroups.sort((left, right) => right.sortDate - left.sortDate);

    return {
      order: matchingOrder,
      invoices: paymentInvoices,
      finalInvoice: projectFinalInvoice || serviceStatement,
      transactions: matchingTransactions,
      combinedRecords,
      paymentGroups,
      serviceName: resolvedServiceName,
      invoiceValue: totalInvoiceValue,
      recordedPayments: totalRecordedPayments,
      pendingRecords: totalPendingRecords,
      initialProjectInvoiceId: firstPendingProjectInvoice?._id || null,
    };
  }, [isGeneralPayments, orderId, workspace]);

  // File names are built from the project/plan name, never the invoice number — a number
  // means nothing to a person browsing their downloads folder.
  const invoiceFileName = (label) => `${(serviceName || "Invoice").replace(/[^\w\s-]/g, "").trim()} - ${label}.pdf`;

  const handleFinalInvoiceDownload = async () => {
    if (!finalInvoice || finalInvoiceAction) return;
    try {
      setFinalInvoiceAction("download");
      // One document endpoint for every invoice type — the backend decides the layout from the
      // invoice's own type, so the admin and the customer download the identical PDF.
      await downloadAuthenticatedFile(
        `${SummaryApi.invoices.downloadDocument.url}/${finalInvoice._id}/download`,
        invoiceFileName("Summary"),
      );
      toast.success("Final invoice download started");
    } catch (error) {
      toast.error(error.message || "Failed to download final invoice");
    } finally {
      setFinalInvoiceAction("");
    }
  };

  const handleFinalInvoiceView = () => {
    if (!finalInvoice || finalInvoiceAction) return;
    window.open(`${SummaryApi.invoices.viewDocument.url}/${finalInvoice._id}/view`, "_blank", "noopener,noreferrer");
  };

  const handleFinalInvoiceNativeShare = async () => {
    if (!finalInvoice || finalInvoiceAction) return;
    if (!navigator.share || !navigator.canShare) {
      toast.error("Native PDF sharing is not supported on this browser. Use Download instead.");
      return;
    }
    try {
      setFinalInvoiceAction("nativeShare");
      const response = await fetch(`${SummaryApi.invoices.downloadDocument.url}/${finalInvoice._id}/download`, { credentials: "include" });
      if (!response.ok) throw new Error((await response.json().catch(() => ({}))).message || "Failed to prepare final invoice");
      const file = new File([await response.blob()], invoiceFileName("Summary"), { type: "application/pdf" });
      if (!navigator.canShare({ files: [file] })) throw new Error("Native PDF sharing is not supported on this device");
      await navigator.share({ title: serviceName || "Invoice", files: [file] });
    } catch (error) {
      if (error.name !== "AbortError") toast.error(error.message || "Failed to share final invoice");
    } finally {
      setFinalInvoiceAction("");
    }
  };

  // Per-record (regular, non-final) invoice download — same download-invoice endpoint
  // AdminPaymentRecordDetail.js's single-record page uses, now called directly from a row
  // here instead of requiring a navigate-away.
  const [invoiceRowAction, setInvoiceRowAction] = useState(null);

  const handleInvoiceDownload = async (invoice) => {
    if (!invoice?._id || invoiceRowAction) return;
    try {
      setInvoiceRowAction(`download-${invoice._id}`);
      await downloadAuthenticatedFile(
        `${SummaryApi.adminPaymentRecord.url}/${customerId}/payment-records/invoice/${invoice._id}/download-invoice`,
        invoiceFileName(getInvoiceLabel(invoice)),
      );
      toast.success("Invoice download started");
    } catch (error) {
      toast.error(error.message || "Failed to download invoice");
    } finally {
      setInvoiceRowAction(null);
    }
  };

  const [actionPaymentDate, setActionPaymentDate] = useState("");
  const [actionAdvanceAmount, setActionAdvanceAmount] = useState("");
  const [actionInstallmentCount, setActionInstallmentCount] = useState("2");

  const openAction = (type, record) => {
    setActionTarget({ type, record });
    setPaymentEntry(createPaymentEntry(
      record?.paymentMethod || "upi",
      record?.transactionReference || record?.upiTransactionId || ""
    ));
    setPaymentNote("");
    setRejectionReason("");
    setActionPaymentDate("");
    setActionInstallmentCount("2");
    setActionAdvanceAmount(type === "projectApproval" && orderMinAdvance != null ? String(orderMinAdvance) : "");
  };

  const closeAction = () => {
    if (!actionSubmitting) setActionTarget(null);
  };

  const completeAction = async (decision) => {
    if (!actionTarget || actionSubmitting) return;
    const { type, record } = actionTarget;

    if (["transaction", "projectApproval"].includes(type) && decision === "reject" && !rejectionReason.trim()) {
      toast.error("Rejection reason is required");
      return;
    }

    // Recording a payment (plan invoice, or a project approval) needs that method's own details.
    const recordsPayment = type !== "transaction" && decision !== "reject";
    const entryError = recordsPayment ? getPaymentEntryError(paymentEntry) : "";
    if (entryError) {
      toast.error(entryError);
      return;
    }
    const payment = toPaymentRequest(paymentEntry);
    const paymentDateIso = recordsPayment && actionPaymentDate
      ? (() => {
          const parsed = new Date(actionPaymentDate);
          if (!Number.isFinite(parsed.getTime()) || parsed.getTime() > Date.now() + 60000) {
            toast.error("Payment date cannot be in the future.");
            return null;
          }
          return parsed.toISOString();
        })()
      : undefined;
    if (recordsPayment && actionPaymentDate && paymentDateIso === null) return;
    const advanceCheck =
      type === "projectApproval" && decision === "record" && orderMinAdvance != null
        ? parseAndValidateAdvanceInput(actionAdvanceAmount, orderMinAdvance, totalAmount)
        : { amount: undefined, error: "" };
    if (advanceCheck.error) {
      toast.error(advanceCheck.error);
      return;
    }

    try {
      setActionSubmitting(true);
      let response;

      if (type === "transaction") {
        response = await fetch(
          decision === "approve" ? SummaryApi.wallet.approveTransaction.url : SummaryApi.wallet.rejectTransaction.url,
          {
            method: decision === "approve" ? SummaryApi.wallet.approveTransaction.method : SummaryApi.wallet.rejectTransaction.method,
            credentials: "include",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(
              decision === "approve"
                ? { transactionId: record.transactionId }
                : { transactionId: record.transactionId, rejectionReason: rejectionReason.trim() }
            ),
          }
        );
      } else if (type === "planInvoice") {
        response = await fetch(`${SummaryApi.invoices.markInvoiceAsPaid.url}/${record._id}/mark-paid`, {
          method: SummaryApi.invoices.markInvoiceAsPaid.method,
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            paymentMethod: payment.paymentMethod,
            transactionReference: payment.reference,
            paymentDetails: payment.paymentDetails,
            internalNote: paymentNote.trim(),
            ...(paymentDateIso ? { paymentDate: paymentDateIso } : {}),
          }),
        });
      } else if (type === "projectInstallment") {
        response = await fetch(`${SummaryApi.recordProjectInstallment.url}/${order._id}/record-installment`, {
          method: SummaryApi.recordProjectInstallment.method,
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            paymentMethod: payment.paymentMethod,
            transactionReference: payment.reference,
            paymentDetails: payment.paymentDetails,
            notes: paymentNote.trim(),
            installmentNumber: record?.installmentNumber,
            ...(paymentDateIso ? { paymentDate: paymentDateIso } : {}),
          }),
        });
      } else {
        response = await fetch(`${SummaryApi.approveProjectOrder.url}/${order._id}/approval`, {
          method: SummaryApi.approveProjectOrder.method,
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(
            decision === "record"
              ? {
                  mode: "approve_with_payment",
                  paymentMethod: payment.paymentMethod,
                  transactionReference: payment.reference,
                  paymentDetails: payment.paymentDetails,
                  notes: paymentNote.trim(),
                  ...(paymentDateIso ? { paymentDate: paymentDateIso } : {}),
                  ...(advanceCheck.amount !== undefined
                    ? { advanceAmount: advanceCheck.amount, installmentCount: Number(actionInstallmentCount) }
                    : {}),
                }
              : { mode: "reject", rejectionReason: rejectionReason.trim() }
          ),
        });
      }

      const result = await response.json();
      if (!result.success) throw new Error(result.message || "Payment action failed");

      toast.success(result.message || "Payment record updated");
      setActionTarget(null);
      setReloadKey((current) => current + 1);
      onPaymentChanged?.();
    } catch (actionError) {
      console.error("Error updating payment record:", actionError);
      toast.error(actionError.message || "Payment action failed");
    } finally {
      setActionSubmitting(false);
    }
  };

  const totalAmount = Number(order?.totalAmount ?? order?.price ?? 0);
  const paidAmount = Number(order?.paidAmount ?? 0);
  const remainingAmount = Math.max(0, totalAmount - paidAmount);
  const orderMinAdvance = resolveOrderMinimumAdvance(order, totalAmount);
  const installmentProgress = order?.isPartialPayment && Array.isArray(order?.installments)
    ? `Installment ${order?.currentInstallment || 1} of ${order.installments.length}`
    : null;
  const nextUnpaidInstallment = order?.isWebsiteProject
    && !order?.isServicePlan
    && order?.orderVisibility === "approved"
    && order?.isPartialPayment
    && !order?.paymentComplete
    && Array.isArray(order?.installments)
    && !transactions.some((txn) => txn.status === "pending")
    ? order.installments.find((inst) => !inst.paid && Number(inst.installmentNumber) === Number(order.currentInstallment || 1))
      || order.installments.find((inst) => !inst.paid)
    : null;
  const openProjectBalance = !nextUnpaidInstallment
    && order?.isWebsiteProject
    && !order?.isServicePlan
    && order?.orderVisibility === "approved"
    && !order?.isPartialPayment
    && !order?.paymentComplete
    && remainingAmount > 0
    && !transactions.some((txn) => txn.status === "pending")
    ? remainingAmount
    : 0;

  const renderPaymentRecordsList = () => (
    paymentGroups.length === 0 ? (
      <p className="px-5 py-5 text-sm text-slate-500">No payment records found yet.</p>
    ) : (
      <div className={embedded ? "divide-y divide-slate-200" : "mt-4 space-y-3"}>
        {paymentGroups.map((group) => {
          const renderLeg = ({ key, invoice, transaction }, { compact } = {}) => {
            const isRecurringPlanInvoice = invoice && invoice.invoiceType !== "project";
            const canRecordPlanInvoice = invoice && isRecurringPlanInvoice && ["unpaid", "partially_paid", "overdue"].includes(invoice.status) && Number(invoice.amount || 0) > Number(invoice.amountPaid || 0);
            const canResolvePendingProject = invoice
              && invoice.invoiceType === "project"
              && order?.orderVisibility === "pending-approval"
              && transactions.length === 0
              && String(invoice._id) === String(initialProjectInvoiceId);
            const canReviewTransaction = transaction && transaction.status === "pending";

            const displayLabel = invoice ? getInvoiceLabel(invoice) : getPaymentLabel(transaction);
            const displayStatus = getLedgerStatusLabel(transaction?.status || invoice?.status);
            const displayAmount = transaction?.amount ?? invoice?.amount ?? 0;
            const isBusyDownload = invoiceRowAction === `download-${invoice?._id}`;
            const detailTarget = transaction?._id
              ? { type: "transaction", id: transaction._id }
              : invoice?._id
              ? { type: "invoice", id: invoice._id }
              : null;
            const clickable = Boolean(embedded && onOpenRecordDetail && detailTarget);

            if (embedded) {
              return (
                <div
                  key={key}
                  onClick={clickable ? () => onOpenRecordDetail(detailTarget.type, detailTarget.id) : undefined}
                  role={clickable ? "button" : undefined}
                  tabIndex={clickable ? 0 : undefined}
                  onKeyDown={clickable ? (event) => {
                    if (event.target !== event.currentTarget) return;
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      onOpenRecordDetail(detailTarget.type, detailTarget.id);
                    }
                  } : undefined}
                  className={[
                    compact ? "border-t border-slate-100 py-3 pl-4" : "px-5 py-3.5",
                    clickable ? "cursor-pointer transition hover:bg-slate-50/80" : "",
                  ].join(" ")}
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-semibold text-slate-900">
                          {compact ? getPaymentMethodText(transaction?.paymentMethod) : displayLabel}
                        </p>
                        <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${getBadgeClassName(displayStatus)}`}>
                          {displayStatus}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {!compact && invoice ? `Due ${formatDateTime(invoice.dueDate)}` : null}
                        {!compact && invoice && transaction ? " · " : null}
                        {transaction ? `${compact ? "" : `${getPaymentMethodText(transaction.paymentMethod)} · `}${formatDateTime(transaction.date || transaction.createdAt)}` : null}
                      </p>
                      {transaction?.rejectionReason ? <p className="mt-1 text-xs text-rose-700">Reason: {transaction.rejectionReason}</p> : null}
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-2.5">
                      <p className="text-sm font-bold text-slate-900">
                        {!transaction && isFreeInvoice(invoice) ? "FREE" : formatCurrency(displayAmount)}
                      </p>

                      {canReviewTransaction ? (
                        <button type="button" onClick={(event) => { event.stopPropagation(); openAction("transaction", transaction); }} className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-slate-800">
                          Review Payment
                        </button>
                      ) : canRecordPlanInvoice ? (
                        <button type="button" onClick={(event) => { event.stopPropagation(); openAction("planInvoice", invoice); }} className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-700">
                          Record Payment
                        </button>
                      ) : canResolvePendingProject ? (
                        <button type="button" onClick={(event) => { event.stopPropagation(); openAction("projectApproval", invoice); }} className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-700">
                          Record Initial Payment
                        </button>
                      ) : null}

                      {!compact && invoice?.invoiceNumber && invoice.invoiceType !== "project" ? (
                        <button type="button" onClick={(event) => { event.stopPropagation(); handleInvoiceDownload(invoice); }} disabled={Boolean(invoiceRowAction)} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60">
                          <Download size={12} />
                          {isBusyDownload ? "…" : "PDF"}
                        </button>
                      ) : null}

                      {clickable ? (
                        <span className="text-xs font-medium text-slate-400">Details →</span>
                      ) : null}
                    </div>
                  </div>
                </div>
              );
            }

            return (
              <div key={key} className={compact ? "border-t border-slate-100 pt-3" : "rounded-2xl border border-slate-200 p-4"}>
                <div className="flex items-center justify-between gap-2">
                  <p className="font-semibold text-slate-900">{compact ? getPaymentMethodText(transaction?.paymentMethod) : displayLabel}</p>
                  <span className={`rounded-full px-3 py-1 text-xs font-semibold ${getBadgeClassName(displayStatus)}`}>{displayStatus}</span>
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  {!compact && invoice ? `Due ${formatDateTime(invoice.dueDate)} · Issued ${formatDateTime(invoice.invoiceDate)}` : null}
                  {!compact && invoice && transaction ? " · " : null}
                  {transaction ? `${compact ? "" : `${getPaymentMethodText(transaction.paymentMethod)} · `}${formatDateTime(transaction.date || transaction.createdAt)}` : null}
                </p>
                {transaction?.rejectionReason ? <p className="mt-1 text-xs text-rose-700">Reason: {transaction.rejectionReason}</p> : null}

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                  <p className="text-base font-bold text-slate-900">{!transaction && isFreeInvoice(invoice) ? "FREE" : formatCurrency(displayAmount)}</p>
                  <div className="flex flex-wrap justify-end gap-2">
                    {canReviewTransaction ? (
                      <button type="button" onClick={() => openAction("transaction", transaction)} className="rounded-xl bg-slate-900 px-3 py-2 text-xs font-semibold text-white transition hover:bg-slate-800">Review Payment</button>
                    ) : canRecordPlanInvoice ? (
                      <button type="button" onClick={() => openAction("planInvoice", invoice)} className="rounded-xl bg-emerald-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-emerald-700">Review & Record Payment</button>
                    ) : canResolvePendingProject ? (
                      <button type="button" onClick={() => openAction("projectApproval", invoice)} className="rounded-xl bg-emerald-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-emerald-700">Review Initial Payment</button>
                    ) : null}

                    {!compact && invoice?.invoiceNumber && invoice.invoiceType !== "project" ? (
                      <button type="button" onClick={() => handleInvoiceDownload(invoice)} disabled={Boolean(invoiceRowAction)} className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 disabled:opacity-60"><Download size={13} />{isBusyDownload ? "Preparing..." : "Download"}</button>
                    ) : null}
                  </div>
                </div>
              </div>
            );
          };

          if (group.records.length === 1) return renderLeg(group.records[0]);

          const groupTotal = group.records.reduce((sum, record) => sum + Number(record.transaction?.amount ?? record.invoice?.amount ?? 0), 0);
          const groupLabel = getInvoiceLabel(group.invoice);
          const groupIsBusyDownload = invoiceRowAction === `download-${group.invoice._id}`;
          return (
            <div key={group.key} className={embedded ? "px-5 py-3.5" : "rounded-2xl border border-slate-200 p-4"}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold text-slate-900">{groupLabel}</p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Due {formatDateTime(group.invoice.dueDate)} · paid in {group.records.length} parts
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <p className="text-sm font-bold text-slate-900">{formatCurrency(groupTotal)}</p>
                  {group.invoice.invoiceNumber && group.invoice.invoiceType !== "project" ? (
                    <button type="button" onClick={() => handleInvoiceDownload(group.invoice)} disabled={Boolean(invoiceRowAction)} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 disabled:opacity-60">
                      <Download size={12} />
                      {groupIsBusyDownload ? "…" : "PDF"}
                    </button>
                  ) : null}
                </div>
              </div>
              <div className="mt-2 space-y-1">
                {group.records.map((record) => renderLeg(record, { compact: true }))}
              </div>
            </div>
          );
        })}
      </div>
    )
  );

  return (
    <section className="space-y-4">
      {!embedded && onBack ? (
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
        >
          <ArrowLeft size={16} />
          Back
        </button>
      ) : null}

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-5 text-center text-sm text-slate-500">Loading payment history...</div>
      ) : error ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">{error}</div>
      ) : embedded ? (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5">
            <div>
              <h3 className="text-base font-bold text-slate-900">Payments</h3>
              <p className="mt-0.5 text-xs text-slate-600">
                Total <strong className="text-slate-900">{formatCurrency(totalAmount)}</strong>
                {" · "}Paid <strong className="text-emerald-700">{formatCurrency(paidAmount)}</strong>
                {" · "}Remaining <strong className={remainingAmount > 0 ? "text-amber-700" : "text-slate-700"}>{formatCurrency(remainingAmount)}</strong>
                {installmentProgress ? ` · ${installmentProgress}` : ""}
              </p>
            </div>
            {nextUnpaidInstallment ? (
              <button
                type="button"
                onClick={() => openAction("projectInstallment", {
                  installmentNumber: nextUnpaidInstallment.installmentNumber,
                  amount: nextUnpaidInstallment.amount,
                  label: `Installment ${nextUnpaidInstallment.installmentNumber} of ${order.installments.length}`,
                })}
                className="rounded-xl bg-[var(--nav-active-bg)] px-3.5 py-2 text-xs font-semibold text-[var(--nav-active-fg)] shadow-[var(--nav-active-shadow)] transition hover:opacity-90"
              >
                Record Installment #{nextUnpaidInstallment.installmentNumber} ({formatCurrency(nextUnpaidInstallment.amount)})
              </button>
            ) : openProjectBalance > 0 ? (
              <button
                type="button"
                onClick={() => openAction("projectInstallment", {
                  installmentNumber: null,
                  amount: openProjectBalance,
                  label: "Remaining project balance",
                })}
                className="rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-emerald-700"
              >
                Record Payment ({formatCurrency(openProjectBalance)})
              </button>
            ) : null}
            {finalInvoice ? (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="mr-1 text-xs font-medium text-[var(--text-secondary)]">Summary PDF:</span>
                <button type="button" onClick={handleFinalInvoiceView} disabled={Boolean(finalInvoiceAction)} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"><Eye size={12} />View</button>
                <button type="button" onClick={handleFinalInvoiceDownload} disabled={Boolean(finalInvoiceAction)} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"><Download size={12} />{finalInvoiceAction === "download" ? "…" : "Download"}</button>
                <button type="button" onClick={handleFinalInvoiceNativeShare} disabled={Boolean(finalInvoiceAction)} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"><Share2 size={12} />{finalInvoiceAction === "nativeShare" ? "…" : "Share"}</button>
              </div>
            ) : null}
          </div>
          {renderPaymentRecordsList()}
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="grid grid-cols-1 lg:grid-cols-2">
            <div className="overflow-x-auto border-b border-slate-200 lg:border-b-0 lg:border-r">
              <div className="p-5 sm:p-6">
                <p className="text-xs font-bold uppercase tracking-[0.16em] text-slate-500">Project / Plan Payment History</p>
                <h1 className="mt-2 text-2xl font-bold text-slate-900">{serviceName}</h1>
                <p className="mt-2 text-sm text-slate-500">All invoices and payment requests linked to this {isGeneralPayments ? "customer account" : "project or plan"}.</p>
              </div>
              <table className="w-full min-w-[420px] border-collapse border-t border-slate-200 text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                    <th className="px-5 py-3 sm:px-6">Description</th>
                    <th className="px-5 py-3 sm:px-6">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {!isGeneralPayments && order ? (
                    <tr>
                      <td className="px-5 py-3 font-semibold text-slate-900 sm:px-6">Category</td>
                      <td className="px-5 py-3 text-slate-600 sm:px-6">{getCategoryLabel(order)}</td>
                    </tr>
                  ) : null}
                  {!isGeneralPayments && order ? (
                    <tr>
                      <td className="px-5 py-3 font-semibold text-slate-900 sm:px-6">Started</td>
                      <td className="px-5 py-3 text-slate-600 sm:px-6">{formatDateTime(order.createdAt)}</td>
                    </tr>
                  ) : null}
                  <tr>
                    <td className="px-5 py-3 font-semibold text-slate-900 sm:px-6">Total amount</td>
                    <td className="px-5 py-3 text-slate-600 sm:px-6">{formatCurrency(totalAmount)}</td>
                  </tr>
                  <tr>
                    <td className="px-5 py-3 font-semibold text-slate-900 sm:px-6">Paid</td>
                    <td className="px-5 py-3 text-slate-600 sm:px-6">{formatCurrency(paidAmount)}</td>
                  </tr>
                  <tr>
                    <td className="px-5 py-3 font-semibold text-slate-900 sm:px-6">Remaining</td>
                    <td className="px-5 py-3 text-slate-600 sm:px-6">{formatCurrency(remainingAmount)}</td>
                  </tr>
                  <tr>
                    <td className="px-5 py-3 font-semibold text-slate-900 sm:px-6">How they pay</td>
                    <td className="px-5 py-3 text-slate-600 sm:px-6">{order?.isPartialPayment ? "In parts" : "In full"}</td>
                  </tr>
                  {installmentProgress ? (
                    <tr>
                      <td className="px-5 py-3 font-semibold text-slate-900 sm:px-6">Parts paid so far</td>
                      <td className="px-5 py-3 text-slate-600 sm:px-6">{installmentProgress}</td>
                    </tr>
                  ) : null}
                  <tr>
                    <td className="px-5 py-3 font-semibold text-slate-900 sm:px-6">Still pending</td>
                    <td className="px-5 py-3 text-slate-600 sm:px-6">{pendingRecords}</td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div className="p-5 sm:p-6">
              {nextUnpaidInstallment ? (
              <button
                type="button"
                onClick={() => openAction("projectInstallment", {
                  installmentNumber: nextUnpaidInstallment.installmentNumber,
                  amount: nextUnpaidInstallment.amount,
                  label: `Installment ${nextUnpaidInstallment.installmentNumber} of ${order.installments.length}`,
                })}
                className="rounded-xl bg-[var(--nav-active-bg)] px-3.5 py-2 text-xs font-semibold text-[var(--nav-active-fg)] shadow-[var(--nav-active-shadow)] transition hover:opacity-90"
              >
                Record Installment #{nextUnpaidInstallment.installmentNumber} ({formatCurrency(nextUnpaidInstallment.amount)})
              </button>
            ) : openProjectBalance > 0 ? (
              <button
                type="button"
                onClick={() => openAction("projectInstallment", {
                  installmentNumber: null,
                  amount: openProjectBalance,
                  label: "Remaining project balance",
                })}
                className="rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-emerald-700"
              >
                Record Payment ({formatCurrency(openProjectBalance)})
              </button>
            ) : null}
            {finalInvoice ? (
                <>
                  <h2 className="text-sm font-bold uppercase tracking-wide text-[var(--text-secondary)]">Summary</h2>
                  <div className="mt-4 rounded-2xl border border-emerald-200 bg-emerald-50/40 p-4">
                    <p className="text-xs font-bold uppercase tracking-[0.16em] text-emerald-700">{finalInvoice.invoiceType === "service_statement" ? "Total for this plan" : "Total for this project"}</p>
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <p className="text-base font-bold text-slate-900">{isFreeInvoice(finalInvoice) ? "FREE" : formatCurrency(finalInvoice.amount)}</p>
                      <span className={`rounded-full px-3 py-1 text-xs font-semibold ${getBadgeClassName(getLedgerStatusLabel(finalInvoice.status))}`}>{getLedgerStatusLabel(finalInvoice.status)}</span>
                    </div>
                    <p className="mt-2 text-xs font-semibold text-emerald-700">
                      {Number(finalInvoice.amount || 0) - Number(finalInvoice.amountPaid || 0) > 0
                        ? `${formatCurrency(Number(finalInvoice.amount || 0) - Number(finalInvoice.amountPaid || 0))} still to come`
                        : "Fully paid"}
                    </p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button type="button" onClick={handleFinalInvoiceView} disabled={Boolean(finalInvoiceAction)} className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 disabled:opacity-60"><Eye size={13} />View</button>
                      <button type="button" onClick={handleFinalInvoiceDownload} disabled={Boolean(finalInvoiceAction)} className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 disabled:opacity-60"><Download size={13} />{finalInvoiceAction === "download" ? "Preparing..." : "Download"}</button>
                      <button type="button" onClick={handleFinalInvoiceNativeShare} disabled={Boolean(finalInvoiceAction)} className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 disabled:opacity-60"><Share2 size={13} />{finalInvoiceAction === "nativeShare" ? "Preparing..." : "Share"}</button>
                    </div>
                  </div>
                </>
              ) : null}

              <div className={`flex items-center justify-between gap-3 ${finalInvoice ? "mt-6" : ""}`}>
                <h2 className="text-sm font-bold uppercase tracking-wide text-slate-500">Payments</h2>
              </div>

              {renderPaymentRecordsList()}
            </div>
          </div>
        </div>
      )}

      {actionTarget ? (
            <div className="fixed inset-0 z-[70] flex items-end bg-slate-950/45 p-3 backdrop-blur-sm sm:items-center sm:justify-center sm:p-4" onClick={closeAction}>
              <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-[2rem] border border-[var(--glass-border)] bg-[var(--menu-bg)] p-5 text-[var(--text-primary)] shadow-2xl backdrop-blur-xl sm:p-6" onClick={(event) => event.stopPropagation()}>
                <p className="text-xs font-bold uppercase tracking-[0.16em] text-accent-text">Payment review</p>
                <h2 className="mt-2 text-xl font-bold text-[var(--text-primary)]">
                  {actionTarget.type === "transaction"
                    ? "Review submitted payment"
                    : actionTarget.type === "planInvoice"
                    ? "Record plan invoice payment"
                    : actionTarget.type === "projectInstallment"
                    ? `Record ${actionTarget.record.label || `Installment #${actionTarget.record.installmentNumber}`}`
                    : "Review initial project payment"}
                </h2>
                <p className="mt-2 text-sm text-slate-500">
                  {actionTarget.type === "transaction"
                    ? `${formatCurrency(actionTarget.record.amount)} submitted via ${getPaymentMethodText(actionTarget.record.paymentMethod)}. Verify the reference before accepting.`
                    : actionTarget.type === "projectInstallment"
                    ? `${formatCurrency(actionTarget.record.amount)} · ${actionTarget.record.label || `Installment #${actionTarget.record.installmentNumber}`}`
                    : `${formatCurrency(Math.max(0, Number(actionTarget.record.amount || 0) - Number(actionTarget.record.amountPaid || 0)))} · ${getInvoiceLabel(actionTarget.record)}`}
                </p>

                {actionTarget.type !== "transaction" ? (
                  <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
                    {actionTarget.type === "projectApproval" && orderMinAdvance != null ? (
                      <AdvancePaymentFields
                        idPrefix="action-approval"
                        minAdvance={orderMinAdvance}
                        totalAmount={totalAmount}
                        advanceAmount={actionAdvanceAmount}
                        onAdvanceAmountChange={setActionAdvanceAmount}
                        installmentCount={actionInstallmentCount}
                        onInstallmentCountChange={setActionInstallmentCount}
                        disabled={actionSubmitting}
                      />
                    ) : null}
                    <PaymentMethodFields
                      entry={paymentEntry}
                      onChange={setPaymentEntry}
                      disabled={actionSubmitting}
                      fieldClassName=""
                    />
                    <div className="sm:col-span-2">
                      <span className="block text-sm font-semibold text-slate-700">Payment date <span className="font-normal text-slate-400">(optional — leave empty for now)</span></span>
                      <IstDateTimePicker
                        className="mt-2"
                        value={actionPaymentDate}
                        onChange={({ iso }) => setActionPaymentDate(iso)}
                        defaultTime="now"
                        maxDate="today"
                        disabled={actionSubmitting}
                        theme="light"
                        allowClear
                        dateAriaLabel="Payment date"
                        timeAriaLabel="Payment time (IST)"
                      />
                    </div>
                    <label className="sm:col-span-2">
                      <span className="text-sm font-semibold text-slate-700">Internal note</span>
                      <textarea value={paymentNote} onChange={(event) => setPaymentNote(event.target.value)} disabled={actionSubmitting} rows={3} placeholder="Optional internal verification note" className="mt-2 w-full resize-none rounded-xl border border-slate-200 px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-emerald-400" />
                    </label>
                  </div>
                ) : null}

                {(actionTarget.type === "transaction" || actionTarget.type === "projectApproval") ? (
                  <RejectionReasonPicker
                    className="mt-5"
                    label="Rejection reason"
                    value={rejectionReason}
                    onChange={setRejectionReason}
                    disabled={actionSubmitting}
                    placeholder="Required only when rejecting"
                  />
                ) : null}

                <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
                  <button type="button" onClick={closeAction} disabled={actionSubmitting} className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-60">Cancel</button>
                  {(actionTarget.type === "transaction" || actionTarget.type === "projectApproval") ? (
                    <button type="button" onClick={() => completeAction("reject")} disabled={actionSubmitting || !rejectionReason.trim()} className="rounded-xl border border-rose-200 px-4 py-2.5 text-sm font-semibold text-rose-700 transition hover:bg-rose-50 disabled:opacity-60">{actionSubmitting ? "Saving..." : "Reject"}</button>
                  ) : null}
                  <button type="button" onClick={() => completeAction(actionTarget.type === "transaction" ? "approve" : actionTarget.type === "planInvoice" ? "record" : "record")} disabled={actionSubmitting} className="rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-60">
                    {actionSubmitting ? "Saving..." : actionTarget.type === "transaction" ? "Accept Payment" : actionTarget.type === "planInvoice" ? "Record Payment" : "Record Payment & Approve"}
                  </button>
                </div>
              </div>
            </div>
      ) : null}
    </section>
  );
};

const CompactWorkspaceCard = ({ title, subtitle, items, emptyText, onRowClick, onDelete, onCancel, onSwitch, deletingOrderId, cancellingOrderId, renderMeta, renderRight, headerAction, toolbar }) => {
  return (
    <div>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-bold text-[var(--text-primary)]">{title}</h2>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">{subtitle}</p>
        </div>
        {headerAction ? <div className="shrink-0">{headerAction}</div> : null}
      </div>
      {/* Optional row under the heading, e.g. the Projects & Plans type filter and sort. */}
      {toolbar ? <div className="mt-4">{toolbar}</div> : null}

      <div className="mt-5">
        <AdminWorkspaceList
          columns={[
            { label: "Item", className: "col-span-12 lg:col-span-5" },
            { label: "Details", className: "col-span-12 lg:col-span-4" },
            { label: "Status", className: "col-span-6 lg:col-span-2" },
            { label: "Action", className: "col-span-6 text-right lg:col-span-1" },
          ]}
          loading={false}
          emptyText={emptyText}
          items={items}
          renderRow={(item, index) => (
            <CompactWorkspaceRow
              key={item._id}
              tabIndex={0}
              item={item}
              index={index}
              onRowClick={onRowClick}
              onDelete={onDelete}
              onCancel={onCancel}
              onSwitch={onSwitch}
              deletingOrderId={deletingOrderId}
              cancellingOrderId={cancellingOrderId}
              renderMeta={renderMeta}
              renderRight={renderRight}
            />
          )}
        />
      </div>
    </div>
  );
};

// Forwards its ref to the root div — AdminWorkspaceList clones this element to attach the ref
// it uses for row-to-row ArrowUp/ArrowDown navigation, so a plain (non-forwardRef) component
// here would silently drop that ref and break the list's existing keyboard navigation.
const CompactWorkspaceRow = React.forwardRef(
  ({ item, index, onRowClick, onDelete, onCancel, onSwitch, deletingOrderId, cancellingOrderId, renderMeta, renderRight, tabIndex = 0 }, ref) => {
    return (
      <div
        ref={ref}
        role="button"
        // Comes from the `tabIndex={0}` the caller puts on this component: AdminWorkspaceList
        // reads `row.props.tabIndex` to decide whether a row is a navigation target, so the prop
        // has to actually reach the element it claims to describe. Previously it was dropped
        // here and the root div hardcoded its own 0 — the check passed on a prop that had no
        // effect, which is exactly the kind of mismatch that makes focus land inconsistently.
        tabIndex={tabIndex}
        onClick={() => onRowClick?.(item)}
        onKeyDown={(event) => {
          // Only act on keys pressed on the row itself. A keydown on one of the row's own
          // buttons (Cancel/Delete) bubbles up here too, and preventDefault() on it would
          // cancel the browser's native click — so the button's action never ran and the row
          // opened instead.
          if (event.target !== event.currentTarget) return;
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            onRowClick?.(item);
          } else if (event.key === "Delete") {
            // One key, one action — whichever single action this row is actually offering.
            // A row is never showing both buttons at once (see the action column below), so
            // Delete always maps to the one that is visible: Cancel while the project is
            // still running, the real delete once it has been cancelled. This is what lets
            // the row keep a single keyboard target (the lead-list model) instead of needing
            // ArrowLeft/Right to pick between two buttons inside the row.
            if (item.orderVisibility !== "cancelled") {
              if (!onCancel) return;
              event.preventDefault();
              onCancel(item);
            } else {
              if (!onDelete) return;
              event.preventDefault();
              onDelete(item);
            }
          }
        }}
        className="group grid w-full cursor-pointer grid-cols-12 items-center gap-2.5 px-4 py-3.5 text-left transition outline-none hover:bg-[var(--glass-bg-hover)] focus-visible:bg-[var(--glass-bg-hover)] sm:gap-3 sm:px-6 sm:py-4"
      >
        <div className="col-span-12 lg:col-span-5">
          <p className="truncate text-sm font-semibold text-[var(--text-primary)] sm:text-base">{index + 1}. {getWorkspaceItemName(item)}</p>
        </div>

        <div className="col-span-12 lg:col-span-4 lg:flex lg:items-center">
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
            {renderMeta?.(item)?.map((meta) => (
              <span key={meta}>{meta}</span>
            ))}
          </div>
        </div>

        <div className="col-span-6 lg:col-span-2 lg:flex lg:items-center">
          <div>{renderRight?.(item)}</div>
        </div>

        <div className="col-span-6 flex flex-wrap items-center justify-end gap-2 lg:col-span-1">
          {/* Exactly one action is ever offered here, so the row has a single keyboard target.
              Cancel settles the money and closes the project; Delete only removes the record
              afterwards — so a running project can only be cancelled, and a cancelled one can
              only be deleted. `orderVisibility` is the field cancelProjectOrder.js writes, so
              "cancelled" here means genuinely cancelled — a payment-rejected order is not.

              Both buttons follow the lead-list reveal pattern (AdminLeadsPage.js): hidden until
              the row is hovered or focused, so "selected row" is what makes the action appear.
              `disabled:opacity-100` keeps the in-flight spinner visible even if focus moves away.
              The row is the only thing that is ever focused here — a button inside it is a mouse
              target, never a keyboard stop. `tabIndex={-1}` keeps them out of
              getInteractiveElements()'s sequence (so the tab's content handler and
              AdminWorkspaceList's row handler walk the same list of stops), and preventDefault on
              mousedown stops the browser's native focus-on-click, which would otherwise move
              focus off the row and leave arrow-navigation with nowhere to resume from. */}
          {onSwitch && canSwitchOrder(item) ? (
            <button
              type="button"
              tabIndex={-1}
              onMouseDown={(event) => event.preventDefault()}
              onClick={(event) => {
                event.stopPropagation();
                onSwitch(item);
              }}
              className="inline-flex items-center gap-1.5 rounded-2xl border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs font-semibold text-indigo-700 opacity-0 transition hover:bg-indigo-100 focus:opacity-100 group-hover:opacity-100 group-focus:opacity-100"
            >
              <ArrowRightLeft size={14} />
              Switch
            </button>
          ) : null}
          {onCancel && item.orderVisibility !== "cancelled" && item.orderVisibility !== "switched" ? (
            <button
              type="button"
              tabIndex={-1}
              onMouseDown={(event) => event.preventDefault()}
              onClick={(event) => {
                event.stopPropagation();
                onCancel(item);
              }}
              disabled={cancellingOrderId === item._id}
              className="inline-flex items-center gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-700 opacity-0 transition hover:bg-amber-100 focus:opacity-100 group-hover:opacity-100 group-focus:opacity-100 disabled:cursor-not-allowed disabled:opacity-100"
            >
              {cancellingOrderId === item._id ? (
                <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-amber-600 border-t-transparent" />
              ) : (
                <Ban size={14} />
              )}
              Cancel
            </button>
          ) : null}
          {onDelete && item.orderVisibility === "cancelled" ? (
            <button
              type="button"
              tabIndex={-1}
              onMouseDown={(event) => event.preventDefault()}
              onClick={(event) => {
                event.stopPropagation();
                onDelete(item);
              }}
              disabled={deletingOrderId === item._id}
              className="inline-flex items-center gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 opacity-0 transition hover:bg-rose-100 focus:opacity-100 group-hover:opacity-100 group-focus:opacity-100 disabled:cursor-not-allowed disabled:opacity-100"
            >
              {deletingOrderId === item._id ? (
                <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-rose-600 border-t-transparent" />
              ) : (
                <Trash2 size={14} />
              )}
              Delete
            </button>
          ) : null}
        </div>
      </div>
    );
  }
);

// A project shows the category name frozen on it; a plan or legacy row keeps showing its raw
// category, and a row with none shows "N/A".
const getCategoryLabel = (order) =>
  getOrderCategoryLabel(order) || getProjectCategory(order) || "N/A";

const PROJECT_PHASES = {
  planning: "Planning",
  development: "Development",
  review: "Review",
  completed: "Completed",
};

const getPhaseLabel = (phase) => PROJECT_PHASES[phase] || phase || "N/A";

const FEATURE_UPGRADE_CATEGORY = "feature_upgrades";

const projectFormInputClassName =
  "w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-base text-black outline-none transition placeholder:text-slate-400 focus:border-emerald-400 focus:ring-4 focus:ring-emerald-100";
const projectFormLabelClassName = "mb-1.5 block text-base font-semibold text-slate-700";

// `mode` is which button opened the form (Projects & Plans tab): "package" builds the work from a published
// package (a one-time package makes a project, a monthly one a plan — backend adminCreateProjectOrder.js decides),
// "custom" is a project priced by hand from its category and add-ons. Same form, same backend request.
const CreateProjectForClientForm = ({ clientName, customerId, onCancel, onCreated, startRequestId: openedRequestId = "", mode = "custom" }) => {
  const isPackageMode = mode === "package";
  const [step, setStep] = useState(1);
  const creationKey = useRef(null);
  if (!creationKey.current) creationKey.current = crypto.randomUUID();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [projectName, setProjectName] = useState("");
  const [startingNodeTitle, setStartingNodeTitle] = useState("");
  const [category, setCategory] = useState("");
  const [sellingPrice, setSellingPrice] = useState("");
  const [paymentType, setPaymentType] = useState("full");
  const [installmentCount, setInstallmentCount] = useState("2");

  const [paymentAction, setPaymentAction] = useState("record");
  const [paymentEntry, setPaymentEntry] = useState(() => createPaymentEntry());
  const [paymentNotes, setPaymentNotes] = useState("");
  const [advanceAmount, setAdvanceAmount] = useState("");
  const [paymentDate, setPaymentDate] = useState("");

  // Optional website offer this project is sold under (published + not expired only).
  const [offerSlug, setOfferSlug] = useState("");
  const [offerReservationId, setOfferReservationId] = useState("");
  const [offerReservations, setOfferReservations] = useState([]);
  const [reservationError, setReservationError] = useState("");
  // The customer's open package requests (backend helpers/packageStart.js): picking one fills the form.
  const [packageStarts, setPackageStarts] = useState([]);
  const [startRequestId, setStartRequestId] = useState("");
  const pendingRequest = useRef(null);
  const openedRequestApplied = useRef(false);
  // A monthly package: the customer's cycle and length, priced by the backend; it is made as a plan (listed under Projects & Plans).
  const [monthlyChoice, setMonthlyChoice] = useState(null);
  const [monthlyQuote, setMonthlyQuote] = useState(null);
  const [monthlyQuoteError, setMonthlyQuoteError] = useState("");
  const [packageId, setPackageId] = useState("");
  const [packages, setPackages] = useState([]);
  const [catalogueReload, setCatalogueReload] = useState(0);
  // Signed difference between the typed selling price and the package/offer + features price.
  const [priceAdjustment, setPriceAdjustment] = useState("");
  const [adjustmentLabel, setAdjustmentLabel] = useState("");
  const [offersLoading, setOffersLoading] = useState(true);
  const [offersError, setOffersError] = useState("");
  // Package mode (owner decisions 12 Nov 2026): the website's package pages (Page → Package), its whole offer
  // catalogue (to see a package's ended offer), the page picked, the ended-offer override with its reason,
  // the server's package quote when that override is on, and the details popup.
  const [packagePages, setPackagePages] = useState([]);
  const [catalogueOffers, setCatalogueOffers] = useState([]);
  const [pageSlug, setPageSlug] = useState("");
  const [useEndedOffer, setUseEndedOffer] = useState(false);
  const [endedOfferReason, setEndedOfferReason] = useState("");
  const [serverPackageQuote, setServerPackageQuote] = useState(null);
  const [showPackageDetails, setShowPackageDetails] = useState(false);
  // Start date (back-dating, both modes): empty = now. Sent as billingDate (backend adminCreateProjectOrder.js).
  const [startDate, setStartDate] = useState("");
  // Payment due date (both modes): auto-filled from Start date + package/offer dueDays; admin can override.
  const [dueDate, setDueDate] = useState("");
  const [dueDateTouched, setDueDateTouched] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    fetch(`${SummaryApi.offerReservations.url}/user/${customerId}`, { credentials: 'include', cache: 'no-store', signal: controller.signal })
      .then(async response => {
        const result = await response.json();
        if (!response.ok || !result.success) throw new Error(result.message || 'Reserved offers could not be loaded');
        setOfferReservations(result.data.reservations || []); setReservationError('');
      }).catch(error => { if (error.name !== 'AbortError') setReservationError(error.message); });
    return () => controller.abort();
  }, [customerId, catalogueReload]);
  useEffect(() => {
    const controller = new AbortController();
    fetch(`${SummaryApi.packageStarts.url}/user/${customerId}`, { credentials: 'include', cache: 'no-store', signal: controller.signal })
      .then(async response => {
        const result = await response.json();
        if (response.ok && result.success) setPackageStarts((result.data.requests || []).filter(row => row.status === 'requested'));
      }).catch(() => { /* The form works without them; the request list shows its own error. */ });
    return () => controller.abort();
  }, [customerId, catalogueReload]);

  // Categories, base price, description and default starting node all come from the SSOT.
  const { categories: projectCategories, loading: categoriesLoading, error: categoriesError } = useProjectCategories("admin");
  const activeCategories = projectCategories.filter((entry) => entry.status === "active");
  const selectedCategoryEntry = projectCategories.find((entry) => entry.category === category);
  const basePrice = selectedCategoryEntry?.basePrice || 0;
  const categoryDescription = selectedCategoryEntry?.description || "";

  const [availableFeatures, setAvailableFeatures] = useState([]);
  const [featuresLoading, setFeaturesLoading] = useState(true);
  const [featuresError, setFeaturesError] = useState("");
  const [selectedFeatureIds, setSelectedFeatureIds] = useState([]);
  const [featureQuantities, setFeatureQuantities] = useState({});
  const [isFeatureDropdownOpen, setIsFeatureDropdownOpen] = useState(false);
  const featureDropdownRef = useRef(null);

  useEffect(() => {
    const fetchFeatures = async () => {
      setFeaturesLoading(true);
      setFeaturesError("");
      try {
        const response = await fetch(SummaryApi.allProduct.url);
        const dataResponse = await response.json();
        const allProducts = dataResponse?.data || [];
        setAvailableFeatures(
          allProducts.filter((product) => product.category === FEATURE_UPGRADE_CATEGORY)
        );
      } catch (fetchError) {
        console.error("Error fetching additional features:", fetchError);
        setFeaturesError("Additional features could not be loaded.");
      } finally {
        setFeaturesLoading(false);
      }
    };
    fetchFeatures();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const fetchOffers = async () => {
      setOffersLoading(true); setOffersError("");
      try {
        const response = await fetch(SummaryApi.adminSalesPackages.url, { credentials: "include", cache: "no-store", signal: controller.signal });
        const result = await response.json();
        if (!response.ok || !result.success) throw new Error(result.message || "Packages could not be loaded");
        setPackages((result.data.packages || []).filter(item => item.status === "published"));
        setPackagePages(Array.isArray(result.data.packagePages) ? result.data.packagePages : []);
        setCatalogueOffers(Array.isArray(result.data.offers) ? result.data.offers : []);
      } catch (error) { if (error.name !== "AbortError") setOffersError(error.message || "Packages could not be loaded"); }
      finally { if (!controller.signal.aborted) setOffersLoading(false); }
    };
    fetchOffers();
    return () => controller.abort();
  }, [catalogueReload]);
  useEffect(() => {
    setPackageId(""); setOfferSlug(""); setOfferReservationId(""); setSellingPrice(""); setSelectedFeatureIds([]); setPriceAdjustment(""); setAdjustmentLabel("");
  }, [category]);
  // Package mode: a package (or a reservation) brings its own category. Changing the category clears the
  // selection (effect above), so the choice waits here and is applied once the new category is in place.
  // Declared after that effect so it runs after it in the same commit.
  const pendingSelection = useRef(null);
  useEffect(() => {
    const pending = pendingSelection.current;
    if (!pending || pending.category !== category) return;
    pendingSelection.current = null;
    pending.apply();
  }, [category]);
  const selectWithCategory = (nextCategory, apply) => {
    if (!nextCategory || nextCategory === category) { apply(); return; }
    pendingSelection.current = { category: nextCategory, apply };
    setCategory(nextCategory);
    setFeatureQuantities({});
  };
  const reservationMatchesPackage = (row, pkg) => {
    if (!row || !pkg) return false;
    const snap = row.offerSnapshot;
    if (snap?.packageId) return snap.packageId === pkg.id;
    if (Array.isArray(snap?.packageIds) && snap.packageIds.length > 0) return snap.packageIds.includes(pkg.id);
    return Boolean(pkg.offerSlug && pkg.offerSlug === row.offerSlug
      && (!snap?.applicableCategories?.length || snap.applicableCategories.includes(pkg.category)));
  };
  const applyPackage = (id) => {
    const item = packages.find(entry => entry.id === id);
    selectWithCategory(item?.category, () => {
      setPackageId(item?.id || "");
      setOfferSlug("");
      setOfferReservationId("");
      setUseEndedOffer(false);
      setEndedOfferReason("");
      setSellingPrice("");
      setSelectedFeatureIds([]);
      setPriceAdjustment("");
      setAdjustmentLabel("");
    });
  };
  const applyReservation = (id) => {
    const row = offerReservations.find(item => item.id === id);
    const ownPackage = packages.find(item => reservationMatchesPackage(row, item));
    const applicable = row?.offerSnapshot?.applicableCategories || [];
    const nextCategory = ownPackage?.category || (applicable.includes(category) ? category : applicable[0] || "");
    selectWithCategory(row ? nextCategory : "", () => {
      setOfferReservationId(row ? id : ""); setPackageId(ownPackage?.id || ""); setOfferSlug(row?.offerSlug || ""); setPriceAdjustment(""); setAdjustmentLabel(""); setSellingPrice("");
    });
  };
  // A package request fills the form with its package and the customer's choice; the admin may still change it.
  const applyStartRequest = (row) => {
    setStartRequestId(row?.id || "");
    if (!row) return;
    pendingRequest.current = row;
    if (category !== row.category) setCategory(row.category || "");
    else setCategory(current => current); // same category: the effect below applies it
  };
  useEffect(() => {
    const row = pendingRequest.current;
    if (!row || category !== row.category || offersLoading) return;
    pendingRequest.current = null;
    const item = packages.find(entry => entry.id === row.packageId && entry.category === category);
    setOfferReservationId(""); setOfferSlug(""); setSelectedFeatureIds([]); setPriceAdjustment(""); setAdjustmentLabel(""); setSellingPrice("");
    setPackageId(item?.id || "");
    const choice = row.choice || {};
    if (item?.billing === 'monthly') {
      setPaymentType('monthly');
      setMonthlyChoice({ ...defaultMonthlyChoice(item), ...choice, forPackage: item.id });
    } else if (choice.paymentOption === 'installments_2' || choice.paymentOption === 'installments_3') {
      setPaymentType('partial'); setInstallmentCount(choice.paymentOption === 'installments_3' ? '3' : '2');
    } else setPaymentType('full');
  }, [category, packages, offersLoading, startRequestId]);
  // Opened from a request's "Create project" link (?startRequest=<id>): pick it once the requests are loaded.
  useEffect(() => {
    if (!openedRequestId || openedRequestApplied.current) return;
    const row = packageStarts.find(entry => entry.id === openedRequestId);
    if (!row) return;
    openedRequestApplied.current = true;
    applyStartRequest(row);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openedRequestId, packageStarts]);

  // Prefill the category's own first timeline node; the admin can still type another.
  const categoryStartingNodeTitle = selectedCategoryEntry?.startingNodeTitle || "";
  useEffect(() => {
    setStartingNodeTitle(categoryStartingNodeTitle);
  }, [category, categoryStartingNodeTitle]);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (featureDropdownRef.current && !featureDropdownRef.current.contains(event.target)) {
        setIsFeatureDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const toggleFeature = (featureId) => {
    if (isMonthly) return; // a monthly package is sold as it is
    setSelectedFeatureIds((current) =>
      current.includes(featureId)
        ? current.filter((id) => id !== featureId)
        : [...current, featureId]
    );
    setFeatureQuantities((current) => {
      if (current[featureId]) return current;
      return { ...current, [featureId]: 1 };
    });
  };

  const updatePageQuantity = (featureId, delta) => {
    setFeatureQuantities((current) => {
      const nextValue = Math.max(1, (current[featureId] || 1) + delta);
      return { ...current, [featureId]: nextValue };
    });
  };

  // Only features offered for the chosen category are selectable. compatibleWith[] carries
  // that, an EMPTY array meaning "all categories" — the same rule the backend enforces in
  // adminCreateProjectOrder.js, so a feature can never be selected here and dropped there.
  const categoryFeatures = category
    ? availableFeatures.filter((feature) => isFeatureForCategory(feature, category))
    : availableFeatures;
  const selectableFeatures = categoryFeatures.filter(
    (feature) => !selectedFeatureIds.includes(feature._id)
  );
  const selectedFeatures = selectedFeatureIds
    .map((id) => categoryFeatures.find((feature) => feature._id === id))
    .filter(Boolean);
  const featuresTotal = selectedFeatures.reduce((sum, feature) => {
    const quantity = feature.isQuantityBased ? (featureQuantities[feature._id] || 1) : 1;
    return sum + (Number(feature.sellingPrice ?? feature.price ?? 0) || 0) * quantity;
  }, 0);
  const selectedPackage = packages.find(item => item.id === packageId && item.category === category);
  const selectedReservation = offerReservations.find(row => row.id === offerReservationId);
  // Package mode: Page → Package. A package lists the website pages it is shown on (`pages`, slugs); the page
  // names come from the website (packagePages). Packages on no listed page are grouped as "Other packages".
  const activeCategoryKeys = new Set(activeCategories.map(entry => entry.category));
  const sellablePackages = packages.filter(item => activeCategoryKeys.has(item.category));
  const OTHER_PAGE = "__other";
  const listedPageSlugs = new Set(packagePages.map(page => page.slug));
  const pageOptions = [
    ...packagePages.filter(page => sellablePackages.some(item => (item.pages || []).includes(page.slug))),
    ...(sellablePackages.some(item => !(item.pages || []).some(slug => listedPageSlugs.has(slug)))
      ? [{ slug: OTHER_PAGE, title: packagePages.length ? "Other packages" : "All packages" }] : []),
  ];
  const packagesOnPage = (slug) => sellablePackages.filter(item => (slug === OTHER_PAGE
    ? !(item.pages || []).some(page => listedPageSlugs.has(page)) : (item.pages || []).includes(slug)));
  const pageOfPackage = (item) => (item ? (item.pages || []).find(slug => listedPageSlugs.has(slug)) || OTHER_PAGE : "");
  // A package chosen by a request or a reservation shows its own page.
  useEffect(() => {
    if (isPackageMode && selectedPackage && !packagesOnPage(pageSlug).some(item => item.id === selectedPackage.id)) setPageSlug(pageOfPackage(selectedPackage));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPackageMode, selectedPackage?.id, packagePages]);
  // The package's own offer once it has ended (backend projectPricing.js endedOfferFor): the admin may apply it.
  const endedPackageOffer = isPackageMode && selectedPackage && !selectedReservation && !selectedPackage.quote.offer
    ? catalogueOffers.find(offer => offer.slug === selectedPackage.offerSlug && offer.status === "published" && offer.endsAt && Date.parse(offer.endsAt) <= Date.now()
      && (!offer.targets || offer.targets.includes("projects")) && (offer.applicableCategories || []).includes(selectedPackage.category)) || null
    : null;
  const endedOfferActive = Boolean(endedPackageOffer && useEndedOffer);
  useEffect(() => { setUseEndedOffer(false); setEndedOfferReason(""); }, [packageId, offerReservationId]);
  // A monthly package is paid per billing cycle and sold as it is (no extras, no adjustment); its total is
  // the backend's choice quote (PATCH /admin/sales-packages/quote), the same one the creation checks.
  const isMonthly = selectedPackage?.billing === 'monthly';
  useEffect(() => {
    if (!isMonthly) { setMonthlyChoice(null); setPaymentType(current => (current === 'monthly' ? 'full' : current)); return; }
    setPaymentType('monthly'); setSelectedFeatureIds([]); setPriceAdjustment(""); setAdjustmentLabel("");
    setMonthlyChoice(current => (current?.forPackage === selectedPackage.id ? current : { ...defaultMonthlyChoice(selectedPackage), forPackage: selectedPackage.id }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isMonthly, selectedPackage?.id]);
  // The backend prices a monthly package's choice, and a package at its ended offer (PATCH /admin/sales-packages/quote,
  // the same quote the creation checks): `quote` is the monthly choice, `packageQuote` the package price and its key.
  const quoteRequest = selectedPackage && ((isMonthly && monthlyChoice) || endedOfferActive) ? JSON.stringify({ packageId: selectedPackage.id, customerId,
    offerReservationId: selectedReservation?.id || undefined, endedOfferSlug: endedOfferActive ? endedPackageOffer.slug : undefined,
    choice: isMonthly && monthlyChoice ? { billingCycle: monthlyChoice.billingCycle, tenureMonths: monthlyChoice.tenureMonths } : undefined }) : "";
  useEffect(() => {
    setMonthlyQuote(null); setMonthlyQuoteError(""); setServerPackageQuote(null);
    if (!quoteRequest) return undefined;
    const controller = new AbortController();
    fetch(SummaryApi.adminSalesPackagesQuote.url, { method: SummaryApi.adminSalesPackagesQuote.method, credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: quoteRequest, signal: controller.signal })
      .then(async response => {
        const result = await response.json();
        if (!response.ok || !result.success) throw new Error(result.message || 'The price could not be worked out');
        setMonthlyQuote(result.data.quote || null);
        setServerPackageQuote(result.data.packageQuote || null);
      }).catch(error => { if (error.name !== 'AbortError') setMonthlyQuoteError(error.message); });
    return () => controller.abort();
  }, [quoteRequest]);
  // The admin picks a package; its running offer applies by itself. A reservation keeps the offer it froze; an ended
  // offer applies only when the admin turns it on (priced by the backend above).
  const endedQuote = endedOfferActive ? serverPackageQuote?.quote : null;
  const selectedOffer = selectedReservation?.offerSnapshot || (endedOfferActive ? endedQuote?.offer : selectedPackage?.quote.offer);
  const isPricedSelection = Boolean(selectedPackage || selectedOffer);
  const selectedRegular = isMonthly ? monthlyQuote?.regularPrice ?? 0 : (selectedReservation ? selectedOffer?.mainPrice : endedOfferActive ? endedQuote?.regularPrice : selectedPackage?.quote.regularPrice) ?? selectedOffer?.mainPrice ?? Number(basePrice);
  const referenceTotal = selectedRegular + featuresTotal;
  let bundlePrice = isMonthly ? monthlyQuote?.finalPrice ?? 0 : selectedReservation ? undefined : endedOfferActive ? endedQuote?.finalPrice ?? 0 : selectedPackage?.quote.finalPrice;
  if (bundlePrice === undefined && selectedOffer) {
    bundlePrice = selectedOffer.pricingRule === "fixed_price" ? selectedOffer.offerPrice
      : selectedOffer.pricingRule === "percentage" ? selectedOffer.mainPrice * (1 - Number(selectedOffer.benefitValue) / 100)
      : selectedOffer.mainPrice - Number(selectedOffer.benefitValue);
  }
  const quotedPrice = Math.round(((bundlePrice ?? 0) + featuresTotal) * 100) / 100;
  const adjustmentAmount = Number(priceAdjustment || 0);
  const calculatedPrice = Math.round((quotedPrice + adjustmentAmount) * 100) / 100;
  // The adjustment is the stored value, so adding a feature re-prices on top of it
  // instead of wiping the price the admin typed.
  useEffect(() => {
    if (isPricedSelection) setSellingPrice(String(calculatedPrice));
  }, [isPricedSelection, calculatedPrice]);
  const handleSellingPriceChange = (value) => {
    if (isMonthly) return; // sold as it is: the quote is the price
    setSellingPrice(value);
    if (isPricedSelection && value !== "" && Number.isFinite(Number(value))) {
      setPriceAdjustment(String(Math.round((Number(value) - quotedPrice) * 100) / 100));
    }
  };

  const hasSellingPrice = sellingPrice !== "" && Number(sellingPrice) >= 0;
  // ₹0 is a FREE project (100% discount): nothing to collect, so there is no payment step,
  // no installments, and its invoice is created already settled and reads FREE.
  const isFree = hasSellingPrice && Number(sellingPrice) === 0;

  // Package/Offer minimum advance rule (SSOT with backend offerPaymentPolicy.js).
  const effectivePaymentPolicy = resolveEffectivePaymentPolicy(selectedPackage, selectedOffer);
  const minimumAdvanceRule =
    !isMonthly && !isFree && effectivePaymentPolicy?.mode === "advance"
      ? effectivePaymentPolicy.minimumAdvance || null
      : null;
  const minimumAdvance = computeMinimumAdvance(minimumAdvanceRule, Number(sellingPrice));
  useEffect(() => {
    if (minimumAdvance != null) setAdvanceAmount(String(minimumAdvance));
    else setAdvanceAmount("");
  }, [minimumAdvance, packageId, offerSlug]);
  const resolvedAdvanceAmount = minimumAdvance != null
    ? (advanceAmount !== "" && Number.isFinite(Number(advanceAmount)) ? Math.round(Number(advanceAmount) * 100) / 100 : minimumAdvance)
    : null;
  const usingAdvanceSplit = Boolean(
    minimumAdvance != null
    && resolvedAdvanceAmount != null
    && (paymentType === "partial" || resolvedAdvanceAmount < Number(sellingPrice))
  );

  const cyclePreview = isMonthly && monthlyQuote ? buildCycleInstallmentPreview(monthlyQuote.monthly.cyclePrice, monthlyQuote.monthly.totalCycles, monthlyQuote.monthly.cycleMonths) : [];
  const firstInstallmentAmount = isMonthly ? monthlyQuote?.dueNow || 0
    : usingAdvanceSplit ? resolvedAdvanceAmount
    : paymentType === "partial" && sellingPrice
    ? buildInstallmentPreview(Number(sellingPrice), installmentCount)[0]?.amount || 0
    : Number(sellingPrice) || 0;

  // One-time package: only the ways to pay the package offers (its paymentOptions; a package saved before
  // payment options existed offers all three). The admin form records them as paymentType + installmentCount.
  const packagePaymentOptions = isPackageMode && selectedPackage && !isMonthly
    ? (selectedPackage.paymentOptions?.length ? selectedPackage.paymentOptions : ["full", "installments_2", "installments_3"]) : [];
  const currentPaymentOption = paymentType === "partial" ? `installments_${installmentCount}` : "full";
  const choosePaymentOption = (option) => {
    if (option === "full") setPaymentType("full");
    else { setPaymentType("partial"); setInstallmentCount(option === "installments_3" ? "3" : "2"); }
  };
  useEffect(() => {
    if (packagePaymentOptions.length && !packagePaymentOptions.includes(currentPaymentOption)) choosePaymentOption(packagePaymentOptions[0]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedPackage?.id, packagePaymentOptions.join(","), currentPaymentOption]);

  // Start date: the picked moment, or now when left empty. A reserved offer runs on today's clock (backend refuses).
  const startDateValue = startDate ? new Date(startDate) : null;
  const startDateInvalid = Boolean(startDateValue && (!Number.isFinite(startDateValue.getTime()) || startDateValue.getTime() > Date.now() + 60000));
  useEffect(() => { if (selectedReservation) setStartDate(""); }, [selectedReservation]);
  const effectiveDueDays = effectivePaymentPolicy ? Number(effectivePaymentPolicy.dueDays || 0) : 0;
  useEffect(() => { setDueDateTouched(false); }, [packageId, offerSlug]);
  useEffect(() => {
    if (dueDateTouched) return;
    if (effectiveDueDays > 0) {
      const base = startDateValue && !startDateInvalid ? startDateValue : new Date();
      setDueDate(toIstParts(new Date(base.getTime() + effectiveDueDays * 86400000)).date);
    } else if (startDateValue && !startDateInvalid) {
      setDueDate(toIstParts(startDateValue).date);
    } else {
      setDueDate("");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [effectiveDueDays, startDate, dueDateTouched, startDateInvalid]);
  const dueDateInPast = Boolean(!isFree && dueDate && (fromIstParts(dueDate, "23:59")?.getTime() ?? Infinity) < Date.now());
  // A back-dated monthly plan whose first cycle has already ended: its next bill is raised at once (renewal run)
  // and the plan pauses until it is paid. Said before creating so it is not a surprise.
  const firstCycleEnd = isMonthly && startDateValue && monthlyChoice ? (() => { const end = new Date(startDateValue); end.setMonth(end.getMonth() + (CYCLE_MONTHS[monthlyChoice.billingCycle] || 1)); return end; })() : null;
  const firstCycleOver = Boolean(firstCycleEnd && firstCycleEnd.getTime() <= Date.now());

  const validateStepOne = () => {
    if (isPackageMode && !isPricedSelection) {
      toast.error("Choose a package or a reserved offer.");
      return false;
    }
    if (startDateInvalid) {
      toast.error("The start date cannot be in the future."); return false;
    }
    if (endedOfferActive && !endedOfferReason.trim()) {
      toast.error("Write why the ended offer is applied."); return false;
    }
    if (endedOfferActive && !endedQuote) {
      toast.error(monthlyQuoteError || "Wait for the offer price."); return false;
    }
    if (!category || !hasSellingPrice) {
      toast.error("Category and selling price are required.");
      return false;
    }
    if ((packageId || offerSlug) && ((offerReservationId ? reservationError : offersLoading || offersError) || !isPricedSelection)) {
      toast.error("Refresh packages and select an available package or offer."); return false;
    }
    if (isMonthly && !monthlyQuote) {
      toast.error(monthlyQuoteError || "Wait for the monthly price, or change the choice."); return false;
    }
    if (isPricedSelection && adjustmentAmount !== 0 && !adjustmentLabel.trim()) {
      toast.error("Enter a label for the price adjustment (shown on the invoice)."); return false;
    }
    if (minimumAdvance != null && usingAdvanceSplit) {
      if (!Number.isFinite(resolvedAdvanceAmount) || resolvedAdvanceAmount < minimumAdvance || resolvedAdvanceAmount > Number(sellingPrice)) {
        toast.error(`Advance payment must be between ₹${minimumAdvance} and ₹${Number(sellingPrice)}.`);
        return false;
      }
    }
    return true;
  };

  const handleGoToPaymentStep = () => {
    if (!validateStepOne()) return;
    setStep(2);
  };

  const handleSubmit = async (event) => {
    event?.preventDefault();
    if (!validateStepOne()) return;

    const recordsPayment = !isFree && paymentAction === "record";
    const entryError = recordsPayment ? getPaymentEntryError(paymentEntry) : "";
    if (entryError) {
      toast.error(entryError);
      return;
    }
    if (recordsPayment && paymentDate) {
      const parsedPayDate = new Date(paymentDate);
      if (!Number.isFinite(parsedPayDate.getTime()) || parsedPayDate.getTime() > Date.now() + 60000) {
        toast.error("The payment date cannot be in the future.");
        return;
      }
    }
    const payment = toPaymentRequest(paymentEntry);

    const formData = {
      creationKey: creationKey.current,
      projectName: projectName.trim() || null,
      startingNodeTitle: startingNodeTitle.trim() || null,
      category,
      sellingPrice: Number(sellingPrice),
      featureIds: selectedFeatureIds,
      featureQuantities,
      paymentType: isFree ? "full" : usingAdvanceSplit ? "partial" : paymentType,
      installmentCount: !isFree && (paymentType === "partial" || usingAdvanceSplit) ? installmentCount : null,
      advanceAmount: minimumAdvance != null ? resolvedAdvanceAmount : undefined,
      monthlyChoice: isMonthly && monthlyChoice ? { billingCycle: monthlyChoice.billingCycle, tenureMonths: monthlyChoice.tenureMonths } : undefined,
      packageId: selectedPackage?.id || null,
      // With the ended offer applied, the package is priced (and keyed) by the backend quote, not the catalogue's.
      packageQuoteKey: !selectedReservation ? (endedOfferActive ? serverPackageQuote?.quoteKey : selectedPackage?.quoteKey) || null : null,
      offerSlug: selectedOffer?.slug || null,
      offerQuoteKey: selectedReservation || !selectedPackage ? selectedOffer?.quoteKey : null,
      offerReservationId: selectedReservation?.id || null,
      endedOfferSlug: endedOfferActive ? endedPackageOffer.slug : undefined,
      endedOfferReason: endedOfferActive ? endedOfferReason.trim() : undefined,
      billingDate: startDateValue && !selectedReservation ? startDateValue.toISOString() : undefined,
      dueDate: !isFree && dueDate ? new Date(`${dueDate}T23:59:59`).toISOString() : undefined,
      priceAdjustment: isPricedSelection ? adjustmentAmount : 0,
      adjustmentLabel: isPricedSelection && adjustmentAmount !== 0 ? adjustmentLabel.trim() : "",
      recordPayment: recordsPayment
        ? {
            paymentMethod: payment.paymentMethod,
            transactionReference: payment.reference,
            paymentDetails: payment.paymentDetails,
            notes: paymentNotes.trim(),
            ...(paymentDate ? { paymentDate: new Date(paymentDate).toISOString() } : {}),
          }
        : null,
    };

    setIsSubmitting(true);
    try {
      const response = await fetch(
        `${SummaryApi.adminCreateProjectOrder.url}/${customerId}/create-project`,
        {
          method: SummaryApi.adminCreateProjectOrder.method,
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(formData),
        }
      );

      const result = await response.json();
      if (!result.success) {
        throw new Error(result.message || "Failed to create project");
      }

      toast.success(isMonthly ? "Monthly package started as a plan for this client." : "Project created and started for this client.");
      // The parent opens what was made: a monthly package is a plan, everything else a project.
      onCreated?.({ id: result.data?._id || null, isPlan: isMonthly });
    } catch (error) {
      console.error("Error creating project for client:", error);
      toast.error(error.message || "Failed to create project");
    } finally {
      setIsSubmitting(false);
    }
  };

  // ── Package mode, step 1 (owner decisions 12 Nov 2026): Page → Package, one compact card with the details in a
  // popup, the payment choice the package allows, and only the request / reservation / ended offer this client
  // really has. Name, category, first step and price come from the package; nothing is typed.
  const inr = (value) => `₹${Number(value || 0).toLocaleString("en-IN")}`;
  const indiaDate = (value) => new Date(value).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });
  const usableReservations = offerReservations.filter(row => !row.projectId && !row.reuseNeedsReview && (row.status === "reserved" || row.status === "start_requested"));
  const oneTimePreview = !isMonthly && !isFree && quotedPrice > 0
    ? (usingAdvanceSplit
        ? buildAdvanceInstallmentPreview(quotedPrice, installmentCount, resolvedAdvanceAmount)
        : paymentType === "partial"
          ? buildInstallmentPreview(quotedPrice, installmentCount)
          : [])
    : [];
  const paymentOptionLabel = { full: "Full", installments_2: "2 parts", installments_3: "3 parts" };
  const packageTerms = selectedReservation ? selectedReservation.offerSnapshot?.resolvedTerms || selectedReservation.terms || []
    : (endedOfferActive ? endedQuote?.terms : selectedPackage?.quote.terms) || [];
  const shownPrice = isMonthly ? monthlyQuote?.finalPrice : quotedPrice;

  const hasClientActivity = packageStarts.length > 0;
  const matchingUsableReservations = selectedPackage
    ? usableReservations.filter(row => reservationMatchesPackage(row, selectedPackage))
    : [];
  const nonMatchingUsableReservations = selectedPackage
    ? usableReservations.filter(row => !reservationMatchesPackage(row, selectedPackage))
    : [];

  const clientActivityValue = startRequestId ? `start:${startRequestId}` : "";

  const handleClientActivityChange = (value) => {
    if (!value) {
      setStartRequestId("");
      return;
    }
    if (value.startsWith("start:")) {
      const row = packageStarts.find(item => item.id === value.slice(6));
      if (row) applyStartRequest(row);
    }
  };

  const pricingOfferValue = offerReservationId
    ? `res:${offerReservationId}`
    : endedOfferActive && endedPackageOffer
      ? `ended:${endedPackageOffer.slug}`
      : "default";

  const handlePricingOfferChange = (value) => {
    if (value === "default") {
      setOfferReservationId("");
      setOfferSlug("");
      setUseEndedOffer(false);
      setEndedOfferReason("");
      return;
    }
    if (value.startsWith("res:")) {
      setUseEndedOffer(false);
      setEndedOfferReason("");
      applyReservation(value.slice(4));
      return;
    }
    if (value.startsWith("ended:")) {
      setOfferReservationId("");
      setOfferSlug("");
      setUseEndedOffer(true);
    }
  };

  const packageStepOne = (
    <div className="mt-5 space-y-4">
      {hasClientActivity ? (
        <div>
          <label htmlFor="create-client-activity" className={projectFormLabelClassName}>
            Load from client activity <span className="font-normal normal-case tracking-normal text-slate-400">(optional)</span>
          </label>
          <select
            id="create-client-activity"
            aria-label="Load from client activity"
            className={projectFormInputClassName}
            value={clientActivityValue}
            disabled={offersLoading}
            onChange={(event) => handleClientActivityChange(event.target.value)}
          >
            <option value="">None — select page and package manually</option>
            <optgroup label="Package Start Requests">
              {packageStarts.map((row) => (
                <option key={row.id} value={`start:${row.id}`}>
                  {row.title}{row.choice ? ` · ${packageChoiceText(row.choice)}` : ""}
                </option>
              ))}
            </optgroup>
          </select>
        </div>
      ) : null}
      {reservationError ? <p role="alert" className="text-sm text-red-600">{reservationError}. Reservations could not be loaded.</p> : null}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="create-package-page" className={projectFormLabelClassName}>Page</label>
          <select id="create-package-page" aria-label="Page" className={projectFormInputClassName} value={pageSlug} disabled={offersLoading || Boolean(offersError)}
            onChange={event => { setPageSlug(event.target.value); if (selectedPackage && !packagesOnPage(event.target.value).some(item => item.id === selectedPackage.id)) applyPackage(""); }}>
            <option value="">{offersLoading ? "Loading pages…" : "Select a page"}</option>
            {pageOptions.map(page => <option key={page.slug} value={page.slug}>{page.title}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="create-package-package" className={projectFormLabelClassName}>Package</label>
          <select id="create-package-package" aria-label="Package" className={projectFormInputClassName} value={packageId} disabled={!pageSlug || offersLoading} onChange={event => applyPackage(event.target.value)}>
            <option value="">{pageSlug ? "Select a package" : "Choose a page first"}</option>
            {packagesOnPage(pageSlug).map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        </div>
      </div>
      {!offersLoading && !offersError && pageOptions.length === 0 ? <p role="status" className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">No published package yet. Publish one on the website (Admin → Packages), then refresh.</p> : null}
      {offersError ? <p role="alert" className="text-sm text-red-600">{offersError}. Refresh, or use Create Custom Project instead.</p> : null}

      {selectedPackage ? (
        <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/60 p-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div className="min-w-0">
              <p className="text-sm font-bold text-slate-900">
                {selectedPackage.name}
                <span className="ml-2 text-xs font-medium text-slate-500">
                  {isMonthly ? "Plan · Monthly" : "Project · One-time"} · {selectedCategoryEntry?.label || selectedPackage.category}
                </span>
              </p>
              <p className="mt-1 text-sm text-slate-700">
                {isMonthly
                  ? (monthlyQuote ? <strong className="text-slate-900">{inr(monthlyQuote.monthly.cyclePrice)} per cycle</strong> : <span>Working out price…</span>)
                  : <strong className="text-slate-900">{inr(quotedPrice)}</strong>}
                {!isMonthly && selectedRegular > quotedPrice ? <span className="ml-1.5 text-xs text-slate-400 line-through">{inr(selectedRegular)}</span> : null}
                {selectedOffer ? <span className="text-xs text-slate-600"> · {selectedOffer.title}{endedOfferActive ? " (past offer override)" : ""}</span> : null}
              </p>
            </div>
            <button type="button" onClick={() => setShowPackageDetails(true)} className="text-xs font-semibold text-slate-700 underline hover:text-slate-900">
              View package details
            </button>
          </div>

          <div className="border-t border-slate-200 pt-3">
            <label htmlFor="create-pricing-offer" className={projectFormLabelClassName}>Pricing / Offer</label>
            <select
              id="create-pricing-offer"
              aria-label="Pricing or offer"
              className={projectFormInputClassName}
              value={pricingOfferValue}
              onChange={(event) => handlePricingOfferChange(event.target.value)}
            >
              <option value="default">
                {selectedPackage.quote?.offer
                  ? `Live Offer: ${selectedPackage.quote.offer.title} — ${isMonthly ? "monthly rate" : inr(selectedPackage.quote.finalPrice)}`
                  : `Regular Price — ${isMonthly ? "standard monthly rate" : inr(selectedPackage.quote?.regularPrice ?? selectedPackage.regularPrice)}`}
              </option>
              {matchingUsableReservations.length > 0 ? (
                <optgroup label="Client's Active Reserved Offers">
                  {matchingUsableReservations.map((row) => (
                    <option key={row.id} value={`res:${row.id}`}>
                      Reserved: {row.title} — {inr(row.reservedPrice)} ({row.status === "start_requested" ? "countdown paused" : `valid till ${indiaDate(row.deadline || row.expiresAt)}`})
                    </option>
                  ))}
                </optgroup>
              ) : null}
              {nonMatchingUsableReservations.length > 0 ? (
                <optgroup label="Other Reserved Offers (Not Compatible)">
                  {nonMatchingUsableReservations.map((row) => (
                    <option key={row.id} value={`incompatible:${row.id}`} disabled>
                      {row.title} — {inr(row.reservedPrice)} (Not compatible with this package)
                    </option>
                  ))}
                </optgroup>
              ) : null}
              {endedPackageOffer ? (
                <optgroup label="Past Offer (Admin Override)">
                  <option value={`ended:${endedPackageOffer.slug}`}>
                    Past Offer: {endedPackageOffer.title} (ended {indiaDate(endedPackageOffer.endsAt)})
                  </option>
                </optgroup>
              ) : null}
            </select>
          </div>

          {endedOfferActive && endedPackageOffer ? (
            <div className="space-y-1.5 border-t border-slate-200 pt-3">
              <label htmlFor="create-ended-offer-reason" className={projectFormLabelClassName}>
                Override reason <span className="font-normal normal-case tracking-normal text-slate-400">(required for audit log)</span>
              </label>
              <input
                id="create-ended-offer-reason"
                aria-label="Why the ended offer is applied"
                value={endedOfferReason}
                maxLength={300}
                onChange={event => setEndedOfferReason(event.target.value)}
                placeholder="e.g. client paid during the offer"
                className={projectFormInputClassName}
              />
            </div>
          ) : null}
        </div>
      ) : null}

      {selectedPackage && !isMonthly && !isFree ? (
        <div className="space-y-2">
          <p className={projectFormLabelClassName}>How the client pays</p>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            {packagePaymentOptions.map(option => (
              <button key={option} type="button" aria-pressed={currentPaymentOption === option} onClick={() => choosePaymentOption(option)}
                className={`h-11 rounded-2xl border text-sm font-semibold transition ${currentPaymentOption === option ? "border-transparent bg-[var(--nav-active-bg)] text-[var(--nav-active-fg)] shadow-[var(--nav-active-shadow)]" : "border-[var(--glass-border-strong)] bg-[var(--glass-bg)] text-[var(--text-primary)] hover:bg-[var(--glass-bg-hover)]"}`}>
                {paymentOptionLabel[option] || option}
              </button>
            ))}
          </div>
          <p className="text-sm text-slate-600">{oneTimePreview.length ? `${oneTimePreview.map(row => inr(row.amount)).join(" + ")} — part 1 now, the rest as the work progresses.` : `${inr(quotedPrice)} in one payment.`}</p>
          {minimumAdvance != null ? (
            <div className="mt-2 rounded-2xl border border-emerald-200 bg-emerald-50/60 p-3.5 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label htmlFor="create-advance-amount" className="text-xs font-semibold uppercase tracking-wide text-emerald-900">
                  Advance payment (Min {inr(minimumAdvance)})
                </label>
                <span className="text-xs text-emerald-700">
                  Max {inr(quotedPrice)}
                </span>
              </div>
              <input
                id="create-advance-amount"
                type="number"
                min={minimumAdvance}
                max={quotedPrice}
                step="0.01"
                value={advanceAmount}
                onChange={(event) => setAdvanceAmount(event.target.value)}
                className={projectFormInputClassName}
                placeholder={`Min ${minimumAdvance}`}
              />
              <p className="text-xs text-emerald-800">
                {usingAdvanceSplit
                  ? `Paying ${inr(resolvedAdvanceAmount)} now; remaining ${inr(Math.max(0, Math.round((quotedPrice - resolvedAdvanceAmount) * 100) / 100))} splits into installments.`
                  : "Paying full amount upfront."}
              </p>
            </div>
          ) : null}
        </div>
      ) : null}

      {isMonthly && monthlyChoice ? (
        <div className="space-y-2">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="create-package-cycle" className={projectFormLabelClassName}>Billing cycle</label>
              <select id="create-package-cycle" aria-label="Billing cycle" className={projectFormInputClassName} value={monthlyChoice.billingCycle} onChange={event => { const months = CYCLE_MONTHS[event.target.value]; setMonthlyChoice(current => ({ ...current, billingCycle: event.target.value, tenureMonths: Math.max(months, Math.floor(current.tenureMonths / months) * months) })); }}>
                {selectedPackage.monthly.billingOptions.map(option => <option key={option.billingCycle} value={option.billingCycle}>{CYCLE_WORDS[option.billingCycle]}{option.discountPercent ? ` · ${option.discountPercent}% off` : ""}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="create-package-length" className={projectFormLabelClassName}>Length</label>
              <select id="create-package-length" aria-label="Length in months" className={projectFormInputClassName} value={monthlyChoice.tenureMonths} onChange={event => setMonthlyChoice(current => ({ ...current, tenureMonths: Number(event.target.value) }))}>
                {Array.from({ length: Math.floor(Math.min(selectedPackage.monthly.maxTenureMonths, 12) / CYCLE_MONTHS[monthlyChoice.billingCycle]) }, (_, index) => (index + 1) * CYCLE_MONTHS[monthlyChoice.billingCycle]).map(months => <option key={months} value={months}>{months} months</option>)}
              </select>
            </div>
          </div>
          {monthlyQuoteError ? <p role="alert" className="text-sm text-red-600">{monthlyQuoteError}</p>
            : !monthlyQuote ? <p className="text-sm text-slate-500">Working out the price…</p>
            : <p className="text-sm text-slate-700"><strong>{inr(monthlyQuote.monthly.cyclePrice)} per cycle</strong> · {monthlyQuote.monthly.totalCycles} cycle{monthlyQuote.monthly.totalCycles === 1 ? "" : "s"} · {inr(monthlyQuote.finalPrice)} in total</p>}
        </div>
      ) : null}

      {(selectedPackage || (selectedOffer?.paymentPolicy && selectedOffer.paymentPolicy.mode !== "current")) ? (
        <div role="status" className="rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600 space-y-1">
          {selectedOffer?.paymentPolicy && selectedOffer.paymentPolicy.mode !== "current" ? (
            <p>
              <strong className="text-slate-800">Offer payment rule:</strong>{" "}
              {selectedOffer.paymentPolicy.mode.replaceAll("_", " ")}
              {minimumAdvance != null ? ` (Min advance ${inr(minimumAdvance)})` : ""}
              {selectedOffer.paymentPolicy.mode === "limited_uploads" ? ` (${selectedOffer.paymentPolicy.uploadAllowance} uploads before payment)` : ""}
              {` · due in ${selectedOffer.paymentPolicy.dueDays} day(s)`}
            </p>
          ) : null}
          {selectedPackage ? (
            <p>
              <strong className="text-slate-800">Package grace rule:</strong>{" "}
              {Number(selectedPackage.paymentDueDays || 0) > 0
                ? `${selectedPackage.paymentDueDays} unpaid grace day(s)`
                : "No unpaid grace days"}
              {!isMonthly && Number(selectedPackage.paymentDueDays || 0) > 0
                ? ` · after grace: ${selectedPackage.graceEndAction === "auto_cancel" ? "Auto-cancel if unpaid" : "Keep open"}`
                : ""}
            </p>
          ) : null}
        </div>
      ) : null}

      {selectedPackage ? (
        <p className="text-sm text-slate-600">
          Name <strong className="text-slate-900">{selectedPackage.name}</strong>, category <strong className="text-slate-900">{selectedCategoryEntry?.label || selectedPackage.category}</strong>
          {isMonthly ? "" : <> and first step <strong className="text-slate-900">{startingNodeTitle || "Project Started"}</strong></>} come from the package.
        </p>
      ) : null}

      {showPackageDetails && selectedPackage ? (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/60 p-4" role="dialog" aria-modal="true" aria-label={`${selectedPackage.name} details`}>
          <div className="max-h-[85vh] w-full max-w-lg space-y-5 overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between gap-3">
              <h4 className="text-lg font-bold text-slate-900">{selectedPackage.name} — details</h4>
              <button type="button" aria-label="Close details" onClick={() => setShowPackageDetails(false)} className="flex h-10 w-10 items-center justify-center rounded-full border border-slate-200 text-slate-600 hover:bg-slate-100"><X size={16} /></button>
            </div>
            <section className="space-y-1.5 text-sm">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Price</p>
              <div className="flex justify-between"><span>Regular price</span><span>{inr(selectedRegular)}</span></div>
              {shownPrice != null && selectedRegular > shownPrice ? <div className="flex justify-between text-emerald-700"><span>{selectedOffer?.title || "Discount"}</span><span>− {inr(Math.round((selectedRegular - shownPrice) * 100) / 100)}</span></div> : null}
              <div className="flex justify-between border-t border-slate-200 pt-2 font-bold"><span>Client pays</span><span>{shownPrice != null ? inr(shownPrice) : "…"}</span></div>
            </section>
            {(selectedPackage.inclusions || []).length ? (
              <section className="space-y-1.5 text-sm">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Included</p>
                <ul className="list-disc space-y-1 pl-5 text-slate-700">{selectedPackage.inclusions.map((line, index) => <li key={index}>{line}</li>)}</ul>
              </section>
            ) : null}
            <section className="space-y-1.5 text-sm">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{isMonthly ? "Cycles" : "Payment schedule"}</p>
              {isMonthly
                ? cyclePreview.map(row => <div key={row.installmentNumber} className="flex justify-between"><span>{installmentName(row, cyclePreview.length)}</span><span>{inr(row.amount)}</span></div>)
                : oneTimePreview.length
                  ? oneTimePreview.map(row => <div key={row.installmentNumber} className="flex justify-between"><span>Part {row.installmentNumber}{row.installmentNumber === 1 ? " — now" : ""}</span><span>{inr(row.amount)}</span></div>)
                  : <div className="flex justify-between"><span>One payment</span><span>{inr(quotedPrice)}</span></div>}
            </section>
            {packageTerms.length ? (
              <details className="text-sm text-slate-700">
                <summary className="cursor-pointer font-semibold">Agreed terms ({packageTerms.length})</summary>
                <ul className="mt-2 list-disc space-y-1 pl-5">{packageTerms.map((line, index) => <li key={index}>{line}</li>)}</ul>
              </details>
            ) : null}
          </div>
        </div>
      ) : null}

      <button type="button" className="text-sm font-semibold text-emerald-700 underline" disabled={offersLoading} onClick={() => setCatalogueReload(value => value + 1)}>Refresh packages and offers</button>
    </div>
  );

  // Start date (both modes): when the work really began. Empty = now. Back-dating sets the portal, invoice,
  // payment and client mail to that date (backend adminCreateProjectOrder.js billingDate).
  const startDateField = (
    <div className="mt-5 space-y-1.5">
      <label htmlFor="create-start-date" className={projectFormLabelClassName}>
        Start date <span className="font-normal normal-case tracking-normal text-slate-400">(optional — leave empty for now)</span>
      </label>
      <IstDateTimePicker
        dateId="create-start-date"
        value={startDate}
        onChange={({ iso }) => setStartDate(iso)}
        defaultTime="now"
        maxDate="today"
        disabled={Boolean(selectedReservation)}
        inputClassName={projectFormInputClassName}
        allowClear
        dateAriaLabel="Project start date"
        timeAriaLabel="Project start time (IST)"
      />
      {selectedReservation
        ? <p className="text-sm text-slate-500">A reserved offer starts today; it cannot be back-dated.</p>
        : startDateInvalid
          ? <p role="alert" className="text-sm text-red-600">The start date cannot be in the future.</p>
          : startDateValue
            ? <p className="text-sm text-slate-600">The {isMonthly ? "plan" : "project"}, its invoice, the payment and the client's mail will show {startDateValue.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" })}.</p>
            : null}
      {firstCycleOver ? (
        <p role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
          Cycle 1 ended on {indiaDate(firstCycleEnd)}. The next cycle's bill will be raised at once and the plan paused until it is paid — record that payment after creating, if the client has paid.
        </p>
      ) : null}
      {!isFree ? (
        <div className="pt-3 space-y-1.5">
          <label htmlFor="create-due-date" className={projectFormLabelClassName}>
            Payment due date <span className="font-normal normal-case tracking-normal text-slate-400">(optional — {effectiveDueDays > 0 ? `auto-filled: +${effectiveDueDays} days` : "leave empty for start date"})</span>
          </label>
          <input id="create-due-date" type="date" className={projectFormInputClassName} value={dueDate}
            onChange={event => { setDueDateTouched(true); setDueDate(event.target.value); }} />
          {dueDateInPast ? (
            <p role="alert" className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
              This payment due date is in the past. If payment is not recorded now, set a future due date so reminders and overdue pause work cleanly.
            </p>
          ) : dueDate ? (
            <p className="text-sm text-slate-600">
              Unpaid bill will be due on {indiaDate(`${dueDate}T12:00:00`)}.{dueDateTouched && effectiveDueDays > 0 ? " (Custom override)" : ""}
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );

  return (
    <form onSubmit={step === 2 ? handleSubmit : (event) => event.preventDefault()}>
      <div className="flex items-start justify-between gap-4">
        <div>
          <h3 className="text-lg font-bold text-slate-900">
            {step === 2 ? "Payment Settings" : isPackageMode ? `Create from Package for ${clientName}` : `Create Custom Project for ${clientName}`}
          </h3>
          <p className="mt-1 text-sm text-slate-500">
            {step === 2
              ? "Record the first payment now, or let the client pay later. Step 2 of 2."
              : isPackageMode
              ? "Choose a published package. A one-time package becomes a project; a monthly package becomes a plan."
              : "This creates a working project for this client only. It will not be saved to the project catalog."}
          </p>
        </div>
        <button
          type="button"
          onClick={onCancel}
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-slate-200 text-slate-500 transition hover:bg-white hover:text-slate-700"
          aria-label="Close create project form"
        >
          <X size={16} />
        </button>
      </div>

      {step === 1 ? (
      <>
      {isPackageMode ? packageStepOne : (
      <>
      <div className="mt-6 grid grid-cols-1 gap-5 md:grid-cols-2">
        <div>
          <label className={projectFormLabelClassName}>Category</label>
          <select
            className={projectFormInputClassName}
            value={category}
            onChange={(event) => {
              setCategory(event.target.value);
              // Features are category-scoped, so a selection made for the previous
              // category must not survive into the new one — the backend would drop
              // it anyway and the estimate would silently disagree with the order.
              setSelectedFeatureIds([]);
              setFeatureQuantities({});
            }}
          >
            <option value="">{categoriesLoading ? "Loading categories…" : "Select category"}</option>
            {activeCategories.map((option) => (
              <option key={option.category} value={option.category}>
                {option.label}
              </option>
            ))}
          </select>
          {categoriesError ? (
            <p role="alert" className="mt-1.5 text-sm text-red-600">{categoriesError}</p>
          ) : selectedCategoryEntry && !selectedCategoryEntry.configured ? (
            <p className="mt-1.5 text-sm text-amber-700">No base price is set for this category, so the reference total starts at ₹0. Enter the selling price yourself.</p>
          ) : null}
        </div>

        <div>
          <label className={projectFormLabelClassName}>
            Project Name <span className="font-normal normal-case tracking-normal text-slate-400">(optional)</span>
          </label>
          <input
            type="text"
            className={projectFormInputClassName}
            value={projectName}
            onChange={(event) => setProjectName(event.target.value)}
            placeholder="Defaults to category name"
          />
        </div>

        <div>
          <label className={projectFormLabelClassName}>
            Starting Node Title <span className="font-normal normal-case tracking-normal text-slate-400">(optional)</span>
          </label>
          <input
            type="text"
            className={projectFormInputClassName}
            value={startingNodeTitle}
            onChange={(event) => setStartingNodeTitle(event.target.value)}
            placeholder="Defaults to 'Project Started'"
          />
        </div>

        {category && !categoriesLoading && categoryDescription ? (
          <div className="md:col-span-2 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3">
            <p className="text-sm font-semibold text-slate-500">Category Description</p>
            <p className="mt-1 text-sm text-slate-700">{categoryDescription}</p>
          </div>
        ) : null}


        <div className="md:col-span-2 grid grid-cols-1 gap-5 md:grid-cols-2">
        <div ref={featureDropdownRef}>
          <span className={projectFormLabelClassName}>
            Additional Features / Upgrades
          </span>

          {featuresLoading && (
            <p className="text-xs text-slate-500">Loading available features…</p>
          )}

          {!featuresLoading && featuresError && (
            <p className="text-xs text-red-500">{featuresError}</p>
          )}

          {!featuresLoading && !featuresError && (
            <div className="relative">
              <button
                type="button"
                onClick={() => setIsFeatureDropdownOpen((open) => !open)}
                className={`${projectFormInputClassName} flex items-center justify-between text-left`}
              >
                <span className={selectableFeatures.length === 0 && selectedFeatures.length === 0 ? "text-slate-400" : ""}>
                  {availableFeatures.length === 0
                    ? "No features available"
                    : "Search & select features..."}
                </span>
                <span className="text-slate-400">▾</span>
              </button>

              {isFeatureDropdownOpen && (selectedFeatures.length > 0 || selectableFeatures.length > 0) && (
                <div className="absolute z-10 mt-1 max-h-56 w-full overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-lg">
                  {selectedFeatures.length > 0 && (
                    <div className="flex flex-wrap gap-2 border-b border-slate-100 p-2">
                      {selectedFeatures.map((feature) => {
                        const isQuantityBased = Boolean(feature.isQuantityBased);
                        const quantity = featureQuantities[feature._id] || 1;
                        return (
                          <span
                            key={feature._id}
                            className="inline-flex items-center gap-2 rounded-full border border-emerald-300 bg-emerald-50 py-1 pl-3 pr-2 text-sm font-semibold text-emerald-800"
                          >
                            <span>{feature.serviceName}</span>

                            {typeof feature.sellingPrice === "number" && !isQuantityBased && (
                              <span className="text-emerald-600">₹{feature.sellingPrice}</span>
                            )}

                            {isQuantityBased ? (
                              <span className="flex items-center gap-1.5 rounded-full border border-emerald-300 bg-white px-1.5 py-0.5">
                                <span className="text-xs text-emerald-600">₹{feature.sellingPrice}</span>
                                <button
                                  type="button"
                                  onClick={() => updatePageQuantity(feature._id, -1)}
                                  className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-100 text-emerald-700 transition hover:bg-emerald-200"
                                  aria-label="Decrease page count"
                                >
                                  −
                                </button>
                                <span className="w-5 text-center text-sm">{quantity}</span>
                                <button
                                  type="button"
                                  onClick={() => updatePageQuantity(feature._id, 1)}
                                  className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-100 text-emerald-700 transition hover:bg-emerald-200"
                                  aria-label="Increase page count"
                                >
                                  +
                                </button>
                              </span>
                            ) : null}

                            <button
                              type="button"
                              onClick={() => toggleFeature(feature._id)}
                              className="flex h-5 w-5 items-center justify-center rounded-full text-emerald-500 transition hover:bg-red-100 hover:text-red-600"
                              aria-label={`Remove ${feature.serviceName}`}
                            >
                              ×
                            </button>
                          </span>
                        );
                      })}
                    </div>
                  )}
                  {selectableFeatures.map((feature) => (
                    <button
                      key={feature._id}
                      type="button"
                      onClick={() => toggleFeature(feature._id)}
                      className="flex w-full items-center justify-between px-3 py-2 text-left text-base text-black transition hover:bg-emerald-50"
                    >
                      <span>{feature.serviceName}</span>
                      {typeof feature.sellingPrice === "number" && (
                        <span className="text-base font-semibold text-slate-600">₹{feature.sellingPrice}</span>
                      )}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {selectedFeatures.length > 0 && (
            <p className="mt-2 text-sm font-semibold text-slate-600">
              Features total: ₹{featuresTotal.toLocaleString("en-IN")}
            </p>
          )}
        </div>

        <div>
          <label className={projectFormLabelClassName}>
            Selling Price <span className="font-normal normal-case tracking-normal text-slate-400">(what the client pays)</span>
          </label>
          <input
            type="number"
            min={0}
            className={projectFormInputClassName}
            value={sellingPrice}
            step="0.01"
            onChange={(event) => handleSellingPriceChange(event.target.value)}
            readOnly={isMonthly}
            placeholder="e.g. 12000"
          />
          {isPricedSelection && adjustmentAmount !== 0 ? (
            <div className="mt-2 space-y-1.5">
              <p className="text-sm font-semibold text-slate-600">
                Price adjustment: {adjustmentAmount > 0 ? "+" : "−"}₹{Math.abs(adjustmentAmount).toLocaleString("en-IN")} (calculated ₹{quotedPrice.toLocaleString("en-IN")})
              </p>
              <input aria-label="Adjustment label" className={projectFormInputClassName} maxLength={120} value={adjustmentLabel} onChange={event => setAdjustmentLabel(event.target.value)} placeholder="Label shown on the invoice, e.g. Extra custom work" />
            </div>
          ) : null}
          {hasSellingPrice && Number(sellingPrice) < referenceTotal ? (
            <p className="mt-1.5 text-sm font-semibold text-emerald-600">
              Discount: ₹{(referenceTotal - Number(sellingPrice)).toLocaleString("en-IN")}
              {isFree ? " (100% — FREE project)" : ""}
            </p>
          ) : null}
          {isFree ? (
            <p className="mt-1 text-sm text-slate-500">
              Nothing to collect — the project starts right away with a FREE invoice.
            </p>
          ) : null}
        </div>
        </div>
      </div>

      <div className="mt-5 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3">
        <p className="text-sm font-semibold text-slate-600">
          Reference Total: Scope Price (₹{Number(selectedRegular).toLocaleString("en-IN")}) + Features (₹{featuresTotal.toLocaleString("en-IN")}) = ₹{referenceTotal.toLocaleString("en-IN")}
        </p>
      </div>

      {!isFree && isMonthly ? (
      <div className="mt-6 border-t border-slate-200 pt-5">
        <label className={projectFormLabelClassName}>Payment Type</label>
        <p className="text-sm text-slate-600">Per billing cycle: {cyclePreview.length} payment{cyclePreview.length === 1 ? '' : 's'} of ₹{(monthlyQuote?.monthly.cyclePrice || 0).toLocaleString('en-IN')}, each due on its date. Work pauses while a cycle is unpaid.</p>
      </div>
      ) : !isFree ? (
      <div className="mt-6 border-t border-slate-200 pt-5">
        <label className={projectFormLabelClassName}>Payment Type</label>
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => setPaymentType("full")}
            className={[
              "rounded-2xl border px-4 py-2.5 text-sm font-semibold transition",
              paymentType === "full"
                ? "border-emerald-400 bg-emerald-50 text-emerald-700"
                : "border-slate-200 bg-white text-slate-600 hover:bg-slate-100",
            ].join(" ")}
          >
            One-time (Full)
          </button>
          <button
            type="button"
            onClick={() => setPaymentType("partial")}
            className={[
              "rounded-2xl border px-4 py-2.5 text-sm font-semibold transition",
              paymentType === "partial"
                ? "border-emerald-400 bg-emerald-50 text-emerald-700"
                : "border-slate-200 bg-white text-slate-600 hover:bg-slate-100",
            ].join(" ")}
          >
            Partial (Installments)
          </button>
        </div>

        {paymentType === "partial" ? (
          <div className="mt-4 max-w-xs">
            <label className={projectFormLabelClassName}>Number of Installments</label>
            <select
              className={projectFormInputClassName}
              value={installmentCount}
              onChange={(event) => setInstallmentCount(event.target.value)}
            >
              <option value="2">2</option>
              <option value="3">3</option>
            </select>
          </div>
        ) : null}
      </div>
      ) : null}
      </>
      )}

      {startDateField}

      <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <button
          type="button"
          onClick={onCancel}
          disabled={isSubmitting}
          className="inline-flex items-center justify-center rounded-2xl border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-700 transition hover:bg-white disabled:cursor-not-allowed disabled:opacity-70"
        >
          Cancel
        </button>
        {isFree ? (
          <button
            type="button"
            onClick={handleSubmit}
            disabled={isSubmitting}
            className="inline-flex items-center justify-center gap-2 rounded-2xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-70"
          >
            {isSubmitting ? (
              <>
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                Creating...
              </>
            ) : (
              <>
                <Save size={16} />
                Create FREE Project
              </>
            )}
          </button>
        ) : (
          <button
            type="button"
            onClick={handleGoToPaymentStep}
            className="inline-flex items-center justify-center gap-2 rounded-2xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white transition hover:bg-slate-800"
          >
            Next: Payment Settings
          </button>
        )}
      </div>
      </>
      ) : (
      <>
      <div className="mt-6 space-y-5">
        <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3">
          <p className="text-sm font-semibold text-slate-500">Amount Due Now</p>
          <p className="mt-1 text-2xl font-bold text-slate-900">₹{firstInstallmentAmount.toLocaleString("en-IN")}</p>
          <p className="mt-1 text-xs text-slate-500">
            {isMonthly
              ? `Cycle 1 of ${cyclePreview.length} — each next cycle is due on its date.`
              : usingAdvanceSplit
              ? `Advance payment (Min ${inr(minimumAdvance)}) — installment 1 of ${oneTimePreview.length || installmentCount}; remaining stays unpaid.`
              : paymentType === "partial"
              ? `Installment 1 of ${installmentCount} — remaining installments stay unpaid and can be recorded later.`
              : "Full project amount (one-time payment)."}
          </p>
        </div>

        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => setPaymentAction("record")}
            className={[
              "rounded-2xl border px-4 py-2.5 text-sm font-semibold transition",
              paymentAction === "record"
                ? "border-emerald-400 bg-emerald-50 text-emerald-700"
                : "border-slate-200 bg-white text-slate-600 hover:bg-slate-100",
            ].join(" ")}
          >
            Record Payment Now
          </button>
          <button
            type="button"
            onClick={() => setPaymentAction("skip")}
            className={[
              "rounded-2xl border px-4 py-2.5 text-sm font-semibold transition",
              paymentAction === "skip"
                ? "border-emerald-400 bg-emerald-50 text-emerald-700"
                : "border-slate-200 bg-white text-slate-600 hover:bg-slate-100",
            ].join(" ")}
          >
            Just Add Project, Let Client Pay the Bill
          </button>
        </div>

        {paymentAction === "record" ? (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            <PaymentMethodFields
              entry={paymentEntry}
              onChange={setPaymentEntry}
              disabled={isSubmitting}
              labelClassName={projectFormLabelClassName}
              inputClassName={projectFormInputClassName}
            />
            <div className="md:col-span-2">
              <label htmlFor="create-payment-date" className={projectFormLabelClassName}>
                Payment Date <span className="font-normal normal-case tracking-normal text-slate-400">(optional — leave empty for now)</span>
              </label>
              <IstDateTimePicker
                dateId="create-payment-date"
                value={paymentDate}
                onChange={({ iso }) => setPaymentDate(iso)}
                defaultTime="now"
                maxDate="today"
                disabled={isSubmitting}
                inputClassName={projectFormInputClassName}
                allowClear
                dateAriaLabel="Payment date"
                timeAriaLabel="Payment time (IST)"
              />
            </div>
            <div className="md:col-span-2">
              <label className={projectFormLabelClassName}>
                Note <span className="font-normal normal-case tracking-normal text-slate-400">(internal only, not shown to client)</span>
              </label>
              <textarea
                rows={3}
                className={projectFormInputClassName}
                value={paymentNotes}
                onChange={(event) => setPaymentNotes(event.target.value)}
                placeholder="e.g. Collected cash in person"
              />
            </div>
          </div>
        ) : (
          <p className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
            {["limited_uploads", "pay_later"].includes(selectedOffer?.paymentPolicy?.mode)
              ? `The project starts approved under the package's ${selectedOffer.paymentPolicy.mode.replaceAll("_", " ")} terms with an unpaid bill.`
              : "The project will be prepared with an unpaid bill. It becomes approved when payment is recorded."}
          </p>
        )}
      </div>

      <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-between">
        <button
          type="button"
          onClick={() => setStep(1)}
          disabled={isSubmitting}
          className="inline-flex items-center justify-center rounded-2xl border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-700 transition hover:bg-white disabled:cursor-not-allowed disabled:opacity-70"
        >
          Back
        </button>
        <button
          type="submit"
          disabled={isSubmitting}
          className="inline-flex items-center justify-center gap-2 rounded-2xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-70"
        >
          {isSubmitting ? (
            <>
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
              Creating...
            </>
          ) : (
            <>
              <Save size={16} />
              {isMonthly ? "Start Plan" : "Create Project"}
            </>
          )}
        </button>
      </div>
      </>
      )}
    </form>
  );
};

const WorkspaceDetailSubpage = ({
  customerId,
  customer,
  projectOrders = [],
  item,
  // False until this record's own full read has arrived: what shows is the list row, so nothing
  // that acts on the record opens. Payment facts also need the workspace read (workspaceLoading).
  ready = true,
  workspaceLoading = false,
  onRetry,
  loading,
  error,
  onBack,
  onDelete,
  onCancel,
  onSwitch,
  deletingOrderId,
  cancellingOrderId,
  getStatusLabel,
  getBadgeClassName,
  formatDateTime,
  backLabel,
  detailLabel,
  view = null,
  onOpenView,
  onCloseView,
  selectedCheckpointId,
  onSelectCheckpoint,
  onSoftRefresh,
  onPaymentChanged,
  onOpenPaymentRecord,
  allInvoices = [],
  allTransactions = [],
  submissions = [],
  submissionsLoading = false,
  submissionsError = "",
  onSetUploadStatus,
  onRetryDelivery,
  uploadStatusBusyId = "",
  onUploadsChanged,
  uploadLinks = null,
  uploadLinksLoading = false,
  uploadLinksLoadingMore = false,
  uploadLinksHasMore = false,
  uploadLinksError = "",
  uploadLinkMode = "single",
  setUploadLinkMode,
  generatedUploadLink = "",
  uploadLinkGenerating = false,
  uploadLinkRevokingId = "",
  onGenerateUploadLink,
  onCopyUploadLink,
  onRevokeUploadLink,
  onLoadMoreUploadLinks,
  onRefreshUploadLinks,
}) => {
  const [downloadingUploadId, setDownloadingUploadId] = useState("");
  const submissionsPendingCount = (submissions || []).filter(
    (entry) => entry?.status === "pending",
  ).length;

  // The zip is fetched rather than linked to, so the session cookie travels — see
  // helpers/downloadFile.js. One upload at a time; the button reports which.
  const handleUploadDownload = async (attempt) => {
    if (!attempt?.id || downloadingUploadId) return;
    try {
      setDownloadingUploadId(attempt.id);
      // Same name the server sets in Content-Disposition, which a blob download cannot read.
      await downloadAuthenticatedFile(
        `${SummaryApi.downloadUploadZip.url}/${attempt.id}/download`,
        `uploaded-data-${attempt.id}.zip`,
      );
      toast.success("Download started");
      // Downloading a pending plan upload marks it In progress on the server, and the first
      // admin download of any upload clears it from the Uploaded Data count.
      if (attempt.isNew || (attempt.isPlanUpload && attempt.status === "pending")) onUploadsChanged?.();
    } catch (error) {
      toast.error(error.message || "Failed to download files");
    } finally {
      setDownloadingUploadId("");
    }
  };

  const itemStatus = getStatusLabel(item);
  const isProjectDetail = detailLabel === "Project";

  // SSOT per-order ledger: filter the client's invoices + transactions down to THIS order,
  // then merge/dedup with the same buildLedgerItems() helper the Payment & Invoices tab uses.
  // transaction.orderId is a plain ObjectId; invoice.orderId is populated ({_id,...}) — handle both.
  const sameOrder = (ref) => String(ref?._id || ref) === String(item?._id);
  const orderTransactions = (allTransactions || []).filter((txn) => sameOrder(txn.orderId));
  const allNodes = item?.projectNodes || [];
  const activeRun = (item?.projectRuns || []).find((run) => run.status === "active") || null;
  const runNodes = activeRun ? allNodes.filter((node) => node.runId === activeRun.runId) : allNodes;
  const [updateMode, setUpdateMode] = useState(true);
  const [selectedNodeKeys, setSelectedNodeKeys] = useState([]);
  const [selectionAnchorKey, setSelectionAnchorKey] = useState(null);
  const [focusedNodeKey, setFocusedNodeKey] = useState(null);
  const nodeRowRefs = useRef({});
  const [previewState, setPreviewState] = useState(null);
  const [moreOpen, setMoreOpen] = useState(false);
  const [popup, setPopup] = useState(null); // null | "info" | "website-url" | "website-zip"
  const moreRef = useRef(null);
  const [resetPreviewOpen, setResetPreviewOpen] = useState(false);
  const [resetStartingTitle, setResetStartingTitle] = useState("");
  const [nodeActionNotice, setNodeActionNotice] = useState("");
  const [isNodeActionSubmitting, setIsNodeActionSubmitting] = useState(false);
  const [editingNodeKey, setEditingNodeKey] = useState(null);

  // Approval bar state — only for the gap approveProjectOrder.js exists to close: a "Pay Later"
  // (decide_later) order that is pending-approval with NO transaction at all, so there is nothing
  // for the normal transaction-approval flow to act on (see approveProjectOrder.js's header
  // comment). A customer order that already has a pending transaction (full/installment payment
  // via wallet+UPI) is a DIFFERENT case — that payment already exists as a real transaction record
  // and must be approved/rejected from the Payment & Invoices tab (transactionApprovalController),
  // not waved through here with "Approve without Payment" / a duplicate "Record Payment" write.
  const hasPendingTransaction = orderTransactions.some((txn) => txn.status === "pending");
  const isPendingApproval = item?.orderVisibility === "pending-approval" && !hasPendingTransaction;
  const approvalTotalAmount = Number(item?.totalAmount ?? item?.price ?? 0);
  const approvalMinAdvance = resolveOrderMinimumAdvance(item, approvalTotalAmount);
  const [approvalMode, setApprovalMode] = useState(null); // null | "record"
  const [approvalEntry, setApprovalEntry] = useState(() => createPaymentEntry());
  const [approvalNotes, setApprovalNotes] = useState("");
  const [approvalPaymentDate, setApprovalPaymentDate] = useState("");
  const [approvalAdvanceAmount, setApprovalAdvanceAmount] = useState("");
  const [approvalInstallmentCount, setApprovalInstallmentCount] = useState("2");
  const [approvalSubmitting, setApprovalSubmitting] = useState(false);

  useEffect(() => {
    setApprovalAdvanceAmount(approvalMinAdvance != null ? String(approvalMinAdvance) : "");
    setApprovalInstallmentCount("2");
  }, [item?._id, approvalMinAdvance]);

  const submitApproval = async (mode) => {
    const entryError = mode === "approve_with_payment" ? getPaymentEntryError(approvalEntry) : "";
    if (entryError) {
      toast.error(entryError);
      return;
    }
    const approvalAdvanceCheck =
      mode === "approve_with_payment" && approvalMinAdvance != null
        ? parseAndValidateAdvanceInput(approvalAdvanceAmount, approvalMinAdvance, approvalTotalAmount)
        : { amount: undefined, error: "" };
    if (approvalAdvanceCheck.error) {
      toast.error(approvalAdvanceCheck.error);
      return;
    }
    if (mode === "approve_with_payment" && approvalPaymentDate) {
      const parsed = new Date(approvalPaymentDate);
      if (!Number.isFinite(parsed.getTime()) || parsed.getTime() > Date.now() + 60000) {
        toast.error("The payment date cannot be in the future.");
        return;
      }
    }
    const payment = toPaymentRequest(approvalEntry);
    setApprovalSubmitting(true);
    try {
      const response = await fetch(`${SummaryApi.approveProjectOrder.url}/${item._id}/approval`, {
        method: SummaryApi.approveProjectOrder.method.toUpperCase(),
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode,
          paymentMethod: mode === "approve_with_payment" ? payment.paymentMethod : undefined,
          transactionReference: mode === "approve_with_payment" ? payment.reference : undefined,
          paymentDetails: mode === "approve_with_payment" ? payment.paymentDetails : undefined,
          notes: mode === "approve_with_payment" ? approvalNotes : undefined,
          paymentDate: mode === "approve_with_payment" && approvalPaymentDate ? new Date(approvalPaymentDate).toISOString() : undefined,
          ...(mode === "approve_with_payment" && approvalAdvanceCheck.amount !== undefined
            ? { advanceAmount: approvalAdvanceCheck.amount, installmentCount: Number(approvalInstallmentCount) }
            : {}),
        }),
      });
      const result = await response.json();
      if (!result.success) throw new Error(result.message || "Approval action failed");
      toast.success(result.message || "Done");
      setApprovalMode(null);
      setApprovalEntry(createPaymentEntry());
      setApprovalNotes("");
      setApprovalPaymentDate("");
      onSoftRefresh?.();
    } catch (approvalError) {
      toast.error(approvalError.message || "Approval action failed");
    } finally {
      setApprovalSubmitting(false);
    }
  };

  const displayedNodes = [...runNodes].reverse();
  const displayedNodeKeys = displayedNodes.map((node) => getNodeSelectionKey(node));
  const activeNodes = runNodes.filter((node) => node.status === "active");
  const currentProjectProgress = item?.projectProgress || 0;
  const allNodesCompleted = activeNodes.length > 0 && currentProjectProgress >= 100;

  useEffect(() => {
    setUpdateMode(true);
    setSelectedNodeKeys([]);
    setSelectionAnchorKey(null);
    setFocusedNodeKey(null);
    setMoreOpen(false);
    setPopup(null);
    setResetPreviewOpen(false);
    setResetStartingTitle("");
    setNodeActionNotice("");
    setEditingNodeKey(null);
    setApprovalMode(null);
    setApprovalEntry(createPaymentEntry());
    setApprovalNotes("");
  }, [item?._id]);

  // The preview panel stays mounted across this project's own views, so only leaving the project
  // would cancel a running upload.
  const previewUploading = Boolean(previewState?.uploading);
  const leaveBlocker = useBlocker(({ currentLocation, nextLocation }) => previewUploading && !(
    nextLocation.pathname === currentLocation.pathname
    && new URLSearchParams(nextLocation.search).get("project") === String(item?._id)
  ));
  useEffect(() => {
    if (leaveBlocker.state !== "blocked") return;
    if (window.confirm("A website upload is running. Leaving this project will cancel it. Leave anyway?")) leaveBlocker.proceed();
    else leaveBlocker.reset();
  }, [leaveBlocker]);
  useEffect(() => {
    if (!previewUploading) return undefined;
    const warn = (event) => { event.preventDefault(); event.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [previewUploading]);
  useEffect(() => {
    if (!moreOpen && !popup) return undefined;
    const closeOnOutside = (event) => { if (!moreRef.current?.contains(event.target)) setMoreOpen(false); };
    const closeOnEscape = (event) => { if (event.key === "Escape") { setMoreOpen(false); setPopup(null); } };
    document.addEventListener("mousedown", closeOnOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("mousedown", closeOnOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [moreOpen, popup]);

  const getNodeSelectionRange = (selectionKey) => {
    const anchorIndex = displayedNodeKeys.indexOf(selectionAnchorKey);
    const targetIndex = displayedNodeKeys.indexOf(selectionKey);
    if (anchorIndex < 0 || targetIndex < 0) return [selectionKey];
    const rangeStart = Math.min(anchorIndex, targetIndex);
    const rangeEnd = Math.max(anchorIndex, targetIndex);
    return displayedNodeKeys.slice(rangeStart, rangeEnd + 1);
  };
  const toggleNodeSelection = (selectionKey) => {
    setSelectedNodeKeys((current) => (
      current.includes(selectionKey)
        ? current.filter((key) => key !== selectionKey)
        : [...current, selectionKey]
    ));
    setSelectionAnchorKey(selectionKey);
  };
  const selectNodeFromList = (selectionKey, { ctrlKey = false, shiftKey = false } = {}) => {
    setFocusedNodeKey(selectionKey);
    if (shiftKey && selectionAnchorKey) {
      const selectedRange = getNodeSelectionRange(selectionKey);
      setSelectedNodeKeys((current) => (
        ctrlKey ? [...new Set([...current, ...selectedRange])] : selectedRange
      ));
    } else if (ctrlKey) {
      setSelectedNodeKeys((current) => (
        current.includes(selectionKey)
          ? current.filter((key) => key !== selectionKey)
          : [...current, selectionKey]
      ));
      setSelectionAnchorKey(selectionKey);
    } else {
      setSelectedNodeKeys([selectionKey]);
      setSelectionAnchorKey(selectionKey);
    }
    setUpdateMode(false);
    setEditingNodeKey(null);
    onSelectCheckpoint?.(selectionKey);
  };

  const callNodeApi = async (apiConfig, pathSuffix, body) => {
    const response = await fetch(`${apiConfig.url}/${item._id}/nodes${pathSuffix}`, {
      method: apiConfig.method.toUpperCase(),
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const result = await response.json();
    if (!result.success) throw new Error(result.message || "Node action failed");
    return result;
  };

  const nodeRequestRef = useRef(null);
  const [messageRetryNodeId, setMessageRetryNodeId] = useState(null);
  const handleAddNode = async (title, percentage, message) => {
    if (nodeRequestRef.current?.busy) return false;
    const signature = JSON.stringify([item._id, title, percentage, message]);
    if (nodeRequestRef.current?.signature !== signature) nodeRequestRef.current = { signature, requestId: crypto.randomUUID() };
    nodeRequestRef.current.busy = true;
    setIsNodeActionSubmitting(true);
    setNodeActionNotice("");
    try {
      const result = await callNodeApi(SummaryApi.createProjectNode, "", {
        title, cumulativeProgress: Number(percentage), message: message || undefined,
        requestId: nodeRequestRef.current.requestId,
      });
      setMessageRetryNodeId(result.emailStatus === "unavailable" ? result.savedNodeId : null);
      if (["disabled-or-unavailable", "no-recipient", "unavailable"].includes(result.emailStatus))
        setNodeActionNotice(`Node saved. Message ${result.emailStatus === "unavailable" ? "preparation failed; retry below" : "is unavailable; check communication policy and customer contacts"}.`);
      if (result.serviceActivationPending) setNodeActionNotice("Node saved. Follow-up service activation needs attention.");
      toast.success("Node saved successfully.");
      nodeRequestRef.current = null;
      onSoftRefresh?.();
      return true;
    } catch (nodeError) {
      toast.error(nodeError.message || "Could not confirm node save. Retry the same details safely.");
      return false;
    } finally {
      if (nodeRequestRef.current) nodeRequestRef.current.busy = false;
      setIsNodeActionSubmitting(false);
    }
  };
  const retryNodeMessage = async (nodeId = messageRetryNodeId) => {
    setIsNodeActionSubmitting(true);
    try {
      const result = await callNodeApi(SummaryApi.createProjectNode, "/message", { nodeId });
      if (result.emailStatus === "unavailable") throw new Error("Message preparation is still unavailable");
      setMessageRetryNodeId(null);
      setNodeActionNotice(result.emailStatus ? `Message status: ${result.emailStatus}` : "Message prepared.");
    } catch (error) { toast.error(error.message); }
    finally { setIsNodeActionSubmitting(false); }
  };

  const handleStartEditNode = (selectionKey) => {
    setEditingNodeKey(selectionKey);
    setUpdateMode(true);
  };

  const handleCancelEditNode = () => {
    setEditingNodeKey(null);
  };

  const handleSaveCorrection = async (editingNode, title, percentage, message) => {
    setIsNodeActionSubmitting(true);
    setNodeActionNotice("");
    try {
      await callNodeApi(SummaryApi.editProjectNode, "/edit", {
        nodeId: editingNode.nodeId,
        title,
        cumulativeProgress: Number(percentage),
        message: message || undefined,
      });
      toast.success("Node updated successfully.");
      setEditingNodeKey(null);
      onSoftRefresh?.();
    } catch (nodeError) {
      console.error("Error updating project node:", nodeError);
      toast.error(nodeError.message || "Failed to update node");
    } finally {
      setIsNodeActionSubmitting(false);
    }
  };

  const handleDeleteSelectedNodes = async () => {
    const nodeIds = selectedNodeKeys.filter((key) => {
      const node = runNodes.find((candidate) => getNodeSelectionKey(candidate) === key);
      return node?.status === "active";
    });
    if (nodeIds.length === 0) return;

    setIsNodeActionSubmitting(true);
    try {
      await callNodeApi(SummaryApi.deleteProjectNodes, "/delete", { nodeIds });
      toast.success(`${nodeIds.length} node(s) deleted.`);
      setSelectedNodeKeys([]);
      setSelectionAnchorKey(null);
      setFocusedNodeKey(null);
      onSoftRefresh?.();
    } catch (nodeError) {
      console.error("Error deleting project nodes:", nodeError);
      toast.error(nodeError.message || "Failed to delete node(s)");
    } finally {
      setIsNodeActionSubmitting(false);
    }
  };

  const handleRestoreSelectedNodes = async () => {
    const nodeIds = selectedNodeKeys.filter((key) => {
      const node = runNodes.find((candidate) => getNodeSelectionKey(candidate) === key);
      return node?.status === "deleted";
    });
    if (nodeIds.length === 0) return;

    setIsNodeActionSubmitting(true);
    try {
      await callNodeApi(SummaryApi.restoreProjectNodes, "/restore", { nodeIds });
      toast.success(`${nodeIds.length} node(s) restored.`);
      onSoftRefresh?.();
    } catch (nodeError) {
      console.error("Error restoring project nodes:", nodeError);
      toast.error(nodeError.message || "Failed to restore node(s)");
    } finally {
      setIsNodeActionSubmitting(false);
    }
  };

  const handleToggleVisibilitySelectedNodes = async (visibleToClient) => {
    const nodeIds = selectedNodeKeys.filter((key) =>
      runNodes.some((candidate) => getNodeSelectionKey(candidate) === key)
    );
    if (nodeIds.length === 0) return;

    setIsNodeActionSubmitting(true);
    try {
      await callNodeApi(SummaryApi.setProjectNodeVisibility, "/visibility", { nodeIds, visibleToClient });
      toast.success(`${nodeIds.length} node(s) updated.`);
      onSoftRefresh?.();
    } catch (nodeError) {
      console.error("Error updating project node visibility:", nodeError);
      toast.error(nodeError.message || "Failed to update visibility");
    } finally {
      setIsNodeActionSubmitting(false);
    }
  };

  const handleResetTimeline = async () => {
    if (!resetStartingTitle.trim()) {
      toast.error("Starting node title is required to reset.");
      return;
    }
    setIsNodeActionSubmitting(true);
    try {
      await callNodeApi(SummaryApi.resetProjectNodes, "/reset", {
        startingNodeTitle: resetStartingTitle.trim(),
      });
      toast.success("Project timeline reset.");
      setResetPreviewOpen(false);
      setResetStartingTitle("");
      setSelectedNodeKeys([]);
      onSoftRefresh?.();
    } catch (nodeError) {
      console.error("Error resetting project timeline:", nodeError);
      toast.error(nodeError.message || "Failed to reset project timeline");
    } finally {
      setIsNodeActionSubmitting(false);
    }
  };

  const selectedNode =
    runNodes.find((node) => getNodeSelectionKey(node) === selectedCheckpointId) ||
    activeNodes[activeNodes.length - 1] ||
    runNodes[runNodes.length - 1] ||
    null;
  const selectedNodeStates = selectedNodeKeys.map(
    (key) => runNodes.find((node) => getNodeSelectionKey(node) === key) || {}
  );
  const hasSelectedActiveNodes = selectedNodeStates.some((node) => node.status === "active");
  const hasSelectedInactiveNodes = selectedNodeStates.some((node) => node.status === "deleted");
  const selectedNodesAreHiddenForClient = selectedNodeStates.length > 0 && selectedNodeStates.every(
    (node) => node.visibleToClient === false
  );

  const editingNodeForDetail = editingNodeKey
    ? runNodes.find((node) => getNodeSelectionKey(node) === editingNodeKey) || null
    : null;
  const editBounds = editingNodeForDetail
    ? (() => {
        // activeNodes is already in creation order; the run's first active node
        // is the 0% starting node, and neighbours define the editable band.
        const targetIndex = activeNodes.findIndex(
          (node) => getNodeSelectionKey(node) === editingNodeKey
        );
        const lowerNeighbor = targetIndex > 0 ? activeNodes[targetIndex - 1] : null;
        const upperNeighbor = targetIndex >= 0 ? activeNodes[targetIndex + 1] : null;
        return {
          isStartingNode: targetIndex === 0,
          lowerBound: lowerNeighbor ? Number(lowerNeighbor.cumulativeProgress) || 0 : 0,
          upperBound: upperNeighbor ? Number(upperNeighbor.cumulativeProgress) || 0 : null,
        };
      })()
    : null;

  const isUploadLinkEligible = Boolean(
    item?.isWebsiteProject === true
    || (item?.isServicePlan === true && (item?.servicePlanSnapshot?.capability === "upload_data" || item?.servicePlanSnapshot?.serviceBehavior === "portal_access_control"))
  );

  const inlineUploadLinksSection = isUploadLinkEligible ? (
    <div className="border-b border-slate-200 pb-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h3 className="text-base font-bold text-slate-900">Upload Link</h3>
          <p className="mt-0.5 text-xs text-slate-500">
            Generate a secure upload-only link for this {detailLabel.toLowerCase()}. Generating again replaces any active link.
            {" "}
            <span className="font-medium text-slate-700">
              {customer?.allowLoginFreeUploadLinks ? "Login-free allowed." : "Requires client credential verification."}
            </span>
          </p>
        </div>
        <button
          type="button"
          onClick={onRefreshUploadLinks}
          disabled={uploadLinksLoading || uploadLinksLoadingMore}
          className="text-xs font-semibold text-slate-600 hover:text-slate-900 disabled:opacity-50"
        >
          Refresh links
        </button>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <select
          aria-label="Upload link usage"
          value={uploadLinkMode}
          onChange={(event) => setUploadLinkMode?.(event.target.value)}
          className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800"
        >
          <option value="single">Single use</option>
          <option value="multiple">Multiple use</option>
        </select>
        <button
          type="button"
          disabled={!item?._id || uploadLinkGenerating}
          onClick={() => onGenerateUploadLink?.(item._id)}
          className="rounded-lg bg-slate-900 px-3.5 py-2 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-50"
        >
          {uploadLinkGenerating ? "Generating…" : "Generate / Regenerate"}
        </button>
      </div>

      {generatedUploadLink ? (
        <div className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50/70 p-3">
          <p className="text-xs font-semibold text-emerald-900">New link — copy now (shown only once)</p>
          <div className="mt-1.5 flex gap-2">
            <input readOnly value={generatedUploadLink} className="min-w-0 flex-1 rounded-lg border border-emerald-200 bg-white px-2.5 py-1.5 text-xs text-slate-700" />
            <button type="button" onClick={onCopyUploadLink} className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700">
              <Copy size={13} />
              Copy
            </button>
          </div>
        </div>
      ) : null}

      {uploadLinksLoading ? (
        <p className="mt-3 text-xs text-slate-500">Loading links…</p>
      ) : uploadLinksError && !(uploadLinks || []).length ? (
        <p className="mt-3 text-xs text-rose-600">{uploadLinksError}</p>
      ) : (uploadLinks || []).length > 0 ? (
        <div className="mt-3 divide-y divide-slate-100 rounded-lg border border-slate-200 bg-slate-50/40">
          {uploadLinks.map((link) => (
            <div key={link._id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs">
              <span className="text-slate-700">
                <strong className="font-semibold text-slate-900">{link.mode === "single" ? "Single use" : "Multiple use"}</strong>
                {" · "}
                {link.status}
                {" · "}
                Used {link.useCount || 0} time(s)
              </span>
              {link.status === "active" ? (
                <button
                  type="button"
                  onClick={() => onRevokeUploadLink?.(link._id)}
                  disabled={uploadLinkRevokingId === link._id}
                  className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-white px-2.5 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50"
                >
                  <Ban size={12} />
                  {uploadLinkRevokingId === link._id ? "Revoking…" : "Revoke"}
                </button>
              ) : null}
            </div>
          ))}
          {uploadLinksHasMore ? (
            <button type="button" onClick={onLoadMoreUploadLinks} disabled={uploadLinksLoadingMore} className="w-full py-2 text-xs font-semibold text-slate-600 hover:text-slate-900 disabled:opacity-50">
              {uploadLinksLoadingMore ? "Loading…" : "Load more links"}
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  ) : null;

  const uploadsSection = (
    <div className="rounded-xl border border-slate-200 bg-white p-5">
      {inlineUploadLinksSection}
      <ClientSubmissionsPanel
        embedded
        submissions={submissions}
        loading={submissionsLoading}
        error={submissionsError}
        recordLabel={detailLabel}
        onDownload={handleUploadDownload}
        downloadingId={downloadingUploadId}
        onSetStatus={onSetUploadStatus}
        statusBusyId={uploadStatusBusyId}
        onRetryDelivery={onRetryDelivery}
        newCount={isProjectDetail ? Number(item?.newUploadsCount || 0) : null}
      />
    </div>
  );

  const paymentsSectionRef = useRef(null);
  const scrollToPayments = () => {
    paymentsSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  useEffect(() => {
    if (view !== "payments") return;
    const timer = window.setTimeout(() => {
      paymentsSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 60);
    return () => window.clearTimeout(timer);
  }, [view, item?._id]);

  const actionablePaymentsSection = (
    <div ref={paymentsSectionRef} id="payments-section" className="scroll-mt-4 space-y-4">
      <PaymentOrderHistorySubpage
        embedded
        customerId={customerId}
        orderId={item?._id}
        onPaymentChanged={onPaymentChanged}
        onOpenRecordDetail={onOpenPaymentRecord}
      />
      {isProjectDetail && customerId && item?._id ? (
        <ReservedOffersPanel
          customerId={customerId}
          projects={projectOrders}
          projectId={item._id}
          onChanged={onPaymentChanged}
        />
      ) : null}
    </div>
  );

  const safeProjectUrl = getSafeProjectUrl(item?.projectLink);
  const pendingPaymentsCount = workspaceLoading ? 0 : orderTransactions.filter((txn) => txn.status === "pending").length;
  const subTabClass = (active) => [
    "relative -mb-px border-b-2 px-3 py-2.5 text-sm font-semibold transition whitespace-nowrap",
    active ? "border-slate-900 text-slate-900" : "border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-800",
  ].join(" ");

  const activePlanSubTab = view === "uploads" ? "uploads" : "overview";
  const setPlanSubTab = (nextTab) => onOpenView?.(nextTab === "overview" ? null : nextTab);
  const planUnpaidInvoicesCount = workspaceLoading || isProjectDetail
    ? 0
    : (allInvoices || []).filter((inv) => sameOrder(inv.orderId) && inv.invoiceType !== "project" && ["unpaid", "partially_paid", "overdue"].includes(inv.status) && Number(inv.amount || 0) > Number(inv.amountPaid || 0)).length;

  if (!isProjectDetail) {
    return (
      <div className="space-y-5">
        <div className="rounded-xl border border-slate-200 bg-white">
          <div className="flex flex-wrap items-center gap-3 px-5 pt-4 pb-3">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
            >
              <ArrowLeft size={15} />
              Back
            </button>
            <div className="min-w-0 flex-1">
              <h2 className="truncate text-xl font-bold text-slate-900">
                {!ready && !item?.orderState ? "..." : getWorkspaceItemName(item) || `${detailLabel} Details`}
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Plan · {itemStatus}
                {item?.createdAt ? ` · Started ${formatDateTime(item.createdAt)}` : ""}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {safeProjectUrl ? (
                <a
                  href={safeProjectUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                >
                  <ExternalLink size={14} />
                  View Project
                </a>
              ) : null}
              {onSwitch && canSwitchOrder(item) ? (
                <button
                  type="button"
                  onClick={() => onSwitch(item)}
                  disabled={!ready}
                  className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-100 disabled:opacity-50"
                  title="Switch package"
                >
                  <ArrowRightLeft size={14} />
                  Switch
                </button>
              ) : null}
              {onCancel && item?.orderVisibility !== "cancelled" && item?.orderVisibility !== "switched" ? (
                <button
                  type="button"
                  onClick={() => onCancel(item)}
                  disabled={!ready || cancellingOrderId === item?._id}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-amber-700 transition hover:bg-amber-50 disabled:opacity-50"
                  aria-label="Cancel plan"
                  title="Cancel plan"
                >
                  {cancellingOrderId === item?._id ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-amber-600 border-t-transparent" /> : <Ban size={15} />}
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => onDelete(item)}
                disabled={!ready || deletingOrderId === item?._id}
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-rose-700 transition hover:bg-rose-50 disabled:opacity-50"
                aria-label="Delete plan"
                title="Delete plan"
              >
                {deletingOrderId === item?._id ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-rose-600 border-t-transparent" /> : <Trash2 size={15} />}
              </button>
            </div>
          </div>

          <div className="flex gap-1 overflow-x-auto border-t border-slate-200 px-5" role="tablist" aria-label="Plan sections">
            <button type="button" role="tab" aria-selected={activePlanSubTab === "overview"} onClick={() => setPlanSubTab("overview")} className={subTabClass(activePlanSubTab === "overview")}>
              Overview
            </button>
            <button type="button" role="tab" aria-selected={activePlanSubTab === "uploads"} onClick={() => setPlanSubTab("uploads")} className={subTabClass(activePlanSubTab === "uploads")}>
              Uploads &amp; Links{submissionsPendingCount > 0 ? <span className="ml-1.5 text-xs font-semibold text-amber-700">({submissionsPendingCount})</span> : null}
            </button>
          </div>
        </div>

        {activePlanSubTab === "overview" ? (
          <div className="space-y-5">
            <PackageSwitchBanner order={item} isAdminView />
            {pendingPaymentsCount > 0 || planUnpaidInvoicesCount > 0 ? (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-sm text-amber-900">
                <span>
                  {pendingPaymentsCount > 0
                    ? `${pendingPaymentsCount} payment awaiting approval for this plan.`
                    : `${planUnpaidInvoicesCount} unpaid invoice ready to record for this plan.`}
                </span>
                <button type="button" onClick={scrollToPayments} className="font-semibold text-amber-950 underline hover:no-underline">
                  {pendingPaymentsCount > 0 ? "Jump to Payments ↓" : "Record payment ↓"}
                </button>
              </div>
            ) : null}
            {loading ? (
              <div className="rounded-xl border border-slate-200 bg-white p-8 flex justify-center">
                <DataSpinner />
              </div>
            ) : error ? (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
                <span>{error}</span>
                {onRetry ? (
                  <button
                    type="button"
                    onClick={onRetry}
                    className="rounded-lg border border-rose-200 bg-white px-3 py-1.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-100"
                  >
                    Retry
                  </button>
                ) : null}
              </div>
            ) : (
              <>
                <PortfolioSourceSettings key={item._id} item={item} onSaved={onSoftRefresh} />
                <PlanOverviewPanel item={item} onChanged={onSoftRefresh} />
              </>
            )}
            {actionablePaymentsSection}
          </div>
        ) : null}

        {activePlanSubTab === "uploads" ? uploadsSection : null}
      </div>
    );
  }

  const moreItemClassName = "flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm font-medium transition disabled:cursor-not-allowed disabled:opacity-40";
  const knownRow = ready || Boolean(item?.orderState);
  const progress = Math.max(0, Math.min(100, Number(item?.projectProgress) || 0));
  const newUploadsCount = ready ? Number(item?.newUploadsCount || 0) : 0;
  const closeMoreThen = (action) => { setMoreOpen(false); action(); };
  const activeSubTab = view === "uploads" ? "uploads" : view === "website" ? "website" : "overview";
  const isWebsitePopup = popup === "website-url" || popup === "website-zip";

  return (
    <div className="space-y-5">
      {/* Persistent flat document header + 2 clean underline tabs (Overview, Uploads & Links) */}
      <div className="rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center gap-3 px-5 pt-4 pb-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            <ArrowLeft size={15} />
            Back
          </button>
          <div className="min-w-[12rem] flex-1">
            <h2 className="truncate text-xl font-bold text-slate-900">
              {knownRow ? getWorkspaceItemName(item) || "Project Details" : "..."}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              {knownRow ? `${itemStatus} · ${getProjectPhaseLabel(item)} · ${progress}% complete` : "Loading…"}
            </p>
          </div>

          {safeProjectUrl ? (
            <a
              href={safeProjectUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
            >
              <ExternalLink size={14} />
              View Project
            </a>
          ) : null}

          <div className="relative" ref={moreRef}>
            <button
              type="button"
              onClick={() => setMoreOpen((current) => !current)}
              disabled={!ready}
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
              aria-label="More actions"
              aria-expanded={moreOpen}
              title="More actions"
            >
              <MoreHorizontal size={17} />
            </button>
            {moreOpen ? (
              <div role="menu" className="absolute right-0 z-30 mt-2 w-52 rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg">
                <button type="button" role="menuitem" onClick={() => closeMoreThen(() => setPopup("info"))} className={`${moreItemClassName} text-slate-700 hover:bg-slate-100`}>
                  <Info size={15} />
                  Project Info
                </button>
                <div className="my-1 border-t border-slate-100" />
                <button
                  type="button"
                  role="menuitem"
                  disabled={runNodes.length === 0 || isNodeActionSubmitting}
                  onClick={() => closeMoreThen(() => setResetPreviewOpen(true))}
                  title="Archive current nodes and restart active progress at 0%"
                  className={`${moreItemClassName} text-rose-700 hover:bg-rose-50`}
                >
                  <RotateCcw size={15} />
                  Reset History
                </button>
                {onSwitch && canSwitchOrder(item) ? (
                  <button type="button" role="menuitem" onClick={() => closeMoreThen(() => onSwitch(item))} className={`${moreItemClassName} text-indigo-700 hover:bg-indigo-50`}>
                    <ArrowRightLeft size={15} />
                    Switch Package
                  </button>
                ) : null}
                {onCancel && item?.orderVisibility !== "cancelled" && item?.orderVisibility !== "switched" ? (
                  <button type="button" role="menuitem" disabled={cancellingOrderId === item?._id} onClick={() => closeMoreThen(() => onCancel(item))} className={`${moreItemClassName} text-amber-700 hover:bg-amber-50`}>
                    <Ban size={15} />
                    Cancel Project
                  </button>
                ) : null}
                <button type="button" role="menuitem" disabled={deletingOrderId === item?._id} onClick={() => closeMoreThen(() => onDelete(item))} className={`${moreItemClassName} text-rose-700 hover:bg-rose-50`}>
                  <Trash2 size={15} />
                  Delete Project
                </button>
              </div>
            ) : null}
          </div>
        </div>

        <div className="flex gap-1 overflow-x-auto border-t border-slate-200 px-5" role="tablist" aria-label="Project sections">
          <button type="button" role="tab" aria-selected={activeSubTab === "overview"} onClick={() => onOpenView(null)} className={subTabClass(activeSubTab === "overview")}>
            Overview
          </button>
          <button type="button" role="tab" aria-selected={activeSubTab === "uploads"} onClick={() => onOpenView("uploads")} className={subTabClass(activeSubTab === "uploads")}>
            Uploads &amp; Links{newUploadsCount > 0 ? <span className="ml-1.5 text-xs font-semibold text-amber-700">({newUploadsCount} new)</span> : null}
          </button>
          <button type="button" role="tab" aria-selected={activeSubTab === "website"} onClick={() => onOpenView("website")} className={subTabClass(activeSubTab === "website")}>
            Website{safeProjectUrl ? <span className="ml-1.5 text-xs font-semibold text-emerald-700">· Live</span> : null}
          </button>
        </div>
      </div>

      {activeSubTab === "website" ? (
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="border-b border-slate-200 pb-3">
            <h3 className="text-base font-bold text-slate-900">Website Information</h3>
            <p className="mt-0.5 text-xs text-slate-500">Overview of the live website URL and private ZIP preview for this project.</p>
          </div>
          <div className="divide-y divide-slate-100">
            <div className="flex flex-wrap items-center justify-between gap-4 py-4">
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Live Website URL</p>
                {safeProjectUrl ? (
                  <p className="mt-1 truncate text-sm font-medium text-slate-900">{safeProjectUrl}</p>
                ) : (
                  <p className="mt-1 text-sm text-slate-500">No website URL added yet.</p>
                )}
              </div>
              <div className="flex shrink-0 flex-wrap items-center gap-2">
                {safeProjectUrl ? (
                  <a
                    href={safeProjectUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                  >
                    <ExternalLink size={14} />
                    Open Website
                  </a>
                ) : null}
                <button
                  type="button"
                  onClick={() => setPopup("website-url")}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-slate-900 px-3 text-xs font-semibold text-white transition hover:bg-slate-800"
                >
                  <Pencil size={13} />
                  {safeProjectUrl ? "Edit URL" : "Add URL"}
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 py-4">
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Private ZIP Preview</p>
                <p className="mt-1 text-sm font-medium text-slate-900">
                  {previewState?.failed
                    ? "Preview status unavailable"
                    : !previewState?.loaded
                    ? "Checking preview status…"
                    : previewState.visible
                    ? "Visible to client"
                    : "Hidden from client"}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPopup("website-zip")}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                >
                  <Upload size={14} />
                  Upload / Manage ZIP
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {activeSubTab === "uploads" ? uploadsSection : null}

      {activeSubTab === "overview" ? (
        <div className="space-y-5">
          <PackageSwitchBanner order={item} isAdminView />
          {isProjectDetail && ready && !workspaceLoading && item?.orderVisibility === "pending-approval" && hasPendingTransaction ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-sm text-amber-900">
              <span>Customer submitted a payment for this project — awaiting review.</span>
              <button type="button" onClick={scrollToPayments} className="font-semibold text-amber-950 underline hover:no-underline">
                Review in Payments ↓
              </button>
            </div>
          ) : null}

      {isProjectDetail && ready && !workspaceLoading && isPendingApproval ? (
        <div className="mb-5 rounded-[1.5rem] border border-amber-200 bg-amber-50 p-5">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-700">
              !
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-base font-bold text-amber-900">Payment pending from client</p>
              <p className="mt-1 text-sm text-amber-700">
                No payment has been recorded for this project yet. Record a payment received from the client to approve it, or wait for the client to submit payment for your approval.
              </p>

              <div className="mt-4 flex flex-wrap gap-3">
                <button
                  type="button"
                  disabled={approvalSubmitting}
                  onClick={() => setApprovalMode(approvalMode === "record" ? null : "record")}
                  className={[
                    "inline-flex items-center gap-2 rounded-2xl border px-4 py-2.5 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-70",
                    approvalMode === "record"
                      ? "border-emerald-400 bg-emerald-500 text-white hover:bg-emerald-600"
                      : "border-emerald-300 bg-white text-emerald-800 hover:bg-emerald-50",
                  ].join(" ")}
                >
                  Record Payment
                </button>
              </div>

              {approvalMode === "record" ? (
                <div className="mt-4 rounded-2xl border border-emerald-200 bg-white p-4">
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    {approvalMinAdvance != null ? (
                      <AdvancePaymentFields
                        idPrefix="banner-approval"
                        minAdvance={approvalMinAdvance}
                        totalAmount={approvalTotalAmount}
                        advanceAmount={approvalAdvanceAmount}
                        onAdvanceAmountChange={setApprovalAdvanceAmount}
                        installmentCount={approvalInstallmentCount}
                        onInstallmentCountChange={setApprovalInstallmentCount}
                        disabled={approvalSubmitting}
                      />
                    ) : null}
                    <PaymentMethodFields
                      entry={approvalEntry}
                      onChange={setApprovalEntry}
                      disabled={approvalSubmitting}
                      labelClassName={projectFormLabelClassName}
                      inputClassName={projectFormInputClassName}
                    />
                  </div>
                  <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
                    <div>
                      <label className={projectFormLabelClassName}>Payment date (optional)</label>
                      <IstDateTimePicker
                        value={approvalPaymentDate}
                        onChange={({ iso }) => setApprovalPaymentDate(iso)}
                        defaultTime="now"
                        maxDate="today"
                        inputClassName={projectFormInputClassName}
                        allowClear
                        dateAriaLabel="Approval payment date"
                        timeAriaLabel="Approval payment time (IST)"
                      />
                    </div>
                    <div>
                      <label className={projectFormLabelClassName}>Note (optional)</label>
                      <input
                        type="text"
                        className={projectFormInputClassName}
                        value={approvalNotes}
                        onChange={(event) => setApprovalNotes(event.target.value)}
                        placeholder="Internal note for this payment"
                      />
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={approvalSubmitting}
                    onClick={() => submitApproval("approve_with_payment")}
                    className="mt-4 inline-flex items-center gap-2 rounded-2xl border border-emerald-400 bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-600 disabled:cursor-not-allowed disabled:opacity-70"
                  >
                    {approvalSubmitting ? "Saving..." : "Record Payment & Approve"}
                  </button>
                </div>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}

          {ready && error ? (
            <p role="alert" className="mb-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">Could not refresh: {error}. Showing the last data.</p>
          ) : null}

          {!ready && error && !loading ? (
            <div role="alert" className="rounded-[1.5rem] border border-rose-200 bg-rose-50 p-5 text-sm text-rose-700">
              <p className="font-semibold">Could not open this project.</p>
              <p className="mt-1">{error}</p>
              <button type="button" onClick={onRetry} className="mt-3 rounded-xl border border-rose-300 bg-white px-4 py-2 text-sm font-semibold text-rose-700 transition hover:bg-rose-100">
                Try again
              </button>
            </div>
          ) : (
              <div className="space-y-4">
                {!item?.isServicePlan ? (
                  <ComplimentaryUpgrades
                    order={item}
                    isAdminView
                    canSend={isCompletedOrder(item) && item?.orderVisibility !== "cancelled"}
                    onChanged={onPaymentChanged || onSoftRefresh}
                  />
                ) : null}
              <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1.15fr_0.85fr]">
                <div className="rounded-[1.5rem] border border-slate-200 bg-slate-50 p-5">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-medium text-slate-500">Progress Nodes</p>
                      <h3 className="mt-1 text-lg font-semibold text-slate-900">Click a node for details</h3>
                    </div>
                    <div className="flex flex-wrap items-center justify-end gap-2">
                      <span className="rounded-full bg-white px-3 py-1 text-xs font-semibold text-slate-500">
                        {ready ? runNodes.length : "..."} nodes
                      </span>
                      {!updateMode ? (
                        <button
                          type="button"
                          onClick={() => { setUpdateMode(true); setEditingNodeKey(null); }}
                          className="inline-flex h-10 items-center justify-center gap-1.5 rounded-full bg-emerald-600 px-3 text-xs font-semibold text-white transition hover:bg-emerald-700"
                        >
                          <Plus size={16} />
                          {allNodesCompleted ? "Review update message" : "Add Node"}
                        </button>
                      ) : null}
                    </div>
                  </div>

                  <div className="mt-3 flex min-h-[3.75rem] flex-wrap items-center gap-2 rounded-xl border border-slate-300 bg-white px-3 py-2">
                    {selectedNodeKeys.length === 0 ? (
                      <span className="text-xs text-slate-500">Tick a node to edit, delete, restore or hide it.</span>
                    ) : (
                    <>
                    <span className="mr-1 text-xs font-semibold text-slate-600">{selectedNodeKeys.length} selected</span>
                    <button
                      type="button"
                      onClick={handleDeleteSelectedNodes}
                      disabled={!hasSelectedActiveNodes || isNodeActionSubmitting}
                      className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-rose-300 bg-rose-100 text-rose-800 transition hover:bg-rose-200 disabled:cursor-not-allowed disabled:opacity-40"
                      aria-label="Delete selected node(s)"
                      title="Delete selected node(s)"
                    >
                      <Trash2 size={19} />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleStartEditNode(selectedNodeKeys[0])}
                      disabled={selectedNodeKeys.length !== 1 || !hasSelectedActiveNodes || isNodeActionSubmitting}
                      className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-amber-300 bg-amber-100 text-amber-800 transition hover:bg-amber-200 disabled:cursor-not-allowed disabled:opacity-40"
                      aria-label="Edit selected node"
                      title="Edit selected node (deletes and recreates with corrected values)"
                    >
                      <Pencil size={19} />
                    </button>
                    <button
                      type="button"
                      onClick={handleRestoreSelectedNodes}
                      disabled={!hasSelectedInactiveNodes || isNodeActionSubmitting}
                      className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-emerald-300 bg-emerald-100 text-emerald-800 transition hover:bg-emerald-200 disabled:cursor-not-allowed disabled:opacity-40"
                      aria-label="Restore selected node(s)"
                      title="Restore selected node(s)"
                    >
                      <Undo2 size={19} />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleVisibilitySelectedNodes(selectedNodesAreHiddenForClient)}
                      disabled={selectedNodeKeys.length === 0 || isNodeActionSubmitting}
                      className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-400 bg-slate-100 text-slate-800 transition hover:bg-slate-200 disabled:cursor-not-allowed disabled:opacity-40"
                      aria-label={selectedNodesAreHiddenForClient ? "Show selected node(s) to client" : "Hide selected node(s) from client"}
                      title={selectedNodesAreHiddenForClient ? "Show selected node(s) to client" : "Hide selected node(s) from client"}
                    >
                      {selectedNodesAreHiddenForClient ? <Eye size={19} /> : <EyeOff size={19} />}
                    </button>
                    </>
                    )}
                  </div>

                  {messageRetryNodeId && <button type="button" disabled={isNodeActionSubmitting} onClick={() => retryNodeMessage()} className="mt-3 rounded-lg border border-emerald-300 px-3 py-2 text-sm text-emerald-700 transition hover:bg-emerald-50">Retry customer message</button>}
                  {nodeActionNotice ? (
                    <p className="mt-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800">
                      {nodeActionNotice}
                    </p>
                  ) : null}

                  {resetPreviewOpen ? (
                    <div className="mt-3 space-y-2.5 rounded-xl border border-dashed border-slate-300 bg-white px-3 py-2.5">
                      <div>
                        <p className="text-xs font-semibold text-slate-900">Reset project timeline</p>
                        <p className="mt-0.5 text-xs text-slate-500">Current nodes become archived history; active progress restarts at 0% with a new starting node.</p>
                      </div>
                      <input
                        type="text"
                        value={resetStartingTitle}
                        onChange={(event) => setResetStartingTitle(event.target.value)}
                        placeholder="New starting node title"
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-800 outline-none focus:border-slate-500"
                      />
                      <div className="flex justify-end">
                        <button
                          type="button"
                          onClick={handleResetTimeline}
                          disabled={isNodeActionSubmitting || !resetStartingTitle.trim()}
                          className="rounded-lg bg-rose-600 px-3 py-2 text-xs font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          Confirm reset
                        </button>
                      </div>
                    </div>
                  ) : null}

                  <div className="mt-4 max-h-[25rem] space-y-2 overflow-y-auto pr-1">
                    {!ready ? (
                      <DataSpinner />
                    ) : runNodes.length === 0 ? (
                      <div className="rounded-2xl border border-slate-200 bg-white p-4 text-sm text-slate-500">
                        No node history available for this project.
                      </div>
                    ) : (
                      <>
                        {displayedNodes.map((node) => {
                        const selectionKey = getNodeSelectionKey(node);
                        const isSelected = selectionKey === selectedCheckpointId;
                        const isHiddenFromClient = node.visibleToClient === false;
                        const isFocusedForSelection = focusedNodeKey === selectionKey;

                        return (
                          <div
                            key={selectionKey}
                            className="flex w-full items-center gap-2"
                          >
                            <input
                              type="checkbox"
                              checked={selectedNodeKeys.includes(selectionKey)}
                              onFocus={() => setFocusedNodeKey(selectionKey)}
                              onChange={() => toggleNodeSelection(selectionKey)}
                              className="h-4 w-4 shrink-0 rounded border-slate-300 text-rose-600"
                              aria-label={`Select ${node.title} for node management`}
                            />
                            <button
                              type="button"
                              ref={(element) => {
                                if (element) nodeRowRefs.current[selectionKey] = element;
                              }}
                              onFocus={() => setFocusedNodeKey(selectionKey)}
                              onKeyDown={(event) => {
                                if (event.key === "ArrowUp" || event.key === "ArrowDown") {
                                  event.preventDefault();
                                  const currentIndex = displayedNodeKeys.indexOf(selectionKey);
                                  const direction = event.key === "ArrowUp" ? -1 : 1;
                                  const nextIndex = Math.min(
                                    Math.max(currentIndex + direction, 0),
                                    displayedNodeKeys.length - 1
                                  );
                                  const nextKey = displayedNodeKeys[nextIndex];
                                  nodeRowRefs.current[nextKey]?.focus();
                                  setFocusedNodeKey(nextKey);
                                  return;
                                }
                                if (event.key !== " " && event.key !== "Spacebar") return;
                                event.preventDefault();
                                if (event.shiftKey && selectionAnchorKey) {
                                  setSelectedNodeKeys(getNodeSelectionRange(selectionKey));
                                } else {
                                  toggleNodeSelection(selectionKey);
                                }
                              }}
                              onClick={(event) => selectNodeFromList(selectionKey, {
                                ctrlKey: event.ctrlKey || event.metaKey,
                                shiftKey: event.shiftKey,
                              })}
                              className={[
                                "min-w-0 flex-1 rounded-2xl border px-4 py-3 text-left transition",
                                isSelected
                                  ? "border-emerald-300 bg-emerald-50 shadow-sm"
                                  : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50",
                                isFocusedForSelection ? "ring-2 ring-slate-300 ring-offset-1" : "",
                              ].join(" ")}
                            >
                              <div className="flex flex-wrap items-center gap-2">
                                <p className="truncate font-semibold text-slate-900">{node.title}</p>
                                <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${getNodeBadgeClass(node)}`}>
                                  {getNodeStatusLabel(node)}
                                </span>
                                {isHiddenFromClient ? (
                                  <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[11px] font-semibold text-slate-600">Client hidden</span>
                                ) : null}
                              </div>
                              <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
                                <span>Progress: {node.cumulativeProgress}%</span>
                                <span>Created: {formatDateTime(node.createdAt)}</span>
                              </div>
                            </button>
                          </div>
                        );
                        })}
                      </>
                    )}
                  </div>
                </div>

                <AdminProjectCheckpointDetail
                  node={selectedNode}
                  messages={item?.messages}
                  updateMode={updateMode}
                  updateModeLabel="Add Node"
                  currentProjectProgress={currentProjectProgress}
                  formatDateTime={formatDateTime}
                  onAddNode={handleAddNode}
                  onPrepareMessage={retryNodeMessage}
                  latestNodeId={activeNodes.find(node => Number(node.cumulativeProgress) === Number(currentProjectProgress))?.nodeId}
                  isSubmitting={isNodeActionSubmitting}
                  locked={!ready}
                  editingNode={editingNodeForDetail}
                  editBounds={editBounds}
                  onSaveCorrection={handleSaveCorrection}
                  onCancelEdit={handleCancelEditNode}
                />
              </div>
              </div>
          )}
          {actionablePaymentsSection}
        </div>
      ) : null}

      {/* Stays mounted while hidden so preview status loads and running ZIP uploads survive closing the modal. */}
      <div
        className={isWebsitePopup ? "fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4" : "hidden"}
        onMouseDown={(event) => { if (event.target === event.currentTarget) setPopup(null); }}
      >
        <div role="dialog" aria-modal="true" aria-label="Website & Preview" className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-[1.5rem] bg-white p-6 shadow-2xl">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
            <div>
              <h3 className="text-lg font-bold text-slate-900">Website &amp; Preview</h3>
              <p className="mt-0.5 text-xs text-slate-500">Save a live website URL or upload a static website ZIP for client preview.</p>
            </div>
            <button type="button" onClick={() => setPopup(null)} aria-label="Close" className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 text-slate-500 transition hover:bg-slate-50 hover:text-slate-700">
              <X size={16} />
            </button>
          </div>
          <div className="mt-4 inline-flex rounded-lg border border-slate-200 bg-slate-50 p-1" role="tablist" aria-label="Website options">
            <button
              type="button"
              role="tab"
              aria-selected={popup === "website-url"}
              onClick={() => setPopup("website-url")}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                popup === "website-url" ? "bg-white text-slate-900 shadow-sm" : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Website URL
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={popup === "website-zip"}
              onClick={() => setPopup("website-zip")}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                popup === "website-zip" ? "bg-white text-slate-900 shadow-sm" : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Upload ZIP
            </button>
          </div>
          <div className="mt-4" hidden={popup !== "website-url"}>
            <PortfolioSourceSettings key={item._id} item={item} onSaved={onSoftRefresh} inline />
          </div>
          <div className="mt-4" hidden={popup !== "website-zip"}>
            <WebsitePreviewPanel key={`preview-${item._id}`} projectId={item._id} admin embedded onState={setPreviewState} />
          </div>
        </div>
      </div>

      {popup === "info" ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4" onMouseDown={(event) => { if (event.target === event.currentTarget) setPopup(null); }}>
          <div role="dialog" aria-modal="true" aria-label="Project Info" className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-[1.5rem] bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-lg font-bold text-slate-900">Project Info</h3>
              <button type="button" onClick={() => setPopup(null)} aria-label="Close" className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 text-slate-500 transition hover:bg-slate-50 hover:text-slate-700">
                <X size={16} />
              </button>
            </div>
            <div className="mt-4 space-y-4 text-sm text-slate-700">
              <InfoLine label="Category" value={getCategoryLabel(item)} />
              <InfoLine label="Current Phase" value={getProjectPhaseLabel(item)} />
              <InfoLine label="Started" value={formatDateTime(item?.createdAt)} />
              <InfoLine label="Last updated" value={formatDateTime(item?.updatedAt || item?.createdAt)} />
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
};

const InfoLine = ({ label, value }) => {
  return (
    <div className="flex items-start justify-between gap-3">
      <span className="text-slate-500">{label}</span>
      <span className="max-w-[60%] truncate text-right font-semibold text-slate-900">{value}</span>
    </div>
  );
};

export default AdminClientWorkspace;
