import React from "react";
import { Phone } from "lucide-react";
import { whatsappChatHref } from "../../helpers/whatsappChat";

function WhatsAppBrandIcon({ size = 16 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <path
        fill="#25D366"
        d="M16 3C8.82 3 3 8.82 3 16c0 2.45.68 4.85 1.97 6.94L3.6 28.4l5.62-1.47A12.94 12.94 0 0 0 16 29c7.18 0 13-5.82 13-13S23.18 3 16 3Z"
      />
      <path
        fill="#FFFFFF"
        d="M22.42 19.38c-.33-.17-1.97-.97-2.28-1.08-.3-.11-.52-.17-.75.17-.22.33-.86 1.08-1.05 1.3-.19.22-.39.25-.72.08-.33-.17-1.4-.52-2.67-1.65-.99-.88-1.66-1.97-1.85-2.3-.19-.33-.02-.51.15-.68.15-.15.33-.39.5-.58.17-.19.22-.33.33-.55.11-.22.06-.42-.03-.58-.08-.17-.75-1.8-1.02-2.47-.27-.65-.55-.56-.75-.57h-.64c-.22 0-.58.08-.89.42-.3.33-1.16 1.14-1.16 2.77s1.19 3.22 1.36 3.44c.17.22 2.34 3.57 5.66 5.01.79.34 1.41.55 1.89.7.79.25 1.52.22 2.09.13.64-.1 1.97-.81 2.25-1.59.28-.78.28-1.44.19-1.58-.08-.14-.3-.22-.64-.39Z"
      />
    </svg>
  );
}

/**
 * Shared SSOT phone link: renders the WhatsApp brand icon + phone number with a
 * subtle white elevated card on hover, or a plain phone label when invalid.
 */
export default function WhatsAppPhoneBadge({ phone, fallback = "N/A", label = "" }) {
  const href = whatsappChatHref(phone);

  if (href) {
    return (
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        title="Open WhatsApp chat"
        className="inline-flex items-center gap-1.5 rounded-xl border border-transparent bg-transparent px-2 py-1 text-sm font-semibold text-slate-800 transition-all duration-150 hover:border-slate-200 hover:bg-white hover:text-slate-950 hover:shadow-md focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-emerald-200"
      >
        <WhatsAppBrandIcon size={17} />
        <span>{phone}</span>
        {label ? <span className="text-[13px] font-medium text-slate-500">({label})</span> : null}
      </a>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 px-2 py-1 text-sm font-semibold text-slate-800">
      <Phone size={15} className="shrink-0 text-slate-500" />
      <span>{phone || fallback}</span>
      {label && phone ? <span className="text-[13px] font-normal text-slate-500">({label})</span> : null}
    </span>
  );
}
