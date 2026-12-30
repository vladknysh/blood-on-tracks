# Report: the first night

> Written on 29 December. The numbers below are from the first setup and the first version. The current ones are in the [README](../README.md), the story in the [log](log.md).

**Blood on Tracks works, and it holds about 8 times more users than Rails 8 on the same small simulated server. It also does far less
than Rails, and it loses to Fastify.**

29 December 2026, 01:05 to 11:35. AI agents wrote the code, a person set the goal and the rules.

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
| Rails 8, with Active Record and ERB | 8,270 | 4,970 |

- Without think time the gap to Rails is smaller: 4.5 times on the JSON feed, 5.7 times on the HTML list. (measured)
- One short check on a whole core, 30 second holds, API only: Rails 31,080, ours at least 196,800. (measured)
- How much of the gap is the language and how much is doing less, we don't know. (not measured)
- **A real $12 server will probably hold fewer.** The challenge's leaderboard server gave the cut down Rails 9,000 users, close to our 9,330. But on
  DigitalOcean's $12 droplet its first run gave 3,500. (read in the challenge's results; "probably" is inferred)

## What it can't do

- Real use. Blood is early pre-alpha, its cryptography is unaudited, and its SQLite engine is new.
- Sessions, sign-in, jobs, mail, uploads, WebSockets, caching, other databases, code reloading.
- Survive a crash in one request: in Blood a runtime trap stops the whole server. 18,000 broken requests caused none. (the log has the count, we kept no output)
- Use more than one core. One process, one thread.

## What broke

- **5,000 users got only timeouts while all 59 checks were green.** One query read 500,000 posts. A test with a time limit guards it now.
- **The benchmark was wrong several times** before it was right. The worst: its own memory limit, a CPU limit that hurt Rails, a Mac that slows down when idle, and a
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
