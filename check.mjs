// npm run check: runs the schematic on a fresh copy of the Jasmine specs, then
// runs every suite this demo talks about and asserts what each one reports.
// Every result line says PASS or FAIL; the script exits 1 if any says FAIL.
// Full logs and JSON reports go to .work/ (git-ignored).
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';

const SERVICE = 'src/app/cart.service.ts';
const FIXED = 'scripts/cart.service.fixed.ts';
const CASES = ['total-of', 'total-delay', 'total-http', 'save-timeout', 'saved-subscribe', 'saved-done-only'];
const NESTED = CASES.filter((c) => c !== 'saved-done-only');
const REPAIRED = [...CASES, 'total-delay-promise'];
const REPEAT = Number(process.env.REPEAT ?? 3);

let failures = 0;
const check = (ok, label) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}`);
  if (!ok) failures++;
};
const read = (f) => readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
const strip = (s) => s.replace(/\x1b\[[0-9;]*m/g, '');
mkdirSync('.work/logs', { recursive: true });
const observed = {};

// Two checks at once would swap the service file under each other: wait for
// the other one (a lock older than 40 minutes is taken as stale).
const LOCK = '.work/check.lock';
const lockBusy = () => existsSync(LOCK) && read(LOCK).startsWith('busy') && Date.now() - statSync(LOCK).mtimeMs < 40 * 60_000;
while (lockBusy()) await new Promise((r) => setTimeout(r, 5000));
writeFileSync(LOCK, `busy ${process.pid}`);
process.on('exit', () => writeFileSync(LOCK, 'free'));

function ng(name, args) {
  const t0 = Date.now();
  const r = spawnSync('npx', ['ng', ...args], {
    shell: true,
    encoding: 'utf8',
    env: { ...process.env, NO_COLOR: '1', FORCE_COLOR: '0' },
    maxBuffer: 64 * 1024 * 1024,
    timeout: 10 * 60_000,
  });
  if (r.error) console.log(`      ${name}: ${r.error.message}`);
  const out = strip(`${r.stdout ?? ''}\n${r.stderr ?? ''}`).replace(/\r\n/g, '\n');
  writeFileSync(`.work/logs/${name}.log`, out);
  return { exit: r.status, out, ms: Date.now() - t0 };
}

// One Vitest run through Angular's unit-test builder: the exit code, each
// test's status from the JSON report, and the number of unhandled errors
// from the console summary ("Errors  1 error").
function vitest(name, extra = []) {
  const json = `.work/${name}.json`;
  writeFileSync(json, '');
  const { exit, out, ms } = ng(name, [
    'test', '--watch=false', '--reporters=default', '--reporters=json', `--output-file=${json}`, ...extra,
  ]);
  const tests = {};
  const text = read(json);
  if (text) {
    for (const file of JSON.parse(text).testResults) {
      const c = REPAIRED.find((n) => file.name.replace(/\\/g, '/').endsWith(`/${n}.spec.ts`)) ?? file.name;
      for (const a of file.assertionResults) {
        tests[c] = { status: a.status, message: (a.failureMessages ?? []).join('\n').split('\n')[0] };
      }
    }
  }
  const errors = Number(/Errors\s+(\d+) errors?/.exec(out)?.[1] ?? 0);
  const buildError = /\[ERROR\]|TS\d{4}/.test(out) && !text;
  const res = { exit, tests, errors, buildError, ms };
  observed[name] = res;
  writeFileSync('.work/observed.json', JSON.stringify(observed, null, 2));
  const t = Object.entries(tests).map(([k, v]) => `${k}=${v.status}`).join(' ');
  console.log(`      ${name}: exit ${exit}, unhandled errors ${errors}${buildError ? ', BUILD ERROR' : ''}, ${t || 'no test results'} (${ms} ms)`);
  return res;
}

// Karma prints a "... FAILED" line per failing test and a last
// "Executed n of m (k FAILED)" line.
function karma(name) {
  const { exit, out, ms } = ng(name, ['run', 'lost-done:test-jasmine']);
  const last = [...out.matchAll(/Executed (\d+) of (\d+)(?: \((\d+) FAILED\))?/g)].at(-1);
  const failed = [...new Set([...out.matchAll(/^.*?\) (.+?) FAILED$/gm)].map((m) => m[1].trim()))];
  const res = { exit, ran: Number(last?.[1] ?? -1), total: Number(last?.[2] ?? -1), failedCount: Number(last?.[3] ?? 0), failed, ms };
  observed[name] = res;
  writeFileSync('.work/observed.json', JSON.stringify(observed, null, 2));
  console.log(`      ${name}: exit ${exit}, executed ${res.ran} of ${res.total}, ${res.failedCount} failed (${ms} ms)`);
  return res;
}

const broken = read(SERVICE);
const fixed = read(FIXED);
function onWorkingCode(fn) {
  writeFileSync(SERVICE, fixed);
  try {
    return fn();
  } finally {
    writeFileSync(SERVICE, broken);
  }
}
process.on('SIGINT', () => {
  writeFileSync(SERVICE, broken);
  process.exit(130);
});

// ---------------------------------------------------------------- versions
const v = (p) => JSON.parse(read(`node_modules/${p}/package.json`)).version;
console.log(`@angular/core ${v('@angular/core')}, @angular/build ${v('@angular/build')}, @schematics/angular ${v('@schematics/angular')}, vitest ${v('vitest')}, rxjs ${v('rxjs')}, zone.js ${v('zone.js')}`);
check(v('@schematics/angular') === '22.3.2', '@schematics/angular is 22.3.2');

// ---------------------------------------------------------------- 1. the schematic, on a fresh copy
console.log('--- 1. refactor-jasmine-vitest on a fresh copy of src/jasmine');
mkdirSync('.work/fresh', { recursive: true });
for (const c of CASES) copyFileSync(`src/jasmine/${c}.spec.ts`, `.work/fresh/${c}.spec.ts`);
// .work is git-ignored, so the CLI's own Prettier pass skips these files:
// this is the schematic's raw output. Prettier is then run by hand, the way
// the CLI runs it on src/migrated.
const gen = ng('schematic', ['g', '@schematics/angular:refactor-jasmine-vitest', '--include=.work/fresh', '--report=false', '--verbose']);
check(gen.exit === 0, 'the schematic ran (exit 0)');
check(/1 TODO\(s\) added for manual review/.test(gen.out) && /1x unhandled-done-usage/.test(gen.out),
  'its summary reports exactly one TODO, unhandled-done-usage');
for (const c of CASES) {
  const before = read(`src/jasmine/${c}.spec.ts`);
  const raw = read(`.work/fresh/${c}.spec.ts`);
  check(/\bdone\(\)/.test(before), `${c}: the Jasmine spec calls done() inside a callback`);
  if (NESTED.includes(c)) {
    check(!/\bdone\b/.test(raw) && /^ {12};$/m.test(raw) && /^ {4}it\('.*', async \(\) => \{$/m.test(raw) && !/TODO/.test(raw),
      `${c}: raw output: done() replaced by a lone ";", test made async and re-indented to 4 spaces, no TODO`);
  } else {
    check(/TODO: vitest-migration: The 'done' callback was used in an unhandled way/.test(raw)
      && /subscribe\(\(\) => done\(\)\)/.test(raw) && /\(done: DoneFn\) =>/.test(raw),
      `${c}: raw output: left as it was, with a TODO`);
  }
}
const pretty = spawnSync('npx', ['prettier', '--write', '--ignore-path=.prettierignore', '.work/fresh'], { shell: true, encoding: 'utf8' });
check(pretty.status === 0, 'prettier --write on the fresh output (exit 0)');
for (const c of CASES) {
  check(read(`.work/fresh/${c}.spec.ts`) === read(`src/migrated/${c}.spec.ts`), `${c}: src/migrated is that output after Prettier, byte for byte`);
}
const git = (args) => spawnSync('git', args, { encoding: 'utf8' }).stdout.replace(/\r\n/g, '\n');
const listed = git(['diff', '-G', 'done\\(\\);', '--name-only', 'jasmine', 'vitest-migration', '--', '*.spec.ts']).trim().split('\n');
check(JSON.stringify(listed) === JSON.stringify(NESTED.map((c) => `src/migrated/${c}.spec.ts`).sort()),
  `git diff -G'done\\(\\);' --name-only lists the ${NESTED.length} files that lost a nested done(), and only those`);
const oneTest = git(['diff', 'jasmine', 'vitest-migration', '--', 'src/migrated/saved-subscribe.spec.ts']).split('\n').filter((l) => /^[-+](?![-+])/.test(l));
check(JSON.stringify(oneTest) === JSON.stringify([
  "-  it('announces the saved cart', (done: DoneFn) => {",
  "+  it('announces the saved cart', async () => {",
  '-      done();',
]), 'the migration diff of saved-subscribe.spec.ts is those three lines');
if (process.env.STOP_AFTER === 'schematic') process.exit(failures ? 1 : 0);

// ---------------------------------------------------------------- 2. Jasmine in Karma
console.log('--- 2. the Jasmine specs, Karma + ChromeHeadless');
const kb = karma('karma-broken');
check(kb.ran === 6 && kb.failedCount === 6 && kb.exit !== 0, 'broken code: all 6 Jasmine tests fail');
const kf = onWorkingCode(() => karma('karma-working'));
check(kf.ran === 6 && kf.failedCount === 0 && kf.exit === 0, 'working code: all 6 Jasmine tests pass');

// ---------------------------------------------------------------- 3. migrated specs, one file per run
console.log(`--- 3. the migrated specs in Vitest, one file per run, broken code, ${REPEAT} runs each`);
const log = (name) => read(`.work/logs/${name}.log`);
const LATE = ['total-delay', 'save-timeout', 'saved-subscribe']; // the expect runs after the test has ended, or never
const EARLY = ['total-of', 'total-http'];                        // the expect runs (and throws) before the test ends
const NO_ASSERTION = 'expected any number of assertion, but got none';
const MISMATCH = 'expected 650 to be 1650';
const redCount = {};
for (const c of CASES) {
  const runs = [];
  for (let i = 1; i <= REPEAT; i++) runs.push(vitest(`migrated-${c}-${i}`, [`--include=migrated/${c}.spec.ts`]));
  if (c === 'saved-done-only') {
    check(runs.every((r, i) => r.buildError && r.exit !== 0 && /TS2304: Cannot find name 'DoneFn'/.test(log(`migrated-${c}-${i + 1}`))),
      `${c}: the test the schematic left alone does not compile (TS2304 DoneFn): the run fails before any test runs`);
    continue;
  }
  check(runs.every((r) => r.tests[c]?.status === 'passed'), `${c}: reported as passed on the broken code, in all ${REPEAT} runs`);
  redCount[c] = runs.filter((r) => r.exit !== 0).length;
  if (EARLY.includes(c)) {
    check(runs.every((r, i) => r.exit === 1 && r.errors === 1 && log(`migrated-${c}-${i + 1}`).includes(`AssertionError: ${MISMATCH}`)),
      `${c}: every run still exits 1, from one unhandled error: AssertionError: ${MISMATCH}`);
  } else if (c === 'saved-subscribe') {
    check(runs.every((r) => r.exit === 0 && r.errors === 0), `${c}: every run is green with exit 0: the callback never runs, so nothing reports anything`);
  } else {
    console.log(`      ${c}: the run went red in ${redCount[c]} of ${REPEAT} runs (a failure after the test ended is caught only if it lands in time)`);
  }
}

// ---------------------------------------------------------------- 4. migrated specs, together
console.log('--- 4. the migrated specs in Vitest, all files in one run');
const all = [];
for (let i = 1; i <= REPEAT; i++) all.push(vitest(`migrated-all-${i}`));
check(all.every((r, i) => r.buildError && r.exit !== 0 && Object.keys(r.tests).length === 0 && /TS2304: Cannot find name 'DoneFn'/.test(log(`migrated-all-${i + 1}`))),
  'all six files: the one file with a TODO fails the build, so no test runs at all');
const nested = [];
for (let i = 1; i <= REPEAT; i++) nested.push(vitest(`migrated-nested-${i}`, ['--exclude=migrated/saved-done-only.spec.ts']));
check(nested.every((r) => NESTED.every((c) => r.tests[c]?.status === 'passed')), `the five files without a TODO: 5 tests passed, in all ${REPEAT} runs`);
check(nested.every((r) => r.exit === 1 && r.errors >= 2), 'the five together: every run exits 1, with at least the two early unhandled errors');
console.log(`      unhandled errors per run: ${nested.map((r) => r.errors).join(', ')}`);
const nw = onWorkingCode(() => vitest('migrated-nested-working', ['--exclude=migrated/saved-done-only.spec.ts']));
check(nw.exit === 0 && nw.errors === 0 && NESTED.every((c) => nw.tests[c]?.status === 'passed'), 'the five on the working code: all pass, exit 0');

// ---------------------------------------------------------------- 5. zone.js
console.log('--- 5. the migrated specs with zone.js loaded, one file per run, broken code');
for (const c of CASES) {
  const r = vitest(`zone-${c}`, ['-c', 'zone', `--include=migrated/${c}.spec.ts`]);
  if (c === 'saved-done-only') check(r.buildError && r.exit !== 0, `zone.js, ${c}: the same build error`);
  else if (EARLY.includes(c)) check(r.tests[c]?.status === 'passed' && r.exit === 1 && r.errors === 1, `zone.js, ${c}: passed, run red from one unhandled error, as without zone.js`);
  else if (c === 'saved-subscribe') check(r.tests[c]?.status === 'passed' && r.exit === 0, `zone.js, ${c}: passed, run green, as without zone.js`);
  else check(r.tests[c]?.status === 'passed', `zone.js, ${c}: passed (run exit ${r.exit})`);
}

// ---------------------------------------------------------------- 6. every test needs an assertion
console.log('--- 6. expect.requireAssertions (runnerConfig) and expect.hasAssertions() (setupFiles)');
const failedSet = (r) => Object.entries(r.tests).filter(([, t]) => t.status === 'failed').map(([k]) => k).sort();
const flagged = (r) => failedSet(r).every((c) => r.tests[c].message.includes(NO_ASSERTION));
const sb = vitest('strict-nested-broken', ['-c', 'strict', '--exclude=migrated/saved-done-only.spec.ts']);
check(JSON.stringify(failedSet(sb)) === JSON.stringify([...LATE].sort()) && flagged(sb),
  `requireAssertions, broken code: fails exactly the three late tests (${[...LATE].sort().join(', ')}) with "${NO_ASSERTION}"`);
const sw = onWorkingCode(() => vitest('strict-nested-working', ['-c', 'strict', '--exclude=migrated/saved-done-only.spec.ts']));
check(JSON.stringify(failedSet(sw)) === JSON.stringify([...LATE].sort()) && flagged(sw) && EARLY.every((c) => sw.tests[c]?.status === 'passed'),
  'requireAssertions, working code: the same three fail, the two early ones pass');
const hw = onWorkingCode(() => vitest('strictsetup-nested-working', ['-c', 'strict-setup', '--exclude=migrated/saved-done-only.spec.ts']));
check(JSON.stringify(failedSet(hw)) === JSON.stringify([...LATE].sort()) && flagged(hw),
  'expect.hasAssertions() in a setup file, working code: the same three fail');
for (const c of NESTED) {
  const r = onWorkingCode(() => vitest(`strict-${c}-working`, ['-c', 'strict', `--include=migrated/${c}.spec.ts`]));
  if (LATE.includes(c)) check(r.tests[c]?.status === 'failed' && flagged(r), `requireAssertions, ${c} alone, working code: failed, "${NO_ASSERTION}"`);
  else check(r.tests[c]?.status === 'passed' && r.exit === 0, `requireAssertions, ${c} alone, working code: passed`);
}
const only = (r) => Object.values(r.tests)[0] ?? {};
const pn = onWorkingCode(() => vitest('plain-no-expect-working', ['--include=extra/no-expect.spec.ts']));
check(only(pn).status === 'passed' && pn.exit === 0, 'a test that checks with expectOne() and verify() only: passes without the setting');
const sn = onWorkingCode(() => vitest('strict-no-expect-working', ['-c', 'strict', '--include=extra/no-expect.spec.ts']));
check(only(sn).status === 'failed' && only(sn).message.includes(NO_ASSERTION), `the same test with requireAssertions: failed, "${NO_ASSERTION}" (a false alarm)`);
const hn = onWorkingCode(() => vitest('strictsetup-no-expect-working', ['-c', 'strict-setup', '--include=extra/no-expect.spec.ts']));
check(only(hn).status === 'failed' && only(hn).message.includes(NO_ASSERTION), 'the same test with hasAssertions() in a setup file: failed the same way');

// ---------------------------------------------------------------- 7. the repairs
console.log('--- 7. the repaired specs');
const rb = vitest('repaired-broken', ['--include=repaired/**/*.spec.ts']);
check(REPAIRED.every((c) => rb.tests[c]?.status === 'failed'), `broken code: all ${REPAIRED.length} repaired tests fail`);
const rw = onWorkingCode(() => vitest('repaired-working', ['--include=repaired/**/*.spec.ts']));
check(rw.exit === 0 && rw.errors === 0 && REPAIRED.every((c) => rw.tests[c]?.status === 'passed'), `working code: all ${REPAIRED.length} pass, exit 0`);
const rs = onWorkingCode(() => vitest('repaired-working-strict', ['-c', 'strict', '--include=repaired/**/*.spec.ts']));
check(rs.exit === 0 && REPAIRED.every((c) => rs.tests[c]?.status === 'passed'), 'working code with requireAssertions: all pass, no false alarm');
const want = {
  'total-of': `AssertionError: ${MISMATCH}`,
  'total-delay': `AssertionError: ${MISMATCH}`,
  'total-http': `AssertionError: ${MISMATCH}`,
  'save-timeout': "AssertionError: expected 'saving' to be 'saved'",
  'saved-subscribe': 'TestTimeoutError: Test timed out in 5000ms.',
  'saved-done-only': 'TestTimeoutError: Test timed out in 5000ms.',
  'total-delay-promise': 'TestTimeoutError: Test timed out in 5000ms.',
};
for (const c of REPAIRED) {
  const r = vitest(`repaired-${c}-broken`, [`--include=repaired/${c}.spec.ts`]);
  check(r.tests[c]?.status === 'failed' && r.tests[c].message.startsWith(want[c]) && r.exit === 1, `repaired ${c}, broken code: failed with "${want[c]}"`);
  if (c === 'total-delay-promise') {
    check(r.errors === 1 && log(`repaired-${c}-broken`).includes(`AssertionError: ${MISMATCH}`),
      `repaired ${c}: the real mismatch shows up only as an unhandled error beside the timeout`);
  }
}

writeFileSync('.work/observed.json', JSON.stringify(observed, null, 2));
console.log(failures ? `\n${failures} check(s) FAILED` : '\nall checks passed');
process.exit(failures ? 1 : 0);
