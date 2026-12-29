"use client";
import { useEffect, useRef } from "react";
import { copy } from "@/copy";
import { useApp } from "@/lib/app";

/** One ring for every action: it spins while the network works, then closes into a tick or a cross. */
export function Progress() {
  const { progress, clearProgress } = useApp();
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (progress && !d?.open) d?.showModal();
    if (!progress && d?.open) d.close();
  }, [progress]);
  const words = progress ? (copy.progress[progress.what] ?? [copy.states.working, copy.progressDone]) : null;
  const failed = progress?.phase === "fail";
  return (
    <dialog
      ref={ref}
      aria-label={words?.[0] ?? copy.states.working}
      onCancel={(e) => (failed ? clearProgress() : e.preventDefault())}
      onClick={(e) => failed && e.target === ref.current && clearProgress()}
      className="m-auto w-[min(20rem,calc(100vw-2.5rem))] rounded-[28px] bg-sheet p-0 text-text shadow-2xl backdrop:bg-ink/55 backdrop:backdrop-blur-[2px] open:animate-[rise_.3s_cubic-bezier(.22,1,.36,1)]"
    >
      {progress && words && (
        <div className="grid justify-items-center gap-4 px-6 pb-6 pt-8 text-center" role="status" aria-live="polite">
          <svg className="orbit" data-phase={progress.phase} viewBox="0 0 96 96" aria-hidden>
            <circle className="orbit-track" cx="48" cy="48" r="42" />
            <circle className="orbit-arc" cx="48" cy="48" r="42" />
            <path className="orbit-mark orbit-tick" d="M32 49.5 43 60l22-23" />
            <path className="orbit-mark orbit-cross" d="M36 36l24 24M60 36 36 60" />
          </svg>
          <p className="text-[1.25rem] font-semibold">{failed ? copy.progressFailed : progress.phase === "done" ? words[1] : words[0]}</p>
          {failed && (
            <>
              <p className="-mt-2 text-[0.9375rem] text-quiet">{progress.error}</p>
              <button type="button" className="btn mt-1 w-full" onClick={clearProgress} autoFocus>
                {copy.states.close}
              </button>
            </>
          )}
        </div>
      )}
    </dialog>
  );
}
