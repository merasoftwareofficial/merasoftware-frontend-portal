import React, { useMemo } from "react";
import IstDateTimePicker from "../IstDateTimePicker";
import { todayIstYmd, fromIstParts, INDIA_TIME_ZONE } from "../../helpers/istDateTime";

const addIstDays = (ymd, days) => {
  const base = fromIstParts(ymd, "12:00");
  if (!base) return ymd;
  return todayIstYmd(new Date(base.getTime() + days * 86400000));
};

const formatPreviewSlot = (date) => new Intl.DateTimeFormat("en-IN", {
  timeZone: INDIA_TIME_ZONE,
  day: "2-digit",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  hour12: true,
}).format(date);

export const computeFollowUpPreview = ({ everyDays = 1, sendTime = "16:00", limitMode = "until_stopped", endDate = "" } = {}, now = new Date()) => {
  const safeDays = Math.max(1, Math.min(90, Number(everyDays) || 1));
  const safeTime = /^\d{2}:\d{2}$/.test(String(sendTime || "").trim()) ? String(sendTime).trim() : "16:00";
  const today = todayIstYmd(now);
  const todaySlot = fromIstParts(today, safeTime);
  const firstDue = (todaySlot && todaySlot.getTime() > now.getTime() + 60_000)
    ? todaySlot
    : fromIstParts(addIstDays(today, 1), safeTime);

  if (!firstDue) return { valid: false, message: "Choose a valid send time (IST)." };
  if (limitMode !== "limited") {
    return { valid: true, summary: `First: ${formatPreviewSlot(firstDue)} IST · Every ${safeDays}d until stopped` };
  }
  const endDue = fromIstParts(endDate, safeTime);
  if (!endDue) return { valid: false, message: "Please select an end date & time (IST)." };
  if (endDue.getTime() < firstDue.getTime()) {
    return { valid: false, message: "End date & time must be on or after the first send." };
  }

  let count = 1;
  let cursor = firstDue;
  let cursorYmd = todayIstYmd(cursor);
  while (cursor.getTime() < endDue.getTime() && count < 120) {
    const nextYmd = addIstDays(cursorYmd, safeDays);
    const nextSlot = fromIstParts(nextYmd, safeTime);
    if (!nextSlot) break;
    if (nextSlot.getTime() > endDue.getTime()) {
      cursor = endDue;
      count += 1;
      break;
    }
    cursor = nextSlot;
    cursorYmd = nextYmd;
    count += 1;
  }
  return {
    valid: true,
    summary: `First: ${formatPreviewSlot(firstDue)} · Last: ${formatPreviewSlot(cursor)} · Total: ${count} ${count === 1 ? "send" : "sends"}`,
  };
};

export const validateFollowUpState = (state = {}) => {
  if (state.mode === "repeat") {
    if (state.limitMode === "limited") {
      const preview = computeFollowUpPreview(state);
      if (!preview.valid) return preview.message;
    }
    return "";
  }
  if (state.scheduleLater && (!state.scheduledDate || !state.scheduledTime)) {
    return "Please select a schedule date and time";
  }
  return "";
};

export const buildFollowUpPayload = ({ state = {}, channel, subject, text, leadId, clientId, orderId, customValues }) => {
  const isRepeat = state.mode === "repeat";
  const isScheduledOnce = !isRepeat && Boolean(state.scheduleLater);
  const effectiveOrderId = orderId || state.orderId || undefined;
  return {
    ...(leadId ? { leadId } : {}),
    ...(clientId ? { clientId } : {}),
    ...(effectiveOrderId ? { orderId: effectiveOrderId } : {}),
    ...(customValues && Object.keys(customValues).length ? { customValues } : {}),
    channel,
    subject,
    text,
    mode: isScheduledOnce ? "scheduled" : isRepeat ? "repeat" : "once",
    ...(isScheduledOnce ? {
      scheduledDate: state.scheduledDate,
      scheduledTime: state.scheduledTime,
    } : isRepeat ? {
      everyDays: state.everyDays,
      sendTime: state.sendTime,
      limitMode: state.limitMode,
      ...(state.limitMode === "limited" ? { endDate: state.endDate } : {}),
      stopOn: state.stopOn,
    } : {
      everyDays: 1,
      sendTime: state.sendTime,
      limitMode: "limited",
      maxTimes: 1,
      stopOn: [],
    }),
    includeStopFooter: state.includeStopFooter,
  };
};

export const FOLLOW_UP_STOP_OPTIONS = [
  { key: "payment.received", label: "Payment received" },
  { key: "order.upi_pending", label: "UPI submitted" },
  { key: "project.completed", label: "Project completed" },
  { key: "project.cancelled", label: "Project cancelled" },
  { key: "client.account_created", label: "Client account created" },
  { key: "whatsapp.reply", label: "WhatsApp reply / Stop keyword" },
];

export const DEFAULT_FOLLOW_UP_STATE = {
  orderId: "",
  mode: "once",
  scheduleLater: false,
  scheduledDate: "",
  scheduledTime: "16:00",
  everyDays: 1,
  sendTime: "16:00",
  limitMode: "until_stopped",
  endDate: "",
  stopOn: ["payment.received", "whatsapp.reply"],
  includeStopFooter: false,
};

export default function AdminFollowUpControls({
  value = DEFAULT_FOLLOW_UP_STATE,
  onChange,
  orders = [],
  activeRule = null,
  onStopActive,
  stopFooterPreview = "",
  onEditStopFooter = null,
}) {
  const preview = useMemo(
    () => (value.mode === "repeat" ? computeFollowUpPreview(value) : null),
    [value],
  );

  const update = (patch) => onChange({ ...value, ...patch });

  const toggleStopCondition = (key) => {
    const curr = Array.isArray(value.stopOn) ? value.stopOn : [];
    const next = curr.includes(key) ? curr.filter((k) => k !== key) : [...curr, key];
    update({ stopOn: next });
  };

  return (
    <div className="space-y-3 rounded-2xl border border-[var(--glass-border)] bg-[var(--glass-bg-subtle)] p-3">
      {activeRule ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--badge-pending-border)] bg-[var(--badge-pending-bg)] px-3 py-2 text-xs text-[var(--badge-pending-fg)]">
          <div>
            <span className="font-bold">Active Follow-up Running:</span>{" "}
            <span>{activeRule.summary}</span>
          </div>
          {onStopActive ? (
            <button
              type="button"
              onClick={onStopActive}
              className="rounded-lg border border-[var(--badge-pending-border)] bg-[var(--glass-bg)] px-2.5 py-1 font-semibold text-[var(--badge-pending-fg)] hover:bg-[var(--glass-bg-hover)]"
            >
              Stop
            </button>
          ) : null}
        </div>
      ) : null}

      {orders.length > 0 ? (
        <div>
          <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
            Link Project / Order (optional)
          </label>
          <select
            value={value.orderId || ""}
            onChange={(e) => update({ orderId: e.target.value })}
            className="w-full rounded-xl border border-[var(--glass-border)] bg-[var(--glass-bg)] px-3 py-2 text-xs text-[var(--text-primary)] focus:border-[var(--glass-border-strong)] focus:outline-none"
          >
            <option value="">General (no specific project)</option>
            {orders.map((o) => (
              <option key={o._id || o.id} value={o._id || o.id}>
                {o.displayName || o.title || o.sale?.title || o.startingNodeTitle || "Project"}
              </option>
            ))}
          </select>
        </div>
      ) : null}

      <div>
        <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
          Send Schedule
        </label>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => update({ mode: "once" })}
            className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
              value.mode !== "repeat"
                ? "border-transparent bg-[var(--nav-active-bg)] text-[var(--nav-active-fg)]"
                : "border-[var(--glass-border)] bg-[var(--glass-bg)] text-[var(--text-secondary)] hover:bg-[var(--glass-bg-hover)]"
            }`}
          >
            One-time
          </button>
          <button
            type="button"
            onClick={() => update({ mode: "repeat" })}
            className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
              value.mode === "repeat"
                ? "border-transparent bg-[var(--nav-active-bg)] text-[var(--nav-active-fg)]"
                : "border-[var(--glass-border)] bg-[var(--glass-bg)] text-[var(--text-secondary)] hover:bg-[var(--glass-bg-hover)]"
            }`}
          >
            Repeat Follow-up
          </button>
        </div>
      </div>

      {value.mode !== "repeat" ? (
        <div className="space-y-2.5 border-t border-[var(--glass-border)] pt-2.5">
          <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
            <input
              type="checkbox"
              checked={Boolean(value.scheduleLater)}
              onChange={(e) => {
                const checked = e.target.checked;
                update({
                  scheduleLater: checked,
                  ...(checked && !value.scheduledDate ? { scheduledDate: todayIstYmd() } : {}),
                });
              }}
              className="rounded border-[var(--glass-border-strong)] text-accent-text focus:ring-[var(--nav-active-bg)]"
            />
            <span>Schedule for later (Date &amp; Time)</span>
          </label>
          {value.scheduleLater ? (
            <IstDateTimePicker
              date={value.scheduledDate || ""}
              time={value.scheduledTime || "16:00"}
              defaultTime="16:00"
              minDate="today"
              theme="glass"
              compact
              showLabels
              timeLabel="Send time (IST)"
              onChange={({ date, time }) => update({ scheduledDate: date, scheduledTime: time })}
            />
          ) : null}
        </div>
      ) : null}

      {value.mode === "repeat" ? (
        <div className="space-y-3 border-t border-[var(--glass-border)] pt-2.5">
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-[var(--text-secondary)]">
                Repeat every (days)
              </label>
              <input
                type="number"
                min={1}
                max={90}
                value={value.everyDays || 1}
                onChange={(e) => update({ everyDays: Math.max(1, Number(e.target.value) || 1) })}
                className="w-full rounded-xl border border-[var(--glass-border)] bg-[var(--glass-bg)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] focus:border-[var(--glass-border-strong)] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-[var(--text-secondary)]">
                Repeat limit
              </label>
              <select
                value={value.limitMode || "until_stopped"}
                onChange={(e) => {
                  const nextMode = e.target.value;
                  update({
                    limitMode: nextMode,
                    ...(nextMode === "limited" && !value.endDate ? { endDate: addIstDays(todayIstYmd(), 3) } : {}),
                  });
                }}
                className="w-full rounded-xl border border-[var(--glass-border)] bg-[var(--glass-bg)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] focus:border-[var(--glass-border-strong)] focus:outline-none"
              >
                <option value="until_stopped">Until stopped</option>
                <option value="limited">Limited sends</option>
              </select>
            </div>
          </div>

          {value.limitMode === "limited" ? (
            <IstDateTimePicker
              date={value.endDate || ""}
              time={value.sendTime || "16:00"}
              defaultTime="16:00"
              minDate="today"
              theme="glass"
              compact
              showLabels
              dateLabel="End date"
              timeLabel="Send time (IST)"
              onChange={({ date, time }) => update({
                endDate: date,
                ...(time ? { sendTime: time } : {}),
              })}
            />
          ) : (
            <IstDateTimePicker
              mode="time"
              time={value.sendTime || "16:00"}
              defaultTime="16:00"
              theme="glass"
              compact
              showLabels
              timeLabel="Send time (IST)"
              onChange={({ time }) => update({ sendTime: time })}
            />
          )}

          {preview ? (
            <p className={`text-[11px] font-medium ${preview.valid ? "text-[var(--text-secondary)]" : "text-[var(--badge-pending-fg)]"}`}>
              {preview.valid ? preview.summary : preview.message}
            </p>
          ) : null}

          <div>
            <label className="mb-1 block text-[11px] font-semibold text-[var(--text-secondary)]">
              Auto-stop when
            </label>
            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              {FOLLOW_UP_STOP_OPTIONS.map((opt) => {
                const checked = (value.stopOn || []).includes(opt.key);
                return (
                  <label
                    key={opt.key}
                    className="flex cursor-pointer items-center gap-2 rounded-lg border border-[var(--glass-border)] bg-[var(--glass-bg)] px-2.5 py-1.5 text-[11px] font-medium text-[var(--text-primary)] hover:bg-[var(--glass-bg-hover)]"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleStopCondition(opt.key)}
                      className="rounded border-[var(--glass-border-strong)] text-accent-text focus:ring-[var(--nav-active-bg)]"
                    />
                    <span>{opt.label}</span>
                  </label>
                );
              })}
            </div>
          </div>
        </div>
      ) : null}

      <div className="space-y-1.5 border-t border-[var(--glass-border)] pt-2">
        <div className="flex items-center justify-between gap-2">
          <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-[var(--text-primary)]">
            <input
              type="checkbox"
              checked={Boolean(value.includeStopFooter)}
              onChange={(e) => update({ includeStopFooter: e.target.checked })}
              className="rounded border-[var(--glass-border-strong)] text-accent-text focus:ring-[var(--nav-active-bg)]"
            />
            <span>Include stop / unsubscribe instruction footer</span>
          </label>
          {onEditStopFooter ? (
            <button
              type="button"
              onClick={onEditStopFooter}
              className="shrink-0 rounded-lg border border-[var(--glass-border)] bg-[var(--glass-bg)] px-2.5 py-1 text-xs font-semibold text-[var(--text-primary)] transition hover:bg-[var(--glass-bg-hover)]"
            >
              Edit
            </button>
          ) : null}
        </div>
        {Boolean(value.includeStopFooter) && stopFooterPreview ? (
          <p className="rounded-xl border border-[var(--glass-border)] bg-[var(--glass-bg)] px-2.5 py-1.5 text-xs text-[var(--text-secondary)]">
            <span className="font-semibold text-[var(--text-primary)]">Stop footer:</span>{" "}
            {stopFooterPreview}
          </p>
        ) : null}
      </div>
    </div>
  );
}
