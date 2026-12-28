// A new player's first minutes, then everything else they can do, with a passkey held by the browser: node tests/newcomer.mjs <out folder>
import { execFileSync } from "node:child_process";
import { chromium } from "@playwright/test";
const out = process.argv[2];
const base = process.env.APP ?? "http://localhost:3000";
const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome" });
const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
// The What's New panel would cover the screens this test taps through.
await page.addInitScript(() => localStorage.setItem("whats-new", "99"));
const cdp = await page.context().newCDPSession(page);
await cdp.send("WebAuthn.enable");
const { authenticatorId: phone } = await cdp.send("WebAuthn.addVirtualAuthenticator", {
  options: { protocol: "ctap2", transport: "internal", hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true },
});
page.on("console", (m) => ["error", "warning"].includes(m.type()) && console.log("  console:", m.text().slice(0, 400)));
page.on("pageerror", (e) => console.log("  page error:", String(e).slice(0, 400)));
page.on("response", async (r) => {
  if (r.url().includes("/relay")) console.log("  relay:", r.status(), (await r.text()).slice(0, 260));
});
/** Waits until the open sheet has stopped sliding, so a picture shows where it comes to rest. */
const still = async () => {
  const sheet = page.getByRole("dialog").last();
  let last = "";
  for (let i = 0; i < 40; i++) {
    const box = JSON.stringify(await sheet.boundingBox());
    if (box === last) return;
    last = box;
    await page.waitForTimeout(100);
  }
};
const step = async (name, run) => {
  const from = Date.now();
  try {
    await run();
    console.log(`${name}: ${((Date.now() - from) / 1000).toFixed(1)}s`);
  } catch (e) {
    await page.screenshot({ path: `${out}/stuck.png` });
    console.log(`${name} FAILED: ${String(e).slice(0, 300)}`, await page.locator('[role="alert"]').allTextContents());
    await browser.close();
    process.exit(1);
  }
};
const name = `Fan${Date.now().toString(36).slice(-6)}`;
await step("passkey account", async () => {
  await page.goto(`${base}/signin`);
  await page.getByRole("button", { name: "Create a passkey" }).click();
  await page.waitForURL("**/name", { timeout: 40_000 });
});
await step("name and vault", async () => {
  await page.getByLabel("Manager name").fill(name);
  await page.getByRole("button", { name: "Continue" }).click();
  await page.screenshot({ path: `${out}/name-league.png` });
  await page.getByRole("button", { name: /Premier League/ }).click();
  await page.getByPlaceholder("Find a club").fill("arsen");
  await page.getByRole("button", { name: "Arsenal" }).click();
  await page.screenshot({ path: `${out}/name-club.png` });
  await page.getByRole("button", { name: "Continue" }).click();
  await page.screenshot({ path: `${out}/name-ready.png` });
  await page.getByRole("button", { name: "Open my vault" }).click();
  await page.waitForURL("**/squad", { timeout: 40_000 });
});
await step("first squad", async () => {
  await page.getByRole("heading", { name: "Pick your first squad" }).waitFor({ timeout: 20_000 });
  // A first squad offers a ready-made style; this player keeps the one they were given.
  await page.getByRole("dialog").getByText("Want help with your first squad?").waitFor({ timeout: 20_000 });
  await still();
  await page.screenshot({ path: `${out}/help.png` });
  await page.getByRole("button", { name: "I’ll pick myself" }).click();
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${out}/first.png`, fullPage: true });
  await page.getByRole("button", { name: "Lock squad" }).click();
  await page.waitForURL("**/matchday", { timeout: 40_000 });
});
await step("seal the next one", async () => {
  await page.waitForTimeout(3000);
  await page.screenshot({ path: `${out}/matchday.png`, fullPage: true });
  await page.goto(`${base}/squad`);
  await page.getByRole("button", { name: /EURC/ }).first().click();
  await page.getByRole("radio", { name: "30%" }).click();
  await page.screenshot({ path: `${out}/sheet.png` });
  await page.getByRole("button", { name: "Close" }).click();
  await page.getByRole("button", { name: /TESOURO/ }).first().click();
  await page.getByRole("radio", { name: "10%" }).click();
  await page.getByRole("button", { name: "Close" }).click();
  // A swap shows who goes, who comes and what it costs before anything is locked.
  await page.locator("main").getByRole("button", { name: /CETES/ }).first().click();
  await still();
  await page.screenshot({ path: `${out}/facts.png` });
  await page.getByRole("dialog").getByRole("button", { name: /EURC|XLM/ }).first().click();
  await page.getByRole("button", { name: "Lock squad" }).click();
  await page.getByRole("dialog").getByText("Check your transfers").waitFor();
  await still();
  await page.screenshot({ path: `${out}/confirm.png` });
  await page.getByRole("dialog").getByRole("button", { name: "Lock squad" }).click();
  await page.getByText("Locked").first().waitFor({ timeout: 40_000 });
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${out}/sealed.png`, fullPage: true });
});
await page.context().storageState({ path: `${out}/state.json` });
const alert = (text) => page.getByRole("alert").filter({ hasText: text });
await step("daily funds are refused on joining day", async () => {
  await page.goto(`${base}/add-money`);
  await page.getByRole("button", { name: /Get \$1,000/ }).click();
  await alert(/too early/).waitFor({ timeout: 40_000 });
});
await step("money sent to my squad's tagged address", async () => {
  const { vault } = await page.evaluate(async (s) => {
    const who = Object.values(localStorage).map((x) => { try { return JSON.parse(x).address; } catch { return null; } }).find(Boolean);
    return (await fetch(`${s}/player/${who}`)).json();
  }, process.env.SERVICE ?? "http://localhost:8787");
  execFileSync("node", ["--no-warnings", "scripts/try-deposit.ts", vault, "0"], { cwd: new URL("../../worker", import.meta.url) });
  await page.goto(`${base}/add-money`);
  await page.getByText("arrived for My squad").waitFor({ timeout: 20_000 });
  await page.screenshot({ path: `${out}/arrived.png` });
});
await step("make a mini-league", async () => {
  await page.goto(`${base}/leagues`);
  await page.getByRole("button", { name: "Create a mini-league" }).click();
  await page.getByRole("dialog").getByRole("textbox").fill(`${name} and friends`);
  await page.getByRole("dialog").locator("form button.btn-main").click();
  await page.locator("main").getByRole("button", { name: `${name} and friends` }).waitFor({ timeout: 40_000 });
  await page.screenshot({ path: `${out}/mini.png` });
});
await step("rename the mini-league and give it a new code", async () => {
  const sheet = page.getByRole("dialog");
  const before = (await sheet.locator(".num.text-4xl").textContent())?.trim();
  await sheet.getByRole("textbox").fill(`${name} office`);
  await sheet.getByRole("button", { name: "Rename" }).click();
  await page.locator("main").getByRole("button", { name: `${name} office` }).waitFor({ timeout: 40_000 });
  await sheet.getByRole("button", { name: "New code" }).click();
  await sheet.locator(".num.text-4xl").filter({ hasNotText: before }).waitFor({ timeout: 40_000 });
  await page.screenshot({ path: `${out}/mini-owner.png` });
});
await step("follow a manager", async () => {
  await page.goto(`${base}/following`);
  await page.locator("main").getByRole("link", { name: /Compass/ }).click();
  await page.getByRole("button", { name: "Follow this squad" }).click();
  await page.getByRole("dialog").locator('input[inputmode="decimal"]').fill("10");
  await page.screenshot({ path: `${out}/follow.png` });
  await page.getByRole("dialog").locator("form button.btn-main").click();
  await page.getByRole("dialog").waitFor({ state: "hidden", timeout: 40_000 });
  await page.goto(`${base}/following`);
  await page.getByRole("button", { name: "Leave" }).or(page.getByRole("button", { name: /Sell|Stop/ })).first().waitFor({ timeout: 40_000 });
  await page.screenshot({ path: `${out}/following.png` });
});
const myAddress = () => page.evaluate(() => Object.values(localStorage).map((x) => { try { return JSON.parse(x).address; } catch { return null; } }).find(Boolean));
const cash = async () => {
  const row = page.locator("main").getByText("Cash", { exact: true }).locator("..");
  await row.filter({ hasText: "$" }).waitFor({ timeout: 30_000 });
  return (await row.innerText()).replace(/\s+/g, " ");
};
await step("withdraw more cash than I have is refused", async () => {
  await page.goto(`${base}/me`);
  console.log("  ", await cash());
  await page.getByRole("button", { name: "Withdraw" }).click();
  const box = page.getByRole("dialog");
  await box.locator('input[inputmode="decimal"]').fill("1000000");
  await box.locator("input.field.text-sm").fill(await myAddress());
  if (!(await box.locator(".confirm-knob").isDisabled())) throw new Error("the slide is open for more than my cash");
  await page.keyboard.press("Escape");
});
await step("withdraw to my own address", async () => {
  const mine = await myAddress();
  await page.goto(`${base}/me`);
  console.log("  ", await cash());
  await page.getByRole("button", { name: "Withdraw" }).click();
  const box = page.getByRole("dialog");
  await box.locator('input[inputmode="decimal"]').fill("1");
  await box.locator("input.field.text-sm").fill(mine);
  // The slide's knob confirms from the keyboard too.
  await box.locator(".confirm-knob").press("Enter");
  await box.waitFor({ state: "hidden", timeout: 40_000 });
});
// Funding itself passed in the run before this one; here there's only $9 left, under the $10 minimum.
await step("funding more than my cash is refused", async () => {
  await page.goto(`${base}/me`);
  await page.getByRole("button", { name: "Fund Squad" }).click();
  const box = page.getByRole("dialog");
  await box.locator('input[inputmode="decimal"]').fill("10");
  if (!(await box.locator("form button.btn-main").isDisabled())) throw new Error("Fund Squad is open for more than my cash");
  await page.keyboard.press("Escape");
});
await step("send the assets to my own address", async () => {
  const mine = await myAddress();
  await page.goto(`${base}/me`);
  await page.getByRole("button", { name: "Send Assets" }).click();
  const box = page.getByRole("dialog");
  await box.locator("input.field.text-sm").fill(mine);
  await box.locator(".confirm-knob").press("Enter");
  await box.waitFor({ state: "hidden", timeout: 60_000 });
});
await step("play a replay season", async () => {
  await page.goto(`${base}/replay`);
  await page.getByRole("button", { name: "Play out the season" }).click();
  await page.getByRole("button", { name: "Next season" }).waitFor({ timeout: 60_000 });
  await page.screenshot({ path: `${out}/replay.png`, fullPage: true });
});
await step("sign in on a new phone with the same passkey", async () => {
  await page.evaluate(async () => {
    localStorage.clear();
    for (const d of await indexedDB.databases()) indexedDB.deleteDatabase(d.name);
  });
  await page.goto(`${base}/signin`);
  await page.getByRole("button", { name: "My passkey is on another device" }).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/signin"), { timeout: 40_000 });
});
await step("open the app again and sign in from our sheet", async () => {
  await page.evaluate(() => sessionStorage.clear());
  await page.goto(base);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL("**/matchday", { timeout: 40_000 });
});
await step("add a backup passkey", async () => {
  const before = (await cdp.send("WebAuthn.getCredentials", { authenticatorId: phone })).credentials.map((c) => c.credentialId);
  await page.goto(`${base}/settings`);
  await page.getByRole("button", { name: "Add a backup" }).click();
  await page.getByText("Backup added").first().waitFor({ timeout: 40_000 });
  // Lose the first passkey: only the backup is left to open the account.
  for (const credentialId of before) await cdp.send("WebAuthn.removeCredential", { authenticatorId: phone, credentialId });
});
await step("sign back in with only the backup", async () => {
  await page.goto(`${base}/settings`);
  await page.getByRole("button", { name: "Sign out" }).click();
  await page.waitForURL(`${base}/`, { timeout: 20_000 });
  await page.goto(`${base}/signin`);
  await page.getByRole("button", { name: "My passkey is on another device" }).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/signin"), { timeout: 40_000 });
  await page.goto(`${base}/leagues`);
  await page.getByRole("button", { name: "Create a mini-league" }).click();
  await page.getByRole("dialog").getByRole("textbox").fill(`${name} backup`);
  await page.getByRole("dialog").locator("form button.btn-main").click();
  await page.locator("main").getByRole("button", { name: `${name} backup` }).waitFor({ timeout: 40_000 });
});
console.log(name);
await browser.close();
