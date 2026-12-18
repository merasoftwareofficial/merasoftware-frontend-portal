import React, { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { ChevronDown, HelpCircle, Wallet } from "lucide-react";

import ThemeSwitch from "./ThemeSwitch";
import BrandLogo from "./BrandLogo";
import { useTheme } from "../context/ThemeContext";

/**
 * Slim portal top bar: the website's logo (left, links to the website) + profile dropdown (right).
 * No nav links or cart here — navigation lives in the sidebar. Reuses the
 * logo block + profile dropdown from the removed public SharedHeader
 * (backup-publicremoval-phase4A/components/SharedHeader.js), stripped down.
 *
 * Rendered full-width at the very top of both portals, above the sidebar
 * (height h-16 = 64px, which is why the sidebars sit at top-16).
 */
const PortalHeader = ({ user, dashboardTo = "/dashboard", onLogout, showProfileLink = true, showThemeSwitch = false, themed = showThemeSwitch, walletBalance, links = [] }) => {
  const menuRef = useRef(null);
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const [demoInfoOpen, setDemoInfoOpen] = useState(false);
  const userInitial = (user?.name || "A").trim().charAt(0).toUpperCase();

  // Only the customer portal passes showThemeSwitch; the admin panel passes
  // themed so it gets the same light glass header without wallet/theme controls.
  const c = (adminClass, themedClass) => (themed ? themedClass : adminClass);
  // The header is light only in the customer portal's light theme; the admin panel's header
  // and the dark/immersive themes are navy, so they take the logo made for dark backgrounds.
  const { theme } = useTheme();
  const logoOnDark = !themed || theme !== "light";

  const isLinkActive = (to) =>
    location.pathname === to || location.pathname.startsWith(`${to}/`);

  useEffect(() => {
    const closeMenu = (event) => {
      if (menuRef.current && !menuRef.current.contains(event.target)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", closeMenu);
    return () => document.removeEventListener("mousedown", closeMenu);
  }, []);

  return (
    <header className={`sticky top-0 z-50 border-b backdrop-blur ${c("border-white/10 bg-slate-950/95", "border-[var(--glass-border)] bg-[var(--header-bg)]")}`}>
      <div className={`mx-auto flex h-16 max-w-[120rem] items-center justify-between ${themed ? "gap-1.5 px-3 sm:gap-6 sm:px-6 lg:px-8" : "gap-6 px-4 sm:px-6 lg:px-8"}`}>
        {/* Opens the website's homepage, exactly like the website's own admin panel logo. */}
        <BrandLogo onDark={logoOnDark} />

        {user?.isGuest ? (
          <>
            <span className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide sm:hidden ${c(
              "border border-purple-400/50 bg-purple-500/20 text-purple-100",
              "badge badge-pending"
            )}`}>
              Demo
            </span>
            <div
              className="relative hidden shrink-0 sm:block"
              onMouseEnter={() => setDemoInfoOpen(true)}
              onMouseLeave={() => setDemoInfoOpen(false)}
            >
            <span className={`inline-flex items-center gap-2 px-4 py-1.5 text-sm font-bold uppercase tracking-wide ${c(
              "rounded-full border border-purple-400/50 bg-purple-500/20 text-purple-100 shadow-[0_0_16px_rgba(168,85,247,0.35)]",
              "badge badge-pending"
            )}`}>
              <span className={`h-2 w-2 animate-pulse rounded-full ${c("bg-purple-300", "bg-[var(--badge-pending-fg)]")}`} />
              Demo Mode
            </span>

            <button
              type="button"
              onClick={() => setDemoInfoOpen((open) => !open)}
              aria-label="What is Demo Mode?"
              className={`absolute -right-2.5 -top-2.5 flex h-6 w-6 items-center justify-center rounded-full border-2 transition ${c(
                "border-slate-950 bg-slate-900 text-yellow-300 hover:text-yellow-200",
                "border-[var(--menu-bg)] bg-[var(--menu-bg)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              )}`}
            >
              <HelpCircle size={17} />
            </button>

            {demoInfoOpen ? (
              <div className={`absolute left-1/2 top-11 z-50 w-72 -translate-x-1/2 rounded-2xl border p-4 text-left shadow-xl ${c(
                "border-yellow-400/30 bg-slate-900",
                "border-[var(--glass-border)] bg-[var(--menu-bg)]"
              )}`}>
                <p className={`text-sm font-semibold ${c("text-white", "text-[var(--text-primary)]")}`}>You're in a Guest Demo Account</p>
                <p className={`mt-1.5 text-xs leading-relaxed ${c("text-slate-300", "text-[var(--text-secondary)]")}`}>
                  This is a temporary account with ₹50,000 of demo wallet money so you can explore
                  the full portal — create a project, buy a service, pay invoices — with no real
                  money and no approval needed. It's automatically cleared after 24 hours of
                  inactivity.
                </p>
              </div>
            ) : null}
          </div>
          </>
        ) : null}

        {links.length > 0 ? (
          <nav className="hidden flex-1 items-center justify-center gap-1 overflow-x-auto lg:flex" aria-label="Primary navigation">
            {links.map(({ to, label }) => (
              <Link
                key={to}
                to={to}
                className={`whitespace-nowrap rounded-xl px-3 py-2 text-sm font-semibold transition ${
                  isLinkActive(to)
                    ? c("bg-emerald-500 text-black", "bg-[var(--nav-active-bg)] text-[var(--nav-active-fg)]")
                    : c("text-slate-300 hover:bg-white/10 hover:text-white", "text-[var(--text-secondary)] hover:bg-[var(--glass-bg-hover)] hover:text-[var(--text-primary)]")
                }`}
              >
                {label}
              </Link>
            ))}
          </nav>
        ) : null}

        {showThemeSwitch && user ? (
          <Link
            to="/wallet"
            aria-label="Wallet balance"
            className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[var(--glass-border)] bg-[var(--glass-bg)] px-2.5 py-1.5 text-xs font-bold text-[var(--text-primary)] transition hover:bg-[var(--glass-bg-hover)] sm:px-3 sm:text-sm"
          >
            <Wallet size={14} className="shrink-0 text-[var(--accent-soft-fg)]" aria-hidden="true" />
            <span>₹{Number(walletBalance ?? 0).toLocaleString("en-IN")}</span>
          </Link>
        ) : null}

        {showThemeSwitch ? <ThemeSwitch /> : null}

        <div
          className="relative"
          ref={menuRef}
          onMouseEnter={() => user && setMenuOpen(true)}
          onMouseLeave={() => user && setMenuOpen(false)}
        >
          {user ? (
            <button
              type="button"
              onClick={() => setMenuOpen((open) => !open)}
              className={`flex items-center gap-2 rounded-xl px-2 py-1.5 transition ${c("hover:bg-white/10", "hover:bg-[var(--glass-bg-hover)]")}`}
              aria-label="Open profile menu"
            >
              {user?.profilePic ? (
                <img
                  src={user.profilePic}
                  alt={user.name || "User"}
                  className="h-9 w-9 rounded-full object-cover"
                />
              ) : (
                <span className={`flex h-9 w-9 items-center justify-center rounded-full border-2 text-sm font-bold ${c("border-white/15 bg-white/10 text-white", "border-[var(--glass-border)] bg-[var(--glass-bg)] text-[var(--text-primary)]")}`}>
                  {userInitial}
                </span>
              )}
              <span className={`hidden max-w-28 truncate text-sm font-semibold sm:block ${c("text-slate-200", "text-[var(--text-secondary)]")}`}>
                {user?.name || "Account"}
              </span>
              <ChevronDown
                size={16}
                className={`${c("text-slate-400", "text-[var(--text-muted)]")} transition ${menuOpen ? "rotate-180" : ""}`}
              />
            </button>
          ) : (
            <Link
              to="/login"
              className={`rounded-xl px-4 py-2 text-sm font-semibold transition ${c("bg-emerald-500 text-black hover:bg-emerald-400", "bg-accent-solid text-accent-on-solid hover:bg-accent-solid-hover")}`}
            >
              Sign in
            </Link>
          )}

          {menuOpen && user ? (
            <div className={`absolute right-0 top-12 w-56 rounded-2xl border p-2 shadow-xl ${c("border-white/10 bg-slate-900", "border-[var(--glass-border)] bg-[var(--menu-bg)]")}`}>
              <div className={`border-b px-3 py-2 ${c("border-white/10", "border-[var(--glass-border)]")}`}>
                <div className="flex items-center gap-2">
                  <p className={`truncate text-sm font-semibold ${c("text-white", "text-[var(--text-primary)]")}`}>{user.name || "Account"}</p>
                  {user.isGuest ? (
                    <span className={`shrink-0 px-2 py-0.5 text-[10px] font-semibold ${c(
                      "rounded-full bg-purple-500/20 text-purple-200",
                      "badge badge-neutral"
                    )}`}>
                      Guest
                    </span>
                  ) : null}
                </div>
                <p className={`truncate text-xs ${c("text-slate-400", "text-[var(--text-muted)]")}`}>{user.email || ""}</p>
              </div>
              <Link
                to={dashboardTo}
                className={`mt-1 block rounded-xl px-3 py-2 text-sm font-medium ${c("text-slate-200 hover:bg-white/10", "text-[var(--text-secondary)] hover:bg-[var(--glass-bg-hover)]")}`}
                onClick={() => setMenuOpen(false)}
              >
                Dashboard
              </Link>
              {showProfileLink ? (
                <Link
                  to="/settings"
                  className={`mt-1 block rounded-xl px-3 py-2 text-sm font-medium ${c("text-slate-200 hover:bg-white/10", "text-[var(--text-secondary)] hover:bg-[var(--glass-bg-hover)]")}`}
                  onClick={() => setMenuOpen(false)}
                >
                  Settings
                </Link>
              ) : null}
              {onLogout ? (
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onLogout();
                  }}
                  className={`mt-1 w-full rounded-xl px-3 py-2 text-left text-sm font-semibold ${c(
                    "text-red-400 hover:bg-red-500/10",
                    "text-[var(--badge-error-fg)] hover:bg-[var(--badge-error-bg)]"
                  )}`}
                >
                  Logout
                </button>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>
    </header>
  );
};

export default PortalHeader;
