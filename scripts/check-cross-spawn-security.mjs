import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';

const minimumSecure = [7, 1, 1];
const compareVersions = (left, right) => {
  for (let index = 0; index < 3; index += 1) {
    if (left[index] !== right[index]) return left[index] - right[index];
  }
  return 0;
};
const isSecureCrossSpawn = (version) => version[0] === 7 && compareVersions(version, minimumSecure) >= 0;
const parseVersion = (version) => {
  const match = /^(\d+)\.(\d+)\.(\d+)$/.exec(version);
  assert.ok(match, `Expected an exact cross-spawn version, received ${version}.`);
  return match.slice(1).map(Number);
};

const manifest = JSON.parse(await readFile('package.json', 'utf8'));
const lockfile = await readFile('pnpm-lock.yaml', 'utf8');
const override = manifest.pnpm?.overrides?.['cross-spawn'];
assert.ok(override, 'The root pnpm cross-spawn override must remain present.');
assert.ok(isSecureCrossSpawn(parseVersion(override)), `The override must be a secure 7.x version at least 7.1.1; found ${override}.`);
assert.match(lockfile, new RegExp(`^  cross-spawn: ${override.replaceAll('.', '\\.')}$`, 'm'), 'The lockfile override must match package.json.');

const lockedVersions = [...lockfile.matchAll(/^ {2}cross-spawn@(\d+\.\d+\.\d+):$/gm)].map((match) => match[1]);
assert.ok(lockedVersions.length > 0, 'The lockfile must contain a resolved cross-spawn package.');
for (const version of lockedVersions) {
  assert.ok(isSecureCrossSpawn(parseVersion(version)), `Unsafe or unexpected-major cross-spawn@${version} remains in pnpm-lock.yaml.`);
}

const require = createRequire(import.meta.url);
const eslintPackagePath = require.resolve('eslint/package.json');
const crossSpawnEntry = require.resolve('cross-spawn', { paths: [dirname(eslintPackagePath)] });
const installedPackage = JSON.parse(await readFile(resolve(dirname(crossSpawnEntry), 'package.json'), 'utf8'));
assert.ok(isSecureCrossSpawn(parseVersion(installedPackage.version)), `ESLint resolves unsafe or unexpected-major cross-spawn@${installedPackage.version}.`);

console.log(`PASS: root override, lockfile, and ESLint resolution all use cross-spawn@${installedPackage.version} or later within the secure 7.x line.`);
