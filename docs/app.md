# The demo app: feed

One small app, written three times: in Rails 8 (`apps/rails`), in Vein (`apps/vein`) and in Blood on Tracks (`examples/feed`).
This page is the contract. `test/app.test.mjs` checks it against each app over HTTP.

The database and the JSON API come from Arjay McCandless's
[$12 Server Challenge](https://github.com/arjaythedev/twelve-dollar-server-challenge) (MIT), so his
load script and his 42-check test suite run against both apps unchanged. We added the HTML pages.

## Settings (environment)

`SQLITE_PATH`, `JWT_SECRET`, `HOST`, `PORT`, as in his SPEC.md.

## Data

`users` has many `posts`, a `post` belongs to a `user` and has many `likes`. The schema is his `schema.sql`:
50,000 users, 500,000 posts, 2,000,000 likes. Every like count is counted from `likes` on every request.
There is no cache in either app.

## JSON API

Exactly his SPEC.md: `GET /health`, `GET /feed`, `GET /posts/:id`, `POST /posts`, `POST /posts/:id/like`.

## HTML pages

`GET /` redirects (302) to `/web/posts`.

| Request | Answer |
|---|---|
| `GET /web/posts` | 200, the 20 newest posts |
| `GET /web/posts/:id` | 200, one post. Unknown or bad id: 404 page |
| `GET /web/users/:username` | 200, the user's 20 newest posts. Unknown: 404 page |
| `GET /web/posts/new` | 200, an empty form |
| `POST /web/posts` | form fields `post[username]`, `post[body]`. Good: 303 to `/web/posts/:id`. Bad: 422, the form again with errors and what was typed |

Validation, in this order: the user must exist ("User must exist"), the body is trimmed and present
("Body can't be blank"), at most 500 characters ("Body is too long (maximum is 500 characters)").

A cross-site form post (`Sec-Fetch-Site: cross-site`) is refused with 403 or 422 and stores nothing.
There is no sign-in on the pages: this is a demo, not a safe public site.

## The HTML

Both apps must send the same page. The test removes whitespace between tags and at line ends, then checks it.

Layout, around every page:

```html
<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>{page title} - Feed</title>
<link rel="stylesheet" href="/feed.css">
</head>
<body>
<header><a href="/web/posts">Feed</a> <a href="/web/posts/new">New post</a></header>
<main>{page}</main>
</body>
</html>
```

A post card, used by the list, the user page and the post page (a partial):

```html
<article class="post" id="post_{id}">
<p class="body"><a href="/web/posts/{id}">{body}</a></p>
<p class="meta"><a href="/web/users/{username}">{username}</a> <time datetime="{created_at}">{created_at}</time> <span class="likes">{n} likes</span></p>
</article>
```

`{n} likes` is `1 like` for one. `{created_at}` is the stored text.

- List: title `Posts`, `<h1>Posts</h1>`, then `<section class="posts">` with the cards.
- Post: title `Post {id}`, `<h1>Post {id}</h1>`, then the card.
- User: title is the username, `<h1>{username}</h1>`, `<p class="count">{n} posts</p>` (all their posts, `1 post` for one), then `<section class="posts">`.
- 404: title `Not found`, `<h1>Not found</h1>`.
- Form: title `New post`, `<h1>New post</h1>`, then

```html
<ul class="errors"><li>{message}</li></ul>
<form action="/web/posts" method="post">
<label for="post_username">Username</label>
<input type="text" name="post[username]" id="post_username" value="{username}">
<label for="post_body">Body</label>
<textarea name="post[body]" id="post_body">{body}</textarea>
<button type="submit">Post</button>
</form>
```

The error list is there only when there are errors. `GET /feed.css` answers 200 with `text/css`.
