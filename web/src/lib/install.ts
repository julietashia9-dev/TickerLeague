/** Putting the app on the home screen. Chrome hands over a prompt to show later. Safari only has its Share menu. */
interface Prompt extends Event {
  prompt: () => Promise<{ outcome: "accepted" | "dismissed" }>;
}
let held: Prompt | null = null;

/** Chrome offers the prompt once, soon after the page loads, so this has to be listening from the start. */
export function holdInstallPrompt(): () => void {
  const hold = (e: Event) => {
    e.preventDefault();
    held = e as Prompt;
  };
  const drop = () => (held = null);
  addEventListener("beforeinstallprompt", hold);
  addEventListener("appinstalled", drop);
  return () => {
    removeEventListener("beforeinstallprompt", hold);
    removeEventListener("appinstalled", drop);
  };
}

export const installed = () =>
  matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
const isApple = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

/** How this browser can install the app, or null if it can't or already has. */
export function installWay(): "prompt" | "share" | null {
  if (installed()) return null;
  return held ? "prompt" : isApple() ? "share" : null;
}

/** Shows the browser's own question. True if the player said yes. */
export async function install(): Promise<boolean> {
  const asked = held;
  held = null;
  return (await asked?.prompt())?.outcome === "accepted";
}
