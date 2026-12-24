import { execFileSync } from "node:child_process";
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const icons = join(root, "src-tauri/icons");
const cli = createRequire(import.meta.url).resolve("@tauri-apps/cli/tauri.js");

// JetBrains artwork from https://commons.wikimedia.org/wiki/File:PhpStorm_Icon.svg
const artwork = readFileSync(join(root, "src/assets/phpstorm.svg"), "utf8");
const logo = artwork.replace("<svg ", '<svg width="1024" height="1024" ');

function exportIcons(svg: string, files: string[]) {
  const output = mkdtempSync(join(tmpdir(), "openidea-icons-"));
  try {
    const input = join(output, "phpstorm.svg");
    writeFileSync(input, svg);
    execFileSync(process.execPath, [cli, "icon", input, "--output", output], { stdio: "inherit" });
    for (const name of files) copyFileSync(join(output, name), join(icons, name));
  } finally {
    rmSync(output, { recursive: true, force: true });
  }
}

if (!process.argv.includes("--windows")) {
  exportIcons(logo, ["icon.png", "32x32.png", "128x128.png", "128x128@2x.png"]);
  const macLogo = logo.replace('viewBox="0 0 70 70"', 'viewBox="-3 -3 76 76"');
  // Icon Composer supplies the plate and outer margin. Include both in the legacy ICNS.
  const legacyIcon = macLogo
    .replace('viewBox="-3 -3 76 76"', 'viewBox="-12 -12 94 94"')
    .replace("<g>", '<rect x="-3" y="-3" width="76" height="76" rx="17" fill="white"/><g>');
  exportIcons(legacyIcon, ["icon.icns"]);
  writeFileSync(join(icons, "icon.icon/Assets/mark.svg"), macLogo);
}
exportIcons(logo, [
  "icon.ico",
  "StoreLogo.png",
  ...[30, 44, 71, 89, 107, 142, 150, 284, 310].map((size) => `Square${size}x${size}Logo.png`),
]);
