// Writes src/ui/themes.generated.ts from the web's token blocks (desk.module.css), so a theme is written once.
import { readFileSync, writeFileSync } from "node:fs";
const css = readFileSync(new URL("../../src/components/desk/desk.module.css", import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
/** Every block a theme is named by: its own, and one it shares with others (the dark themes' spectrum). */
const blocks = (id) => [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter(([, sel]) => sel.split(",").some((one) => one.trim() === `.tokens[data-theme="${id}"]`)).map(([, , body]) => body).join(";");
const block = (sel) => { const i = css.indexOf(sel); const a = css.indexOf("{", i), b = css.indexOf("}", a); return css.slice(a + 1, b); };
const read = (body) => Object.fromEntries([...body.matchAll(/--([\w-]+):\s*([^;]+);/g)].map(([, k, v]) => [k, v.trim()]));
const base = read(block(".tokens {"));
const KEEP = ["bg","surface","surface-2","raised","pill","line","line-2","text","text-2","text-3","accent","accent-soft","accent-ink","up","down","live","warn","preview","today","today-head","slot-bg","slot-ink","slot-line","primary-bg","primary-ink","primary-line","spectrum-1","spectrum-2","spectrum-3","spectrum-4","spectrum-5","spectrum-6","round"];
const val = (v, all) => { for (let n = 0; n < 5 && /var\(/.test(v); n++) v = v.replace(/var\(--([\w-]+)(?:,\s*[^)]*)?\)/, (_, k) => all[k] ?? "transparent"); return v; };
const ids = [...css.matchAll(/data-theme="([\w-]+)"\]\s*\{/g)].map((m) => m[1]);
const out = {};
for (const id of ["paper", ...new Set(ids)]) {
  const all = { ...base, "slot-bg": "var(--surface-2)", "slot-ink": "var(--text)", "slot-line": "var(--line-2)", ...(id === "paper" ? {} : read(blocks(id))) };
  out[id] = Object.fromEntries(KEEP.map((k) => [k.replace(/-(\w)/g, (_, c) => c.toUpperCase()), k === "round" ? Number(all[k]) : val(all[k], all)]));
}
const bad = Object.entries(out).flatMap(([id, t]) => Object.entries(t).filter(([, v]) => typeof v === "string" && !/^(#|rgba?\()/.test(v)).map(([k, v]) => `${id}.${k}=${v}`));
writeFileSync(new URL("../src/ui/themes.generated.ts", import.meta.url), `// Written by scripts/themes.mjs from desk.module.css. Don't edit.\nexport const THEMES = ${JSON.stringify(out, null, 1)} as const;\n`);
console.log(Object.keys(out).length, "themes;", "not plain colours:", bad);
