# gate.py 가 부르는 모델 실행기: 한 줄에 답 하나 읽고, 다듬은 것을 한 줄씩 쓴다
# 사용: python3 -I run_pt.py run/last.pt run/wl.json < 입력
import sys, os, json
import torch
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
from model import Polish, encode, decode, BOS, EOS

torch.set_num_threads(1)
ck = torch.load(sys.argv[1], map_location='cpu')
model = Polish(**ck['cfg']) if ck.get('cfg') else Polish()
model.load_state_dict(ck['model']); model.eval()
WLT = torch.tensor(json.load(open(sys.argv[2])))
MAXLEN = 78


@torch.no_grad()
def greedy(s):  # train.py 의 greedy 와 같게
    src = torch.tensor([encode(s)[:MAXLEN]])
    allowed = torch.unique(torch.cat([src.flatten(), WLT, torch.tensor([EOS])]))
    mem, mm = model.encode(src)
    out = [BOS]
    for _ in range(min(MAXLEN, src.shape[1] * 2 + 12)):
        nxt = allowed[model.logits(model.decode(torch.tensor([out]), mem, mm)[:, -1], allowed).argmax(-1)].item()
        if nxt == EOS: break
        out.append(nxt)
    return decode(out[1:])


for line in sys.stdin:
    print(greedy(line.rstrip('\n')), flush=True)
