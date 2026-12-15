import React, { useEffect, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { WEBSITE_URL } from "../helpers/brand";

/**
 * Mobile-only pill floating switcher on the bottom-right that expands from
 * the button into the public website surface, like opening an iOS app.
 */
const MobileWebsiteSwitch = ({ themed = false }) => {
  const [origin, setOrigin] = useState(null);

  useEffect(() => {
    const resetSwitch = () => setOrigin(null);
    window.addEventListener("pageshow", resetSwitch);
    return () => window.removeEventListener("pageshow", resetSwitch);
  }, []);

  const handleClick = (event) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (origin) return;
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      window.location.assign(WEBSITE_URL);
      return;
    }
    const rect = event.currentTarget.getBoundingClientRect();
    setOrigin({
      x: Math.round(rect.left + rect.width / 2),
      y: Math.round(rect.top + rect.height / 2),
    });
    window.setTimeout(() => window.location.assign(WEBSITE_URL), 340);
  };

  return (
    <>
      {origin ? (
        <div
          aria-hidden="true"
          className="mobile-website-expand lg:hidden"
          style={{ "--switch-x": `${origin.x}px`, "--switch-y": `${origin.y}px` }}
        />
      ) : null}
      <a
        href={WEBSITE_URL}
        aria-label="Back to Website"
        title="Back to Website"
        onClick={handleClick}
        className={`fixed right-3.5 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-40 inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-bold shadow-lg backdrop-blur-md transition duration-150 ease-out active:scale-95 lg:hidden ${
          origin ? "scale-105" : "hover:-translate-y-0.5"
        } ${
          themed
            ? "border border-[var(--glass-border)] bg-[var(--surface-elevated)] text-[var(--text-primary)]"
            : "border border-cyan-400/45 bg-slate-950/95 text-cyan-200"
        }`}
      >
        <ArrowLeft size={14} className="shrink-0" aria-hidden="true" />
        <span>Website</span>
      </a>
    </>
  );
};

export default MobileWebsiteSwitch;
