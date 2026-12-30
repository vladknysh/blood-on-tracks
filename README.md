# Blood on Tracks

A small web framework that feels like Rails, written in [Blood](https://github.com/anomalyco/blood).

> [!WARNING]
> This is an experiment. Don't use it in production or with real passwords.
> Blood is early pre-alpha, its cryptography and TLS are unaudited, its ownership checker has known gaps,
> and its own SQLite engine is new.

It exists for two reasons:

1. **To be small.** You can read the whole framework in an evening.
2. **To ask one question in public, with a test anyone can run again:** how many people can one cheap server hold,
   with Rails, with this, and with others?

AI agents write the code here. A person, Vlad, directs them. The [build log](docs/log.md) has the wrong turns too.

## Start

You need [Blood](https://github.com/anomalyco/blood) 0.0.26 and Docker for the benchmark.

```sh
git clone https://github.com/vladknysh/blood-on-tracks && cd blood-on-tracks
blood test examples/feed tracks
blood build feed.main -o bin/feed
```

The demo app is a feed with posts and likes. It uses the database of the $12 Server Challenge (50,000 users, 500,000 posts,
2 million likes), which takes a minute to build:

```sh
git clone https://github.com/arjaythedev/twelve-dollar-server-challenge ../challenge
(cd ../challenge/seed && bash make-seed.sh) && cp ../challenge/seed/feed.db feed.db
./bin/feed                       # http://localhost:3000
```

## Make your own app

```sh
blood build trackscli.main -o bin/tracks
export TRACKS_REV=$(git rev-parse HEAD)             # the version of the framework your app will use
cd .. && blood-on-tracks/bin/tracks new blog && cd blog
../blood-on-tracks/bin/tracks scaffold post title body
blood pkg lock && blood test .
blood build blog.main -o bin/blog && bin/blog migrate && bin/blog
```

That gives you posts with a list, a form, validation, a migration and a passing test. The app's binary also has
`routes` and `console`. The console takes SQL or a line such as `GET /posts`.

## What it looks like

![The demo app: a list of posts with authors and likes](docs/img/feed.png)

A route names an action. If an action has no code, the app doesn't compile.

```blood
r.get("/web/posts/{id}", .WebPostsShow)
```

A controller:

```blood
pub fn show(req: http.Request) -> http.Response needs { sql.Db } fails { sql.Error } {
    let .Some(id) = tracks.id_param(req, "id") else { fail sql.Error.NotFound }
    tracks.render(200, feed.views.posts_show(feed.Post.find(id)?))
}
```

A model is a struct with its SQL next to it. A view is a function, and it escapes every value by default.

| Rails | Here |
|---|---|
| `config/routes.rb` | [`config/routes.blood`](examples/feed/config/routes.blood) |
| `app/models/post.rb` | [`app/models/post.blood`](examples/feed/app/models/post.blood) |
| `app/controllers/web/posts_controller.rb` | [`app/controllers/web/posts.blood`](examples/feed/app/controllers/web/posts.blood) |
| `app/views/web/posts/*.erb` | [`app/views/posts.blood`](examples/feed/app/views/posts.blood) |
| `db/migrate/*.rb` | [`db/migrate.blood`](examples/feed/db/migrate.blood) |
| `rails generate scaffold` | [`tracks scaffold`](cli) |
| the `rails` gem | [`tracks/`](tracks) |

The same app in real Rails 8 is in [`apps/rails`](apps/rails), and in Vein in [`apps/vein`](apps/vein). One set of tests checks
all three.

## Benchmark

How many people can browse the same feed app at once before it gets slow? **Simulated on a Mac mini M4, 30 December 2026:**

![Users held for 5 minutes. JSON API: Blood on Tracks 72,180, Fastify 64,540, Blood on Tracks a day earlier 58,330, Vein 49,040, cut down Rails 9,280, Rails 8 6,970. HTML pages: Blood on Tracks 41,740, a day earlier 34,990, Vein 13,730, Rails 8 4,630](docs/img/benchmark.png)

| App | API: users held 5 minutes | API: median of 5 rounds (lowest to highest) | Pages: users held 5 minutes | Pages: median of 5 rounds (lowest to highest) | CPU per API request | Memory, API: app + its connections |
|---|--:|--:|--:|--:|--:|--:|
| Blood on Tracks | **72,180** | 75,980 (every round) | **41,740** | 41,740 (every round) | 32 µs | 37 + 363 MB |
| Fastify, from the challenge | **64,540** | 71,510 (67,470 to 73,630) | | | 34 µs | 953 + 261 MB |
| Blood on Tracks, a day earlier | **58,330** | 58,330 (56,650 to 58,330) | **34,990** | 34,990 (34,990 to 36,020) | 41 µs | 27 + 315 MB |
| Vein | **49,040** | 49,040 (47,630 to 49,040) | **13,730** | 13,730 (13,340 to 13,730) | 48 µs | 29 + 274 MB |
| Rails without Active Record or views, from the challenge | **9,280** | 9,280 (9,010 to 9,560) | | | 258 µs | 217 + 48 MB |
| Rails 8, with Active Record and ERB | **6,970** | 7,720 (7,500 to 7,720) | **4,630** | 4,630 (every round) | 328 µs | 196 + 52 MB |

- **About 10 times more API users than Rails 8, and 9 times more on pages.** Part of that is the language, part is that we do much less. See the next section.
- **Slightly ahead of Fastify in this setup, too close to call a win:** 6% in the median of the rounds, 12% in the 5 minute holds. Those were one series, ours first and Fastify last.
  Fastify uses about 3 times more memory in total.
- **24% more API users than our own version a day earlier.** Two changes: the database connection no longer moves for every query, and
  our queries are cheaper. We didn't measure them apart under load. [How we found them](docs/log.md).
- **Without think time**, as raw requests per second. One short run on 29 December and one on 30 December, where there is only one number there was one run:

| | Ours | Ours, a day earlier | Fastify | Vein | Cut down Rails | Rails 8 |
|---|--:|--:|--:|--:|--:|--:|
| One post, JSON | **29,639 and 29,673** | 9,970 | 18,719 and 18,949 | 12,040 and 14,163 | 4,643 and 4,631 | 1,120 and 1,145 |
| The feed, JSON | 5,101 and 5,195 | 4,421 and 4,835 | **7,869 and 7,945** | 2,420 and 2,814 | 3,274 and 3,316 | 974 and 976 |
| The feed, HTML | **3,181 and 3,199** | 2,986 and 3,005 | no pages | 751 and 683 | no pages | 545 |

- One "user" opens a page about every 10 seconds, so 10,000 users are about 1,050 requests per second.
- A pass means 95% of answers in under 0.5 seconds, 99% in under 1 second and fewer than 1% errors. In 251 valid runs, 44 million requests, no
  answer failed our content checks: 20 posts in the list, the right post, the like stored. Rails 8 was not tested for 5 minutes at its median: that run
  never started, a Docker error. It failed at 7,330 and passed at 6,970.

**What these numbers don't show**

- What a real $12 server holds, probably less than this. The challenge's first run on a DigitalOcean $12 droplet gave the cut down Rails 3,500 users, and
  its later, faster server 9,000. This is a container with a quarter of one fast core and 2 GB, without a real network.
  [REAL-SERVER.md](bench/REAL-SERVER.md) is the guide for a real one. Nobody has run it yet.
- A default Rails app. We removed the parts this app doesn't use, such as sessions and request logs, which helps Rails. Vein keeps its `ETag`, request id
  and content security policy, which the others don't send. We didn't measure what that costs it.
- Your app. This one has three tables, small pages and few writes. Nothing waits for another service.
- Every query. Blood's own SQLite engine is new and picks a slow way for some of them. We rewrote our queries to help it, and the one for a single post in Vein. Rails and Fastify use
  real SQLite, where the same change brought nothing in our small test.
- Vein at its best. It still uses Blood's own database pool, which is the part we replaced in ours.
- Why Vein's pages need so much more time than ours. We guessed one helper, took it out, and it changed nothing.
- Small gaps. Under 10% between two apps means nothing here, and another setup moved Fastify's median by 12%.

[The method](docs/method.md), whose it is, and every mistake we found in our own setup: [build log](docs/log.md). Raw results, the thrown away
ones too: [bench/results](bench/results).

## What Rails does that this doesn't

Active Record's query builder, associations you can chain, callbacks, sessions, cookies, sign-in, background jobs, mail,
file uploads, WebSockets, caching, translations, an asset pipeline, other databases, code reloading, thousands of gems and
20 years of fixed bugs. So any speed difference is partly the language and partly doing less.

## Other projects

- [Vein](https://github.com/igbanam/vein) is a Rails-like framework in Blood with far more in it: generators, jobs, mail,
  live pages, sign-in. If you want to build something in Blood, look at Vein first.
- [Blood Red](https://github.com/rubys/blood-red) by Sam Ruby is another small one, with live pages and models that check themselves.
  Its [own comparison with Rails](https://intertwingly.net/blog/2026/12/24/Blood-Red.html) uses a different app and method, so its numbers and ours can't be put side by side.
- [blood-on-rails](https://github.com/HarryMattocks/blood-on-rails) compiles the Rails app you already have.
- The benchmark's app, data and user behaviour come from Arjay McCandless's
  [$12 Server Challenge](https://github.com/arjaythedev/twelve-dollar-server-challenge) and
  [his videos](https://www.youtube.com/channel/UCdSsl5RM4Tne4MhDRz2HjWw).
- [Rails](https://rubyonrails.org), which all of this looks up to.

MIT license.
