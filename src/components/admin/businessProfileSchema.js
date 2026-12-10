import React, { useMemo, useState } from "react";
import { ExternalLink, Loader2, MapPin } from "lucide-react";

export const inputCls =
  "w-full rounded-xl border border-slate-400 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-[13px] placeholder:text-slate-400 focus:border-slate-700 focus:outline-none";

export const MASTER_SECTIONS = [
  {
    id: "owner",
    title: "Owner & Recovery",
    fields: [
      { key: "ownerName", label: "Owner Full Name", placeholder: "e.g. Rajesh Kumar", kind: "name" },
      { key: "dob", label: "Date of Birth (DOB)", type: "date", kind: "dob" },
      { key: "personalEmail", label: "Personal / Recovery Email", placeholder: "owner@gmail.com", kind: "email" },
      { key: "recoveryPhone", label: "Recovery / OTP Phone", placeholder: "+91 98XXXXXXXX", kind: "phone" },
    ],
  },
  {
    id: "business",
    title: "Business & Contact",
    fields: [
      { key: "businessName", label: "Business Name", placeholder: "e.g. Sharma Dental Clinic", kind: "name" },
      { key: "legalName", label: "Legal / Registered Name", placeholder: "If different from brand name", kind: "name" },
      { key: "category", label: "Business Category", type: "dbOption", optionType: "business_category", placeholder: "Select Business Category" },
      { key: "servicesList", label: "Main Services / Products", placeholder: "Key services or products offered by client", wide: true, multiline: true, kind: "text" },
      { key: "openingDate", label: "Business Opening Date / Year", placeholder: "e.g. Jan 2020 or 15-08-2021", kind: "text" },
      { key: "gstNumber", label: "GST / Business Registration No.", placeholder: "For business verification if available", kind: "text" },
      { key: "phone", label: "Primary Phone", placeholder: "+91 98XXXXXXXX", kind: "phone" },
      { key: "altPhone", label: "WhatsApp / Alternate Phone", placeholder: "+91 98XXXXXXXX", kind: "phone" },
      { key: "businessEmail", label: "Business Email", placeholder: "info@business.com", kind: "email" },
      { key: "website", label: "Website URL", placeholder: "https://example.com", isLink: true, kind: "url" },
    ],
  },
  {
    id: "location",
    title: "Address & Location",
    fields: [
      { key: "addressLine", label: "Street / Shop / Building", placeholder: "Shop 12, Main Market", kind: "text" },
      { key: "city", label: "City", placeholder: "e.g. Ludhiana", kind: "text" },
      { key: "state", label: "State", placeholder: "e.g. Punjab", kind: "text" },
      { key: "pincode", label: "Pincode", placeholder: "141001", kind: "text" },
      { key: "mapsLocationLink", label: "Current Location / Google Maps Pin Link", type: "location", placeholder: "https://maps.app.goo.gl/...", isLink: true, wide: true, kind: "url" },
      { key: "serviceAreas", label: "Service Areas / Target Cities", placeholder: "Cities or areas served", wide: true, kind: "text" },
    ],
  },
  {
    id: "branding",
    title: "Content, Timing & Media",
    fields: [
      { key: "businessHours", label: "Business Hours & Weekly Off", type: "businessHours", wide: true },
      { key: "shortBio", label: "Short Bio / Tagline", placeholder: "1-2 line bio used across social profiles", wide: true, multiline: true, kind: "text" },
      { key: "fullDescription", label: "Full Business Description", placeholder: "Detailed about section from client", wide: true, multiline: true, kind: "text" },
      { key: "logoUrl", label: "Logo Link", placeholder: "https://...", isLink: true, kind: "url" },
      { key: "coverUrl", label: "Cover / Banner Link", placeholder: "https://...", isLink: true, kind: "url" },
      { key: "storefrontPhotoUrl", label: "Shop / Office Front Photo Link", placeholder: "Used for Google verification & profile photos", isLink: true, wide: true, kind: "url" },
    ],
  },
];

export const BUSINESS_PROFILE_KEYS = MASTER_SECTIONS.flatMap((sec) => sec.fields.map((f) => f.key));

export const CUSTOM_FIELD_TYPES = [
  { value: "text", label: "Text Only" },
  { value: "number", label: "Number Only" },
  { value: "date", label: "Date (Calendar)" },
  { value: "textarea", label: "Long Text" },
  { value: "location", label: "Location (Google Maps)" },
];

export function cloneMasterSections(fieldLabels = {}) {
  return MASTER_SECTIONS.map((sec) => ({
    id: sec.id,
    title: sec.title,
    fields: sec.fields.map((f) => {
      const customLabel = String(fieldLabels?.[f.key] || "").trim();
      return {
        ...f,
        defaultLabel: f.label,
        defaultPlaceholder: f.placeholder || "",
        label: customLabel || f.label,
      };
    }),
  }));
}

export function normalizeBusinessProfileSections(rawSections, fieldLabels = {}) {
  if (!Array.isArray(rawSections) || rawSections.length === 0) {
    return cloneMasterSections(fieldLabels);
  }
  const builtInMap = {};
  MASTER_SECTIONS.forEach((sec) => {
    sec.fields.forEach((f) => {
      builtInMap[f.key] = f;
    });
  });

  const clean = rawSections
    .map((sec) => {
      const id = String(sec?.id || "").trim();
      const title = String(sec?.title || "").trim();
      if (!id || !title) return null;
      const fields = (Array.isArray(sec?.fields) ? sec.fields : [])
        .map((f) => {
          const key = String(f?.key || "").trim();
          const label = String(f?.label || "").trim();
          if (!key || !label) return null;
          const base = builtInMap[key];
          if (base) {
            return {
              ...base,
              ...f,
              key,
              defaultLabel: base.label,
              defaultPlaceholder: base.placeholder || "",
              placeholder: f?.placeholder !== undefined ? String(f.placeholder).trim() : base.placeholder || "",
              label,
            };
          }
          const fType = ["text", "number", "date", "textarea", "location"].includes(f?.type) ? f.type : "text";
          return {
            key,
            label,
            type: fType,
            placeholder: String(f?.placeholder || "").trim(),
            multiline: fType === "textarea",
            wide: fType === "textarea" || fType === "location" || Boolean(f?.wide),
            isLink: fType === "location" || Boolean(f?.isLink),
            isCustom: true,
          };
        })
        .filter(Boolean);
      return { id, title, fields };
    })
    .filter(Boolean);

  return clean.length > 0 ? clean : cloneMasterSections(fieldLabels);
}

export function makeProfileKey(label, existingKeys = new Set(), prefix = "field") {
  const slug = String(label || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 24);
  const base = slug ? `${prefix}_${slug}` : `${prefix}_item`;
  if (!existingKeys.has(base)) return base;
  let idx = 2;
  while (existingKeys.has(`${base}_${idx}`)) idx += 1;
  return `${base}_${idx}`;
}

export function getFieldLabel(field, fieldLabels = {}) {
  if (!field) return "";
  const custom = String(fieldLabels?.[field.key] || "").trim();
  return custom || field.label || "";
}

export function getPlatformFieldLabel(platformKey, field, platformFieldLabels = {}) {
  if (!field) return "";
  const compositeKey = `${platformKey || "custom"}.${field.key}`;
  const custom = String(platformFieldLabels?.[compositeKey] || "").trim();
  return custom || field.label || "";
}

const DAYS_OF_WEEK = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

const TIME_SLOTS = (() => {
  const slots = [];
  for (let h = 6; h < 24; h += 1) {
    for (let m = 0; m < 60; m += 30) {
      const period = h >= 12 ? "PM" : "AM";
      const hour12 = h % 12 === 0 ? 12 : h % 12;
      const label = `${String(hour12).padStart(2, "0")}:${String(m).padStart(2, "0")} ${period}`;
      slots.push(label);
    }
  }
  return slots;
})();

function formatScheduleString(schedule) {
  const groups = [];
  DAYS_OF_WEEK.forEach((day) => {
    const entry = schedule[day] || { open: false, from: "10:00 AM", to: "07:00 PM", is24h: false };
    const text = !entry.open ? "Closed" : entry.is24h ? "Open 24 Hours" : `${entry.from} - ${entry.to}`;
    const last = groups[groups.length - 1];
    if (last && last.text === text) {
      last.end = day;
    } else {
      groups.push({ start: day, end: day, text });
    }
  });
  return groups
    .map((g) => (g.start === g.end ? `${g.start}: ${g.text}` : `${g.start}-${g.end}: ${g.text}`))
    .join(" | ");
}

function buildScheduleForPreset(preset, from = "10:00 AM", to = "07:00 PM") {
  const next = {};
  DAYS_OF_WEEK.forEach((day) => {
    const isOpen =
      preset === "daily"
        ? true
        : preset === "mon_fri"
          ? !["Sat", "Sun"].includes(day)
          : day !== "Sun";
    next[day] = { open: isOpen, from, to, is24h: false };
  });
  return next;
}

function parseScheduleString(raw) {
  const str = String(raw || "").trim();
  if (!str) return null;
  const parsed = {};
  const parts = str.split("|").map((s) => s.trim()).filter(Boolean);
  parts.forEach((part) => {
    const colonIdx = part.indexOf(":");
    if (colonIdx === -1) return;
    const dayRange = part.slice(0, colonIdx).trim();
    const timeText = part.slice(colonIdx + 1).trim();
    const [startDay, endDay] = dayRange.split("-").map((d) => d.trim());
    const startIdx = DAYS_OF_WEEK.indexOf(startDay);
    const endIdx = endDay ? DAYS_OF_WEEK.indexOf(endDay) : startIdx;
    if (startIdx === -1 || endIdx === -1 || endIdx < startIdx) return;

    let entry = { open: false, from: "10:00 AM", to: "07:00 PM", is24h: false };
    if (/^closed$/i.test(timeText)) {
      entry = { open: false, from: "10:00 AM", to: "07:00 PM", is24h: false };
    } else if (/24\s*hours/i.test(timeText)) {
      entry = { open: true, from: "10:00 AM", to: "07:00 PM", is24h: true };
    } else {
      const [from, to] = timeText.split("-").map((t) => t.trim());
      if (from && to) {
        entry = { open: true, from, to, is24h: false };
      }
    }
    for (let i = startIdx; i <= endIdx; i += 1) {
      parsed[DAYS_OF_WEEK[i]] = { ...entry };
    }
  });
  if (Object.keys(parsed).length === 0) return null;
  const full = {};
  DAYS_OF_WEEK.forEach((d) => {
    full[d] = parsed[d] || { open: false, from: "10:00 AM", to: "07:00 PM", is24h: false };
  });
  return full;
}

function detectSchedulePreset(schedule) {
  const openDays = DAYS_OF_WEEK.filter((d) => schedule[d]?.open);
  const firstOpen = openDays[0] ? schedule[openDays[0]] : null;
  const allSameTime =
    firstOpen &&
    openDays.every((d) => !schedule[d].is24h && schedule[d].from === firstOpen.from && schedule[d].to === firstOpen.to);
  if (!allSameTime) return "custom";
  if (openDays.length === 7) return "daily";
  if (openDays.length === 6 && !schedule.Sun?.open) return "mon_sat";
  if (openDays.length === 5 && !schedule.Sat?.open && !schedule.Sun?.open) return "mon_fri";
  return "custom";
}

export function BusinessHoursPicker({ value, onChange }) {
  const initialParsed = useMemo(() => parseScheduleString(value), [value]);
  const [preset, setPreset] = useState(() => (initialParsed ? detectSchedulePreset(initialParsed) : "mon_sat"));
  const [bulkFrom, setBulkFrom] = useState(() => {
    const first = initialParsed ? DAYS_OF_WEEK.map((d) => initialParsed[d]).find((e) => e?.open && !e.is24h) : null;
    return first?.from || "10:00 AM";
  });
  const [bulkTo, setBulkTo] = useState(() => {
    const first = initialParsed ? DAYS_OF_WEEK.map((d) => initialParsed[d]).find((e) => e?.open && !e.is24h) : null;
    return first?.to || "07:00 PM";
  });
  const [schedule, setSchedule] = useState(() => initialParsed || buildScheduleForPreset("mon_sat", "10:00 AM", "07:00 PM"));

  const applyAndEmit = (nextSchedule) => {
    setSchedule(nextSchedule);
    onChange(formatScheduleString(nextSchedule));
  };

  const handlePresetClick = (nextPreset) => {
    setPreset(nextPreset);
    if (nextPreset === "custom") return;
    applyAndEmit(buildScheduleForPreset(nextPreset, bulkFrom, bulkTo));
  };

  const handleBulkTimeChange = (nextFrom, nextTo) => {
    setBulkFrom(nextFrom);
    setBulkTo(nextTo);
    const updated = {};
    DAYS_OF_WEEK.forEach((day) => {
      const cur = schedule[day] || { open: true, from: nextFrom, to: nextTo, is24h: false };
      updated[day] = { ...cur, from: nextFrom, to: nextTo };
    });
    applyAndEmit(updated);
  };

  const updateDay = (day, patch) => {
    setPreset("custom");
    const next = {
      ...schedule,
      [day]: { ...(schedule[day] || { open: true, from: bulkFrom, to: bulkTo, is24h: false }), ...patch },
    };
    applyAndEmit(next);
  };

  return (
    <div className="space-y-3 rounded-xl border border-slate-300 bg-white p-3.5">
      <div className="flex flex-wrap items-center gap-2">
        {[
          { id: "mon_sat", label: "Mon - Sat (Sun Closed)" },
          { id: "daily", label: "Daily (All 7 Days)" },
          { id: "mon_fri", label: "Mon - Fri (Weekdays)" },
          { id: "custom", label: "Custom" },
        ].map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => handlePresetClick(p.id)}
            className={`rounded-xl border px-3 py-1.5 text-[13px] font-semibold transition ${
              preset === p.id
                ? "border-slate-900 bg-slate-900 text-white"
                : "border-slate-300 bg-slate-50 text-slate-700 hover:bg-slate-100"
            }`}
          >
            {p.label}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 p-2.5">
        <span className="text-[13px] font-semibold text-slate-700">Default Timing:</span>
        <select
          value={bulkFrom}
          onChange={(e) => handleBulkTimeChange(e.target.value, bulkTo)}
          className="rounded-lg border border-slate-400 bg-white px-2.5 py-1.5 text-[13px] font-medium text-slate-900 focus:border-slate-700 focus:outline-none"
        >
          {TIME_SLOTS.map((slot) => (
            <option key={`bf_${slot}`} value={slot}>
              {slot}
            </option>
          ))}
        </select>
        <span className="text-[13px] text-slate-600">to</span>
        <select
          value={bulkTo}
          onChange={(e) => handleBulkTimeChange(bulkFrom, e.target.value)}
          className="rounded-lg border border-slate-400 bg-white px-2.5 py-1.5 text-[13px] font-medium text-slate-900 focus:border-slate-700 focus:outline-none"
        >
          {TIME_SLOTS.map((slot) => (
            <option key={`bt_${slot}`} value={slot}>
              {slot}
            </option>
          ))}
        </select>
      </div>

      <div className="divide-y divide-slate-200 rounded-xl border border-slate-200">
        {DAYS_OF_WEEK.map((day) => {
          const item = schedule[day] || { open: false, from: bulkFrom, to: bulkTo, is24h: false };
          return (
            <div key={day} className="px-3 py-2.5">
              {/* Row 1: Checkbox + Day + Open/Closed | 24 Hours */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={Boolean(item.open)}
                    onChange={() => updateDay(day, { open: !item.open })}
                    aria-label={`${day} open`}
                    className="h-4 w-4 cursor-pointer rounded border-slate-400 accent-slate-900"
                  />
                  <span className="w-9 text-[13px] font-bold text-slate-800">{day}</span>
                  <button
                    type="button"
                    onClick={() => updateDay(day, { open: !item.open })}
                    className={`rounded-lg border px-2.5 py-0.5 text-[12px] font-semibold transition ${
                      item.open
                        ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                        : "border-rose-300 bg-rose-50 text-rose-700"
                    }`}
                  >
                    {item.open ? "Open" : "Closed"}
                  </button>
                </div>

                {item.open ? (
                  <label className="inline-flex cursor-pointer items-center gap-1.5 text-[13px] font-medium text-slate-700">
                    <input
                      type="checkbox"
                      checked={Boolean(item.is24h)}
                      onChange={(e) => updateDay(day, { is24h: e.target.checked })}
                      className="h-4 w-4 rounded border-slate-400 accent-slate-900"
                    />
                    <span>24 Hours</span>
                  </label>
                ) : null}
              </div>

              {/* Row 2: Timing Dropdowns (clean symmetric row underneath) */}
              {item.open && !item.is24h ? (
                <div className="mt-2 grid grid-cols-[1fr_auto_1fr] items-center gap-2">
                  <select
                    value={item.from}
                    onChange={(e) => updateDay(day, { from: e.target.value })}
                    className="w-full rounded-lg border border-slate-400 bg-white px-2.5 py-1.5 text-[13px] text-slate-900 focus:border-slate-700 focus:outline-none"
                  >
                    {TIME_SLOTS.map((slot) => (
                      <option key={`${day}_f_${slot}`} value={slot}>
                        {slot}
                      </option>
                    ))}
                  </select>
                  <span className="text-[13px] font-medium text-slate-500">to</span>
                  <select
                    value={item.to}
                    onChange={(e) => updateDay(day, { to: e.target.value })}
                    className="w-full rounded-lg border border-slate-400 bg-white px-2.5 py-1.5 text-[13px] text-slate-900 focus:border-slate-700 focus:outline-none"
                  >
                    {TIME_SLOTS.map((slot) => (
                      <option key={`${day}_t_${slot}`} value={slot}>
                        {slot}
                      </option>
                    ))}
                  </select>
                </div>
              ) : null}
            </div>
          );
        })}
      </div>

      <div>
        <span className="mb-1 block text-[13px] font-semibold text-slate-600">Saved Summary</span>
        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="Mon-Sat: 10:00 AM - 07:00 PM | Sun: Closed"
          className={inputCls}
        />
      </div>
    </div>
  );
}

function normalizeLocationValue(raw) {
  const val = String(raw || "").trim();
  if (!val) return "";
  const coordMatch = val.match(/^(-?\d{1,2}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)$/);
  if (coordMatch) {
    return `https://www.google.com/maps?q=${coordMatch[1]},${coordMatch[2]}`;
  }
  return val;
}

export function LocationPickerInput({ value = "", onChange, placeholder = "https://maps.app.goo.gl/..." }) {
  const [locating, setLocating] = useState(false);
  const [locError, setLocError] = useState("");

  const handleUseCurrentLocation = () => {
    setLocError("");
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setLocError("Location is not supported in this browser. Please paste a Google Maps link.");
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude).toFixed(6);
        const lng = Number(pos.coords.longitude).toFixed(6);
        onChange(`https://www.google.com/maps?q=${lat},${lng}`);
        setLocating(false);
      },
      (err) => {
        setLocating(false);
        if (err?.code === 1) {
          setLocError("Location permission denied. Please allow location access or paste a Google Maps link.");
        } else if (err?.code === 3) {
          setLocError("Location request timed out. Please try again or paste a Google Maps link.");
        } else {
          setLocError("Could not detect current location. Please paste a Google Maps link.");
        }
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  };

  const trimmed = String(value || "").trim();
  const hasUrl = /^https?:\/\//i.test(trimmed);

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <input
          type="text"
          value={value}
          onChange={(e) => {
            setLocError("");
            onChange(e.target.value);
          }}
          onBlur={(e) => {
            const normalized = normalizeLocationValue(e.target.value);
            if (normalized !== e.target.value) onChange(normalized);
          }}
          placeholder={placeholder}
          className={`${inputCls} min-w-[200px] flex-1`}
        />
        <button
          type="button"
          onClick={handleUseCurrentLocation}
          disabled={locating}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-[13px] font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
        >
          {locating ? <Loader2 size={14} className="animate-spin" /> : <MapPin size={14} />}
          {locating ? "Getting Location…" : "Use Current Location"}
        </button>
        <a
          href={hasUrl ? trimmed : "https://www.google.com/maps"}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-[13px] font-semibold text-slate-700 hover:bg-slate-50"
        >
          <ExternalLink size={13} />
          {hasUrl ? "View on Map" : "Open Maps"}
        </a>
      </div>
      {locError ? (
        <p className="text-[12px] font-medium text-rose-600">{locError}</p>
      ) : null}
    </div>
  );
}
