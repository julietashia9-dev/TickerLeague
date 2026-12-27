// Opens every screen at five widths, light and dark, and checks that it fits, has no errors, has
// names on its controls and targets big enough to tap, and can be walked through by keyboard.
//   node tests/screens.mjs [folder with state.json for a signed-in player; pictures go there too]
import { chromium } from "@playwright/test";
import { existsSync } from "node:fs";
const out = process.argv[2];
const base = process.env.APP ?? "http://localhost:3000";
const PATHS = ["/", "/signin", "/matchday", "/squad", "/result", "/table", "/divisions", "/me", "/manager?id=" + (process.env.MANAGER ?? ""), "/following", "/followers", "/leagues", "/asset/xlm", "/replay", "/rules", "/proof", "/settings", "/season-end", "/go-real", "/add-money", "/status", "/stats", "/history", "/overall", "/calendar"];
const WIDTHS = (process.env.WIDTHS ?? "360,390,430,768,1440").split(",").map(Number);
const state = out && existsSync(`${out}/state.json`) ? `${out}/state.json` : undefined;
const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome" });
const found = new Set();
const jobs = WIDTHS.flatMap((w) => ["light", "dark"].map((theme) => [w, theme]));
async function run([width, theme]) {
  const context = await browser.newContext({ viewport: { width, height: width < 700 ? 844 : 900 }, colorScheme: theme, storageState: state, reducedMotion: "reduce" });
  const page = await context.newPage();
  await page.addInitScript(() => localStorage.setItem("whats-new", "99"));
  let at = "";
  const say = (what) => found.add(`${at} ${what}`);
  page.on("pageerror", (e) => say(`error: ${String(e).slice(0, 160)}`));
  page.on("console", (m) => m.type() === "error" && say(`console: ${m.text().slice(0, 160)}`));
  for (const path of PATHS) {
    at = path;
    await page.goto(base + path, { waitUntil: "load" });
    await page.waitForSelector("h1", { timeout: 6_000 }).catch(() => null);
    await page.waitForTimeout(500);
    const bad = await page.evaluate(() => {
      const list = [];
      const wide = document.documentElement.scrollWidth - innerWidth;
      if (wide > 0) list.push(`scrolls sideways by ${wide} at ${innerWidth}`);
      if (!document.querySelector("h1")) list.push("has no h1");
      for (const el of document.querySelectorAll("main a, main button, main input:not(.sr-only), main select, nav a")) {
        const r = el.getBoundingClientRect();
        if (!r.width || getComputedStyle(el).display === "inline") continue;
        const name = el.getAttribute("aria-label") ?? el.textContent?.trim();
        if (!name && !el.labels?.length && !el.title) list.push(`unnamed ${el.outerHTML.slice(0, 90)}`);
        if (r.height < 43.5) list.push(`small target "${name?.slice(0, 30)}" ${Math.round(r.height)}px`);
        if (el.scrollWidth > el.clientWidth + 2 && getComputedStyle(el).overflow === "visible") list.push(`text spills from "${name?.slice(0, 30)}" at ${innerWidth}`);
      }
      const rgb = (c) => { const x = document.createElement("canvas").getContext("2d"); x.fillStyle = c; x.fillRect(0, 0, 1, 1); return x.getImageData(0, 0, 1, 1).data; };
      const lum = ([r, g, b]) => [r, g, b].map((v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
      for (const el of document.querySelectorAll("p, span, dt, dd, h1, h2, a, button, li")) {
        if (![...el.childNodes].some((n) => n.nodeType === 3 && n.data.trim()) || !el.getClientRects().length || el.closest(".pitch, :disabled, svg, [aria-hidden]")) continue;
        let up = el, back = null, clear = false;
        for (; up; up = up.parentElement) {
          const s = getComputedStyle(up);
          if (s.backgroundImage !== "none" || +s.opacity < 1) { clear = true; break; }
          const c = rgb(s.backgroundColor);
          if (c[3] === 255) { back = c; break; }
          if (c[3] > 0) { clear = true; break; }
        }
        if (clear || !back) continue;
        const s = getComputedStyle(el), c = rgb(s.color);
        if (c[3] < 255) continue;
        const [a, b] = [lum(c), lum(back)].sort((x, y) => y - x);
        const need = parseFloat(s.fontSize) >= 24 || (parseFloat(s.fontSize) >= 18.6 && +s.fontWeight >= 700) ? 3 : 4.5;
        if ((a + 0.05) / (b + 0.05) < need - 0.05) list.push(`low contrast ${((a + 0.05) / (b + 0.05)).toFixed(1)} "${el.textContent.trim().slice(0, 30)}" ${document.documentElement.dataset.theme}`);
      }
      return list;
    });
    bad.forEach(say);
    if (width === 390 && theme === "light") {
      let steps = 0;
      const seen = new Set();
      for (; steps < 60; steps++) {
        await page.keyboard.press("Tab");
        const here = await page.evaluate(() => {
          const el = document.activeElement;
          if (!el || el === document.body) return null;
          el.dataset.walk ??= String(Math.random());
          const s = getComputedStyle(el.classList.contains("sr-only") ? (el.nextElementSibling ?? el) : el);
          return [el.dataset.walk, s.outlineStyle !== "none" || s.boxShadow !== "none", el.outerHTML.slice(0, 80)];
        });
        if (!here || seen.has(here[0])) break;
        seen.add(here[0]);
        if (!here[1]) say(`no focus ring on ${here[2]}`);
      }
      if (!seen.size) say("can't be reached by keyboard");
    }
    if (out && process.env.SHOOT?.split(",").includes(`${width}${theme}`)) await page.screenshot({ path: `${out}/s_${path.replace(/\W+/g, "_")}_${width}${theme}.png`, fullPage: true });
  }
  await context.close();
}
const queue = [...jobs];
await Promise.all(Array.from({ length: 3 }, async () => { for (let j; (j = queue.shift()); ) await run(j); }));
await browser.close();
console.log([...found].sort().join("\n") || "every screen passes");
process.exit(found.size ? 1 : 0);
