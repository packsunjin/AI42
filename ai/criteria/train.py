# 작은 모델: 글자 1~3그램 해시 + 규칙 결과 -> 항목별 로지스틱 회귀. CPU, 스레드 2개.
# 실행: node ai/criteria/dump.mjs > /tmp/rules.json && python3 ai/criteria/train.py /tmp/rules.json [--rules-off] [--only gen] [--save]
# 지금 내보내는 것: --rules-off --only gen (누가 써도 같은 문장만 모델이, 항목은 규칙이 본다)
import os
os.environ.setdefault("OMP_NUM_THREADS", "2"); os.environ.setdefault("OPENBLAS_NUM_THREADS", "2")
import json, sys
import numpy as np

LABELS = ["inq", "att", "car", "team", "care", "duty", "lead", "gen"]
D = 4096  # 해시 칸 수
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "..", "public", "ai", "criteria-model.json")
use_rules = "--rules-off" not in sys.argv
ALL = LABELS
if "--only" in sys.argv: LABELS = [sys.argv[sys.argv.index("--only") + 1]]
rules = json.load(open(sys.argv[1], encoding="utf8"))

def h(s):  # FNV-1a, lib/criteriaModel.ts 와 같아야 한다
    x = 0x811C9DC5
    for c in s:
        x ^= ord(c); x = (x * 0x01000193) & 0xFFFFFFFF
    return x % D

def feats(t):
    t = " " + t.strip() + " "
    v = np.zeros(D + len(ALL), np.float32)
    for n in (1, 2, 3):
        for i in range(len(t) - n + 1):
            v[h(t[i:i + n])] = 1.0
    v[:D] /= max(1.0, np.sqrt(v[:D].sum()))
    if use_rules:
        for r in rules.get(t.strip(), []): v[D + ALL.index(r)] = 1.0
    return v

def read(name):
    X, Y = [], []
    for l in open(os.path.join(HERE, "data", name + ".txt"), encoding="utf8"):
        if " | " not in l or l.startswith("#"): continue
        a, t = l.split(" | ", 1)
        X.append(feats(t)); Y.append([1.0 if L in a.split() else 0.0 for L in LABELS])
    return np.array(X), np.array(Y, np.float32)

def fit(X, Y, lr=0.5, l2=1e-3, ep=400):
    W = np.zeros((X.shape[1], Y.shape[1]), np.float32); b = np.zeros(Y.shape[1], np.float32)
    for _ in range(ep):
        P = 1 / (1 + np.exp(-(X @ W + b)))
        G = P - Y
        W -= lr * (X.T @ G / len(X) + l2 * W); b -= lr * G.mean(0)
    return W, b

def prf(P, Y):
    tp = (P * Y).sum(); fp = (P * (1 - Y)).sum(); fn = ((1 - P) * Y).sum()
    p = tp / max(1, tp + fp); r = tp / max(1, tp + fn)
    return p, r, 2 * p * r / max(1e-9, p + r)

Xt, Yt = read("train"); Xh, Yh = read("held")
# 문턱은 학습 문장 안에서 5겹 교차로 고른다 (평가 문장은 보지 않는다)
idx = np.random.default_rng(0).permutation(len(Xt)); folds = np.array_split(idx, 5)
oof = np.zeros_like(Yt)
for f in folds:
    m = np.setdiff1d(idx, f); W, b = fit(Xt[m], Yt[m]); oof[f] = 1 / (1 + np.exp(-(Xt[f] @ W + b)))
th = max(np.arange(0.2, 0.7, 0.05), key=lambda t: prf((oof > t).astype(float), Yt)[2])
W, b = fit(Xt, Yt)
Ph = ((1 / (1 + np.exp(-(Xh @ W + b)))) > th).astype(float)
print(f"threshold {th:.2f}")
for i, L in enumerate(LABELS):
    p, r, f = prf(Ph[:, i], Yh[:, i]); print(f"  {L:6} P {p:.2f}  R {r:.2f}  F {f:.2f}")
p, r, f = prf(Ph, Yh); print(f"  micro  P {p:.2f}  R {r:.2f}  F {f:.2f}  (held)")
if "--save" in sys.argv:
    s = float(np.abs(W).max() / 127) or 1.0
    q = np.round(W / s).astype(int)  # 8비트로 줄인다
    json.dump({"labels": LABELS, "dim": D, "rules": use_rules, "th": round(float(th), 3), "scale": s,
               "b": [round(float(x), 4) for x in b], "w": q.T.flatten().tolist()}, open(OUT, "w"), separators=(",", ":"))
    print("saved", OUT, os.path.getsize(OUT), "bytes")
