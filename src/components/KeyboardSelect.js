import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronDown } from "lucide-react";

/**
 * Fully keyboard-controlled dropdown, styled to match the app's form-field look.
 * Enter/Space/ArrowDown opens it; ArrowUp/ArrowDown moves the highlight;
 * Enter/Space confirms; Esc closes without changing the value.
 * See frontend/src/DOCS/context-keyboard.md for the reuse pattern.
 */
const KeyboardSelect = React.forwardRef(
  ({ value, onChange, options, placeholder = "Select", onConfirm, className = "", disabled = false }, ref) => {
    const [isOpen, setIsOpen] = useState(false);
    const [highlightIndex, setHighlightIndex] = useState(-1);
    const [menuStyle, setMenuStyle] = useState(null);
    const containerRef = useRef(null);
    const buttonRef = useRef(null);
    const listRef = useRef(null);

    React.useImperativeHandle(ref, () => buttonRef.current);

    const selectedOption = options.find((option) => option.value === value) || null;
    const outlineClass = selectedOption?.outlineClassName;

    const updateMenuPosition = useCallback(() => {
      if (!buttonRef.current) return;
      const rect = buttonRef.current.getBoundingClientRect();
      const spaceBelow = window.innerHeight - rect.bottom - 12;
      const spaceAbove = rect.top - 12;
      const openUp = spaceBelow < 260 && spaceAbove > spaceBelow;
      const maxHeight = Math.max(120, Math.min(openUp ? spaceAbove : spaceBelow, 460));
      setMenuStyle({
        position: "fixed",
        left: rect.left,
        width: rect.width,
        maxHeight,
        zIndex: 70,
        ...(openUp ? { bottom: window.innerHeight - rect.top + 4 } : { top: rect.bottom + 4 }),
      });
    }, []);

    useLayoutEffect(() => {
      if (!isOpen) {
        setMenuStyle(null);
        return undefined;
      }
      updateMenuPosition();
      const handleScroll = (event) => {
        if (listRef.current && listRef.current.contains(event.target)) return;
        updateMenuPosition();
      };
      window.addEventListener("resize", updateMenuPosition);
      document.addEventListener("scroll", handleScroll, true);
      return () => {
        window.removeEventListener("resize", updateMenuPosition);
        document.removeEventListener("scroll", handleScroll, true);
      };
    }, [isOpen, updateMenuPosition]);

    useEffect(() => {
      if (!isOpen) return undefined;
      const handleClickOutside = (event) => {
        const insideTrigger = containerRef.current && containerRef.current.contains(event.target);
        const insideMenu = listRef.current && listRef.current.contains(event.target);
        if (!insideTrigger && !insideMenu) {
          setIsOpen(false);
        }
      };
      document.addEventListener("mousedown", handleClickOutside);
      return () => document.removeEventListener("mousedown", handleClickOutside);
    }, [isOpen]);

    useEffect(() => {
      if (isOpen && listRef.current) {
        const activeItem = listRef.current.querySelector('[data-active="true"]');
        activeItem?.scrollIntoView({ block: "nearest" });
      }
    }, [isOpen, highlightIndex]);

    const openDropdown = () => {
      const currentIndex = options.findIndex((option) => option.value === value);
      setHighlightIndex(currentIndex >= 0 ? currentIndex : 0);
      setIsOpen(true);
    };

    const commitSelection = (index) => {
      const option = options[index];
      if (!option) return;
      onChange(option.value);
      setIsOpen(false);
      onConfirm?.();
    };

    const handleKeyDown = (event) => {
      if (!isOpen) {
        if (event.key === "Enter" || event.key === " " || event.key === "ArrowDown") {
          event.preventDefault();
          openDropdown();
        }
        return;
      }

      if (event.key === "ArrowDown") {
        event.preventDefault();
        setHighlightIndex((prev) => Math.min(prev + 1, options.length - 1));
      } else if (event.key === "ArrowUp") {
        event.preventDefault();
        setHighlightIndex((prev) => Math.max(prev - 1, 0));
      } else if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        commitSelection(highlightIndex);
      } else if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        setIsOpen(false);
      } else if (event.key === "Tab") {
        setIsOpen(false);
      }
    };

    return (
      <div ref={containerRef} className="peer relative">
        <button
          ref={buttonRef}
          type="button"
          onClick={() => (isOpen ? setIsOpen(false) : openDropdown())}
          onKeyDown={handleKeyDown}
          aria-haspopup="listbox"
          aria-expanded={isOpen}
          disabled={disabled}
          className={`flex w-full items-center justify-between rounded-2xl bg-[var(--glass-bg)] px-4 py-3 text-left text-sm text-[var(--text-primary)] outline-none transition focus:bg-[var(--glass-bg-strong)] focus:ring-2 focus:ring-[var(--glass-border-strong)] disabled:cursor-wait disabled:opacity-70 ${outlineClass ? `border-2 ${outlineClass}` : "border border-[var(--glass-border)] focus:border-[var(--glass-border-strong)]"} ${className}`}
        >
          <span className={selectedOption ? "" : "text-[var(--text-muted)]"}>
            {selectedOption ? selectedOption.label : placeholder}
          </span>
          <ChevronDown size={16} className="text-[var(--text-muted)]" />
        </button>

        {isOpen && menuStyle && createPortal(
          <ul
            ref={listRef}
            role="listbox"
            style={menuStyle}
            className="overflow-y-auto rounded-2xl border border-[var(--glass-border)] bg-[var(--menu-bg)] p-1 shadow-xl backdrop-blur-xl"
          >
            {options.map((option, index) => {
              const isHighlighted = index === highlightIndex;
              const isSelected = option.value === value;
              return (
                <li
                  key={option.value}
                  role="option"
                  aria-selected={isSelected}
                  data-active={isHighlighted}
                  onMouseEnter={() => setHighlightIndex(index)}
                  onClick={() => commitSelection(index)}
                  className={`cursor-pointer rounded-xl px-3 py-2 text-sm transition ${
                    isHighlighted
                      ? "bg-slate-200/75 text-slate-950 font-medium"
                      : "text-[var(--text-primary)]"
                  } ${isSelected ? "font-semibold text-accent-text" : ""}`}
                >
                  {option.label}
                </li>
              );
            })}
          </ul>,
          document.body
        )}
      </div>
    );
  }
);

KeyboardSelect.displayName = "KeyboardSelect";

export default KeyboardSelect;
