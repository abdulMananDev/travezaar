import "server-only";

import { chromium, type Browser } from "playwright-core";

export class PdfError extends Error {}

type Cookie = { name: string; value: string };

/**
 * Prints one of this app's own pages, as the user the cookies belong to. The
 * page's theme owns the print layout; nothing here knows about itineraries.
 */
export async function printPage(url: URL, cookies: Cookie[]): Promise<Uint8Array> {
  const browser = await launch();
  try {
    const context = await browser.newContext({
      viewport: { width: 794, height: 1123 }, // A4 at 96dpi
      // The page is server-rendered, and without scripts lazy images load at once.
      javaScriptEnabled: false,
    });
    await context.addCookies(
      cookies.map(({ name, value }) => ({ name, value, url: url.origin })),
    );
    const page = await context.newPage();
    await page.emulateMedia({ media: "print" });
    const response = await page.goto(url.href, {
      waitUntil: "load",
      timeout: 30_000,
    });
    // A lost session redirects to /login, which would print perfectly well.
    if (!response?.ok() || new URL(page.url()).pathname !== url.pathname) {
      throw new PdfError(`Expected ${url.pathname}, got ${page.url()}`);
    }
    return await page.pdf({
      format: "A4",
      printBackground: true,
      preferCSSPageSize: true,
      tagged: true,
    });
  } finally {
    await browser.close();
  }
}

/**
 * CHROME_PATH wins. Otherwise Linux servers use the bundled build (made for
 * Vercel and Lambda), and Mac and Windows use the Chrome or Edge installed there.
 */
async function launch(): Promise<Browser> {
  if (process.env.CHROME_PATH) {
    return chromium.launch({ executablePath: process.env.CHROME_PATH });
  }
  if (process.platform === "linux") {
    const { default: bundled } = await import("@sparticuz/chromium");
    return chromium.launch({
      executablePath: await bundled.executablePath(),
      args: bundled.args,
    });
  }
  return chromium
    .launch({ channel: "chrome" })
    .catch(() => chromium.launch({ channel: "msedge" }));
}
