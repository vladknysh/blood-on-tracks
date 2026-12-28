// Sends broken and strange requests. In Blood a runtime trap ends the whole server, so one bad request must never
// cause one. Usage: node test/fuzz.mjs 3000 [requests] [seed]
import net from 'node:net'
const [port, total = 5000, seed = Date.now()] = process.argv.slice(2).map(Number)
let state = seed >>> 0
const rand = n => { state = (Math.imul(state, 1664525) + 1013904223) >>> 0; return Math.floor(state / 2 ** 32 * n) }
const pick = xs => xs[rand(xs.length)]
const junk = () => Buffer.from(Array.from({ length: rand(40) }, () => rand(256))).toString('latin1')
const bits = ['', '0', '-1', '1', '9223372036854775807', '9223372036854775808', '99999999999999999999999', '%', '%0', '%00', '%zz', '%ff%fe', '%C0%AF', '..', '/', '//', '{id}', "'", '"', '<b>', '\u0000', '\r', ' ', '+', '&', '=', '&&==', 'é'.repeat(300), 'a'.repeat(9000), '%F0%9F%A9%B8'.repeat(126), '😀']
const bit = () => rand(4) ? pick(bits) : junk()
const paths = ['/', '/feed', '/posts/', '/posts/1/like', '/web/posts', '/web/posts/', '/web/posts/new', '/web/users/', '/feed.css', '/health', '*', '']
const names = ['post[username]', 'post[body]', 'post%5Bbody%5D', 'post[body', 'body', '']
const heads = [() => 'Authorization: Bearer ' + pick(['a.b.c', '..', '.', 'e30.e30.e30', bit()]), () => 'Authorization: ' + bit(), () => 'Origin: ' + bit(), () => 'Sec-Fetch-Site: ' + bit(),
  () => 'Content-Type: ' + pick(['application/json', 'application/x-www-form-urlencoded', bit()]), () => 'Cookie: ' + bit(), () => 'X: ' + bit(), () => 'Transfer-Encoding: chunked', () => 'Content-Length: ' + bit()]
function request() {
  const method = pick(['GET', 'POST', 'HEAD', 'PUT', 'DELETE', 'OPTIONS', 'get', bit()])
  const body = pick([() => '', () => `{"body":${pick(['1', 'null', '"x"', '"\\ud800"', '{', '[]', '"' + bit() + '"'])}}`, () => Array.from({ length: rand(5) }, () => pick(names) + pick(['=', '']) + bit()).join('&'), junk])()
  const lines = [`${method} ${pick(paths)}${rand(2) ? bit() : ''}${rand(4) ? '' : '?' + bit()} HTTP/1.1`, ...(rand(20) ? ['Host: x'] : []), ...(rand(8) ? [`Content-Length: ${Buffer.byteLength(body)}`] : []), ...Array.from({ length: rand(4) }, () => pick(heads)())]
  return lines.join('\r\n') + '\r\n\r\n' + body
}
const statuses = {}
const send = text => new Promise(done => {
  const s = net.connect(port, '127.0.0.1')
  let got = ''
  s.setTimeout(300, () => s.destroy())
  s.on('data', d => { got += d.toString('latin1'); s.end() })
  s.on('error', e => { if (e.code === 'ECONNREFUSED') got = 'REFUSED' })
  s.on('close', () => { const k = got === 'REFUSED' ? got : got.slice(9, 12) || 'no answer'; statuses[k] = (statuses[k] ?? 0) + 1; done(k) })
  s.write(text)
})
const recent = []
for (let i = 0; i < total; i += 20) {
  const batch = Array.from({ length: 20 }, request)
  recent.push(...batch); recent.splice(0, recent.length - 40)
  const answers = await Promise.all(batch.map(send))
  if (answers.includes('REFUSED')) { console.log(`the server is gone, seed ${seed}. The last requests:`); recent.forEach(r => console.log(JSON.stringify(r.slice(0, 300)))); process.exit(1) }
}
const health = await fetch(`http://127.0.0.1:${port}/health`)
console.log(health.status === 200 ? 'still alive' : 'not healthy', statuses, `seed ${seed}`)
