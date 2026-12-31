# 학습: python -I train.py 짝.tsv 결과폴더 [걸음 수] — 결과폴더에 last.pt 가 있으면 거기서 이어서 한다
# 답에 없는 글자는 "더해도 되는 글자"(조사·말끝 같은 것) 안에서만 고르게 하고 배운다. 쓸 때도 똑같이 막는다.
import sys, os, time, math, random, json, gc
from array import array
from collections import Counter
import torch
import torch.nn.functional as F
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from model import Polish, encode, decode, PAD, BOS, EOS, V

torch.set_num_threads(int(os.environ.get('THREADS', '4')))
data_path, out = sys.argv[1], sys.argv[2]
TOTAL = int(sys.argv[3]) if len(sys.argv) > 3 else 3600
STOP = int(os.environ.get('STOP', '0'))  # 이만큼 하고 저장한 뒤 나간다 (메모리를 비우려고). 이어서는 run.sh 가 한다
os.makedirs(out, exist_ok=True)
resume = os.path.join(out, 'last.pt') if os.path.exists(os.path.join(out, 'last.pt')) else ''
random.seed(0); torch.manual_seed(0)
MAXLEN = 78

pairs = []
for line in open(data_path):
    p = line.rstrip('\n').split('\t')
    if len(p) == 2: pairs.append((array('H', encode(p[0])), array('H', encode(p[1]))))  # 글자 하나에 2바이트
added = Counter()
for r, t in pairs:
    added.update(set(t) - set(r))
wl_path = os.path.join(out, 'wl.json')
if os.path.exists(wl_path):
    WL = set(json.load(open(wl_path)))
else:
    WL = {i for i, n in added.items() if n >= max(40, len(pairs) // 40000) and i > 3}
    json.dump(sorted(WL), open(wl_path, 'w'))
keep = [(r, t) for r, t in pairs if len(r) <= MAXLEN and len(t) < MAXLEN and set(t) <= set(r) | WL and 3 not in t]
print(f'짝 {len(pairs)} → 쓸 것 {len(keep)}, 더해도 되는 글자 {len(WL)}', flush=True)
del pairs, added; gc.collect()
random.shuffle(keep)
test, train = keep[:2000], keep[2000:]
WLT = torch.tensor(sorted(WL))

def batches(data, tokens=14000):
    idx = list(range(len(data)))
    while True:
        random.shuffle(idx)
        for c in range(0, len(idx), 50000):
            chunk = sorted(idx[c:c + 50000], key=lambda i: len(data[i][0]) + len(data[i][1]))
            bs, cur, mx = [], [], 0
            for i in chunk:
                L = max(len(data[i][0]), len(data[i][1]) + 1)
                if cur and max(mx, L) * (len(cur) + 1) > tokens:
                    bs.append(cur); cur, mx = [], 0
                cur.append(i); mx = max(mx, L)
            if cur: bs.append(cur)
            random.shuffle(bs)
            for b in bs: yield [data[i] for i in b]

def pad(seqs, extra=0):
    L = max(len(s) for s in seqs) + extra
    return torch.tensor([list(s) + [PAD] * (L - len(s)) for s in seqs])

def step_loss(model, batch):
    src = pad([r for r, t in batch])
    tin = pad([[BOS] + list(t) for r, t in batch])
    tout = pad([list(t) + [EOS] for r, t in batch])
    cand = torch.unique(torch.cat([src.flatten(), tout.flatten(), WLT, torch.tensor([EOS])]))
    cand = cand[cand != PAD]
    pos = torch.searchsorted(cand, tout.clamp(min=1))
    allowed = torch.zeros(len(batch), len(cand), dtype=torch.bool)
    allowed[:, torch.searchsorted(cand, WLT)] = True
    allowed[:, torch.searchsorted(cand, torch.tensor([EOS]))] = True
    sp = torch.searchsorted(cand, src.clamp(min=1))
    allowed.scatter_(1, sp, True)  # 빈 칸(PAD)은 EOS 자리를 가리키는데, EOS는 원래 된다
    with torch.autocast('cpu', dtype=torch.bfloat16):
        mem, mm = model.encode(src)
        hid = model.decode(tin, mem, mm)
        lg = model.logits(hid, cand).float()
    lg = lg.masked_fill(~allowed[:, None, :], -1e4)
    loss = F.cross_entropy(lg.view(-1, lg.shape[-1]), pos.view(-1), reduction='none')
    m = (tout != PAD).view(-1).float()
    return (loss * m).sum() / m.sum()

@torch.no_grad()
def greedy(model, s, maxlen=None):
    src = torch.tensor([encode(s)[:MAXLEN]])
    allowed = torch.unique(torch.cat([src.flatten(), WLT, torch.tensor([EOS])]))
    mem, mm = model.encode(src)
    out = [BOS]
    for _ in range(maxlen or min(MAXLEN, src.shape[1] * 2 + 12)):
        hid = model.decode(torch.tensor([out]), mem, mm)[:, -1]
        nxt = allowed[model.logits(hid, allowed).argmax(-1)].item()
        if nxt == EOS: break
        out.append(nxt)
    return decode(out[1:])

model = Polish()
start_step = 0
if resume:
    ck = torch.load(resume)
    model.load_state_dict(ck['model']); start_step = ck['step']
print('매개변수', sum(p.numel() for p in model.parameters()), flush=True)
opt = torch.optim.AdamW(model.parameters(), lr=1e-3, betas=(0.9, 0.98), weight_decay=0.01)
if resume: opt.load_state_dict(ck['opt'])
print('이어서', start_step, '부터' if resume else '', flush=True)

def save():  # 컨테이너가 꺼져도 남게: 다 쓴 다음에 바꿔 넣는다
    tmp = os.path.join(out, 'last.tmp')
    torch.save({'model': model.state_dict(), 'opt': opt.state_dict(), 'step': step, 'cfg': model.cfg}, tmp)
    os.replace(tmp, os.path.join(out, 'last.pt'))
CASES = [l.rstrip('\n').split('\t') for l in open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'cases.tsv')) if '\t' in l]

def evaluate(n=300):
    model.eval()
    ok = sum(greedy(model, decode(r)) == decode(t) for r, t in test[:n])
    good = 0
    lines = []
    for c in CASES:
        got = greedy(model, c[0])
        hit = got in c[1:]
        good += hit
        lines.append(('  ' if hit else '✗ ') + c[0] + ' → ' + got + ('' if hit else '   (기대: ' + c[1] + ')'))
    model.train()
    return ok / n, good / max(1, len(CASES)), lines

t0 = time.time(); step = start_step; total = 0; seen = 0
warm, peak = 800, 1e-3
gen = batches(train)
model.train()
while step < TOTAL and not (STOP and step - start_step >= STOP):
    b = next(gen)
    frac = step / TOTAL  # 걸음으로 센다: 멈췄다 이어도 같은 곳에서
    lr = peak * min(1, (step + 1) / warm) * (0.1 + 0.9 * 0.5 * (1 + math.cos(math.pi * frac)))
    for g in opt.param_groups: g['lr'] = lr
    loss = step_loss(model, b)
    opt.zero_grad(); loss.backward()
    torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0)
    opt.step()
    step += 1; total += loss.item(); seen += len(b)
    if step % 100 == 0:
        print(f'{step} 손실 {total / 100:.4f} 배운 짝 {seen} {time.time() - t0:.0f}초 lr {lr:.2e}', flush=True); total = 0
    if step % 200 == 0: save()
    if step % 800 == 0:
        em, ce, lines = evaluate(200)
        print(f'== {step}: 시험 짝 정확 {em:.3f}, 손으로 쓴 시험 {ce:.3f}', flush=True)
        print('\n'.join(l for l in lines if l.startswith('✗')), flush=True)
save()
if step < TOTAL: sys.exit(3)  # 아직 남았다
em, ce, lines = evaluate(1000)
print(f'== 끝 {step}: 시험 짝 정확 {em:.3f}, 손으로 쓴 시험 {ce:.3f}', flush=True)
print('\n'.join(lines), flush=True)
