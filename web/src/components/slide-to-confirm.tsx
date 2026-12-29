"use client";
import { useEffect, useRef, useState, type MouseEvent, type PointerEvent } from "react";
import { copy } from "@/copy";
import { Icon } from "./icons";

const KNOB = 48;
const INSET = 6;

/** From namite-kit. Drag the knob to the end to go ahead. By keyboard or screen reader the knob is a button. */
export function SlideToConfirm({ children, onConfirm, disabled = false, busy = false, done = false, words }: { children: string; onConfirm: () => void; disabled?: boolean; busy?: boolean; done?: boolean; words?: [string, string] }) {
  const track = useRef<HTMLDivElement>(null);
  const [p, setP] = useState(0);
  const [drag, setDrag] = useState(false);
  const [travel, setTravel] = useState(1);
  const [wasBusy, setWasBusy] = useState(busy);
  // When the work ends, either way, the knob goes home.
  if (busy !== wasBusy) {
    setWasBusy(busy);
    if (!busy && !done) setP(0);
  }
  useEffect(() => {
    const el = track.current;
    if (!el) return;
    const size = new ResizeObserver(() => setTravel(el.clientWidth - KNOB - INSET * 2));
    size.observe(el);
    return () => size.disconnect();
  }, []);

  const off = disabled || busy || done;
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
      data-busy={(busy && !done) || undefined}
      data-done={done || undefined}
      style={{ "--p": busy || done ? 1 : p, "--travel": `${travel}px` } as React.CSSProperties}
      onPointerMove={move}
      onPointerUp={end}
      onPointerCancel={end}
    >
      <span aria-hidden className="confirm-fill" />
      <span className="confirm-text" role={busy || done ? "status" : undefined}>{done && words ? words[1] : busy && words ? words[0] : children}</span>
      <button
        type="button"
        className="confirm-knob"
        disabled={disabled}
        aria-busy={busy && !done}
        aria-label={done && words ? words[1] : busy ? (words?.[0] ?? copy.states.working) : children}
        onPointerDown={(e) => {
          if (off) return;
          setDrag(true);
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onClick={press}
      >
        <Icon name={done ? "check" : "right"} size={20} />
      </button>
    </div>
  );
}
