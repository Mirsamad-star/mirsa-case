// One command setup + run: node scripts/setup-and-run.mjs   (or: npm run all)
// 1. copies .env.example to backend/.env when it is missing
// 2. installs backend and frontend packages (only when needed)
// 3. repairs missing native build packages for the current system (Windows npm bug)
// 4. builds the frontend into backend/dist
// 5. starts the server (API + site on one port)
import { execSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const run = (cmd) => execSync(cmd, { cwd: root, stdio: 'inherit' });

function copyDir(from, to) {
  fs.mkdirSync(to, { recursive: true });
  for (const entry of fs.readdirSync(from, { withFileTypes: true })) {
    const src = path.join(from, entry.name);
    const dest = path.join(to, entry.name);
    if (entry.isDirectory()) copyDir(src, dest);
    else fs.copyFileSync(src, dest);
  }
}

// Pick the optional package for this OS and CPU from the parent package's optionalDependencies.
function pickNativePackage(optionalDependencies) {
  const names = Object.keys(optionalDependencies || {});
  const { platform, arch } = process;
  let preferred;
  if (platform === 'win32') preferred = [`win32-${arch}-msvc`, `win32-${arch}`];
  else if (platform === 'darwin') preferred = [`darwin-${arch}`];
  else if (platform === 'linux') preferred = [`linux-${arch}-gnu`, `linux-${arch}-gnueabihf`, `linux-${arch}-musl`, `linux-${arch}`];
  else preferred = [`${platform}-${arch}`];
  for (const token of preferred) {
    const match = names.find((name) => name.endsWith(token) && !name.includes('wasm'));
    if (match) return match;
  }
  return null;
}

// Native parts that Vite, Rollup, esbuild and Tailwind need at build time.
// npm sometimes skips these optional packages when node_modules was first made on another OS.
const NATIVE_PROBES = {
  lightningcss: "require('lightningcss');",
  '@tailwindcss/oxide': "require('@tailwindcss/oxide');",
  rollup: "require('rollup');",
  esbuild: "require('esbuild').transformSync('let a = 1;');",
};

function ensureNativeBuildPackages() {
  const frontend = path.join(root, 'frontend');
  for (const [name, probe] of Object.entries(NATIVE_PROBES)) {
    const probeResult = spawnSync(process.execPath, ['-e', probe], { cwd: frontend, stdio: 'ignore', windowsHide: true });
    if (probeResult.status === 0) continue;

    console.log(`[setup] native part of ${name} is missing for ${process.platform}-${process.arch}. Repairing...`);
    const parentPkgFile = path.join(frontend, 'node_modules', ...name.split('/'), 'package.json');
    if (!fs.existsSync(parentPkgFile)) {
      console.error(`[setup] ${name} is not installed. Delete the frontend\\node_modules folder and run npm run all again.`);
      process.exit(1);
    }
    const parentPkg = JSON.parse(fs.readFileSync(parentPkgFile, 'utf8'));
    const optionalDeps = parentPkg.optionalDependencies || {};
    const nativeName = pickNativePackage(optionalDeps);
    if (!nativeName) {
      console.error(`[setup] No native package is defined for ${name} on ${process.platform}-${process.arch}.`);
      process.exit(1);
    }
    const nativeVersion = optionalDeps[nativeName] || parentPkg.version;
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mirsa-native-'));
    try {
      execSync(`npm pack ${nativeName}@${nativeVersion} --pack-destination "${tmp}" --silent`, { cwd: root, stdio: 'pipe' });
      const tarball = fs.readdirSync(tmp).find((file) => file.endsWith('.tgz'));
      if (!tarball) throw new Error('the package was not downloaded');
      execSync(`tar -xzf "${path.join(tmp, tarball)}" -C "${tmp}"`, { stdio: 'pipe' });
      const extracted = path.join(tmp, 'package');
      if (!fs.existsSync(extracted)) throw new Error('the package could not be unpacked');

      const dest = path.join(frontend, 'node_modules', ...nativeName.split('/'));
      fs.rmSync(dest, { recursive: true, force: true });
      copyDir(extracted, dest);

      // lightningcss looks for the .node file in its own folder when the optional package is not found.
      if (name === 'lightningcss') {
        const suffix = nativeName.replace(/^lightningcss-/, '');
        const binary = path.join(dest, `lightningcss.${suffix}.node`);
        if (fs.existsSync(binary)) {
          fs.copyFileSync(binary, path.join(frontend, 'node_modules', 'lightningcss', `lightningcss.${suffix}.node`));
        }
      }

      const verify = spawnSync(process.execPath, ['-e', probe], { cwd: frontend, stdio: 'ignore', windowsHide: true });
      if (verify.status !== 0) throw new Error('the package still does not load');
      console.log(`[setup] repaired ${nativeName}@${nativeVersion}`);
    } catch (err) {
      console.error(`[setup] Could not repair ${name} automatically: ${err.message}`);
      console.error(`[setup] Manual fix: open the frontend folder and run "npm install --no-save ${nativeName}@${nativeVersion}", then run npm run all again.`);
      process.exit(1);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  }
}

function cleanFrontendInstall() {
  const frontend = path.join(root, 'frontend');
  console.log('[setup] removing incomplete frontend packages...');
  try {
    fs.rmSync(path.join(frontend, 'node_modules'), { recursive: true, force: true, maxRetries: 5, retryDelay: 500 });
  } catch (err) {
    console.error(`[setup] Could not remove frontend\\node_modules: ${err.message}`);
    console.error('[setup] Close running servers or editors, then run npm run all again.');
    process.exit(1);
  }
  if (fs.existsSync(path.join(frontend, 'package-lock.json'))) {
    try {
      run('npm --prefix frontend ci --include=dev --no-audit --no-fund');
      return;
    } catch {
      console.log('[setup] clean install with the lock file failed, trying npm install...');
    }
  }
  run('npm --prefix frontend install --include=dev --no-audit --no-fund');
}

function buildFrontend() {
  console.log('[setup] building the site...');
  try {
    run('npm run build');
    return;
  } catch {
    console.log('\n[setup] build failed. The frontend packages may be incomplete. Doing a clean reinstall...\n');
  }
  cleanFrontendInstall();
  ensureNativeBuildPackages();
  console.log('[setup] building the site again...');
  try {
    run('npm run build');
  } catch {
    console.error('[setup] The build still fails after a clean reinstall.');
    console.error('[setup] Run "npm cache clean --force" in PowerShell, then run npm run all again.');
    process.exit(1);
  }
}

console.log('\n=== MIRSA CASE: setup and run ===\n');

// 1. Node version check (node:sqlite needs 22.5 or newer)
const [major, minor] = process.versions.node.split('.').map(Number);
if (major < 22 || (major === 22 && minor < 5)) {
  console.error(`Node.js ${process.versions.node} is too old. Install Node.js 22.5 or newer from https://nodejs.org`);
  process.exit(1);
}

// 2. Environment file
const envFile = path.join(root, 'backend/.env');
if (!fs.existsSync(envFile)) {
  fs.copyFileSync(path.join(root, '.env.example'), envFile);
  console.log('[setup] backend/.env created from .env.example (admin email: sunnatmirzaliyev98@gmail.com, password: sunnat2026)');
} else {
  console.log('[setup] backend/.env found');
}

// 3. Packages: check the files that the build and server really need, not only folders.
// A copied or interrupted node_modules folder can exist without the vite launcher.
const viteBin = path.join(root, 'frontend/node_modules/.bin', process.platform === 'win32' ? 'vite.cmd' : 'vite');
const hasBackend = fs.existsSync(path.join(root, 'backend/node_modules/express'));
const hasVite = fs.existsSync(path.join(root, 'frontend/node_modules/vite/bin/vite.js')) && fs.existsSync(viteBin);
if (!hasBackend || !hasVite) {
  console.log('[setup] packages are missing or incomplete. Installing packages (about 1-2 minutes)...');
  if (!hasBackend) run('npm --prefix backend install --include=dev --no-audit --no-fund');
  if (!hasVite) cleanFrontendInstall();
  if (!fs.existsSync(viteBin)) {
    console.error('[setup] Vite is not installed correctly. Run "npm cache clean --force" in PowerShell, then run npm run all again.');
    process.exit(1);
  }
} else {
  console.log('[setup] packages already installed');
}

// 4. Native build packages (for example lightningcss on Windows)
ensureNativeBuildPackages();

// 5. Frontend build (one automatic clean reinstall if packages are incomplete)
buildFrontend();

// 6. Start
const port = process.env.PORT || '3001';
console.log(`\n[setup] done. Open http://localhost:${port} in your browser.`);
console.log('[setup] admin login: sunnatmirzaliyev98@gmail.com  password: see ADMIN_PASSWORD in backend/.env');
console.log('[setup] press Ctrl+C to stop the server\n');
run('npm start');
