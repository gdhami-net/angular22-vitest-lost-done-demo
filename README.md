# angular22-vitest-lost-done-demo

Angular's `refactor-jasmine-vitest` schematic deletes a `done()` call that sits
inside a callback and makes the test `async`. This demo shows what that does to
six small Jasmine specs, what Vitest reports for the migrated tests on a service
that is broken on purpose, what finds those tests afterwards, and that the
repaired tests fail again on the broken code.

Companion to the post "Find the Angular tests that stopped checking anything
after the move to Vitest" on gdhami.net.

## What it proves

`npm run check` (`check.mjs`) does all of this and prints one PASS or FAIL line per
claim. It exits 1 if any line says FAIL.

1. It copies `src/jasmine/*.spec.ts` to `.work/fresh/`, runs
   `ng g @schematics/angular:refactor-jasmine-vitest` on the copy, and asserts:
   five specs lose their nested `done()` (a lone `;` is left, the test becomes
   `async`, no TODO); `subscribe(() => done())` is left as it was, with the
   manual-migration TODO; the summary reports one TODO. After Prettier, the
   output is byte for byte `src/migrated/`, which is committed as the tag
   `vitest-migration` on top of the tag `jasmine`.
2. `git diff -G'done\(\);' --name-only jasmine vitest-migration -- '*.spec.ts'`
   lists the five files that lost a nested `done()`, and only those.
3. The Jasmine specs in Karma (ChromeHeadless): all six fail on the broken
   service and pass on the working one.
4. The migrated specs in Vitest, each file alone, three runs each, broken service:
   every test is reported as passed. `of()` and the flushed HTTP call turn the
   run red every time with one unhandled error
   (`AssertionError: expected 650 to be 1650`). The test whose subject never emits
   is green with exit code 0 every time. The `delay()` and `setTimeout` tests are
   reported, not asserted: whether their late error is caught changes from run
   to run.
5. All six migrated files in one run: the TODO file fails the build
   (`TS2304: Cannot find name 'DoneFn'`) and no test runs. The other five in one
   run: five passed, exit 1, at least two unhandled errors.
6. With `zone.js` loaded: the same picture.
7. `expect.requireAssertions` (in `vitest-strict.config.ts`, linked through the
   unit-test builder's `runnerConfig`) and `expect.hasAssertions()` in a
   `beforeEach` of a setup file: on the working service both fail exactly the
   three tests whose `expect` runs after the test ends (`total-delay`,
   `save-timeout`, `saved-subscribe`) with
   `expected any number of assertion, but got none`, and pass `total-of` and
   `total-http`. A test that checks only with `expectOne()` and `verify()`
   (`src/extra/no-expect.spec.ts`) passes without the setting and fails with it:
   a false alarm.
8. The repaired specs in `src/repaired/`: all fail on the broken service and pass
   on the working one, with `requireAssertions` on too. The `firstValueFrom`
   versions fail with the real mismatch, or with `Test timed out in 5000ms.`
   where the event never comes. The `new Promise<void>((done) => ...)` version
   suggested in the issue fails by timing out, and the mismatch shows up only as
   an unhandled error beside it.

The broken service is `src/app/cart.service.ts` (the sum drops the last price,
`save()` never finishes). `check.mjs` copies `scripts/cart.service.fixed.ts` over
it for the "working" runs and puts the broken one back afterwards.

## Run it

```bash
npm install
npm run check
```

Karma needs Chrome. Full logs and the JSON reports of every run go to `.work/`
(git-ignored); `.work/observed.json` has the exit code, the unhandled-error count
and each test's status for every run.

`npm test` runs the migrated specs as the migration left them. It fails at build
time on purpose: the spec the schematic left with a TODO doesn't compile.

## Versions

Node 26.12.1, npm 11.20.0, Windows 11.
Angular 22.3.4 (`core`, `common`, `compiler`, `platform-browser`, `compiler-cli`),
`@angular/build` 22.3.2, `@angular/cli` 22.3.2, `@schematics/angular` 22.3.2,
Vitest 5.1.2 on jsdom 31.3.0, RxJS 7.8.2, TypeScript 6.0.3, zone.js 0.16.4,
Prettier 3.10.3, Karma 6.4.4, karma-jasmine 5.1.0, karma-chrome-launcher 3.2.0,
karma-jasmine-html-reporter 2.3.0, karma-coverage 2.2.1, jasmine-core 5.13.0,
@types/jasmine 5.1.15.

## What one run looked like

The first full run (2026-12-27), each migrated file alone, three runs each, on the
broken service. Its `observed.json` is kept as `results/first-full-run.json`, and the
log of the first `total-of` run, quoted in the post, as
`results/first-full-run-total-of.log`.

| spec | the `expect` runs | test | run |
| --- | --- | --- | --- |
| `total-of` (`of()`) | during the test, throws inside `subscribe` | passed x3 | exit 1 x3, 1 unhandled error |
| `total-http` (`HttpTestingController.flush`) | during the test | passed x3 | exit 1 x3, 1 unhandled error |
| `total-delay` (`delay(20)`) | 20 ms after | passed x3 | exit 1 once, exit 0 twice |
| `save-timeout` (`setTimeout`, 50 ms) | 50 ms after | passed x3 | exit 0 x3 |
| `saved-subscribe` (subject never emits) | never | passed x3 | exit 0 x3 |
| `saved-done-only` (the TODO one) | - | build error | exit 1 |

The five files together, three runs: 5 passed each time, and 2, 3, then 4
unhandled errors. The counts for the late tests change between runs; the check
asserts only what held in every run.

Two more full runs on 2026-12-28 (`results/second-full-run.json`,
`results/third-full-run.json`) gave the same picture for the asserted cases, and
for the late ones: `total-delay` and `save-timeout` exit 0 in all six runs, and
the five files together had 2 unhandled errors in all six. Over the three full
runs, `total-delay` turned the run red once in nine, `save-timeout` never, and
the five together had 2 unhandled errors seven times out of nine, 3 and 4 once each.

## Edge cases the post leaves out

- The schematic's raw output reprints every test it changes with four-space
  indents and leaves `;` where `done()` was, so in a two-space codebase the whole
  test shows as changed. A Prettier pass removes the `;` and the noise.
- The report file the schematic writes (`jasmine-vitest-<date>.md`) lists the one
  TODO. The five tests that lost `done()` aren't in it.
- Issue #34730's own repro uses `subscribe(() => done())`. In 22.3.2 that shape
  already gets the TODO; the bug needs braces around the callback body.
- Why the nested call goes: the lifecycle transformer replaces any `done();`
  statement it finds while walking nested functions with an empty statement.
  `() => done()` has the call as the arrow's body, not a statement, so it is not
  matched and trips the "unhandled usage" check instead.
- RxJS 7 catches a throw inside a `next` callback and rethrows it from a
  `setTimeout` (`reportUnhandledError`). That's why even the `of()` test passes.
- `requireAssertions` counts an `expect` that threw inside `subscribe`, so it
  doesn't flag `total-of` and `total-http`. Their failures reach the run as
  unhandled errors instead.
- The unit-test builder's `isolate` option defaults to `false`, so the files of
  one run share a worker.
- When `zone.js` is in `node_modules` and `polyfills` isn't set, the builder adds
  `zone.js` and `zone.js/testing` by itself. This demo sets `polyfills: []` and
  has a `zone` configuration for the zone.js runs.
- The Karma builder's default setup (no `karma.conf.js`) loads four plugins:
  `karma-jasmine`, `karma-chrome-launcher`, `karma-jasmine-html-reporter` and
  `karma-coverage`. Without the last two it stops before any test runs.
- The diff search lists files, not tests, and only works while the migration is
  a commit of its own.
- PR angular/angular-cli#34787 (open on 2026-12-27) changes the schematic to keep
  a nested `done` and add the TODO, so after it ships these tests are left for
  you to migrate by hand.

## License

MIT, see `LICENSE`.
