"""Re-read every listed event on its own page and report what changed.

    python3 scripts/events-check.py                         # every row of data-src/events.json
    python3 scripts/events-check.py --json report.json      # the same, as JSON
    python3 scripts/events-check.py --candidates new.json   # proposed rows, before they are added
    python3 scripts/events-check.py --today 2027-01-15      # judge "ended" against another day

Reads only; nothing in the project is written. Where a page carries structured data (Luma,
Eventbrite, Meetup) the event's dates, place and ticket terms are taken from it. On any other
page the script looks for the listed date written out, in the page's structured data or in its
text. A page that refuses to be fetched is reported as UNREADABLE, never as OK, so it has to be
read in a browser by hand.

Each listed event is reported as one of:
  OK          the page agrees with the row
  CHANGED     the page now gives another date or city; confirm it by hand, then correct the row
  ENDED       the event's last day is before today
  WARN        the row still matches, but something needs a look (registration closed, a deadline
              that has passed, a cost that no longer matches, a date not found on the page)
  UNREADABLE  the page could not be fetched; read it in a browser
Requires curl. Exit status is 0 unless the arguments or the data file are wrong.
"""
import html
import json
import re
import subprocess
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime
from pathlib import Path
from zoneinfo import ZoneInfo

ROOT = Path(__file__).resolve().parent.parent
EVENTS = Path('data-src/events.json')
UA = ('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) '
      'Chrome/131.0.0.0 Safari/537.36')
MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august',
          'september', 'october', 'november', 'december']
DASH = r'\s*(?:–|—|‑|-|to|through|and|&)\s*'


def fetch(url):
    p = subprocess.run(['curl', '-sL', '--compressed', '--max-time', '45', '-A', UA,
                        '-w', '\n@@%{http_code} @@%{url_effective}', url], capture_output=True)
    body, _, tail = p.stdout.rpartition(b'\n@@')
    code, _, final = tail.decode('utf-8', 'replace').partition(' @@')
    return code.strip(), final.strip(), body.decode('utf-8', 'replace')


def fetch_page(url):
    """Fetch a page, and once more after a pause when the first attempt does not connect. A page is
    read at the canonical host of its platform: lu.ma short links resolve to luma.com, and some
    resolvers refuse the short domain."""
    url = re.sub(r'^https?://(www\.)?lu\.ma/', 'https://luma.com/', url)
    code, final, raw = fetch(url)
    if code == '000':
        time.sleep(3)
        code, final, raw = fetch(url)
    return code, final, raw


def platform_of(url):
    host = re.sub(r'^https?://(www\.)?', '', url).split('/')[0].lower()
    if host in ('lu.ma', 'luma.com'):
        return 'luma'
    if host.endswith('eventbrite.com') or host.endswith('eventbrite.co.uk'):
        return 'eventbrite'
    if host.endswith('meetup.com'):
        return 'meetup'
    return 'page'


def unescape_js(s):
    """Luma's JSON sits inside a quoted script string, so quotes and ampersands arrive escaped."""
    if s is None:
        return None
    s = s.replace('\\"', '"').replace('\\u0026', '&').replace('\\/', '/')
    s = re.sub(r'\\u([0-9a-fA-F]{4})', lambda m: chr(int(m.group(1), 16)), s)
    return html.unescape(s).strip()


def field(block, key):
    m = re.search(r'"' + key + r'":"((?:[^"\\]|\\.)*)"', block)
    return unescape_js(m.group(1)) if m else None


def flag(block, key):
    m = re.search(r'"' + key + r'":(true|false)', block)
    return m.group(1) == 'true' if m else None


def local_date(utc, tz):
    """Luma times are UTC; the event's own day is the one in its time zone."""
    dt = datetime.fromisoformat(utc.replace('Z', '+00:00'))
    try:
        dt = dt.astimezone(ZoneInfo(tz))
    except Exception:
        pass
    return dt.strftime('%Y-%m-%d')


def luma_events(raw):
    """Every event embedded in a Luma page. An event is spread over several partial records that
    share its start time: one has the name and place, another the end time, a third the ticket
    terms. All records with the same start time are merged."""
    raw = raw.replace('\\"', '"').replace('\\u0026', '&').replace('\\/', '/')
    starts = list(re.finditer(r'"start_at":"(\d{4}-\d{2}-\d{2}T[^"]+)"', raw))
    parts = []
    for i, s in enumerate(starts):
        prev = starts[i - 1].end() if i else 0
        hi = starts[i + 1].start() if i + 1 < len(starts) else s.end() + 12000
        after = raw[s.end():hi]
        before = raw[prev:s.start()]
        names = list(re.finditer(r'"name":"((?:[^"\\]|\\.)*)","one_to_one"', before))
        head = re.match(r',"timezone":"([^"]+)"', after)
        end = (re.search(r'"end_at":"(\d{4}-\d{2}-\d{2}T[^"]+)"', after)
               or re.search(r'"end_at":"(\d{4}-\d{2}-\d{2}T[^"]+)"', raw[max(prev, s.start() - 3000):s.start()]))
        geo = re.search(r'"geo_address_info":\{(.{0,700}?)\}', after)
        # The ticket block holds a nested price object, so one level of braces is allowed inside it.
        tick = re.search(r'"ticket_info":\{((?:[^{}]|\{[^{}]*\}){0,500}?)\}', after)
        avail = re.search(r'"registration_availability":"([^"]+)"', after)
        spots = re.search(r'"spots_remaining":(\d+)', tick.group(1)) if tick else None
        parts.append({
            'start_utc': s.group(1),
            'name': unescape_js(names[-1].group(1)) if names else None,
            'timezone': head.group(1) if head else None,
            'end_utc': end.group(1) if end else None,
            'city': field(geo.group(1), 'city') if geo else None,
            'country': field(geo.group(1), 'country') if geo else None,
            'is_free': flag(tick.group(1), 'is_free') if tick else None,
            'require_approval': flag(tick.group(1), 'require_approval') if tick else None,
            'registration': avail.group(1) if avail else None,
            'spots_remaining': int(spots.group(1)) if spots else None,
        })
    merged = []
    for p in parts:
        same = [m for m in merged if m['start_utc'] == p['start_utc']]
        if same and (p['name'] is None or same[0]['name'] is None or p['name'] == same[0]['name']):
            for k, v in p.items():
                if same[0].get(k) in (None, '') and v not in (None, ''):
                    same[0][k] = v
        else:
            merged.append(dict(p))
    for e in merged:
        e['start'] = local_date(e.pop('start_utc'), e['timezone'] or 'UTC')
        e['end'] = local_date(e.pop('end_utc'), e['timezone'] or 'UTC') if e['end_utc'] else None
    return merged


def read_luma(raw, row):
    events = luma_events(raw)
    key = row['name'].lower()[:14]
    named = [e for e in events if e['name'] and key in e['name'].lower()]
    if not named:
        return (events[0] if len(events) == 1 else None), events
    return named[0], events


def moment(raw, key):
    """A start or end from a page's structured data: an ISO string with its offset, or Eventbrite's
    object with a "local" time."""
    m = re.search(r'"' + key + r'"\s*:\s*(\{[^{}]*\}|"[^"]*")', raw)
    if not m:
        return None
    v = m.group(1)
    if v.startswith('{'):
        loc = re.search(r'"local"\s*:\s*"(\d{4}-\d{2}-\d{2})', v)
        return loc.group(1) if loc else None
    return v.strip('"')[:10]


def read_structured(raw):
    """What a page's structured data says: name, dates and place (Eventbrite, Meetup and others)."""
    out = {'name': None, 'start': moment(raw, 'startDate'), 'end': moment(raw, 'endDate')}
    if out['start'] is None:  # Swoogo registration pages name the fields in words
        m = re.search(r'"Event Start Date"\s*:\s*"(\d{4}-\d{2}-\d{2})', raw)
        n = re.search(r'"Event End Date"\s*:\s*"(\d{4}-\d{2}-\d{2})', raw)
        out['start'], out['end'] = (m.group(1), n.group(1)) if m else (None, None)
    m = re.search(r'"startDate"', raw)
    if m:
        names = re.findall(r'"name"\s*:\s*"((?:[^"\\]|\\.)*)"', raw[max(0, m.start() - 800):m.start()])
        out['name'] = unescape_js(names[-1]) if names else None
    loc = re.search(r'"location"\s*:\s*\{(.{0,800}?)\}', raw, re.S)
    if loc:
        venue = re.search(r'"name"\s*:\s*"([^"]*)"', loc.group(1))
        city = re.search(r'"addressLocality"\s*:\s*"([^"]*)"', loc.group(1))
        out['venue'] = venue.group(1) if venue else None
        out['city'] = city.group(1) if city else None
    free = re.search(r'"isFree"\s*:\s*(true|false)', raw)
    out['is_free'] = free.group(1) == 'true' if free else None
    return out


def month_word(month):
    name = MONTHS[month - 1]
    return name[:3] + ('(?:t|tember)?' if name == 'september' else f'(?:{name[3:]})?')


def written_date(text, start, end=None):
    """Whether a page writes out this date: ISO, US numeric, "April 5 - 8, 2027", "5 – 8 April 2027".
    A day and month without a year count only when the year stands within the same phrase."""
    y, m, d = int(start[:4]), int(start[5:7]), int(start[8:10])
    mon = month_word(m)
    if re.search(re.escape(start), text):
        return 'ISO date'
    if re.search(rf'\b{m}/0?{d}/{y}\b', text):
        return 'numeric date'
    year_near = lambda a, b: re.search(str(y), text[a:b]) is not None   # noqa: E731
    ordinal = '(?:st|nd|rd|th)?'
    for mm in re.finditer(rf'\b{mon}\.?,?\s+{d}{ordinal}\b(?!\d)', text, re.I):
        after = text[mm.end():mm.end() + 70]
        if end and end != start:
            ed, em = int(end[8:10]), int(end[5:7])
            if re.match(rf'{DASH}{ed}{ordinal}\b', after, re.I) or re.match(rf'{DASH}{month_word(em)}\.?,?\s+{ed}{ordinal}\b', after, re.I):
                if year_near(mm.end(), mm.end() + 70) or year_near(max(0, mm.start() - 25), mm.start()):
                    return text[max(0, mm.start() - 6): mm.end() + 30].strip()
        elif year_near(mm.end(), mm.end() + 70) or year_near(max(0, mm.start() - 25), mm.start()):
            return text[max(0, mm.start() - 6): mm.end() + 30].strip()
    if end and end != start and int(end[5:7]) != m:
        other = month_word(int(end[5:7]))
        m2 = re.search(rf'\b{d}{ordinal}\s+{mon}\.?,?{DASH}\d{{1,2}}{ordinal}\s+{other}\.?,?\s+{y}\b', text, re.I)
        if m2:
            return text[max(0, m2.start() - 6): m2.end() + 4].strip()
    for mm in re.finditer(rf'\b{d}(?:st|nd|rd|th)?(?:{DASH}\d{{1,2}}(?:st|nd|rd|th)?)?\s+{mon}\.?,?\s+{y}\b', text, re.I):
        return text[max(0, mm.start() - 6): mm.end() + 4].strip()
    return None


def same_days(listed_start, listed_end, page_start, page_end):
    if listed_start != page_start:
        return False
    listed_end = listed_end or listed_start
    page_end = page_end or page_start
    return listed_end == page_end


def same_city(listed, page_city):
    return not listed or not page_city or listed.lower()[:8] == page_city.lower()[:8]


def passed_deadline(row, today):
    """The note for a deadline behind us. It is also given when the page could not be read."""
    if row.get('deadline') and row['deadline'] < today:
        return [f"deadline {row['deadline']} has passed; look for the price now and the next deadline on the page"]
    return []


def compare(row, page, evidence, today):
    """The row against what its page says now: a status and the reasons for it."""
    issues = []
    if (row.get('end_date') or row['start_date']) < today:
        return 'ENDED', ['ended ' + (row.get('end_date') or row['start_date'])]
    issues += passed_deadline(row, today)
    if page.get('start'):
        if not same_days(row['start_date'], row.get('end_date'), page['start'], page.get('end')):
            issues.append(f"listed {row['start_date']}" + (f" to {row['end_date']}" if row.get('end_date') else '')
                          + f", page says {page['start']}" + (f" to {page['end']}" if page.get('end') else ''))
    elif not evidence:
        # No structured data and no written date: the page may have changed, or may only render in a browser.
        issues.append('date not found on the page; read it by hand')
    if not same_city(row.get('city'), page.get('city')):
        issues.append(f"listed city {row.get('city')}, page says {page.get('city')}")
    if any(i.startswith('listed ') and 'page says' in i for i in issues):
        return 'CHANGED', issues
    cost = row.get('cost')
    if cost == 'free' and (page.get('is_free') is False or page.get('require_approval') is True):
        issues.append('listed free, but the page now shows a paid ticket or approval')
    if cost == 'paid' and page.get('is_free') is True and page.get('require_approval') is not True:
        issues.append('listed paid, but the page now shows free entry')
    if cost == 'invite' and page.get('require_approval') is False:
        issues.append('listed invite, but the page no longer asks for approval')
    if page.get('registration') and page['registration'] != 'open':
        issues.append(f"registration is {page['registration']}")
    return ('WARN' if issues else 'OK'), issues


def check(row, today):
    platform = platform_of(row['url'])
    code, final, raw = fetch_page(row['url'])
    out = {'name': row['name'], 'url': row['url'], 'start_date': row['start_date'], 'end_date': row.get('end_date'),
           'platform': platform, 'http': code, 'final_url': final}
    if code != '200' or len(raw) < 500:
        out.update(status='UNREADABLE', issues=[f'HTTP {code}' + ('; read it in a browser' if code != '000' else '; the page did not answer')]
                   + passed_deadline(row, today))
        return out
    text = re.sub(r'\s+', ' ', html.unescape(re.sub(r'(?s)<[^>]+>', ' ',
                re.sub(r'(?is)<(script|style|noscript)[^>]*>.*?</1>', ' ', raw))))
    if platform == 'luma':
        page, events = read_luma(raw, row)
        out['page_events'] = len(events)
        if page is None:
            out.update(status='UNREADABLE', issues=['the page does not carry this event any more; check whether it was cancelled or moved'])
            return out
    else:
        page = read_structured(raw)
    evidence = None
    if platform != 'luma' and page.get('start') is None:
        evidence = written_date(text, row['start_date'], row.get('end_date'))
    out['page'] = {k: v for k, v in page.items() if k in ('name', 'start', 'end', 'city', 'is_free', 'require_approval', 'registration', 'spots_remaining')}
    out['evidence'] = evidence
    out['status'], out['issues'] = compare(row, page, evidence, today)
    return out


def run(rows, today):
    with ThreadPoolExecutor(max_workers=6) as pool:
        return list(pool.map(lambda r: check(r, today), rows))


def print_report(results, today):
    print(f'{len(results)} events re-read on {today}')
    order = ['CHANGED', 'ENDED', 'UNREADABLE', 'WARN', 'OK']
    width = max(len(r['name']) for r in results)
    for status in order:
        for r in results:
            if r['status'] != status:
                continue
            line = f"  {status:<9}  {r['start_date']}  {r['name']:<{width}}"
            if r['issues']:
                line += '  ·  ' + '; '.join(r['issues'])
            if r.get('page', {}).get('registration') and r['status'] == 'OK':
                line += f"  (registration {r['page']['registration']})"
            print(line)
    counts = {s: sum(1 for r in results if r['status'] == s) for s in order}
    print('  ' + ', '.join(f'{s.lower()} {n}' for s, n in counts.items()))


def print_candidates(rows, today):
    good = 0
    for r in rows:
        res = check(r, today)
        page = res.get('page') or {}
        ok = res['status'] == 'OK'
        good += ok
        shown = lambda v: v or '—'   # noqa: E731
        print(f"  {'OK' if ok else '!!'}  {shown(r.get('start_date'))}  {shown(page.get('start'))} → {shown(page.get('end'))}"
              f"  {shown(page.get('city')):<16} free={page.get('is_free')} approval={page.get('require_approval')}"
              f"  {r['name'][:60]}" + (f"  ·  {'; '.join(res['issues'])}" if res['issues'] else ''))
    print(f'{good} of {len(rows)} candidates match their page')


def main():
    args = sys.argv[1:]
    if '-h' in args or '--help' in args:
        print(__doc__.strip())
        return
    today = date.today().isoformat()
    if '--today' in args:
        today = args[args.index('--today') + 1]
        args.remove('--today'); args.remove(today)
    if '--candidates' in args:
        path = args[args.index('--candidates') + 1]
        rows = json.load(open(path))
        rows = rows if isinstance(rows, list) else rows.get('events', [])
        print(f'{len(rows)} candidates checked on {today}')
        print_candidates(rows, today)
        return
    out = None
    if '--json' in args:
        out = args[args.index('--json') + 1]
        args.remove('--json'); args.remove(out)
    if args:
        sys.exit('unknown arguments: ' + ' '.join(args))
    rows = json.load(open(ROOT / EVENTS))
    results = run(rows, today)
    print_report(results, today)
    if out:
        json.dump({'today': today, 'events': results}, open(out, 'w'), indent=1, ensure_ascii=False)


if __name__ == '__main__':
    main()
