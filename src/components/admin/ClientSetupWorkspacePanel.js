import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import DataSpinner from "./DataSpinner";
import {
  ArrowLeft,
  Building2,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  Globe,
  GripVertical,
  KeyRound,
  Layers,
  Link2,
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
import Surface from "../Surface";
import GlassButton from "../GlassButton";
import Badge from "../Badge";
import {
  MASTER_SECTIONS,
  CUSTOM_FIELD_TYPES,
  cloneMasterSections,
  normalizeBusinessProfileSections,
  makeProfileKey,
  inputCls,
  BusinessHoursPicker,
  LocationPickerInput,
  getFieldLabel,
  getPlatformFieldLabel,
} from "./businessProfileSchema";
import {
  PLATFORM_DEFINITIONS,
  DOMAIN_PARTNERS,
  detectPlatformKey,
  getPlatformMeta,
  getSelectablePlatformSections,
  getFieldTypeBadge,
} from "./platformSchema";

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

function getSendableEntriesForItem(item) {
  if (!item) return [];
  if (item.isPortalSystem) {
    if (!item.credentials?.password) return [];
    return [
      {
        key: "portal_system",
        platform: item.name,
        username: item.credentials.username,
        password: item.credentials.password,
        url: item.credentials.loginUrl,
      },
    ];
  }

  if (item.platformKey === "website_hosting") {
    const entries = [];
    const setup = item.setup || {};
    const creds = item.credentials || {};
    const domainIsClient = setup.domainOwnership !== "agency";
    const hostingIsClient = setup.hostingOwnership !== "agency";

    if (domainIsClient && (creds.username || creds.password)) {
      entries.push({
        key: `${item._id}_domain`,
        platform: `${setup.domainPartner || "Website"} (Domain)`,
        username: creds.username,
        password: creds.password,
        url: creds.loginUrl || setup.domainUrl || "",
        note: creds.note || "",
        extraNote: creds.extraNote || "",
      });
    }
    if (hostingIsClient && (setup.hostingUsername || setup.hostingPassword)) {
      entries.push({
        key: `${item._id}_hosting`,
        platform: `${setup.hostingProvider || "Website"} (Hosting)`,
        username: setup.hostingUsername,
        password: setup.hostingPassword,
        url: setup.hostingUrl || "",
        note: setup.hostingNote || "",
        extraNote: entries.length === 0 ? creds.extraNote || "" : "",
      });
    }
    return entries;
  }

  if (item.credentials?.username || item.credentials?.password) {
    return [
      {
        key: String(item._id),
        platform: item.name,
        username: item.credentials.username,
        password: item.credentials.password,
        url: item.credentials.loginUrl,
        note: item.credentials.note,
        extraNote: item.credentials.extraNote || "",
      },
    ];
  }
  return [];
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

function formatCredentialBlock(items, includeExtraNote = true) {
  return items
    .map((item, idx) => {
      const lines = [
        `${idx + 1}. *${item.platform}*`,
        `   Username: ${item.username || "-"}`,
        `   Password: ${item.password || "-"}`,
      ];
      if (item.url) lines.push(`   Login URL: ${item.url}`);
      if (item.note) lines.push(`   Note: ${item.note}`);
      if (includeExtraNote && item.extraNote) lines.push(`   Description: ${item.extraNote}`);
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

const UNIVERSAL_FIELD_SUGGESTIONS = {
  domainPartner: [
    "merasoftware.com (Cloudflare)",
    "GoDaddy",
    "Hostinger",
    "Namecheap",
    "Cloudflare",
    "BigRock",
  ],
  hostingProvider: [
    "Vercel",
    "Render",
    "Hostinger",
    "cPanel",
    "DigitalOcean",
    "AWS",
    "Cloudflare Pages",
  ],
  companyType: ["Privately Held", "Proprietorship", "Partnership", "Self-Employed", "LLP", "Public Company"],
  companySize: ["1-10 employees", "2-10 employees", "11-50 employees", "51-200 employees"],
  channelNiche: ["Education", "Healthcare", "Business & Finance", "Technology", "Lifestyle", "Real Estate"],
};

const NO_BROWSER_AUTOFILL_PROPS = {
  autoComplete: "off",
  "data-lpignore": "true",
  "data-form-type": "other",
};

const FIELD_SEMANTICS = {
  ownerName: { kinds: ["name"] },
  dob: { kinds: ["dob"] },
  personalEmail: { kinds: ["email"] },
  recoveryPhone: { kinds: ["phone"] },
  businessName: { kinds: ["name"] },
  legalName: { kinds: ["name"] },
  phone: { kinds: ["phone"] },
  altPhone: { kinds: ["phone"] },
  businessEmail: { kinds: ["email"] },
  website: { kinds: ["url"] },
  mapsLocationLink: { kinds: ["url"] },
  logoUrl: { kinds: ["url"] },
  coverUrl: { kinds: ["url"] },
  storefrontPhotoUrl: { kinds: ["url"] },
  username: { kinds: ["email", "phone", "handle", "name"] },
  loginUrl: { kinds: ["url"] },
  linkedGoogleEmail: {
    kinds: ["email"],
    prefillFrom: [
      "platform:google_business:linkedGoogleEmail",
      "platform:youtube:linkedGoogleAccount",
      "master.personalEmail",
      "master.businessEmail",
      "customer.email",
    ],
  },
  verificationContact: {
    kinds: ["phone", "name"],
    prefillFrom: ["master.recoveryPhone", "master.phone", "customer.phone", "master.ownerName"],
  },
  registeredOtpContact: {
    kinds: ["phone", "email"],
    prefillFrom: [
      "master.recoveryPhone",
      "master.phone",
      "customer.phone",
      "master.personalEmail",
      "master.businessEmail",
    ],
  },
  accountDob: {
    kinds: ["dob"],
    prefillFrom: ["master.dobDisplay"],
  },
  linkedFacebookPage: {
    kinds: ["name"],
    prefillFrom: ["platform:facebook:pageName", "master.businessName", "customer.businessName"],
  },
  pageName: {
    kinds: ["name"],
    prefillFrom: ["master.businessName", "customer.businessName", "master.ownerName"],
  },
  adminProfile: {
    kinds: ["name", "email"],
    prefillFrom: ["master.personalEmail", "master.ownerName", "customer.name"],
  },
  linkedWhatsApp: {
    kinds: ["phone"],
    prefillFrom: ["master.altPhone", "master.phone", "customer.altPhone", "customer.phone"],
  },
  channelName: {
    kinds: ["name"],
    prefillFrom: ["master.businessName", "customer.businessName", "master.ownerName"],
  },
  linkedGoogleAccount: {
    kinds: ["email"],
    prefillFrom: [
      "platform:google_business:linkedGoogleEmail",
      "master.personalEmail",
      "master.businessEmail",
      "customer.email",
    ],
  },
  verificationPhone: {
    kinds: ["phone"],
    prefillFrom: ["master.recoveryPhone", "master.phone", "customer.phone"],
  },
  superAdminProfile: {
    kinds: ["name", "email", "url"],
    prefillFrom: ["master.personalEmail", "master.ownerName", "customer.name"],
  },
  displayName: {
    kinds: ["name"],
    prefillFrom: ["master.businessName", "customer.businessName", "master.ownerName"],
  },
  domainUrl: {
    kinds: ["url"],
    prefillFrom: ["master.website"],
  },
  domainEmail: {
    kinds: ["email"],
    prefillFrom: ["master.businessEmail", "master.personalEmail", "customer.email"],
  },
  hostingEmail: {
    kinds: ["email"],
    prefillFrom: ["master.businessEmail", "master.personalEmail", "customer.email"],
  },
  hostingUrl: { kinds: ["url"] },
  domainPartner: { kinds: ["none"] },
  profileLink: { kinds: ["url"] },
  bookingLink: { kinds: ["url"] },
  pageHandle: { kinds: ["handle", "url"] },
  handle: { kinds: ["handle"] },
  slug: { kinds: ["url", "handle"] },
  shortBio: { kinds: ["bio"] },
  bioOverride: { kinds: ["bio"] },
  city: { kinds: ["city"] },
  state: { kinds: ["state"] },
  pincode: { kinds: ["pincode"] },
  addressLine: { kinds: ["address"] },
  secondaryCategories: { kinds: ["none"] },
  keywords: { kinds: ["none"] },
  specialties: { kinds: ["none"] },
  businessManagerId: { kinds: ["none"] },
  accountType: { kinds: ["none"] },
  setupDetails: { kinds: ["none"] },
  gstNumber: { kinds: ["none"] },
  openingDate: { kinds: ["none"] },
  servicesList: { kinds: ["none"] },
  fullDescription: { kinds: ["none"] },
  serviceAreas: { kinds: ["none"] },
  companyType: { kinds: ["none"] },
  companySize: { kinds: ["none"] },
  channelNiche: { kinds: ["none"] },
};

function formatDisplayDob(iso) {
  const m = String(iso || "").trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? `${m[3]}-${m[2]}-${m[1]}` : String(iso || "").trim();
}

function toIsoDob(raw) {
  const s = String(raw || "").trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const m = s.match(/^(\d{2})[-/](\d{2})[-/](\d{4})$/);
  return m ? `${m[3]}-${m[2]}-${m[1]}` : "";
}

function inferKindFromKey(key = "", val = "") {
  const v = String(val || "").trim();
  const k = String(key || "").trim();

  // 1. Value-first strict format classification (prevents non-emails from tagging as email, etc.)
  if (v) {
    if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) return "email";
    if (toIsoDob(v)) return "dob";
    if (/^https?:\/\//i.test(v) || /^www\./i.test(v)) return "url";
    if (/^@[^\s]+$/.test(v)) return "handle";
    const digitsOnly = v.replace(/\D/g, "");
    if (/^\+?[\d\s()-]{7,18}$/.test(v) && digitsOnly.length >= 7 && digitsOnly.length <= 15) {
      return "phone";
    }
  }

  // 2. Key-based classification when value is non-formatted text (or when resolving field target kind)
  if (k === "shortBio" || k === "bioOverride") return "bio";
  if (k === "city" || k === "state" || k === "pincode") return k;
  if (k === "addressLine") return "address";

  const semantic = FIELD_SEMANTICS[k];
  if (semantic?.kinds?.length === 1) return semantic.kinds[0];

  if (k === "username" && v) {
    return /\s/.test(v) ? "name" : "handle";
  }

  const lower = k.toLowerCase();
  if (lower.includes("dob")) return "dob";
  if (lower.includes("email")) return v ? "text" : "email";
  if (lower.includes("phone") || lower.includes("whatsapp") || lower.includes("otp")) return v ? "text" : "phone";
  if (lower.includes("url") || lower.includes("link") || lower.includes("website") || lower.includes("slug")) return v ? "text" : "url";
  if (lower.includes("handle")) return v ? "text" : "handle";
  if (lower.includes("name") || lower.includes("owner") || lower.includes("pagename") || lower.includes("channelname")) return "name";
  return "text";
}

function getFieldKinds(key = "", fallbackKind = "text") {
  const semantic = FIELD_SEMANTICS[key];
  if (semantic?.kinds?.length) return semantic.kinds;
  return [fallbackKind && fallbackKind !== "text" ? fallbackKind : inferKindFromKey(key)];
}

function resolvePrefillValue(sourceSpec, { master, customer, items }) {
  if (!sourceSpec) return "";
  if (sourceSpec === "master.dobDisplay") {
    return formatDisplayDob(master?.dob || "");
  }
  if (sourceSpec.startsWith("master.")) {
    return String(master?.[sourceSpec.slice(7)] || "").trim();
  }
  if (sourceSpec.startsWith("customer.")) {
    return String(customer?.[sourceSpec.slice(9)] || "").trim();
  }
  if (sourceSpec.startsWith("platform:")) {
    const [, pKey, fKey] = sourceSpec.split(":");
    const match = (items || []).find((it) => it.platformKey === pKey);
    return String(match?.setup?.[fKey] || "").trim();
  }
  return "";
}

function resolvePlatformPrefills(platformKey, context) {
  if (!platformKey || platformKey === "custom") return {};
  const keys =
    platformKey === "website_hosting"
      ? ["domainUrl", "domainEmail", "hostingEmail"]
      : getPlatformMeta(platformKey).setupFields.map((f) => f.key);

  const prefilled = {};
  keys.forEach((key) => {
    const sources = FIELD_SEMANTICS[key]?.prefillFrom;
    if (!sources) return;
    for (const src of sources) {
      const val = resolvePrefillValue(src, context);
      if (val) {
        prefilled[key] = val;
        break;
      }
    }
  });
  return prefilled;
}

function applyEntityToMasterDraft(entity, prev) {
  if (!entity) return prev;
  const next = { ...prev };
  if (!String(next.dob || "").trim() && entity.dobIso) next.dob = entity.dobIso;
  if (!String(next.recoveryPhone || "").trim() && entity.phone) next.recoveryPhone = entity.phone;
  if (!String(next.phone || "").trim() && entity.phone) next.phone = entity.phone;
  if (!String(next.personalEmail || "").trim() && entity.email) next.personalEmail = entity.email;
  if (!String(next.businessEmail || "").trim() && entity.email) next.businessEmail = entity.email;
  return next;
}

function applyEntityToSetupDraft(entity, platformKey, prev) {
  if (!entity || !platformKey) return prev;
  const allowedKeys = new Set(
    platformKey === "website_hosting"
      ? ["domainUrl", "domainEmail", "hostingEmail"]
      : getPlatformMeta(platformKey).setupFields.map((f) => f.key)
  );
  const next = { ...prev };
  const fillIfEmpty = (key, val) => {
    if (allowedKeys.has(key) && !String(next[key] || "").trim() && val) {
      next[key] = val;
    }
  };
  fillIfEmpty("accountDob", entity.dobDisplay);
  fillIfEmpty("verificationPhone", entity.phone);
  fillIfEmpty("linkedWhatsApp", entity.phone);
  fillIfEmpty("registeredOtpContact", entity.phone || entity.email);
  fillIfEmpty("verificationContact", entity.phone);
  fillIfEmpty("linkedGoogleEmail", entity.email);
  fillIfEmpty("linkedGoogleAccount", entity.email);
  fillIfEmpty("domainEmail", entity.email);
  fillIfEmpty("hostingEmail", entity.email);
  return next;
}

function buildClientKnowledge(master, masterDraft, items, customer, liveDraft = null, sections = MASTER_SECTIONS) {
  const seen = new Set();
  const pool = [];
  const entitiesById = {};

  const push = (value, kind = "text", label = "", entityId = "") => {
    const clean = String(value || "").trim();
    if (!clean) return;
    const dedupeKey = `${kind}::${clean.toLowerCase()}`;
    if (seen.has(dedupeKey)) return;
    seen.add(dedupeKey);
    pool.push({ value: clean, kind, label, entityId });
  };

  // Build linked client entities (Owner, Business, and saved Platforms)
  const ownerDobRaw = masterDraft?.dob || master?.dob || "";
  const ownerEntity = {
    name: String(masterDraft?.ownerName || master?.ownerName || customer?.name || "").trim(),
    dobIso: toIsoDob(ownerDobRaw),
    dobDisplay: formatDisplayDob(ownerDobRaw),
    phone: String(
      masterDraft?.recoveryPhone ||
        master?.recoveryPhone ||
        masterDraft?.phone ||
        master?.phone ||
        customer?.phone ||
        ""
    ).trim(),
    email: String(
      masterDraft?.personalEmail ||
        master?.personalEmail ||
        masterDraft?.businessEmail ||
        master?.businessEmail ||
        customer?.email ||
        ""
    ).trim(),
  };
  if (ownerEntity.name || ownerEntity.dobIso || ownerEntity.phone || ownerEntity.email) {
    entitiesById.owner = ownerEntity;
  }

  const businessEntity = {
    name: String(masterDraft?.businessName || master?.businessName || customer?.businessName || "").trim(),
    dobIso: ownerEntity.dobIso,
    dobDisplay: ownerEntity.dobDisplay,
    phone: String(
      masterDraft?.phone || master?.phone || masterDraft?.altPhone || master?.altPhone || customer?.phone || ""
    ).trim(),
    email: String(masterDraft?.businessEmail || master?.businessEmail || customer?.email || "").trim(),
  };
  if (businessEntity.name || businessEntity.phone || businessEntity.email) {
    entitiesById.business = businessEntity;
  }

  // 1. Live unsaved Business Profile draft + saved Business Profile
  [masterDraft, master].forEach((sourceObj) => {
    if (!sourceObj) return;
    (Array.isArray(sections) ? sections : MASTER_SECTIONS).forEach((sec) => {
      sec.fields.forEach((f) => {
        if (f.key === "businessHours") return;
        const val = sourceObj[f.key];
        if (!val) return;
        const isOwnerSec = sec.id === "owner";
        const entityId = isOwnerSec ? "owner" : sec.id === "business" ? "business" : "";
        const label = isOwnerSec ? "Owner" : "Business Profile";
        if (f.key === "dob") {
          push(formatDisplayDob(val), "dob", label, entityId);
          return;
        }
        push(val, f.kind || inferKindFromKey(f.key, val), label, entityId);
      });
    });
  });

  // 2. Fallback client record fields
  push(customer?.businessName, "name", "Client", "business");
  push(customer?.name, "name", "Client", "owner");
  push(customer?.phone, "phone", "Client", "business");
  push(customer?.altPhone, "phone", "Client", "business");
  push(customer?.email, "email", "Client", "business");

  // 3. This client's other saved platforms (NEVER passwords!)
  (items || []).forEach((it) => {
    const setup = it.setup || {};
    const entityId = `platform:${it.id || it.name}`;
    const pEntity = {
      name: String(setup.pageName || setup.channelName || setup.displayName || "").trim(),
      dobIso: toIsoDob(setup.accountDob || ""),
      dobDisplay: formatDisplayDob(setup.accountDob || ""),
      phone: String(
        setup.verificationPhone ||
          setup.linkedWhatsApp ||
          (inferKindFromKey("", setup.registeredOtpContact) === "phone" ? setup.registeredOtpContact : "") ||
          ""
      ).trim(),
      email: String(
        setup.linkedGoogleEmail ||
          setup.linkedGoogleAccount ||
          setup.domainEmail ||
          setup.hostingEmail ||
          (inferKindFromKey("", setup.registeredOtpContact) === "email" ? setup.registeredOtpContact : "") ||
          (inferKindFromKey("", it.credentials?.username) === "email" ? it.credentials?.username : "") ||
          ""
      ).trim(),
    };
    if (pEntity.name || pEntity.dobIso || pEntity.phone || pEntity.email) {
      entitiesById[entityId] = pEntity;
    }

    push(
      it.credentials?.username,
      inferKindFromKey("username", it.credentials?.username),
      it.name,
      entityId
    );
    push(it.credentials?.loginUrl, "url", it.name, "");
    Object.entries(setup).forEach(([k, v]) => {
      if (k === "hostingPassword" || k === "domainOwnership" || k === "hostingOwnership") return;
      push(v, inferKindFromKey(k, v), it.name, entityId);
    });
  });

  // 4. Current unsaved platform modal drafts (so sibling fields see newly typed values)
  if (liveDraft) {
    const { credsDraft: liveCreds, setupDraft: liveSetup } = liveDraft;
    if (liveCreds?.username) {
      push(liveCreds.username, inferKindFromKey("", liveCreds.username), "Current Form", "");
    }
    if (liveCreds?.loginUrl) {
      push(liveCreds.loginUrl, "url", "Current Form", "");
    }
    Object.entries(liveSetup || {}).forEach(([k, v]) => {
      if (k === "hostingPassword" || k === "domainOwnership" || k === "hostingOwnership") return;
      push(v, inferKindFromKey(k, v), "Current Form", "");
    });
  }

  return { pool, entitiesById };
}

function SmartSuggestInput({
  value,
  onChange,
  onSelectSuggestion,
  suggestions = [],
  universalValues = [],
  kind = "text",
  kinds,
  placeholder = "",
  multiline = false,
  maxLength,
  name,
}) {
  const wrapRef = useRef(null);
  const inputRef = useRef(null);
  const [focused, setFocused] = useState(false);
  const [activeIdx, setActiveIdx] = useState(-1);

  const allowedKinds = useMemo(() => {
    if (Array.isArray(kinds) && kinds.length > 0) return kinds;
    return [kind || "text"];
  }, [kinds, kind]);

  useEffect(() => {
    const onOutside = (e) => {
      if (!wrapRef.current?.contains(e.target)) {
        setFocused(false);
        setActiveIdx(-1);
      }
    };
    document.addEventListener("mousedown", onOutside);
    return () => document.removeEventListener("mousedown", onOutside);
  }, []);

  const current = String(value || "");
  const query = current.trim().toLowerCase();

  const matches = useMemo(() => {
    if (!focused) return [];
    const poolDisabled =
      allowedKinds.length === 0 ||
      (allowedKinds.length === 1 && (allowedKinds[0] === "none" || allowedKinds[0] === "text"));

    const clientItems = poolDisabled
      ? []
      : suggestions
          .filter((s) => allowedKinds.includes(s.kind))
          .map((s) => ({ ...s, isClient: true }));

    const presetItems = universalValues.map((v) => ({
      value: v,
      kind: allowedKinds[0] || "text",
      label: "Preset",
      isClient: false,
    }));

    const combined = [...clientItems, ...presetItems];
    if (combined.length === 0) return [];

    if (!query) {
      const seenEmpty = new Set();
      const filtered = [];
      combined.forEach((item) => {
        const val = String(item.value || "").trim();
        if (!val) return;
        const lower = val.toLowerCase();
        if (seenEmpty.has(lower)) return;
        seenEmpty.add(lower);
        filtered.push(item);
      });
      return filtered.slice(0, 6);
    }

    const prefixClient = [];
    const prefixUniversal = [];
    const containsClient = [];
    const containsUniversal = [];
    const seen = new Set();

    combined.forEach((item) => {
      const val = String(item.value || "").trim();
      if (!val) return;
      const lower = val.toLowerCase();
      if (lower === query || seen.has(lower)) return;

      if (lower.startsWith(query)) {
        seen.add(lower);
        (item.isClient ? prefixClient : prefixUniversal).push(item);
      } else if (lower.includes(query)) {
        seen.add(lower);
        (item.isClient ? containsClient : containsUniversal).push(item);
      }
    });

    return [...prefixClient, ...prefixUniversal, ...containsClient, ...containsUniversal].slice(0, 6);
  }, [focused, query, suggestions, universalValues, allowedKinds]);

  const ghostMatch = useMemo(() => {
    if (multiline || !focused || !current || matches.length === 0) return null;
    const first = matches[0];
    if (first.value.toLowerCase().startsWith(current.toLowerCase()) && first.value.length > current.length) {
      return first;
    }
    return null;
  }, [multiline, focused, current, matches]);

  const acceptItem = (item) => {
    if (!item) return;
    onChange(item.value);
    onSelectSuggestion?.(item);
    setFocused(false);
    setActiveIdx(-1);
  };

  const handleKeyDown = (e) => {
    if (e.key === "Escape") {
      setFocused(false);
      setActiveIdx(-1);
      return;
    }

    if (!multiline && ghostMatch) {
      const el = inputRef.current;
      const atEnd = el && el.selectionStart === current.length && el.selectionEnd === current.length;
      if ((e.key === "ArrowRight" && atEnd) || e.key === "Tab") {
        e.preventDefault();
        acceptItem(ghostMatch);
        return;
      }
    }

    if (matches.length === 0) return;

    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIdx((prev) => (prev + 1) % matches.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIdx((prev) => (prev <= 0 ? matches.length - 1 : prev - 1));
    } else if (e.key === "Enter" && activeIdx >= 0 && matches[activeIdx]) {
      e.preventDefault();
      acceptItem(matches[activeIdx]);
    }
  };

  return (
    <div ref={wrapRef} className="relative w-full">
      {multiline ? (
        <textarea
          ref={inputRef}
          rows={2}
          maxLength={maxLength}
          name={name}
          {...NO_BROWSER_AUTOFILL_PROPS}
          value={current}
          onFocus={() => setFocused(true)}
          onChange={(e) => {
            onChange(e.target.value);
            setActiveIdx(-1);
          }}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          className={inputCls}
        />
      ) : (
        <div className="relative w-full">
          {ghostMatch ? (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 flex items-center overflow-hidden whitespace-pre rounded-xl border border-transparent px-3 py-2 text-sm"
            >
              <span className="invisible">{current}</span>
              <span className="text-slate-400">{ghostMatch.value.slice(current.length)}</span>
            </div>
          ) : null}
          <input
            ref={inputRef}
            type="text"
            name={name}
            {...NO_BROWSER_AUTOFILL_PROPS}
            value={current}
            onFocus={() => setFocused(true)}
            onChange={(e) => {
              onChange(e.target.value);
              setActiveIdx(-1);
            }}
            onKeyDown={handleKeyDown}
            placeholder={placeholder}
            className={`${inputCls} relative bg-transparent`}
          />
        </div>
      )}

      {focused && matches.length > 0 ? (
        <div className="absolute left-0 top-full z-40 mt-1 w-full overflow-hidden rounded-xl border border-slate-300 bg-white shadow-xl">
          {ghostMatch ? (
            <div className="border-b border-slate-200 bg-slate-50 px-3 py-1 text-[13px] text-slate-600">
              Press <span className="font-bold text-slate-900">→</span> or <span className="font-bold text-slate-900">Tab</span> to fill
            </div>
          ) : null}
          <div className="max-h-48 overflow-y-auto divide-y divide-slate-100">
            {matches.map((item, idx) => (
              <button
                key={`${item.value}_${idx}`}
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  acceptItem(item);
                }}
                className={`flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-[13px] transition ${
                  idx === activeIdx ? "bg-slate-900 text-white" : "text-slate-800 hover:bg-slate-100"
                }`}
              >
                <span className="truncate font-medium">{item.value}</span>
                {item.label ? (
                  <span
                    className={`shrink-0 rounded-md px-1.5 py-0.5 text-[11px] font-semibold ${
                      idx === activeIdx ? "bg-white/20 text-white" : "bg-slate-100 text-slate-500"
                    }`}
                  >
                    {item.label}
                  </span>
                ) : null}
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}

function DbOptionSelect({ value, options = [], onChange, onAddOption, placeholder = "Select One" }) {
  const [adding, setAdding] = useState(false);
  const [customInput, setCustomInput] = useState("");
  const [savingOpt, setSavingOpt] = useState(false);

  const mergedOptions = useMemo(() => {
    const clean = [...options];
    const v = String(value || "").trim();
    if (v && !clean.some((opt) => opt.toLowerCase() === v.toLowerCase())) {
      clean.unshift(v);
    }
    return clean;
  }, [options, value]);

  const handleCreate = async () => {
    const clean = customInput.trim();
    if (!clean) return;
    try {
      setSavingOpt(true);
      const savedName = await onAddOption(clean);
      onChange(savedName || clean);
      setCustomInput("");
      setAdding(false);
    } finally {
      setSavingOpt(false);
    }
  };

  return (
    <div className="space-y-2">
      <select
        value={value || ""}
        onChange={(e) => {
          if (e.target.value === "__add_custom__") {
            setAdding(true);
            return;
          }
          onChange(e.target.value);
        }}
        className={inputCls}
      >
        <option value="">{placeholder}</option>
        {mergedOptions.map((opt) => (
          <option key={opt} value={opt}>
            {opt}
          </option>
        ))}
        <option value="__add_custom__">+ Add Custom...</option>
      </select>

      {adding ? (
        <div className="flex items-center gap-2 rounded-xl border border-slate-300 bg-slate-50 p-2">
          <input
            type="text"
            value={customInput}
            onChange={(e) => setCustomInput(e.target.value)}
            placeholder="Enter new option"
            className="flex-1 rounded-lg border border-slate-400 bg-white px-2.5 py-1.5 text-[13px] text-slate-900 focus:border-slate-700 focus:outline-none"
            autoFocus
          />
          <button
            type="button"
            disabled={savingOpt}
            onClick={handleCreate}
            className="rounded-lg bg-slate-900 px-3 py-1.5 text-[13px] font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
          >
            {savingOpt ? "Saving…" : "Add"}
          </button>
          <button
            type="button"
            onClick={() => {
              setAdding(false);
              setCustomInput("");
            }}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[13px] font-semibold text-slate-700 hover:bg-slate-100"
          >
            Cancel
          </button>
        </div>
      ) : null}
    </div>
  );
}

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
    const isWebsiteHosting = item.platformKey === "website_hosting";
    const sendEntries = getSendableEntriesForItem(item);
    const canSend = sendEntries.length > 0;
    const hasLogin = isWebsiteHosting ? canSend : Boolean(creds.username || creds.password);
    const hasSetup = hasAnyValue(setup);
    const subtitle = isWebsiteHosting
      ? setup.domainUrl || setup.domainPartner || setup.hostingProvider || "No details added yet"
      : creds.username || setup.handle || setup.pageName || setup.channelName || creds.loginUrl || "No details added yet";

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
        className="group grid cursor-pointer grid-cols-12 items-center gap-3 px-4 py-3.5 text-left transition hover:bg-[var(--glass-bg-hover)] focus:bg-[var(--glass-bg-hover)] focus:outline-none sm:px-6"
      >
        {/* Col 1: Platform */}
        <div className="col-span-12 flex items-center gap-2.5 lg:col-span-4">
          <div
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border ${
              item.isPortalSystem
                ? "border-[var(--accent-soft-border)] bg-[var(--accent-soft-bg)] text-accent-text"
                : "border-[var(--glass-border)] bg-[var(--glass-bg-subtle)] text-[var(--text-secondary)]"
            }`}
          >
            {item.isPortalSystem ? <Lock size={15} /> : <Layers size={15} />}
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-[var(--text-primary)]">{item.name}</p>
          </div>
        </div>

        {/* Col 2: Account / Handle */}
        <div className="col-span-12 min-w-0 lg:col-span-3">
          <p className="truncate text-[13px] text-[var(--text-secondary)]">{subtitle}</p>
        </div>

        {/* Col 3: Status */}
        <div className="col-span-6 flex flex-wrap items-center gap-1.5 lg:col-span-2">
          <Badge tone={hasLogin ? "success" : "neutral"} size="sm">
            Login
          </Badge>
          {!item.isPortalSystem ? (
            <Badge tone={hasSetup ? "pending" : "neutral"} size="sm">
              Setup
            </Badge>
          ) : (
            <Badge tone="neutral" size="sm">
              Website Login
            </Badge>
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
            disabled={!canSend}
            onMouseDown={(e) => e.preventDefault()}
            onClick={(e) => {
              e.stopPropagation();
              onSend(item);
            }}
            className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-emerald-300 bg-emerald-50 text-emerald-700 transition hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-40"
            title={
              canSend
                ? "Send credentials"
                : isWebsiteHosting
                  ? "Agency-managed domain & hosting cannot be sent"
                  : "Add login credentials first to send"
            }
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
  onActivityChanged,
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
  const [credsDraft, setCredsDraft] = useState({ username: "", password: "", loginUrl: "", note: "", extraNote: "" });
  const [setupDraft, setSetupDraft] = useState({});
  const [showFormPassword, setShowFormPassword] = useState(false);

  // Business Profile Form state
  const [masterDraft, setMasterDraft] = useState(() => buildDefaultMaster(customer));
  const [savingMaster, setSavingMaster] = useState(false);

  // Global Custom Field Labels & Dynamic Schema (Business Profile + Platform Setup Fields)
  const [fieldLabels, setFieldLabels] = useState({});
  const [customSections, setCustomSections] = useState(null);
  const [sectionsDraft, setSectionsDraft] = useState([]);
  const [addingFieldInSecId, setAddingFieldInSecId] = useState(null);
  const [newFieldDraft, setNewFieldDraft] = useState({ label: "", type: "text", placeholder: "" });
  const [addingCategory, setAddingCategory] = useState(false);
  const [newCategoryTitle, setNewCategoryTitle] = useState("");
  const [draggedField, setDraggedField] = useState(null);
  const [dropTarget, setDropTarget] = useState(null);
  const [draggedCategoryId, setDraggedCategoryId] = useState(null);
  const [dropCategoryId, setDropCategoryId] = useState(null);
  const [unsavedMasterConfirm, setUnsavedMasterConfirm] = useState(null); // 'labels' | 'master' | null
  const newCategoryInputRef = useRef(null);
  const newFieldContainerRef = useRef(null);
  const newFieldNameInputRef = useRef(null);
  const [platformFieldLabels, setPlatformFieldLabels] = useState({});
  const [savingFieldLabels, setSavingFieldLabels] = useState(false);
  const [editingPlatformLabels, setEditingPlatformLabels] = useState(false);
  const [platformLabelsDraft, setPlatformLabelsDraft] = useState({});
  const [savingPlatformLabels, setSavingPlatformLabels] = useState(false);

  useEffect(() => {
    if (!addingCategory) return;
    const raf = requestAnimationFrame(() => {
      newCategoryInputRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      newCategoryInputRef.current?.focus();
    });
    return () => cancelAnimationFrame(raf);
  }, [addingCategory]);

  useEffect(() => {
    if (!addingFieldInSecId) return;
    const raf = requestAnimationFrame(() => {
      newFieldContainerRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      newFieldNameInputRef.current?.focus();
    });
    return () => cancelAnimationFrame(raf);
  }, [addingFieldInSecId]);

  const effectiveSections = useMemo(
    () => normalizeBusinessProfileSections(customSections, fieldLabels),
    [customSections, fieldLabels]
  );
  const effectiveProfileKeys = useMemo(
    () => effectiveSections.flatMap((sec) => sec.fields.map((f) => f.key)),
    [effectiveSections]
  );
  const effectiveFieldMeta = useMemo(() => {
    const acc = {};
    effectiveSections.forEach((sec) => {
      sec.fields.forEach((f) => {
        acc[f.key] = f;
      });
    });
    return acc;
  }, [effectiveSections]);

  const isLabelsDirty = useMemo(() => {
    if (!masterModal?.editingLabels) return false;
    return JSON.stringify(sectionsDraft) !== JSON.stringify(effectiveSections);
  }, [masterModal, sectionsDraft, effectiveSections]);

  const isMasterDirty = useMemo(() => {
    if (!masterModal?.editing) return false;
    return JSON.stringify(masterDraft) !== JSON.stringify(master);
  }, [masterModal, masterDraft, master]);

  useEffect(() => {
    if (!unsavedMasterConfirm) return;
    const onKey = (event) => {
      if (event.key === "Escape" && !savingMaster && !savingFieldLabels) {
        event.preventDefault();
        event.stopPropagation();
        setUnsavedMasterConfirm(null);
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [unsavedMasterConfirm, savingMaster, savingFieldLabels]);

  // Share Business Profile Intake Link state
  const [shareLinkModal, setShareLinkModal] = useState(false);
  const [shareSelectedFields, setShareSelectedFields] = useState([]);
  const [shareGenerating, setShareGenerating] = useState(false);
  const [generatedFormUrl, setGeneratedFormUrl] = useState("");
  const [shareLinksHistory, setShareLinksHistory] = useState([]);
  const [loadingShareLinks, setLoadingShareLinks] = useState(false);
  const [shareLinkTab, setShareLinkTab] = useState("business");
  const [sharePlatformSelections, setSharePlatformSelections] = useState({});
  const [renamingPlatformKey, setRenamingPlatformKey] = useState(null);
  const [renamingPlatformDraft, setRenamingPlatformDraft] = useState({});
  const [savingPlatformRename, setSavingPlatformRename] = useState(false);

  // Send Modal state
  const [sendChannel, setSendChannel] = useState("whatsapp");
  const [selectedSendKeys, setSelectedSendKeys] = useState([]);
  const [draftMessage, setDraftMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [showHostingPassword, setShowHostingPassword] = useState(false);

  // Database-backed dropdown options (categories, hosting providers, domain partners)
  const [setupOptions, setSetupOptions] = useState({
    business_category: UNIVERSAL_FIELD_SUGGESTIONS.business_category || [
      "Dental Clinic",
      "Healthcare / Clinic",
      "Salon & Spa",
      "Real Estate",
      "Education / Coaching",
      "Restaurant / Cafe",
      "Retail / Boutique",
      "IT / Software",
      "Fitness / Gym",
      "CA / Legal / Consulting",
      "E-Commerce",
      "Digital Agency",
    ],
    hosting_provider: UNIVERSAL_FIELD_SUGGESTIONS.hostingProvider,
    domain_partner: DOMAIN_PARTNERS.filter((d) => d.name !== "Other").map((d) => d.name),
  });

  // Portal password reset inside View modal
  const [showResetBox, setShowResetBox] = useState(false);

  const customerRef = useRef(customer);
  customerRef.current = customer;

  const loadWorkspaceData = useCallback(async () => {
    if (!customerId) return;
    try {
      setLoading(true);
      const [credsRes, profileRes, optionsRes, labelsRes] = await Promise.all([
        apiJson(`${SummaryApi.adminClientVaultCredentials.url}/${customerId}/vault-credentials`),
        apiJson(`${SummaryApi.adminClientVaultCredentials.url}/${customerId}/business-profile`).catch(() => ({ data: {} })),
        apiJson(SummaryApi.adminSetupOptions.url).catch(() => ({ data: null })),
        apiJson(SummaryApi.adminBusinessProfileFieldLabels.url).catch(() => ({ data: {} })),
      ]);

      if (labelsRes?.data) {
        setFieldLabels(
          labelsRes.data.businessProfileFieldLabels && typeof labelsRes.data.businessProfileFieldLabels === "object"
            ? labelsRes.data.businessProfileFieldLabels
            : {}
        );
        if (Array.isArray(labelsRes.data.businessProfileSchema) && labelsRes.data.businessProfileSchema.length > 0) {
          setCustomSections(labelsRes.data.businessProfileSchema);
        }
        setPlatformFieldLabels(
          labelsRes.data.platformFieldLabels && typeof labelsRes.data.platformFieldLabels === "object"
            ? labelsRes.data.platformFieldLabels
            : {}
        );
      }

      if (optionsRes?.data) {
        setSetupOptions((prev) => ({
          business_category: optionsRes.data.business_category?.length
            ? optionsRes.data.business_category
            : prev.business_category,
          hosting_provider: optionsRes.data.hosting_provider?.length
            ? optionsRes.data.hosting_provider
            : prev.hosting_provider,
          domain_partner: optionsRes.data.domain_partner?.length
            ? optionsRes.data.domain_partner
            : prev.domain_partner,
        }));
      }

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
          extraNote: row.extraNote || "",
        },
        setup: row.setupData || {},
        updatedAt: row.updatedAt,
      }));
      setItems(rows);

      const savedProfile = profileRes?.data || {};
      const defaults = buildDefaultMaster(customerRef.current);
      const merged = { ...defaults };
      Object.entries(savedProfile).forEach(([k, v]) => {
        if (String(v || "").trim() !== "" || !(k in merged)) {
          merged[k] = v;
        }
      });
      setMaster(merged);
    } catch (err) {
      toast.error(err.message || "Failed to load credentials & setup data");
    } finally {
      setLoading(false);
    }
  }, [customerId]);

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

  const sendableItems = useMemo(
    () => displayList.flatMap((it) => getSendableEntriesForItem(it)),
    [displayList]
  );

  const fullAddress = useMemo(
    () => [master.addressLine, master.city, master.state, master.pincode].filter(Boolean).join(", "),
    [master]
  );

  const { pool: clientSuggestionPool, entitiesById: clientEntitiesById } = useMemo(
    () =>
      buildClientKnowledge(
        master,
        masterModal?.editing ? masterDraft : null,
        items,
        customer,
        formModal ? { credsDraft, setupDraft } : null,
        effectiveSections
      ),
    [master, masterModal, masterDraft, items, customer, formModal, credsDraft, setupDraft, effectiveSections]
  );

  const handleSuggestionEntitySelect = useCallback(
    (item, targetMode) => {
      const entity = item?.entityId ? clientEntitiesById[item.entityId] : null;
      if (!entity) return;
      if (targetMode === "master") {
        setMasterDraft((prev) => applyEntityToMasterDraft(entity, prev));
      } else if (targetMode === "setup") {
        setSetupDraft((prev) => applyEntityToSetupDraft(entity, selectedType, prev));
      }
    },
    [clientEntitiesById, selectedType]
  );

  const handleCreateSetupOption = useCallback(async (type, name) => {
    const clean = String(name || "").trim();
    if (!clean) return "";
    try {
      const res = await apiJson(SummaryApi.adminSetupOptions.url, {
        method: "POST",
        body: JSON.stringify({ type, name: clean }),
      });
      const savedName = res?.data?.name || clean;
      setSetupOptions((prev) => {
        const list = prev[type] || [];
        if (list.some((x) => x.toLowerCase() === savedName.toLowerCase())) return prev;
        return { ...prev, [type]: [...list, savedName] };
      });
      toast.success(`Added "${savedName}"`);
      return savedName;
    } catch (err) {
      toast.error(err.message || "Could not save option");
      return clean;
    }
  }, []);

  const allDomainPartners = useMemo(() => {
    const baseNames = new Set(DOMAIN_PARTNERS.map((d) => d.name.toLowerCase()));
    const extras = (setupOptions.domain_partner || [])
      .filter((name) => !baseNames.has(String(name).toLowerCase()))
      .map((name) => ({ name, loginUrl: "", needsUsername: true }));
    const withoutOther = DOMAIN_PARTNERS.filter((d) => d.name !== "Other");
    const other = DOMAIN_PARTNERS.find((d) => d.name === "Other");
    return [...withoutOther, ...extras, ...(other ? [other] : [])];
  }, [setupOptions.domain_partner]);

  const openAddModal = () => {
    setSelectedType("");
    setCustomName("");
    setCredsDraft({ username: "", password: "", loginUrl: "", note: "", extraNote: "" });
    setSetupDraft({ domainOwnership: "", hostingOwnership: "" });
    setShowFormPassword(false);
    setShowHostingPassword(false);
    setEditingPlatformLabels(false);
    setFormModal({ mode: "add" });
  };

  const openEditModal = (item) => {
    const setupObj = { ...(item.setup || {}) };
    if (item.platformKey === "website_hosting" && setupObj.domainPartner && !setupObj.domainPartnerChoice) {
      const known = DOMAIN_PARTNERS.find((p) => p.name.toLowerCase() === String(setupObj.domainPartner).toLowerCase());
      if (known && known.name !== "Other") {
        setupObj.domainPartnerChoice = known.name;
      } else {
        setupObj.domainPartnerChoice = "Other";
        setupObj.domainPartnerCustom = setupObj.domainPartner;
      }
    }
    setSelectedType(item.platformKey || "custom");
    setCustomName(item.platformKey === "custom" ? item.name : "");
    setCredsDraft({
      username: item.credentials?.username || "",
      password: item.credentials?.password || "",
      loginUrl: item.credentials?.loginUrl || "",
      note: item.credentials?.note || "",
      extraNote: item.credentials?.extraNote || "",
    });
    setSetupDraft(setupObj);
    setShowFormPassword(false);
    setShowHostingPassword(false);
    setEditingPlatformLabels(false);
    setFormModal({ mode: "edit", itemId: item.id });
  };

  const handlePlatformSelectChange = (nextKey) => {
    setSelectedType(nextKey);
    if (!nextKey) {
      setCredsDraft({ username: "", password: "", loginUrl: "", note: "", extraNote: "" });
      setSetupDraft({});
      return;
    }
    if (nextKey === "website_hosting") {
      setCredsDraft({ username: "", password: "", loginUrl: "", note: "", extraNote: "" });
      setSetupDraft({ domainOwnership: "", hostingOwnership: "" });
      return;
    }
    if (nextKey !== "custom") {
      const meta = getPlatformMeta(nextKey);
      setCredsDraft((prev) => ({
        ...prev,
        loginUrl: formModal?.mode === "add" ? meta.defaultLoginUrl || "" : prev.loginUrl || meta.defaultLoginUrl || "",
      }));
      if (formModal?.mode === "add") {
        const prefills = resolvePlatformPrefills(nextKey, { master, customer, items });
        setSetupDraft(prefills);
      }
      return;
    }
    if (formModal?.mode === "add") {
      setSetupDraft({});
    }
  };

  const handleSavePlatform = async (e) => {
    e.preventDefault();
    if (!selectedType) {
      toast.error("Please select a platform first");
      return;
    }
    const isCustom = selectedType === "custom";
    const meta = getPlatformMeta(selectedType, customName.trim());
    const finalName = isCustom ? customName.trim() : meta.name;

    if (!finalName) {
      toast.error("Please enter a platform name");
      return;
    }

    const isWebsiteHosting = selectedType === "website_hosting";
    const domainIsAgency = isWebsiteHosting && setupDraft.domainOwnership === "agency";
    const hostingIsAgency = isWebsiteHosting && setupDraft.hostingOwnership === "agency";

    const cleanSetup = { ...setupDraft };
    let hostingPasswordPayload = "";
    if (isWebsiteHosting) {
      if (!setupDraft.domainOwnership && !setupDraft.hostingOwnership) {
        toast.error("Please select Domain Type or Hosting Type");
        return;
      }
      if (domainIsAgency) {
        delete cleanSetup.domainPartnerChoice;
        delete cleanSetup.domainPartnerCustom;
        delete cleanSetup.domainEmail;
      }
      if (setupDraft.domainOwnership === "client") {
        const chosenPartner =
          setupDraft.domainPartnerChoice === "Other"
            ? String(setupDraft.domainPartnerCustom || "").trim()
            : String(setupDraft.domainPartnerChoice || "").trim();
        if (chosenPartner) {
          cleanSetup.domainPartner = chosenPartner;
          if (
            setupDraft.domainPartnerChoice === "Other" &&
            !allDomainPartners.some((d) => d.name.toLowerCase() === chosenPartner.toLowerCase())
          ) {
            handleCreateSetupOption("domain_partner", chosenPartner);
          }
        }
      }
      if (hostingIsAgency) {
        cleanSetup.hostingUsername = "";
        hostingPasswordPayload = "";
      } else {
        hostingPasswordPayload = String(cleanSetup.hostingPassword || "").trim();
      }
      delete cleanSetup.hostingPassword;
    }

    const payload = {
      platform: finalName,
      platformKey: selectedType,
      username: domainIsAgency ? "" : credsDraft.username.trim(),
      password: domainIsAgency ? "" : credsDraft.password.trim(),
      hostingPassword: hostingPasswordPayload,
      url: domainIsAgency ? "" : credsDraft.loginUrl.trim(),
      note: domainIsAgency ? "" : credsDraft.note.trim(),
      extraNote: credsDraft.extraNote.trim(),
      setupData: cleanSetup,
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
            extraNote: saved.extraNote || "",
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
            extraNote: saved.extraNote || "",
          },
          setup: saved.setupData || {},
          updatedAt: saved.updatedAt,
        };
        setItems((prev) => prev.map((it) => (it.id === formModal.itemId ? nextRow : it)));
        toast.success(`${finalName} updated`);
      }
      setFormModal(null);
      onActivityChanged?.();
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
      onActivityChanged?.();
    } catch (err) {
      toast.error(err.message || "Failed to delete");
    }
  };

  const handleSaveMaster = async (e) => {
    e?.preventDefault?.();
    try {
      setSavingMaster(true);
      const res = await apiJson(
        `${SummaryApi.adminClientVaultCredentials.url}/${customerId}/business-profile`,
        { method: "PUT", body: JSON.stringify({ profile: masterDraft }) }
      );
      const saved = { ...buildDefaultMaster(customer), ...(res.data || masterDraft) };
      setMaster(saved);
      setMasterDraft(saved);
      setUnsavedMasterConfirm(null);
      setMasterModal({ editing: false, editingLabels: false });
      toast.success("Business Profile saved");
    } catch (err) {
      toast.error(err.message || "Failed to save Business Profile");
    } finally {
      setSavingMaster(false);
    }
  };

  const handleSaveBusinessFieldLabels = async (e) => {
    e?.preventDefault?.();
    const cleaned = sectionsDraft
      .map((sec) => ({
        ...sec,
        title: String(sec.title || "").trim() || "Untitled Category",
        fields: (sec.fields || [])
          .map((f) => ({
            ...f,
            label: String(f.label || "").trim() || f.defaultLabel || "Untitled Field",
          }))
          .filter((f) => Boolean(f.key)),
      }));

    const nextFieldLabels = {};
    cleaned.forEach((sec) => {
      sec.fields.forEach((f) => {
        if (!f.isCustom && f.defaultLabel && f.label !== f.defaultLabel) {
          nextFieldLabels[f.key] = f.label;
        }
      });
    });

    try {
      setSavingFieldLabels(true);
      setCustomSections(cleaned);
      const res = await apiJson(SummaryApi.adminBusinessProfileFieldLabels.url, {
        method: "PUT",
        body: JSON.stringify({
          businessProfileFieldLabels: nextFieldLabels,
          businessProfileSchema: cleaned,
        }),
      });
      setFieldLabels(res?.data?.businessProfileFieldLabels || nextFieldLabels);
      if (Array.isArray(res?.data?.businessProfileSchema) && res.data.businessProfileSchema.length > 0) {
        setCustomSections(res.data.businessProfileSchema);
      }
      setUnsavedMasterConfirm(null);
      setMasterModal({ editing: false, editingLabels: false });
      toast.success("Business Profile fields & categories updated");
    } catch (err) {
      toast.error(err.message || "Failed to save field configuration");
    } finally {
      setSavingFieldLabels(false);
    }
  };

  const handleAttemptCloseMasterModal = () => {
    if (masterModal?.editingLabels) {
      if (isLabelsDirty) {
        setUnsavedMasterConfirm("labels");
        return;
      }
      setMasterModal({ editing: false, editingLabels: false });
      return;
    }
    if (masterModal?.editing) {
      if (isMasterDirty) {
        setUnsavedMasterConfirm("master");
        return;
      }
      setMasterModal({ editing: false, editingLabels: false });
      return;
    }
    setMasterModal(null);
  };

  const handleDiscardMasterChanges = () => {
    if (unsavedMasterConfirm === "labels") {
      setSectionsDraft(
        effectiveSections.map((sec) => ({
          ...sec,
          fields: (sec.fields || []).map((f) => ({ ...f })),
        }))
      );
      setAddingFieldInSecId(null);
      setAddingCategory(false);
    } else if (unsavedMasterConfirm === "master") {
      setMasterDraft({ ...master });
    }
    setUnsavedMasterConfirm(null);
    setMasterModal({ editing: false, editingLabels: false });
  };

  const handleAddCategoryToDraft = () => {
    const title = String(newCategoryTitle || "").trim();
    if (!title) {
      toast.error("Please enter a category name");
      return;
    }
    const existingIds = new Set(sectionsDraft.map((s) => s.id));
    const newId = makeProfileKey(title, existingIds, "cat");
    setSectionsDraft((prev) => [...prev, { id: newId, title, fields: [] }]);
    setNewCategoryTitle("");
    setAddingCategory(false);
    setAddingFieldInSecId(newId);
    setNewFieldDraft({ label: "", type: "text", placeholder: "" });
  };

  const handleDeleteCategoryFromDraft = (secId) => {
    setSectionsDraft((prev) => prev.filter((s) => s.id !== secId));
    if (addingFieldInSecId === secId) {
      setAddingFieldInSecId(null);
    }
  };

  const handleAddFieldToDraft = (secId) => {
    const label = String(newFieldDraft.label || "").trim();
    if (!label) {
      toast.error("Please enter a field name");
      return;
    }
    const existingKeys = new Set(sectionsDraft.flatMap((s) => (s.fields || []).map((f) => f.key)));
    const key = makeProfileKey(label, existingKeys, "custom");
    const fType = newFieldDraft.type || "text";
    const newField = {
      key,
      label,
      type: fType,
      placeholder: fType === "date" ? "" : String(newFieldDraft.placeholder || "").trim(),
      multiline: fType === "textarea",
      wide: fType === "textarea" || fType === "location",
      isLink: fType === "location",
      isCustom: true,
    };
    setSectionsDraft((prev) =>
      prev.map((sec) => (sec.id === secId ? { ...sec, fields: [...(sec.fields || []), newField] } : sec))
    );
    setNewFieldDraft({ label: "", type: "text", placeholder: "" });
    setAddingFieldInSecId(null);
  };

  const handleDeleteFieldFromDraft = (secId, fieldKey) => {
    setSectionsDraft((prev) =>
      prev.map((sec) =>
        sec.id === secId ? { ...sec, fields: (sec.fields || []).filter((f) => f.key !== fieldKey) } : sec
      )
    );
  };

  const moveFieldInDraft = (fromSecId, fieldKey, toSecId, targetFieldKey = null) => {
    if (!fromSecId || !fieldKey || !toSecId) return;
    if (fromSecId === toSecId && fieldKey === targetFieldKey) return;
    setSectionsDraft((prev) => {
      let moved = null;
      const without = prev.map((sec) => {
        if (sec.id !== fromSecId) return sec;
        const nextFields = [];
        (sec.fields || []).forEach((f) => {
          if (f.key === fieldKey) {
            moved = f;
          } else {
            nextFields.push(f);
          }
        });
        return { ...sec, fields: nextFields };
      });
      if (!moved) return prev;
      return without.map((sec) => {
        if (sec.id !== toSecId) return sec;
        const fields = [...(sec.fields || [])];
        if (targetFieldKey) {
          const idx = fields.findIndex((f) => f.key === targetFieldKey);
          if (idx !== -1) {
            fields.splice(idx, 0, moved);
            return { ...sec, fields };
          }
        }
        fields.push(moved);
        return { ...sec, fields };
      });
    });
  };

  const moveCategoryInDraft = (fromSecId, toSecId) => {
    if (!fromSecId || !toSecId || fromSecId === toSecId) return;
    setSectionsDraft((prev) => {
      const fromIdx = prev.findIndex((s) => s.id === fromSecId);
      const toIdx = prev.findIndex((s) => s.id === toSecId);
      if (fromIdx === -1 || toIdx === -1) return prev;
      const next = [...prev];
      const [moved] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, moved);
      return next;
    });
  };

  const handleSavePlatformFieldLabels = async () => {
    if (!selectedType) return;
    try {
      setSavingPlatformLabels(true);
      const res = await apiJson(SummaryApi.adminBusinessProfileFieldLabels.url, {
        method: "PUT",
        body: JSON.stringify({
          platformKey: selectedType,
          platformFieldLabels: platformLabelsDraft,
        }),
      });
      setPlatformFieldLabels(res?.data?.platformFieldLabels || {});
      setEditingPlatformLabels(false);
      toast.success(`${activeFormMeta.name} field names saved globally`);
    } catch (err) {
      toast.error(err.message || "Failed to save platform field names");
    } finally {
      setSavingPlatformLabels(false);
    }
  };

  const [includeExtraNote, setIncludeExtraNote] = useState(true);

  const buildSendMessage = (mode, targetItems, withExtraNote = includeExtraNote) => {
    const clientName = customer?.name || customer?.businessName || "Client";
    if (!targetItems || targetItems.length === 0) {
      return `Hi ${clientName},\n\nPlease select at least one platform above.`;
    }
    const block = formatCredentialBlock(targetItems, withExtraNote);
    return mode === "single" && targetItems.length === 1
      ? `Hi ${clientName},\n\nHere are your ${targetItems[0]?.platform || ""} login details:\n\n${block}\n\nLet us know if you need any help.`
      : `Hi ${clientName},\n\nHere are your saved account credentials:\n\n${block}\n\nPlease keep these details safe.`;
  };

  const openSendModal = (mode, initialTargetItems) => {
    const keys = (initialTargetItems || []).map((it) => it.key);
    setSelectedSendKeys(keys);
    setIncludeExtraNote(true);
    setDraftMessage(buildSendMessage(mode, initialTargetItems, true));
    setSendModal({ mode });
  };

  const updateSendSelection = (nextKeys, nextIncludeExtraNote = includeExtraNote) => {
    setSelectedSendKeys(nextKeys);
    const chosen = sendableItems.filter((it) => nextKeys.includes(it.key));
    setDraftMessage(buildSendMessage(chosen.length === 1 ? "single" : "all", chosen, nextIncludeExtraNote));
  };

  const handleSendCredentials = async () => {
    const chosen = sendableItems.filter((it) => selectedSendKeys.includes(it.key));
    if (chosen.length === 0) {
      toast.error("Select at least one platform to send");
      return;
    }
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
              chosen.length === 1
                ? `${chosen[0]?.platform || "Account"} Login Credentials`
                : "Your Account Credentials",
          }),
        }
      );
      toast.success(`Credentials sent via ${sendChannel.toUpperCase()}`);
      setSendModal(null);
      onActivityChanged?.();
    } catch (err) {
      toast.error(err.message || "Failed to send credentials");
    } finally {
      setSending(false);
    }
  };

  const openShareLinkModal = async () => {
    setShareSelectedFields([]);
    setSharePlatformSelections({});
    setRenamingPlatformKey(null);
    setShareLinkTab("business");
    setGeneratedFormUrl("");
    setShareLinkModal(true);
    try {
      setLoadingShareLinks(true);
      const res = await apiJson(
        `${SummaryApi.adminClientVaultCredentials.url}/${customerId}/business-profile-links`
      );
      setShareLinksHistory(Array.isArray(res.data) ? res.data : []);
    } catch {
      setShareLinksHistory([]);
    } finally {
      setLoadingShareLinks(false);
    }
  };

  const totalSharePlatformFields = useMemo(
    () =>
      Object.values(sharePlatformSelections).reduce(
        (sum, arr) => sum + (Array.isArray(arr) ? arr.length : 0),
        0
      ),
    [sharePlatformSelections]
  );

  const totalShareSelectedCount = shareSelectedFields.length + totalSharePlatformFields;

  const getExistingPlatformItem = (pKey) =>
    items.find(
      (it) =>
        !it.isPortalSystem &&
        (it.platformKey === pKey || detectPlatformKey(it.name) === pKey)
    ) || null;

  const isSavedPlatformFieldFilled = (pKey, fieldKey) => {
    const existing = getExistingPlatformItem(pKey);
    if (!existing) return false;
    if (fieldKey === "cred.username") return Boolean(String(existing.credentials?.username || "").trim());
    if (fieldKey === "cred.password") return Boolean(String(existing.credentials?.password || "").trim());
    if (fieldKey === "cred.loginUrl") return Boolean(String(existing.credentials?.loginUrl || "").trim());
    if (fieldKey === "cred.note") return Boolean(String(existing.credentials?.note || "").trim());
    if (fieldKey === "cred.extraNote") return Boolean(String(existing.credentials?.extraNote || "").trim());
    if (fieldKey.startsWith("setup.")) {
      const k = fieldKey.slice(6);
      return Boolean(String(existing.setup?.[k] || "").trim());
    }
    return false;
  };

  const sharePlatformSectionList = useMemo(() => {
    const out = [];
    PLATFORM_DEFINITIONS.forEach((pDef) => {
      if (pDef.id === "website_hosting") {
        const webSecs = getSelectablePlatformSections({
          platformKey: "website_hosting",
          setupDraft: { domainOwnership: "client", hostingOwnership: "client" },
          platformFieldLabels,
          domainPartners: allDomainPartners,
        });
        const domainSec = webSecs.find((s) => s.id === "domain");
        const hostingSec = webSecs.find((s) => s.id === "hosting");
        const extraNoteSec = webSecs.find((s) => s.id === "extra_note");
        if (domainSec) {
          out.push({
            sectionKey: "website_domain",
            platformKey: "website_hosting",
            title: "Website Domain",
            fields: [...domainSec.fields, ...(extraNoteSec ? extraNoteSec.fields : [])],
            setupFields: [],
            defaultLoginUrl: "",
          });
        }
        if (hostingSec) {
          out.push({
            sectionKey: "website_hosting_only",
            platformKey: "website_hosting",
            title: "Website Hosting",
            fields: hostingSec.fields,
            setupFields: [],
            defaultLoginUrl: "",
          });
        }
        return;
      }
      out.push({
        sectionKey: pDef.id,
        platformKey: pDef.id,
        title: pDef.name,
        fields: getSelectablePlatformSections({
          platformKey: pDef.id,
          customName: pDef.name,
          platformFieldLabels,
          domainPartners: allDomainPartners,
        }).flatMap((sec) => sec.fields),
        setupFields: pDef.setupFields || [],
        defaultLoginUrl: pDef.defaultLoginUrl || "",
      });
    });
    return out;
  }, [platformFieldLabels, allDomainPartners]);

  const handleSaveSharePlatformLabels = async (pSec) => {
    try {
      setSavingPlatformRename(true);
      const res = await apiJson(SummaryApi.adminBusinessProfileFieldLabels.url, {
        method: "PUT",
        body: JSON.stringify({
          platformKey: pSec.platformKey,
          platformFieldLabels: renamingPlatformDraft,
        }),
      });
      if (res?.data?.platformFieldLabels) {
        setPlatformFieldLabels(res.data.platformFieldLabels);
      }
      setRenamingPlatformKey(null);
      toast.success(`${pSec.title} field names updated`);
    } catch (err) {
      toast.error(err.message || "Failed to update field names");
    } finally {
      setSavingPlatformRename(false);
    }
  };

  const handleGenerateShareLink = async () => {
    if (totalShareSelectedCount === 0) {
      toast.error("Please select at least one Business Profile or Platform field");
      return;
    }

    const domainFields = sharePlatformSelections.website_domain || [];
    const hostingFields = sharePlatformSelections.website_hosting_only || [];
    const combinedWebsiteFields = Array.from(new Set([...domainFields, ...hostingFields]));

    const selectedPlatforms = PLATFORM_DEFINITIONS.map((pDef) => {
      if (pDef.id === "website_hosting") {
        if (combinedWebsiteFields.length === 0) return null;
        const existing = getExistingPlatformItem("website_hosting");
        const prefillContext = {};
        if (domainFields.length > 0) prefillContext.domainOwnership = "client";
        if (hostingFields.length > 0) prefillContext.hostingOwnership = "client";
        return {
          platformKey: "website_hosting",
          platformName: pDef.name,
          credentialId: existing?.id || null,
          selectedFields: combinedWebsiteFields,
          prefillContext,
        };
      }
      const chosen = sharePlatformSelections[pDef.id] || [];
      if (chosen.length === 0) return null;
      const existing = getExistingPlatformItem(pDef.id);
      const prefillContext = {};
      if (pDef.defaultLoginUrl) prefillContext.loginUrl = pDef.defaultLoginUrl;
      return {
        platformKey: pDef.id,
        platformName: pDef.name,
        credentialId: existing?.id || null,
        selectedFields: chosen,
        prefillContext,
      };
    }).filter(Boolean);

    try {
      setShareGenerating(true);
      const res = await apiJson(
        `${SummaryApi.adminClientVaultCredentials.url}/${customerId}/business-profile-link`,
        {
          method: "POST",
          body: JSON.stringify({
            selectedFields: shareSelectedFields,
            selectedPlatforms,
          }),
        }
      );
      const token = res?.data?.token;
      if (token) {
        const url = `${window.location.origin}/business-profile-form/${token}`;
        setGeneratedFormUrl(url);
        copyText(url, "Form link");
      }
      const listRes = await apiJson(
        `${SummaryApi.adminClientVaultCredentials.url}/${customerId}/business-profile-links`
      ).catch(() => ({ data: [] }));
      setShareLinksHistory(Array.isArray(listRes.data) ? listRes.data : []);
    } catch (err) {
      toast.error(err.message || "Failed to generate form link");
    } finally {
      setShareGenerating(false);
    }
  };

  const handleRevokeShareLink = async (linkId) => {
    try {
      await apiJson(
        `${SummaryApi.adminClientVaultCredentials.url}/${customerId}/business-profile-links/${linkId}/revoke`,
        { method: "POST" }
      );
      setShareLinksHistory((prev) =>
        prev.map((row) => (row.id === linkId ? { ...row, status: "revoked" } : row))
      );
      toast.success("Link disabled");
    } catch (err) {
      toast.error(err.message || "Failed to disable link");
    }
  };

  const activeFormMeta = getPlatformMeta(selectedType, customName);
  const viewMeta = viewItem && !viewItem.isPortalSystem ? getPlatformMeta(viewItem.platformKey, viewItem.name) : null;

  return (
    <Surface radius="panel" size="card" sheen>
      {/* Compact Header */}
      <div className="relative mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--glass-border)] bg-[var(--glass-bg)] text-accent-text">
            <KeyRound size={17} />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-base font-bold text-[var(--text-primary)]">Credentials &amp; Setup</h3>
              <Badge tone="neutral" size="sm">
                {displayList.length}
              </Badge>
            </div>
            <p className="text-[13px] text-[var(--text-secondary)]">
              Save client logins and platform setup details in one place.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <GlassButton
            size="sm"
            onClick={() => {
              setMasterDraft({ ...master });
              setMasterModal({ editing: false });
            }}
          >
            <Building2 size={14} />
            Business Profile
          </GlassButton>
          <GlassButton
            size="sm"
            onClick={openShareLinkModal}
          >
            <Link2 size={14} />
            Share Form Link
          </GlassButton>
          <GlassButton
            size="sm"
            disabled={sendableItems.length === 0}
            onClick={() => openSendModal("all", sendableItems)}
            className="disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Send size={14} />
            Send Credentials ({sendableItems.length})
          </GlassButton>
          <GlassButton
            variant="primary"
            size="sm"
            onClick={openAddModal}
          >
            <Plus size={14} />
            Add Platform
          </GlassButton>
        </div>
      </div>

      {/* Existing Shared List UI */}
      <div className="relative">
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
            onSend={(target) => {
              const entries = getSendableEntriesForItem(target);
              if (entries.length === 0) return;
              openSendModal(entries.length === 1 ? "single" : "all", entries);
            }}
            onDelete={handleDeleteItem}
          />
        )}
      />
      </div>

      {/* 1. VIEW MODAL (DOCUMENT STYLE WITH COPY ICONS) */}
      {viewItem ? (
        <div className="modal-backdrop fixed inset-0 z-50 flex items-center justify-center px-4 py-6">
          <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-[var(--surface-radius-lg)] border border-[var(--glass-border)] bg-[var(--menu-bg)] shadow-2xl backdrop-blur-xl">
            <div className="flex shrink-0 items-start justify-between gap-3 border-b border-slate-300 px-6 py-4">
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

            <div className="flex-1 overflow-y-auto px-6 py-4">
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

            {viewItem.platformKey === "website_hosting" ? (
              <div className="mt-4 space-y-5">
                {/* Section 1: Domain Details */}
                <div>
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 text-sm font-bold text-slate-800">
                      <Globe size={15} className="text-indigo-600" />
                      1. Domain Details
                    </span>
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-[13px] font-semibold ${
                        viewItem.setup?.domainOwnership === "agency"
                          ? "border-amber-300 bg-amber-50 text-amber-800"
                          : "border-emerald-300 bg-emerald-50 text-emerald-800"
                      }`}
                    >
                      {viewItem.setup?.domainOwnership === "agency"
                        ? "Our Subdomain / Agency (Not Sendable)"
                        : "Client Domain"}
                    </span>
                  </div>
                  <div className="rounded-xl border border-slate-300 bg-slate-50/40 px-4">
                    <DocumentFieldLine
                      label={viewItem.setup?.domainOwnership === "agency" ? "Subdomain URL" : "Domain URL"}
                      value={viewItem.setup?.domainUrl}
                      isLink
                    />
                    <DocumentFieldLine
                      label={viewItem.setup?.domainOwnership === "agency" ? "Main Domain / Provider" : "Domain Partner"}
                      value={viewItem.setup?.domainPartner}
                    />
                    <DocumentFieldLine label="Registered Email ID" value={viewItem.setup?.domainEmail} />
                    {viewItem.setup?.domainOwnership !== "agency" ? (
                      <>
                        <DocumentFieldLine label="Domain Partner Username / ID" value={viewItem.credentials?.username} />
                        <DocumentFieldLine label="Domain Partner Password" value={viewItem.credentials?.password} secret />
                        <DocumentFieldLine label="Domain Login URL" value={viewItem.credentials?.loginUrl} isLink />
                        <DocumentFieldLine label="Recovery / 2FA / Note" value={viewItem.credentials?.note} />
                      </>
                    ) : (
                      <DocumentFieldLine label="Internal Note" value={viewItem.setup?.domainNote} />
                    )}
                  </div>
                </div>

                {/* Section 2: Hosting Details */}
                <div>
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 text-sm font-bold text-slate-800">
                      <Layers size={15} className="text-slate-700" />
                      2. Hosting &amp; Access Details
                    </span>
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-[13px] font-semibold ${
                        viewItem.setup?.hostingOwnership === "agency"
                          ? "border-amber-300 bg-amber-50 text-amber-800"
                          : "border-emerald-300 bg-emerald-50 text-emerald-800"
                      }`}
                    >
                      {viewItem.setup?.hostingOwnership === "agency"
                        ? "Our Hosting / Agency (Not Sendable)"
                        : "Client Hosting"}
                    </span>
                  </div>
                  <div className="rounded-xl border border-slate-300 bg-slate-50/40 px-4">
                    <DocumentFieldLine label="Hosting Company / Provider" value={viewItem.setup?.hostingProvider} />
                    <DocumentFieldLine label="Hosting Panel / Project Link" value={viewItem.setup?.hostingUrl} isLink />
                    <DocumentFieldLine label="Registered Email / Account" value={viewItem.setup?.hostingEmail} />
                    {viewItem.setup?.hostingOwnership !== "agency" ? (
                      <>
                        <DocumentFieldLine label="Hosting Username" value={viewItem.setup?.hostingUsername} />
                        <DocumentFieldLine label="Hosting Password" value={viewItem.setup?.hostingPassword} secret />
                      </>
                    ) : null}
                    <DocumentFieldLine label="Access Location / Notes" value={viewItem.setup?.hostingNote} />
                  </div>
                </div>
              </div>
            ) : (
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
                      const fMeta = effectiveFieldMeta[key];
                      if (!fMeta) return null;
                      return (
                        <DocumentFieldLine
                          key={key}
                          label={getFieldLabel(fMeta, fieldLabels)}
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
                        label={getPlatformFieldLabel(viewItem.platformKey || viewMeta.id, f, platformFieldLabels)}
                        value={viewItem.setup?.[f.key]}
                        isLink={f.isLink}
                      />
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
            )}

            {!viewItem.isPortalSystem ? (
              <div className="mt-5">
                <div className="mb-2 flex items-center gap-1.5 text-sm font-bold text-slate-800">
                  <FileText size={15} className="text-indigo-600" />
                  3. Extra Note / Description
                </div>
                <div className="rounded-xl border border-slate-300 bg-slate-50/40 px-4">
                  <DocumentFieldLine
                    label="Extra Note / Description"
                    value={viewItem.credentials?.extraNote}
                  />
                </div>
              </div>
            ) : null}
            </div>
          </div>
        </div>
      ) : null}

      {/* 2. ADD / EDIT PLATFORM MODAL (UNIFIED FORM) */}
      {formModal ? (
        <div className="modal-backdrop fixed inset-0 z-50 flex items-center justify-center px-4 py-6">
          <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-[var(--surface-radius-lg)] border border-[var(--glass-border)] bg-[var(--menu-bg)] shadow-2xl backdrop-blur-xl">
            <div className="flex shrink-0 items-start justify-between gap-3 border-b border-slate-300 px-6 py-4">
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

            <form onSubmit={handleSavePlatform} autoComplete="off" data-form-type="other" className="flex min-h-0 flex-1 flex-col">
              <div className="flex-1 space-y-5 overflow-y-auto px-6 py-4">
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
                    <option value="">Select Platform</option>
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
                      {...NO_BROWSER_AUTOFILL_PROPS}
                      value={customName}
                      onChange={(e) => setCustomName(e.target.value)}
                      placeholder="e.g. GoDaddy, Hostinger, Gmail"
                      className={inputCls}
                    />
                  </label>
                ) : null}
              </div>

              {!selectedType ? (
                <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-6 text-center text-[13px] text-slate-600">
                  Please select a platform above to continue.
                </div>
              ) : selectedType === "website_hosting" ? (
                <>
                  {/* Website Section 1: Domain Details */}
                  <div className="rounded-xl border border-slate-300 bg-slate-50/60 p-4">
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5 text-sm font-bold text-slate-800">
                        <Globe size={15} className="text-indigo-600" /> 1. Domain Details
                      </span>
                    </div>

                    <label className="block sm:max-w-xs">
                      <span className="mb-1 block text-[13px] font-semibold text-slate-800">Domain Type</span>
                      <select
                        value={setupDraft.domainOwnership || ""}
                        onChange={(e) => {
                          const nextOwnership = e.target.value;
                          const prefills =
                            formModal?.mode === "add" && nextOwnership === "client"
                              ? resolvePlatformPrefills("website_hosting", { master, customer, items })
                              : {};
                          setSetupDraft((p) => ({
                            ...p,
                            domainOwnership: nextOwnership,
                            ...(nextOwnership === "client"
                              ? {
                                  domainUrl: p.domainUrl || prefills.domainUrl || "",
                                  domainEmail: p.domainEmail || prefills.domainEmail || "",
                                }
                              : {}),
                          }));
                        }}
                        className={inputCls}
                      >
                        <option value="">Select One</option>
                        <option value="client">Client Domain</option>
                        <option value="agency">Subdomain (Our Domain)</option>
                      </select>
                    </label>

                    {setupDraft.domainOwnership === "agency" ? (
                      <div className="mt-4 space-y-3">
                        <p className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-[13px] text-amber-900">
                          Subdomain (Our Domain): No login credentials stored or sent to client — internal reference only.
                        </p>
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                          <label className="block">
                            <span className="mb-1 block text-[13px] font-semibold text-slate-800">Subdomain URL</span>
                            <SmartSuggestInput
                              kinds={getFieldKinds("domainUrl")}
                              name="client_subdomain_url_field"
                              value={setupDraft.domainUrl || ""}
                              onChange={(val) => setSetupDraft((p) => ({ ...p, domainUrl: val }))}
                              onSelectSuggestion={(item) => handleSuggestionEntitySelect(item, "setup")}
                              suggestions={clientSuggestionPool}
                              placeholder="e.g. https://client.merasoftware.com"
                            />
                          </label>
                          <label className="block">
                            <span className="mb-1 block text-[13px] font-semibold text-slate-800">
                              Main Domain / Provider
                            </span>
                            <SmartSuggestInput
                              kinds={getFieldKinds("domainPartner")}
                              value={setupDraft.domainPartner || ""}
                              onChange={(val) => setSetupDraft((p) => ({ ...p, domainPartner: val }))}
                              suggestions={clientSuggestionPool}
                              universalValues={UNIVERSAL_FIELD_SUGGESTIONS.domainPartner}
                              placeholder="e.g. merasoftware.com (Cloudflare)"
                            />
                          </label>
                          <label className="block sm:col-span-2">
                            <span className="mb-1 block text-[13px] font-semibold text-slate-800">Internal Note</span>
                            <input
                              type="text"
                              {...NO_BROWSER_AUTOFILL_PROPS}
                              value={setupDraft.domainNote || ""}
                              onChange={(e) => setSetupDraft((p) => ({ ...p, domainNote: e.target.value }))}
                              placeholder="Optional note for team reference"
                              className={inputCls}
                            />
                          </label>
                        </div>
                      </div>
                    ) : setupDraft.domainOwnership === "client" ? (
                      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <label className="block">
                          <span className="mb-1 block text-[13px] font-semibold text-slate-800">Domain URL</span>
                          <SmartSuggestInput
                            kinds={getFieldKinds("domainUrl")}
                            name="client_domain_url_field"
                            value={setupDraft.domainUrl || ""}
                            onChange={(val) => setSetupDraft((p) => ({ ...p, domainUrl: val }))}
                            onSelectSuggestion={(item) => handleSuggestionEntitySelect(item, "setup")}
                            suggestions={clientSuggestionPool}
                            placeholder="e.g. https://clientdomain.com"
                          />
                        </label>
                        <label className="block">
                          <span className="mb-1 block text-[13px] font-semibold text-slate-800">Domain Partner</span>
                          <select
                            value={setupDraft.domainPartnerChoice || ""}
                            onChange={(e) => {
                              const partnerName = e.target.value;
                              const meta = allDomainPartners.find((dp) => dp.name === partnerName);
                              setSetupDraft((p) => ({
                                ...p,
                                domainPartnerChoice: partnerName,
                                domainPartner: partnerName === "Other" ? p.domainPartnerCustom || "" : partnerName,
                              }));
                              if (meta?.loginUrl) {
                                setCredsDraft((c) => ({
                                  ...c,
                                  loginUrl: meta.loginUrl,
                                  username: !meta.needsUsername ? setupDraft.domainEmail || "" : c.username,
                                }));
                              } else if (meta && !meta.needsUsername) {
                                setCredsDraft((c) => ({ ...c, username: setupDraft.domainEmail || "" }));
                              }
                            }}
                            className={inputCls}
                          >
                            <option value="">Select Domain Partner</option>
                            {allDomainPartners.map((dp) => (
                              <option key={dp.name} value={dp.name}>
                                {dp.name}
                              </option>
                            ))}
                          </select>
                        </label>

                        {setupDraft.domainPartnerChoice === "Other" ? (
                          <label className="block sm:col-span-2">
                            <span className="mb-1 block text-[13px] font-semibold text-slate-800">
                              Other Partner Name
                            </span>
                            <input
                              type="text"
                              {...NO_BROWSER_AUTOFILL_PROPS}
                              value={setupDraft.domainPartnerCustom || ""}
                              onChange={(e) =>
                                setSetupDraft((p) => ({
                                  ...p,
                                  domainPartnerCustom: e.target.value,
                                  domainPartner: e.target.value,
                                }))
                              }
                              placeholder="Enter domain registrar / partner name"
                              className={inputCls}
                            />
                          </label>
                        ) : null}

                        {setupDraft.domainPartnerChoice ? (
                          <>
                            <label className="block">
                              <span className="mb-1 block text-[13px] font-semibold text-slate-800">
                                Registered Email ID
                              </span>
                              <SmartSuggestInput
                                kinds={getFieldKinds("domainEmail")}
                                name="client_domain_email_field"
                                value={setupDraft.domainEmail || ""}
                                onChange={(nextEmail) => {
                                  const partnerMeta = DOMAIN_PARTNERS.find(
                                    (dp) => dp.name === setupDraft.domainPartnerChoice
                                  );
                                  setSetupDraft((p) => ({ ...p, domainEmail: nextEmail }));
                                  if (partnerMeta && !partnerMeta.needsUsername) {
                                    setCredsDraft((c) => ({ ...c, username: nextEmail }));
                                  }
                                }}
                                onSelectSuggestion={(item) => handleSuggestionEntitySelect(item, "setup")}
                                suggestions={clientSuggestionPool}
                                placeholder="Email under which domain is registered"
                              />
                            </label>

                            {(() => {
                              const partnerMeta = DOMAIN_PARTNERS.find(
                                (dp) => dp.name === setupDraft.domainPartnerChoice
                              );
                              if (!partnerMeta || partnerMeta.needsUsername) {
                                return (
                                  <label className="block">
                                    <span className="mb-1 block text-[13px] font-semibold text-slate-800">
                                      Domain Partner Username / Customer ID
                                    </span>
                                    <SmartSuggestInput
                                      kinds={getFieldKinds("username")}
                                      name="client_domain_user_field"
                                      value={credsDraft.username}
                                      onChange={(val) =>
                                        setCredsDraft((p) => ({ ...p, username: val }))
                                      }
                                      onSelectSuggestion={(item) => handleSuggestionEntitySelect(item, "setup")}
                                      suggestions={clientSuggestionPool}
                                      placeholder="Partner username or customer ID"
                                    />
                                  </label>
                                );
                              }
                              return null;
                            })()}

                            <label className="block">
                              <span className="mb-1 block text-[13px] font-semibold text-slate-800">
                                Domain Partner Password
                              </span>
                              <div className="relative">
                                <input
                                  type="text"
                                  name="client_domain_secret_field"
                                  autoComplete="off"
                                  data-lpignore="true"
                                  data-form-type="other"
                                  style={!showFormPassword ? { WebkitTextSecurity: "disc" } : undefined}
                                  value={credsDraft.password}
                                  onChange={(e) =>
                                    setCredsDraft((p) => ({ ...p, password: e.target.value }))
                                  }
                                  placeholder="Domain account password"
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
                              <span className="mb-1 block text-[13px] font-semibold text-slate-800">
                                Domain Login URL
                              </span>
                              <input
                                type="text"
                                {...NO_BROWSER_AUTOFILL_PROPS}
                                value={credsDraft.loginUrl}
                                onChange={(e) =>
                                  setCredsDraft((p) => ({ ...p, loginUrl: e.target.value }))
                                }
                                placeholder="https://..."
                                className={inputCls}
                              />
                            </label>

                            <label className="block sm:col-span-2">
                              <span className="mb-1 block text-[13px] font-semibold text-slate-800">
                                Recovery / 2FA / Note
                              </span>
                              <input
                                type="text"
                                {...NO_BROWSER_AUTOFILL_PROPS}
                                value={credsDraft.note}
                                onChange={(e) => setCredsDraft((p) => ({ ...p, note: e.target.value }))}
                                placeholder="2FA phone, PIN, or access notes"
                                className={inputCls}
                              />
                            </label>
                          </>
                        ) : null}
                      </div>
                    ) : null}
                  </div>

                  {/* Website Section 2: Hosting Details */}
                  <div className="rounded-xl border border-slate-300 bg-slate-50/60 p-4">
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5 text-sm font-bold text-slate-800">
                        <Layers size={15} className="text-slate-700" /> 2. Hosting &amp; Access Details
                      </span>
                    </div>

                    <label className="block sm:max-w-xs">
                      <span className="mb-1 block text-[13px] font-semibold text-slate-800">Hosting Type</span>
                      <select
                        value={setupDraft.hostingOwnership || ""}
                        onChange={(e) => {
                          const nextHosting = e.target.value;
                          const prefills =
                            formModal?.mode === "add" && nextHosting
                              ? resolvePlatformPrefills("website_hosting", { master, customer, items })
                              : {};
                          setSetupDraft((p) => ({
                            ...p,
                            hostingOwnership: nextHosting,
                            ...(nextHosting ? { hostingEmail: p.hostingEmail || prefills.hostingEmail || "" } : {}),
                          }));
                        }}
                        className={inputCls}
                      >
                        <option value="">Select One</option>
                        <option value="client">Client Hosting</option>
                        <option value="agency">Our Hosting (Agency)</option>
                      </select>
                    </label>

                    {setupDraft.hostingOwnership === "agency" ? (
                      <p className="mt-3 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-[13px] text-amber-900">
                        Our Hosting (Agency): No hosting password stored or sent to client — internal reference only.
                      </p>
                    ) : null}

                    {setupDraft.hostingOwnership ? (
                      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div className="block">
                          <span className="mb-1 block text-[13px] font-semibold text-slate-800">
                            Hosting Company / Provider
                          </span>
                          <DbOptionSelect
                            value={setupDraft.hostingProvider || ""}
                            options={setupOptions.hosting_provider}
                            onChange={(val) => setSetupDraft((p) => ({ ...p, hostingProvider: val }))}
                            onAddOption={(name) => handleCreateSetupOption("hosting_provider", name)}
                            placeholder="Select Hosting Provider"
                          />
                        </div>
                        <label className="block">
                          <span className="mb-1 block text-[13px] font-semibold text-slate-800">
                            Hosting Link / Panel URL
                          </span>
                          <SmartSuggestInput
                            kinds={getFieldKinds("hostingUrl")}
                            value={setupDraft.hostingUrl || ""}
                            onChange={(val) =>
                              setSetupDraft((p) => ({ ...p, hostingUrl: val }))
                            }
                            onSelectSuggestion={(item) => handleSuggestionEntitySelect(item, "setup")}
                            suggestions={clientSuggestionPool}
                            placeholder="https://vercel.com/... or cPanel URL"
                          />
                        </label>
                        <label className="block">
                          <span className="mb-1 block text-[13px] font-semibold text-slate-800">
                            Registered Email / Account
                          </span>
                          <SmartSuggestInput
                            kinds={getFieldKinds("hostingEmail")}
                            value={setupDraft.hostingEmail || ""}
                            onChange={(val) =>
                              setSetupDraft((p) => ({ ...p, hostingEmail: val }))
                            }
                            onSelectSuggestion={(item) => handleSuggestionEntitySelect(item, "setup")}
                            suggestions={clientSuggestionPool}
                            placeholder="Which email/account owns this hosting"
                          />
                        </label>

                        {setupDraft.hostingOwnership !== "agency" ? (
                          <>
                            <label className="block">
                              <span className="mb-1 block text-[13px] font-semibold text-slate-800">
                                Hosting Username
                              </span>
                              <input
                                type="text"
                                name="client_hosting_user_field"
                                autoComplete="off"
                                data-lpignore="true"
                                data-form-type="other"
                                value={setupDraft.hostingUsername || ""}
                                onChange={(e) =>
                                  setSetupDraft((p) => ({ ...p, hostingUsername: e.target.value }))
                                }
                                placeholder="Hosting / cPanel username"
                                className={inputCls}
                              />
                            </label>
                            <label className="block">
                              <span className="mb-1 block text-[13px] font-semibold text-slate-800">
                                Hosting Password
                              </span>
                              <div className="relative">
                                <input
                                  type="text"
                                  name="client_hosting_secret_field"
                                  autoComplete="off"
                                  data-lpignore="true"
                                  data-form-type="other"
                                  style={!showHostingPassword ? { WebkitTextSecurity: "disc" } : undefined}
                                  value={setupDraft.hostingPassword || ""}
                                  onChange={(e) =>
                                    setSetupDraft((p) => ({ ...p, hostingPassword: e.target.value }))
                                  }
                                  placeholder="Hosting password"
                                  className={`${inputCls} pr-9`}
                                />
                                <button
                                  type="button"
                                  onClick={() => setShowHostingPassword((p) => !p)}
                                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-800"
                                >
                                  {showHostingPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                                </button>
                              </div>
                            </label>
                          </>
                        ) : null}

                        <label className="block sm:col-span-2">
                          <span className="mb-1 block text-[13px] font-semibold text-slate-800">
                            Access Location / Notes
                          </span>
                          <input
                            type="text"
                            {...NO_BROWSER_AUTOFILL_PROPS}
                            value={setupDraft.hostingNote || ""}
                            onChange={(e) =>
                              setSetupDraft((p) => ({ ...p, hostingNote: e.target.value }))
                            }
                            placeholder="Where access lives, repo/project name, or renewal note"
                            className={inputCls}
                          />
                        </label>
                      </div>
                    ) : null}
                  </div>
                </>
              ) : (
              <>
              {/* Section 1: Login Credentials */}
              <div className="rounded-xl border border-slate-300 bg-slate-50/60 p-4">
                <div className="mb-3 flex items-center gap-1.5 text-sm font-bold text-slate-800">
                  <KeyRound size={15} /> 1. Login Credentials
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <label className="block">
                    <span className="mb-1 block text-[13px] font-semibold text-slate-800">Username / Email / Phone</span>
                    <SmartSuggestInput
                      kinds={getFieldKinds("username")}
                      name="client_platform_user_field"
                      value={credsDraft.username}
                      onChange={(val) => setCredsDraft((p) => ({ ...p, username: val }))}
                      onSelectSuggestion={(item) => handleSuggestionEntitySelect(item, "setup")}
                      suggestions={clientSuggestionPool}
                      placeholder="Login username or email"
                    />
                  </label>
                  <label className="block">
                    <span className="mb-1 block text-[13px] font-semibold text-slate-800">Password</span>
                    <div className="relative">
                      <input
                        type="text"
                        name="client_platform_secret_field"
                        autoComplete="off"
                        data-lpignore="true"
                        data-form-type="other"
                        style={!showFormPassword ? { WebkitTextSecurity: "disc" } : undefined}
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
                    <SmartSuggestInput
                      kinds={getFieldKinds("loginUrl")}
                      name="client_platform_login_url_field"
                      value={credsDraft.loginUrl}
                      onChange={(val) => setCredsDraft((p) => ({ ...p, loginUrl: val }))}
                      suggestions={clientSuggestionPool}
                      placeholder="https://..."
                    />
                  </label>
                  <label className="block">
                    <span className="mb-1 block text-[13px] font-semibold text-slate-800">Recovery / 2FA / Note</span>
                    <input
                      type="text"
                      {...NO_BROWSER_AUTOFILL_PROPS}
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
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[13px] text-indigo-700">Common details come from Business Profile</span>
                    {!editingPlatformLabels ? (
                      <button
                        type="button"
                        onClick={() => {
                          const draft = {};
                          activeFormMeta.setupFields.forEach((f) => {
                            const cKey = `${selectedType}.${f.key}`;
                            draft[cKey] = platformFieldLabels[cKey] || "";
                          });
                          setPlatformLabelsDraft(draft);
                          setEditingPlatformLabels(true);
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[12px] font-semibold text-slate-700 hover:bg-slate-100"
                      >
                        <Pencil size={12} />
                        Edit Field Names
                      </button>
                    ) : null}
                  </div>
                </div>

                {editingPlatformLabels ? (
                  <div className="space-y-3 rounded-xl border border-indigo-200 bg-white p-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
                      <span className="text-[13px] font-bold text-slate-800">
                        Rename {activeFormMeta.name} Field Names (applies globally)
                      </span>
                      <button
                        type="button"
                        onClick={() => setPlatformLabelsDraft({})}
                        className="text-[12px] font-semibold text-indigo-700 hover:underline"
                      >
                        Reset to Default
                      </button>
                    </div>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      {activeFormMeta.setupFields.map((field) => {
                        const cKey = `${selectedType}.${field.key}`;
                        return (
                          <label key={cKey} className="block">
                            <span className="mb-1 block text-[12px] font-medium text-slate-500">
                              Default: {field.label}
                            </span>
                            <input
                              type="text"
                              {...NO_BROWSER_AUTOFILL_PROPS}
                              value={platformLabelsDraft[cKey] ?? ""}
                              onChange={(e) =>
                                setPlatformLabelsDraft((p) => ({ ...p, [cKey]: e.target.value }))
                              }
                              placeholder={field.label}
                              className={inputCls}
                            />
                          </label>
                        );
                      })}
                    </div>
                    <div className="flex items-center justify-end gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setEditingPlatformLabels(false)}
                        className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-[12px] font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={savingPlatformLabels}
                        onClick={handleSavePlatformFieldLabels}
                        className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-[12px] font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
                      >
                        {savingPlatformLabels ? <Loader2 size={12} className="animate-spin" /> : <Save size={12} />}
                        {savingPlatformLabels ? "Saving…" : "Save Field Names"}
                      </button>
                    </div>
                  </div>
                ) : (
                <>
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
                          <span>{getPlatformFieldLabel(selectedType, field, platformFieldLabels)}</span>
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
                        ) : (
                          <SmartSuggestInput
                            kinds={getFieldKinds(field.key)}
                            multiline={Boolean(field.multiline)}
                            maxLength={field.maxLength}
                            value={val}
                            onChange={(nextVal) => setSetupDraft((p) => ({ ...p, [field.key]: nextVal }))}
                            onSelectSuggestion={(item) => handleSuggestionEntitySelect(item, "setup")}
                            suggestions={clientSuggestionPool}
                            universalValues={UNIVERSAL_FIELD_SUGGESTIONS[field.key] || []}
                            placeholder={field.placeholder}
                          />
                        )}
                      </label>
                    );
                  })}
                </div>
                </>
                )}
              </div>
              </>
              )}

              {/* Section 3: Extra Note / Description (all platforms) */}
              {selectedType ? (
                <div className="rounded-xl border border-slate-300 bg-slate-50/60 p-4">
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 text-sm font-bold text-slate-800">
                      <FileText size={15} className="text-indigo-600" /> 3. Extra Note / Description
                    </span>
                    <span className="text-[12px] text-slate-500">Sendable with credentials</span>
                  </div>
                  <textarea
                    rows={4}
                    {...NO_BROWSER_AUTOFILL_PROPS}
                    value={credsDraft.extraNote}
                    onChange={(e) => setCredsDraft((p) => ({ ...p, extraNote: e.target.value }))}
                    placeholder="Write detailed notes, instructions, or important things to keep in mind for this credential..."
                    className={`${inputCls} resize-y`}
                  />
                </div>
              ) : null}

              </div>

              <div className="flex shrink-0 items-center justify-end gap-2 border-t border-slate-300 bg-slate-50/70 px-6 py-4">
                <button
                  type="button"
                  onClick={() => setFormModal(null)}
                  className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-[13px] font-semibold text-slate-800 hover:bg-slate-50"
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
        <div className="modal-backdrop fixed inset-0 z-50 flex items-center justify-center px-4 py-6">
          <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-[var(--surface-radius-lg)] border border-[var(--glass-border)] bg-[var(--menu-bg)] shadow-2xl backdrop-blur-xl">
            <div className="flex shrink-0 items-start justify-between gap-3 border-b border-slate-300 px-6 py-4">
              <div className="min-w-0 flex-1 pr-2">
                <h3 className="text-lg font-bold text-slate-900">Business Profile</h3>
                <p className="max-w-md text-[13px] text-slate-600">
                  Fill your client&apos;s common business details once here. They will automatically appear in every platform&apos;s setup view.
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {!masterModal.editing && !masterModal.editingLabels ? (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setSectionsDraft(
                          effectiveSections.map((sec) => ({
                            ...sec,
                            fields: (sec.fields || []).map((f) => ({ ...f })),
                          }))
                        );
                        setAddingFieldInSecId(null);
                        setAddingCategory(false);
                        setNewCategoryTitle("");
                        setNewFieldDraft({ label: "", type: "text", placeholder: "" });
                        setDraggedField(null);
                        setDropTarget(null);
                        setDraggedCategoryId(null);
                        setDropCategoryId(null);
                        setMasterModal({ editing: false, editingLabels: true });
                      }}
                      className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border border-slate-300 bg-white px-3.5 py-1.5 text-[13px] font-semibold text-slate-800 hover:bg-slate-50"
                    >
                      <Pencil size={14} />
                      Customize Fields
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMasterDraft({ ...master });
                        setMasterModal({ editing: true, editingLabels: false });
                      }}
                      className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl bg-slate-900 px-3.5 py-1.5 text-[13px] font-semibold text-white hover:bg-slate-800"
                    >
                      <Pencil size={14} />
                      Edit
                    </button>
                  </>
                ) : null}
                {masterModal.editing || masterModal.editingLabels ? (
                  <button
                    type="button"
                    onClick={handleAttemptCloseMasterModal}
                    className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-[13px] font-semibold text-slate-800 hover:bg-slate-100"
                  >
                    <ArrowLeft size={14} />
                    Back
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setMasterModal(null)}
                    className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-slate-300 text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                  >
                    <X size={16} />
                  </button>
                )}
              </div>
            </div>

            {masterModal.editingLabels ? (
              <form onSubmit={handleSaveBusinessFieldLabels} autoComplete="off" data-form-type="other" className="flex min-h-0 flex-1 flex-col">
                <div className="flex-1 space-y-4 overflow-y-auto px-6 py-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-indigo-200 bg-indigo-50/70 px-4 py-2.5 text-[13px] text-indigo-950">
                    <span>Add, rename, or delete fields and categories. Changes apply across Business Profile & forms.</span>
                    <div className="flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          setAddingCategory(true);
                          setNewCategoryTitle("");
                        }}
                        className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1 text-[12px] font-semibold text-white hover:bg-slate-800"
                      >
                        <Plus size={13} />
                        Add Category
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setSectionsDraft(cloneMasterSections());
                          setAddingFieldInSecId(null);
                          setAddingCategory(false);
                        }}
                        className="font-semibold text-indigo-700 hover:underline"
                      >
                        Reset All to Default
                      </button>
                    </div>
                  </div>

                  {addingCategory ? (
                    <div className="flex flex-wrap items-center gap-2 rounded-xl border border-emerald-300 bg-emerald-50/70 p-3">
                      <input
                        ref={newCategoryInputRef}
                        type="text"
                        {...NO_BROWSER_AUTOFILL_PROPS}
                        value={newCategoryTitle}
                        onChange={(e) => setNewCategoryTitle(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            handleAddCategoryToDraft();
                          }
                        }}
                        placeholder="New category name (e.g. Social Media & Links)"
                        className={`${inputCls} flex-1`}
                      />
                      <button
                        type="button"
                        onClick={handleAddCategoryToDraft}
                        className="inline-flex items-center gap-1 rounded-xl bg-emerald-700 px-3.5 py-2 text-[13px] font-semibold text-white hover:bg-emerald-800"
                      >
                        <Plus size={14} />
                        Create
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setAddingCategory(false);
                          setNewCategoryTitle("");
                        }}
                        className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-[13px] font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : null}

                  {sectionsDraft.map((sec) => {
                    const isCatDragging = draggedCategoryId === sec.id;
                    const isCatDropTarget =
                      draggedCategoryId && draggedCategoryId !== sec.id && dropCategoryId === sec.id;
                    const isSecDropTarget =
                      draggedField && dropTarget?.secId === sec.id && !dropTarget?.fieldKey;
                    return (
                    <div
                      key={sec.id}
                      onDragOver={(e) => {
                        if (draggedCategoryId) {
                          e.preventDefault();
                          if (dropCategoryId !== sec.id) {
                            setDropCategoryId(sec.id);
                          }
                          return;
                        }
                        if (!draggedField) return;
                        e.preventDefault();
                        if (dropTarget?.secId !== sec.id || dropTarget?.fieldKey !== null) {
                          setDropTarget({ secId: sec.id, fieldKey: null });
                        }
                      }}
                      onDrop={(e) => {
                        if (draggedCategoryId) {
                          e.preventDefault();
                          moveCategoryInDraft(draggedCategoryId, sec.id);
                          setDraggedCategoryId(null);
                          setDropCategoryId(null);
                          return;
                        }
                        if (!draggedField) return;
                        e.preventDefault();
                        moveFieldInDraft(draggedField.secId, draggedField.fieldKey, sec.id, null);
                        setDraggedField(null);
                        setDropTarget(null);
                      }}
                      className={`rounded-xl border p-4 transition ${
                        isCatDragging
                          ? "border-indigo-400 bg-slate-50/60 opacity-50"
                          : isCatDropTarget || isSecDropTarget
                            ? "border-indigo-500 bg-indigo-50/40 ring-2 ring-indigo-200"
                            : "border-slate-300 bg-slate-50/60"
                      }`}
                    >
                      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2.5">
                        <div
                          draggable
                          title="Drag to reorder category"
                          onDragStart={(e) => {
                            e.stopPropagation();
                            e.dataTransfer.effectAllowed = "move";
                            e.dataTransfer.setData("text/plain", sec.id);
                            setDraggedField(null);
                            setDropTarget(null);
                            setDraggedCategoryId(sec.id);
                          }}
                          onDragEnd={() => {
                            setDraggedCategoryId(null);
                            setDropCategoryId(null);
                          }}
                          className="inline-flex h-8 w-7 shrink-0 cursor-grab items-center justify-center rounded-lg text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 active:cursor-grabbing"
                        >
                          <GripVertical size={16} />
                        </div>
                        <input
                          type="text"
                          {...NO_BROWSER_AUTOFILL_PROPS}
                          value={sec.title}
                          onChange={(e) => {
                            const val = e.target.value;
                            setSectionsDraft((prev) =>
                              prev.map((s) => (s.id === sec.id ? { ...s, title: val } : s))
                            );
                          }}
                          placeholder="Category Name"
                          className="min-w-[180px] flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-bold text-slate-800 focus:border-slate-700 focus:outline-none"
                        />
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setAddingFieldInSecId(sec.id);
                              setNewFieldDraft({ label: "", type: "text", placeholder: "" });
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[12px] font-semibold text-slate-800 hover:bg-slate-100"
                          >
                            <Plus size={13} />
                            Add Field
                          </button>
                          <button
                            type="button"
                            title="Delete Category"
                            onClick={() => handleDeleteCategoryFromDraft(sec.id)}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-rose-200 bg-white text-rose-600 hover:bg-rose-50"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </div>

                      <div className="space-y-2">
                        {(sec.fields || []).map((field) => {
                          const isSpecialType = field.type === "businessHours" || field.type === "dbOption";
                          const currentType = ["text", "number", "date", "textarea", "location"].includes(field.type)
                            ? field.type
                            : field.multiline
                              ? "textarea"
                              : "text";
                          const isDragging =
                            draggedField?.secId === sec.id && draggedField?.fieldKey === field.key;
                          const isFieldDropTarget =
                            draggedField &&
                            !(draggedField.secId === sec.id && draggedField.fieldKey === field.key) &&
                            dropTarget?.secId === sec.id &&
                            dropTarget?.fieldKey === field.key;
                          return (
                            <div
                              key={field.key}
                              onDragOver={(e) => {
                                if (!draggedField) return;
                                e.preventDefault();
                                e.stopPropagation();
                                if (dropTarget?.secId !== sec.id || dropTarget?.fieldKey !== field.key) {
                                  setDropTarget({ secId: sec.id, fieldKey: field.key });
                                }
                              }}
                              onDrop={(e) => {
                                if (!draggedField) return;
                                e.preventDefault();
                                e.stopPropagation();
                                moveFieldInDraft(draggedField.secId, draggedField.fieldKey, sec.id, field.key);
                                setDraggedField(null);
                                setDropTarget(null);
                              }}
                              className={`flex flex-wrap items-center gap-2 rounded-xl border bg-white p-2.5 transition ${
                                isDragging
                                  ? "border-indigo-400 opacity-50"
                                  : isFieldDropTarget
                                    ? "border-indigo-500 ring-2 ring-indigo-200"
                                    : "border-slate-200"
                              }`}
                            >
                              <div
                                draggable
                                title="Drag to reorder or move to another category"
                                onDragStart={(e) => {
                                  e.stopPropagation();
                                  e.dataTransfer.effectAllowed = "move";
                                  e.dataTransfer.setData("text/plain", field.key);
                                  setDraggedCategoryId(null);
                                  setDropCategoryId(null);
                                  setDraggedField({ secId: sec.id, fieldKey: field.key });
                                }}
                                onDragEnd={() => {
                                  setDraggedField(null);
                                  setDropTarget(null);
                                }}
                                className="mt-4 inline-flex h-[34px] w-7 shrink-0 cursor-grab items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 active:cursor-grabbing"
                              >
                                <GripVertical size={16} />
                              </div>
                              <div className="min-w-[180px] flex-1">
                                {field.defaultLabel ? (
                                  <span className="mb-0.5 block text-[11px] font-medium text-slate-400">
                                    Default: {field.defaultLabel}
                                  </span>
                                ) : (
                                  <span className="mb-0.5 block text-[11px] font-medium text-indigo-600">
                                    Custom Field
                                  </span>
                                )}
                                <input
                                  type="text"
                                  {...NO_BROWSER_AUTOFILL_PROPS}
                                  value={field.label ?? ""}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    setSectionsDraft((prev) =>
                                      prev.map((s) =>
                                        s.id === sec.id
                                          ? {
                                              ...s,
                                              fields: s.fields.map((f) =>
                                                f.key === field.key ? { ...f, label: val } : f
                                              ),
                                            }
                                          : s
                                      )
                                    );
                                  }}
                                  placeholder={field.defaultLabel || "Field Name"}
                                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[13px] font-medium text-slate-900 focus:border-slate-700 focus:outline-none"
                                />
                              </div>

                              <div className="w-40">
                                <span className="mb-0.5 block text-[11px] font-medium text-slate-400">
                                  Input Type
                                </span>
                                {isSpecialType ? (
                                  <span className="inline-flex h-[34px] w-full items-center rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-[12px] font-semibold text-slate-600">
                                    {field.type === "businessHours" ? "Weekly Hours" : "Category Select"}
                                  </span>
                                ) : (
                                  <select
                                    value={currentType}
                                    onChange={(e) => {
                                      const nextType = e.target.value;
                                      setSectionsDraft((prev) =>
                                        prev.map((s) =>
                                          s.id === sec.id
                                            ? {
                                                ...s,
                                                fields: s.fields.map((f) =>
                                                  f.key === field.key
                                                    ? {
                                                        ...f,
                                                        type: nextType,
                                                        multiline: nextType === "textarea",
                                                        wide: nextType === "textarea" || nextType === "location" ? true : f.wide,
                                                        isLink: nextType === "location" ? true : f.isLink,
                                                      }
                                                    : f
                                                ),
                                              }
                                            : s
                                        )
                                      );
                                    }}
                                    className="h-[34px] w-full rounded-lg border border-slate-300 bg-white px-2 text-[12px] font-semibold text-slate-800 focus:border-slate-700 focus:outline-none"
                                  >
                                    {CUSTOM_FIELD_TYPES.map((t) => (
                                      <option key={t.value} value={t.value}>
                                        {t.label}
                                      </option>
                                    ))}
                                  </select>
                                )}
                              </div>

                              <button
                                type="button"
                                title="Delete Field"
                                onClick={() => handleDeleteFieldFromDraft(sec.id, field.key)}
                                className="mt-4 inline-flex h-[34px] w-[34px] items-center justify-center rounded-lg border border-rose-200 bg-white text-rose-600 hover:bg-rose-50"
                              >
                                <Trash2 size={14} />
                              </button>

                              {field.type !== "businessHours" && currentType !== "date" ? (
                                <div className="w-full pt-1">
                                  <span className="mb-0.5 block text-[11px] font-medium text-slate-400">
                                    Placeholder Text{field.defaultPlaceholder ? ` (Default: ${field.defaultPlaceholder})` : ""}
                                  </span>
                                  <input
                                    type="text"
                                    {...NO_BROWSER_AUTOFILL_PROPS}
                                    value={field.placeholder ?? ""}
                                    onChange={(e) => {
                                      const val = e.target.value;
                                      setSectionsDraft((prev) =>
                                        prev.map((s) =>
                                          s.id === sec.id
                                            ? {
                                                ...s,
                                                fields: s.fields.map((f) =>
                                                  f.key === field.key ? { ...f, placeholder: val } : f
                                                ),
                                              }
                                            : s
                                        )
                                      );
                                    }}
                                    placeholder={field.defaultPlaceholder || "Enter placeholder hint (optional)"}
                                    className="w-full rounded-lg border border-slate-200 bg-slate-50/70 px-2.5 py-1.5 text-[12px] text-slate-700 placeholder:text-slate-400 focus:border-slate-500 focus:bg-white focus:outline-none"
                                  />
                                </div>
                              ) : null}
                            </div>
                          );
                        })}

                        {(sec.fields || []).length === 0 && addingFieldInSecId !== sec.id ? (
                          <p className="rounded-lg border border-dashed border-slate-300 bg-white/70 px-3 py-2 text-center text-[12px] text-slate-500">
                            No fields in this category yet. Click &quot;+ Add Field&quot; above.
                          </p>
                        ) : null}

                        {addingFieldInSecId === sec.id ? (
                          <div
                            ref={newFieldContainerRef}
                            className="mt-2 flex flex-wrap items-end gap-2 rounded-xl border border-indigo-300 bg-indigo-50/70 p-3"
                          >
                            <div className="min-w-[180px] flex-1">
                              <span className="mb-1 block text-[11px] font-semibold text-indigo-950">
                                New Field Name
                              </span>
                              <input
                                ref={newFieldNameInputRef}
                                type="text"
                                {...NO_BROWSER_AUTOFILL_PROPS}
                                value={newFieldDraft.label}
                                onChange={(e) => setNewFieldDraft((p) => ({ ...p, label: e.target.value }))}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter") {
                                    e.preventDefault();
                                    handleAddFieldToDraft(sec.id);
                                  }
                                }}
                                placeholder="e.g. Aadhaar Number, Anniversary Date"
                                className={inputCls}
                              />
                            </div>
                            <div className="w-40">
                              <span className="mb-1 block text-[11px] font-semibold text-indigo-950">
                                Field Type
                              </span>
                              <select
                                value={newFieldDraft.type}
                                onChange={(e) => setNewFieldDraft((p) => ({ ...p, type: e.target.value }))}
                                className={inputCls}
                              >
                                {CUSTOM_FIELD_TYPES.map((t) => (
                                  <option key={t.value} value={t.value}>
                                    {t.label}
                                  </option>
                                ))}
                              </select>
                            </div>
                            {newFieldDraft.type !== "date" ? (
                              <div className="min-w-[180px] flex-1">
                                <span className="mb-1 block text-[11px] font-semibold text-indigo-950">
                                  Placeholder Text (optional)
                                </span>
                                <input
                                  type="text"
                                  {...NO_BROWSER_AUTOFILL_PROPS}
                                  value={newFieldDraft.placeholder}
                                  onChange={(e) => setNewFieldDraft((p) => ({ ...p, placeholder: e.target.value }))}
                                  onKeyDown={(e) => {
                                    if (e.key === "Enter") {
                                      e.preventDefault();
                                      handleAddFieldToDraft(sec.id);
                                    }
                                  }}
                                  placeholder="e.g. Enter 12-digit number"
                                  className={inputCls}
                                />
                              </div>
                            ) : null}
                            <button
                              type="button"
                              onClick={() => handleAddFieldToDraft(sec.id)}
                              className="inline-flex items-center gap-1 rounded-xl bg-slate-900 px-3.5 py-2 text-[13px] font-semibold text-white hover:bg-slate-800"
                            >
                              <Plus size={14} />
                              Add
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setAddingFieldInSecId(null);
                                setNewFieldDraft({ label: "", type: "text", placeholder: "" });
                              }}
                              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-[13px] font-semibold text-slate-700 hover:bg-slate-50"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : null}
                      </div>
                    </div>
                    );
                  })}
                </div>
                <div className="flex shrink-0 items-center justify-end gap-2 border-t border-slate-300 bg-slate-50/70 px-6 py-4">
                  <button
                    type="button"
                    onClick={handleAttemptCloseMasterModal}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-[13px] font-semibold text-slate-800 hover:bg-slate-50"
                  >
                    <ArrowLeft size={14} />
                    Back
                  </button>
                  <button
                    type="submit"
                    disabled={savingFieldLabels}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-[13px] font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
                  >
                    {savingFieldLabels ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                    {savingFieldLabels ? "Saving…" : "Save Changes"}
                  </button>
                </div>
              </form>
            ) : !masterModal.editing ? (
              <div className="flex-1 space-y-5 overflow-y-auto px-6 py-4">
                {effectiveSections
                  .filter((sec) => sec.fields.length > 0)
                  .map((sec) => (
                  <div key={sec.id}>
                    <h4 className="mb-1.5 text-sm font-bold text-slate-800">{sec.title}</h4>
                    <div className="rounded-xl border border-slate-300 bg-slate-50/40 px-4">
                      {sec.fields.map((f) => (
                        <DocumentFieldLine
                          key={f.key}
                          label={f.label || getFieldLabel(f, fieldLabels)}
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
              <form onSubmit={handleSaveMaster} autoComplete="off" data-form-type="other" className="flex min-h-0 flex-1 flex-col">
                <div className="flex-1 space-y-4 overflow-y-auto px-6 py-4">
                {effectiveSections
                  .filter((sec) => sec.fields.length > 0)
                  .map((sec) => (
                  <div key={sec.id} className="rounded-xl border border-slate-300 bg-slate-50/60 p-4">
                    <h4 className="mb-3 text-sm font-bold text-slate-800">{sec.title}</h4>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      {sec.fields.map((field) => (
                        <div key={field.key} className={`block ${field.wide ? "sm:col-span-2" : ""}`}>
                          <span className="mb-1 block text-[13px] font-semibold text-slate-800">{field.label || getFieldLabel(field, fieldLabels)}</span>
                          {field.type === "businessHours" ? (
                            <BusinessHoursPicker
                              value={masterDraft[field.key] || ""}
                              onChange={(val) => setMasterDraft((p) => ({ ...p, [field.key]: val }))}
                            />
                          ) : field.type === "dbOption" ? (
                            <DbOptionSelect
                              value={masterDraft[field.key] || ""}
                              options={setupOptions[field.optionType] || []}
                              onChange={(val) => setMasterDraft((p) => ({ ...p, [field.key]: val }))}
                              onAddOption={(name) => handleCreateSetupOption(field.optionType, name)}
                              placeholder={field.placeholder || "Select One"}
                            />
                          ) : field.type === "date" ? (
                            <div className="space-y-1.5">
                              <input
                                type="date"
                                value={masterDraft[field.key] || ""}
                                onChange={(e) => setMasterDraft((p) => ({ ...p, [field.key]: e.target.value }))}
                                className={inputCls}
                              />
                              {field.key === "dob" ? (() => {
                                const dobCandidate = clientSuggestionPool.find(
                                  (s) => s.kind === "dob" && toIsoDob(s.value) && toIsoDob(s.value) !== masterDraft[field.key]
                                );
                                if (!dobCandidate) return null;
                                return (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setMasterDraft((p) => ({ ...p, [field.key]: toIsoDob(dobCandidate.value) }))
                                    }
                                    className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-[13px] font-medium text-indigo-800 hover:bg-indigo-100"
                                  >
                                    Use {dobCandidate.value}
                                  </button>
                                );
                              })() : null}
                            </div>
                          ) : field.type === "location" ? (
                            <LocationPickerInput
                              value={masterDraft[field.key] || ""}
                              onChange={(val) => setMasterDraft((p) => ({ ...p, [field.key]: val }))}
                              placeholder={field.placeholder}
                            />
                          ) : field.type === "number" ? (
                            <input
                              type="number"
                              {...NO_BROWSER_AUTOFILL_PROPS}
                              value={masterDraft[field.key] || ""}
                              onChange={(e) => setMasterDraft((p) => ({ ...p, [field.key]: e.target.value }))}
                              placeholder={field.placeholder || "Enter number"}
                              className={inputCls}
                            />
                          ) : (
                            <SmartSuggestInput
                              kinds={getFieldKinds(field.key, field.kind || "text")}
                              multiline={Boolean(field.multiline || field.type === "textarea")}
                              value={masterDraft[field.key] || ""}
                              onChange={(val) => setMasterDraft((p) => ({ ...p, [field.key]: val }))}
                              onSelectSuggestion={(item) => handleSuggestionEntitySelect(item, "master")}
                              suggestions={clientSuggestionPool}
                              placeholder={field.placeholder}
                            />
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                ))}

                </div>

                <div className="flex shrink-0 items-center justify-end gap-2 border-t border-slate-300 bg-slate-50/70 px-6 py-4">
                  <button
                    type="button"
                    onClick={handleAttemptCloseMasterModal}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-[13px] font-semibold text-slate-800 hover:bg-slate-50"
                  >
                    <ArrowLeft size={14} />
                    Back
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

      {/* UNSAVED CHANGES POPUP (Business Profile Edit / Customize Fields) */}
      {unsavedMasterConfirm ? (
        <div
          className="modal-backdrop fixed inset-0 z-[60] flex items-center justify-center px-4"
          role="dialog"
          aria-modal="true"
          onClick={() => {
            if (!savingMaster && !savingFieldLabels) setUnsavedMasterConfirm(null);
          }}
        >
          <div
            className="w-full max-w-md rounded-[var(--surface-radius-lg)] border border-[var(--glass-border)] bg-[var(--menu-bg)] p-5 shadow-2xl backdrop-blur-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <h4 className="text-base font-bold text-slate-900">Unsaved changes</h4>
              <button
                type="button"
                disabled={savingMaster || savingFieldLabels}
                onClick={() => setUnsavedMasterConfirm(null)}
                aria-label="Keep editing"
                className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-50"
              >
                <X size={14} />
              </button>
            </div>
            <p className="mt-2 text-[13px] text-slate-600">
              {unsavedMasterConfirm === "labels"
                ? "You have unsaved changes in Customize Fields. Would you like to save them before going back?"
                : "You have unsaved changes in Business Profile. Would you like to save them before going back?"}
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                disabled={savingMaster || savingFieldLabels}
                onClick={() => setUnsavedMasterConfirm(null)}
                className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-[13px] font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                Keep Editing
              </button>
              <button
                type="button"
                disabled={savingMaster || savingFieldLabels}
                onClick={handleDiscardMasterChanges}
                className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-[13px] font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
              >
                Discard
              </button>
              <button
                type="button"
                disabled={savingMaster || savingFieldLabels}
                onClick={() =>
                  unsavedMasterConfirm === "labels"
                    ? handleSaveBusinessFieldLabels()
                    : handleSaveMaster()
                }
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-[13px] font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
              >
                {savingMaster || savingFieldLabels ? (
                  <Loader2 size={14} className="animate-spin" />
                ) : (
                  <Save size={14} />
                )}
                {savingMaster || savingFieldLabels ? "Saving…" : "Save Changes"}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* 4. SEND / SEND SELECTED CREDENTIALS MODAL */}
      {sendModal ? (
        <div className="modal-backdrop fixed inset-0 z-50 flex items-center justify-center px-4 py-6">
          <div className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-[var(--surface-radius-lg)] border border-[var(--glass-border)] bg-[var(--menu-bg)] shadow-2xl backdrop-blur-xl">
            <div className="flex shrink-0 items-start justify-between gap-3 border-b border-slate-300 px-6 py-4">
              <div>
                <h3 className="text-lg font-bold text-slate-900">
                  Send Credentials ({selectedSendKeys.length}/{sendableItems.length})
                </h3>
                <p className="mt-0.5 text-[13px] text-slate-600">
                  Select platforms to send to{" "}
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

            <div className="flex-1 overflow-y-auto px-6 py-4">
            {/* Multiple Selection + Select All */}
            <div className="rounded-xl border border-slate-300 bg-slate-50/70 p-3.5">
              <div className="mb-2 flex items-center justify-between border-b border-slate-200 pb-2">
                <span className="text-[13px] font-bold text-slate-800">Select Platforms</span>
                <label className="inline-flex cursor-pointer items-center gap-1.5 text-[13px] font-semibold text-slate-800">
                  <input
                    type="checkbox"
                    checked={sendableItems.length > 0 && selectedSendKeys.length === sendableItems.length}
                    onChange={(e) =>
                      updateSendSelection(e.target.checked ? sendableItems.map((it) => it.key) : [])
                    }
                    className="h-4 w-4 rounded border-slate-400 accent-slate-900"
                  />
                  <span>Select All</span>
                </label>
              </div>
              <div className="flex flex-wrap gap-2">
                {sendableItems.map((entry) => {
                  const checked = selectedSendKeys.includes(entry.key);
                  return (
                    <label
                      key={entry.key}
                      className={`inline-flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-1.5 text-[13px] font-semibold transition ${
                        checked
                          ? "border-slate-900 bg-white text-slate-900 shadow-sm"
                          : "border-slate-300 bg-slate-100/70 text-slate-600 hover:bg-white"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) => {
                          const next = e.target.checked
                            ? [...selectedSendKeys, entry.key]
                            : selectedSendKeys.filter((k) => k !== entry.key);
                          updateSendSelection(next);
                        }}
                        className="h-4 w-4 rounded border-slate-400 accent-slate-900"
                      />
                      <span>{entry.platform}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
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

              <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-300 bg-slate-50 px-3 py-1.5 text-[13px] font-semibold text-slate-800 hover:bg-white">
                <input
                  type="checkbox"
                  checked={includeExtraNote}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setIncludeExtraNote(checked);
                    updateSendSelection(selectedSendKeys, checked);
                  }}
                  className="h-4 w-4 rounded border-slate-400 accent-slate-900"
                />
                <span>Include Extra Note</span>
              </label>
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

            </div>

            <div className="flex shrink-0 items-center justify-end gap-2 border-t border-slate-300 bg-slate-50/70 px-6 py-4">
              <button
                type="button"
                onClick={() => setSendModal(null)}
                className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-[13px] font-semibold text-slate-800 hover:bg-slate-50"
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

      {/* 5. SHARE UNIFIED FORM LINK MODAL (BUSINESS PROFILE + PLATFORMS) */}
      {shareLinkModal ? (
        <div className="modal-backdrop fixed inset-0 z-50 flex items-center justify-center px-4 py-6">
          <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-[var(--surface-radius-lg)] border border-[var(--glass-border)] bg-[var(--menu-bg)] shadow-2xl backdrop-blur-xl">
            <div className="flex shrink-0 items-start justify-between gap-3 border-b border-slate-300 px-6 py-4">
              <div>
                <h3 className="text-lg font-bold text-slate-900">Share Client Form Link</h3>
                <p className="text-[13px] text-slate-600">
                  Select Business Profile and/or Platform fields for {customer?.businessName || customer?.name || "the client"}. No login required.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShareLinkModal(false)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-slate-300 text-slate-600 hover:bg-slate-100 hover:text-slate-900"
              >
                <X size={16} />
              </button>
            </div>

            {/* Tabs */}
            <div className="flex shrink-0 items-center gap-2 border-b border-slate-200 bg-slate-50 px-6 py-2.5">
              <button
                type="button"
                onClick={() => setShareLinkTab("business")}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-[13px] font-semibold transition ${
                  shareLinkTab === "business"
                    ? "bg-slate-900 text-white shadow-sm"
                    : "border border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
                }`}
              >
                <Building2 size={14} />
                Business Profile
                {shareSelectedFields.length > 0 ? (
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[11px] font-bold ${
                      shareLinkTab === "business" ? "bg-white/20 text-white" : "bg-indigo-100 text-indigo-800"
                    }`}
                  >
                    {shareSelectedFields.length}
                  </span>
                ) : null}
              </button>
              <button
                type="button"
                onClick={() => setShareLinkTab("platforms")}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-[13px] font-semibold transition ${
                  shareLinkTab === "platforms"
                    ? "bg-slate-900 text-white shadow-sm"
                    : "border border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
                }`}
              >
                <KeyRound size={14} />
                Platforms
                {totalSharePlatformFields > 0 ? (
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[11px] font-bold ${
                      shareLinkTab === "platforms" ? "bg-white/20 text-white" : "bg-indigo-100 text-indigo-800"
                    }`}
                  >
                    {totalSharePlatformFields}
                  </span>
                ) : null}
              </button>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto px-6 py-4">
              {generatedFormUrl ? (
                <div className="rounded-xl border border-emerald-300 bg-emerald-50 p-4">
                  <p className="text-[13px] font-bold text-emerald-900">
                    Form link ready ({totalShareSelectedCount} fields selected)
                  </p>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      readOnly
                      value={generatedFormUrl}
                      className="min-w-0 flex-1 rounded-xl border border-emerald-300 bg-white px-3 py-2 text-[13px] font-medium text-slate-900"
                    />
                    <button
                      type="button"
                      onClick={() => copyText(generatedFormUrl, "Form link")}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-[13px] font-semibold text-white hover:bg-slate-800"
                    >
                      <Copy size={14} />
                      Copy
                    </button>
                    {customer?.phone ? (
                      <a
                        href={`https://wa.me/${String(customer.phone).replace(/\D/g, "")}?text=${encodeURIComponent(
                          `Hi ${customer?.name || customer?.businessName || ""},\n\nPlease fill your details using this link:\n${generatedFormUrl}`
                        )}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-[13px] font-semibold text-white hover:bg-emerald-700"
                      >
                        <MessageSquare size={14} />
                        WhatsApp
                      </a>
                    ) : null}
                  </div>
                </div>
              ) : null}

              {shareLinkTab === "business" ? (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[13px] font-semibold text-slate-700">
                      Selected Business Fields: {shareSelectedFields.length} / {effectiveProfileKeys.length}
                    </span>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setShareSelectedFields(
                            effectiveProfileKeys.filter((k) => !String(master[k] || "").trim())
                          )
                        }
                        className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1 text-[12px] font-semibold text-slate-700 hover:bg-slate-100"
                      >
                        Only Empty Fields
                      </button>
                      <button
                        type="button"
                        onClick={() => setShareSelectedFields([...effectiveProfileKeys])}
                        className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1 text-[12px] font-semibold text-slate-700 hover:bg-slate-100"
                      >
                        Select All
                      </button>
                      <button
                        type="button"
                        onClick={() => setShareSelectedFields([])}
                        className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1 text-[12px] font-semibold text-slate-700 hover:bg-slate-100"
                      >
                        Clear
                      </button>
                    </div>
                  </div>

                  {effectiveSections
                    .filter((sec) => sec.fields.length > 0)
                    .map((sec) => {
                      const secKeys = sec.fields.map((f) => f.key);
                      const allSecSelected = secKeys.every((k) => shareSelectedFields.includes(k));
                      return (
                        <div key={sec.id} className="rounded-xl border border-slate-300 bg-slate-50/60 p-3.5">
                          <div className="mb-2.5 flex items-center justify-between border-b border-slate-200 pb-2">
                            <span className="text-sm font-bold text-slate-800">{sec.title}</span>
                            <button
                              type="button"
                              onClick={() => {
                                setShareSelectedFields((prev) =>
                                  allSecSelected
                                    ? prev.filter((k) => !secKeys.includes(k))
                                    : Array.from(new Set([...prev, ...secKeys]))
                                );
                              }}
                              className="text-[12px] font-semibold text-indigo-700 hover:underline"
                            >
                              {allSecSelected ? "Unselect Section" : "Select Section"}
                            </button>
                          </div>
                          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                            {sec.fields.map((field) => {
                              const checked = shareSelectedFields.includes(field.key);
                              const hasSaved = Boolean(String(master[field.key] || "").trim());
                              return (
                                <label
                                  key={field.key}
                                  className={`flex cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 py-2 text-[13px] transition ${
                                    checked
                                      ? "border-slate-900 bg-white font-semibold text-slate-900"
                                      : "border-slate-200 bg-slate-50 text-slate-600 hover:bg-white"
                                  }`}
                                >
                                  <span className="flex items-center gap-2">
                                    <input
                                      type="checkbox"
                                      checked={checked}
                                      onChange={(e) => {
                                        const isOn = e.target.checked;
                                        setShareSelectedFields((prev) =>
                                          isOn ? [...prev, field.key] : prev.filter((k) => k !== field.key)
                                        );
                                      }}
                                      className="h-4 w-4 rounded border-slate-400 accent-slate-900"
                                    />
                                    <span>{getFieldLabel(field, fieldLabels)}</span>
                                  </span>
                                  <span className="flex shrink-0 items-center gap-1">
                                    <span className="rounded bg-slate-200/80 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                                      {getFieldTypeBadge(field)}
                                    </span>
                                    {hasSaved ? (
                                      <span className="rounded-md bg-emerald-100 px-1.5 py-0.5 text-[11px] font-medium text-emerald-800">
                                        Filled
                                      </span>
                                    ) : null}
                                  </span>
                                </label>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                </>
              ) : (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[13px] font-semibold text-slate-700">
                      Selected Platform Fields: {totalSharePlatformFields}
                    </span>
                    <button
                      type="button"
                      onClick={() => setSharePlatformSelections({})}
                      className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1 text-[12px] font-semibold text-slate-700 hover:bg-slate-100"
                    >
                      Clear Platforms
                    </button>
                  </div>

                  {sharePlatformSectionList.map((pSec) => {
                    const pFields = pSec.fields;
                    const pKeys = pFields.map((f) => f.key);
                    const chosen = sharePlatformSelections[pSec.sectionKey] || [];
                    const allSecOn = pKeys.length > 0 && pKeys.every((k) => chosen.includes(k));
                    const isRenaming = renamingPlatformKey === pSec.sectionKey;
                    const existingSaved = getExistingPlatformItem(pSec.platformKey);

                    return (
                      <div key={pSec.sectionKey} className="rounded-xl border border-slate-300 bg-slate-50/60 p-3.5">
                        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-bold text-slate-800">{pSec.title}</span>
                            {existingSaved ? (
                              <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">
                                Added
                              </span>
                            ) : null}
                          </div>
                          <div className="flex items-center gap-3">
                            {pSec.setupFields.length > 0 ? (
                              <button
                                type="button"
                                onClick={() => {
                                  if (isRenaming) {
                                    setRenamingPlatformKey(null);
                                  } else {
                                    const draft = {};
                                    pSec.setupFields.forEach((f) => {
                                      const cKey = `${pSec.platformKey}.${f.key}`;
                                      draft[cKey] = platformFieldLabels[cKey] || "";
                                    });
                                    setRenamingPlatformDraft(draft);
                                    setRenamingPlatformKey(pSec.sectionKey);
                                  }
                                }}
                                className="inline-flex items-center gap-1 text-[12px] font-semibold text-slate-600 hover:text-slate-900"
                              >
                                <Pencil size={12} />
                                {isRenaming ? "Cancel Rename" : "Rename Fields"}
                              </button>
                            ) : null}
                            {pKeys.length > 0 ? (
                              <button
                                type="button"
                                onClick={() =>
                                  setSharePlatformSelections((prev) => ({
                                    ...prev,
                                    [pSec.sectionKey]: allSecOn ? [] : [...pKeys],
                                  }))
                                }
                                className="text-[12px] font-semibold text-indigo-700 hover:underline"
                              >
                                {allSecOn ? "Unselect Section" : "Select Section"}
                              </button>
                            ) : null}
                          </div>
                        </div>

                        {isRenaming ? (
                          <div className="mb-3 space-y-2.5 rounded-xl border border-indigo-200 bg-white p-3">
                            <p className="text-[12px] font-bold text-slate-800">
                              Rename {pSec.title} Setup Fields (applies globally)
                            </p>
                            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                              {pSec.setupFields.map((f) => {
                                const cKey = `${pSec.platformKey}.${f.key}`;
                                return (
                                  <label key={cKey} className="block">
                                    <span className="mb-0.5 block text-[11px] text-slate-500">Default: {f.label}</span>
                                    <input
                                      type="text"
                                      value={renamingPlatformDraft[cKey] ?? ""}
                                      onChange={(e) =>
                                        setRenamingPlatformDraft((prev) => ({ ...prev, [cKey]: e.target.value }))
                                      }
                                      placeholder={f.label}
                                      className={inputCls}
                                    />
                                  </label>
                                );
                              })}
                            </div>
                            <div className="flex justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => setRenamingPlatformKey(null)}
                                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[12px] font-semibold text-slate-700"
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                disabled={savingPlatformRename}
                                onClick={() => handleSaveSharePlatformLabels(pSec)}
                                className="rounded-lg bg-slate-900 px-3 py-1 text-[12px] font-semibold text-white disabled:opacity-60"
                              >
                                {savingPlatformRename ? "Saving…" : "Save Names"}
                              </button>
                            </div>
                          </div>
                        ) : null}

                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                            {pFields.map((field) => {
                              const checked = chosen.includes(field.key);
                              const hasSaved = isSavedPlatformFieldFilled(pSec.platformKey, field.key);
                              return (
                                <label
                                  key={field.key}
                                  className={`flex cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 py-2 text-[13px] transition ${
                                    checked
                                      ? "border-slate-900 bg-white font-semibold text-slate-900"
                                      : "border-slate-200 bg-slate-50 text-slate-600 hover:bg-white"
                                  }`}
                                >
                                  <span className="flex items-center gap-2">
                                    <input
                                      type="checkbox"
                                      checked={checked}
                                      onChange={(e) => {
                                        const isOn = e.target.checked;
                                        setSharePlatformSelections((prev) => {
                                          const cur = prev[pSec.sectionKey] || [];
                                          return {
                                            ...prev,
                                            [pSec.sectionKey]: isOn
                                              ? [...cur, field.key]
                                              : cur.filter((k) => k !== field.key),
                                          };
                                        });
                                      }}
                                      className="h-4 w-4 rounded border-slate-400 accent-slate-900"
                                    />
                                    <span>{field.label}</span>
                                  </span>
                                  <span className="flex shrink-0 items-center gap-1">
                                    <span className="rounded bg-slate-200/80 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                                      {getFieldTypeBadge(field)}
                                    </span>
                                    {hasSaved ? (
                                      <span className="rounded-md bg-emerald-100 px-1.5 py-0.5 text-[11px] font-medium text-emerald-800">
                                        Filled
                                      </span>
                                    ) : null}
                                  </span>
                                </label>
                              );
                            })}
                          </div>
                      </div>
                    );
                  })}
                </>
              )}

              {loadingShareLinks ? (
                <DataSpinner label="Loading recent form links…" />
              ) : shareLinksHistory.length > 0 ? (
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                  <h4 className="mb-2 text-[13px] font-bold text-slate-800">Recent Form Links</h4>
                  <div className="divide-y divide-slate-200">
                    {shareLinksHistory.slice(0, 5).map((row) => (
                      <div key={row.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-[12px]">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`rounded-full px-2 py-0.5 font-semibold ${
                              row.status === "submitted"
                                ? "bg-emerald-100 text-emerald-800"
                                : row.status === "active"
                                  ? "bg-indigo-100 text-indigo-800"
                                  : "bg-slate-200 text-slate-600"
                            }`}
                          >
                            {row.status}
                          </span>
                          <span className="text-slate-700">
                            {row.selectedFields?.length || 0} profile
                            {row.selectedPlatforms?.length ? ` + ${row.selectedPlatforms.length} platform(s)` : ""}
                          </span>
                          <span className="text-slate-500">
                            {new Date(row.createdAt).toLocaleDateString()}
                          </span>
                        </div>
                        {row.status === "active" ? (
                          <button
                            type="button"
                            onClick={() => handleRevokeShareLink(row.id)}
                            className="font-semibold text-rose-600 hover:underline"
                          >
                            Disable
                          </button>
                        ) : null}
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>

            <div className="flex shrink-0 items-center justify-between gap-2 border-t border-slate-300 bg-slate-50/70 px-6 py-4">
              <span className="text-[12px] font-semibold text-slate-600">
                Total Selected: {totalShareSelectedCount}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShareLinkModal(false)}
                  className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-[13px] font-semibold text-slate-800 hover:bg-slate-50"
                >
                  Close
                </button>
                <button
                  type="button"
                  disabled={shareGenerating || totalShareSelectedCount === 0}
                  onClick={handleGenerateShareLink}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-[13px] font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
                >
                  {shareGenerating ? <Loader2 size={14} className="animate-spin" /> : <Link2 size={14} />}
                  {shareGenerating ? "Generating…" : "Generate Form Link"}
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </Surface>
  );
}
