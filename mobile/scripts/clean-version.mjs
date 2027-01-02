// What make-version.sh made, as a folder that eas-cli can send: node clean-version.mjs <made> <a new folder> <the commit>.
//
// A pull request's own code made it, and eas-cli has the key to Expo. It would run an app.config.js that it finds, and send
// whatever file the list of pictures names. So nothing is taken over but data: the files that are on the list and lie in the
// version, and the lines of the app's config that the app reads.
import { copyFileSync, lstatSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

const [made, to, commit] = process.argv.slice(2);
const from = realpathSync(made);
const stop = (why) => {
  console.error(`::error::${why}`);
  process.exit(1);
};
/** A file of the version: no link, and none on the way to it. */
const file = (path) => {
  const at = join(from, path);
  const inside = /^[\w@+.-]+(\/[\w@+.-]+)*$/.test(path) && !path.split("/").includes("..");
  if (!inside || realpathSync(at) !== at || !lstatSync(at).isFile()) stop(`Not a file of the version: ${path}`);
  return at;
};
const json = (path) => JSON.parse(readFileSync(file(path), "utf8"));

const { bundle, assets } = json("dist/metadata.json").fileMetadata.ios;
const list = { version: 0, bundler: "metro", fileMetadata: { ios: { bundle, assets: assets.map(({ path, ext }) => ({ path, ext })) } } };
for (const path of [bundle, ...list.fileMetadata.ios.assets.map((a) => a.path)]) {
  const at = file(`dist/${path}`);
  mkdirSync(dirname(join(to, "dist", path)), { recursive: true });
  copyFileSync(at, join(to, "dist", path));
}
const write = (path, what) => writeFileSync(join(to, path), JSON.stringify(what, null, 2));
write("dist/metadata.json", list);

const fits = readFileSync(file("fits"), "utf8").trim();
if (!/^[0-9a-f]{40}$/.test(fits)) stop("It doesn't say which apps can take it");
const { name, slug, version, orientation, userInterfaceStyle, scheme, platforms, sdkVersion, ios, updates, extra } = json("config.json");
const id = extra.eas.projectId;
if (!/^[0-9a-f-]{36}$/.test(id)) stop("It doesn't say which project at Expo it is of");
write("app.json", {
  expo: {
    ...{ name, slug, version, orientation, userInterfaceStyle, scheme, platforms, sdkVersion },
    ios: { bundleIdentifier: ios.bundleIdentifier },
    runtimeVersion: fits,
    updates: { url: `https://u.expo.dev/${id}`, requestHeaders: updates.requestHeaders },
    extra: { eas: { projectId: id }, router: extra.router, commit },
  },
});
// eas-cli asks only whether it is there
write("package.json", { name: "app-version", private: true, dependencies: { "expo-updates": "*" } });
