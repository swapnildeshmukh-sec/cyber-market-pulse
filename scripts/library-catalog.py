"""Build data-src/library.json from the first page of each PDF in the report library.

Only bibliographic metadata is read (title, publication date, document ID,
document type, analysts, research topics). No body text is copied, and the
PDFs themselves are never placed in the app.

Usage: python3 scripts/library-catalog.py [library_dir] [output.json]
Requires poppler's `pdftotext` (brew install poppler).
"""
import collections
import json
import re
import subprocess
import sys
from pathlib import Path

LIB = Path(sys.argv[1]) if len(sys.argv) > 1 else Path('..')
OUT = Path(sys.argv[2]) if len(sys.argv) > 2 else Path('data-src/library.json')

MONTHS = {m: i for i, m in enumerate(
    ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'], 1)}
META = re.compile(r'(\d{1,2} [A-Z][a-z]+ \d{4})\s*-\s*ID (G\d+)\s*-\s*(\d+) min read')
DOC_URL = re.compile(r'gartner\.com/document-reader/document/(\d+)')
STAMP = re.compile(r'^\d+/\d+/\d+, \d+:\d+ [AP]M\s+(.*)$')
# Licence lines name the licencee; any line carrying an e-mail address is dropped unread.
EMAIL = re.compile(r'[\w.+-]+@[\w-]+(?:\.[\w-]+)+')
SKIP = ('Licensed for Distribution', 'Gartner Reprint', 'document-reader/document/')
# Gartner-internal labels that say nothing about the subject matter.
GENERIC_TOPICS = {
    'delivery of functional responsibilities', 'technologies and markets', 'strategy, risks and opportunities',
}
KINDS = [
    ('Magic Quadrant for ', 'Magic Quadrant'),
    ('Critical Capabilities for ', 'Critical Capabilities'),
    ('Market Guide for ', 'Market Guide'),
    ('Hype Cycle for ', 'Hype Cycle'),
    ('Innovation Insight: ', 'Innovation Insight'),
    ('Innovation Insight for ', 'Innovation Insight'),
    ('Emerging Tech: ', 'Emerging Tech'),
    ('Emerging Tech ', 'Emerging Tech'),
    ('Reference Architecture Brief: ', 'Reference Architecture Brief'),
    ('Tool: ', 'Tool'),
    ('Toolkit: ', 'Toolkit'),
    ('Voice of the Customer for ', 'Voice of the Customer'),
    ('Cybersecurity Threat: ', 'Cybersecurity Threat'),
    ('Cybersecurity Trend: ', 'Cybersecurity Trend'),
    ('Pivotal Moment: ', 'Pivotal Moment'),
    ('Journey Guide ', 'Journey Guide'),
    ('Top Strategic Technology Trends', 'Strategic Technology Trends'),
    ('Consult the Board: ', 'Consult the Board'),
]


def clean(s):
    return re.sub(r'\s+', ' ', s.replace('\u200b', '')).strip()


def doc_kind(title, label):
    for prefix, kind in KINDS:
        if title.startswith(prefix) or prefix in title[:45]:
            return kind
    return label if label == 'AI Reality Check' else 'Research'


def analysts(line):
    """'By A, B, and 2 more' -> ['A', 'B', '+2 more']"""
    s = re.sub(r'^By:?\s*', '', line.strip())
    extra = re.search(r'\band (\d+) more\b', s)
    s = re.sub(r',?\s*and \d+ more\.?$', '', s).strip(' .')
    names = [clean(n) for n in re.split(r',| and ', s) if clean(n)]
    if extra:
        names.append(f"+{extra.group(1)} more")
    return names


def parse(text):
    lines = [clean(l) for l in text.split('\n')]
    lines = [l for l in lines if l and not EMAIL.search(l) and not any(s in l for s in SKIP)]
    stamp = STAMP.match(lines[0]) if lines else None
    if stamp:
        lines[0] = stamp.group(1)
    meta_at = next((n for n, l in enumerate(lines[:20]) if META.search(l)), None)
    if meta_at is None:
        return None
    meta = META.search(lines[meta_at])
    label = re.sub(r'\s+(New|Archived)$', '', lines[1]).strip() if stamp and len(lines) > 1 else ''

    if stamp:
        title = lines[0]
        # "<cluster> / <document title>" on its own line; absent when the document has no cluster.
        cluster = lines[2] if len(lines) > 2 and ' / ' in lines[2] else ''
        topics = [cluster.split(' / ')[0]] if cluster else []
    else:
        title = ' '.join(lines[:meta_at])
        topics = []
        # The initiatives line wraps; it ends at the first blank line.
        block = re.search(r'Initiatives:(.*?)(?:\n\s*\n)', text, re.S)
        topics = []
        if block:
            joined = re.sub(r'\s*\n\s*', ' ', block.group(1).replace('\u200b', ''))
            topics = [clean(t).rstrip(';') for t in joined.split(';') if clean(t)]
    by = next((l for l in lines[meta_at + 1:meta_at + 3] if re.match(r'^By:?\s+\S', l)), None)
    url = DOC_URL.search(text)

    day, month, year = meta.group(1).split()
    return {
        'title': title,
        'published': f'{year}-{MONTHS[month]:02d}-{int(day):02d}',
        'doc_kind': doc_kind(title, label),
        'analysts': analysts(by) if by else [],
        'topics': [t.lower() for t in topics if t.lower() not in GENERIC_TOPICS],
        'gartner_id': meta.group(2),
        'minutes': int(meta.group(3)),
        'url': f'https://www.gartner.com/document-reader/document/{url.group(1)}' if url else None,
    }


rows, skipped, unparsed = [], [], []
for pdf in sorted(LIB.glob('*.pdf')):
    text = subprocess.run(['pdftotext', '-l', '1', '-layout', str(pdf), '-'], capture_output=True, text=True).stdout
    if 'gartner.com' not in text and 'Gartner' not in text:
        skipped.append(pdf.name)
        continue
    row = parse(text)
    if row is None or len(row['title']) < 8:
        unparsed.append(pdf.name)
        continue
    row['file'] = pdf.name
    rows.append(row)

titles = [r['title'].lower() for r in rows]
dups = sorted({t for t in titles if titles.count(t) > 1})
rows.sort(key=lambda r: (r['published'], r['title']), reverse=True)
OUT.write_text(json.dumps(rows, indent=1, ensure_ascii=False) + '\n')

print(len(rows), 'documents cataloged')
print('  kinds:', dict(collections.Counter(r['doc_kind'] for r in rows)))
print('  with analysts:', sum(1 for r in rows if r['analysts']), '| with a topic:', sum(1 for r in rows if r['topics']),
      '| with a link:', sum(1 for r in rows if r['url']))
print('  months:', dict(sorted(collections.Counter(r['published'][:7] for r in rows).items())))
if skipped:
    print('  not Gartner documents, skipped:', skipped)
if unparsed:
    print('  UNPARSED (fix by hand):', unparsed)
if dups:
    print('  duplicate titles:', dups)
