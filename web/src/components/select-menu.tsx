"use client";
import { Fragment, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { copy } from "@/copy";
import { Icon } from "./icons";

export interface MenuOption {
  value: string;
  label: string;
  /** Options that share a group sit together under its name. */
  group?: string;
}
interface Props {
  value: string;
  options: MenuOption[];
  onChange: (value: string) => void;
  label: string;
  placeholder?: string;
  disabled?: boolean;
  /** A small pill for toolbars, in place of a full-width field. */
  compact?: boolean;
}
/** Past this many, a list gets a search box. */
const LONG = 12;
const plain = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** Our own dropdown, from namite-kit. It opens in the top layer, so a sheet never cuts it off. */
export function SelectMenu({ value, options, onChange, label, placeholder = copy.menu.choose, disabled, compact }: Props) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [find, setFind] = useState("");
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const typed = useRef({ text: "", at: 0 });
  const long = options.length > LONG;
  const shown = find ? options.filter((o) => plain(o.label).includes(plain(find))) : options;
  const current = options.find((o) => o.value === value);

  function show() {
    setFind("");
    setActive(Math.max(0, options.findIndex((o) => o.value === value)));
    setOpen(true);
  }
  function hide(back = true) {
    setOpen(false);
    if (back) trigger.current?.focus();
  }
  function choose(o: MenuOption | undefined) {
    if (!o) return;
    hide();
    if (o.value !== value) onChange(o.value);
  }

  // Beside its button, on whichever side has room.
  useLayoutEffect(() => {
    const [p, t] = [panel.current, trigger.current];
    if (!open || !p || !t) return;
    const place = () => {
      const at = t.getBoundingClientRect();
      const view = window.visualViewport;
      const [top, bottom] = [view?.offsetTop ?? 0, (view?.offsetTop ?? 0) + (view?.height ?? innerHeight)];
      const [below, above] = [bottom - at.bottom - 20, at.top - top - 20];
      const up = below < 260 && above > below;
      const wide = Math.min(Math.max(at.width, compact ? 208 : 0), innerWidth - 24);
      p.style.width = `${wide}px`;
      p.style.left = `${Math.max(12, Math.min(compact ? at.right - wide : at.left, innerWidth - wide - 12))}px`;
      p.style.maxHeight = `${Math.max(180, Math.min(384, up ? above : below))}px`;
      p.style.top = up ? "auto" : `${at.bottom + 8}px`;
      p.style.bottom = up ? `${innerHeight - at.top + 8}px` : "auto";
    };
    p.showPopover();
    place();
    // A phone's keyboard would cover the list, so there the search box waits to be tapped.
    const field = p.querySelector("input");
    if (field && matchMedia("(hover: hover)").matches) field.focus();
    else list.current?.focus();
    const away = (e: PointerEvent) => {
      const el = e.target as Node;
      if (!p.contains(el) && !t.contains(el)) setOpen(false);
    };
    document.addEventListener("pointerdown", away);
    addEventListener("scroll", place, true);
    addEventListener("resize", place);
    window.visualViewport?.addEventListener("resize", place);
    return () => {
      document.removeEventListener("pointerdown", away);
      removeEventListener("scroll", place, true);
      removeEventListener("resize", place);
      window.visualViewport?.removeEventListener("resize", place);
    };
  }, [open, compact]);
  useEffect(() => {
    if (open) list.current?.querySelector(`[data-i="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [active, open, find]);

  function onKey(e: React.KeyboardEvent) {
    const searching = e.target instanceof HTMLInputElement;
    const last = shown.length - 1;
    const go = (n: number) => {
      e.preventDefault();
      setActive(Math.max(0, Math.min(last, n)));
    };
    if (e.key === "ArrowDown") go(active + 1);
    else if (e.key === "ArrowUp") go(active - 1);
    else if (e.key === "Home" && !searching) go(0);
    else if (e.key === "End" && !searching) go(last);
    else if (e.key === "Enter" || (e.key === " " && !searching)) {
      e.preventDefault();
      choose(shown[active]);
    } else if (e.key === "Escape") {
      // Only the menu closes, not the sheet it's in.
      e.preventDefault();
      e.stopPropagation();
      hide();
    } else if (e.key === "Tab") hide();
    else if (e.key.length === 1 && !searching) {
      const t = typed.current;
      t.text = e.timeStamp - t.at < 700 ? t.text + plain(e.key) : plain(e.key);
      t.at = e.timeStamp;
      const hit = shown.findIndex((o) => plain(o.label).startsWith(t.text));
      if (hit >= 0) setActive(hit);
    }
  }

  return (
    <>
      <button
        ref={trigger}
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`${label}: ${current?.label ?? placeholder}`}
        data-compact={compact || undefined}
        className="menu-trigger"
        onClick={() => (open ? hide() : show())}
        onKeyDown={(e) => {
          if (!open && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
            e.preventDefault();
            show();
          }
        }}
      >
        <span className={`min-w-0 flex-1 truncate ${current ? "" : "text-quiet"}`}>{current?.label ?? placeholder}</span>
        <Icon name="down" size={18} className="menu-caret" />
      </button>
      {open && (
        <div ref={panel} popover="manual" className="menu-panel" onKeyDown={onKey}>
          {long && (
            <div className="menu-find">
              <input
                type="text"
                role="combobox"
                aria-expanded
                aria-controls={`${id}-list`}
                aria-activedescendant={shown.length ? `${id}-${active}` : undefined}
                aria-label={copy.menu.find}
                placeholder={copy.menu.find}
                value={find}
                autoComplete="off"
                onChange={(e) => {
                  setFind(e.target.value);
                  setActive(0);
                }}
              />
            </div>
          )}
          <ul ref={list} id={`${id}-list`} role="listbox" tabIndex={-1} aria-label={label} aria-activedescendant={shown.length ? `${id}-${active}` : undefined} className="menu-list">
            {shown.map((o, i) => (
              <Fragment key={o.value}>
              {o.group && o.group !== shown[i - 1]?.group && <li role="presentation" className="label px-3 pb-1.5 pt-4">{o.group}</li>}
              <li
                id={`${id}-${i}`}
                data-i={i}
                data-active={i === active || undefined}
                role="option"
                aria-selected={o.value === value}
                className="menu-row"
                onPointerMove={() => i !== active && setActive(i)}
                onClick={() => choose(o)}
              >
                <span className="min-w-0 flex-1">{o.label}</span>
                {o.value === value && <Icon name="check" size={18} className="shrink-0" />}
              </li>
              </Fragment>
            ))}
            {!shown.length && <li role="presentation" className="px-3 py-4 text-quiet">{copy.menu.nothing}</li>}
          </ul>
        </div>
      )}
    </>
  );
}
