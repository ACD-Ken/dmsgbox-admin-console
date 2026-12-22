import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const repositoryDirectory = fileURLToPath(new URL('../', import.meta.url));
const expectedPages = [
  'index.html',
  'pending-approvals.html',
  'privacy-policy.html',
  'reset-password.html',
  'simple-login.html',
];

function makeTempDirectory(t) {
  const directory = mkdtempSync(join(tmpdir(), 'dmsgbox-pages-test-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  return directory;
}

function runBuild(sourceDirectory, ...args) {
  return spawnSync(
    process.execPath,
    [join(sourceDirectory, 'scripts', 'build-pages.mjs'), ...args],
    { cwd: sourceDirectory, encoding: 'utf8' },
  );
}

function makeFixture(t) {
  const source = makeTempDirectory(t);
  mkdirSync(join(source, 'scripts'));
  copyFileSync(
    join(repositoryDirectory, 'scripts', 'build-pages.mjs'),
    join(source, 'scripts', 'build-pages.mjs'),
  );

  for (const filename of expectedPages) {
    copyFileSync(join(repositoryDirectory, filename), join(source, filename));
  }
  copyFileSync(join(repositoryDirectory, 'maintenance.html'), join(source, 'maintenance.html'));

  return source;
}

test('the artifact serves only maintenance notices and the privacy policy', (t) => {
  const source = makeFixture(t);
  writeFileSync(join(source, 'debug.html'), 'old diagnostic');
  writeFileSync(join(source, 'README.md'), 'setup notes');
  writeFileSync(join(source, 'future-page.html'), 'unreviewed markup');
  writeFileSync(join(source, 'future-script.js'), 'unreviewed script');
  mkdirSync(join(source, '.github'));

  const output = join(source, 'dist');
  const result = runBuild(source);
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(readdirSync(output).sort(), expectedPages);
  for (const filename of expectedPages) {
    assert.deepEqual(
      readFileSync(join(output, filename)),
      readFileSync(join(repositoryDirectory, filename === 'privacy-policy.html' ? filename : 'maintenance.html')),
      filename,
    );
  }
});

test('a stale destination is rejected without deleting it or copying partial output', (t) => {
  const output = join(makeTempDirectory(t), 'dist');
  mkdirSync(output);
  writeFileSync(join(output, 'debug.html'), 'needs manual cleanup');

  const result = runBuild(repositoryDirectory, output);

  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /EEXIST/);
  assert.deepEqual(readdirSync(output), ['debug.html']);
});

test('an allowlisted source cannot redirect the build to another file via a symlink', (t) => {
  const source = makeFixture(t);
  const output = join(source, 'artifact');
  const policyPath = join(source, 'privacy-policy.html');
  writeFileSync(join(source, 'internal.txt'), 'internal data');
  rmSync(policyPath);
  symlinkSync('internal.txt', policyPath);

  const result = runBuild(source, output);

  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /regular file: privacy-policy\.html/);
  assert.equal(existsSync(output), false);
});
