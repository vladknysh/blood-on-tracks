# Blood on Tracks

A small Rails-like framework in Blood (`tracks/`), one demo app written three times (`examples/feed`, `apps/rails`, `apps/vein`), and a
benchmark that compares them (`bench/`). Read `docs/app.md` first: it is the contract all of them follow.

## Commands

```sh
blood check                                    # seconds
blood test examples/feed tracks                # tests without a server
blood build feed.main -o bin/feed
CHALLENGE=../challenge test/run.sh bin/feed    # both HTTP suites, 42 + 18 checks
CHALLENGE=../challenge test/image.sh tracks-feed # the same suites against a Docker image
test/generator.sh                              # makes, tests and uses a new app, 30 seconds. Uses the last commit
node bench/bench.mjs                           # lists the benchmark's commands
```

`CHALLENGE` is a clone of github.com/arjaythedev/twelve-dollar-server-challenge with its seed built. Never serve the seed
itself, the app writes to it. Ruby and Node apps run in containers only. `DOCKER_HOST` moves the whole benchmark to another Docker,
for example a VM of its own. Never mix results of two machines in one table.

## Conventions

- Add something to `tracks/` only when an app needs it. The framework stays small enough to read in an evening.
- Prefer Blood's own libraries (`http`, `html`, `sql`). Its skill, in the toolchain's `share/skill`, beats your memory.
- A change to the app goes into all versions and into `docs/app.md`, with a test in `test/app.test.mjs`.
- No caching between requests in any app we compare.
- Every number in the README comes from a file in `bench/results`. Say "simulated on a Mac mini M4", never "a $12 server".
- A real choice goes to `DECISIONS.md`: what won, and why each other option lost. What happened goes to `docs/log.md` the
  same day, failures too.
- Simple English, short sentences, no long dashes.
