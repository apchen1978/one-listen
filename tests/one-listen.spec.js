import { createReadStream, existsSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, resolve as resolvePath } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";

const REPO = resolvePath(fileURLToPath(new URL("..", import.meta.url)));
const MIME = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8" };
let server;
let base;

test.beforeAll(async () => {
  server = createServer((req, res) => {
    const pathname = decodeURIComponent(new URL(req.url || "/", "http://localhost").pathname);
    let file = resolvePath(join(REPO, pathname === "/" ? "/index.html" : pathname));
    if (existsSync(file) && statSync(file).isDirectory()) file = join(file, "index.html");
    if (!file.startsWith(REPO) || !existsSync(file)) { res.writeHead(404); res.end("not found"); return; }
    res.writeHead(200, { "content-type": MIME[extname(file)] || "application/octet-stream", "cache-control": "no-store" });
    createReadStream(file).pipe(res);
  });
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  base = `http://127.0.0.1:${server.address().port}`;
});

test.afterAll(async () => {
  await new Promise((done) => server.close(done));
});

// Let the 28 s piece finish in about a second: every read of performance.now() runs faster.
// The UI's progress and finish both come from performance.now(), so nothing else has to change.
const FAST_TIME = 30;
async function fastTime(page) {
  await page.addInitScript((factor) => {
    const real = performance.now.bind(performance);
    const t0 = real();
    performance.now = () => t0 + (real() - t0) * factor;
  }, FAST_TIME);
}

// Pretend the visitor already spent their listen, with a fixed seed.
async function spent(page, seed = 12345) {
  await page.addInitScript((s) => {
    try { localStorage.setItem("oneListen.v1", JSON.stringify({ seed: s, used: true })); } catch (e) {}
  }, seed);
}

test("opens in Traditional Chinese by default, ?lang=en opens English", async ({ page }) => {
  const problems = [];
  page.on("pageerror", (error) => problems.push(String(error)));
  await page.goto(base + "/");
  await expect(page.locator("html")).toHaveAttribute("lang", "zh-Hant");
  await expect(page.locator("h1")).toHaveText("One Listen");
  await expect(page.locator(".lede")).toHaveText("一首只能聽一次的歌。");
  await expect(page.locator("#play")).toHaveText("聽這一次");
  await expect(page.locator(".sub")).toContainText("全長 28 秒");
  await expect(page.locator(".note")).toContainText("你的「一次」只記在這個瀏覽器");
  await expect(page).toHaveTitle("One Listen — 只聽一次");
  expect(problems).toEqual([]);

  await page.goto(base + "/?lang=en");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page.locator(".lede")).toHaveText("A song that plays once.");
  await expect(page.locator("#play")).toHaveText("Play it once");
  await expect(page.locator(".sub")).toContainText("28 seconds");
  await expect(page.locator(".note")).toContainText("kept in this browser only");
  await expect(page).toHaveTitle("One Listen");
});

test("the toggle switches both ways, is remembered, and ?lang= still wins", async ({ page }) => {
  await page.goto(base + "/");
  await page.locator("#langEn").click();
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page.locator(".lede")).toHaveText("A song that plays once.");
  await expect(page.locator("#langEn")).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#langZh")).toHaveAttribute("aria-pressed", "false");
  expect(await page.evaluate(() => localStorage.getItem("oneListen.lang.v1"))).toBe("en");

  await page.reload();
  await expect(page.locator(".lede")).toHaveText("A song that plays once.");

  await page.goto(base + "/?lang=zh");
  await expect(page.locator("html")).toHaveAttribute("lang", "zh-Hant");
  await expect(page.locator(".lede")).toHaveText("一首只能聽一次的歌。");
  await page.locator("#langEn").click();
  await expect(page.locator(".lede")).toHaveText("A song that plays once.");
  await page.locator("#langZh").click();
  await expect(page.locator(".lede")).toHaveText("一首只能聽一次的歌。");
});

test("pressing play spends the listen, announces playing, then lands on the after card", async ({ page }) => {
  const problems = [];
  page.on("pageerror", (error) => problems.push(String(error)));
  await fastTime(page);
  await page.goto(base + "/");
  await page.locator("#play").click();
  await expect(page.locator(".playing")).toHaveText("正在播放 — 僅此一次", { timeout: 1500 });
  await expect(page.locator("#c")).toHaveClass(/\bon\b/);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("oneListen.v1")).used)).toBe(true);
  // the announcement region carries the state change and focus moved off the removed button
  await expect(page.locator("#announce")).toHaveText("正在播放 — 僅此一次");
  await expect(page.locator(".after .big")).toHaveText("那是唯一的一次。", { timeout: 8000 });
  await expect(page.locator(".after .small")).toHaveText("不會有別人聽到這一首。");
  await expect(page.locator("#share")).toBeVisible();
  await expect(page.locator("#announce")).toContainText("那是唯一的一次。");
  expect(await page.evaluate(() => document.activeElement && document.activeElement.id)).toBe("inner");
  await expect(page.locator("#c")).toHaveClass(/\bfading\b/);
  // and a second visit is locked: no Play button, the share button instead
  await page.reload();
  await expect(page.locator(".lede")).toHaveText("你已經用掉了這一次。");
  await expect(page.locator("#play")).toHaveCount(0);
  await expect(page.locator("#share")).toBeVisible();
  await expect(page.locator(".gone")).toHaveText("你可以把一次機會讓給別人。");
  expect(problems).toEqual([]);
});

test("when the browser cannot start audio the listen is not spent and can be retried", async ({ page }) => {
  await page.addInitScript(() => {
    // simulate a browser where Web Audio cannot start
    const boom = function () { throw new Error("no audio here"); };
    Object.defineProperty(window, "AudioContext", { value: boom, configurable: true });
    Object.defineProperty(window, "webkitAudioContext", { value: boom, configurable: true });
  });
  await page.goto(base + "/");
  await page.locator("#play").click();
  await expect(page.locator(".lede")).toHaveText("這個瀏覽器沒辦法播放。");
  await expect(page.locator(".sub")).toHaveText("你的「一次」沒有被用掉。換個瀏覽器或裝置再試一次。");
  await expect(page.locator("#retry")).toHaveText("再試一次");
  await expect(page.locator("#play")).toHaveCount(0);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("oneListen.v1")).used)).toBe(false);
  await expect(page.locator("#announce")).toContainText("這個瀏覽器沒辦法播放。");
  await page.reload();
  await expect(page.locator("#play")).toBeVisible();
});

test("after the listen the link can be handed on: copied to the clipboard, with a message", async ({ page }) => {
  await spent(page);
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: (text) => { window.__copied = text; return Promise.resolve(); } },
    });
  });
  await page.goto(base + "/");
  await expect(page.locator(".lede")).toHaveText("你已經用掉了這一次。");
  const link = page.url().split("#")[0];
  await page.locator("#share").click();
  await expect(page.locator("#copied")).toHaveText("連結已複製，傳給那個人吧。");
  expect(await page.evaluate(() => window.__copied)).toBe(link);
  await expect(page.locator("#share")).toHaveText("把連結傳給別人");
  // English copy on the same button
  await page.locator("#langEn").click();
  await expect(page.locator(".lede")).toHaveText("You already used your listen.");
  await expect(page.locator("#share")).toHaveText("Give someone a listen");
  await page.locator("#share").click();
  await expect(page.locator("#copied")).toHaveText("Link copied — send it to someone.");
});

test("if the clipboard is blocked the link is shown to copy by hand", async ({ page }) => {
  await spent(page);
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: () => Promise.reject(new Error("blocked")) },
    });
    document.execCommand = () => false;
  });
  await page.goto(base + "/");
  await page.locator("#share").click();
  const copied = page.locator("#copied");
  await expect(copied).toContainText("複製這個連結傳給別人：");
  await expect(copied).toContainText(base);
  await expect(copied).toHaveClass(/manual/);
});

test("the page links back to the portfolio Garage in the current language, with an inline SVG favicon", async ({ page }) => {
  const requests = [];
  page.on("request", (req) => requests.push(req.url()));
  await page.goto(base + "/");
  await expect(page.locator("#backLink")).toHaveAttribute("href", "https://paulstradecraft.com/?lang=zh#garage");
  await expect(page.locator("#backLink")).toContainText("回 Paul's Tradecraft 作品集");
  await expect(page.locator('link[rel="icon"]')).toHaveAttribute("href", /^data:image\/svg\+xml,/);
  await expect(page.locator("#backLink")).toBeVisible();
  await page.locator("#langEn").click();
  await expect(page.locator("#backLink")).toHaveAttribute("href", "https://paulstradecraft.com/?lang=en#garage");
  await expect(page.locator("#backLink")).toContainText("Back to Paul's Tradecraft portfolio");
  // the inline icon means no request for a missing favicon.ico
  expect(requests.filter((u) => /favicon/.test(u))).toEqual([]);
});

test("focus stays on the language buttons when the toggle is used", async ({ page }) => {
  await page.goto(base + "/");
  await page.locator("#langEn").click();
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  expect(await page.evaluate(() => document.activeElement && document.activeElement.id)).toBe("langEn");
  await expect(page.locator("#play")).toHaveText("Play it once");
});
