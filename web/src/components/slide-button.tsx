import { Icon } from "./icons";

/** A white pill whose arrow leaves on the right and comes back in from the left, behind the words. */
export function SlideButton({ busy, onClick, children }: { busy: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" disabled={busy} aria-busy={busy} onClick={onClick} className="slide-btn">
      <span aria-hidden className="slide-in"><Icon name="right" size={18} /></span>
      <span className="slide-text">{children}</span>
      <span aria-hidden className="slide-out"><Icon name="right" size={18} /></span>
    </button>
  );
}
