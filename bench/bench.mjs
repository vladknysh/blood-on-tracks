// The benchmark: how many people can browse each app at once on one small server?
// bench/README.md explains it. Needs Docker, Node and a clone of the challenge with its seed built.
//
//   node bench/bench.mjs setup                                 build the images, copy the seed into Docker
//   node bench/bench.mjs probe  tracks api 5000                one app, one number of users
//   node bench/bench.mjs search tracks,rails api,pages         find each one's limit
//   node bench/bench.mjs rounds tracks,rails api,pages 5       check the limits again, in shuffled order
//   node bench/bench.mjs confirm tracks,rails api,pages        a 5 minute hold at each median, stepping down 5% on a fail
//   node bench/bench.mjs k6     tracks 2000                    our load generator next to the challenge's k6 script
//   node bench/bench.mjs flat   tracks,rails 5                 requests per second without think time
//   node bench/bench.mjs table                                 the results as Markdown
import { execFileSync, spawn } from 'node:child_process'
import { appendFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs'
import { availableParallelism, cpus } from 'node:os'

const here = import.meta.dirname
const results = process.env.RESULTS ?? `${here}/results/runs.jsonl`
const HOLD = process.env.HOLD ?? '30s', RAMP = process.env.RAMP ?? '20s', WARM = process.env.WARM ?? '15s'
const QUOTA = Number(process.env.QUOTA ?? 25000) // microseconds of CPU in every 100,000
const BEFORE = 'd4193cf'
const secret = 'twelve-dollar-challenge'
const env = { SQLITE_PATH: '/data/feed.db', JWT_SECRET: secret, HOST: '0.0.0.0', PORT: '3000' }

const apps = {
  tracks: { image: 'tracks-feed', env: { MAX_CONNECTIONS: '300000' }, pages: true, start: 55000 },
  // The same app and framework before the connection stayed in place and the queries were tuned (docs/log.md, 29 December).
  'tracks-before': { image: 'tracks-feed-before', env: { MAX_CONNECTIONS: '300000' }, pages: true, start: 55000 },
  vein: { image: 'bench-vein', env: { MAX_CONNECTIONS: '300000' }, pages: true, start: 40000 },
  rails: { image: 'bench-rails', env: {}, pages: true, start: 7500 },
  'rails-metal': { image: 'bench-rails-metal', env: {}, start: 9000 },
  fastify: { image: 'bench-fastify', env: {}, start: 60000 },
}

// On a real server: SERVER=root@1.2.3.4 runs the apps there over SSH, and this machine makes the load.
const SERVER = process.env.SERVER
const url = SERVER ? `http://${SERVER.split('@').at(-1)}:3000` : 'http://127.0.0.1:3000'
const onServer = (...a) => docker(...(SERVER ? ['-H', `ssh://${SERVER}`] : []), ...a)
const docker = (...a) => execFileSync('docker', a, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()
const sleep = ms => new Promise(r => setTimeout(r, ms))
const median = xs => { const s = [...xs].sort((a, b) => a - b); return s.length % 2 ? s[s.length >> 1] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2 }
const commit = execFileSync('git', ['-C', here, 'describe', '--always', '--dirty'], { encoding: 'utf8' }).trim()
const shuffle = xs => xs.map(x => [Math.random(), x]).sort((a, b) => a[0] - b[0]).map(x => x[1])

function setup() {
  const challenge = process.env.CHALLENGE
  if (!existsSync(`${challenge}/seed/feed.db`)) throw 'set CHALLENGE to a clone of twelve-dollar-server-challenge with its seed built'
  const build = (tag, file, dir) => execFileSync('docker', ['build', '-q', '-t', tag, '-f', file, dir], { stdio: 'inherit' })
  const root = `${here}/..`
  build('bench-loadgen', `${here}/loadgen/Dockerfile`, `${here}/loadgen`)
  build('tracks-feed', `${root}/examples/feed/Dockerfile`, root)
  execFileSync('sh', ['-c', `git -C "${root}" archive ${BEFORE} | docker build -q -t tracks-feed-before -f examples/feed/Dockerfile -`], { stdio: 'inherit' })
  build('bench-vein', `${root}/apps/vein/Dockerfile`, `${root}/apps/vein`)
  build('bench-rails', `${root}/apps/rails/Dockerfile`, `${root}/apps/rails`)
  build('bench-rails-metal', `${here}/others/rails-metal.Dockerfile`, `${challenge}/submissions/ruby-rails-tbsvttr`)
  build('bench-fastify', `${here}/others/fastify.Dockerfile`, `${challenge}/submissions/typescript-fastify-melroy89`)
  docker('run', '--rm', '-v', `${challenge}/seed:/from:ro`, '-v', 'bench-seed:/seed', 'alpine', 'cp', '/from/feed.db', '/from/tokens.json', '/seed/')
  if (!SERVER) return
  const sh = cmd => execFileSync('sh', ['-c', cmd], { stdio: 'inherit' })
  sh(`docker save ${Object.values(apps).map(a => a.image).join(' ')} | gzip | ssh ${SERVER} docker load`)
  sh(`gzip -c "${challenge}/seed/feed.db" | ssh ${SERVER} 'gunzip | docker run --rm -i -v bench-seed:/seed alpine sh -c "cat > /seed/feed.db"'`)
}

// The small server: a quarter of one core, 2 GB, no swap, a fresh copy of the data. A quarter, because the challenge's Fastify
// entry needs 128 µs of CPU per request on the server of the challenge's leaderboard and about 30 µs here. QUOTA=100000 gives the whole core. Everything else runs on the other CPUs.
// A real server needs no limits, it is small.
const limits = ['--cpuset-cpus', '0', '--cpu-period', '100000', '--cpu-quota', `${QUOTA}`, '--memory', '2g', '--memory-swap', '2g', '--sysctl', 'net.ipv4.ip_local_port_range=1024 65535']
async function start(app) {
  stop()
  onServer('run', '--rm', '--name', 'bench-helper', '-v', 'bench-seed:/seed:ro', '-v', 'bench-data:/data', 'alpine', 'sh', '-c', 'rm -f /data/*; cp /seed/feed.db /data/feed.db; chmod -R 777 /data; sync')
  const vars = Object.entries({ ...env, ...apps[app].env }).flatMap(([k, v]) => ['-e', `${k}=${v}`])
  onServer('run', '-d', '--name', 'bench-server', ...(SERVER ? ['--network', 'host'] : limits),
    '--ulimit', 'nofile=1048576:1048576', '-v', 'bench-data:/data', ...vars, apps[app].image)
  for (let i = 0; ; i++) {
    try { onServer('run', '--rm', '--name', 'bench-helper', '--network', 'container:bench-server', 'alpine', 'wget', '-qO-', '-T', '2', 'http://127.0.0.1:3000/health'); break }
    catch { if (i > 200) throw `${app} did not start: ${onServer('logs', 'bench-server')}` ; await sleep(250) }
  }
}
function stop() { try { docker('rm', '-f', 'bench-awake'); } catch {} try { onServer('rm', '-f', '-v', 'bench-server') } catch {} }

const usage = () => {
  try {
    const t = onServer('exec', 'bench-server', 'cat', '/sys/fs/cgroup/cpu.stat', '/sys/fs/cgroup/memory.stat')
    const n = k => Number(t.match(new RegExp(`^${k} (\\d+)`, 'm'))[1])
    return { at: Date.now(), cpu: n('usage_usec') / 1e6, app: n('anon') / 2 ** 20, kernel: n('kernel') / 2 ** 20, sockets: n('sock') / 2 ** 20 }
  } catch { return null } // the server is gone
}

// A Mac runs a mostly idle Docker at half the speed: the same work took 9.0 s of CPU, and 4.3 s with one other core busy. Slow apps
// make little load, so they would get the slower computer. One core that is always busy keeps the speed the same for all.
const keepAwake = async () => { if (!SERVER) docker('run', '-d', '--name', 'bench-awake', '--cpuset-cpus', '1', 'alpine', 'sh', '-c', 'while :; do :; done'), await sleep(1000) }

// The load generator shares the server's network, so no network device is in between.
async function load(app, args) {
  await start(app)
  await keepAwake()
  const place = SERVER ? ['--network', 'host'] : ['--network', 'container:bench-server', '--cpuset-cpus', '2-3']
  const run = spawn('docker', ['run', '--rm', '--name', 'bench-loadgen', ...place,
    '--ulimit', 'nofile=1048576:1048576', '--oom-score-adj', '500', '-e', 'GOMEMLIMIT=1400MiB', '-v', 'bench-seed:/seed:ro', 'bench-loadgen', '-url', url, '-tokens', '/seed/tokens.json', '-from', SERVER ? '1' : '8', ...args])
  let out = '', err = '', before, after
  run.stdout.on('data', d => out += d)
  run.stderr.on('data', d => { err += d; if (`${d}`.includes('hold')) before = usage(); if (`${d}`.includes('done')) after = usage() })
  await new Promise(r => run.on('close', r))
  let r
  try { r = JSON.parse(out) } catch { r = { pass: false, generator_failed: true, error: err.trim().split('\n').slice(-3).join(' ') || 'the load generator died' } }
  if (before && after) {
    r.server_cpu = +((after.cpu - before.cpu) / ((after.at - before.at) / 1000)).toFixed(2)
    r.server_us = Math.round((after.cpu - before.cpu) * 1e6 / (r.rps * (after.at - before.at) / 1000))
    r.server_mb = Math.round(after.app), r.kernel_mb = Math.round(after.kernel + after.sockets)
  }
  let alive = false
  try { alive = onServer('inspect', '-f', '{{.State.Running}}', 'bench-server') === 'true' } catch {}
  if (!alive) r.pass = false, r.generator_failed = false, r.error = 'the server stopped'
  r.image = onServer('image', 'inspect', '-f', '{{.Id}}', apps[app].image).slice(7, 19)
  stop()
  // Our own limits: a tired load generator makes the server look slow. It has 2 CPUs here.
  if (r.loadgen_cpus > (SERVER ? availableParallelism() : 2) * 0.8 || r.loadgen_late > 50) r.loadgen_limited = true
  if (r.why?.some(w => w.includes('too many open files'))) r.generator_failed = true // the limit of Docker's Linux, not of the app
  return r
}

const ours = ['bench-server', 'bench-loadgen', 'bench-helper', 'bench-awake']
const others = () => docker('ps', '--format', '{{.Names}}').split('\n').filter(n => n && !ours.includes(n))
const startedSince = at => docker('events', '--since', `${at}`, '--until', `${Math.ceil(Date.now() / 1000)}`, '--filter', 'event=start', '--format', '{{.Actor.Attributes.name}}')
  .split('\n').filter(n => n && !ours.includes(n))

// How many of this computer's cores are busy, over 3 seconds. Load averages are no use: they remember our own last run.
async function busyCores() {
  const read = () => cpus().reduce((t, { times: c }) => ({ idle: t.idle + c.idle, all: t.all + c.idle + c.user + c.sys + c.nice + c.irq }), { idle: 0, all: 0 })
  const a = read()
  await sleep(3000)
  const b = read()
  return +((1 - (b.idle - a.idle) / (b.all - a.all)) * cpus().length).toFixed(1)
}

// Waits until no other container runs and the computer is quiet. NOISY=1 doesn't wait and marks the results.
async function quiet() {
  if (SERVER) return { server: 'real' }
  if (process.env.NOISY) return { busy_cores: await busyCores(), noisy: others().length }
  for (let said = false; ; said = true) {
    const names = others(), busy = await busyCores()
    if (!names.length && busy < 1.5) return { busy_cores: busy }
    if (!said) console.log(`waiting for a quiet computer: ${busy} cores busy, containers: ${names.join(' ') || 'none'}`)
    await sleep(10000)
  }
}

// Runs once in peace: a run that another container joined is thrown away.
async function inPeace(app, args) {
  for (;;) {
    const machine = await quiet(), began = Math.floor(Date.now() / 1000)
    const r = { commit, ...machine, ...await load(app, args.map(String)) }
    if (SERVER || process.env.NOISY || !(others().length || startedSince(began).length)) return r
    console.log('disturbed, again')
  }
}

async function probe(kind, app, workload, users, extra = {}) {
  const r = await inPeace(app, ['-users', users, '-warm', WARM, '-ramp', RAMP, '-hold', extra.hold ?? HOLD, ...(workload === 'pages' ? ['-pages'] : [])])
  const row = { at: new Date().toISOString(), kind, app, workload, users, ...extra, ...r }
  mkdirSync(results.replace(/\/[^/]*$/, ''), { recursive: true })
  appendFileSync(results, JSON.stringify(row) + '\n')
  console.log(`${row.at.slice(11, 19)} ${app} ${workload} ${users}: ${r.pass ? 'pass' : 'FAIL'} p95 ${r.p95} p99 ${r.p99} ms, ${r.rps}/s, errors ${((r.error_rate ?? 1) * 100).toFixed(2)}%, cpu ${r.server_cpu}, ${r.server_mb}+${r.kernel_mb} MB, generator ${r.loadgen_cpus} cpus ${r.loadgen_late} ms late ${r.loadgen_limited || r.generator_failed ? 'GENERATOR AT ITS LIMIT ' : ''}${r.why?.join('; ') ?? r.error ?? ''}`)
  return r
}

// Two numbers, 5% apart: the highest that passed and the lowest that failed. When the load generator gives up first,
// we only know that the app holds at least the highest that passed.
async function search(kind, app, workload, guess, extra) {
  const round = n => Math.round(n / 10) * 10
  let pass = 0, fail = 0, atLeast = false, users = round(guess), step = kind === 'round' ? 1.06 : 1.6
  while (users !== pass && users !== fail && users >= 20 && !(pass && fail && fail / pass <= 1.055)) {
    const r = await probe(kind, app, workload, users, extra)
    if (r.pass) pass = users
    else fail = users, atLeast = !!(r.generator_failed || r.loadgen_limited)
    users = round(!fail ? pass * step : !pass ? fail / step : Math.sqrt(pass * fail))
  }
  // The answer is "at least" only if the lowest failure was the generator's.
  console.log(`== ${app} ${workload}: ${atLeast ? 'at least ' : ''}${pass}`)
  appendFileSync(results, JSON.stringify({ at: new Date().toISOString(), kind: `${kind}-limit`, app, workload, limit: pass, at_least: atLeast, ...extra }) + '\n')
}

const rows = () => existsSync(results) ? readFileSync(results, 'utf8').trim().split('\n').map(l => JSON.parse(l)) : []
const lists = (a, w) => a.split(',').flatMap(app => (w ?? 'api').split(',').filter(k => k === 'api' || apps[app].pages).map(k => [app, k]))
const [cmd, a, w, n] = process.argv.slice(2)
if (cmd && cmd !== 'setup' && cmd !== 'table') process.on('exit', stop) // a look at the table must not stop a run
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => process.exit(1))

if (cmd === 'setup') setup()
else if (cmd === 'probe') await probe('probe', a, w, Number(n))
else if (cmd === 'search') for (const [app, k] of lists(a, w)) await search('search', app, k, apps[app].start * (k === 'pages' ? 0.6 : 1) * (QUOTA > 25000 ? 3 : 1))
else if (cmd === 'rounds') {
  for (let round = 1; round <= Number(n ?? 5); round++) {
    // The same short run at the start of each round. If its numbers move, the computer changed, not the apps.
    const same = await inPeace('tracks', ['-flat', '32', '-path', '/feed', '-want', '"like_count":', '-hold', '10s'])
    appendFileSync(results, JSON.stringify({ at: new Date().toISOString(), kind: 'drift', app: 'tracks', round, ...same }) + '\n')
    console.log(`round ${round}, drift check: ${same.rps}/s`)
    for (const [app, k] of shuffle(lists(a, w))) {
      const last = rows().filter(r => r.app === app && r.workload === k && r.kind.endsWith('-limit')).at(-1)
      await search('round', app, k, last?.limit || apps[app].start, { round })
    }
  }
} else if (cmd === 'confirm') {
  for (const [app, k] of lists(a, w)) {
    let users = median(rows().filter(r => r.kind === 'round-limit' && r.app === app && r.workload === k).map(r => r.limit))
    if (!users) { console.log(`${app} ${k}: no rounds yet`); continue }
    while (users >= 20 && !(await probe('confirm', app, k, Math.round(users / 10) * 10, { hold: '5m' })).pass) users *= 0.95
  }
} else if (cmd === 'k6') {
  const users = Number(w)
  await probe('k6-ours', a, 'api', users, { hold: '60s' })
  const machine = await quiet()
  await start(a)
  await keepAwake()
  // The challenge's own script, unchanged.
  const out = execFileSync('docker', ['run', '--rm', '--name', 'bench-loadgen', '--network', 'container:bench-server', '--cpuset-cpus', '2-3',
    '-v', `${process.env.CHALLENGE}:/c:ro`, '-e', `VUS=${users}`, '-e', 'RAMP_UP=20s', '-e', 'DURATION=60s', 'grafana/k6', 'run', '-q', '/c/bench/load.js'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
  stop()
  const line = out.match(/http_req_duration[.\s]*:.*/)[0], rate = out.match(/http_reqs[.\s]*:.*/)[0], bad = out.match(/http_req_failed[.\s]*:.*/)[0]
  appendFileSync(results, JSON.stringify({ at: new Date().toISOString(), kind: 'k6', app: a, workload: 'api', users, ...machine, line, rate, bad }) + '\n')
  console.log([line, rate, bad].join('\n'))
} else if (cmd === 'flat') {
  for (let round = 1; round <= Number(w ?? 5); round++)
    for (const [app, path] of shuffle(a.split(',').flatMap(app => (apps[app].pages ? ['/feed', '/posts/123456', '/web/posts'] : ['/feed', '/posts/123456']).map(p => [app, p])))) {
      const r = await inPeace(app, ['-flat', '32', '-path', path, '-want', path === '/web/posts' ? '</html>' : '"like_count":', '-hold', '10s'])
      appendFileSync(results, JSON.stringify({ at: new Date().toISOString(), kind: 'flat', app, path, round, ...r }) + '\n')
      console.log(`${app} ${path}: ${r.rps}/s p95 ${r.p95} ms, ${r.server_us} us each, errors ${r.failed + r.wrong}, generator ${r.loadgen_cpus} cpus`)
    }
} else if (cmd === 'table') {
  const all = rows()
  console.log('| App | Workload | Users, held for 5 minutes | 5 rounds: median (lowest to highest) | p95 | CPU per request | App memory |\n|---|---|--:|--:|--:|--:|--:|')
  for (const k of ['api', 'pages']) for (const app of Object.keys(apps)) {
    const mine = all.filter(r => r.app === app && r.workload === k)
    const found = mine.filter(r => r.kind === 'round-limit'), limits = found.map(r => r.limit)
    if (!limits.length) continue
    const held = mine.filter(r => r.kind === 'confirm' && r.pass).at(-1), more = found.some(r => r.at_least) ? 'at least ' : ''
    const n = x => Math.round(x).toLocaleString('en-US')
    console.log(`| ${app} | ${k} | ${held ? more + n(held.users) : 'not run'} | ${n(median(limits))} (${n(Math.min(...limits))} to ${n(Math.max(...limits))}) | ${held ? `${held.p95} ms | ${held.server_us} µs | ${held.server_mb} MB` : '| |'} |`)
  }
} else console.log(readFileSync(import.meta.filename, 'utf8').split('\n').filter(l => l.startsWith('//')).join('\n'))
