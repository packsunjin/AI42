# 학습한 모델을 브라우저용 파일 하나로: python -I export.py last.pt wl.json 결과.bin
# 큰 행렬은 줄마다 int8(+배율), 작은 것은 float32. lib/polish.ts 의 load 가 읽는다.
import sys, os, json, struct
import numpy as np
import torch
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from model import Polish, V, HANGUL0

ck = torch.load(sys.argv[1], map_location='cpu')
m = Polish(**ck['cfg'])
m.load_state_dict(ck['model'])
sd = {k: v.float() for k, v in m.state_dict().items()}
wl = json.load(open(sys.argv[2]))
tok = sd.pop('emb.tok')
rows = [i for i in range(V) if tok[i].abs().max().item() > 0]
sd['emb.rows'] = tok[rows]

blob = bytearray()
heads = []
def put(name, t):
    a = t.numpy()
    if a.ndim == 2 and a.size >= 16384 and os.environ.get('Q') != '0':  # 큰 행렬만 줄인다. 위치·자모 칸은 그대로
        s = np.abs(a).max(axis=1, keepdims=True) / 127.0
        s[s == 0] = 1e-8
        q = np.clip(np.round(a / s), -127, 127).astype(np.int8)
        while len(blob) % 4: blob.append(0)
        so = len(blob); blob.extend(s.astype('<f4').ravel().tobytes())
        qo = len(blob); blob.extend(q.tobytes())
        heads.append({'name': name, 'shape': list(a.shape), 'q8': qo, 'scale': so})
    else:
        while len(blob) % 4: blob.append(0)
        o = len(blob); blob.extend(a.astype('<f4').ravel().tobytes())
        heads.append({'name': name, 'shape': list(a.shape), 'f32': o})

for k in sorted(sd):
    put(k, sd[k])
head = json.dumps({'cfg': ck['cfg'], 'wl': wl, 'rows': rows, 'step': ck.get('step', 0), 'tensors': heads}, separators=(',', ':')).encode()
pad = (4 - (12 + len(head)) % 4) % 4
with open(sys.argv[3], 'wb') as f:
    f.write(b'GJAI' + struct.pack('<II', 1, len(head) + pad) + head + b' ' * pad + bytes(blob))
print('rows', len(rows), 'bytes', 12 + len(head) + pad + len(blob))
