const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const test = require('node:test');

const root = join(__dirname, '..');
const manifest = require('../package.json');
const lockfile = require('../package-lock.json');

function runRootLint(t, lintExitCode, args = []) {
  const fixture = mkdtempSync(join(tmpdir(), 'carpeta lint-'));
  t.after(() => rmSync(fixture, { recursive: true, force: true }));

  const frontend = join(fixture, 'frontend');
  const invocation = join(frontend, 'lint-invocation.json');
  mkdirSync(frontend);
  copyFileSync(join(root, 'package.json'), join(fixture, 'package.json'));
  // Run the real root npm script without installing either package's dependencies.
  writeFileSync(join(frontend, 'package.json'), JSON.stringify({
    private: true,
    scripts: { lint: 'node lint-probe.cjs' },
  }));
  writeFileSync(join(frontend, 'lint-probe.cjs'), `
    require('node:fs').writeFileSync('lint-invocation.json', JSON.stringify({
      cwd: process.cwd(),
      args: process.argv.slice(2),
    }));
    process.exitCode = ${lintExitCode};
  `);

  const isWindows = process.platform === 'win32';
  const result = spawnSync(isWindows ? 'npm.cmd' : 'npm', ['run', 'lint', '--', ...args], {
    cwd: fixture,
    encoding: 'utf8',
    shell: isWindows,
    timeout: 10_000,
  });
  assert.ifError(result.error);
  const output = `${result.stdout}\n${result.stderr}`;
  assert.ok(existsSync(invocation), `Frontend lint did not run:\n${output}`);

  return {
    status: result.status,
    output,
    frontend: realpathSync(frontend),
    invocation: JSON.parse(readFileSync(invocation, 'utf8')),
  };
}

test('root lint runs in the frontend package and forwards file targets without a root install', (t) => {
  const targets = ['src/app/page.tsx', 'src/app/layout.tsx'];
  const { status, output, frontend, invocation } = runRootLint(t, 0, targets);

  assert.equal(status, 0, output);
  assert.equal(realpathSync(invocation.cwd), frontend);
  assert.deepEqual(invocation.args, targets);
});

test('root lint reports failure when the frontend lint command rejects the input', (t) => {
  const { status, output, invocation } = runRootLint(t, 1);

  assert.deepEqual(invocation.args, []);
  assert.equal(status, 1, output);
});

test('the removed lint commands and local plugin files stay retired', () => {
  for (const script of ['lint:anti-slop', 'test:anti-slop']) {
    assert.ok(!Object.hasOwn(manifest.scripts, script), `${script} should be absent`);
  }
  for (const path of ['.oxlintrc.json', 'tools/oxlint']) {
    assert.ok(!existsSync(join(root, path)), `${path} should be absent`);
  }
});

test('the root install no longer resolves Oxlint or its platform bindings', () => {
  const oxlintPackage = /^(?:oxlint(?:-tsgolint)?|@oxlint\/.+)$/;

  for (const pkg of [manifest, lockfile.packages['']]) {
    for (const group of ['dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies']) {
      assert.deepEqual(Object.keys(pkg[group] ?? {}).filter((name) => oxlintPackage.test(name)), []);
    }
  }
  const lockedOxlint = Object.keys(lockfile.packages).filter((path) =>
    oxlintPackage.test(path.split('node_modules/').at(-1)),
  );
  assert.deepEqual(lockedOxlint, []);
});
