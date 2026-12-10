// Fails when the VitePress sidebar and the public API disagree.
//
// The public API is whatever typedoc generated from src/index.ts, one page per
// export in docs/api/<kind>/<Name>.md (classes, functions, interfaces and type
// aliases, so types are covered as well as runtime exports). The sidebar links
// come from the VitePress config itself, imported rather than pattern-matched.
// Reports every export with no sidebar link and every /api/ link whose page
// does not exist (a removed or renamed export).
//
// Run `npx typedoc` first; `npm run docs:build` does, then runs this.
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const CONFIG_PATH = fileURLToPath(
  new URL("../docs/.vitepress/config.ts", import.meta.url),
);
const API_DIR = fileURLToPath(new URL("../docs/api", import.meta.url));
const API_URL_PREFIX = "/api/";
const PAGE_EXTENSION = ".md";
// Typedoc's own index page, not an export.
const IGNORED_PAGES = new Set(["README.md"]);

function listApiPages() {
  if (!existsSync(API_DIR)) {
    throw new Error(`${API_DIR} not found; run "npx typedoc" first`);
  }
  const links = [];
  for (const kind of readdirSync(API_DIR, { withFileTypes: true })) {
    if (!kind.isDirectory()) continue;
    for (const page of readdirSync(join(API_DIR, kind.name))) {
      if (IGNORED_PAGES.has(page) || !page.endsWith(PAGE_EXTENSION)) continue;
      const name = page.slice(0, -PAGE_EXTENSION.length);
      links.push(`${API_URL_PREFIX}${kind.name}/${name}`);
    }
  }
  return links;
}

function collectLinks(items) {
  return items.flatMap((item) => [
    ...(item.link ? [item.link] : []),
    ...collectLinks(item.items ?? []),
  ]);
}

// Imported by a computed URL because Node's type stripping needs the real
// ".ts" extension, which the repo's import-extension lint rule rewrites to
// ".js" in a literal import.
const { default: config } = await import(pathToFileURL(CONFIG_PATH).href);
const sidebar = config.themeConfig?.sidebar;
if (!Array.isArray(sidebar)) {
  throw new Error("docs/.vitepress/config.ts has no sidebar array");
}

const exportLinks = new Set(listApiPages());
const sidebarLinks = collectLinks(sidebar).filter((link) =>
  link.startsWith(API_URL_PREFIX),
);
const linked = new Set(sidebarLinks);

const duplicates = sidebarLinks.filter(
  (link, i) => sidebarLinks.indexOf(link) !== i,
);
const missingLinks = [...exportLinks].filter((link) => !linked.has(link));
const staleLinks = [...linked].filter((link) => !exportLinks.has(link));

const problems = [
  ...missingLinks.map((link) => `export has no sidebar link: ${link}`),
  ...staleLinks.map((link) => `sidebar link has no export: ${link}`),
  ...duplicates.map((link) => `sidebar link listed twice: ${link}`),
];

if (problems.length > 0) {
  console.error(problems.join("\n"));
  process.exit(1);
}
console.log(`Sidebar matches the API: ${exportLinks.size} exports linked.`);
