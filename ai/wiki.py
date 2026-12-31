# 위키백과 TFRecord에서 짧고 깔끔한 문장만 뽑는다. 사용: python -I wiki.py 출력.txt 입력1 입력2 ...
import sys, struct, re

def records(path):
    with open(path, 'rb') as f:
        while True:
            h = f.read(12)
            if len(h) < 12: return
            n = struct.unpack('<Q', h[:8])[0]
            data = f.read(n); f.read(4)
            yield data

def varint(b, i):
    r = s = 0
    while True:
        c = b[i]; i += 1; r |= (c & 0x7f) << s; s += 7
        if c < 0x80: return r, i

def fields(b):
    i = 0
    while i < len(b):
        k, i = varint(b, i); t = k & 7
        if t == 2:
            n, i = varint(b, i); yield k >> 3, b[i:i + n]; i += n
        elif t == 0: _, i = varint(b, i)
        elif t == 5: i += 4
        elif t == 1: i += 8
        else: return

def text_of(rec):
    for f, feats in fields(rec):
        if f != 1: continue
        for g, entry in fields(feats):
            key = val = None
            for h, x in fields(entry):
                if h == 1: key = x
                elif h == 2: val = x
            if key == b'text' and val is not None:
                for kind, bl in fields(val):
                    if kind == 1:
                        for v, s in fields(bl):
                            if v == 1: return s.decode('utf-8', 'ignore')
    return ''

GOOD = re.compile(r'^[가-힣0-9 ,.%\-~·]+$')
out = open(sys.argv[1], 'w')
seen = set(); n = 0
for p in sys.argv[2:]:
    for rec in records(p):
        for line in text_of(rec).split('\n'):
            for s in re.split(r'(?<=다\.)\s+', line.strip()):
                if not (8 <= len(s) <= 60) or not s.endswith('다.') or not GOOD.match(s): continue
                if s.count(',') > 1 or re.search(r'\d{5,}', s) or s in seen: continue
                hangul = sum('가' <= c <= '힣' for c in s)
                if hangul < 0.75 * len(s.replace(' ', '')): continue
                seen.add(s); out.write(s + '\n'); n += 1
print(n)
