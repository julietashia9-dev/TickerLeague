/** The eight assets, in the contracts' order. An asset's number is its place in this list. */
export type Position = "Keeper" | "Defender" | "Midfielder" | "Forward";

export interface Asset {
  id: number;
  code: string;
  name: string;
  position: Position;
  what: string;
  issuer: string;
  /** Who can stop this token moving. */
  freeze: string;
  logo: string;
}

const asset = (
  id: number, code: string, name: string, position: Position, what: string, issuer: string, freeze: string,
): Asset => ({ id, code, name, position, what, issuer, freeze, logo: `/assets/${code.toLowerCase()}.${code === "USDC" || code === "XLM" ? "svg" : "png"}` });

export const ASSETS: Asset[] = [
  asset(0, "USDC", "USD Coin", "Keeper", "Circle’s dollar", "Circle", "Circle can freeze it"),
  asset(1, "PYUSD", "PayPal USD", "Keeper", "PayPal’s dollar", "Paxos, for PayPal", "Paxos can freeze it"),
  asset(2, "USDY", "Ondo US Dollar Yield", "Defender", "US Treasuries, from Ondo", "Ondo", "Ondo can freeze it"),
  asset(3, "TESOURO", "Etherfuse TESOURO", "Defender", "Brazilian government bonds", "Etherfuse", "Etherfuse can freeze it"),
  asset(4, "EURC", "Euro Coin", "Midfielder", "Circle’s euro", "Circle", "Circle can freeze it"),
  asset(5, "CETES", "Etherfuse CETES", "Midfielder", "Mexican government bills", "Etherfuse", "Etherfuse can freeze it"),
  asset(6, "XLM", "Lumens", "Forward", "Stellar’s own coin", "Stellar", "Nobody can freeze it"),
  asset(7, "SolvBTC", "Solv Protocol Bitcoin", "Forward", "Bitcoin, wrapped by Solv", "Solv Protocol", "Solv can freeze it"),
];

export const POSITIONS: Position[] = ["Forward", "Midfielder", "Defender", "Keeper"];
/** The euro barely moves, but it does move. It drops in behind the forwards and passes for a dollar. */
const EURO = 4;
export const positionOf = (id: number) => (id === EURO ? "False 9" : ASSETS[id].position);
export const tagOf = (id: number) => (id === EURO ? "F9" : SHORT[ASSETS[id].position]);

/** How a position is written on the pitch. */
const SHORT: Record<Position, string> = { Forward: "FWD", Midfielder: "MID", Defender: "DEF", Keeper: "GK" };
export const isKeeper = (id: number) => id < 2;
export const isDefender = (id: number) => id === 2 || id === 3;
