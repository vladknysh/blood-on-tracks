# Decisions

What was chosen, what else was possible, and why the others lost.

## The demo app is the $12 Server Challenge's API, plus HTML pages
- **Chosen:** Arjay McCandless's feed API and database, unchanged, with five HTML pages of our own on top.
- **Own blog app:** then the numbers could be compared with nothing. His load script, his 42 checks and
  his public leaderboard already exist, and Rails has two entries there.
- **His API alone:** it has no pages, and pages with templates are what Rails is for.

## Routes name an enum value, not a function
- **Chosen:** `r.get("/posts/{id}", .PostsShow)` and one `match` that calls the controller. A route whose
  action has no code doesn't compile.
- **A list of functions:** Blood can only store functions that use no services, and every controller needs
  the database.
- **Strings such as "posts#show":** a typo would fail at run time.

## Views are functions with `html"..."`
- **Chosen:** Blood's own `html` package. It escapes by where the value stands (text, attribute, URL).
- **ERB-like files:** they need a code generator and a build step. Vein already does this well.

## Models are plain structs with SQL next to them
- **Chosen:** `sql.Row` structs and written SQL. You can read what runs.
- **A query builder like Active Record:** the biggest part of Rails to copy, and the app doesn't need it.
  Said openly in the README.

## CSRF: the browser's own headers, no token
- **Chosen:** refuse a form when `Sec-Fetch-Site` says it came from another site, else compare `Origin`
  with `Host`.
- **A token in each form:** needs sessions, which the app has no other use for.

## JWT signature checked by the app
- **Chosen:** `jwt.verify_with` and `std.crypto`.
- **`jwt.VerifyingKey.hs256`:** refuses keys under 32 bytes, and the challenge's secret has 23.

## The name: Blood on Tracks

Vlad picked it on the first night, before anything was public. It replaces the working name "redline", which said nothing about Rails.

- "Blood on Rails" lost because [another project](https://github.com/HarryMattocks/blood-on-rails) already has that name.
- The package is called `tracks`, because it is typed on almost every line: `tracks.render(...)`.

## blood-on-rails is not in the benchmark
- We tried it on `apps/rails` (its commit `0a1510e`, Blood 0.0.25, arm64). It booted our app and then
  left every route to Rails: the pages use `rescue_from`, the API uses `ActionController::API`. Without `rescue_from` the next
  reasons were a query with extra columns, a regular expression and `fields`.
- **Rewriting our Rails app until it compiles** lost, because then it is no longer the same app. Its own README says what
  compiles today, and it shows large speedups for apps that fit.

## One connection that stays in place, not Blood's pool
- **Chosen:** `tracks.Database`, our own layer for `sql.Db` on Blood's SQLite engine. One process with one thread needs one connection, and it never moves.
- **`sql.sqlite.Open`, Blood's pool:** it copies the 7 KB connection about ten times per query, 1.9 µs of the 3.0 µs that a small query takes. It is
  right for apps with many threads. We can go back with two lines, the layer in `main.blood` and a grant in `workspace.blood`: both are the same service. The Vein version still uses it, that is how we wrote it.
- **A pool with a separate connection for reading:** no faster, it copies too.
- **A changed copy of Blood's package:** 1,400 lines to keep in step with every Blood release, for the same result.
- **The price:** about 250 lines of our own around transactions and errors, with their own tests.
