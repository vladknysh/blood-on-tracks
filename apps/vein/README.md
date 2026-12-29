# The feed app in Vein

The same app as `examples/feed` and `apps/rails`, written with [Vein](https://github.com/igbanam/vein) (MIT), another
Rails-like framework for Blood. `docs/app.md` at the root of the repo is the contract.

| | |
|---|---|
| Vein | 0.5.0, from its Git tag |
| Blood | 0.0.26 |
| Database | Blood's own SQLite engine, `sql.sqlite` |

**Vein 0.5.0 asks for Blood 0.0.25.** This app uses 0.0.26, and Vein compiled on it without a change. On 0.0.25 the
database engine doesn't use the index for the newest posts: about 89 ms for one query, 0.01 ms on 0.0.26.
`examples/feed` runs on 0.0.26 too.

## Run it

```sh
docker build -t bench-vein apps/vein        # the build context is this folder, not the repo root
docker run -p 3000:3000 -v /path/to/data:/data \
  -e SQLITE_PATH=/data/feed.db -e JWT_SECRET=twelve-dollar-challenge bench-vein
```

The container runs as uid 1000, which must be able to write the database and its folder. No migrations run: the
database already exists. Built and tested on linux/arm64. The Dockerfile has a branch for x86-64, not tried yet.

After a change in `app/views`, run `vein views build` and commit `gen/`. Docker only compiles what is in `gen/`.

## What is idiomatic Vein

- The app started as `vein new feed --api`, and then we removed what it doesn't use: jobs, cache, credentials, database commands.
- Controllers are services with typed routes, mounted in `app/site.blood`. Each request goes through Vein's whole
  pipeline: static files, the visit, security headers, `ETag`, error pages.
- Models use Vein's record layer: `Post`, a `PostDraft` with validation and normalization, `has_many`, `preload`.
- Pages are `.html.vein` templates with a layout and a partial. Labels, inputs and error messages come from Vein's helpers.

## What isn't, and why

| Where | What | Why |
|---|---|---|
| `models/like.blood` | The like is raw SQL | A Vein model needs an `id`, and `likes` has none. The record layer has no `ON CONFLICT DO NOTHING` |
| `models/post.blood` | The order is `sql"created_at DESC"`, not `sql.desc(...)` as Vein's generator writes | `sql.desc` writes `DESC NULLS LAST`, and with it Blood's engine reads all 500,000 posts: 103 ms, not 0.01 ms |
| `models/post.blood` | A list is three queries: posts, authors, like counts | With a join or a count in the same query the engine reads the whole table |
| `models/prepared.blood` | `one` and `many` run a relation with a kept prepared statement | `load` and `first` parse their SQL on every request. One post: 13 µs, not 23 µs |
| `models/post.blood` | `created_at` is text and Vein's timestamps are off | The seed stores text, Vein wants integers |
| `controllers/tokens.blood` | JWT check with Blood's `jwt` package | Vein has bearer tokens of its own, but no JWT |
| `controllers/web/posts.blood` | A cross-site post is refused by `Sec-Fetch-Site` | Vein's guard needs a hidden token in the form, and the contract's form has none |
| `views/posts/new.html.vein` | The form tag, the error list and the button are plain HTML | Vein's helpers write other markup than the contract |
| `main.blood` | Starts Blood's server itself, not with `vein.web.serve` | Vein's function has no setting for the number of connections |

`SELECT 1` in the health check is raw SQL too.

## Settings

| Setting | Why |
|---|---|
| `SQLITE_PATH`, `JWT_SECRET`, `HOST`, `PORT` | From the environment, as in the contract |
| `MAX_CONNECTIONS`, 100,000 by default | With `vein.web.serve` it would be Blood's 10,000, and the next connection is closed. The container also needs a high `nofile` limit |
| One process, one thread | Vein's default |
| WAL, `synchronous=NORMAL` | What `sql.sqlite` sets. A write is committed before the answer |
| `trusted: true` | Skips a check of the whole file before the first write. The file is our own |
| Sessions off | As in Vein's own API apps. No page here needs one |
| Compression off | No other app in the comparison compresses |
| Log level `Warn` | Vein logs each request at `Info`. A 404 page is still logged, as an error |
| `--opt 3 --lto full` build | The same flags as `examples/feed`. Vein's own Dockerfile uses `--release` |

Nothing is cached between requests, except prepared statements.

## Tests

It passes the challenge's 42 checks and the 18 in `test/app.test.mjs`.

```sh
bash $CHALLENGE/test/test.sh http://127.0.0.1:3000
BASE_URL=http://127.0.0.1:3000 node --test test/app.test.mjs
```

Give each suite its own fresh copy of the seed: both write to it.
