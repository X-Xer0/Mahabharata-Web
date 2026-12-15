#!/usr/bin/env python3
"""Build data/gita.js from the MIT-licensed deepakrakshit/bhagavad-gita-dataset
(pinned commit 414ab5fb816a9f7bfb550c5480e41cfe47f1857e), cross-checked
(letter-sequence) against vedicscriptures/bhagavad-gita-data (QA only;
no text copied from the GPL dataset). Sanskrit is the traditional
public-domain text. Explanations are dropped; translations kept verbatim
from the MIT dataset."""
import json, glob, re, sys
import sys
SRC = sys.argv[1] if len(sys.argv) > 1 else 'gita-dataset'  # deepakrakshit/bhagavad-gita-dataset clone dir
# Outputs are written to ./data/gita.js and (in the author's tree) mahabharata_reader/data/gita.js
# Per-chapter verse counts are taken from the dataset itself (its division
# totals 700; splitting conventions differ slightly from some printed editions).
def clean_sa(s):
    s = s.replace('\r\n','\n').strip()
    s = re.sub(r'\s*॥\s*[०-९0-9]+\s*॥\s*$', '', s)
    s = s.replace('|', '।')
    s = re.sub(r'[ \t]+', ' ', s)
    s = re.sub(r'\n+', '\n', s).strip()
    return s
def clean_tr(s):
    s = (s or '').strip()
    s = re.sub(r'\s*\|\|[^|]*\|\|\s*$', '', s)
    s = s.replace('|', '·')
    return re.sub(r'\s+', ' ', s).strip()
chapters = []
by_chapter = {}
for f in glob.glob(SRC + '/chapter_*.json'):
    d = json.load(open(f, encoding='utf-8'))
    by_chapter[d['chapter_number']] = d
assert sorted(by_chapter) == list(range(1, 19)), sorted(by_chapter)
for ci in range(1, 19):
    d = by_chapter[ci]
    assert len(d['verses']) == d['total_verses'], (ci, len(d['verses']), d['total_verses'])
    assert [v['verse_number'] for v in d['verses']] == list(range(1, len(d['verses']) + 1)), ci
    verses = []
    for v in d['verses']:
        verses.append({
            'n': v['verse_number'],
            'sp': v.get('speaker',''),
            'sa': clean_sa(v['sanskrit']['devanagari']),
            'tr': clean_tr(v['sanskrit']['iast']),
            'en': re.sub(r'\s+', ' ', v['english']['translation']).strip(),
            'hi': re.sub(r'\s+', ' ', v['hindi']['translation']).strip(),
        })
    chapters.append({'n': ci, 'title': d['chapter_title'], 'verses': verses})
out = {'source': 'Sanskrit: traditional public-domain text. Dataset: deepakrakshit/bhagavad-gita-dataset (MIT, commit 414ab5f). Cross-checked against vedicscriptures/bhagavad-gita-data (QA comparison only).',
       'chapters': chapters}
body = json.dumps(out, ensure_ascii=False, separators=(',', ':'))
header = ('// Bhagavad Gita — Sanskrit (Devanagari + IAST) with English and Hindi translations.\n'
          '// Sanskrit: traditional public-domain text. Dataset: deepakrakshit/bhagavad-gita-dataset\n'
          '// (MIT License, commit 414ab5fb816a9f7bfb550c5480e41cfe47f1857e); see NOTICE in repo root.\n'
          'window.MB_GITA = ')
import os
dest = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'data', 'gita.js')
for dest in [dest]:
    open(dest, 'w', encoding='utf-8').write(header + body + ';\n')
    print('wrote', dest, len(body.encode('utf-8')), 'bytes')
print('chapters', len(chapters), 'verses', sum(len(c['verses']) for c in chapters))
