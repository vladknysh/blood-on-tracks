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

How many people can browse the same feed app at once before it gets slow? **Simulated on a Mac mini M4, 29 December 2026:**

![Users held for 5 minutes. JSON API: Fastify 73,080, Blood on Tracks 64,780, Vein 51,690, cut down Rails 9,330, Rails 8 8,270. HTML pages: Blood on Tracks 39,240, Vein 13,870, Rails 8 4,970](docs/img/benchmark.png)

| App | API: users held 5 minutes | API: median of 5 rounds (lowest to highest) | Pages: users held 5 minutes | Pages: median of 5 rounds (lowest to highest) | CPU per API request | Memory, API: app + its connections |
|---|--:|--:|--:|--:|--:|--:|
| Fastify, from the challenge | **73,080** | 80,980 (70,000 to 85,840) | | | 28 µs | 1,078 + 349 MB |
| Blood on Tracks | **64,780** | 64,780 (62,920 to 64,780) | **39,240** | 39,240 (37,020 to 40,410) | 37 µs | 32 + 320 MB |
| Vein | **51,690** | 51,690 (every round) | **13,870** | 14,600 (13,380 to 14,600) | 46 µs | 32 + 270 MB |
| Rails without Active Record or views, from the challenge | **9,330** | 9,820 (9,000 to 9,820) | | | 255 µs | 209 + 63 MB |
| Rails 8, with Active Record and ERB | **8,270** | 8,270 (7,800 to 8,270) | **4,970** | 4,970 (4,420 to 4,970) | 290 µs | 170 + 37 MB |

- **We lose to Fastify** on the JSON API, by 11% in the 5 minute hold and by 20% in the median of the short rounds. It uses about 4 times
  more memory in total.
- **About 8 times more users than Rails 8**, on both. Without think time, as raw requests per second, it is 4.5 times on the JSON feed and 5.7 times
  on the HTML list. Part of that is the language, part is that we do much less. See the next section.
- **On a whole core**, one short check with 30 second holds, API only: Rails 31,080 users, ours at least 196,800. There Docker's Linux ran out of
  open files.
- One "user" opens a page about every 10 seconds, so 10,000 users are about 1,060 requests per second.
- A pass means 95% of answers in under 0.5 seconds, 99% in under 1 second and fewer than 1% errors. In 157 valid runs no
  answer had the wrong content.

**What these numbers don't show**

- What a real $12 server holds, probably less than this. The challenge's first run on a DigitalOcean $12 droplet gave the cut down Rails 3,500 users, and
  its later, faster server 9,000. This is a container with a quarter of one fast core and 2 GB, without a real network.
  [REAL-SERVER.md](bench/REAL-SERVER.md) is the guide for a real one. Nobody has run it yet.
- A default Rails app. We removed the parts this app doesn't use, such as sessions and request logs, which helps Rails. Vein keeps its `ETag`, request id
  and content security policy, which the others don't send. We didn't measure what that costs it.
- Your app. This one has three tables, small pages and few writes. Nothing waits for another service.
- Every query. Blood's own SQLite engine is new and picks a slow way for some of them. We rewrote the main query to help it.
- Why Vein's pages need so much more time than ours. We guessed one helper, took it out, and it changed nothing.
- Small gaps. Under 10% between two apps means nothing here.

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
