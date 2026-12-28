"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { copy } from "@/copy";
import { Icon } from "./icons";

type Tab = [string, keyof typeof copy.tabs];
/** How far a press must travel before it counts as a drag. */
const SLOP = 6;

/**
 * The phone tab bar: a glass pill with a bubble behind the open tab. The bubble springs to a tab when
 * it's tapped, and a press can drag it along the bar like a lens; letting go opens the tab under it.
 */
export function Dock({ tabs, path }: { tabs: Tab[]; path: string }) {
  const router = useRouter();
  const bar = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [chosen, setChosen] = useState<{ index: number; from: string } | null>(null);
  const [drag, setDrag] = useState<number | null>(null);
  const [pressed, setPressed] = useState(false);
  const press = useRef<{ id: number; x: number; moved: boolean } | null>(null);
  const swallow = useRef(false);

  const here = tabs.findIndex(([href]) => path.startsWith(href));
  // A tapped tab shows at once; the bubble only follows the address again once it has moved on.
  const active = chosen && chosen.from === path ? chosen.index : here;
  const cell = width / tabs.length;

  useLayoutEffect(() => {
    const el = bar.current;
    if (!el) return;
    const look = () => setWidth(el.getBoundingClientRect().width);
    look();
    const watch = new ResizeObserver(look);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  useEffect(() => {
    const t = setTimeout(() => setChosen(null), 0);
    return () => clearTimeout(t);
  }, [path]);

  const toX = (clientX: number) => {
    const left = bar.current?.getBoundingClientRect().left ?? 0;
    return Math.min(Math.max(clientX - left - cell / 2, 0), width - cell);
  };
  const under = drag === null ? active : Math.round(drag / cell);

  function down(e: React.PointerEvent) {
    if (e.button !== 0) return;
    press.current = { id: e.pointerId, x: e.clientX, moved: false };
    setPressed(true);
  }
  function move(e: React.PointerEvent) {
    const p = press.current;
    if (!p || p.id !== e.pointerId) return;
    if (!p.moved && Math.abs(e.clientX - p.x) < SLOP) return;
    if (!p.moved) {
      p.moved = true;
      bar.current?.setPointerCapture(e.pointerId);
    }
    setDrag(toX(e.clientX));
  }
  function up(e: React.PointerEvent) {
    const p = press.current;
    press.current = null;
    setPressed(false);
    if (!p || !p.moved || drag === null) return setDrag(null);
    const index = Math.round(drag / cell);
    swallow.current = true;
    setDrag(null);
    if (index !== here) {
      setChosen({ index, from: path });
      router.push(tabs[index][0]);
    }
    bar.current?.releasePointerCapture(e.pointerId);
  }
  function cancel() {
    press.current = null;
    setPressed(false);
    setDrag(null);
  }

  const x = drag ?? active * cell;
  const lens = drag !== null;
  return (
    <nav aria-label="Main" className="dock fixed inset-x-4 bottom-[max(1rem,env(safe-area-inset-bottom))] z-40 mx-auto max-w-lg rounded-full p-1.5 lg:hidden">
      <div
        ref={bar}
        className="relative grid touch-none select-none grid-cols-5"
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={cancel}
        onClickCapture={(e) => {
          if (!swallow.current) return;
          swallow.current = false;
          e.preventDefault();
        }}
      >
        {(width > 0 && active >= 0) || lens ? (
          <span
            aria-hidden
            className={`dock-bubble ${lens ? "dock-lens" : pressed ? "dock-pressed" : ""}`}
            style={{ width: cell, translate: `${x}px 0` }}
          />
        ) : null}
        {tabs.map(([href, k], i) => {
          const on = i === under;
          return (
            <Link
              key={href}
              href={href}
              draggable={false}
              onClick={() => i !== here && setChosen({ index: i, from: path })}
              aria-current={i === here ? "page" : undefined}
              className={`relative z-10 flex min-h-[3.75rem] flex-col items-center justify-center gap-0.5 rounded-full text-xs font-semibold transition-[color,transform] duration-300 ${on ? "text-text" : "text-quiet"} ${on && lens ? "scale-110" : ""}`}
            >
              <Icon name={k} size={24} className={`transition-colors duration-300 ${on ? "text-gain" : ""}`} />
              {copy.tabs[k]}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
