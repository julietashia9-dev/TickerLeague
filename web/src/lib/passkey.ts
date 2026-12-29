/** Asking the browser for a passkey. Kept apart from the wallet code so a tap can ask at once. */

import { brand } from "@/config/brand";
import { installed } from "./install";

/** One place for the passkey's site, so making and using a passkey can never ask for different ones. */
export const rpId = () => location.hostname;

/** The name the phone shows on the passkey: the manager name once there is one, the league's name until then. */
const NAMED = "passkey-name";
const HANDLE = "passkey-user";
export const rememberHandle = (id: string) => localStorage.setItem(HANDLE, id);

/** Tells the phone the passkey's new name, where the browser lets a site do that. */
function label(userId: string, name: string) {
  const signal = (PublicKeyCredential as unknown as { signalCurrentUserDetails?: (o: object) => Promise<void> }).signalCurrentUserDetails;
  if (!signal || !name) return;
  signal.call(PublicKeyCredential, { rpId: rpId(), userId, name, displayName: name }).catch(() => {});
}
/** Called once the manager name is chosen. */
export function namePasskey(name: string) {
  if (!name) return;
  localStorage.setItem(NAMED, name);
  const handle = localStorage.getItem(HANDLE);
  if (handle) label(handle, name);
}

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
      challenge: crypto.getRandomValues(new Uint8Array(32)), rpId: rpId(), userVerification: "required", timeout: 60_000,
      ...(only && { allowCredentials: [{ type: "public-key" as const, id: fromBase64Url(only) }] }),
    },
    ...(quiet && { uiMode: "immediate" }),
  } as CredentialRequestOptions)) as PublicKeyCredential | null;
  if (!got) throw new Error("No account was found for that passkey.");
  relabel(got);
  return toBase64Url(got.rawId);
}

/** Older passkeys carry a blank or dated label. On sign-in, give them the manager name, or the league's. */
function relabel(got: PublicKeyCredential) {
  const handle = (got.response as AuthenticatorAssertionResponse).userHandle;
  if (!handle) return;
  const id = toBase64Url(handle);
  rememberHandle(id);
  label(id, localStorage.getItem(NAMED) ?? brand.name);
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
