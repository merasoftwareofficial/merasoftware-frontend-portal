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
  everyDays: 1,
  sendTime: "16:00",
  limitMode: "until_stopped",
  maxTimes: 5,
  stopOn: ["payment.received", "whatsapp.reply"],
  includeStopFooter: false,
};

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
    <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-3">
      {activeRule ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900">
          <div>
            <span className="font-bold">Active Follow-up Running:</span>{" "}
            <span>{activeRule.summary}</span>
          </div>
          {onStopActive ? (
            <button
              type="button"
              onClick={onStopActive}
              className="rounded-lg border border-amber-400 bg-white px-2.5 py-1 font-semibold text-amber-900 hover:bg-amber-100"
            >
              Stop
            </button>
          ) : null}
        </div>
      ) : null}

      {orders.length > 0 ? (
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-600">
            Link Project / Order (optional)
          </label>
          <select
            value={value.orderId || ""}
            onChange={(e) => update({ orderId: e.target.value })}
            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 focus:border-slate-400 focus:outline-none"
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
        <label className="mb-1 block text-xs font-semibold text-slate-600">
          Send Schedule
        </label>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => update({ mode: "once" })}
            className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
              value.mode !== "repeat"
                ? "border-slate-900 bg-slate-900 text-white"
                : "border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
            }`}
          >
            One-time (Send now)
          </button>
          <button
            type="button"
            onClick={() => update({ mode: "repeat" })}
            className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
              value.mode === "repeat"
                ? "border-slate-900 bg-slate-900 text-white"
                : "border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
            }`}
          >
            Repeat Follow-up
          </button>
        </div>
      </div>

      {value.mode === "repeat" ? (
        <div className="space-y-3 border-t border-slate-200 pt-2.5">
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                Repeat every (days)
              </label>
              <input
                type="number"
                min={1}
                max={90}
                value={value.everyDays || 1}
                onChange={(e) => update({ everyDays: Math.max(1, Number(e.target.value) || 1) })}
                className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:border-slate-400 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                Send time (IST)
              </label>
              <input
                type="time"
                value={value.sendTime || "16:00"}
                onChange={(e) => update({ sendTime: e.target.value })}
                className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:border-slate-400 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                Repeat limit
              </label>
              <select
                value={value.limitMode || "until_stopped"}
                onChange={(e) => update({ limitMode: e.target.value })}
                className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:border-slate-400 focus:outline-none"
              >
                <option value="until_stopped">Until stopped</option>
                <option value="limited">Limited sends</option>
              </select>
            </div>
            {value.limitMode === "limited" ? (
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                  Max sends
                </label>
                <input
                  type="number"
                  min={1}
                  max={60}
                  value={value.maxTimes || 5}
                  onChange={(e) => update({ maxTimes: Math.max(1, Number(e.target.value) || 1) })}
                  className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:border-slate-400 focus:outline-none"
                />
              </div>
            ) : null}
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-600">
              Auto-stop when
            </label>
            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              {FOLLOW_UP_STOP_OPTIONS.map((opt) => {
                const checked = (value.stopOn || []).includes(opt.key);
                return (
                  <label
                    key={opt.key}
                    className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleStopCondition(opt.key)}
                      className="rounded border-slate-300 text-slate-900 focus:ring-slate-400"
                    />
                    <span>{opt.label}</span>
                  </label>
                );
              })}
            </div>
          </div>
        </div>
      ) : null}

      <label className="flex cursor-pointer items-center gap-2 border-t border-slate-200 pt-2 text-xs font-medium text-slate-700">
        <input
          type="checkbox"
          checked={Boolean(value.includeStopFooter)}
          onChange={(e) => update({ includeStopFooter: e.target.checked })}
          className="rounded border-slate-300 text-slate-900 focus:ring-slate-400"
        />
        <span>Include stop / unsubscribe instruction footer</span>
      </label>
    </div>
  );
}
