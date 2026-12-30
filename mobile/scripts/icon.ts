// Draws assets/icon.png and assets/mark.png from the website's own mark (src/components/brand/mark.ts): bun scripts/icon.ts
import { chromium } from "playwright";
import { ICON_GROUND, NEUTRAL_MARK, markSvg } from "../../src/components/brand/mark";

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
const draw = async (file: string, size: number, mark: number, ground: string) => {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  const svg = Buffer.from(markSvg(NEUTRAL_MARK, false)).toString("base64");
  await page.setContent(`<body style="margin:0;height:100vh;display:grid;place-items:center;background:${ground}"><img src="data:image/svg+xml;base64,${svg}" width="${size * mark}" height="${size * mark}"></body>`);
  await page.screenshot({ path: new URL(`../assets/${file}`, import.meta.url).pathname, omitBackground: ground === "transparent" });
};
// iOS cuts the corners itself, and takes no transparency in an icon
await draw("icon.png", 1024, 0.8, ICON_GROUND);
await draw("mark.png", 360, 1, "transparent");
await browser.close();
