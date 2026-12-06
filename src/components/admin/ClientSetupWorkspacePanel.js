import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Building2,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  Globe,
  KeyRound,
  Layers,
  Loader2,
  Lock,
  Mail,
  MapPin,
  MessageSquare,
  Pencil,
  Plus,
  RotateCcw,
  Save,
  Send,
  Trash2,
  User,
  X,
} from "lucide-react";
import { toast } from "sonner";
import SummaryApi from "../../common";
import AdminWorkspaceList from "./AdminWorkspaceList";

const MASTER_SECTIONS = [
  {
    id: "owner",
    title: "Owner & Recovery",
    fields: [
      { key: "ownerName", label: "Owner Full Name", placeholder: "e.g. Rajesh Kumar" },
      { key: "dob", label: "Date of Birth (DOB)", type: "date" },
      { key: "personalEmail", label: "Personal / Recovery Email", placeholder: "owner@gmail.com" },
      { key: "recoveryPhone", label: "Recovery / OTP Phone", placeholder: "+91 98XXXXXXXX" },
    ],
  },
  {
    id: "business",
    title: "Business & Contact",
    fields: [
      { key: "businessName", label: "Business Name", placeholder: "e.g. Sharma Dental Clinic" },
      { key: "legalName", label: "Legal / Registered Name", placeholder: "If different from brand name" },
      { key: "category", label: "Business Category", placeholder: "e.g. Dental Clinic, Salon, Boutique" },
      { key: "servicesList", label: "Main Services / Products", placeholder: "Key services or products offered by client", wide: true, multiline: true },
      { key: "openingDate", label: "Business Opening Date / Year", placeholder: "e.g. Jan 2020 or 15-08-2021" },
      { key: "gstNumber", label: "GST / Business Registration No.", placeholder: "For business verification if available" },
      { key: "phone", label: "Primary Phone", placeholder: "+91 98XXXXXXXX" },
      { key: "altPhone", label: "WhatsApp / Alternate Phone", placeholder: "+91 98XXXXXXXX" },
      { key: "businessEmail", label: "Business Email", placeholder: "info@business.com" },
      { key: "website", label: "Website URL", placeholder: "https://example.com", isLink: true },
    ],
  },
  {
    id: "location",
    title: "Address & Location",
    fields: [
      { key: "addressLine", label: "Street / Shop / Building", placeholder: "Shop 12, Main Market" },
      { key: "city", label: "City", placeholder: "e.g. Ludhiana" },
      { key: "state", label: "State", placeholder: "e.g. Punjab" },
      { key: "pincode", label: "Pincode", placeholder: "141001" },
      { key: "mapsLocationLink", label: "Current Location / Google Maps Pin Link", placeholder: "https://maps.app.goo.gl/...", isLink: true, wide: true },
      { key: "serviceAreas", label: "Service Areas / Target Cities", placeholder: "Cities or areas served", wide: true },
    ],
  },
  {
    id: "branding",
    title: "Content, Timing & Media",
    fields: [
      { key: "businessHours", label: "Business Hours & Weekly Off", placeholder: "Mon-Sat: 9:30 AM - 7:30 PM, Sun Closed", wide: true },
      { key: "shortBio", label: "Short Bio / Tagline", placeholder: "1-2 line bio used across social profiles", wide: true, multiline: true },
      { key: "fullDescription", label: "Full Business Description", placeholder: "Detailed about section from client", wide: true, multiline: true },
      { key: "logoUrl", label: "Logo Link", placeholder: "https://...", isLink: true },
      { key: "coverUrl", label: "Cover / Banner Link", placeholder: "https://...", isLink: true },
      { key: "storefrontPhotoUrl", label: "Shop / Office Front Photo Link", placeholder: "Used for Google verification & profile photos", isLink: true, wide: true },
    ],
  },
];

const PLATFORM_DEFINITIONS = [
  {
    id: "google_business",
    name: "Google Business Profile",
    matchTerms: ["google business", "google profile", "gmb", "google my business"],
    defaultLoginUrl: "https://business.google.com/",
    sharedKeys: ["businessName", "category", "servicesList", "openingDate", "phone", "website", "mapsLocationLink", "serviceAreas", "businessHours", "fullDescription", "storefrontPhotoUrl"],
    setupFields: [
      { key: "linkedGoogleEmail", label: "Client Gmail ID (for Profile Ownership)", placeholder: "Gmail that will own this profile" },
      { key: "verificationContact", label: "OTP / Video Verification Phone & Person", placeholder: "Who will receive OTP or shoot shop video" },
      { key: "secondaryCategories", label: "Extra Categories / Services", placeholder: "Additional services to list" },
      { key: "bookingLink", label: "Booking / Appointment Link", placeholder: "Optional booking or WhatsApp link", isLink: true },
      { key: "profileLink", label: "Live Google Profile Link", placeholder: "https://g.page/...", isLink: true },
    ],
  },
  {
    id: "instagram",
    name: "Instagram",
    matchTerms: ["instagram", "insta"],
    defaultLoginUrl: "https://www.instagram.com/accounts/login/",
    sharedKeys: ["businessName", "category", "shortBio", "phone", "businessEmail", "website", "city", "logoUrl"],
    setupFields: [
      { key: "handle", label: "Desired / Existing @Handle", placeholder: "@brandname" },
      { key: "registeredOtpContact", label: "Registered Email / Phone (for OTP)", placeholder: "Where Instagram sends login OTP" },
      { key: "accountDob", label: "Account DOB (if different from Owner)", placeholder: "DD-MM-YYYY" },
      { key: "bioOverride", label: "Custom Instagram Bio (if different)", placeholder: "Leave blank to use Business Profile Short Bio", multiline: true },
      { key: "linkedFacebookPage", label: "Linked Facebook Page Name", placeholder: "Facebook page connected to this Instagram" },
    ],
  },
  {
    id: "facebook",
    name: "Facebook",
    matchTerms: ["facebook", "fb"],
    defaultLoginUrl: "https://www.facebook.com/",
    sharedKeys: ["businessName", "category", "shortBio", "fullDescription", "phone", "altPhone", "businessEmail", "website", "mapsLocationLink", "businessHours", "logoUrl", "coverUrl"],
    setupFields: [
      { key: "pageName", label: "Page Name", placeholder: "Exact Facebook Page name" },
      { key: "pageHandle", label: "Desired Page Username / URL", placeholder: "fb.com/brandname" },
      { key: "adminProfile", label: "Client Personal FB Profile / Email (for Admin)", placeholder: "Who needs Page Admin access" },
      { key: "linkedWhatsApp", label: "WhatsApp Number to Connect", placeholder: "+91 98XXXXXXXX" },
      { key: "businessManagerId", label: "Meta Business Manager ID (if existing)", placeholder: "Existing Business Manager ID" },
    ],
  },
  {
    id: "youtube",
    name: "YouTube",
    matchTerms: ["youtube", "yt"],
    defaultLoginUrl: "https://studio.youtube.com/",
    sharedKeys: ["businessName", "shortBio", "fullDescription", "businessEmail", "website", "logoUrl", "coverUrl"],
    setupFields: [
      { key: "channelName", label: "Channel Name", placeholder: "Brand or Creator Channel Name" },
      { key: "handle", label: "Desired Channel @Handle", placeholder: "@channelhandle" },
      { key: "linkedGoogleAccount", label: "Client Gmail ID (Channel Owner)", placeholder: "Gmail that owns this channel" },
      { key: "verificationPhone", label: "Phone Number for Channel Verification", placeholder: "Number for 15+ min video & custom thumbnail OTP" },
      { key: "channelNiche", label: "Channel Topic / Niche", placeholder: "Main topic of videos" },
      { key: "keywords", label: "Channel Keywords / Tags", placeholder: "Comma-separated keywords from client", multiline: true },
    ],
  },
  {
    id: "linkedin",
    name: "LinkedIn",
    matchTerms: ["linkedin"],
    defaultLoginUrl: "https://www.linkedin.com/login",
    sharedKeys: ["businessName", "category", "openingDate", "shortBio", "fullDescription", "website", "city", "state", "logoUrl", "coverUrl"],
    setupFields: [
      { key: "slug", label: "Desired Company URL Slug", placeholder: "linkedin.com/company/brandname" },
      { key: "companyType", label: "Company Type (e.g. Private / Proprietorship)", placeholder: "Privately Held, Partnership, Self-Employed" },
      { key: "companySize", label: "Employee Count", placeholder: "e.g. 2-10 employees" },
      { key: "superAdminProfile", label: "Client Personal LinkedIn Profile (for Admin)", placeholder: "Profile link or email of owner" },
      { key: "specialties", label: "Specialties / Key Offerings", placeholder: "Up to 20 specialties", multiline: true },
    ],
  },
  {
    id: "x_twitter",
    name: "X (Twitter)",
    matchTerms: ["twitter", "x.com", "x (twitter)"],
    defaultLoginUrl: "https://x.com/i/flow/login",
    sharedKeys: ["businessName", "shortBio", "city", "website", "logoUrl", "coverUrl"],
    setupFields: [
      { key: "handle", label: "Desired / Existing @Handle", placeholder: "@brandhandle" },
      { key: "displayName", label: "Display Name", placeholder: "Max 50 characters" },
      { key: "registeredOtpContact", label: "Registered Email / Phone (for Verification)", placeholder: "Email or phone for OTP check" },
      { key: "bioOverride", label: "Custom X Bio (max 160 chars)", placeholder: "Leave blank to use Business Profile Short Bio", maxLength: 160, multiline: true },
    ],
  },
];

const MASTER_FIELD_META = MASTER_SECTIONS.reduce((acc, sec) => {
  sec.fields.forEach((f) => {
    acc[f.key] = f;
  });
  return acc;
}, {});

function detectPlatformKey(platformName = "") {
  const lower = String(platformName).trim().toLowerCase();
  const matched = PLATFORM_DEFINITIONS.find(
    (def) => def.name.toLowerCase() === lower || def.matchTerms.some((term) => lower.includes(term))
  );
  return matched ? matched.id : "custom";
}

function getPlatformMeta(platformKey, customName = "") {
  const found = PLATFORM_DEFINITIONS.find((d) => d.id === platformKey);
  if (found) return found;
  return {
    id: platformKey,
    name: customName || "Custom Platform",
    defaultLoginUrl: "",
    sharedKeys: ["businessName", "phone", "businessEmail", "website", "mapsLocationLink"],
    setupFields: [
      { key: "accountType", label: "Account / Service Type", placeholder: "e.g. Domain, Hosting, Email" },
      { key: "setupDetails", label: "Setup Details / Configuration", placeholder: "Any required setup notes", multiline: true },
    ],
  };
}

function buildDefaultMaster(customer) {
  return {
    ownerName: customer?.name || "",
    dob: "",
    personalEmail: "",
    recoveryPhone: "",
    businessName: customer?.businessName || "",
    legalName: "",
    category: "",
    servicesList: "",
    openingDate: "",
    gstNumber: "",
    phone: customer?.phone || "",
    altPhone: customer?.altPhone || "",
    businessEmail: customer?.email || "",
    website: "",
    addressLine: "",
    city: "",
    state: "",
    pincode: "",
    mapsLocationLink: "",
    serviceAreas: "",
    businessHours: "",
    shortBio: "",
    fullDescription: "",
    logoUrl: "",
    coverUrl: "",
    storefrontPhotoUrl: "",
  };
}

function hasAnyValue(obj = {}) {
  return Object.values(obj).some((val) => String(val || "").trim().length > 0);
}

function copyText(value, label = "Copied") {
  if (!value) return;
  if (navigator?.clipboard?.writeText) {
    navigator.clipboard.writeText(String(value)).then(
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
        `   Username: ${item.username || "-"}`,
        `   Password: ${item.password || "-"}`,
      ];
      if (item.url) lines.push(`   Login URL: ${item.url}`);
      if (item.note) lines.push(`   Note: ${item.note}`);
      return lines.join("\n");
    })
    .join("\n\n");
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

const inputCls =
  "w-full rounded-xl border border-slate-400 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-[13px] placeholder:text-slate-400 focus:border-slate-700 focus:outline-none";

function DocumentFieldLine({ label, value, isLink = false, secret = false, shared = false }) {
  const [revealed, setRevealed] = useState(false);
  const text = String(value || "").trim();

  return (
    <div className="flex items-center justify-between gap-3 border-b border-slate-300 py-2.5 last:border-b-0">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[13px] font-semibold text-slate-600">{label}</span>
          {shared ? (
            <span className="rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-[13px] font-medium text-indigo-700">
              From Business Profile
            </span>
          ) : null}
        </div>
        <div className="mt-0.5 break-words text-sm text-slate-900">
          {!text ? (
            <span className="italic text-slate-400">Not added yet</span>
          ) : secret && !revealed ? (
            <span className="font-mono tracking-widest text-slate-700">••••••••••</span>
          ) : isLink ? (
            <a
              href={text.startsWith("http") ? text : `https://${text}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-medium text-indigo-700 hover:underline"
            >
              <span className="break-all">{text}</span>
              <ExternalLink size={13} className="shrink-0" />
            </a>
          ) : (
            <span className="whitespace-pre-wrap">{text}</span>
          )}
        </div>
      </div>

      {text ? (
        <div className="flex shrink-0 items-center gap-1.5">
          {secret ? (
            <button
              type="button"
              onClick={() => setRevealed((p) => !p)}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-600 hover:bg-slate-100 hover:text-slate-900"
              title={revealed ? "Hide" : "Show"}
            >
              {revealed ? <EyeOff size={14} /> : <Eye size={14} />}
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => copyText(text, label)}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-600 hover:bg-slate-100 hover:text-slate-900"
            title={`Copy ${label}`}
          >
            <Copy size={14} />
          </button>
        </div>
      ) : null}
    </div>
  );
}

const PlatformListRow = React.forwardRef(
  ({ item, onView, onEdit, onSend, onDelete, tabIndex = 0 }, ref) => {
    const creds = item.credentials || {};
    const setup = item.setup || {};
    const hasLogin = Boolean(creds.username || creds.password);
    const hasSetup = hasAnyValue(setup);
    const subtitle = creds.username || setup.handle || setup.pageName || setup.channelName || creds.loginUrl || "No details added yet";

    return (
      <div
        ref={ref}
        role="button"
        tabIndex={tabIndex}
        onClick={() => onView(item)}
        onKeyDown={(event) => {
          if (event.target !== event.currentTarget) return;
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            onView(item);
          }
        }}
        className="group grid cursor-pointer grid-cols-12 items-center gap-3 px-5 py-3.5 text-left transition hover:bg-slate-50 focus:bg-slate-50 focus:outline-none sm:px-6"
      >
        {/* Col 1: Platform */}
        <div className="col-span-12 flex items-center gap-2.5 lg:col-span-4">
          <div
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border ${
              item.isPortalSystem
                ? "border-indigo-300 bg-indigo-50 text-indigo-700"
                : "border-slate-300 bg-slate-100 text-slate-700"
            }`}
          >
            {item.isPortalSystem ? <Lock size={15} /> : <Layers size={15} />}
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-slate-900">{item.name}</p>
          </div>
        </div>

        {/* Col 2: Account / Handle */}
        <div className="col-span-12 min-w-0 lg:col-span-3">
          <p className="truncate text-[13px] text-slate-700">{subtitle}</p>
        </div>

        {/* Col 3: Status */}
        <div className="col-span-6 flex flex-wrap items-center gap-1.5 lg:col-span-2">
          <span
            className={`rounded-full border px-2.5 py-0.5 text-[13px] font-semibold ${
              hasLogin ? "border-emerald-300 bg-emerald-50 text-emerald-800" : "border-slate-300 bg-slate-100 text-slate-500"
            }`}
          >
            Login
          </span>
          {!item.isPortalSystem ? (
            <span
              className={`rounded-full border px-2.5 py-0.5 text-[13px] font-semibold ${
                hasSetup ? "border-indigo-300 bg-indigo-50 text-indigo-800" : "border-slate-300 bg-slate-100 text-slate-500"
              }`}
            >
              Setup
            </span>
          ) : (
            <span className="rounded-full border border-indigo-300 bg-indigo-50 px-2.5 py-0.5 text-[13px] font-semibold text-indigo-800">
              Website Login
            </span>
          )}
        </div>

        {/* Col 4: Actions (View, Edit, Send, Delete) */}
        <div className="col-span-6 flex items-center justify-end gap-1.5 lg:col-span-3">
          <button
            type="button"
            tabIndex={-1}
            onMouseDown={(e) => e.preventDefault()}
            onClick={(e) => {
              e.stopPropagation();
              onView(item);
            }}
            className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-slate-300 bg-white text-slate-700 transition hover:bg-slate-100 hover:text-slate-900"
            title="View"
          >
            <Eye size={14} />
          </button>
          {(!item.isPortalSystem || item.canEditPortal) ? (
            <button
              type="button"
              tabIndex={-1}
              disabled={item.isPortalSystem && item.editLoading}
              onMouseDown={(e) => e.preventDefault()}
              onClick={(e) => {
                e.stopPropagation();
                onEdit(item);
              }}
              className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-slate-300 bg-white text-slate-700 transition hover:bg-slate-100 hover:text-slate-900 disabled:opacity-50"
              title="Edit"
            >
              {item.isPortalSystem && item.editLoading ? <Loader2 size={14} className="animate-spin" /> : <Pencil size={14} />}
            </button>
          ) : null}
          <button
            type="button"
            tabIndex={-1}
            disabled={!hasLogin}
            onMouseDown={(e) => e.preventDefault()}
            onClick={(e) => {
              e.stopPropagation();
              onSend(item);
            }}
            className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-emerald-300 bg-emerald-50 text-emerald-700 transition hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-40"
            title={hasLogin ? "Send credentials" : "Add login credentials first to send"}
          >
            <Send size={14} />
          </button>
          {!item.isPortalSystem ? (
            <button
              type="button"
              tabIndex={-1}
              onMouseDown={(e) => e.preventDefault()}
              onClick={(e) => {
                e.stopPropagation();
                onDelete(item);
              }}
              className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-rose-300 bg-rose-50 text-rose-700 transition hover:bg-rose-100"
              title="Delete"
            >
              <Trash2 size={14} />
            </button>
          ) : null}
        </div>
      </div>
    );
  }
);

export default function ClientSetupWorkspacePanel({
  customerId,
  customer,
  accessData,
  newPasswordInput,
  setNewPasswordInput,
  resetting,
  onResetPassword,
  onEditPortalDetails,
  editPortalLoading,
}) {
  const [items, setItems] = useState([]);
  const [master, setMaster] = useState(() => buildDefaultMaster(customer));
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Modals
  const [viewItem, setViewItem] = useState(null);
  const [formModal, setFormModal] = useState(null);
  const [masterModal, setMasterModal] = useState(null);
  const [sendModal, setSendModal] = useState(null); // { mode: 'single' | 'all', items: [] }

  // Platform Form state
  const [selectedType, setSelectedType] = useState(PLATFORM_DEFINITIONS[0].id);
  const [customName, setCustomName] = useState("");
  const [credsDraft, setCredsDraft] = useState({ username: "", password: "", loginUrl: "", note: "" });
  const [setupDraft, setSetupDraft] = useState({});
  const [showFormPassword, setShowFormPassword] = useState(false);

  // Business Profile Form state
  const [masterDraft, setMasterDraft] = useState(() => buildDefaultMaster(customer));
  const [savingMaster, setSavingMaster] = useState(false);

  // Send Modal state
  const [sendChannel, setSendChannel] = useState("whatsapp");
  const [draftMessage, setDraftMessage] = useState("");
  const [sending, setSending] = useState(false);

  // Portal password reset inside View modal
  const [showResetBox, setShowResetBox] = useState(false);

  const loadWorkspaceData = useCallback(async () => {
    if (!customerId) return;
    try {
      setLoading(true);
      const [credsRes, profileRes] = await Promise.all([
        apiJson(`${SummaryApi.adminClientVaultCredentials.url}/${customerId}/vault-credentials`),
        apiJson(`${SummaryApi.adminClientVaultCredentials.url}/${customerId}/business-profile`).catch(() => ({ data: {} })),
      ]);

      const rows = (credsRes.data || []).map((row) => ({
        _id: row.id,
        id: row.id,
        platformKey: row.platformKey || detectPlatformKey(row.platform),
        name: row.platform,
        credentials: {
          username: row.username || "",
          password: row.password || "",
          loginUrl: row.url || "",
          note: row.note || "",
        },
        setup: row.setupData || {},
        updatedAt: row.updatedAt,
      }));
      setItems(rows);

      const savedProfile = profileRes?.data || {};
      const defaults = buildDefaultMaster(customer);
      const merged = { ...defaults };
      Object.entries(savedProfile).forEach(([k, v]) => {
        if (String(v || "").trim() !== "" || !(k in merged)) {
          merged[k] = v;
        }
      });
      setMaster(merged);
      setMasterDraft(merged);
    } catch (err) {
      toast.error(err.message || "Failed to load credentials & setup data");
    } finally {
      setLoading(false);
    }
  }, [customerId, customer]);

  useEffect(() => {
    loadWorkspaceData();
  }, [loadWorkspaceData]);

  const portalSystemRow = useMemo(() => {
    if (!accessData?.email) return null;
    return {
      _id: "portal_system",
      isPortalSystem: true,
      canEditPortal: Boolean(onEditPortalDetails),
      editLoading: Boolean(editPortalLoading),
      platformKey: "portal_system",
      name: "Mera Software Website",
      credentials: {
        username: accessData.email,
        password: accessData.plainPassword || "",
        loginUrl: `${window.location.origin}/login`,
        note: "Client Website Portal Login",
      },
      setup: {},
    };
  }, [accessData, onEditPortalDetails, editPortalLoading]);

  const displayList = useMemo(
    () => (portalSystemRow ? [portalSystemRow, ...items] : items),
    [portalSystemRow, items]
  );

  const sendableItems = useMemo(() => {
    const list = [];
    if (portalSystemRow && portalSystemRow.credentials.password) {
      list.push({
        platform: portalSystemRow.name,
        username: portalSystemRow.credentials.username,
        password: portalSystemRow.credentials.password,
        url: portalSystemRow.credentials.loginUrl,
      });
    }
    items.forEach((it) => {
      if (it.credentials?.username || it.credentials?.password) {
        list.push({
          platform: it.name,
          username: it.credentials.username,
          password: it.credentials.password,
          url: it.credentials.loginUrl,
          note: it.credentials.note,
        });
      }
    });
    return list;
  }, [portalSystemRow, items]);

  const masterFilledCount = Object.values(master).filter((v) => String(v || "").trim()).length;
  const masterTotalCount = Object.keys(MASTER_FIELD_META).length;
  const fullAddress = useMemo(
    () => [master.addressLine, master.city, master.state, master.pincode].filter(Boolean).join(", "),
    [master]
  );

  const openAddModal = () => {
    const first = PLATFORM_DEFINITIONS[0];
    setSelectedType(first.id);
    setCustomName("");
    setCredsDraft({ username: "", password: "", loginUrl: first.defaultLoginUrl || "", note: "" });
    setSetupDraft({});
    setShowFormPassword(false);
    setFormModal({ mode: "add" });
  };

  const openEditModal = (item) => {
    setSelectedType(item.platformKey || "custom");
    setCustomName(item.platformKey === "custom" ? item.name : "");
    setCredsDraft({
      username: item.credentials?.username || "",
      password: item.credentials?.password || "",
      loginUrl: item.credentials?.loginUrl || "",
      note: item.credentials?.note || "",
    });
    setSetupDraft({ ...(item.setup || {}) });
    setShowFormPassword(false);
    setFormModal({ mode: "edit", itemId: item.id });
  };

  const handlePlatformSelectChange = (nextKey) => {
    setSelectedType(nextKey);
    if (nextKey !== "custom") {
      const meta = getPlatformMeta(nextKey);
      setCredsDraft((prev) => ({
        ...prev,
        loginUrl: prev.loginUrl || meta.defaultLoginUrl || "",
      }));
    }
  };

  const handleSavePlatform = async (e) => {
    e.preventDefault();
    const isCustom = selectedType === "custom";
    const meta = getPlatformMeta(selectedType, customName.trim());
    const finalName = isCustom ? customName.trim() : meta.name;

    if (!finalName) {
      toast.error("Please enter a platform name");
      return;
    }

    const payload = {
      platform: finalName,
      platformKey: selectedType,
      username: credsDraft.username.trim(),
      password: credsDraft.password.trim(),
      url: credsDraft.loginUrl.trim(),
      note: credsDraft.note.trim(),
      setupData: setupDraft,
    };

    try {
      setSaving(true);
      if (formModal.mode === "add") {
        const res = await apiJson(
          `${SummaryApi.adminClientVaultCredentials.url}/${customerId}/vault-credentials`,
          { method: "POST", body: JSON.stringify(payload) }
        );
        const saved = res.data;
        const nextRow = {
          _id: saved.id,
          id: saved.id,
          platformKey: saved.platformKey || selectedType,
          name: saved.platform,
          credentials: {
            username: saved.username || "",
            password: saved.password || "",
            loginUrl: saved.url || "",
            note: saved.note || "",
          },
          setup: saved.setupData || {},
          updatedAt: saved.updatedAt,
        };
        setItems((prev) => [nextRow, ...prev]);
        toast.success(`${finalName} saved`);
      } else {
        const res = await apiJson(
          `${SummaryApi.adminClientVaultCredentials.url}/${customerId}/vault-credentials/${formModal.itemId}`,
          { method: "PUT", body: JSON.stringify(payload) }
        );
        const saved = res.data;
        const nextRow = {
          _id: saved.id,
          id: saved.id,
          platformKey: saved.platformKey || selectedType,
          name: saved.platform,
          credentials: {
            username: saved.username || "",
            password: saved.password || "",
            loginUrl: saved.url || "",
            note: saved.note || "",
          },
          setup: saved.setupData || {},
          updatedAt: saved.updatedAt,
        };
        setItems((prev) => prev.map((it) => (it.id === formModal.itemId ? nextRow : it)));
        toast.success(`${finalName} updated`);
      }
      setFormModal(null);
    } catch (err) {
      toast.error(err.message || "Failed to save");
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteItem = async (item) => {
    try {
      await apiJson(
        `${SummaryApi.adminClientVaultCredentials.url}/${customerId}/vault-credentials/${item.id}`,
        { method: "DELETE" }
      );
      setItems((prev) => prev.filter((it) => it.id !== item.id));
      toast.success(`${item.name} deleted`);
    } catch (err) {
      toast.error(err.message || "Failed to delete");
    }
  };

  const handleSaveMaster = async (e) => {
    e.preventDefault();
    try {
      setSavingMaster(true);
      const res = await apiJson(
        `${SummaryApi.adminClientVaultCredentials.url}/${customerId}/business-profile`,
        { method: "PUT", body: JSON.stringify({ profile: masterDraft }) }
      );
      const saved = { ...buildDefaultMaster(customer), ...(res.data || masterDraft) };
      setMaster(saved);
      setMasterDraft(saved);
      setMasterModal({ editing: false });
      toast.success("Business Profile saved");
    } catch (err) {
      toast.error(err.message || "Failed to save Business Profile");
    } finally {
      setSavingMaster(false);
    }
  };

  const openSendModal = (mode, targetItems) => {
    const clientName = customer?.name || customer?.businessName || "Client";
    const block = formatCredentialBlock(targetItems);
    const initialMsg =
      mode === "all"
        ? `Hi ${clientName},\n\nHere are all your saved account credentials:\n\n${block}\n\nPlease keep these details safe.`
        : `Hi ${clientName},\n\nHere are your ${targetItems[0]?.platform || ""} login details:\n\n${block}\n\nLet us know if you need any help.`;
    setDraftMessage(initialMsg);
    setSendModal({ mode, items: targetItems });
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

  const activeFormMeta = getPlatformMeta(selectedType, customName);
  const viewMeta = viewItem && !viewItem.isPortalSystem ? getPlatformMeta(viewItem.platformKey, viewItem.name) : null;

  return (
    <div className="rounded-2xl border border-slate-300 bg-white p-5">
      {/* Compact Header */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-900 text-white">
            <KeyRound size={17} />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-base font-bold text-slate-900">Credentials &amp; Setup</h3>
              <span className="rounded-full border border-slate-300 bg-slate-100 px-2.5 py-0.5 text-[13px] font-semibold text-slate-700">
                {displayList.length}
              </span>
            </div>
            <p className="text-[13px] text-slate-600">
              Save client logins and platform setup details in one place.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setMasterDraft({ ...master });
              setMasterModal({ editing: false });
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-[13px] font-semibold text-slate-800 transition hover:bg-slate-50"
          >
            <Building2 size={14} />
            Business Profile ({masterFilledCount}/{masterTotalCount})
          </button>
          <button
            type="button"
            disabled={sendableItems.length === 0}
            onClick={() => openSendModal("all", sendableItems)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-3.5 py-2 text-[13px] font-semibold text-emerald-800 transition hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Send size={14} />
            Send All Credentials ({sendableItems.length})
          </button>
          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-[13px] font-semibold text-white transition hover:bg-slate-800"
          >
            <Plus size={14} />
            Add Platform
          </button>
        </div>
      </div>

      {/* Existing Shared List UI */}
      <AdminWorkspaceList
        columns={[
          { label: "Platform", className: "col-span-12 lg:col-span-4 text-[13px]" },
          { label: "Account / Handle", className: "col-span-12 lg:col-span-3 text-[13px]" },
          { label: "Status", className: "col-span-6 lg:col-span-2 text-[13px]" },
          { label: "Actions", className: "col-span-6 lg:col-span-3 text-right text-[13px]" },
        ]}
        loading={loading}
        items={displayList}
        emptyText="No platforms added yet. Click 'Add Platform' to add Google Business, Instagram, Facebook, or any custom platform."
        renderRow={(item) => (
          <PlatformListRow
            key={item._id}
            item={item}
            onView={(target) => {
              setShowResetBox(false);
              setViewItem(target);
            }}
            onEdit={(target) => {
              if (target.isPortalSystem) {
                onEditPortalDetails?.();
                return;
              }
              openEditModal(target);
            }}
            onSend={(target) =>
              openSendModal("single", [
                {
                  platform: target.name,
                  username: target.credentials?.username,
                  password: target.credentials?.password,
                  url: target.credentials?.loginUrl,
                  note: target.credentials?.note,
                },
              ])
            }
            onDelete={handleDeleteItem}
          />
        )}
      />

      {/* 1. VIEW MODAL (DOCUMENT STYLE WITH COPY ICONS) */}
      {viewItem ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 px-4 py-6">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-[1.5rem] border border-slate-300 bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-3 border-b border-slate-300 pb-4">
              <div>
                <h3 className="text-lg font-bold text-slate-900">{viewItem.name}</h3>
                <p className="text-[13px] text-slate-600">Click any copy button on the right to copy the value.</p>
              </div>
              <div className="flex items-center gap-2">
                {viewItem.isPortalSystem ? (
                  <>
                    {onEditPortalDetails ? (
                      <button
                        type="button"
                        disabled={editPortalLoading}
                        onClick={() => {
                          setViewItem(null);
                          onEditPortalDetails();
                        }}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-3.5 py-1.5 text-[13px] font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-60"
                      >
                        {editPortalLoading ? <Loader2 size={14} className="animate-spin" /> : <Pencil size={14} />}
                        Edit
                      </button>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => setShowResetBox((v) => !v)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-3.5 py-1.5 text-[13px] font-semibold text-slate-800 hover:bg-slate-50"
                    >
                      <RotateCcw size={14} />
                      {showResetBox ? "Close Reset" : "Reset Password"}
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      const target = viewItem;
                      setViewItem(null);
                      openEditModal(target);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-3.5 py-1.5 text-[13px] font-semibold text-slate-800 hover:bg-slate-50"
                  >
                    <Pencil size={14} />
                    Edit
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setViewItem(null)}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-slate-300 text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                >
                  <X size={16} />
                </button>
              </div>
            </div>

            {viewItem.isPortalSystem && showResetBox ? (
              <div className="mt-4 flex flex-col gap-2 rounded-xl border border-slate-300 bg-slate-50 p-3.5 sm:flex-row sm:items-center">
                <input
                  type="text"
                  value={newPasswordInput}
                  onChange={(e) => setNewPasswordInput(e.target.value)}
                  placeholder="New portal password (min 4 characters)"
                  className={inputCls}
                />
                <button
                  type="button"
                  onClick={async () => {
                    await onResetPassword?.();
                    setShowResetBox(false);
                  }}
                  disabled={resetting}
                  className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-[13px] font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
                >
                  <Save size={14} />
                  {resetting ? "Saving…" : "Set Password"}
                </button>
              </div>
            ) : null}

            <div className="mt-4 space-y-5">
              {/* Section 1: Credentials */}
              <div>
                <div className="mb-2 flex items-center gap-1.5 text-sm font-bold text-slate-800">
                  <KeyRound size={15} />
                  1. Login Credentials
                </div>
                <div className="rounded-xl border border-slate-300 bg-slate-50/40 px-4">
                  <DocumentFieldLine label="Username / Email / Phone" value={viewItem.credentials?.username} />
                  <DocumentFieldLine
                    label="Password"
                    value={viewItem.isPortalSystem ? accessData?.plainPassword : viewItem.credentials?.password}
                    secret
                  />
                  <DocumentFieldLine label="Login URL" value={viewItem.credentials?.loginUrl} isLink />
                  <DocumentFieldLine label="Recovery / 2FA / Note" value={viewItem.credentials?.note} />
                </div>
              </div>

              {/* Section 2: Setup Data or Website Contact Details */}
              {viewItem.isPortalSystem ? (
                <div>
                  <div className="mb-2 flex items-center gap-1.5 text-sm font-bold text-slate-800">
                    <Building2 size={15} className="text-indigo-600" />
                    2. Website Contact Details
                  </div>
                  <div className="rounded-xl border border-slate-300 bg-slate-50/40 px-4">
                    <DocumentFieldLine label="Business Name" value={customer?.businessName} />
                    <DocumentFieldLine label="Contact Name" value={customer?.name} />
                    <DocumentFieldLine label="Primary Phone" value={customer?.phone} />
                    <DocumentFieldLine label="Alternate / WhatsApp Phone" value={customer?.altPhone} />
                  </div>
                </div>
              ) : viewMeta ? (
                <div>
                  <div className="mb-2 flex items-center gap-1.5 text-sm font-bold text-slate-800">
                    <Globe size={15} className="text-indigo-600" />
                    2. Setup Data
                  </div>
                  <div className="rounded-xl border border-slate-300 bg-slate-50/40 px-4">
                    {viewMeta.sharedKeys.map((key) => {
                      const fMeta = MASTER_FIELD_META[key];
                      if (!fMeta) return null;
                      return (
                        <DocumentFieldLine
                          key={key}
                          label={fMeta.label}
                          value={master[key]}
                          isLink={fMeta.isLink}
                          shared
                        />
                      );
                    })}
                    {fullAddress && viewItem.platformKey === "google_business" ? (
                      <DocumentFieldLine label="Full Address" value={fullAddress} shared />
                    ) : null}
                    {viewMeta.setupFields.map((f) => (
                      <DocumentFieldLine
                        key={f.key}
                        label={f.label}
                        value={viewItem.setup?.[f.key]}
                        isLink={f.isLink}
                      />
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}

      {/* 2. ADD / EDIT PLATFORM MODAL (UNIFIED FORM) */}
      {formModal ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 px-4 py-6">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-[1.5rem] border border-slate-300 bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-3 border-b border-slate-300 pb-4">
              <div>
                <h3 className="text-lg font-bold text-slate-900">
                  {formModal.mode === "add" ? "Add Platform" : `Edit ${activeFormMeta.name}`}
                </h3>
                <p className="text-[13px] text-slate-600">
                  Add login details, setup information, or both together.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setFormModal(null)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-slate-300 text-slate-600 hover:bg-slate-100 hover:text-slate-900"
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleSavePlatform} className="mt-4 space-y-5">
              {/* Platform Selector */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-1 block text-[13px] font-semibold text-slate-800">Choose Platform</span>
                  <select
                    value={selectedType}
                    onChange={(e) => handlePlatformSelectChange(e.target.value)}
                    disabled={formModal.mode === "edit"}
                    className={inputCls}
                  >
                    {PLATFORM_DEFINITIONS.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                    <option value="custom">+ Other Platform (Domain, Hosting, Gmail...)</option>
                  </select>
                </label>

                {selectedType === "custom" ? (
                  <label className="block">
                    <span className="mb-1 block text-[13px] font-semibold text-slate-800">Platform Name</span>
                    <input
                      type="text"
                      value={customName}
                      onChange={(e) => setCustomName(e.target.value)}
                      placeholder="e.g. GoDaddy, Hostinger, Gmail"
                      className={inputCls}
                    />
                  </label>
                ) : null}
              </div>

              {/* Section 1: Login Credentials */}
              <div className="rounded-xl border border-slate-300 bg-slate-50/60 p-4">
                <div className="mb-3 flex items-center gap-1.5 text-sm font-bold text-slate-800">
                  <KeyRound size={15} /> 1. Login Credentials
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <label className="block">
                    <span className="mb-1 block text-[13px] font-semibold text-slate-800">Username / Email / Phone</span>
                    <input
                      type="text"
                      value={credsDraft.username}
                      onChange={(e) => setCredsDraft((p) => ({ ...p, username: e.target.value }))}
                      placeholder="Login username or email"
                      className={inputCls}
                    />
                  </label>
                  <label className="block">
                    <span className="mb-1 block text-[13px] font-semibold text-slate-800">Password</span>
                    <div className="relative">
                      <input
                        type={showFormPassword ? "text" : "password"}
                        value={credsDraft.password}
                        onChange={(e) => setCredsDraft((p) => ({ ...p, password: e.target.value }))}
                        placeholder="Account password"
                        className={`${inputCls} pr-9`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowFormPassword((p) => !p)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-800"
                      >
                        {showFormPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                      </button>
                    </div>
                  </label>
                  <label className="block">
                    <span className="mb-1 block text-[13px] font-semibold text-slate-800">Login URL</span>
                    <input
                      type="text"
                      value={credsDraft.loginUrl}
                      onChange={(e) => setCredsDraft((p) => ({ ...p, loginUrl: e.target.value }))}
                      placeholder="https://..."
                      className={inputCls}
                    />
                  </label>
                  <label className="block">
                    <span className="mb-1 block text-[13px] font-semibold text-slate-800">Recovery / 2FA / Note</span>
                    <input
                      type="text"
                      value={credsDraft.note}
                      onChange={(e) => setCredsDraft((p) => ({ ...p, note: e.target.value }))}
                      placeholder="Backup codes, 2FA phone"
                      className={inputCls}
                    />
                  </label>
                </div>
              </div>

              {/* Section 2: Setup Data */}
              <div className="rounded-xl border border-slate-300 bg-slate-50/60 p-4">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-sm font-bold text-slate-800">
                    <MapPin size={15} className="text-indigo-600" /> 2. Setup Data
                  </span>
                  <span className="text-[13px] text-indigo-700">Common details come from Business Profile</span>
                </div>

                <div className="mb-3 flex flex-wrap items-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50/70 px-3 py-2 text-[13px] text-indigo-950">
                  <span className="inline-flex items-center gap-1 font-semibold">
                    <User size={13} /> Business Profile:
                  </span>
                  <span>{master.businessName || "Business Name not set"}</span>
                  <span>•</span>
                  <span>{master.phone || "Phone not set"}</span>
                  {master.mapsLocationLink ? <span>• Maps Link Saved</span> : null}
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {activeFormMeta.setupFields.map((field) => {
                    const val = setupDraft[field.key] || "";
                    return (
                      <label key={field.key} className={`block ${field.multiline ? "sm:col-span-2" : ""}`}>
                        <span className="mb-1 flex items-center justify-between text-[13px] font-semibold text-slate-800">
                          <span>{field.label}</span>
                          {field.maxLength ? (
                            <span className="text-[13px] text-slate-500">
                              {val.length}/{field.maxLength}
                            </span>
                          ) : null}
                        </span>
                        {field.type === "select" ? (
                          <select
                            value={val}
                            onChange={(e) => setSetupDraft((p) => ({ ...p, [field.key]: e.target.value }))}
                            className={inputCls}
                          >
                            <option value="">Select...</option>
                            {field.options.map((opt) => (
                              <option key={opt} value={opt}>
                                {opt}
                              </option>
                            ))}
                          </select>
                        ) : field.multiline ? (
                          <textarea
                            rows={2}
                            maxLength={field.maxLength}
                            value={val}
                            onChange={(e) => setSetupDraft((p) => ({ ...p, [field.key]: e.target.value }))}
                            placeholder={field.placeholder}
                            className={inputCls}
                          />
                        ) : (
                          <input
                            type="text"
                            value={val}
                            onChange={(e) => setSetupDraft((p) => ({ ...p, [field.key]: e.target.value }))}
                            placeholder={field.placeholder}
                            className={inputCls}
                          />
                        )}
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setFormModal(null)}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-[13px] font-semibold text-slate-800 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-[13px] font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
                >
                  {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                  {saving ? "Saving…" : "Save"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {/* 3. BUSINESS PROFILE MODAL */}
      {masterModal ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 px-4 py-6">
          <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-[1.5rem] border border-slate-300 bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-3 border-b border-slate-300 pb-4">
              <div>
                <h3 className="text-lg font-bold text-slate-900">Business Profile</h3>
                <p className="text-[13px] text-slate-600">
                  Fill your client&apos;s common business details once here. They will automatically appear in every platform&apos;s setup view.
                </p>
              </div>
              <div className="flex items-center gap-2">
                {!masterModal.editing ? (
                  <button
                    type="button"
                    onClick={() => setMasterModal({ editing: true })}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-1.5 text-[13px] font-semibold text-white hover:bg-slate-800"
                  >
                    <Pencil size={14} />
                    Edit
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() => setMasterModal(null)}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-slate-300 text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                >
                  <X size={16} />
                </button>
              </div>
            </div>

            {!masterModal.editing ? (
              <div className="mt-4 space-y-5">
                {MASTER_SECTIONS.map((sec) => (
                  <div key={sec.id}>
                    <h4 className="mb-1.5 text-sm font-bold text-slate-800">{sec.title}</h4>
                    <div className="rounded-xl border border-slate-300 bg-slate-50/40 px-4">
                      {sec.fields.map((f) => (
                        <DocumentFieldLine
                          key={f.key}
                          label={f.label}
                          value={master[f.key]}
                          isLink={f.isLink}
                        />
                      ))}
                      {sec.id === "location" && fullAddress ? (
                        <DocumentFieldLine label="Combined Full Address" value={fullAddress} />
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <form onSubmit={handleSaveMaster} className="mt-4 space-y-4">
                {MASTER_SECTIONS.map((sec) => (
                  <div key={sec.id} className="rounded-xl border border-slate-300 bg-slate-50/60 p-4">
                    <h4 className="mb-3 text-sm font-bold text-slate-800">{sec.title}</h4>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      {sec.fields.map((field) => (
                        <label key={field.key} className={`block ${field.wide ? "sm:col-span-2" : ""}`}>
                          <span className="mb-1 block text-[13px] font-semibold text-slate-800">{field.label}</span>
                          {field.multiline ? (
                            <textarea
                              rows={2}
                              value={masterDraft[field.key] || ""}
                              onChange={(e) => setMasterDraft((p) => ({ ...p, [field.key]: e.target.value }))}
                              placeholder={field.placeholder}
                              className={inputCls}
                            />
                          ) : (
                            <input
                              type={field.type || "text"}
                              value={masterDraft[field.key] || ""}
                              onChange={(e) => setMasterDraft((p) => ({ ...p, [field.key]: e.target.value }))}
                              placeholder={field.placeholder}
                              className={inputCls}
                            />
                          )}
                        </label>
                      ))}
                    </div>
                  </div>
                ))}

                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setMasterModal({ editing: false })}
                    className="rounded-xl border border-slate-300 px-4 py-2 text-[13px] font-semibold text-slate-800 hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingMaster}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-[13px] font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
                  >
                    {savingMaster ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                    {savingMaster ? "Saving…" : "Save Business Profile"}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      ) : null}

      {/* 4. SEND / SEND ALL CREDENTIALS MODAL */}
      {sendModal ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 px-4 py-6">
          <div className="w-full max-w-lg rounded-[1.5rem] border border-slate-300 bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-3 border-b border-slate-300 pb-4">
              <div>
                <h3 className="text-lg font-bold text-slate-900">
                  {sendModal.mode === "all"
                    ? "Send All Credentials"
                    : `Send ${sendModal.items[0]?.platform || ""} Login`}
                </h3>
                <p className="mt-0.5 text-[13px] text-slate-600">
                  Send directly to{" "}
                  <span className="font-semibold text-slate-900">
                    {customer?.name || customer?.businessName || "Client"}
                  </span>{" "}
                  via WhatsApp or Email.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSendModal(null)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-slate-300 text-slate-600 hover:bg-slate-100 hover:text-slate-900"
              >
                <X size={16} />
              </button>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-2">
              <span className="text-[13px] font-semibold text-slate-700">Channel:</span>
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
                    className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-[13px] font-semibold transition ${
                      active
                        ? "border-slate-900 bg-slate-900 text-white"
                        : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    <Icon size={14} />
                    {ch.label}
                  </button>
                );
              })}
            </div>

            <div className="mt-4">
              <label className="mb-1.5 block text-[13px] font-semibold text-slate-800">
                Message (editable before sending)
              </label>
              <textarea
                rows={7}
                value={draftMessage}
                onChange={(e) => setDraftMessage(e.target.value)}
                className={inputCls}
              />
            </div>

            <div className="mt-4 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setSendModal(null)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-[13px] font-semibold text-slate-800 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={sending}
                onClick={handleSendCredentials}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-[13px] font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-60"
              >
                {sending ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
                {sending ? "Sending…" : "Send Message"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
