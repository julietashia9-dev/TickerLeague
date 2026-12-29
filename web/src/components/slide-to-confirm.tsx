"use client";
import { useEffect, useRef, useState, type MouseEvent, type PointerEvent } from "react";
import { copy } from "@/copy";
import { Icon } from "./icons";

const KNOB = 48;
const INSET = 6;

/** From namite-kit. Drag the knob to the end to go ahead. By keyboard or screen reader the knob is a button. */
export function SlideToConfirm({ children, onConfirm, disabled = false, busy = false }: { children: string; onConfirm: () => void; disabled?: boolean; busy?: boolean }) {
  const track = useRef<HTMLDivElement>(null);
  const [p, setP] = useState(0);
  const [drag, setDrag] = useState(false);
  const [travel, setTravel] = useState(1);
  const [wasBusy, setWasBusy] = useState(busy);
  // When the work ends, either way, the knob goes home.
  if (busy !== wasBusy) {
    setWasBusy(busy);
    if (!busy) setP(0);
  }
  useEffect(() => {
    const el = track.current;
    if (!el) return;
    const size = new ResizeObserver(() => setTravel(el.clientWidth - KNOB - INSET * 2));
    size.observe(el);
    return () => size.disconnect();
  }, []);

  const off = disabled || busy;
  function move(e: PointerEvent) {
    if (!drag || !track.current) return;
    setP(Math.max(0, Math.min(1, (e.clientX - track.current.getBoundingClientRect().left - INSET - KNOB / 2) / travel)));
  }
  function end(e: PointerEvent) {
    if (!drag) return;
    setDrag(false);
    setP(0);
    if (e.type === "pointerup" && p > 0.92 && !off) {
      navigator.vibrate?.(12);
      onConfirm();
    }
  }
  // Enter, Space and a screen reader's press arrive as a click with no pointer behind it.
  const press = (e: MouseEvent) => e.detail === 0 && !off && onConfirm();

  return (
    <div
      ref={track}
      className="confirm"
      data-drag={drag || undefined}
      data-off={disabled || undefined}
      data-busy={busy || undefined}
      style={{ "--p": busy ? 1 : p, "--travel": `${travel}px` } as React.CSSProperties}
      onPointerMove={move}
      onPointerUp={end}
      onPointerCancel={end}
    >
      <span aria-hidden className="confirm-fill" />
      <span aria-hidden className="confirm-text">{children}</span>
      <button
        type="button"
        className="confirm-knob"
        disabled={disabled}
        aria-busy={busy}
        aria-label={busy ? copy.states.working : children}
        onPointerDown={(e) => {
          if (off) return;
          setDrag(true);
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onClick={press}
      >
        <Icon name="right" size={20} />
      </button>
    </div>
  );
}
