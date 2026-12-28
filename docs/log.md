# Build log

Times are Kyiv, 29 December 2026. AI agents write the code, Vlad directs.

## 01:05 Start
- Read the two projects with the same idea. blood-on-rails compiles an existing Rails app. Vein is a full
  Rails-like framework with far more features than this will have.
- **Found:** the YouTuber's $12 server challenge is public (MIT) with the app, the database, the load script
  and 42 checks. On his real server Rails held 9,000 users, and a hand-written Blood server held 270,000.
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
