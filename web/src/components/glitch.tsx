"use client";
import { useEffect, useState } from "react";

/** One word that glitches into another and back. Screen readers get the first, and so does anyone who asked for less motion. */
export function Glitch({ words }: { words: readonly string[] }) {
  const [at, setAt] = useState(0);
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = setInterval(() => !document.hidden && setAt((n) => (n + 1) % words.length), 2600);
    return () => clearInterval(t);
  }, [words.length]);
  return (
    <>
      <span className="sr-only">{words[0]}</span>
      <span key={at} aria-hidden data-word={words[at]} className="glitch">{words[at]}</span>
    </>
  );
}
