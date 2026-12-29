/** Two ways to sign: a passkey that opens a smart account, or an address in a Stellar wallet. */
import { Address, authorizeEntry, hash, scValToNative, StrKey, xdr } from "@stellar/stellar-sdk";
import type { ModuleInterface } from "@creit.tech/stellar-wallets-kit/types";
import type { SmartAccountKit } from "smart-account-kit";
import { brand } from "@/config/brand";
import { site } from "@/config/site";
import { rememberHandle, rpId } from "./passkey";
import { ask } from "./service";
import { WALLETS, type WalletId } from "./wallets";
import { call, league, Refused, server, simulate, v, type Val } from "./chain";

export interface Session {
  kind: "passkey" | "wallet";
  address: string;
  /** Which wallet holds the address. Varial if it isn't said. */
  wallet?: WalletId;
  /** Which of the account's rules this passkey belongs to. A backup has its own. */
  rule?: number;
  /** The passkey's public id, so a reload doesn't have to ask which one to use. */
  passkey?: string;
}
const KEEP = "session";
const HOUR_OF_LEDGERS = 720;

let kit: Promise<SmartAccountKit> | null = null;
function passkeys(): Promise<SmartAccountKit> {
  kit ??= Promise.all([import("smart-account-kit"), import("@simplewebauthn/browser")]).then(
    ([{ SmartAccountKit, IndexedDBStorage }, { startRegistration, startAuthentication }]) =>
      new SmartAccountKit({
        // The kit labels each passkey with the app name and the time it was made, and the browser repeats
        // that label on every sign-in. Call it by the league's name; it takes the manager name once chosen.
        webAuthn: {
          startRegistration: ({ optionsJSON, ...rest }) => {
            rememberHandle(optionsJSON.user.id);
            return startRegistration({ ...rest, optionsJSON: { ...optionsJSON, user: { ...optionsJSON.user, name: brand.name, displayName: brand.name } } });
          },
          startAuthentication,
        },
        rpcUrl: league.rpc[0],
        networkPassphrase: league.passphrase,
        accountWasmHash: site.accountHash,
        webauthnVerifierAddress: site.verifier,
        relayerUrl: `${site.service}/relay`,
        rpName: brand.name,
        rpId: rpId(),
        storage: new IndexedDBStorage(),
        sessionExpiryMs: 90 * 86_400_000,
      }),
  );
  return kit;
}
const modules = {
  varial: async () => new (await import("@creit.tech/stellar-wallets-kit/modules/varial")).VarialModule(),
  hana: async () => new (await import("@creit.tech/stellar-wallets-kit/modules/hana")).HanaModule(),
  klever: async () => new (await import("@creit.tech/stellar-wallets-kit/modules/klever")).KleverModule(),
  onekey: async () => new (await import("@creit.tech/stellar-wallets-kit/modules/onekey")).OneKeyModule(),
  scopuly: async () => new (await import("@creit.tech/stellar-wallets-kit/modules/scopuly")).ScopulyModule(),
};
const wallet = (id: WalletId = "varial"): Promise<ModuleInterface> => modules[id]();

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
const fromBase64Url = (id: string) => Uint8Array.from(atob(id.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

/** The address an account opened with this passkey was given: the kit's deployer, salted with the passkey's id. */
function firstAddressOf(deployer: string, credentialId: string): string {
  const preimage = xdr.HashIdPreimage.envelopeTypeContractId(
    new xdr.HashIdPreimageContractId({
      networkId: hash(Buffer.from(league.passphrase)),
      contractIdPreimage: xdr.ContractIdPreimage.contractIdPreimageFromAddress(
        new xdr.ContractIdPreimageFromAddress({ address: Address.fromString(deployer).toScAddress(), salt: hash(Buffer.from(fromBase64Url(credentialId))) }),
      ),
    }),
  );
  return StrKey.encodeContract(hash(preimage.toXDR()));
}

/** Whether a contract runs the smart-account code this app opens accounts with. */
async function isAccount(contractId: string): Promise<boolean> {
  try {
    const entry = await server.getContractData(contractId, xdr.ScVal.scvLedgerKeyContractInstance());
    if (entry.val.type !== "contractData" || entry.val.contractData.val.type !== "scvContractInstance") return false;
    const code = entry.val.contractData.val.instance.executable;
    return code.type === "contractExecutableWasm" && code.wasmHash.toXDR("hex") === site.accountHash;
  } catch (e) {
    // Only "there is no such contract" means no. A dropped connection must not read as a lost account.
    if ((e as { code?: number }).code === 404) return false;
    throw e;
  }
}

/**
 * Points the kit at an account. The kit's own connect only accepts a passkey that opened the account in a way
 * its indexer has recorded, which ours never are, so a new phone or a backup passkey would be turned away.
 */
async function attach(k: SmartAccountKit, contractId: string, credentialId: string) {
  if (k.isConnected && k.contractId === contractId && k.credentialId === credentialId) return;
  (k as unknown as { setConnectedState(contract: string, credential: string): void }).setConnectedState(contractId, credentialId);
}

/**
 * Signs in with a passkey the player has just approved with, on this phone or a new one. The account is the one it opened, or, for a backup, the one the indexer says lists it; either way the chain must show it
 * runs our account code and holds this passkey in one of its rules.
 */
export async function openWith(credentialId: string): Promise<Session> {
  const k = await passkeys();
  const listed = await k.discoverContractsByCredential(credentialId).catch(() => null);
  const candidates = [...new Set([firstAddressOf(k.deployerPublicKey, credentialId), ...(listed ?? []).map((c) => c.contract_id)])];
  for (const address of candidates) {
    if (!(await isAccount(address))) continue;
    await attach(k, address, credentialId);
    const rule = await ruleOf(credentialId);
    if (rule !== null) return keep({ kind: "passkey", address, passkey: credentialId, rule });
  }
  await k.disconnect();
  throw new Error("No account was found for that passkey.");
}
/** The rule of the connected account that holds this passkey, or null if none does. */
async function ruleOf(credentialId: string): Promise<number | null> {
  const bytes = fromBase64Url(credentialId);
  const rules = await (await passkeys()).rules.list();
  const ends = (data: Uint8Array) => data.length >= bytes.length && bytes.every((b, i) => data[data.length - bytes.length + i] === b);
  const mine = rules.find((r) => r.signers.some((x) => {
    const data = (x.values as readonly unknown[])[1];
    return data instanceof Uint8Array && ends(data);
  }));
  return mine?.id ?? null;
}
/** The wallet is set to a different network from the league. */
export class WrongNetwork extends Error {}

export async function connectWallet(id: WalletId): Promise<Session> {
  const w = await wallet(id);
  const { address } = await w.getAddress();
  // Hana and OneKey can't say which network they're on. A signature for the wrong one is refused below.
  const on = await w.getNetwork().catch(() => null);
  if (on && on.networkPassphrase !== league.passphrase) throw new WrongNetwork();
  // An address that has never been used here has to be opened before it can approve anything.
  await ask("open", { address });
  return keep({ kind: "wallet", address, wallet: id });
}
/** Adds a second passkey as a rule of its own, so either one alone opens the account. */
export async function addBackup(s: Session, name?: string): Promise<void> {
  const k = await passkeys();
  await attach(k, s.address, s.passkey!);
  const { createDefaultContext, createWebAuthnSigner } = await import("smart-account-kit");
  const made = await k.credentials.create({ appName: brand.name, nickname: name ? `${name} backup` : "Backup" });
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
    await attach(k, s.address, s.passkey!);
    return k.signAuthEntry(entry.toXdr("base64"), { contextRuleIds: Array(callsIn(entry.rootInvocation)).fill(s.rule ?? 0) });
  }
  const w = await wallet(s.wallet);
  const until = (await server.getLatestLedger()).sequence + HOUR_OF_LEDGERS;
  const signed = await authorizeEntry(
    entry,
    async (preimage) => {
      const { signedAuthEntry } = await w.signAuthEntry(preimage.toXdr("base64"), {
        address: s.address, networkPassphrase: league.passphrase,
      });
      const signature = Uint8Array.from(atob(signedAuthEntry), (c) => c.charCodeAt(0));
      if (signature.length !== 64) throw new Error(`${WALLETS[s.wallet ?? "varial"]} didn’t send back an approval we can use.`);
      return { signature: signature as never, publicKey: s.address };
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
  if (s.kind === "passkey" || to !== s.address) return;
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
  const out = await ask<{ success: boolean; hash: string; value: unknown; error?: string; code?: number | null; pending?: boolean }>("relay", {
    func: func.toXdr("base64"), auth,
  });
  // Sent but slow: watch it land rather than send it again, which could do it twice.
  if (out?.pending) return landed(out.hash);
  if (!out?.success) throw new Refused(out?.error ?? "", out?.code);
  return { hash: out.hash, value: out.value };
}

async function landed(hash: string): Promise<Done> {
  for (let i = 0; i < 120; i++) {
    await new Promise((r) => setTimeout(r, 2_000));
    const got = await server.getTransaction(hash).catch(() => null);
    if (got?.status === "SUCCESS") return { hash, value: got.returnValue ? scValToNative(got.returnValue) : null };
    if (got?.status === "FAILED") throw new Refused("That didn’t go through.", null);
  }
  throw new Refused("It’s taking longer than usual. Check your balance before trying again.", null);
}
