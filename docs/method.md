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
| [How Many Users Can a $12 Server Handle?](https://www.youtube.com/watch?v=GFtFIxrAjIs) (25 Sep) | 1 shared vCPU, 2 GB | Nginx, Node and Postgres on one box | Two small caching changes. Best: 14,050 users |
| [Which Programming Language Can Handle the Most Users?](https://www.youtube.com/watch?v=sQXFhh_PiG4) (2 Oct) | the same | The same API behind Nginx, Postgres, later SQLite | The language: 8 of them |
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

That is about one request every 10 seconds, so 10,000 users are about 900 requests per second.

[load]: https://github.com/arjaythedev/twelve-dollar-server-challenge/blob/main/bench/load.js

## When a server passes

95% of answers in under 500 ms, 99% in under 1 second, and under 1% errors. He warms the server up, doubles the users until
it fails, narrows the gap, and then holds the last good number for 5 minutes. The score is the most users that pass.
In his later work a run doesn't count when a load generator uses over 75% of its CPU.

## What we copied

- The API, the schema, the seed script, his 42 checks and his rules: no caching between requests, and a write
  is on disk before the answer.
- The user above, the pass limits, the search for the limit, and a last 5 minute hold.
- 1 CPU, 2 GB, no swap, a fresh copy of the database for every run.

## What is different here

| | He | We |
|---|---|---|
| Server | A rented DigitalOcean box, x86-64 | **Simulated on a Mac mini M4**: a Linux container with 1 CPU and 2 GB. One M4 core is much faster than a cheap shared vCPU, so **our user counts are far too high for a real $12 server.** Only compare the apps with each other |
| Network | Real, between two machines | The load generator shares the container's network. No network card, no lost packets |
| Load generator | k6 | Our own in Go, because k6 needs more memory than we have. It follows his script step by step. [bench/README.md](../bench/README.md) compares the two |
| Search | Within 250 users, one 5 minute hold | Within 5%, 30 second holds, 5 rounds in shuffled order, then a 5 minute hold |
| Nginx | Optional | None, every app is served directly |
| Pages | JSON only | JSON, and the same visit on HTML pages, because pages are what Rails is for |
| Checks | Status codes | The content too: 20 posts in the list, the right post, the like stored |
