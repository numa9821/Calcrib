// Copies static assets (index.html, style.css) from the project root into dist/.
// Missing files are skipped with a warning (they are created in task 8.1).
import { copyFileSync, existsSync, mkdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const dist = join(root, "dist");
mkdirSync(dist, { recursive: true });

for (const name of ["index.html", "style.css", "favicon.svg", "favicon.ico"]) {
  const src = join(root, name);
  if (existsSync(src)) {
    copyFileSync(src, join(dist, name));
    console.log(`copied ${name} -> dist/${name}`);
  } else {
    console.warn(`warning: ${name} not found in project root, skipped`);
  }
}
