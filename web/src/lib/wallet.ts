/** Two ways to sign: a passkey that opens a smart account, or a Stellar address in Varial. */
import { authorizeEntry, xdr } from "@stellar/stellar-sdk";
import type { SmartAccountKit } from "smart-account-kit";
import { brand } from "@/config/brand";
import { site } from "@/config/site";
import { ask } from "./service";
import { call, league, Refused, server, simulate, v, type Val } from "./chain";

export interface Session {
  kind: "passkey" | "varial";
  address: string;
  /** Which of the account's rules this passkey belongs to. A backup has its own. */
  rule?: number;
  /** The passkey's public id, so a reload doesn't have to ask which one to use. */
  passkey?: string;
}
const KEEP = "session";
const HOUR_OF_LEDGERS = 720;

let kit: Promise<SmartAccountKit> | null = null;
function passkeys(): Promise<SmartAccountKit> {
  kit ??= import("smart-account-kit").then(
    ({ SmartAccountKit, IndexedDBStorage }) =>
      new SmartAccountKit({
        rpcUrl: league.rpc[0],
        networkPassphrase: league.passphrase,
        accountWasmHash: site.accountHash,
        webauthnVerifierAddress: site.verifier,
        relayerUrl: `${site.service}/relay`,
        rpName: brand.name,
        storage: new IndexedDBStorage(),
        sessionExpiryMs: 90 * 86_400_000,
      }),
  );
  return kit;
}
async function varial() {
  const [{ StellarWalletsKit }, { VarialModule, VARIAL_ID }, { Networks }] = await Promise.all([
    import("@creit.tech/stellar-wallets-kit/sdk"),
    import("@creit.tech/stellar-wallets-kit/modules/varial"),
    import("@creit.tech/stellar-wallets-kit/types"),
  ]);
  StellarWalletsKit.init({ modules: [new VarialModule()], selectedWalletId: VARIAL_ID, network: Networks.TESTNET });
  return StellarWalletsKit;
}

const keep = (s: Session) => {
  localStorage.setItem(KEEP, JSON.stringify(s));
  return s;
};
export const lastSession = (): Session | null => JSON.parse(localStorage.getItem(KEEP) ?? "null");

export async function createPasskey(): Promise<Session> {
  const made = await (await passkeys()).createWallet(brand.name, brand.name, { autoSubmit: true });
  const sent = (made as { submitResult?: { success: boolean; error?: { message: string } } }).submitResult;
  if (sent && !sent.success) throw new Error(sent.error?.message ?? "The account couldn’t be opened.");
  return keep({ kind: "passkey", address: made.contractId, passkey: made.credentialId });
}
export async function usePasskeyAgain(): Promise<Session> {
  const got = await (await passkeys()).connectWallet({ prompt: true });
  if (!got) throw new Error("No account was found for that passkey.");
  return keep({ kind: "passkey", address: got.contractId, passkey: got.credentialId, rule: await ruleOf(got.credentialId) });
}
async function ruleOf(credentialId: string): Promise<number> {
  const bytes = atob(credentialId.replace(/-/g, "+").replace(/_/g, "/"));
  const rules = await (await passkeys()).rules.list();
  const mine = rules.find((r) =>
    r.signers.some((x) => {
      const data = (x.values as readonly unknown[])[1];
      return data instanceof Uint8Array && String.fromCharCode(...data.slice(-bytes.length)) === bytes;
    }),
  );
  return mine?.id ?? 0;
}
/** Varial is set to a different network from the league. */
export class WrongNetwork extends Error {}

export async function connectVarial(): Promise<Session> {
  const w = await varial();
  const { address } = await w.fetchAddress();
  const { networkPassphrase } = await w.getNetwork();
  if (networkPassphrase !== league.passphrase) throw new WrongNetwork();
  // An address that has never been used here has to be opened before it can approve anything.
  await ask("open", { address });
  return keep({ kind: "varial", address });
}
/** Adds a second passkey as a rule of its own, so either one alone opens the account. */
export async function addBackup(s: Session): Promise<void> {
  const k = await passkeys();
  if (!k.isConnected) await k.connectWallet({ contractId: s.address, credentialId: s.passkey });
  const { createDefaultContext, createWebAuthnSigner } = await import("smart-account-kit");
  const made = await k.credentials.create({ appName: brand.name, nickname: "Backup" });
  const signer = createWebAuthnSigner(site.verifier, made.publicKey, made.credentialId);
  const done = await k.signAndSubmitAdmin(await k.rules.add(createDefaultContext(), "Backup", [signer], new Map()));
  if (!done.success) throw new Error("The backup wasn’t added.");
}
export async function signOut(s: Session): Promise<void> {
  localStorage.removeItem(KEEP);
  if (s.kind === "passkey") await (await passkeys()).disconnect();
}

/** A smart account checks a rule for every call in the tree it's approving. */
const callsIn = (i: xdr.SorobanAuthorizedInvocation): number => i.subInvocations.reduce((n, x) => n + callsIn(x), 1);

async function sign(s: Session, entry: xdr.SorobanAuthorizationEntry): Promise<string> {
  if (s.kind === "passkey") {
    const k = await passkeys();
    if (!k.isConnected) await k.connectWallet({ contractId: s.address, credentialId: s.passkey });
    return k.signAuthEntry(entry.toXdr("base64"), { contextRuleIds: Array(callsIn(entry.rootInvocation)).fill(s.rule ?? 0) });
  }
  const w = await varial();
  const until = (await server.getLatestLedger()).sequence + HOUR_OF_LEDGERS;
  const signed = await authorizeEntry(
    entry,
    async (preimage) => {
      const { signedAuthEntry } = await w.signAuthEntry(preimage.toXdr("base64"), {
        address: s.address, networkPassphrase: league.passphrase,
      });
      return { signature: Uint8Array.from(atob(signedAuthEntry), (c) => c.charCodeAt(0)) as never, publicKey: s.address };
    },
    until,
    league.passphrase,
  );
  return signed.toXdr("base64");
}

export interface Done {
  hash: string;
  value: unknown;
}

/** One action: work out what needs approving, have the player approve it, send it. */
/** Lets the connected wallet hold assets it never has, so a withdrawal has somewhere to land. */
export async function makeRoom(s: Session, to: string, assets: number[]): Promise<void> {
  if (s.kind !== "varial" || to !== s.address) return;
  for (const i of assets) {
    // Nothing to sign means the wallet can hold it already.
    const sim = await simulate(call(league.tokens[i], "trust", [v.addr(to)]));
    if (sim.result?.auth.length) await act(s, league.tokens[i], "trust", [v.addr(to)]);
  }
}

export async function act(s: Session, to: string, fn: string, args: Val[]): Promise<Done> {
  const func = call(to, fn, args);
  const sim = await simulate(func);
  const auth: string[] = [];
  for (const entry of sim.result?.auth ?? []) auth.push(await sign(s, entry));
  const out = await ask<{ success: boolean; hash: string; value: unknown; error?: string; code?: number | null }>("relay", {
    func: func.toXdr("base64"), auth,
  });
  if (!out?.success) throw new Refused(out?.error ?? "", out?.code);
  return { hash: out.hash, value: out.value };
}
