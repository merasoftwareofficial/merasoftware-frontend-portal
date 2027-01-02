import React, { useEffect, useState } from "react";
import { toast } from "sonner";
import { QRCodeSVG } from "qrcode.react";
import { Check, Copy, MessageCircle, Phone, QrCode, Smartphone } from "lucide-react";
import GlassButton from "../GlassButton";
import Modal from "../Modal";
import { whatsappChatHref } from "../../helpers/whatsappChat";

export const isMobileBrowser = () => {
  if (typeof window === "undefined") return false;
  return window.matchMedia?.("(pointer: coarse)")?.matches || /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || "");
};

export const toTelHref = (rawPhone) => {
  const cleaned = String(rawPhone || "").replace(/[^\d+]/g, "");
  return /\d{7,}/.test(cleaned) ? `tel:${cleaned}` : "";
};

/**
 * Shared SSOT call-helper panel used by both Calling Sheet and Lead Detail.
 */
export function CallNumberHelper({
  phone,
  altPhone = "",
  defaultShowQr = false,
  onSendToPhone = null,
  sendingToPhone = false,
  showWhatsapp = true,
}) {
  const [showQr, setShowQr] = useState(defaultShowQr);
  const [copiedPhone, setCopiedPhone] = useState(false);

  useEffect(() => {
    setShowQr(defaultShowQr);
    setCopiedPhone(false);
  }, [phone, defaultShowQr]);

  const telHref = toTelHref(phone);
  const waHref = showWhatsapp ? whatsappChatHref(phone) : null;
  if (!telHref) return null;

  const handleCopyPhone = async () => {
    try {
      await navigator.clipboard.writeText(phone);
      setCopiedPhone(true);
      toast.success("Number copied");
      setTimeout(() => setCopiedPhone(false), 2000);
    } catch {
      toast.error("Could not copy number");
    }
  };

  const mobile = isMobileBrowser();
  const useSendToPhone = !mobile && typeof onSendToPhone === "function";

  return (
    <div className="rounded-2xl border border-[var(--glass-border-strong)] bg-[var(--glass-bg-subtle)] p-3.5">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">Call This Number Using</p>
        <p className="text-sm font-bold text-[var(--text-primary)]">
          {phone}
          {altPhone ? <span className="ml-2 text-xs font-normal text-[var(--text-secondary)]">Alt: {altPhone}</span> : null}
        </p>
      </div>
      <div className={`mt-2.5 grid w-full grid-cols-2 gap-1.5 ${waHref ? "sm:grid-cols-4" : "sm:grid-cols-3"}`}>
        {useSendToPhone ? (
          <GlassButton
            size="sm"
            onClick={onSendToPhone}
            disabled={sendingToPhone}
            className="w-full min-w-0 justify-center !rounded-xl !px-2.5 !py-2 !text-xs sm:!px-2 sm:!py-1.5"
          >
            <Smartphone size={13} className="shrink-0" />
            <span className="truncate">{sendingToPhone ? "Sending..." : "Call"}</span>
          </GlassButton>
        ) : (
          <a
            href={telHref}
            className="inline-flex w-full min-w-0 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-2.5 py-2 text-xs font-semibold text-white transition hover:bg-emerald-700 sm:px-2 sm:!py-1.5"
          >
            <Phone size={13} className="shrink-0" />
            <span className="truncate">Dial Now</span>
          </a>
        )}
        <GlassButton
          size="sm"
          onClick={() => setShowQr((v) => !v)}
          className="w-full min-w-0 justify-center !rounded-xl !px-2.5 !py-2 !text-xs sm:!px-2 sm:!py-1.5"
        >
          <QrCode size={13} className="shrink-0" />
          <span className="truncate">QR</span>
        </GlassButton>
        <GlassButton
          size="sm"
          onClick={() => void handleCopyPhone()}
          className="w-full min-w-0 justify-center !rounded-xl !px-2.5 !py-2 !text-xs sm:!px-2 sm:!py-1.5"
        >
          {copiedPhone ? <Check size={13} className="shrink-0" /> : <Copy size={13} className="shrink-0" />}
          <span className="truncate">{copiedPhone ? "Copied" : "Copy"}</span>
        </GlassButton>
        {waHref ? (
          <a
            href={waHref}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex w-full min-w-0 items-center justify-center gap-1.5 rounded-xl border border-[var(--glass-border-strong)] bg-[var(--glass-bg)] px-2.5 py-2 text-xs font-semibold text-[var(--text-primary)] transition hover:bg-[var(--glass-bg-hover)] sm:px-2 sm:py-1.5"
          >
            <MessageCircle size={13} className="shrink-0 text-emerald-400" />
            <span className="truncate">WhatsApp</span>
          </a>
        ) : null}
      </div>

      {showQr ? (
        <div className="mt-3 flex items-center gap-3 rounded-xl border border-[var(--glass-border)] bg-white p-3 text-slate-900">
          <QRCodeSVG value={telHref} size={84} />
          <div className="text-xs">
            <p className="font-bold">Scan with Phone Camera</p>
            <p className="mt-0.5 text-slate-600">Opens your mobile dialer directly with {phone}.</p>
          </div>
        </div>
      ) : null}
    </div>
  );
}

/**
 * Compact Dial / QR modal used on Lead Detail when clicking Call on desktop.
 */
export function CallNumberModal({ open, onClose, phone, label = "" }) {
  return (
    <Modal
      open={open && Boolean(phone)}
      onClose={onClose}
      eyebrow={label ? `${label} NUMBER` : "CALL NUMBER"}
      title={phone || "Call"}
      size="sm"
      placement="center"
      footer={(
        <div className="flex justify-end">
          <GlassButton type="button" size="sm" onClick={onClose}>
            Close
          </GlassButton>
        </div>
      )}
    >
      <CallNumberHelper phone={phone} defaultShowQr />
    </Modal>
  );
}

/**
 * Inline Call button beside WhatsAppPhoneBadge: dials directly on mobile, opens QR/Copy modal on desktop.
 */
export function PhoneDialButton({ phone, label = "", onOpenDesktopModal }) {
  const telHref = toTelHref(phone);
  if (!telHref) return null;

  return (
    <a
      href={telHref}
      onClick={(e) => {
        if (!isMobileBrowser() && typeof onOpenDesktopModal === "function") {
          e.preventDefault();
          onOpenDesktopModal({ phone, label });
        }
      }}
      title={`Dial ${phone}`}
      aria-label={`Call ${label ? `${label} ` : ""}${phone}`}
      className="inline-flex items-center gap-1 rounded-xl border border-[var(--glass-border-strong)] bg-[var(--glass-bg)] px-2.5 py-1 text-xs font-semibold text-[var(--text-primary)] transition hover:bg-[var(--glass-bg-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
    >
      <Phone size={13} className="shrink-0 text-emerald-600" />
      <span>Call</span>
    </a>
  );
}
