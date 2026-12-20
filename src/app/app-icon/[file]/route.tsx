import { appIcon } from "../../_icons/app-icon";

/**
 * The installed app's icons, named in manifest.ts: 192 and 512 px drawn as the tab's icon is, and a maskable
 * 512 px one that Android's launchers cut to their own shape. Built once at build time; any other name is a 404.
 */
const ICONS = {
  "192.png": { size: 192, rounded: true, mark: 0.86 },
  "512.png": { size: 512, rounded: true, mark: 0.86 },
  "maskable-512.png": { size: 512, rounded: false, mark: 0.62 },
} as const;

type IconFile = keyof typeof ICONS;

export const dynamicParams = false;

export function generateStaticParams() {
  return Object.keys(ICONS).map((file) => ({ file }));
}

export async function GET(_req: Request, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params;
  return appIcon(ICONS[file as IconFile]);
}
