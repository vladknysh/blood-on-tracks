# The method, and where it comes from

The question "how many real users can one cheap server hold?" and the way to answer it are Arjay McCandless's.
This page says what he does video by video, what we copied and what we couldn't.

**Sources.** His public code (all MIT): the [$12 server challenge][12], the [multi-core challenge][multi] and the
[realistic load test skill][skill]. Also the descriptions and chapters of nine videos. YouTube refused our requests for
the subtitles, so a detail that is only spoken in a video may be missing here.

[12]: https://github.com/arjaythedev/twelve-dollar-server-challenge
[multi]: https://github.com/arjaythedev/multicore-server-challenge
[skill]: https://github.com/arjaythedev/realistic-load-test

## His videos

| Video | Server | App and database | What changes |
|---|---|---|---|
| [How Many Users Can a $12 Server Handle?](https://www.youtube.com/watch?v=GFtFIxrAjIs) (25 Sep) | 1 shared vCPU, 2 GB | Nginx, Node and Postgres on one box | Two small caching changes |
| [Which Programming Language Can Handle the Most Users?](https://www.youtube.com/watch?v=sQXFhh_PiG4) (2 Oct) | the same | The same API behind Nginx, Postgres, later SQLite | The language: 8 of them. Best: 14,050 users |
| [I Asked Expert Programmers to Max Out a $12 Server](https://www.youtube.com/watch?v=QGWKCaglSBI) (13 Oct) | the same | A feed API on SQLite: 50,000 users, 500,000 posts, 2 million likes | Everything but the rules. Best then: 64,000 |
| [More CPUs = Better?](https://www.youtube.com/watch?v=pG3xXuNdL34) (16 Oct) | 1, 2, 4 and 8 cores | Nginx and Postgres | The cores, with 4 languages |
| [Max Out a $12 Server (again)](https://www.youtube.com/watch?v=-BFt49ula08) (23 Oct) | 1 vCPU, 2 GB | The feed API on SQLite | New entries, and which limit stopped each: CPU, memory, disk or connections |
| [Can ONE server support 1,000,000 users?](https://www.youtube.com/watch?v=b5las-6cAV0) (27 Oct) | 1 to 16 cores | SQLite, then Postgres | The cores, with 6 standard frameworks |
| [How many users with NORMAL frameworks?](https://www.youtube.com/watch?v=RtkbcX11iVI) (30 Oct) | 8 cores, database on the same box | A Medium-like API on Postgres | Frameworks people really use, Rails too |
| [218 Developers COMPETE](https://www.youtube.com/watch?v=TbsynnWC6BA) (3 Nov) | 1 vCPU, 2 GB | The feed API on SQLite | The top 10 entries, step by step through one request |
| [Is rust actually faster?](https://www.youtube.com/watch?v=yt5_sCEIpIo) (10 Dec) | none | Two Python libraries moved to Rust | Not a load test, so not used here |

## What one "user" does

From [`bench/load.js`][load]. One user is one person with one connection:

1. Opens the feed, then reads for 3 to 7 seconds.
2. Opens one post from that feed, then reads for 3 to 8 seconds.
3. Likes it 15% of the time. Writes a new post 2% of the time.
4. Rests for 5 to 15 seconds and starts again.

That is about one request every 10 seconds, so 10,000 users are about 1,060 requests per second.

**On our pages** the visit is almost the same: the list, one post, the same pauses. In place of the like, 15% open the author's page. The 2% who
write open the form, send it and read their new post. So pages have fewer writes than the API: about 2% of visits, not 17%.

[load]: https://github.com/arjaythedev/twelve-dollar-server-challenge/blob/main/bench/load.js

## When a server passes

95% of answers in under 500 ms, 99% in under 1 second, and under 1% errors. He warms the server up, doubles the users until
it fails, narrows the gap, and then holds the last good number for 5 minutes. The score is the most users that pass.
In his later work a run doesn't count when a load generator uses over 75% of its CPU.

## What we copied

- The API, the schema, the seed script, his 42 checks and his rules: no caching between requests, and a write
  is committed before the answer. As in his rules, that is SQLite's WAL with `synchronous=NORMAL`: a power cut can lose the last writes.
- The user above, the pass limits, the search for the limit, and a last 5 minute hold.
- One slow CPU, 2 GB, no swap, a fresh copy of the database for every run.

## What is different here

| | He | We |
|---|---|---|
| Server | Rented, x86-64: DigitalOcean's $12 droplet in the videos and the first results, a faster Synteq box for the leaderboard | **Simulated on a Mac mini M4**: a Linux container with a quarter of one core and 2 GB. See below why a quarter. **Our user counts are not what a real $12 server holds.** Only compare the apps with each other |
| Network | Real, between two machines | The load generator shares the container's network. No network card, no lost packets |
| Load generator | k6 | Our own in Go, because k6 needs more memory than we have. It follows his script step by step. `bench.mjs k6` runs both, one after the other |
| Search | For the leaderboard: 2 minute probes to within about 5%, then a 5 minute hold | Within 5%, 30 second holds, 5 rounds in shuffled order, then a 5 minute hold |
| Nginx | Optional | None, every app is served directly |
| Connections | Two entries close connections above their own limit: 60,000 (Fastify) and 16,000 (`rails-metal`) | We raised both to 300,000, the same as for our app |
| `io_uring` | Possible on his box | Blocked by Docker, so both Blood apps use `epoll` |
| Pages | JSON only | JSON, and a similar visit on HTML pages, because pages are what Rails is for |
| Checks | Status codes | The content too: 20 posts in the list, the right post, the like stored |

## Two setups

The first night ran in Docker Desktop. Since 29 December, 12:15, the benchmark has a Linux VM of its own (Lima, 4 CPUs, 6 GB, Docker 29). The README shows only the second one. Never compare a number from one
with a number from the other: Fastify's median was 80,980 users in the first and 71,510 in the second, and we don't know why. The sections about k6 and the whole core are from the first night.

## Our load generator next to k6

2,000 users for a minute, one after the other. 95% of answers were faster than:

| App | Ours | k6, the challenge's script |
|---|--:|--:|
| Rails 8 | 0.77 ms | 0.87 ms |
| Blood on Tracks | 0.14 ms | 0.26 ms |

k6 itself needs a little more time for each answer. Both are far under the 500 ms limit. That is all this shows: we didn't compare them near an app's limit.

## Why a quarter of a core

One M4 core is much faster than a cheap vCPU. The challenge publishes the CPU time per request and the score of its entries on the server
of its leaderboard, a Synteq VPS. We run two of them, so we can compare. Each at its own limit:

| Entry | CPU per request there | Here | Users there | Users here, in a quarter of a core |
|---|--:|--:|--:|--:|
| Fastify | 128 µs | 34 µs | 57,000 | 64,540 |
| `rails-metal` | 1,043 µs | 258 µs | 9,000 | 9,280 |

Both need about 4 times less CPU here, so a quarter is close to **that** server. It is not close to DigitalOcean's $12 droplet, which the challenge calls about
2 times slower: there `rails-metal`, maybe an older version, held 3,500 users. Fastify stopped at 77% of the CPU on the Synteq box. The likely reason is that it
starts to close connections at 60,000. We raised that number here.

We chose the quarter before these results, from Fastify at 57,000 users on a whole core: 31 µs, and 29 µs when we measured it again. `rails-metal` at 9,000 users on a whole core needed 562 µs, which made us
fear that a quarter is too hard on Ruby. At its limit it does its work in bigger groups and needs less. To check
the choice, we also ran Rails and our app on a whole core (`QUOTA=100000`): one search each, 30 second holds, API only. Rails
held 31,080 and our app at least 196,800, so ours stays at least 6 times ahead. We didn't check the others or the pages. We can't see our app's limit there, because at about 200,000 connections Docker's Linux runs out
of open files.

The quarter is 25 ms of every 100 ms, Docker's default. So an answer can wait up to 75 ms for the next turn, and p95 includes that.
We first tried 2.5 ms of every 10 ms. That made Rails need 833 µs per request, not 471 µs, which would have been unfair. [The runs](../bench/results/discarded/3-short-cpu-slices.jsonl).

## One core is always busy

A Mac runs Docker slower when Docker has little to do. The same calculation took 9.0 seconds of CPU time in a quarter of a core, and 4.3 seconds
when another core was busy. Slow apps make little load, so they would get a slower computer. During each run one more core of Docker's
Linux does nothing but count, and the load generator has the other two. A real server doesn't need this. [The measurement](../bench/results/2026-12-29-idle-speed.txt).
We checked the new VM only on a whole core ([5.5 seconds each time](../bench/results/2026-12-30-idle-speed.txt)), where the old one didn't slow down either. So we don't know if it has the problem, and kept the busy core.

## Small differences

Small differences that stay: Vein sends an `ETag`, a request id and a content security policy. We didn't measure what that costs it. We took the `ETag`
and the request id out of Rails, because our app has neither.

When the load generator gives up before the app does, the result says "at least", not a limit.
