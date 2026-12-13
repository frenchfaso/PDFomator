import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deepStrictEqual, ok } from 'node:assert/strict';
import inventory from './vendor.json' with { type: 'json' };

const root = fileURLToPath(new URL('../public/vendor/', import.meta.url));
const files = readdirSync(root, { recursive: true, withFileTypes: true })
  .filter(entry => entry.isFile() && !entry.name.endsWith('.md'));
const hashes = {};
for (const file of files) {
  const path = join(file.parentPath, file.name);
  const name = relative(root, path).split(sep).join('/');
  hashes[name] = createHash('sha256').update(readFileSync(path)).digest('hex');
}
deepStrictEqual(hashes, inventory.sha256, 'Vendor files changed: review versions and hashes in scripts/vendor.json');

const packages = Object.entries(inventory.packages);
const response = await fetch('https://registry.npmjs.org/-/npm/v1/security/advisories/bulk', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(Object.fromEntries(packages.map(([name, version]) => [name, [version]]))),
  signal: AbortSignal.timeout(30000)
});
ok(response.ok, 'npm advisory lookup failed: HTTP ' + response.status);
const report = await response.json();
ok(report && typeof report === 'object' && !Array.isArray(report), 'Invalid npm report');
for (const [name, advisories] of Object.entries(report)) {
  for (const { severity, title, url } of advisories) {
    console.error(name, inventory.packages[name], severity, title, url);
    process.exitCode = 1;
  }
}
console.log('Checked %d vendor files and %d npm packages.', files.length, packages.length);
