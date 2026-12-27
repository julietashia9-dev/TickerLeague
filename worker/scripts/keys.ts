/** Writes .dev.vars from the keys the deploy script made, with new push keys if there are none. */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { webcrypto } from "node:crypto";

const at = new URL("../../.local/keys.json", import.meta.url);
const testing = process.argv.includes("--short");
const vars = new URL(testing ? "../.dev.vars.short" : "../.dev.vars", import.meta.url);
const keys = JSON.parse(readFileSync(at, "utf8")) as Record<string, string>;
if (!keys["push private"]) {
  const pair = await webcrypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign"]);
  keys["push private"] = JSON.stringify(await webcrypto.subtle.exportKey("jwk", pair.privateKey));
  keys["push public"] = Buffer.from(await webcrypto.subtle.exportKey("raw", pair.publicKey)).toString("base64url");
  writeFileSync(at, JSON.stringify(keys, null, 2), { mode: 0o600 });
}
const list = (name: string, n: number) => Array.from({ length: n }, (_, i) => keys[`${name} ${i}`]).join(",");
const out: Record<string, string> = {
  KEEPER: keys.keeper,
  PASS_SIGNER: keys["pass signer"],
  // Each league pays fees from its own accounts. Shared ones trip over each other's transactions.
  RUNNERS: list(testing ? "short runner" : "runner", 4),
  SPONSORS: list(testing ? "short channel" : "channel", 4),
  VAPID_PUBLIC: keys["push public"],
  VAPID_PRIVATE: `'${keys["push private"]}'`,
};
const short = new URL("../../.local/short.json", import.meta.url);
if (testing && existsSync(short)) {
  out.LEAGUE = `'${JSON.stringify(JSON.parse(readFileSync(short, "utf8")))}'`;
}
writeFileSync(vars, Object.entries(out).map(([k, x]) => `${k}=${x}`).join("\n") + "\n", { mode: 0o600 });
console.log(testing ? "wrote .dev.vars.short" : "wrote .dev.vars");
