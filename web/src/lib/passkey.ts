/** Asking the browser for a passkey. Kept apart from the wallet code so a tap can ask at once. */

import { installed } from "./install";

const fromBase64Url = (id: string) => Uint8Array.from(atob(id.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const toBase64Url = (b: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

/** Whether this browser can say "no passkey here" by itself, without showing the player anything. */
async function canLook(): Promise<boolean> {
  const ask = (globalThis.PublicKeyCredential as unknown as { getClientCapabilities?: () => Promise<Record<string, boolean>> } | undefined)?.getClientCapabilities;
  return !!(await ask?.call(PublicKeyCredential).catch(() => null))?.immediateGet;
}

/** The id of the passkey the player approves with. Give one to ask for that passkey only. */
export async function askPasskey(only?: string, quiet = false): Promise<string> {
  const got = (await navigator.credentials.get({
    publicKey: {
      challenge: crypto.getRandomValues(new Uint8Array(32)), rpId: location.hostname, userVerification: "required", timeout: 60_000,
      ...(only && { allowCredentials: [{ type: "public-key" as const, id: fromBase64Url(only) }] }),
    },
    ...(quiet && { uiMode: "immediate" }),
  } as CredentialRequestOptions)) as PublicKeyCredential | null;
  if (!got) throw new Error("No account was found for that passkey.");
  clearLabel(got);
  return toBase64Url(got.rawId);
}

/**
 * Passkeys made before 28 December carry a "TickerLeague — date, time" label that the phone repeats on every
 * sign-in. Where the browser can (Chrome with Google Password Manager), tell it the label is now blank.
 */
function clearLabel(got: PublicKeyCredential) {
  const handle = (got.response as AuthenticatorAssertionResponse).userHandle;
  const signal = (PublicKeyCredential as unknown as { signalCurrentUserDetails?: (o: object) => Promise<void> }).signalCurrentUserDetails;
  if (!handle || !signal) return;
  signal.call(PublicKeyCredential, { rpId: location.hostname, userId: toBase64Url(handle), name: "", displayName: "" }).catch(() => {});
}

/** Asks only if this phone holds a passkey for the league. Null if it doesn't, can't tell, or the player said no. */
export async function lookForPasskey(): Promise<string | null> {
  if (!(await canLook())) {
    // Safari can't look first. But an app opened from the home screen was put there by someone with an account.
    return installed() ? askPasskey().catch(() => null) : null;
  }
  return askPasskey(undefined, true).catch(() => null);
}

/** Once for each time the app is opened: whether the player has already been let in. */
const OPEN = "open";
export const isOpen = () => sessionStorage.getItem(OPEN) === "1";
export const setOpen = () => sessionStorage.setItem(OPEN, "1");
