# The benchmark

How many people can browse the same app at once on one small server, before it gets slow?
[docs/method.md](../docs/method.md) explains the method and whose it is.

## Run it

You need Docker with 4 CPUs, Node 22 or newer, and a clone of the $12 Server Challenge with its seed built.

```sh
export CHALLENGE=/path/to/twelve-dollar-server-challenge
node bench/bench.mjs setup                                  # builds the images
node bench/bench.mjs probe  tracks api 5000                 # one app, one number of users, a minute
node bench/bench.mjs search tracks,rails api,pages          # finds each limit
node bench/bench.mjs rounds tracks,rails api,pages 5        # five rounds in shuffled order
node bench/bench.mjs confirm tracks,rails api,pages         # holds each median for 5 minutes, 5% lower if it fails
node bench/bench.mjs table                                  # the results as Markdown
```

Every run is one line in `results/runs.jsonl`: latency, errors, CPU, memory, and how busy the load generator was.
Set `RESULTS` to write somewhere else.

## The apps

| Name | What it is |
|---|---|
| `tracks` | `examples/feed`, on this framework |
| `vein` | `apps/vein`: the same app on [Vein](https://github.com/igbanam/vein), another Rails-like framework in Blood |
| `rails` | `apps/rails`: Rails 8 as people write it, with Active Record and ERB, tuned for one CPU |
| `rails-metal` | One of the two best Rails entries of the challenge (a tie), by tbsvttr. JSON only, without Active Record |
| `fastify` | The TypeScript and Fastify entry of the challenge, by melroy89. JSON only |

The last two are built from your clone of the challenge, with their connection limits raised. Their code isn't in this repo.

## The machine

The server gets a quarter of CPU 0 of the Docker VM, 2 GB and no swap. [Why a quarter](../docs/method.md#why-a-quarter-of-a-core). The load generator gets CPUs 2 and 3, and CPU 1 is [kept busy](../docs/method.md#one-core-is-always-busy). A run is marked
when the generator itself was close to its limit.
