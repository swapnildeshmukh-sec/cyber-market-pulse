"""List what is new for the daily refresh: news feeds, a news search for the window, and new pieces by the listed voices.

    python3 scripts/news-check.py                     # everything since the day after dataAsOf
    python3 scripts/news-check.py --since 2026-12-17  # another start date
    python3 scripts/news-check.py --feeds             # only the news feeds
    python3 scripts/news-check.py --search            # only the news search
    python3 scripts/news-check.py --voices            # only new pieces by the listed voices
    python3 scripts/news-check.py --json report.json  # also write the findings as JSON

Reads only; nothing in the project is written. The feeds, the search queries and a few author feeds are
in scripts/feeds.json. Every line ends with a link to open. A line is a lead, not a fact: nothing is added
to the site until the page behind the link has been read in the run that adds it.

The news search asks Google News for the window and paces its requests; Google News does not honour
after:/before: bounds in its feed, so each item's own date is checked. Feeds that refuse to be fetched are
listed at the end. Exit status is 0 unless the arguments are wrong.
"""
import html
import json
import re
import subprocess
import sys
import time
import urllib.parse
from concurrent.futures import ThreadPoolExecutor
from datetime import date, timedelta
from email.utils import parsedate_to_datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
FEEDS = Path(__file__).resolve().parent / 'feeds.json'
UA = ('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) '
      'Chrome/131.0.0.0 Safari/537.36')

DEAL = re.compile(r"\b(acquir\w*|acquisition\w*|mergers?|merges?|to buy|buys|bought|purchase\w*|raises?|raised|"
                  r"funding|round|series [a-f]\b|valuation|takeover|take-private|goes public|\bipo\b|stake|"
                  r"invests?|investment\w*|buyout\w*|closes?)\b", re.I)
REPORT = re.compile(r"\b(report\w*|survey\w*|study|predict\w*|forecast\w*|outlook|trends?|index|benchmark\w*|"
                    r"research|white ?paper|year in review|state of|barometer|landscape|findings|spending|"
                    r"budget\w*|law|act\b|guidance|plan|memo\w*|directive|regulation)\b", re.I)

VOICE_OUTLET_FEEDS = {  # hosts whose outlets answer at /feed
    'returnonsecurity.com': '/feed', 'ventureinsecurity.net': '/feed', 'softwarestrategiesblog.com': '/feed/',
    'nightdragon.com': '/feed/', 'resilientcyber.io': '/feed', 'menlovc.com': '/feed/',
    'insightpartners.com': '/feed/', 'ballisticventures.com': '/feed/', 'strategyofsecurity.com': '/feed/',
}


def fetch(url):
    """Fetch a page with curl once more after a pause when the first attempt does not connect."""
    def once():
        p = subprocess.run(['curl', '-sL', '--compressed', '--max-time', '40', '-A', UA,
                            '-w', '\n@@%{http_code} @@%{url_effective}', url], capture_output=True)
        body, _, tail = p.stdout.rpartition(b'\n@@')
        code, _, final = tail.decode('utf-8', 'replace').partition(' @@')
        return code.strip(), final.strip(), body.decode('utf-8', 'replace')
    code, final, raw = once()
    if code == '000':
        time.sleep(3)
        code, final, raw = once()
    return code, final, raw


def clean(s):
    s = re.sub(r'(?is)<!\[CDATA\[(.*?)\]\]>', r'\1', s or '')
    s = re.sub(r'(?s)<[^>]+>', ' ', s)
    return re.sub(r'\s+', ' ', html.unescape(s)).strip()


def tag(block, name):
    m = re.search(r'<%s(?:\s[^>]*)?>(.*?)</%s>' % (name, name), block, re.S | re.I)
    return m.group(1) if m else ''


def parse_date(raw):
    """A feed date to YYYY-MM-DD in UTC; '' when absent or unreadable."""
    raw = clean(raw)
    if not raw:
        return ''
    try:
        return parsedate_to_datetime(raw).date().isoformat()
    except Exception:
        pass
    m = re.match(r'(\d{4})-(\d\d)-(\d\d)', raw)
    return m.group(0) if m else ''


def items(raw):
    out = []
    for m in re.finditer(r'<(item|entry)(?:\s[^>]*)?>(.*?)</\1>', raw, re.S | re.I):
        b = m.group(2)
        title = clean(tag(b, 'title'))
        link = ''
        lm = re.search(r'<link[^>]*href=["\']([^"\']+)["\']', b)
        if lm:
            link = html.unescape(lm.group(1))
        else:
            for cand in re.findall(r'<link(?:\s[^>]*)?>(.*?)</link>', b, re.S | re.I):
                if cand.strip():
                    link = clean(cand)
                    break
        if not link:
            g = clean(tag(b, 'guid')) or clean(tag(b, 'id'))
            link = g if g.startswith('http') else ''
        d = ''
        for t in ('pubDate', 'published', 'dc:date', 'updated', 'date'):
            d = parse_date(tag(b, t))
            if d:
                break
        out.append({'date': d, 'title': title, 'link': link})
    return out


def read(url):
    """A feed's items, or an error. The last page of a paged feed repeats the one before and is dropped."""
    try:
        code, final, raw = fetch(url)
    except Exception as e:
        return None, str(e)[:80]
    if code != '200':
        return None, 'HTTP ' + code
    if not re.search(r'<(rss|feed|rdf:RDF)\b', raw[:4000]):
        return None, 'not a feed'
    its = items(raw)
    if not its:
        return None, 'no items found'
    return its, None


def paged(feed, since):
    """The items of one feed; `pages` is the number of feed pages to read for a longer look back."""
    its, error = read(feed['url'])
    if error:
        return [], error
    for n in range(2, feed.get('pages', 1) + 1):
        older, err = read(feed['url'] + ('&' if '?' in feed['url'] else '?') + f'paged={n}')
        if err or not older or {i['link'] for i in older} <= {i['link'] for i in its}:
            break
        if all(i['date'] and i['date'] < since for i in older if i['date']):
            its += older
            break
        its += older
    return its, None


def news_search(queries, since, today):
    """Google News results dated in the window, one paced request per query."""
    days = min((today - date.fromisoformat(since)).days + 2, 30)
    found, errors = [], []
    for topic, qs in queries.items():
        for q in qs:
            url = 'https://news.google.com/rss/search?q=' + urllib.parse.quote(q + f' when:{days}d') + '&hl=en-US&gl=US&ceid=US:en'
            its, error = None, None
            for attempt in range(3):
                its, error = read(url)
                if its:
                    break
                time.sleep(10 * (attempt + 1))
            if error:
                errors.append(f'news search "{q}" · {error}')
                continue
            for i in its:
                i['source'] = 'news search'
                if i['date'] and since <= i['date'] <= today.isoformat():
                    found.append((topic, i))
            time.sleep(3.5)
    return found, errors


def voice_feed_candidates(voice, extra):
    urls = [e['url'] for e in extra if e['name'] == voice['name']]
    for o in voice.get('outlets', []):
        u = (o.get('url') or '').rstrip('/')
        host = urllib.parse.urlparse(u).hostname or ''
        if host.endswith('substack.com') and host != 'substack.com':
            urls.append('https://' + host + '/feed')
        elif host in VOICE_OUTLET_FEEDS:
            urls.append('https://' + host + VOICE_OUTLET_FEEDS[host])
    return list(dict.fromkeys(urls))


def voice_pieces(voices, extra, since, workers=8):
    """For each voice, the pieces dated after the newest one listed and inside the window."""
    jobs = []
    for v in voices:
        newest = max((p.get('date') or '' for p in v.get('recent', [])), default='')
        for u in voice_feed_candidates(v, extra):
            jobs.append((v['name'], newest, u))

    def one(job):
        name, newest, url = job
        its, error = read(url)
        if error:
            return name, url, [], error
        return name, url, [i for i in its if i['date'] and i['date'] > newest and i['date'] >= since], None
    with ThreadPoolExecutor(max_workers=workers) as pool:
        return list(pool.map(one, jobs))


def show(topic, i, source=None):
    mark = 'D' if DEAL.search(i['title']) else ''
    mark += 'R' if REPORT.search(i['title']) else ''
    src = (source or i.get('source') or '')[:22]
    print(f"  {i['date']}  {mark:<2} {src:<22} {i['title'][:120]}  {i['link']}")


def main():
    args = sys.argv[1:]
    if '-h' in args or '--help' in args:
        print(__doc__.strip())
        return
    today = date.today()
    meta = json.load(open(ROOT / 'data-src' / 'meta.json', encoding='utf-8'))
    since = (date.fromisoformat(meta.get('dataAsOf') or today.isoformat()) + timedelta(days=1)).isoformat()
    since = min(since, today.isoformat())
    out, only = None, set()
    it = iter(args)
    for a in it:
        if a == '--since':
            since = next(it)
        elif a == '--json':
            out = next(it)
        elif a in ('--feeds', '--search', '--voices'):
            only.add(a[2:])
        else:
            sys.exit(f'unknown argument: {a}')
    conf = json.load(open(FEEDS, encoding='utf-8'))
    findings = {'since': since, 'feeds': [], 'search': [], 'voices': [], 'unreadable': []}

    if not only or 'feeds' in only:
        feeds = conf['feeds']
        with ThreadPoolExecutor(max_workers=8) as pool:
            results = list(pool.map(lambda f: (f, *paged(f, since)), feeds))
        print(f'## News feeds published since {since}')
        n = 0
        for f, its, error in results:
            if error:
                findings['unreadable'].append(f"{f['name']} · {error} · {f['url']}")
                continue
            for i in its:
                if i['date'] and i['date'] >= since:
                    findings['feeds'].append({**i, 'feed': f['name']})
        for topic in ('deals', 'reports'):
            rows = [i for i in findings['feeds'] if (DEAL if topic == 'deals' else REPORT).search(i['title'])]
            print(f'   {topic}: {len(rows)} of {len(findings["feeds"])} headlines read as {topic}')
            for i in rows[:60]:
                show(topic, i, i['feed'])
                n += 1

    if not only or 'search' in only:
        found, errors = news_search(conf['searches'], since, today)
        print(f'\n## News search published {since} to {today.isoformat()}')
        findings['unreadable'] += errors
        for topic in ('deals', 'reports'):
            seen, rows = set(), []
            for t, i in found:
                if t != topic:
                    continue
                key = re.sub(r'\s*[-|–]\s*\S.*$', '', i['title']).lower()
                if key in seen:
                    continue
                seen.add(key)
                rows.append(i)
                findings['search'].append({**i, 'topic': topic})
            rows.sort(key=lambda i: i['date'], reverse=True)
            print(f'   {topic}: {len(rows)} distinct headlines')
            for i in rows[:50]:
                show(topic, i)

    if not only or 'voices' in only:
        voices = json.load(open(ROOT / 'data-src' / 'voices.json', encoding='utf-8'))
        results = voice_pieces(voices, conf.get('voice_feeds', []), since)
        print(f'\n## New pieces by the listed voices since {since}')
        n = 0
        for name, url, its, error in results:
            if error:
                findings['unreadable'].append(f'{name} · {error} · {url}')
                continue
            for i in its:
                findings['voices'].append({**i, 'voice': name})
                print(f"  {i['date']}        {name[:22]:<22} {i['title'][:110]}  {i['link']}")
                n += 1
        print(f'   {n} new pieces; {len(results)} outlet feeds tried')

    if findings['unreadable']:
        print('\n## Could not be read')
        for u in dict.fromkeys(findings['unreadable']):
            print('  !!', u)
    if out:
        json.dump(findings, open(out, 'w'), indent=1, ensure_ascii=False)


if __name__ == '__main__':
    main()
