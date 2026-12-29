# Plan

Shift: 29 December 2026, 01:05 to 11:35 Kyiv.

- [x] Read the method, both existing projects, Blood's skill
- [x] App contract (`docs/app.md`) and shared HTTP tests (`test/app.test.mjs`)
- [x] Rails app in `apps/rails`
- [x] Thin slice (route, controller, SQLite, template, test)
- [x] Feed app in Blood on Tracks passes both suites
- [x] Public repo
- [x] Harness in `bench/`
- [x] Generators, migrations command, console
- [x] The same app in Vein
- [x] First official run (the third try, see the log)
- [x] The last checks of the run, the results in the README
- [x] From 11:30: no features. Fresh clone, review, report

Second round, from 29 December 12:00: faster, and measured again.

- [x] Find what costs time, on Linux with `perf`
- [x] The connection stays in place, cheaper queries, tests
- [ ] All apps again in the new VM, the version from before included, at night
- [ ] README, chart, method and report with the new numbers

Next, not started: a run on a real $12 server, see `bench/REAL-SERVER.md`.

