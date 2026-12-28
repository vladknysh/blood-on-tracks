# The feed app in Rails

The Rails half of the comparison. `docs/app.md` at the root of the repo is the contract both apps follow.

| | |
|---|---|
| Ruby | 4.0.10, YJIT on |
| Rails | 8.1.4.1 (Active Record, Action Controller, Action View) |
| Puma | 8.2.1, serving clients directly |
| SQLite | sqlite3 gem 2.12.0 (SQLite 3.55.0) |
| JWT | jwt gem 3.6.0 |

Every gem is pinned with its checksum in `Gemfile.lock`.

## Run it

```bash
docker build -t feed-rails apps/rails
docker run -p 3000:3000 -v /path/to/data:/data \
  -e SQLITE_PATH=/data/feed.db -e JWT_SECRET=twelve-dollar-challenge -e HOST=0.0.0.0 -e PORT=3000 feed-rails
```

The container runs as uid 1000, which must be able to write the database and its folder.
No migrations run: the database already exists.

## How it is built

- `User`, `Post` and `Like` are normal Active Record models. `Post.with_details` joins the author and counts the
  likes in one query, so a list of 20 posts is one query.
- The pages are controllers in `app/controllers/web` with ERB views, a layout and a `_post` partial.
  The JSON API is `app/controllers/api`, on `ActionController::API`.
- Nothing is cached between requests: no fragments, responses or query results. Prepared statements are reused.
- Forged form posts are refused by the `Sec-Fetch-Site` and `Origin` headers. Rails 8.2 will have this built in as
  `protect_from_forgery using: :header_only`. Rails 8.1 doesn't, so `HeaderForgeryProtection` has the same rule in a few lines.
- The new post form uses `fields` inside a plain `<form>` tag. `form_with` always adds `accept-charset="UTF-8"`, and the
  contract's form doesn't have it. The username input is written out because `text_field` puts its attributes in another order.
- Middleware that neither half uses is removed in `config/application.rb`. `ActionDispatch::Static` stays, because
  Rails serves `/feed.css`.

## Settings, and where the advice comes from

| Setting | Why |
|---|---|
| 1 process, 3 threads | One process per core, and 3 threads is the Rails default ([Rails tuning guide][guide]) |
| YJIT, default 128 MiB limit | Rails turns it on after boot, so boot code isn't compiled ([Rails guide][guide], [YJIT docs][yjit]) |
| jemalloc | The Rails guide's advice for threaded Puma, and the default Rails Dockerfile has it ([guide][guide]) |
| Default GC settings | Larger limits were not faster here, see below |
| `persistent_timeout 75`, no limit on requests per connection | Clients keep connections for at least 65 s. Puma's docs suggest a very high `max_keep_alive` for some server to server use ([Puma DSL][puma]) |
| WAL, `synchronous=NORMAL` | Rails' own SQLite defaults |
| `mmap_size` 512 MiB, `cache_size` 16 MiB | The whole database fits in the map. Rails' default map is 128 MiB |
| Log level `warn` | No request log |

[guide]: https://guides.rubyonrails.org/tuning_performance_for_deployment.html
[yjit]: https://github.com/ruby/ruby/blob/v4.0.10/doc/jit/yjit.md
[puma]: https://puma.io/puma/Puma/DSL.html

## What we measured

Requests per second, one container with 1 CPU and 1.5 GB on arm64, k6 with 32 connections in a second container,
8 seconds of warm-up, then 4 seconds per column. "Mix" is 30% `/feed`, 30% `/web/posts`, 15% `/web/posts/:id`,
15% `/posts/:id`, 7% likes and 3% new posts. These short runs are for choosing settings, they are not the benchmark.

| Setup | `/feed` | `/web/posts` | `/web/posts/:id` | Mix |
|---|---|---|---|---|
| **3 threads, jemalloc (chosen)**, run 1 | 3583 | 2245 | 3386 | 2939 |
| the same, run 2 | 3547 | 2044 | 3102 | 2413 |
| 1 thread | 3673 | 2253 | 3298 | 2969 |
| 5 threads | 3681 | 2251 | 3364 | 2952 |
| 2 workers with 3 threads each | 1261 | 1569 | 2499 | 2336 |
| glibc malloc | 3566 | 2174 | 3280 | 2764 |
| Rails' default `mmap_size` and `cache_size` | 3638 | 2114 | 3208 | 2829 |
| Chosen setup, 1000 connections | 3065 | 1908 | 2984 | 2685 |

The two runs of the chosen setup differ by up to 18%, so 1, 3 and 5 threads, both allocators and both sets of pragmas
are a tie. For ties we kept the usual Rails choice. Two workers were slower on every page.

Larger GC limits (`RUBY_GC_MALLOC_LIMIT` and friends) were tried on an earlier version of the views: `/web/posts` went
from 1451 to 1212 and memory from 188 to 273 MiB.

The change that mattered was in the code. A route with a `constraints:` regex on its segment loses Rails' fast path helper
(about 4 µs per call instead of 1 µs), and a list calls the helpers 40 times. Without the regexes, and with plain
`<a href>` tags in the card instead of `link_to`, `/web/posts` went from 1451 to 2245.

## Credit

The JSON API follows the approach of `submissions/ruby-rails-gambitboy` in the
[$12 Server Challenge](https://github.com/arjaythedev/twelve-dollar-server-challenge) (MIT, Copyright (c) 2026 arjaythedev and the challenge contributors), including some lines
of its `Post` and `Like` models, its token checks and its list of removed middleware.
