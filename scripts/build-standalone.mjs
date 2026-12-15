import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const distDir = path.join(root, 'dist');

const distHtml = fs.readFileSync(path.join(distDir, 'index.html'), 'utf8');
const assetsDir = path.join(distDir, 'assets');
const assetFiles = fs.readdirSync(assetsDir);

const jsFile = assetFiles.find((f) => f.endsWith('.js'));
const cssFile = assetFiles.find((f) => f.endsWith('.css'));

const jsCode = jsFile ? fs.readFileSync(path.join(assetsDir, jsFile), 'utf8') : '';
const cssCode = cssFile ? fs.readFileSync(path.join(assetsDir, cssFile), 'utf8') : '';

// Inline CSS and JS into a single double-clickable HTML file for Windows (works over file:///)
let out = distHtml;
if (cssFile) {
  out = out.replace(
    new RegExp(`<link[^>]*href="[^"]*${cssFile.replace('.', '\\.')}"[^>]*>`),
    `<style>\n${cssCode}\n</style>`
  );
}
if (jsFile) {
  // Use a plain classic script (IIFE) or module inline; replace script tag
  out = out.replace(
    new RegExp(`<script[^>]*src="[^"]*${jsFile.replace('.', '\\.')}"[^>]*></script>`),
    () => `<script type="module">\n${jsCode}\n</script>`
  );
}

const outPath = path.join(root, 'Spile-Auto.html');
fs.writeFileSync(outPath, out, 'utf8');
console.log(`Built standalone Windows game file: ${outPath} (${(out.length / 1024).toFixed(1)} KB)`);
