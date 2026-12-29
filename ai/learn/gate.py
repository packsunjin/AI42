# 새 모델을 내보내도 되는지. 옛 모델과 새 모델을 같은 고정 시험으로 잰다.
# 전체가 margin 이상 올라야 하고, 어느 갈래도 내려가면 안 된다. 아니면 exit 1.
# 사용 (다듬기): python3 -I gate.py polish "옛 명령" "새 명령" [held.tsv ...] [--margin 0.01]
#        명령은 한 줄에 답 하나를 읽고 한 줄씩 다듬은 것을 쓴다. 예: "python3 -I run_pt.py old/last.pt old/wl.json"
# 사용 (평가요소): python3 -I gate.py criteria "옛 명령" "새 명령" [--margin 0.01]
#        명령은 문장 한 줄에 라벨들(띄어 씀, 없으면 -)을 한 줄씩 쓴다. 시험: ai/criteria/data/held.txt
import sys, os, re, shlex, subprocess

AI = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')


def run(cmd, inputs):
    p = subprocess.run(shlex.split(cmd), input='\n'.join(inputs) + '\n', capture_output=True, text=True, timeout=3600)
    if p.returncode: sys.exit(f'실행 실패: {cmd}\n{p.stderr[-500:]}')
    out = p.stdout.split('\n')[:len(inputs)]
    if len(out) < len(inputs): sys.exit(f'답이 모자람: {cmd}')
    return out


def kind(rough, want):  # 다듬기 갈래
    if re.search(r'\d', rough): return '숫자'
    if re.search(r'[A-Za-z]', rough): return '영어'
    if rough.replace(' ', '') == want.replace(' ', ''): return '띄어쓰기'
    return '말끝·조사'


def polish_cases(extra):
    cases = []
    for path in [os.path.join(AI, 'cases.tsv')] + extra:
        tag = '' if path.endswith('cases.tsv') else '받은 짝 '
        for l in open(path, encoding='utf-8'):
            c = l.rstrip('\n').split('\t')
            if len(c) >= 2: cases.append((c[0], c[1:], tag + kind(c[0], c[1])))
    return cases


def polish_score(cmd, cases):
    got = run(cmd, [c[0] for c in cases])
    cat = {}
    for (r, ok, k), g in zip(cases, got):
        a = cat.setdefault(k, [0, 0]); a[0] += g in ok; a[1] += 1
    return sum(v[0] for v in cat.values()) / len(cases), {k: v[0] / v[1] for k, v in cat.items()}


def criteria_score(cmd):
    rows = []
    for l in open(os.path.join(AI, 'criteria', 'data', 'held.txt'), encoding='utf-8'):
        if ' | ' in l and not l.startswith('#'):
            a, b = l.split(' | ', 1)
            rows.append((set(a.split()) - {'-'}, b.strip()))
    got = [set(g.split()) - {'-'} for g in run(cmd, [r[1] for r in rows])]
    labels = sorted(set().union(*(r[0] for r in rows), *got))
    per, TP, FP, FN = {}, 0, 0, 0
    for L in labels:
        tp = sum(L in g and L in r[0] for g, r in zip(got, rows))
        fp = sum(L in g and L not in r[0] for g, r in zip(got, rows))
        fn = sum(L not in g and L in r[0] for g, r in zip(got, rows))
        per[L] = 2 * tp / max(1, 2 * tp + fp + fn); TP += tp; FP += fp; FN += fn
    return 2 * TP / max(1, 2 * TP + FP + FN), per


def main():
    a = sys.argv[1:]
    margin = 0.01
    if '--margin' in a:
        i = a.index('--margin'); margin = float(a[i + 1]); del a[i:i + 2]
    mode, old, new, extra = a[0], a[1], a[2], a[3:]
    if mode == 'polish':
        cases = polish_cases(extra)
        (o, oc), (n, nc) = polish_score(old, cases), polish_score(new, cases)
    else:
        (o, oc), (n, nc) = criteria_score(old), criteria_score(new)
    worse = [k for k in oc if nc.get(k, 0) < oc[k] - 1e-9]
    for k in sorted(oc): print(f'{k}\t{oc[k]:.3f} → {nc.get(k, 0):.3f}')
    print(f'전체\t{o:.3f} → {n:.3f} (올라야 할 만큼 {margin})')
    if n < o + margin or worse:
        print('통과 못 함' + (': 내려간 갈래 ' + ', '.join(worse) if worse else '')); sys.exit(1)
    print('통과')


if __name__ == '__main__': main()
