import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import path from 'path';
import { ROOT, tmpDir } from './_helpers';

process.env.GHOST_RUNNER_DATA_DIR = tmpDir('lock');
process.env.GHOST_RUNNER_APP_ROOT = ROOT;

const { isProfileLocked } = require(path.join(ROOT, 'src/config/browserConfig'));

test('empty profile directory is not locked', () => {
  assert.equal(isProfileLocked(tmpDir('profile')), false);
});

test('a regular lockfile means locked', () => {
  const dir = tmpDir('profile');
  fs.writeFileSync(path.join(dir, 'lockfile'), '');
  assert.equal(isProfileLocked(dir), true);
});

test('Chromium SingletonLock is a dangling symlink and still means locked', () => {
  const dir = tmpDir('profile');
  fs.symlinkSync('some-host-12345', path.join(dir, 'SingletonLock'));
  assert.equal(isProfileLocked(dir), true);
});

test('dangling SingletonSocket and SingletonCookie symlinks mean locked', () => {
  for (const name of ['SingletonSocket', 'SingletonCookie']) {
    const dir = tmpDir('profile');
    fs.symlinkSync('/nonexistent/target', path.join(dir, name));
    assert.equal(isProfileLocked(dir), true, name);
  }
});

test('unrelated files do not count as a lock', () => {
  const dir = tmpDir('profile');
  fs.writeFileSync(path.join(dir, 'Preferences'), '{}');
  assert.equal(isProfileLocked(dir), false);
});
