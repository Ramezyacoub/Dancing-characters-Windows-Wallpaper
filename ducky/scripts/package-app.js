'use strict';

// Packages Ducky as a standalone Windows x64 (or arm64) desktop app using @electron/packager.
// Automatically reuses the cached Electron zip from %LOCALAPPDATA%\electron\Cache if present!
const path = require('path');
const fs = require('fs');
const packager = require('@electron/packager');

async function run() {
  const root = path.join(__dirname, '..');
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  const electronPkg = JSON.parse(
    fs.readFileSync(path.join(root, 'node_modules', 'electron', 'package.json'), 'utf8')
  );
  const electronVersion = electronPkg.version;
  const arch = process.argv.includes('--arm64') ? 'arm64' : (process.arch === 'arm64' ? 'arm64' : 'x64');

  const opts = {
    dir: root,
    name: pkg.productName || 'Ducky',
    platform: 'win32',
    arch,
    electronVersion,
    icon: path.join(root, 'icon.ico'),
    out: path.join(root, 'dist'),
    overwrite: true,
    asar: false, // keep code files easy to inspect alongside boot.js userData/code updates
    appVersion: pkg.version,
    win32metadata: {
      CompanyName: 'Ducky',
      FileDescription: 'Ducky - Pixel Duck Pond Wallpaper & Feeding Frenzy',
      OriginalFilename: 'Ducky.exe',
      ProductName: 'Ducky',
      InternalName: 'Ducky'
    },
    ignore: [
      /^\/dist($|\/)/,
      /^\/screenshots($|\/)/,
      /^\/scripts($|\/)/
    ]
  };

  // Reuse cached zip from install-electron.ps1 so packaging is fast & offline!
  const cacheDir = path.join(process.env.LOCALAPPDATA || '', 'electron', 'Cache');
  const cachedZip = path.join(cacheDir, `electron-v${electronVersion}-win32-${arch}.zip`);
  if (fs.existsSync(cachedZip)) {
    opts.electronZipDir = cacheDir;
    console.log(`Using cached Electron zip: ${cachedZip}`);
  }

  console.log(`Packaging ${pkg.productName || 'Ducky'} v${pkg.version} (Electron v${electronVersion}) for win32 ${arch}...`);
  const appPaths = await packager(opts);

  // Trim unused non-English locale .pak files (~40 MB) & huge chromium licenses HTML (~11 MB)
  // without affecting any app features!
  for (const outApp of appPaths) {
    const localesDir = path.join(outApp, 'locales');
    if (fs.existsSync(localesDir)) {
      for (const f of fs.readdirSync(localesDir)) {
        if (f !== 'en-US.pak' && f !== 'en-GB.pak') {
          fs.unlinkSync(path.join(localesDir, f));
        }
      }
    }
    const licHtml = path.join(outApp, 'LICENSES.chromium.html');
    if (fs.existsSync(licHtml)) {
      fs.unlinkSync(licHtml);
    }
  }

  console.log('Packaged successfully to:', appPaths);
}

run().catch((err) => {
  console.error('Packaging failed:', err);
  process.exit(1);
});
