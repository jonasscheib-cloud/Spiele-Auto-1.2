import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { spawnSync } from 'child_process';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const silent = process.argv.includes('--silent') || !!process.env.CI;

// 1. Install Git hooks (.githooks -> .git/hooks) so every git pull / checkout updates the shortcut
function installGitHooks() {
  try {
    const gitHooksDir = path.join(root, '.git', 'hooks');
    const srcHooksDir = path.join(root, '.githooks');
    if (!fs.existsSync(gitHooksDir) || !fs.existsSync(srcHooksDir)) return;

    for (const hookName of ['post-merge', 'post-checkout']) {
      const src = path.join(srcHooksDir, hookName);
      const dst = path.join(gitHooksDir, hookName);
      if (fs.existsSync(src)) {
        fs.copyFileSync(src, dst);
        try {
          fs.chmodSync(dst, 0o755);
        } catch {
          // Windows does not require POSIX chmod
        }
      }
    }
  } catch {
    // Never fail npm install if .git is not writable
  }
}

// 2. Run OS-specific Desktop shortcut check/update
function updateDesktopShortcut() {
  try {
    if (process.platform === 'win32') {
      const psScript = path.join(root, 'scripts', 'setup-desktop-shortcut.ps1');
      if (!fs.existsSync(psScript)) return;
      const args = [
        '-NoProfile',
        '-ExecutionPolicy',
        'Bypass',
        '-WindowStyle',
        'Hidden',
        '-File',
        psScript,
        '-ProjectDir',
        root,
      ];
      if (silent) args.push('-Silent');
      spawnSync('powershell.exe', args, {
        cwd: root,
        stdio: silent ? 'ignore' : 'inherit',
        windowsHide: true,
      });
    } else if (process.platform === 'linux') {
      const shScript = path.join(root, 'scripts', 'setup-desktop-shortcut.sh');
      if (!fs.existsSync(shScript)) return;
      const args = [shScript];
      if (silent) args.push('--silent');
      spawnSync('bash', args, {
        cwd: root,
        stdio: silent ? 'ignore' : 'inherit',
      });
    }
  } catch {
    // Never fail npm install on headless/unsupported systems
  }
}

installGitHooks();
updateDesktopShortcut();
