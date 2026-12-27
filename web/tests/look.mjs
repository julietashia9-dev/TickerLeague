// Takes pictures of the app with a throwaway passkey account: node tests/look.mjs <out folder> [path ...]
import { chromium } from "@playwright/test";
import { existsSync } from "node:fs";
const [, , out, ...paths] = process.argv;
const base = process.env.APP ?? "http://localhost:3000";
const state = `${out}/state.json`;
const width = +(process.env.W ?? 390);
const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome" });
const page = await browser.newPage({
  viewport: { width, height: width < 700 ? 844 : 900 }, colorScheme: process.env.DARK ? "dark" : "light",
  storageState: existsSync(state) ? state : undefined,
});
const errors = [];
page.on("console", (m) => m.type() === "error" && errors.push(m.text().slice(0, 300)));
page.on("pageerror", (e) => errors.push(String(e).slice(0, 400)));
for (const p of paths) {
  await page.goto(base + p, { waitUntil: "load" });
  await page.waitForTimeout(+(process.env.WAIT ?? 3000));
  await page.screenshot({ path: `${out}/${p.replace(/\W+/g, "_")}${width}${process.env.DARK ? "d" : ""}.png`, fullPage: !!process.env.FULL });
}
const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
console.log(wide > 0 ? `scrolls sideways by ${wide}` : "fits", errors.length ? [...new Set(errors)].slice(0, 6) : "no errors");
await browser.close();
