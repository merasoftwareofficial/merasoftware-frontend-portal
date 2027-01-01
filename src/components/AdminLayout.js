import React, { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import {
  BarChart3,
  Globe,
  IndianRupee,
  KeyRound,
  Layers3,
  ListChecks,
  LogOut,
  PanelsTopLeft,
  Settings2,
  Trash2,
  UserPlus,
  Users2,
} from "lucide-react";
import MobileSidebarDrawer from "./MobileSidebarDrawer";
import MobileBottomNav from "./MobileBottomNav";
import MobileWebsiteSwitch from "./MobileWebsiteSwitch";
import AdminGlobalSearch from "./admin/AdminGlobalSearch";
import PortalHeader from "./PortalHeader";
import SidebarNavItem from "./SidebarNavItem";
import Badge from "./Badge";
import { ThemeProvider } from "../context/ThemeContext";
import useSidebarFocusZones from "../hooks/useSidebarFocusZones";

export const adminSidebarModules = [
  { id: "dashboard", label: "Dashboard", icon: BarChart3, to: "/admin-panel/dashboard" },
  { id: "website-visits", label: "Website Visits", icon: Globe, to: "/admin-panel/website-visits" },
  { id: "leads", label: "Leads", icon: UserPlus, to: "/admin-panel/leads" },
  { id: "clients", label: "Clients", icon: Users2, to: "/admin-panel/clients" },
  {
    id: "service-management",
    label: "Services",
    icon: PanelsTopLeft,
    group: true,
    children: [
      { id: "plans", label: "Plans", icon: Layers3, to: "/admin-panel/website-management/plans" },
    ],
  },
  {
    id: "project-setup",
    label: "Project Setup",
    icon: Settings2,
    group: true,
    children: [
      { id: "base-price", label: "Project Categories", icon: IndianRupee, to: "/admin-panel/project-setup/base-price" },
      { id: "features", label: "Features", icon: ListChecks, to: "/admin-panel/project-setup/features" },
    ],
  },
  { id: "trash", label: "Trash", icon: Trash2, to: "/admin-panel/trash" },
  { id: "money-management", label: "Money Management", icon: IndianRupee, to: "/admin-panel/money-management" },
  { id: "software-licenses", label: "Software Licenses", icon: KeyRound, to: "/admin-panel/software-licenses" },
  { id: "settings", label: "Settings", icon: Settings2, to: "/admin-panel/settings" },
];

const AdminLayout = ({
  user,
  onLogout,
  children,
}) => {
  const location = useLocation();
  const currentPath = location.pathname;
  // A screen's file may still be loading: the clicked link answers at once anyway.
  const [pendingPath, setPendingPath] = useState(null);
  useEffect(() => { setPendingPath(null); }, [currentPath]);
  const activePath = pendingPath || currentPath;
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const { sidebarRef, mainRef, navRefs, handleSidebarKeyDown } = useSidebarFocusZones();
  navRefs.current = [];
  const registerNavRef = (el) => {
    if (el) navRefs.current.push(el);
  };

  // Flatten the sidebar modules (incl. group children) into routable header
  // links — same SSOT array as the sidebar, only "soon" placeholders skipped.
  const headerLinks = adminSidebarModules.flatMap((module) =>
    module.group
      ? module.children.filter((child) => child.to).map(({ to, label }) => ({ to, label }))
      : module.to
        ? [{ to: module.to, label: module.label }]
        : []
  );

  // Mobile bottom bar: 4 most-used admin destinations + a "More" button that
  // opens the same MobileSidebarDrawer (rest of the modules live there).
  const bottomNavTabs = [
    { to: "/admin-panel/dashboard", label: "Dashboard", icon: BarChart3, active: currentPath === "/admin-panel/dashboard" },
    { to: "/admin-panel/leads", label: "Leads", icon: UserPlus, active: currentPath.startsWith("/admin-panel/leads") },
    { to: "/admin-panel/clients", label: "Clients", icon: Users2, active: currentPath.startsWith("/admin-panel/clients") },
    { to: "/admin-panel/website-management/plans", label: "Services", icon: Layers3, active: currentPath.startsWith("/admin-panel/website-management") },
  ];

  const sidebarContent = (
    <div className="flex h-full w-full flex-col">
      <div className="border-b border-[var(--glass-border)] px-5 pt-8 pb-5">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[var(--glass-bg-strong)] text-[var(--text-primary)] ring-1 ring-[var(--glass-border)]">
            {user?.profilePic ? (
              <img
                src={user.profilePic}
                alt={user?.name || "Admin"}
                className="h-full w-full rounded-2xl object-cover"
              />
            ) : (
              <span className="text-lg font-bold">
                {(user?.name || "A").slice(0, 1).toUpperCase()}
              </span>
            )}
          </div>

          <div className="min-w-0">
            <p className="truncate text-base font-semibold text-[var(--text-primary)]">
              {user?.name || "Admin"}
            </p>
            <p className="truncate text-sm text-[var(--text-secondary)]">
              {user?.email || "Admin Panel"}
            </p>
          </div>
        </div>

        <Badge tone="neutral" size="sm" className="mt-4">
          Admin Panel
        </Badge>

        <div className="mt-4">
          <AdminGlobalSearch onNavigate={() => setMobileMenuOpen(false)} />
        </div>
      </div>

      <div className="flex-1 px-3 py-4">
        <p className="px-3 text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
          Navigation
        </p>

        <div className="mt-3 space-y-2">
          {adminSidebarModules.map((module) => {
            if (module.group) {
              const GroupIcon = module.icon;
              return (
                <div key={module.id} className="space-y-1.5 pt-2">
                  <div className="flex items-center gap-2.5 px-3 py-1.5 text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                    <GroupIcon size={15} className="shrink-0" />
                    <span>{module.label}</span>
                  </div>
                  <div className="space-y-1.5 pl-2">
                    {module.children.map((child) => {
                      const childIsActive = activePath === child.to || activePath.startsWith(`${child.to}/`);
                      return (
                        <SidebarNavItem
                          key={child.id}
                          ref={registerNavRef}
                          to={child.to}
                          label={child.label}
                          icon={child.icon}
                          active={childIsActive}
                          variant="secondary"
                          onNavigate={() => {
                            setMobileMenuOpen(false);
                            setPendingPath(child.to);
                          }}
                        />
                      );
                    })}
                  </div>
                </div>
              );
            }

            const isActive =
              activePath === module.to ||
              (module.to && activePath.startsWith(`${module.to}/`));

            return (
              <SidebarNavItem
                key={module.id}
                ref={registerNavRef}
                to={module.to}
                label={module.label}
                icon={module.icon}
                active={isActive}
                variant="primary"
                onNavigate={() => {
                  setMobileMenuOpen(false);
                  setPendingPath(module.to);
                }}
              />
            );
          })}
        </div>
      </div>

      <div className="border-t border-[var(--glass-border)] p-4">
        <button
          type="button"
          onClick={onLogout}
          className="flex w-full items-center gap-3 rounded-2xl border border-[var(--danger-border)] bg-[var(--danger-bg)] px-4 py-3 text-left text-base font-semibold text-[var(--danger-fg)] transition hover:bg-[var(--danger-bg-hover)]"
        >
          <LogOut size={18} className="shrink-0" />
          <span className="flex-1">Logout</span>
        </button>
      </div>
    </div>
  );

  return (
    <ThemeProvider forcedTheme="light">
      <div className="contents admin-theme">
        <PortalHeader
          user={user}
          dashboardTo="/admin-panel/dashboard"
          onLogout={onLogout}
          showProfileLink={false}
          themed
          links={headerLinks}
        />
      <div className="flex min-h-full items-stretch bg-[var(--shell-bg)]">
        <aside
          ref={sidebarRef}
          onKeyDown={handleSidebarKeyDown}
          className="portal-surface sticky top-16 z-40 hidden h-[calc(100vh-4rem)] w-72 shrink-0 flex-col self-start overflow-y-auto border-r border-[var(--sidebar-border)] text-[var(--text-primary)] shadow-2xl lg:flex"
        >
          <div className="flex h-full w-full flex-col bg-[var(--scrim)]">
            {sidebarContent}
          </div>
        </aside>

        <MobileSidebarDrawer isOpen={mobileMenuOpen} onClose={() => setMobileMenuOpen(false)} themed>
          {sidebarContent}
        </MobileSidebarDrawer>

        <div className="min-w-0 flex-1">
          <main
            ref={mainRef}
            tabIndex={-1}
            className="portal-surface min-h-full pb-[calc(7.5rem+env(safe-area-inset-bottom))] outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--nav-active-bg)] lg:pb-0"
          >
            {children}
          </main>
        </div>
      </div>

        <MobileBottomNav tabs={bottomNavTabs} onMoreClick={() => setMobileMenuOpen(true)} themed />
        <MobileWebsiteSwitch themed />
      </div>
    </ThemeProvider>
  );
};

export default AdminLayout;
