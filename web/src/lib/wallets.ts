/** The Stellar wallets that can approve a single action, which is all this game ever asks a wallet for. */
export const WALLETS = { varial: "Varial", hana: "Hana", klever: "Klever", onekey: "OneKey", scopuly: "Scopuly" } as const;
export type WalletId = keyof typeof WALLETS;

/** The ones in this browser. Varial is always offered, and says so itself if it's missing. */
export function walletsHere(): WalletId[] {
  const w = window as unknown as Record<string, { stellar?: unknown } | undefined>;
  const here: [WalletId, unknown][] = [
    ["hana", w.hanaWallet?.stellar], ["klever", w.kleverWallet?.stellar], ["onekey", w.$onekey?.stellar], ["scopuly", w.scopuly],
  ];
  return ["varial", ...here.filter(([, there]) => there).map(([id]) => id)];
}
