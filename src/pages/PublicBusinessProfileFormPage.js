import React, { useEffect, useMemo, useState } from "react";
import { useParams } from "react-router-dom";
import { Building2, CheckCircle2, AlertCircle, Loader2, Save, KeyRound, Eye, EyeOff } from "lucide-react";
import SummaryApi from "../common";
import {
  normalizeBusinessProfileSections,
  inputCls,
  BusinessHoursPicker,
  LocationPickerInput,
  getFieldLabel,
} from "../components/admin/businessProfileSchema";
import { DOMAIN_PARTNERS, getSelectablePlatformSections } from "../components/admin/platformSchema";

export default function PublicBusinessProfileFormPage() {
  const { token } = useParams();
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState("");
  const [alreadySubmitted, setAlreadySubmitted] = useState(false);
  const [submittedSuccess, setSubmittedSuccess] = useState(false);
  const [submitStats, setSubmitStats] = useState(null);
  const [clientName, setClientName] = useState("");
  const [selectedFields, setSelectedFields] = useState([]);
  const [selectedPlatforms, setSelectedPlatforms] = useState([]);
  const [categoryOptions, setCategoryOptions] = useState([]);
  const [hostingOptions, setHostingOptions] = useState([]);
  const [domainPartnerOptions, setDomainPartnerOptions] = useState([]);
  const [fieldLabels, setFieldLabels] = useState({});
  const [platformFieldLabels, setPlatformFieldLabels] = useState({});
  const [sections, setSections] = useState(null);
  const [formValues, setFormValues] = useState({});
  const [platformValues, setPlatformValues] = useState({});
  const [visiblePasswords, setVisiblePasswords] = useState({});
  const [sameAsDomain, setSameAsDomain] = useState(false);
  const [customHostingMode, setCustomHostingMode] = useState(false);
  const [customCategoryMode, setCustomCategoryMode] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");

  useEffect(() => {
    let active = true;
    async function loadForm() {
      if (!token) {
        setErrorMsg("Invalid form link.");
        setLoading(false);
        return;
      }
      try {
        setLoading(true);
        setErrorMsg("");
        const res = await fetch(`${SummaryApi.publicBusinessProfileForm.url}/${encodeURIComponent(token)}`);
        const json = await res.json().catch(() => ({}));
        if (!res.ok || json.success === false) {
          throw new Error(json.message || "Form link is invalid or expired");
        }
        if (!active) return;
        const data = json.data || {};
        if (data.alreadySubmitted) {
          setAlreadySubmitted(true);
          return;
        }
        const cats = Array.isArray(data.categoryOptions) ? data.categoryOptions : [];
        const hOpts = Array.isArray(data.hostingOptions) ? data.hostingOptions : [];
        const initial = data.currentValues && typeof data.currentValues === "object" ? data.currentValues : {};
        const platformsList = Array.isArray(data.selectedPlatforms) ? data.selectedPlatforms : [];
        const initPlatformVals = {};
        platformsList.forEach((p) => {
          initPlatformVals[p.platformKey] =
            p.currentValues && typeof p.currentValues === "object" ? { ...p.currentValues } : {};
        });
        setClientName(data.clientName || "Client");
        setSelectedFields(Array.isArray(data.selectedFields) ? data.selectedFields : []);
        setSelectedPlatforms(platformsList);
        setCategoryOptions(cats);
        setHostingOptions(hOpts);
        setDomainPartnerOptions(Array.isArray(data.domainPartnerOptions) ? data.domainPartnerOptions : []);
        setFieldLabels(data.fieldLabels && typeof data.fieldLabels === "object" ? data.fieldLabels : {});
        setPlatformFieldLabels(
          data.platformFieldLabels && typeof data.platformFieldLabels === "object" ? data.platformFieldLabels : {}
        );
        setSections(Array.isArray(data.sections) ? data.sections : null);
        setFormValues(initial);
        setPlatformValues(initPlatformVals);
        if (initial.category && !cats.some((c) => c.toLowerCase() === String(initial.category).toLowerCase())) {
          setCustomCategoryMode(true);
        }
        const websiteInit = initPlatformVals.website_hosting || {};
        if (
          websiteInit["setup.hostingProvider"] &&
          !hOpts.some((h) => h.toLowerCase() === String(websiteInit["setup.hostingProvider"]).toLowerCase())
        ) {
          setCustomHostingMode(true);
        }
      } catch (err) {
        if (active) setErrorMsg(err.message || "Could not load form");
      } finally {
        if (active) setLoading(false);
      }
    }
    loadForm();
    return () => {
      active = false;
    };
  }, [token]);

  const visibleSections = useMemo(() => {
    const allowed = new Set(selectedFields);
    return normalizeBusinessProfileSections(sections, fieldLabels)
      .map((sec) => ({
        ...sec,
        fields: sec.fields.filter((f) => allowed.has(f.key)),
      }))
      .filter((sec) => sec.fields.length > 0);
  }, [selectedFields, sections, fieldLabels]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      setSubmitting(true);
      setSubmitError("");
      const res = await fetch(`${SummaryApi.publicBusinessProfileForm.url}/${encodeURIComponent(token)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ values: formValues, platformValues }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json.success === false) {
        throw new Error(json.message || "Could not save your details");
      }
      setSubmitStats(json.data || { allCompleted: true });
      setSubmittedSuccess(true);
    } catch (err) {
      setSubmitError(err.message || "Failed to save details");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
        <div className="flex items-center gap-2.5 rounded-2xl border border-slate-200 bg-white px-6 py-5 shadow-sm">
          <Loader2 size={20} className="animate-spin text-slate-700" />
          <span className="text-sm font-semibold text-slate-800">Loading your business form…</span>
        </div>
      </div>
    );
  }

  if (errorMsg) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
        <div className="w-full max-w-md rounded-2xl border border-rose-200 bg-white p-6 text-center shadow-sm">
          <AlertCircle size={36} className="mx-auto text-rose-500" />
          <h1 className="mt-3 text-lg font-bold text-slate-900">Link Unavailable</h1>
          <p className="mt-1.5 text-sm text-slate-600">{errorMsg}</p>
        </div>
      </div>
    );
  }

  if (submittedSuccess || alreadySubmitted) {
    const isFinal = alreadySubmitted || submitStats?.allCompleted !== false;
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
        <div className="w-full max-w-md rounded-2xl border border-emerald-200 bg-white p-7 text-center shadow-sm">
          <CheckCircle2 size={44} className="mx-auto text-emerald-600" />
          <h1 className="mt-3 text-xl font-bold text-slate-900">
            {alreadySubmitted
              ? "Already Submitted"
              : isFinal
                ? "Details Saved Successfully!"
                : "Progress Saved!"}
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            {alreadySubmitted
              ? "This business details form has already been completed and submitted."
              : isFinal
                ? "Thank you! All requested business details have been saved."
                : `${submitStats?.filledCount || 0} of ${submitStats?.totalCount || selectedFields.length} fields saved. You can fill the remaining ${submitStats?.pendingCount || 0} field(s) now or anytime using this same link.`}
          </p>
          {!alreadySubmitted && !isFinal ? (
            <button
              type="button"
              onClick={() => {
                setSubmittedSuccess(false);
                setSubmitStats(null);
              }}
              className="mt-5 inline-flex items-center justify-center rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800"
            >
              Fill Remaining Fields
            </button>
          ) : null}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-100 px-4 py-8">
      <div className="mx-auto max-w-2xl">
        <div className="overflow-hidden rounded-[1.5rem] border border-slate-300 bg-white shadow-lg">
          <div className="border-b border-slate-200 bg-slate-900 px-6 py-5 text-white">
            <div className="flex items-center gap-2.5">
              <Building2 size={20} className="text-emerald-400" />
              <h1 className="text-lg font-bold">Business Profile Details</h1>
            </div>
            <p className="mt-1 text-sm text-slate-300">
              Hi <span className="font-semibold text-white">{clientName}</span>, please fill and save your details below.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5 p-6">
            {submitError ? (
              <div className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800">
                {submitError}
              </div>
            ) : null}

            {visibleSections.map((sec) => (
              <div key={sec.id} className="rounded-xl border border-slate-200 bg-slate-50/60 p-4">
                <h2 className="mb-3 text-sm font-bold text-slate-800">{sec.title}</h2>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {sec.fields.map((field) => (
                    <div key={field.key} className={field.wide ? "sm:col-span-2" : ""}>
                      <label className="mb-1 block text-[13px] font-semibold text-slate-800">
                        {field.label || getFieldLabel(field, fieldLabels)}
                      </label>

                      {field.type === "businessHours" ? (
                        <BusinessHoursPicker
                          value={formValues[field.key] || ""}
                          onChange={(val) => setFormValues((p) => ({ ...p, [field.key]: val }))}
                        />
                      ) : field.type === "dbOption" ? (
                        <div className="space-y-2">
                          <select
                            value={customCategoryMode ? "__other__" : formValues[field.key] || ""}
                            onChange={(e) => {
                              const val = e.target.value;
                              if (val === "__other__") {
                                setCustomCategoryMode(true);
                                setFormValues((p) => ({ ...p, [field.key]: "" }));
                              } else {
                                setCustomCategoryMode(false);
                                setFormValues((p) => ({ ...p, [field.key]: val }));
                              }
                            }}
                            className={inputCls}
                          >
                            <option value="">{field.placeholder || "Select One"}</option>
                            {categoryOptions.map((opt) => (
                              <option key={opt} value={opt}>
                                {opt}
                              </option>
                            ))}
                            <option value="__other__">Other (Type manually)</option>
                          </select>
                          {customCategoryMode ? (
                            <input
                              type="text"
                              value={formValues[field.key] || ""}
                              onChange={(e) => setFormValues((p) => ({ ...p, [field.key]: e.target.value }))}
                              placeholder="Enter your business category"
                              className={inputCls}
                            />
                          ) : null}
                        </div>
                      ) : field.type === "date" ? (
                        <input
                          type="date"
                          value={formValues[field.key] || ""}
                          onChange={(e) => setFormValues((p) => ({ ...p, [field.key]: e.target.value }))}
                          className={inputCls}
                        />
                      ) : field.type === "location" ? (
                        <LocationPickerInput
                          value={formValues[field.key] || ""}
                          onChange={(val) => setFormValues((p) => ({ ...p, [field.key]: val }))}
                          placeholder={field.placeholder}
                        />
                      ) : field.type === "number" ? (
                        <input
                          type="number"
                          value={formValues[field.key] || ""}
                          onChange={(e) => setFormValues((p) => ({ ...p, [field.key]: e.target.value }))}
                          placeholder={field.placeholder || "Enter number"}
                          className={inputCls}
                        />
                      ) : field.multiline || field.type === "textarea" ? (
                        <textarea
                          rows={3}
                          value={formValues[field.key] || ""}
                          onChange={(e) => setFormValues((p) => ({ ...p, [field.key]: e.target.value }))}
                          placeholder={field.placeholder}
                          className={inputCls}
                        />
                      ) : (
                        <input
                          type="text"
                          value={formValues[field.key] || ""}
                          onChange={(e) => setFormValues((p) => ({ ...p, [field.key]: e.target.value }))}
                          placeholder={field.placeholder}
                          className={inputCls}
                        />
                      )}
                    </div>
                  ))}
                </div>
              </div>
            ))}

            {selectedPlatforms.map((plat) => {
              const pVals = platformValues[plat.platformKey] || {};
              const ctx = plat.prefillContext || {};
              const allowedSet = new Set(plat.selectedFields || []);
              const effectiveSetup = { ...ctx };
              Object.entries(pVals).forEach(([k, v]) => {
                if (k.startsWith("setup.")) effectiveSetup[k.slice(6)] = v;
              });
              const pSections = getSelectablePlatformSections({
                platformKey: plat.platformKey,
                customName: plat.platformName,
                setupDraft: effectiveSetup,
                platformFieldLabels,
              })
                .map((s) => ({
                  ...s,
                  fields: s.fields.filter((f) => allowedSet.has(f.key)),
                }))
                .filter((s) => s.fields.length > 0);

              if (pSections.length === 0) return null;
              const hasBothDomainAndHosting =
                plat.platformKey === "website_hosting" &&
                pSections.some((s) => s.id === "domain") &&
                pSections.some((s) => s.id === "hosting");

              const updatePlatField = (fk, val) =>
                setPlatformValues((prev) => ({
                  ...prev,
                  [plat.platformKey]: { ...(prev[plat.platformKey] || {}), [fk]: val },
                }));

              return (
                <div key={plat.platformKey} className="space-y-3 rounded-xl border border-indigo-200 bg-indigo-50/40 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-indigo-200/70 pb-2">
                    <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                      <KeyRound size={15} className="text-indigo-600" />
                      {plat.platformName}
                    </h2>
                    {plat.platformKey === "website_hosting" && (ctx.domainPartner || ctx.hostingProvider) ? (
                      <div className="flex flex-wrap gap-1.5">
                        {ctx.domainPartner ? (
                          <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-semibold text-slate-700 border border-slate-200">
                            Domain: {ctx.domainPartner}
                          </span>
                        ) : null}
                        {ctx.hostingProvider ? (
                          <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-semibold text-slate-700 border border-slate-200">
                            Hosting: {ctx.hostingProvider}
                          </span>
                        ) : null}
                      </div>
                    ) : null}
                  </div>

                  {pSections.map((subSec) => (
                    <div key={subSec.id} className="rounded-xl border border-slate-200 bg-white p-3.5">
                      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[13px] font-bold text-slate-800">{subSec.title}</span>
                        {hasBothDomainAndHosting && subSec.id === "hosting" ? (
                          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-[12px] font-semibold text-indigo-900">
                            <input
                              type="checkbox"
                              checked={sameAsDomain}
                              onChange={(e) => {
                                const checked = e.target.checked;
                                setSameAsDomain(checked);
                                if (checked) {
                                  const dEmail = pVals["setup.domainEmail"] || "";
                                  const dUser = pVals["cred.username"] || dEmail;
                                  const dPass = pVals["cred.password"] || "";
                                  const dPartner = pVals["setup.domainPartnerChoice"] || ctx.domainPartner || "";
                                  setPlatformValues((prev) => ({
                                    ...prev,
                                    [plat.platformKey]: {
                                      ...(prev[plat.platformKey] || {}),
                                      ...(dEmail ? { "setup.hostingEmail": dEmail } : {}),
                                      ...(dUser ? { "setup.hostingUsername": dUser } : {}),
                                      ...(dPass ? { "setup.hostingPassword": dPass } : {}),
                                      ...(!pVals["setup.hostingProvider"] && dPartner
                                        ? { "setup.hostingProvider": dPartner }
                                        : {}),
                                    },
                                  }));
                                }
                              }}
                              className="h-3.5 w-3.5 rounded border-indigo-400 accent-indigo-700"
                            />
                            Same as Domain credentials
                          </label>
                        ) : null}
                      </div>

                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        {subSec.fields.map((field) => {
                          const passKey = `${plat.platformKey}:${field.key}`;
                          const showPass = Boolean(visiblePasswords[passKey]);
                          const hasSavedPass =
                            (field.key === "cred.password" && plat.passwordFlags?.hasPassword) ||
                            (field.key === "setup.hostingPassword" && plat.passwordFlags?.hasHostingPassword);

                          return (
                            <div key={field.key} className={field.wide ? "sm:col-span-2" : ""}>
                              <label className="mb-1 block text-[13px] font-semibold text-slate-800">
                                {field.label}
                              </label>
                              {field.type === "domainPartner" ? (
                                <div className="space-y-2">
                                  <select
                                    value={pVals[field.key] || ""}
                                    onChange={(e) => {
                                      const val = e.target.value;
                                      const meta = DOMAIN_PARTNERS.find((d) => d.name === val);
                                      setPlatformValues((prev) => ({
                                        ...prev,
                                        [plat.platformKey]: {
                                          ...(prev[plat.platformKey] || {}),
                                          [field.key]: val,
                                          ...(meta?.loginUrl && !pVals["cred.loginUrl"]
                                            ? { "cred.loginUrl": meta.loginUrl }
                                            : {}),
                                        },
                                      }));
                                    }}
                                    className={inputCls}
                                  >
                                    <option value="">Select Domain Partner</option>
                                    {domainPartnerOptions.map((opt) => (
                                      <option key={opt} value={opt}>
                                        {opt}
                                      </option>
                                    ))}
                                    <option value="Other">Other</option>
                                  </select>
                                  {pVals[field.key] === "Other" ? (
                                    <input
                                      type="text"
                                      value={pVals["setup.domainPartnerCustom"] || ""}
                                      onChange={(e) => updatePlatField("setup.domainPartnerCustom", e.target.value)}
                                      placeholder="Enter domain partner name"
                                      className={inputCls}
                                    />
                                  ) : null}
                                </div>
                              ) : field.type === "hostingProvider" ? (
                                <div className="space-y-2">
                                  <select
                                    value={customHostingMode ? "__other__" : pVals[field.key] || ""}
                                    onChange={(e) => {
                                      const val = e.target.value;
                                      if (val === "__other__") {
                                        setCustomHostingMode(true);
                                        updatePlatField(field.key, "");
                                      } else {
                                        setCustomHostingMode(false);
                                        updatePlatField(field.key, val);
                                      }
                                    }}
                                    className={inputCls}
                                  >
                                    <option value="">Select Hosting Provider</option>
                                    {hostingOptions.map((opt) => (
                                      <option key={opt} value={opt}>
                                        {opt}
                                      </option>
                                    ))}
                                    <option value="__other__">Other (Type manually)</option>
                                  </select>
                                  {customHostingMode ? (
                                    <input
                                      type="text"
                                      value={pVals[field.key] || ""}
                                      onChange={(e) => updatePlatField(field.key, e.target.value)}
                                      placeholder="Enter hosting provider name"
                                      className={inputCls}
                                    />
                                  ) : null}
                                </div>
                              ) : field.type === "password" ? (
                                <div className="relative">
                                  <input
                                    type="text"
                                    autoComplete="off"
                                    data-lpignore="true"
                                    style={!showPass ? { WebkitTextSecurity: "disc" } : undefined}
                                    value={pVals[field.key] || ""}
                                    onChange={(e) => updatePlatField(field.key, e.target.value)}
                                    placeholder={hasSavedPass ? "Saved (enter new to update)" : field.placeholder}
                                    className={`${inputCls} pr-9`}
                                  />
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setVisiblePasswords((p) => ({ ...p, [passKey]: !p[passKey] }))
                                    }
                                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-800"
                                  >
                                    {showPass ? <EyeOff size={15} /> : <Eye size={15} />}
                                  </button>
                                </div>
                              ) : field.multiline ? (
                                <textarea
                                  rows={3}
                                  maxLength={field.maxLength}
                                  value={pVals[field.key] || ""}
                                  onChange={(e) => updatePlatField(field.key, e.target.value)}
                                  placeholder={field.placeholder}
                                  className={inputCls}
                                />
                              ) : (
                                <input
                                  type="text"
                                  maxLength={field.maxLength}
                                  value={pVals[field.key] || ""}
                                  onChange={(e) => updatePlatField(field.key, e.target.value)}
                                  placeholder={field.placeholder}
                                  className={inputCls}
                                />
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              );
            })}

            <div className="flex justify-end border-t border-slate-200 pt-4">
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60 sm:w-auto"
              >
                {submitting ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
                {submitting ? "Saving…" : "Save Business Details"}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
