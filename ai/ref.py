# 시험용 정답: python -I ref.py 모델.pt wl.json 입력.txt  → 줄마다 {"in","out"} (float32, 자르지 않은 모델)
import sys, os, json
import torch
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from model import Polish, encode, decode, EOS
torch.set_num_threads(1)
ck = torch.load(sys.argv[1], map_location='cpu')
m = Polish(**ck['cfg']); m.load_state_dict(ck['model']); m.eval()
WLT = torch.tensor(sorted(json.load(open(sys.argv[2]))))
MAXLEN = 78
@torch.no_grad()
def greedy(s):
    src = torch.tensor([encode(s)[:MAXLEN]])
    allowed = torch.unique(torch.cat([src.flatten(), WLT, torch.tensor([EOS])]))
    allowed = allowed[(allowed > 3) | (allowed == EOS)]
    mem, mm = m.encode(src)
    out = [1]
    for _ in range(min(MAXLEN - 1, src.shape[1] * 2 + 12)):
        hid = m.decode(torch.tensor([out]), mem, mm)[:, -1]
        nxt = allowed[m.logits(hid, allowed).argmax(-1)].item()
        if nxt == EOS: return decode(out[1:]).strip()
        out.append(nxt)
    return ''
for line in open(sys.argv[3]):
    s = line.rstrip('\n').split('\t')[0]
    if s: print(json.dumps({'in': s, 'out': greedy(s)}, ensure_ascii=False), flush=True)
