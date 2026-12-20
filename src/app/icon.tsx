import { appIcon } from "./_icons/app-icon";

/**
 * The tab's icon, rounded, in two sizes: 32 px draws the mark's small glyphs (3 by 5 bulbs) so CV still reads at
 * a tab's 16 px; 512 px is for everywhere that shows it large.
 */
export function generateImageMetadata() {
  return [
    { id: "32", size: { width: 32, height: 32 }, contentType: "image/png" },
    { id: "512", size: { width: 512, height: 512 }, contentType: "image/png" },
  ];
}

export default async function Icon({ id }: { id: Promise<string | number> }) {
  const size = Number(await id) === 32 ? 32 : 512;
  return appIcon({ size, rounded: true, mark: 0.86 });
}
