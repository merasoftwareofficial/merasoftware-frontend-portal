import React from "react";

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
  maxTimes: 5,
  stopOn: ["payment.received", "whatsapp.reply"],
  includeStopFooter: false,
};

function todayIstYmd() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
}

export default function AdminFollowUpControls({
  value = DEFAULT_FOLLOW_UP_STATE,
  onChange,
  orders = [],
  activeRule = null,
  onStopActive,
}) {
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
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[var(--text-secondary)]">
                  Date
                </label>
                <input
                  type="date"
                  min={todayIstYmd()}
                  value={value.scheduledDate || ""}
                  onChange={(e) => update({ scheduledDate: e.target.value })}
                  className="w-full rounded-xl border border-[var(--glass-border)] bg-[var(--glass-bg)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] focus:border-[var(--glass-border-strong)] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[var(--text-secondary)]">
                  Send time (IST)
                </label>
                <input
                  type="time"
                  value={value.scheduledTime || "16:00"}
                  onChange={(e) => update({ scheduledTime: e.target.value })}
                  className="w-full rounded-xl border border-[var(--glass-border)] bg-[var(--glass-bg)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] focus:border-[var(--glass-border-strong)] focus:outline-none"
                />
              </div>
            </div>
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
                Send time (IST)
              </label>
              <input
                type="time"
                value={value.sendTime || "16:00"}
                onChange={(e) => update({ sendTime: e.target.value })}
                className="w-full rounded-xl border border-[var(--glass-border)] bg-[var(--glass-bg)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] focus:border-[var(--glass-border-strong)] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-[var(--text-secondary)]">
                Repeat limit
              </label>
              <select
                value={value.limitMode || "until_stopped"}
                onChange={(e) => update({ limitMode: e.target.value })}
                className="w-full rounded-xl border border-[var(--glass-border)] bg-[var(--glass-bg)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] focus:border-[var(--glass-border-strong)] focus:outline-none"
              >
                <option value="until_stopped">Until stopped</option>
                <option value="limited">Limited sends</option>
              </select>
            </div>
            {value.limitMode === "limited" ? (
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[var(--text-secondary)]">
                  Max sends
                </label>
                <input
                  type="number"
                  min={1}
                  max={60}
                  value={value.maxTimes || 5}
                  onChange={(e) => update({ maxTimes: Math.max(1, Number(e.target.value) || 1) })}
                  className="w-full rounded-xl border border-[var(--glass-border)] bg-[var(--glass-bg)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] focus:border-[var(--glass-border-strong)] focus:outline-none"
                />
              </div>
            ) : null}
          </div>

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

      <label className="flex cursor-pointer items-center gap-2 border-t border-[var(--glass-border)] pt-2 text-xs font-medium text-[var(--text-primary)]">
        <input
          type="checkbox"
          checked={Boolean(value.includeStopFooter)}
          onChange={(e) => update({ includeStopFooter: e.target.checked })}
          className="rounded border-[var(--glass-border-strong)] text-accent-text focus:ring-[var(--nav-active-bg)]"
        />
        <span>Include stop / unsubscribe instruction footer</span>
      </label>
    </div>
  );
}
