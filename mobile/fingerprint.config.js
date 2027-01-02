// What decides whether the app has to be compiled again (scripts/compiled-hash.sh): its libraries and app.json, not these two
module.exports = { sourceSkips: ["GitIgnore", "PackageJsonScriptsAll"] };
