# 내보낸 JSONL → 학습 짝(train.py, gen.py 와 같은 "대충\t다듬은" TSV). 같은 짝은 하나만, PII 다시 거른다
# 사용: python3 -I merge.py 결과폴더 내보낸.jsonl [더.jsonl ...]
#   결과폴더/pairs.tsv      학습에 더할 짝
#   결과폴더/held.tsv       고정 시험용 (짝마다 해시로 나눠서 달이 바뀌어도 같은 쪽에 남는다)
#   결과폴더/criteria.txt   평가요소 답 (라벨은 사람이 단다: "? | 문장")
import sys, os, json, hashlib
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from pii import risky, MASK

# 가린 자리는 지어낸 말로 채운다. 대충/다듬은 쪽 수가 다르면 버린다
FILL = {'[이름]': '민수', '[학교]': '한빛고', '[번호]': '12', '[언급]': '민수'}


def fill(s):
    for k, v in FILL.items(): s = s.replace(k, v)
    return s


def pair(x):
    """믿을 만한 정답만: 고쳐 씀(사람이 고친 것) > 다듬은 대로(사람이 받아들인 것). 내가 쓴 대로는 버린다"""
    rough = x.get('rough', '').strip()
    tgt = {'edit': x.get('final', ''), 'ai': x.get('ai', '')}.get(x.get('choice'), '').strip()
    if not rough or not tgt or '\t' in rough + tgt or '\n' in rough + tgt: return None
    if len(rough) > 78 or len(tgt) > 78: return None  # train.py MAXLEN
    if sorted(MASK.findall(rough)) != sorted(MASK.findall(tgt)): return None
    if any(m not in FILL for m in MASK.findall(rough)): return None  # 전화·메일·주소·링크가 든 짝
    r, t = fill(rough), fill(tgt)
    if risky(r) or risky(t): return None
    return r, t


def main():
    out, srcs = sys.argv[1], sys.argv[2:]
    os.makedirs(out, exist_ok=True)
    seen, pairs, held, crit = set(), [], [], set()
    n = {'읽음': 0, '버림': 0, '겹침': 0}
    for src in srcs:
        for line in open(src, encoding='utf-8'):
            if not line.strip(): continue
            n['읽음'] += 1
            try: x = json.loads(line)
            except ValueError: n['버림'] += 1; continue
            if x.get('kind') == 'criteria':
                a = x.get('answer', '').strip()
                if a and not x.get('dismissed') and not risky(a) and not MASK.search(a): crit.add(a)
                continue
            p = x.get('kind') == 'polish' and pair(x)
            if not p: n['버림'] += 1; continue
            if p in seen: n['겹침'] += 1; continue
            seen.add(p)
            (held if int(hashlib.sha256(p[0].encode()).hexdigest(), 16) % 10 == 0 else pairs).append(p)
    with open(os.path.join(out, 'pairs.tsv'), 'w', encoding='utf-8') as f:
        for r, t in pairs: f.write(f'{r}\t{t}\n')
    with open(os.path.join(out, 'held.tsv'), 'w', encoding='utf-8') as f:
        for r, t in held: f.write(f'{r}\t{t}\n')
    with open(os.path.join(out, 'criteria.txt'), 'w', encoding='utf-8') as f:
        f.write('# 라벨을 달고 ai/criteria/data/train.txt 로 옮긴다 (held.txt 는 건드리지 않는다)\n')
        for a in sorted(crit): f.write(f'? | {a}\n')
    print(f"읽음 {n['읽음']} 학습 {len(pairs)} 시험 {len(held)} 평가요소 {len(crit)} 버림 {n['버림']} 겹침 {n['겹침']}")


if __name__ == '__main__': main()
