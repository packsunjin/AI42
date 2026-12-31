# 글자리 다듬기 모델: 글자 하나가 토큰 하나인 작은 인코더-디코더.
# 한글 음절은 자기 칸 + 초성·중성·종성 칸을 더해서 처음 보는 음절도 대충 안다.
# lib/polish.ts 가 이것과 똑같이 계산한다. 하나를 바꾸면 둘 다 바꾼다.
import math, unicodedata
import torch
import torch.nn as nn
import torch.nn.functional as F

PAD, BOS, EOS, UNK = 0, 1, 2, 3
SYM = '℃°·…→←↑↓×÷±μ‘’“”「」『』《》〈〉①②③④⑤⑥⑦⑧⑨⑩ⅠⅡⅢⅣ'
EMO = 150 + len(SYM)
HANGUL0 = 256
V = HANGUL0 + 11172

def tok(c):
    o = ord(c)
    if 0xAC00 <= o <= 0xD7A3: return HANGUL0 + o - 0xAC00
    if 32 <= o <= 126: return 4 + o - 32
    if 0x3131 <= o <= 0x3163: return 99 + o - 0x3131
    i = SYM.find(c)
    if i >= 0: return 150 + i
    if c == '～': return 4 + ord('~') - 32
    if unicodedata.category(c) == 'So' or 0x1F000 <= o <= 0x1FAFF: return EMO
    return UNK

def chars(i):
    if i >= HANGUL0: return chr(0xAC00 + i - HANGUL0)
    if 4 <= i < 99: return chr(32 + i - 4)
    if 99 <= i < 150: return chr(0x3131 + i - 99)
    if 150 <= i < EMO: return SYM[i - 150]
    return ''

def encode(s):
    return [tok(c) for c in unicodedata.normalize('NFC', s)]

def decode(ids):
    return ''.join(chars(i) for i in ids)

class Emb(nn.Module):
    def __init__(s, d):
        super().__init__()
        s.tok = nn.Parameter(torch.zeros(V, d))
        nn.init.normal_(s.tok[:HANGUL0], std=0.02)
        s.cho = nn.Parameter(torch.randn(19, d) * 0.02)
        s.jung = nn.Parameter(torch.randn(21, d) * 0.02)
        s.jong = nn.Parameter(torch.randn(28, d) * 0.02)
        h = torch.arange(11172)
        s.register_buffer('ci', torch.cat([torch.zeros(HANGUL0, dtype=torch.long), h // 588]), persistent=False)
        s.register_buffer('ji', torch.cat([torch.zeros(HANGUL0, dtype=torch.long), (h // 28) % 21]), persistent=False)
        s.register_buffer('ki', torch.cat([torch.zeros(HANGUL0, dtype=torch.long), h % 28]), persistent=False)
        s.register_buffer('isk', torch.cat([torch.zeros(HANGUL0), torch.ones(11172)]), persistent=False)

    def rows(s, ids):
        f = s.cho[s.ci[ids]] + s.jung[s.ji[ids]] + s.jong[s.ki[ids]]
        return s.tok[ids] + f * s.isk[ids].unsqueeze(-1)

class Attn(nn.Module):
    def __init__(s, d, h):
        super().__init__()
        s.h = h
        s.q, s.k, s.v, s.o = (nn.Linear(d, d, bias=False) for _ in range(4))

    def forward(s, x, mem, mask):
        B, T, D = x.shape
        S = mem.shape[1]
        q = s.q(x).view(B, T, s.h, -1).transpose(1, 2)
        k = s.k(mem).view(B, S, s.h, -1).transpose(1, 2)
        v = s.v(mem).view(B, S, s.h, -1).transpose(1, 2)
        y = F.scaled_dot_product_attention(q, k, v, attn_mask=mask)
        return s.o(y.transpose(1, 2).reshape(B, T, D))

class FF(nn.Module):
    def __init__(s, d, f):
        super().__init__()
        s.a, s.b = nn.Linear(d, f), nn.Linear(f, d)

    def forward(s, x):
        return s.b(F.gelu(s.a(x), approximate='tanh'))

class EncLayer(nn.Module):
    def __init__(s, d, h, f):
        super().__init__()
        s.n1, s.n2 = nn.LayerNorm(d), nn.LayerNorm(d)
        s.att, s.ff = Attn(d, h), FF(d, f)

    def forward(s, x, mask):
        y = s.n1(x)
        x = x + s.att(y, y, mask)
        return x + s.ff(s.n2(x))

class DecLayer(nn.Module):
    def __init__(s, d, h, f):
        super().__init__()
        s.n1, s.n2, s.n3 = nn.LayerNorm(d), nn.LayerNorm(d), nn.LayerNorm(d)
        s.att, s.cross, s.ff = Attn(d, h), Attn(d, h), FF(d, f)

    def forward(s, x, mem, self_mask, mem_mask):
        y = s.n1(x)
        x = x + s.att(y, y, self_mask)
        x = x + s.cross(s.n2(x), mem, mem_mask)
        return x + s.ff(s.n3(x))

class Polish(nn.Module):
    def __init__(s, d=192, h=4, f=768, enc=4, dec=3, maxlen=80):
        super().__init__()
        s.cfg = dict(d=d, h=h, f=f, enc=enc, dec=dec, maxlen=maxlen)
        s.emb = Emb(d)
        s.pe = nn.Parameter(torch.randn(maxlen, d) * 0.02)
        s.pd = nn.Parameter(torch.randn(maxlen, d) * 0.02)
        s.enc = nn.ModuleList(EncLayer(d, h, f) for _ in range(enc))
        s.dec = nn.ModuleList(DecLayer(d, h, f) for _ in range(dec))
        s.ne, s.nd = nn.LayerNorm(d), nn.LayerNorm(d)
        s.bias = nn.Parameter(torch.zeros(V))

    def encode(s, src):
        pad = src == PAD
        x = s.emb.rows(src) + s.pe[: src.shape[1]]
        m = (~pad)[:, None, None, :]
        for l in s.enc:
            x = l(x, m)
        return s.ne(x), m

    def decode(s, tgt_in, mem, mem_mask):
        T = tgt_in.shape[1]
        y = s.emb.rows(tgt_in) + s.pd[:T]
        causal = torch.ones(T, T, dtype=torch.bool, device=y.device).tril()[None, None]
        for l in s.dec:
            y = l(y, mem, causal, mem_mask)
        return s.nd(y)

    def logits(s, hid, cand):
        """cand: 고를 수 있는 토큰들(U). 돌려주는 것: (..., U)"""
        return hid @ s.emb.rows(cand).t() + s.bias[cand]
