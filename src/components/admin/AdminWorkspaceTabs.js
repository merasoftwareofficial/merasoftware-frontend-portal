import React, { useRef } from "react";

/**
 * Shared workspace tab strip (ARIA Tabs pattern) with roving-tabindex keyboard
 * navigation:
 *
 * - ArrowRight/ArrowLeft move focus + selection between tabs, wrapping at the
 *   ends — "automatic activation", matching this component's own onClick
 *   behavior (arrowing to a tab switches to it immediately, it doesn't just
 *   preview it).
 * - ArrowDown/Enter on a focused tab hands off to `onEnterContent` (if given)
 *   so the caller can move focus into that tab's own content — e.g. its
 *   first field or list row. Optional: callers that don't pass it just don't
 *   get that handoff, tab switching still works.
 *
 * Forwards the active tab's trigger `<button>` via `ref` (same convention as
 * `KeyboardSelect`) — a caller can `.focus()` it to jump back up into the
 * tab strip, e.g. on ArrowUp from the top of the tab's content.
 */
const AdminWorkspaceTabs = React.forwardRef(({ tabs, activeTab, onChange, onEnterContent, ariaLabel = "Workspace sections" }, ref) => {
  const tabRefs = useRef([]);
  tabRefs.current = [];
  const activeIndex = tabs.findIndex((tab) => tab.id === activeTab);
  const registerTabRef = (el) => {
    if (el) tabRefs.current.push(el);
  };

  React.useImperativeHandle(ref, () => tabRefs.current[activeIndex] || null);

  const handleKeyDown = (event) => {
    const currentIndex = tabs.findIndex((tab) => tab.id === activeTab);
    if (currentIndex === -1) return;

    if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
      event.preventDefault();
      const nextIndex = event.key === "ArrowRight"
        ? (currentIndex + 1) % tabs.length
        : (currentIndex - 1 + tabs.length) % tabs.length;
      onChange(tabs[nextIndex].id);
      tabRefs.current[nextIndex]?.focus();
      return;
    }

    if (event.key === "ArrowDown" || event.key === "Enter") {
      if (!onEnterContent) return;
      event.preventDefault();
      onEnterContent();
    }
  };

  return (
    <div className="border-b border-[var(--glass-border)] bg-[var(--glass-bg-subtle)] px-4 sm:px-6">
      <div
        role="tablist"
        aria-label={ariaLabel}
        onKeyDown={handleKeyDown}
        className="flex gap-5 overflow-x-auto [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:gap-6"
      >
        {tabs.map((tab, index) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              ref={registerTabRef}
              type="button"
              role="tab"
              aria-selected={isActive}
              tabIndex={isActive ? 0 : -1}
              className={[
                "relative -mb-px inline-flex shrink-0 cursor-pointer items-center justify-center border-b-2 px-1 py-3.5 text-sm font-semibold outline-none transition sm:py-4",
                "focus-visible:rounded-t-lg focus-visible:ring-2 focus-visible:ring-[var(--nav-active-bg)] focus-visible:ring-offset-2",
                isActive
                  ? "border-[var(--nav-active-bg)] text-[var(--nav-active-bg)]"
                  : "border-transparent text-[var(--text-secondary)] hover:border-[var(--glass-border-strong)] hover:text-[var(--text-primary)]",
              ].join(" ")}
              onClick={() => {
                onChange(tab.id);
                tabRefs.current[index]?.focus();
              }}
            >
              {tab.label}
            </button>
          );
        })}
      </div>
    </div>
  );
});

export default AdminWorkspaceTabs;
