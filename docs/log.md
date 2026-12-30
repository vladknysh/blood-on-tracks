# Build log

Times are Kyiv, 29 December 2026. AI agents write the code, Vlad directs.

## 01:05 Start
- Read the two projects with the same idea. blood-on-rails compiles an existing Rails app. Vein is a full
  Rails-like framework with far more features than this will have.
- **Found:** the YouTuber's $12 server challenge is public (MIT) with the app, the database, the load script
  and 42 checks. On his leaderboard's server Rails held 9,000 users, and a hand-written Blood server held 270,000.
  So we don't need to invent a benchmark.

## 01:15 First slice, and it was the whole app
- The framework is 169 lines so far, the app 411. 42 of his 42 checks and 17 of our 17 pass.
- **Wrong turn:** Blood's `jwt` package refused the challenge's secret, because it has 23 bytes and the
  package wants 32. The package has a documented way to check the signature yourself.
- **Learned:** Blood can only store functions that use no services. So a Rails-style table of controller
  functions is impossible, and an enum with a `match` is better anyway: forget a controller and it won't compile.
- A full check takes about 7 seconds and a release build about 25.

## 01:20 A new name

The working name was "redline". Vlad called it boring and picked **Blood on Tracks**. The package in code is `tracks`. Renaming cost a few minutes, because nothing was public yet.

## 01:25 The same app in Rails
- A second agent wrote it from the contract. It passes the same 42 + 17 checks. 268 lines of Ruby and config, 52 of ERB.
- **Its biggest win was in the code, not the settings:** a regex on a route's segment turns off Rails' fast path helper,
  and a list calls that helper 40 times. Without it `/web/posts` went from 1451 to 2245 requests per second. Threads,
  allocator and SQLite settings were all within noise.
- **Fairness fix on our side:** Rails sends five security headers with every answer. Now ours does too.
- **Found before it hurt:** Blood's server closes the 10,001st connection by default. The benchmark would have shown a
  "limit" that is only a setting. It is `MAX_CONNECTIONS` now.

## 01:35 The first load test, and we failed it
- Both apps passed all 59 checks. Then 5,000 users got nothing but timeouts from ours, while Rails was fine.
  **The checks ask if the answer is right, not how long it took.**
- **Why:** the feed query took 185 ms. Blood's own SQLite engine stops using an index when the sorted list has a join
  next to it, so it read all 500,000 posts each time. SQLite in C, which Rails uses, plans the same query well.
- **Fix:** pick the 20 newest posts first, then join. 185 ms became 0.1 ms.
- **Second find:** the first write took 2.1 s, because the engine checks the whole file first. `trusted: true` skips it for
  a file that is ours.
- **Third:** SQL given as plain text is parsed on every request, `sql"..."` is kept prepared. One post went from 22 to 13 µs.
- One request at a time with no think time, first rough numbers with other work on the machine: `/feed` 15,211 per second
  here, 4,373 in Rails, 35,548 in Fastify. **Fastify beats us on the JSON API.**

## 01:45 Commands, a generator, and our own load generator
- An app's binary has `migrate`, `routes` and `console`. `tracks new` and `tracks scaffold` write an app you can read.
  A test makes a new app with two models, runs its tests, builds it and uses it over HTTP in 31 seconds.
- **Wrong turn:** `bin/feed migrate` started the server and hung. In Blood argument 0 is the first word after the program's
  name, not the program.
- k6 needs too much memory for tens of thousands of users here, so we wrote a small one in Go. At 1,500 users against
  Rails both give the same picture: p95 3.1 ms (ours) and 3.6 ms (k6), no errors. The script's own arithmetic says 158.8 requests
  per second, ours sent 158.
- The benchmark waits. Another job uses this machine, and numbers from a busy machine are worth nothing.

## 01:55 Green tests were not enough
- The suite now fails when a page takes over 50 ms with 500,000 posts. We put the slow query back to check: the old
  59 checks passed, the new one failed at 188 ms.
- In Blood a runtime trap stops the whole server, so one bad request could end it. `test/fuzz.mjs` sent 18,000 broken requests:
  no trap, no 500.
- **Near miss:** the Docker image stopped building after we added the generator, and the old image was still there. The
  night's benchmark would have measured old code without a word.
- blood-on-rails can't compile our Rails app yet, see DECISIONS.md. An agent is writing the app in Vein.

## 02:10 A free 11 to 14%
- Building with `--opt 3 --lto full` takes `/feed` from 41.7 to 36.6 µs, one post from 16.7 to 14.3 and the HTML list from 71.1 to 63.3
  (without the network, best of 12 on the Mac). `--release` alone changes nothing, the normal build is already one.
- The profile says the rest of `/feed` is the SQL engine. In the HTML list, a third of the time is the template checking where each value
  stands. **We keep that:** it is what makes escaping safe, and a hand-written page would no longer be Rails-like.

## 02:35 The same app in Vein, and an error nobody would have seen
- An agent wrote the feed app in [Vein](https://github.com/igbanam/vein), the bigger Rails-like framework in Blood. It passes both suites,
  42 and 18 checks, so it joins the benchmark, built with the same compiler flags as ours.
- **What Vein does better:** typed routes with URL helpers, ERB-like templates checked by the compiler, declared validations, `ETag`,
  a warning for N+1 queries, jobs, mail, sign-in and live pages. Its app has more lines than ours.
- **A trap for others:** Vein's generator sorts with `sql.desc(...)`, which writes `DESC NULLS LAST`. Blood's SQL engine then ignores the
  index: 103 ms, not 0.01 ms.
- **Our miss, found by `blood lint`:** an unexpected error gave a 500 page and wrote nothing anywhere. Now it writes a line to
  stderr, in new apps too, with a test.
- `test/image.sh` runs both suites against a Docker image, so we check the same images that we measure.

## 02:35 A reviewer stopped the benchmark before it ran
A fresh agent got one job: prove that the numbers would be wrong. It found ten things, and most were real. Fixed before the first official run:
- **The load generator's own failure counted as the app's.** Now such a result says "at least".
- **The search never ended** for some limits under 1,900 users, because of rounding. We ran it against pretend apps with a known
  limit, and that found one more bug: a later pass erased the "at least" mark.
- **We had lifted our own connection limit, but not the one in two rivals' code.** All are at 300,000 now.
- **The 5 minute hold never reached the table.** It is the main number now.
- Requests still open at the end weren't counted, and those are the slowest ones. Each result also names its build now.
- The docs said Blood uses `io_uring` here. Docker blocks it, so it is `epoll`.

## 04:40 The first official run lasted four minutes
- **The load generator gave up before our app did.** At 153,600 users it used 2.9 CPUs, mostly to clean its own memory: each person was a
  goroutine with 9 KB. Now a person who is reading is only a timer. The same load needs 0.7 CPUs.
- **Next wall:** at 240,000 users Docker's Linux ran out of open files. That is not the app's limit, so we needed a slower server, which
  is also closer to a cheap one. The challenge publishes CPU time per request for its entries. Fastify needs 128 µs there and 31 µs here, so the server
  gets a quarter of a core.
- **Almost unfair to Rails:** our first quarter was 2.5 ms of every 10 ms. Rails then needed 833 µs per request and failed at 5,000 users.
  With Docker's default slices it is 471 µs and passes. Our own app showed no sign of trouble, so only a look at Rails' numbers found it.

## 06:15 Ninety minutes of good looking numbers, thrown away
- The second run was calm and repeated well. Then one number didn't fit: `/feed` alone took 108 µs per request, and 55 µs earlier that night.
- **The Mac slows Docker down when Docker is nearly idle.** The same calculation: 9.0 seconds of CPU time, or 4.3 with another core
  busy. Fast apps make more load, so they ran on a faster computer. **Rails was hurt most.**
- **Fix:** one more core is always busy during a run. Rails went from about 660 to 807 requests per second on the same share of a core.
- The first limits and the first round agreed within about 10%. **A number that repeats is not yet a number that is right.**

## 10:45 The results
- 5 rounds in shuffled order and a 5 minute hold for each app: 158 runs, 29.8 million requests, none with wrong content. The load generator never
  used over 0.3 CPUs, and the same check at the start of each round moved by 4%.
- JSON API, users held for 5 minutes: **Fastify 73,080, ours 64,780, Vein 51,690, cut down Rails 9,330, Rails 8 8,270.** Pages: ours 39,240,
  Vein 13,870, Rails 8 4,970 (corrected at 10:50, see below).
- **The simulation looks better than we feared.** The challenge measured 9,000 users for its Rails entry on a real server, we get 9,330.
  Fastify had 57,000 there and has 73,080 here.
- In the long hold Fastify had to go down twice, Vein's pages and the cut down Rails once. A 30 second test flatters.

## 10:50 We published a wrong number for Rails, for a few minutes
- The README said Rails holds 4,720 users on HTML pages. **It holds 4,970.** Its five minute test had failed because we stopped the server ourselves:
  the command that prints the table also removed the test's containers when it ended.
- We found it when the same thing hit the next run: 100% errors in the first second is a crash, not a limit. Then we looked for the same mark
  in all runs, and only these two had it.
- The table can't stop a run now, and Rails got its test again. The spoiled run stays in the raw results, marked `invalid`.

## 11:30 Last measurements, no new features from here
- **A whole core gives the same order.** Rails holds 31,080 API users, ours at least 196,800 with 73% of the CPU used.
- **k6 agrees with our load generator:** p95 0.87 ms and 0.77 ms for Rails at 2,000 users, no errors in either.
- **Requests per second without think time**, two rounds, on a quarter of a core: `/feed` Fastify 9,395, ours 4,995, Vein 3,055, Rails 1,102. The HTML list: ours 3,326,
  Vein 786, Rails 586.
- **A wrong guess:** we thought Vein's pages are slow because its helper works out the plural of "like" for each post. Without the helper: 772 per second, with it: 785.
  So we don't know the reason.

## 11:31 A last reviewer tried to disprove the README
It recomputed every number from the raw rows. The table and the chart were right. Ten claims around them went too far, and we checked and fixed them:
- **The biggest: which server we compare with.** The challenge's leaderboard isn't from the $12 droplet but from a faster box. On the droplet the cut down Rails
  held 3,500 users, not 9,000. So a real $12 server will probably hold fewer users than our tables say.
- "34 times more memory" for Fastify counted only the app. With the memory of its connections it is about 4 times.
- The whole core check was one short search for two apps, not proof that the order never changes.
- We say now that the gap to Rails is 8 times for people browsing, and 4.5 to 5.7 times in raw requests.

## 12:15 Second round: where does the time go?
- **The benchmark moved to its own Linux VM.** Same Mac, but now 4 CPUs and 6 GB only for this. Old and new numbers are never mixed: every app is measured again.
- **The one instruction.** `perf` on a single post showed 26% of all CPU time on one line of libc that copies memory. The caller was not our code
  and not SQLite: it was Blood's connection pool. It takes the connection out for each query and puts it back, and the connection is one value of 7 KB. About ten copies per query.
- **Fix:** an app here is one process with one thread, so nobody ever waits for the connection. `tracks.Database` keeps it in place (about 250 lines). A small query went from 3.0 to 1.1 µs.
- **A subquery that costs more than a join.** Counting the likes of one post in a subquery took 11.4 µs, the same count as a join 3.7 µs. Real SQLite doesn't care (4.8 and 5.0), so Rails
  and Fastify keep theirs. Vein uses Blood's engine too, so its version got the same change.
- **Together, on a whole core under `perf`: a single post went from 39,400 to 119,200 requests per second. The feed only from 19,400 to about 21,500.**
- **Tried and dropped:** more connections for reading (no change), a profile guided build (the queries we timed got slower), three small queries like Rails' `includes` (slower), one query per post (twice as slow).
- **Found on the way:** Blood's SQL engine answers some correct queries with "internal error", for example a count in a subquery on top of a `WITH`. We don't use them.

## 12:25 A preview, before the long run tonight
- One short run per app on a quarter of a core, requests per second without think time. One post: **ours 29,639, Fastify 18,719**, ours before 9,970. The feed:
  **Fastify 7,869, ours 5,101**, ours before 4,421. The feed is still where Fastify wins, because real SQLite answers its query in half the time.
- We could split the feed into queries that fit this data and this engine better. We don't: nobody would write an app that way.
- The user counts in the README stay those of the first night until the long run is done.

## 29 December, 14:15 We overloaded our own computer
- The VM for the night run sat idle with 6 GB from midday, next to other work, and the computer ran out of memory. Now the night script starts the VM and stops it.

## 30 December, 01:00 to 07:20 Everything measured again
- Six apps in one VM: ours, ours from a day earlier, Vein, Fastify and both Rails. 5 rounds in shuffled order, then 5 minute holds. 251 valid runs, 44.3 million requests, none failed the content checks. The same check
  at the start of each round moved by 3%.
- **Held for 5 minutes, API:** ours **72,180** (58,330 a day earlier), Fastify 64,540, Vein 49,040, cut down Rails 9,280, Rails 8 6,970. **Pages:** ours **41,740** (34,990), Vein 13,730, Rails 8 4,630.
- **We don't say that we beat Fastify.** We were ahead in every round, but by 6% in the median, and the 5 minute holds were one series in a fixed order. The new version ran in this setup only. The old one was behind Fastify in both. Per request, Fastify is still faster on the feed (7,945 against 5,195 per second)
  and we are on a single post (29,673 against 18,949).
- **The 5 minute hold is harder than the rounds:** our API, Fastify and Rails 8 had to go down from their medians. Fastify twice: 71,510, 67,930, 64,540.
- **One run is not valid.** Rails at 7,720 users never started because of a Docker error, and the next try was 5% lower. There Rails failed on its slowest 1%, at 6,970 it passed. So nobody tested 7,720 for 5 minutes.
- At 07:20 the run had to end. The test without think time got 14 of the 16 runs of its first round; the preview from the day before, with the same code, is the other number in the README.

## 30 December, 07:45 A reviewer tried to disprove it again
- Every number in the table was right. Ten claims around them were not, and we fixed them. The biggest: we gave the connection pool all the credit for the 24%. **Cheaper queries did a part of it, and we never measured the two apart.**
- We also said the new VM has no trouble with an idle computer. Our test couldn't show that: it used a whole core, and the trouble was only ever seen on a quarter.
- The cut down Rails was missing in the table without think time. It is 3 to 4 times faster than Rails 8 there, so leaving it out made Rails look worse.
