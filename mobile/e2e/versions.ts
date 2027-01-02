/**
 * What the app asks Expo and GitHub for its versions. There is one, this checkout's (scripts/clean-version.mjs made its
 * folder). A flow sends it to a channel under a name, and asks by what name the app goes that looked for a newer one last.
 */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

const HEADERS = { "expo-protocol-version": "1", "expo-sfv-version": "0", "cache-control": "private, max-age=0" };
const TYPES: Record<string, string> = { png: "image/png", jpg: "image/jpeg", ttf: "font/ttf" };
type Listed = { bundle: string; assets: { path: string; ext: string }[] };

export function versions(dir: string, base: string) {
  const newest = new Map<string, { id: string; at: string }>();
  const names = new Map<string, string>();
  let on = "";
  const read = (path: string) => readFileSync(`${dir}/${path}`);
  const json = (path: string) => JSON.parse(read(path).toString());
  const file = (path: string, ext?: string) => {
    const hash = (how: string, as: "hex" | "base64url") => createHash(how).update(read(`dist/${path}`)).digest(as);
    return { hash: hash("sha256", "base64url"), key: hash("md5", "hex"), contentType: ext ? (TYPES[ext] ?? "application/octet-stream") : "application/javascript", ...(ext && { fileExtension: `.${ext}` }), url: `${base}/expo/${path}` };
  };
  return (at: string, asked: URLSearchParams, headers: Headers): Response | null => {
    if (at === "/pulls") return Response.json([{ number: 9, title: "A pretend pull request" }, { number: 10, title: "One that changes a library" }]);
    if (at === "/expo/none") return newest.clear(), new Response("none");
    if (at === "/expo/send") {
      const [id, name] = [crypto.randomUUID(), asked.get("name")!];
      names.set(id, name);
      newest.set(asked.get("channel")!, { id, at: new Date().toISOString() });
      return new Response(name);
    }
    if (at === "/expo/on") return new Response(on);
    if (at.startsWith("/expo/")) return new Response(Bun.file(`${dir}/dist/${at.slice("/expo/".length)}`));
    if (at !== "/expo") return null;
    on = names.get(headers.get("expo-current-update-id") ?? "") ?? "as it came";
    const its = newest.get(headers.get("expo-channel-name") ?? "");
    const fits = its && json("app.json").expo.runtimeVersion === headers.get("expo-runtime-version");
    if (!fits) return new Response(null, { status: 204, headers: HEADERS });
    const { bundle, assets } = json("dist/metadata.json").fileMetadata.ios as Listed;
    return Response.json(
      { id: its.id, createdAt: its.at, runtimeVersion: headers.get("expo-runtime-version"), launchAsset: file(bundle), assets: assets.map((a) => file(a.path, a.ext)), metadata: {}, extra: { expoClient: json("app.json").expo } },
      { headers: { ...HEADERS, "content-type": "application/expo+json" } },
    );
  };
}
