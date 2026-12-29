// The load generator: many people browsing the feed, with time to read.
//
// It follows bench/load.js of the $12 Server Challenge (MIT, Arjay McCandless) step by step:
// list, read 3-7 s, open a post, read 3-8 s, like it (15%), write a post (2%), rest 5-15 s.
// We need our own because k6 can't hold tens of thousands of users in this machine's memory.
// `bench.mjs k6` runs the two one after the other.
//
//	loadgen -url http://box:3000 -users 5000 -ramp 20s -hold 60s             his API
//	loadgen -url http://box:3000 -users 5000 -pages                          the same visit on HTML pages
//	loadgen -url http://box:3000 -flat 64 -path /feed -hold 10s              raw requests per second
package main

import (
	"bufio"
	"bytes"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"io"
	"math"
	"math/rand/v2"
	"net"
	"os"
	"regexp"
	"slices"
	"strconv"
	"strings"
	"sync"
	"sync/atomic"
	"syscall"
	"time"
)

var (
	target  = flag.String("url", "http://127.0.0.1:3000", "server")
	from    = flag.Int("from", 1, "connect from this many addresses, 127.0.0.1 and up: one address has at most 64k ports")
	users   = flag.Int("users", 100, "people browsing at once")
	ramp    = flag.Duration("ramp", 20*time.Second, "time to reach all users")
	hold    = flag.Duration("hold", 60*time.Second, "measured time after the ramp")
	warm    = flag.Duration("warm", 0, "first, 16 people who never rest: JIT compilers need some work before they are fast")
	pages   = flag.Bool("pages", false, "browse the HTML pages, not the JSON API")
	flat    = flag.Int("flat", 0, "no users: this many connections sending -path as fast as they can")
	path    = flag.String("path", "/feed", "path for -flat")
	want    = flag.String("want", "", "text every -flat answer must contain")
	tokenAt = flag.String("tokens", "tokens.json", "the challenge's seed/tokens.json")
)

type token struct{ Username, Token string }

// ---- latency: buckets 1% apart, from 10 µs to over a minute

const buckets = 1700

type hist struct{ n [buckets]atomic.Int64 }

func (h *hist) add(d time.Duration) {
	us := max(float64(d.Microseconds()), 10)
	h.n[min(int(math.Log(us/10)/math.Log(1.01)), buckets-1)].Add(1)
}
func (h *hist) count() (n int64) {
	for i := range h.n {
		n += h.n[i].Load()
	}
	return
}
func (h *hist) ms(q float64) float64 {
	need, seen := int64(math.Ceil(q*float64(h.count()))), int64(0)
	for i := range h.n {
		if seen += h.n[i].Load(); seen >= need && seen > 0 {
			return math.Round(10*math.Pow(1.01, float64(i+1))) / 1000
		}
	}
	return 0
}

var (
	all       hist
	byName    sync.Map // name -> *hist
	failed    atomic.Int64
	wrong     atomic.Int64 // answered, but not with the content we asked for
	reasons   sync.Map     // first few failures, by text
	late      hist         // how late our own timers fire: high means the generator is the limit
	measuring atomic.Bool  // a request counts when it starts in the measured time, also if it ends later
	open      atomic.Int64 // counted requests without an answer yet
	stopped   atomic.Bool
)

func fail(why string) {
	n, _ := reasons.LoadOrStore(why, new(atomic.Int64))
	n.(*atomic.Int64).Add(1)
}

// ---- a small HTTP/1.1 client with one kept-alive connection per person

type client struct {
	host, addr string
	from       net.Addr
	conn       net.Conn
}

var readers = sync.Pool{New: func() any { return bufio.NewReaderSize(nil, 16<<10) }}

type answer struct {
	status   int
	body     []byte
	location string
	counted  bool
}

func (c *client) do(name, method, path, headers, body string) (answer, bool) {
	counted := measuring.Load()
	if counted {
		open.Add(1)
		defer open.Add(-1)
	}
	a, took, err := c.send(method, path, headers, body)
	a.counted = counted
	if err != nil {
		if c.conn != nil {
			c.conn.Close()
			c.conn = nil
		}
	}
	ok := err == nil && a.status < 400
	if counted {
		if err == nil {
			all.add(took)
			h, _ := byName.LoadOrStore(name, new(hist))
			h.(*hist).add(took)
		} else {
			all.add(10 * time.Second) // a lost request counts as the slowest one, not as nothing
		}
		if !ok {
			failed.Add(1)
			if err != nil {
				var ne net.Error
				if errors.As(err, &ne) && ne.Timeout() {
					fail("timeout")
				} else {
					fail(err.Error())
				}
			} else {
				fail(fmt.Sprint(name, " answered ", a.status))
			}
		}
	}
	return a, ok
}

func (c *client) send(method, path, headers, body string) (a answer, took time.Duration, err error) {
	fresh := c.conn == nil
	if fresh {
		if c.conn, err = (&net.Dialer{Timeout: 10 * time.Second, LocalAddr: c.from}).Dial("tcp", c.addr); err != nil {
			c.conn = nil
			return
		}
	}
	req := method + " " + path + " HTTP/1.1\r\nHost: " + c.host + "\r\nUser-Agent: loadgen\r\n" + headers
	if method != "GET" {
		req += "Content-Length: " + strconv.Itoa(len(body)) + "\r\n"
	}
	start := time.Now()
	c.conn.SetDeadline(start.Add(10 * time.Second))
	r := readers.Get().(*bufio.Reader)
	r.Reset(c.conn)
	defer readers.Put(r)
	if _, err = io.WriteString(c.conn, req+"\r\n"+body); err == nil {
		_, err = r.Peek(1)
	}
	if err != nil && !fresh && (errors.Is(err, io.EOF) || errors.Is(err, syscall.EPIPE) || errors.Is(err, syscall.ECONNRESET)) {
		// The server closed an idle connection. Browsers open a new one and ask again.
		c.conn.Close()
		c.conn = nil
		return c.send(method, path, headers, body)
	}
	if err != nil {
		return
	}
	a, keep, err := read(r)
	took = time.Since(start)
	if err == nil && !keep {
		c.conn.Close()
		c.conn = nil
	}
	return a, took, err
}

func read(r *bufio.Reader) (a answer, keep bool, err error) {
	line, err := r.ReadSlice('\n')
	if err != nil {
		return
	}
	if len(line) < 12 {
		return a, false, errors.New("bad status line")
	}
	if a.status, err = strconv.Atoi(string(line[9:12])); err != nil {
		return
	}
	size, chunked := -1, false
	keep = true
	for {
		if line, err = r.ReadSlice('\n'); err != nil {
			return
		}
		line = bytes.TrimRight(line, "\r\n")
		if len(line) == 0 {
			break
		}
		k, v, _ := bytes.Cut(line, []byte(":"))
		v = bytes.TrimSpace(v)
		switch {
		case bytes.EqualFold(k, []byte("content-length")):
			size, err = strconv.Atoi(string(v))
		case bytes.EqualFold(k, []byte("transfer-encoding")):
			chunked = bytes.EqualFold(v, []byte("chunked"))
		case bytes.EqualFold(k, []byte("connection")):
			keep = !bytes.EqualFold(v, []byte("close"))
		case bytes.EqualFold(k, []byte("location")):
			a.location = string(v)
		}
		if err != nil {
			return
		}
	}
	if !chunked {
		a.body = make([]byte, max(size, 0))
		_, err = io.ReadFull(r, a.body)
		return
	}
	for {
		if line, err = r.ReadSlice('\n'); err != nil {
			return
		}
		n, e := strconv.ParseInt(string(bytes.TrimSpace(line)), 16, 32)
		if e != nil {
			return a, false, e
		}
		part := make([]byte, n+2)
		if _, err = io.ReadFull(r, part); err != nil || n == 0 {
			return
		}
		a.body = append(a.body, part[:n]...)
	}
}

// ---- what a person does

func between(lo, hi float64) time.Duration {
	return time.Duration((lo + rand.Float64()*(hi-lo)) * float64(time.Second))
}

var postID = regexp.MustCompile(`"id":(\d+)`)
var postLink = regexp.MustCompile(`<a href="/web/posts/(\d+)">`)
var userLink = regexp.MustCompile(`href="(/web/users/[^"]+)"`)

func check(a answer, ok bool, what string) {
	if !ok && a.counted {
		wrong.Add(1)
		fail("wrong content: " + what)
	}
}

// One person between two requests is only this struct and a timer. A goroutine for each would need 9 KB for its stack,
// and 150,000 people would fill the memory.
type person struct {
	*client
	me     token
	next   func(*person) time.Duration // the next step, which returns how long the person rests after it
	id     string                      // the post being read
	author string                      // its author's page, only for -pages
	visit  int
	due    time.Time
}

// Each timer runs this in a goroutine that ends with the step.
func (p *person) wake() {
	if stopped.Load() {
		return
	}
	if measuring.Load() {
		late.add(time.Since(p.due))
	}
	p.rest(p.next(p))
}

func (p *person) rest(d time.Duration) {
	p.due = time.Now().Add(d)
	time.AfterFunc(d, p.wake)
}

func (p *person) openList() time.Duration {
	list, link := "/feed", postID
	if *pages {
		list, link = "/web/posts", postLink
	}
	a, ok := p.do("list", "GET", list, "", "")
	if !ok {
		return between(3, 7)
	}
	ids := link.FindAllSubmatch(a.body, -1)
	check(a, len(ids) == 20, "the list doesn't have 20 posts")
	p.id = "1"
	if len(ids) > 0 {
		p.id = string(ids[rand.IntN(len(ids))][1])
	}
	p.next = (*person).openPost
	return between(3, 7)
}

func (p *person) openPost() time.Duration {
	p.next = (*person).act
	if *pages {
		a, ok := p.do("post", "GET", "/web/posts/"+p.id, "", "")
		check(a, !ok || bytes.Contains(a.body, []byte(`id="post_`+p.id+`"`)) && bytes.HasSuffix(bytes.TrimSpace(a.body), []byte("</html>")), "not the post's page")
		p.author = ""
		if u := userLink.FindSubmatch(a.body); u != nil {
			p.author = string(u[1])
		}
	} else {
		a, ok := p.do("post", "GET", "/posts/"+p.id, "", "")
		check(a, !ok || bytes.HasPrefix(a.body, []byte(`{"post":{"id":`+p.id+`,`)), "not the post we asked for")
	}
	return between(3, 8)
}

// Likes or looks at the author, sometimes writes, and rests before the next visit.
func (p *person) act() time.Duration {
	likes, writes := rand.Float64() < 0.15, rand.Float64() < 0.02
	note := ""
	if writes {
		note = fmt.Sprintf("%s says hi at %s (%d)", p.me.Username, time.Now().UTC().Format(time.RFC3339Nano), p.visit)
	}
	if *pages {
		if likes && p.author != "" {
			a, ok := p.do("user", "GET", p.author, "", "")
			check(a, !ok || bytes.Contains(a.body, []byte(`<p class="count">`)), "not the user's page")
		}
		if writes {
			p.do("form", "GET", "/web/posts/new", "", "")
			a, ok := p.do("create", "POST", "/web/posts", "Content-Type: application/x-www-form-urlencoded\r\nSec-Fetch-Site: same-origin\r\nOrigin: http://"+p.host+"\r\n",
				"post%5Busername%5D="+p.me.Username+"&post%5Bbody%5D="+strings.ReplaceAll(note, " ", "+"))
			check(a, !ok || a.status == 303, "the form wasn't accepted")
			if at := strings.Index(a.location, "/web/posts/"); ok && at >= 0 {
				a, ok = p.do("post", "GET", a.location[at:], "", "")
				check(a, !ok || bytes.Contains(a.body, []byte(p.me.Username+" says hi")), "the new post isn't there")
			}
		}
	} else {
		auth := "Authorization: Bearer " + p.me.Token + "\r\nContent-Type: application/json\r\n"
		if likes {
			a, ok := p.do("like", "POST", "/posts/"+p.id+"/like", auth, "")
			check(a, !ok || bytes.HasPrefix(a.body, []byte(`{"liked":true`)), "the like wasn't stored")
		}
		if writes {
			a, ok := p.do("create", "POST", "/posts", auth, `{"body":"`+note+`"}`)
			check(a, !ok || a.status == 201 && bytes.Contains(a.body, []byte(note)), "the new post wasn't returned")
		}
	}
	p.visit++
	p.next = (*person).openList
	return between(5, 15)
}

func cpu() time.Duration {
	var u syscall.Rusage
	syscall.Getrusage(syscall.RUSAGE_SELF, &u)
	return time.Duration(u.Utime.Nano() + u.Stime.Nano())
}

func main() {
	flag.Parse()
	host := strings.TrimPrefix(*target, "http://")
	connect := func(i int) *client {
		c := &client{host: host, addr: host}
		if *from > 1 {
			c.from = &net.TCPAddr{IP: net.IPv4(127, 0, 0, byte(1+i%*from))}
		}
		return c
	}
	stop := make(chan struct{})
	var wg sync.WaitGroup

	if *flat > 0 {
		for i := range *flat {
			wg.Go(func() {
				c := connect(i)
				for {
					select {
					case <-stop:
						return
					default:
						a, ok := c.do(*path, "GET", *path, "", "")
						check(a, !ok || bytes.Contains(a.body, []byte(*want)), "missing "+*want)
					}
				}
			})
		}
		time.Sleep(10 * time.Second) // warm up
	} else {
		var tokens []token
		raw, err := os.ReadFile(*tokenAt)
		if err == nil {
			err = json.Unmarshal(raw, &tokens)
		}
		if err != nil {
			fmt.Fprintln(os.Stderr, err)
			os.Exit(2)
		}
		if *warm > 0 {
			cool := make(chan struct{})
			var crew sync.WaitGroup
			for i := range 16 {
				crew.Go(func() {
					p := &person{client: connect(i), me: tokens[i], next: (*person).openList}
					for {
						select {
						case <-cool:
							return
						default:
							p.next(p)
						}
					}
				})
			}
			time.Sleep(*warm)
			close(cool)
			crew.Wait()
		}
		start := time.Now()
		for i := range *users {
			time.Sleep(time.Until(start.Add(*ramp * time.Duration(i) / time.Duration(*users))))
			(&person{client: connect(i), me: tokens[i%len(tokens)], next: (*person).openList}).rest(between(0, 5))
		}
		time.Sleep(5 * time.Second) // the last ones pick their first moment
	}

	measuring.Store(true)
	fmt.Fprintln(os.Stderr, "hold") // bench.mjs reads the server's CPU and memory at these two lines
	began, cpu0 := time.Now(), cpu()
	time.Sleep(*hold)
	measuring.Store(false)
	fmt.Fprintln(os.Stderr, "done")
	took, used := time.Since(began), cpu()-cpu0
	for i := 0; open.Load() > 0 && i < 1100; i++ { // the slowest ones, at most the 10 s timeout
		time.Sleep(10 * time.Millisecond)
	}
	close(stop)
	stopped.Store(true)

	n := all.count()
	bad := failed.Load() + wrong.Load()
	out := map[string]any{
		"users": *users, "pages": *pages, "seconds": math.Round(took.Seconds()), "requests": n,
		"rps": math.Round(float64(n) / took.Seconds()),
		"p50": all.ms(.5), "p95": all.ms(.95), "p99": all.ms(.99),
		"failed": failed.Load(), "wrong": wrong.Load(), "error_rate": float64(bad) / max(float64(n), 1),
		"pass":         all.ms(.95) < 500 && all.ms(.99) < 1000 && float64(bad) < 0.01*float64(n) && n > 0,
		"loadgen_cpus": math.Round(used.Seconds()/took.Seconds()*100) / 100,
		"loadgen_late": late.ms(.99),
	}
	if *flat > 0 {
		out["users"], out["flat"], out["path"] = 0, *flat, *path
	}
	kinds := map[string]any{}
	byName.Range(func(k, v any) bool {
		h := v.(*hist)
		kinds[k.(string)] = map[string]any{"n": h.count(), "p50": h.ms(.5), "p95": h.ms(.95), "p99": h.ms(.99)}
		return true
	})
	out["by"] = kinds
	why := []string{}
	reasons.Range(func(k, v any) bool {
		why = append(why, fmt.Sprintf("%d x %s", v.(*atomic.Int64).Load(), k))
		return true
	})
	slices.Sort(why)
	out["why"] = why[:min(len(why), 8)]
	json.NewEncoder(os.Stdout).Encode(out)
	if *flat == 0 && !out["pass"].(bool) {
		os.Exit(1)
	}
}
