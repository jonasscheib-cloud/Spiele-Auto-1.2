import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const distDir = path.join(root, 'dist');

const distHtml = fs.readFileSync(path.join(distDir, 'index.html'), 'utf8');
const assetsDir = path.join(distDir, 'assets');
const assetFiles = fs.readdirSync(assetsDir);

const escapeRegExp = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const cssFiles = assetFiles.filter((f) => f.endsWith('.css'));
const jsFiles = assetFiles.filter((f) => f.endsWith('.js'));

if (jsFiles.length === 0) {
  throw new Error('No built JS bundle found in dist/assets/');
}
if (cssFiles.length === 0) {
  throw new Error('No built CSS bundle found in dist/assets/ — check style.css import!');
}

// Inline CSS and JS into a single double-clickable HTML file (works offline over file:///)
let out = distHtml;

for (const cssFile of cssFiles) {
  const cssCode = fs.readFileSync(path.join(assetsDir, cssFile), 'utf8');
  const linkRe = new RegExp(`<link[^>]*href="[^"]*${escapeRegExp(cssFile)}"[^>]*>`, 'g');
  if (linkRe.test(out)) {
    out = out.replace(linkRe, () => `<style>\n${cssCode}\n</style>`);
  } else {
    out = out.replace('</head>', () => `<style>\n${cssCode}\n</style>\n</head>`);
  }
}

for (const jsFile of jsFiles) {
  const jsCode = fs
    .readFileSync(path.join(assetsDir, jsFile), 'utf8')
    .replace(/<\/script>/gi, '<\\/script>');
  const scriptRe = new RegExp(`<script[^>]*src="[^"]*${escapeRegExp(jsFile)}"[^>]*>\\s*</script>`, 'g');
  out = out.replace(scriptRe, '');
  out = out.replace('</body>', () => `<script>\n${jsCode}\n</script>\n</body>`);
}

const outPath = path.join(root, 'Spile-Auto.html');
fs.writeFileSync(outPath, out, 'utf8');

const launcherDir = path.join(root, 'scripts', 'windows-launcher');
if (fs.existsSync(launcherDir)) {
  fs.writeFileSync(path.join(launcherDir, 'embedded-game.html'), out, 'utf8');
}

console.log(
  `Built standalone game file: ${outPath} (${(out.length / 1024).toFixed(1)} KB, ${cssFiles.length} CSS + ${jsFiles.length} JS inlined)`
);
