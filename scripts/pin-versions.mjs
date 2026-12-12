// Rewrites ^/~ ranges in package.json files to the exact versions recorded in each lockfile,
// so installs are reproducible. Usage: node scripts/pin-versions.mjs [--check]
import { readFileSync, writeFileSync } from 'node:fs';

const PACKAGES = ['apps/desk', 'apps/mobile', 'tools'];
const check = process.argv.includes('--check');
let loose = 0;

for (const dir of PACKAGES) {
  const pkgPath = `${dir}/package.json`;
  const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));
  const lock = JSON.parse(readFileSync(`${dir}/package-lock.json`, 'utf8'));
  for (const field of ['dependencies', 'devDependencies']) {
    for (const [name, range] of Object.entries(pkg[field] ?? {})) {
      const installed = lock.packages?.[`node_modules/${name}`]?.version;
      if (!installed) throw new Error(`${dir}: ${name} is not in package-lock.json`);
      if (range !== installed) {
        loose += 1;
        console.log(`${dir}: ${name} ${range} → ${installed}`);
        pkg[field][name] = installed;
      }
    }
  }
  if (!check) writeFileSync(pkgPath, `${JSON.stringify(pkg, null, 2)}\n`);
}
if (check && loose) {
  console.error(`${loose} dependency ranges are not pinned. Run: node scripts/pin-versions.mjs`);
  process.exit(1);
}
