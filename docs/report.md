# Report: the first 12 hours

**Blood on Tracks works, and it holds about 8 times more users than Rails 8 on the same small simulated server. It also does far less
than Rails, and it loses to Fastify.**

29 December 2026, 01:05 to 13:05. AI agents wrote the code, a person set the goal and the rules.

## What works

- **The framework:** 270 lines in [`tracks/`](../tracks). Routes, controllers, models, validations, migrations, templates that escape by default,
  and a console. (measured, `wc -l`)
- **A generator:** `tracks new` and `tracks scaffold`. A test makes an app, runs its tests, builds it and uses it over HTTP. (measured)
- **One app, three times:** in this framework, in Rails 8 and in [Vein](https://github.com/igbanam/vein). Each passes the same 60 checks. (measured)
- **A benchmark anyone can run again:** Arjay McCandless's method, with our changes listed in [method.md](method.md).

## The numbers

Users browsing at once, held for 5 minutes. Simulated on a Mac mini M4: a quarter of one core, 2 GB. (measured)

| App | JSON API | HTML pages |
|---|--:|--:|
| Fastify, from the challenge | 73,080 | |
| Blood on Tracks | 64,780 | 39,240 |
| Vein | 51,690 | 13,870 |
| Rails without Active Record or views, from the challenge | 9,330 | |
| Rails 8, as people write it | 8,270 | 4,970 |

- On a whole core Rails held 31,080 API users and ours at least 196,800, where Docker's own limit ended the test. (measured)
- How much of the gap is the language and how much is doing less, we don't know. (not measured)
- The challenge got 9,000 users on a real server for the cut down Rails app, close to our 9,330. For Fastify it got 57,000, and we get
  73,080. So the simulation is close for one app and too kind to another. (measured here, read there)

## What it can't do

- Real use. Blood is early pre-alpha, its cryptography is unaudited, and its SQLite engine is new.
- Sessions, sign-in, jobs, mail, uploads, WebSockets, caching, other databases, code reloading.
- Survive a crash in one request: in Blood a runtime trap stops the whole server. 18,000 broken requests caused none. (measured)
- Use more than one core. One process, one thread.

## What broke

- **5,000 users got only timeouts while all 59 checks were green.** One query read 500,000 posts. A test with a time limit guards it now.
- **The benchmark was wrong four times** before it was right: its own memory limit, a CPU limit that hurt Rails, a Mac that slows down when idle, and a
  command of ours that stopped a test. The last one put a too low Rails number in the README for a few minutes.
- **YouTube refused the subtitles** all night. We read his code, results and video descriptions, not what he says in the videos.

The whole story is in the [build log](log.md).

## Not done

- A run on a real $12 server. [The guide](../bench/REAL-SERVER.md) is written and not tried.
- [blood-on-rails](https://github.com/HarryMattocks/blood-on-rails) in the comparison: it can't compile our Rails app yet, see [DECISIONS.md](../DECISIONS.md).

## What to do next

1. Run it on a real server for an evening, about $1. It answers the biggest doubt about these numbers.
2. Tell Blood's authors about the slow query plans, with a small example. It would help every Blood app.
3. Decide if this stays a small thing to learn from, or grows. For a real app in Blood, Vein is the better start today. (opinion)
