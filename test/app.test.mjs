// The HTML half of docs/app.md, checked over HTTP. Works against either app:
//   BASE_URL=http://127.0.0.1:3000 node --test test/app.test.mjs
// Start the app on a fresh copy of the seed: the tests write posts.
import { test } from 'node:test'
import assert from 'node:assert/strict'

const BASE = process.env.BASE_URL ?? 'http://127.0.0.1:3000'
const get = (path, init) => fetch(BASE + path, { redirect: 'manual', ...init })
const html = async (res) => {
  assert.match(res.headers.get('content-type') ?? '', /^text\/html; charset=utf-8$/i)
  return (await res.text()).replace(/>\s+/g, '>').replace(/\s+</g, '<').trim()
}
const form = (fields, headers = {}) =>
  get('/web/posts', { method: 'POST', body: new URLSearchParams(fields), headers: { origin: BASE, 'sec-fetch-site': 'same-origin', ...headers } })
const esc = (s) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;')
const same = (s) => s.replaceAll('&#x27;', '&#39;').replaceAll('&#34;', '&quot;')

const layout = (title, main) =>
  `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title} - Feed</title><link rel="stylesheet" href="/feed.css"></head><body><header><a href="/web/posts">Feed</a><a href="/web/posts/new">New post</a></header><main>${main}</main></body></html>`
const plural = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`
const card = (p) =>
  `<article class="post" id="post_${p.id}"><p class="body"><a href="/web/posts/${p.id}">${esc(p.body)}</a></p><p class="meta"><a href="/web/users/${p.author}">${p.author}</a><time datetime="${p.created_at}">${p.created_at}</time><span class="likes">${plural(p.like_count, 'like')}</span></p></article>`
const formPage = ({ errors = [], username = '', body = '' } = {}) =>
  layout('New post', `<h1>New post</h1>${errors.length ? `<ul class="errors">${errors.map((e) => `<li>${esc(e)}</li>`).join('')}</ul>` : ''}<form action="/web/posts" method="post"><label for="post_username">Username</label><input type="text" name="post[username]" id="post_username" value="${esc(username)}"><label for="post_body">Body</label><textarea name="post[body]" id="post_body">${esc(body)}</textarea><button type="submit">Post</button></form>`)

const feed = async () => (await (await get('/feed')).json()).posts

test('the root redirects to the list', async () => {
  const res = await get('/')
  assert.equal(res.status, 302)
  assert.equal(new URL(res.headers.get('location'), BASE).pathname, '/web/posts')
})

test('the list shows the same 20 posts as the JSON feed', async () => {
  const posts = await feed()
  const res = await get('/web/posts')
  assert.equal(res.status, 200)
  assert.equal(posts.length, 20)
  assert.equal(same(await html(res)), layout('Posts', `<h1>Posts</h1><section class="posts">${posts.map(card).join('')}</section>`))
})

test('a post has its own page', async () => {
  const { post } = await (await get('/posts/1234')).json()
  const res = await get('/web/posts/1234')
  assert.equal(res.status, 200)
  assert.equal(same(await html(res)), layout('Post 1234', `<h1>Post 1234</h1>${card(post)}`))
})

test('a user page lists only their posts, newest first', async () => {
  const { post } = await (await get('/posts/1234')).json()
  const res = await get(`/web/users/${post.author}`)
  assert.equal(res.status, 200)
  const page = await html(res)
  assert.match(page, new RegExp(`<h1>${post.author}</h1><p class="count">\\d+ posts?</p><section class="posts"><article`))
  const authors = [...page.matchAll(/<p class="meta"><a href="\/web\/users\/([^"]+)"/g)].map((m) => m[1])
  const times = [...page.matchAll(/<time datetime="([^"]+)"/g)].map((m) => m[1])
  const total = Number(page.match(/class="count">(\d+)/)[1])
  assert.equal(authors.length, Math.min(total, 20))
  assert.deepEqual([...new Set(authors)], [post.author])
  assert.deepEqual(times, [...times].sort().reverse())
})

for (const path of ['/web/posts/99999999', '/web/posts/abc', '/web/posts/0', '/web/posts/99999999999999999999999', '/web/users/nobody-here', '/web/nothing'])
  test(`${path} is a 404 page`, async () => {
    const res = await get(path)
    assert.equal(res.status, 404)
    if (path !== '/web/nothing') assert.equal(same(await html(res)), layout('Not found', '<h1>Not found</h1>'))
  })

test('the form starts empty', async () => {
  const res = await get('/web/posts/new')
  assert.equal(res.status, 200)
  assert.equal(same(await html(res)), formPage())
})

test('a good post is stored, trimmed, escaped and shown first', async () => {
  const { post } = await (await get('/posts/1')).json()
  const body = `<script>alert("1")</script> & 'two' ґ ${Date.now()}`
  const res = await form({ 'post[username]': post.author, 'post[body]': `  ${body}\n ` })
  assert.equal(res.status, 303)
  const path = new URL(res.headers.get('location'), BASE).pathname
  assert.match(path, /^\/web\/posts\/\d+$/)
  const id = Number(path.split('/').pop())
  const [first] = await feed()
  assert.deepEqual({ ...first, created_at: '' }, { id, body, created_at: '', author: post.author, like_count: 0 })
  assert.match(first.created_at, /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/)
  assert.ok(Math.abs(Date.parse(first.created_at) - Date.now()) < 5000, first.created_at)
  assert.equal(same(await html(await get(path))), layout(`Post ${id}`, `<h1>Post ${id}</h1>${card(first)}`))
})

const invalid = [
  ['no user, no body', { username: 'no "one"', body: '  ' }, ['User must exist', "Body can't be blank"]],
  ['a long body', { username: null, body: 'ї'.repeat(501) }, ['Body is too long (maximum is 500 characters)']],
]
for (const [name, typed, errors] of invalid)
  test(`${name}: the form comes back with errors and nothing is stored`, async () => {
    const [before] = await feed()
    const username = typed.username ?? before.author
    const res = await form({ 'post[username]': username, 'post[body]': typed.body })
    assert.equal(res.status, 422)
    const page = same(await html(res))
    const want = formPage({ errors, username, body: typed.body })
    assert.equal(page.replace(/>\s*<\/textarea>/, '></textarea>'), want.replace(/>\s*<\/textarea>/, '></textarea>'))
    assert.equal((await feed())[0].id, before.id)
  })

test('500 characters is fine, counted as characters and not bytes', async () => {
  const [{ author }] = await feed()
  assert.equal((await form({ 'post[username]': author, 'post[body]': 'ї'.repeat(500) })).status, 303)
})

test('a form post from another site is refused and stores nothing', async () => {
  const [before] = await feed()
  const res = await form({ 'post[username]': before.author, 'post[body]': 'forged' }, { origin: 'https://evil.example', 'sec-fetch-site': 'cross-site' })
  assert.ok([403, 422].includes(res.status), String(res.status))
  assert.equal((await feed())[0].id, before.id)
})

test('the stylesheet is served', async () => {
  const res = await get('/feed.css')
  assert.equal(res.status, 200)
  assert.match(res.headers.get('content-type'), /^text\/css/)
})

// All other checks passed while one query read 500,000 posts per page. The seed is big on purpose.
test('no page takes more than 50 ms with 500,000 posts', async () => {
  const list = await (await get('/web/posts')).text()
  for (const path of ['/web/posts', list.match(/\/web\/posts\/\d+/)[0], list.match(/\/web\/users\/[^"]+/)[0], '/feed']) {
    const times = []
    for (let i = 0; i < 5; i++) {
      const start = performance.now()
      await (await get(path)).text()
      times.push(performance.now() - start)
    }
    const typical = times.sort((a, b) => a - b)[2]
    assert.ok(typical < 50, `${path} took ${typical.toFixed(0)} ms`)
  }
})
