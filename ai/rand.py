# 계산이 TS와 같은지 보려고 만드는 무작위 모델 (값을 크게 해서 답이 갈리지 않게)
import sys, os, torch
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from model import Polish
torch.manual_seed(1)
m = Polish(d=64, h=4, f=128, enc=2, dec=2)
with torch.no_grad():
    for n, p in m.named_parameters():
        if n == 'emb.tok': p[:2000].normal_(0, 0.5); p[256 + 1000:256 + 1500].normal_(0, 0.5)
        elif 'n1' in n or 'n2' in n or 'n3' in n or n.startswith('n'): continue
        else: p.normal_(0, 0.3)
import os as _o
with torch.no_grad(): m.bias[2] += float(_o.environ.get('EOSB', '0'))
torch.save({'model': m.state_dict(), 'step': 0, 'cfg': m.cfg}, sys.argv[1])
