# Run it on a real $12 server

Our published numbers are simulated on a Mac mini M4. This is how to get real ones. It is the same harness, only the
apps run on the rented server.

**Not tried on a rented server yet.** The parts were tested on one machine only.

## What to rent

| | What | Price on 29 December 2026 |
|---|---|---|
| The server | DigitalOcean Basic Droplet, 1 vCPU, 2 GiB, Ubuntu 24.04, x86-64 | $12.00 a month, $0.01786 an hour |
| The load generator | Basic Droplet, 8 vCPUs, 16 GiB, the same region and private network | $96.00 a month, $0.14286 an hour |

Source: [DigitalOcean's price list](https://www.digitalocean.com/pricing/droplets). Billing is by the second, so a
whole evening of 6 hours is about $1. Delete both droplets when you are done, a stopped one still costs money.

## Steps

On the server:

```sh
curl -fsSL https://get.docker.com | sh
```

On the load generator, which must be able to `ssh root@SERVER` with a key:

```sh
curl -fsSL https://get.docker.com | sh
apt-get install -y nodejs npm sqlite3 git        # Node 22 or newer, see nodejs.org if apt has an older one
sysctl -w net.ipv4.ip_local_port_range="1024 65535" net.ipv4.tcp_tw_reuse=1

git clone https://github.com/vladknysh/blood-on-tracks && cd blood-on-tracks
git clone https://github.com/arjaythedev/twelve-dollar-server-challenge ../challenge
(cd ../challenge/seed && bash make-seed.sh)

export CHALLENGE=$PWD/../challenge SERVER=root@10.0.0.2 RESULTS=$PWD/bench/results/real.jsonl
node bench/bench.mjs setup                       # builds here, copies the images and the data to the server
node bench/bench.mjs search tracks,rails,rails-metal,fastify api,pages
node bench/bench.mjs rounds tracks,rails,rails-metal,fastify api,pages 5
node bench/bench.mjs confirm tracks,rails,rails-metal,fastify api,pages
node bench/bench.mjs table
```

Use the server's private address. Its port 3000 must be closed to the internet: the database is made up, but the
JWT secret is public.

## Limits to know

- One load generator address can open about 64,000 connections. For more users, add a second generator.
- Our server can't be compared with Arjay McCandless's leaderboard row by row: he builds natively on the box and uses k6, and
  his leaderboard comes from a Synteq VPS, which he calls about 2 times faster than this droplet for work that needs the CPU. Expect lower numbers than ours.
- A shared vCPU gets slower when its neighbours are busy. Run the rounds, not one probe.
