"use client";
import { useEffect, useState } from "react";

/** One word that quietly gives way to another and back. Screen readers get the first, and so does anyone who asked for less motion. */
export function SwapWord({ words }: { words: readonly string[] }) {
  const [at, setAt] = useState(0);
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = setInterval(() => !document.hidden && setAt((n) => (n + 1) % words.length), 2800);
    return () => clearInterval(t);
  }, [words.length]);
  return (
    <>
      <span className="sr-only">{words[0]}</span>
      <span aria-hidden className="inline-grid">
        {words.map((word, i) => <span key={word} data-on={i === at} className="swap-word">{word}</span>)}
      </span>
    </>
  );
}
