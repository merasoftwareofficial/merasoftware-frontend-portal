import { getPlatformFieldLabel } from "./businessProfileSchema";

export const PLATFORM_DEFINITIONS = [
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
      { key: "linkedWhatsApp", label: "WhatsApp Number to Connect", placeholder: "+91 98XXXXXXXX", kind: "phone" },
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
      { key: "verificationPhone", label: "Phone Number for Channel Verification", placeholder: "Number for 15+ min video & custom thumbnail OTP", kind: "phone" },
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
  {
    id: "website_hosting",
    name: "Website (Domain & Hosting)",
    matchTerms: ["website (domain", "domain & hosting", "domain and hosting"],
    defaultLoginUrl: "",
    sharedKeys: ["businessName", "businessEmail", "phone"],
    setupFields: [],
  },
];

export const DOMAIN_PARTNERS = [
  { name: "GoDaddy", loginUrl: "https://sso.godaddy.com", needsUsername: true },
  { name: "Hostinger", loginUrl: "https://hpanel.hostinger.com", needsUsername: false },
  { name: "Namecheap", loginUrl: "https://ap.www.namecheap.com", needsUsername: true },
  { name: "BigRock", loginUrl: "https://manage.bigrock.in", needsUsername: true },
  { name: "Cloudflare", loginUrl: "https://dash.cloudflare.com", needsUsername: false },
  { name: "Google Domains / Squarespace", loginUrl: "https://account.squarespace.com", needsUsername: false },
  { name: "Other", loginUrl: "", needsUsername: true },
];

export function detectPlatformKey(platformName = "") {
  const lower = String(platformName).trim().toLowerCase();
  const matched = PLATFORM_DEFINITIONS.find(
    (def) => def.name.toLowerCase() === lower || def.matchTerms.some((term) => lower.includes(term))
  );
  return matched ? matched.id : "custom";
}

export function getPlatformMeta(platformKey, customName = "") {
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

export function getSelectablePlatformSections({
  platformKey,
  customName = "",
  setupDraft = {},
  platformFieldLabels = {},
  domainPartners = DOMAIN_PARTNERS,
}) {
  if (!platformKey) return [];

  if (platformKey === "website_hosting") {
    const domainOwnership = setupDraft.domainOwnership || "";
    const hostingOwnership = setupDraft.hostingOwnership || "";
    const partnerChoice = setupDraft.domainPartnerChoice || setupDraft.domainPartner || "";
    const partnerMeta = domainPartners.find(
      (dp) => dp.name.toLowerCase() === String(partnerChoice).toLowerCase()
    );

    const sections = [];

    if (domainOwnership === "client") {
      const domainFields = [
        { key: "setup.domainUrl", label: "Domain URL", placeholder: "e.g. https://clientdomain.com", isLink: true },
      ];
      if (!partnerChoice) {
        domainFields.push({ key: "setup.domainPartnerChoice", label: "Domain Partner", type: "domainPartner" });
      }
      domainFields.push({
        key: "setup.domainEmail",
        label: "Registered Email ID",
        placeholder: "Email under which domain is registered",
      });
      if (!partnerMeta || partnerMeta.needsUsername) {
        domainFields.push({
          key: "cred.username",
          label: "Domain Partner Username / Customer ID",
          placeholder: "Partner username or customer ID",
        });
      }
      domainFields.push(
        { key: "cred.password", label: "Domain Partner Password", type: "password", placeholder: "Domain account password" },
        { key: "cred.loginUrl", label: "Domain Login URL", placeholder: "https://...", isLink: true },
        { key: "cred.note", label: "Recovery / 2FA / Note", placeholder: "2FA phone, PIN, or access notes", wide: true }
      );
      sections.push({ id: "domain", title: "1. Domain Details", fields: domainFields });
    }

    if (hostingOwnership === "client") {
      const hostingFields = [];
      if (!setupDraft.hostingProvider) {
        hostingFields.push({
          key: "setup.hostingProvider",
          label: "Hosting Company / Provider",
          type: "hostingProvider",
        });
      }
      hostingFields.push(
        { key: "setup.hostingUrl", label: "Hosting Link / Panel URL", placeholder: "https://vercel.com/... or cPanel URL", isLink: true },
        { key: "setup.hostingEmail", label: "Registered Email / Account", placeholder: "Which email/account owns this hosting" },
        { key: "setup.hostingUsername", label: "Hosting Username", placeholder: "Hosting / cPanel username" },
        { key: "setup.hostingPassword", label: "Hosting Password", type: "password", placeholder: "Hosting password" },
        {
          key: "setup.hostingNote",
          label: "Access Location / Notes",
          placeholder: "Where access lives, repo/project name, or renewal note",
          wide: true,
        }
      );
      sections.push({ id: "hosting", title: "2. Hosting & Access Details", fields: hostingFields });
    }

    if (sections.length > 0) {
      sections.push({
        id: "extra_note",
        title: "3. Extra Note / Description",
        fields: [
          {
            key: "cred.extraNote",
            label: "Extra Note / Description",
            placeholder: "Write any detailed notes, instructions, or important details to keep in mind...",
            multiline: true,
            wide: true,
          },
        ],
      });
    }

    return sections;
  }

  const meta = getPlatformMeta(platformKey, customName);
  const credFields = [
    { key: "cred.username", label: "Username / Email / Phone", placeholder: "Login username or email" },
    { key: "cred.password", label: "Password", type: "password", placeholder: "Account password" },
    { key: "cred.loginUrl", label: "Login URL", placeholder: "https://...", isLink: true },
    { key: "cred.note", label: "Recovery / 2FA / Note", placeholder: "Backup codes, 2FA phone" },
  ];

  const setupFields = (meta.setupFields || []).map((f) => ({
    key: `setup.${f.key}`,
    label: getPlatformFieldLabel(platformKey, f, platformFieldLabels),
    placeholder: f.placeholder || "",
    multiline: Boolean(f.multiline),
    maxLength: f.maxLength,
    wide: Boolean(f.multiline),
    isLink: Boolean(f.isLink),
    kind: f.kind,
    type: f.type,
  }));

  const sections = [{ id: "credentials", title: "1. Login Credentials", fields: credFields }];
  if (setupFields.length > 0) {
    sections.push({ id: "setup", title: "2. Setup Data", fields: setupFields });
  }
  sections.push({
    id: "extra_note",
    title: "3. Extra Note / Description",
    fields: [
      {
        key: "cred.extraNote",
        label: "Extra Note / Description",
        placeholder: "Write any detailed notes, instructions, or important details to keep in mind...",
        multiline: true,
        wide: true,
      },
    ],
  });
  return sections;
}

export function getFieldTypeBadge(field = {}) {
  if (
    field.type === "dbOption" ||
    field.type === "domainPartner" ||
    field.type === "hostingProvider" ||
    field.type === "select"
  ) {
    return "Dropdown";
  }
  if (field.type === "password") return "Password";
  if (field.type === "businessHours") return "Hours";
  if (field.type === "location") return "Location";
  if (field.type === "date") return "Date";
  if (field.type === "number") return "Number";
  if (field.kind === "phone") return "Phone";
  if (field.multiline || field.type === "textarea") return "Long Text";
  if (field.isLink || field.kind === "url") return "URL";
  return "Short Text";
}
