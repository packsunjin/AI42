# 학습 짝 만들기: 학생이 대충 쓴 말(rough) → 글에 넣을 다듬은 말(clean)
# 사용: python -I gen.py 문장.txt 결과.tsv 개수 씨앗 [kiwi일꾼수]
# 규칙: 다듬은 말에는 학생이 쓴 내용만 남는다. 빠지는 건 군말뿐이고, 더해지는 건 조사·말끝·띄어쓰기·단위(같은 답에 이미 쓴 것)뿐.
import sys, random, re
from kiwipiepy import Kiwi

R = random.Random(1)
kiwi = None

def jong(c):
    return (ord(c) - 0xAC00) % 28 if '가' <= c <= '힣' else (-1 if c.isalpha() else 0)

DIGIT = [21, 8, 0, 16, 0, 0, 1, 8, 8, 0]
def last_sound(w):  # lib/josa.ts 의 lastSound 와 같게: 숫자와 단위도 읽는 소리로
    w = re.sub(r'["\'”’)\]\s]+$', '', re.sub(r'\([^()]*\)$', '', w))
    ch = w[-1] if w else ''
    if ch.isdigit(): return DIGIT[int(ch)]
    if re.search(r'\d\s?(k|m)?g$', w): return 16
    if re.search(r'[lL]$', w) and not re.search(r'\d\s?m?[lL]$', w): return 8
    if re.search(r'[mM]$', w) and not re.search(r'\d\s?[ckm]?m$', w): return 16
    if re.search(r'[nN]$', w): return 4
    return jong(ch) if '가' <= ch <= '힣' else 0

def ja(w, pair):  # 받침 따라 조사: ja('콩', '을/를') → '콩을'
    a, b = pair.split('/')
    j = last_sound(w)
    if a == '으로': return w + ('로' if j in (0, 8) else '으로')
    return w + (a if j > 0 else b)

def pick(xs):
    return R.choice(xs)

def chance(p):
    return R.random() < p

# ---------- 형태소로 바꾸기 ----------
def ms_of(toks):
    return [[t.form, t.tag, i > 0 and t.word_position != toks[i - 1].word_position] for i, t in enumerate(toks)]

def J(ms):
    try:
        return kiwi.join([(f, t, s) for f, t, s in ms])
    except Exception:
        return ''

STRAY = re.compile('[\u1100-\u11ff\u3131-\u318e]')

PAST = ('었', '았', '였')
def acts(head):
    """끝 낱말이 한 일(동사)인지: 붙이다·하다·고치다·같게 하다는 그렇고, 있다·크다·이다·해야 하다는 아니다"""
    k = [i for i, m in enumerate(head) if m[1][0] == 'V' or m[1] in ('XSV', 'XSA')]
    if not k: return False
    i = k[-1]; f, t = head[i][0], head[i][1]
    if t.startswith('VV') or t == 'XSV': return True
    return t == 'VX' and f not in ('있', '없') and not (i > 0 and head[i - 1][1] == 'EC' and head[i - 1][0].endswith('야'))

def casual_end(ms):
    """마지막 '-다'를 편한 말끝으로. 학생 말투에서 자주 보는 것 위주.
    돌려주는 것: (대충 쪽, 다듬은 쪽을 지난 일로 바꿀지). 학생은 한 일을 "붙임", "고침"처럼 써서, 다듬으면 "붙였다", "고쳤다"가 된다"""
    while ms and ms[-1][1] in ('SF', 'SP', 'SE', 'SS'):
        ms = ms[:-1]
    if not ms or ms[-1][1] != 'EF':
        return ms, False
    head = ms[:-1]
    past = bool(head) and head[-1][1] == 'EP' and head[-1][0] in PAST
    stem = next((t for f, t, s in reversed(head) if t[0] == 'V' or t in ('XSV', 'XSA')), '')
    verb = stem in ('VV', 'XSV') or (stem == 'VX' and not past)
    cop = stem == 'VCP'
    r = R.random()
    if cop and not past:
        end = [('야', 'EF', False)] if r < .35 else [('ᆷ', 'ETN', False)] if r < .8 else [('에요', 'EF', False)] if r < .9 else [('다', 'EF', False)]
        return head + [list(x) for x in end], False
    if r < .15:
        return ms, False
    if r < .42:
        return head + [['어', 'EF', False]], False
    if r < .74:
        act = acts(head)
        if act and past and chance(.6):  # 붙였다 → 붙임
            return head[:-1] + [['음', 'ETN', False]], False
        if act and not past and ms[-1][0] in ('ᆫ다', '는다', '다', 'ᆸ니다', '습니다') and chance(.8):  # 붙인다 → 붙임 → 붙였다
            return head + [['음', 'ETN', False]], True
        return head + [['음', 'ETN', False]], False
    if r < .80:
        return head + [['어요', 'EF', False]], False
    if r < .83:
        return head + [['습니다', 'EF', False]], False
    if r < .87 and (past or verb):
        return head + [['는데', 'EF', False]], False
    if r < .90:
        return head + [['지', 'EF', False]], False
    if r < .97:  # 한 거 같음, 하는 거 같아, 좋았던 거 같음
        h = head[:-1] if past and verb else head
        etm = '던' if past and not verb else 'ᆫ' if past or not verb else '는'
        tail = pick([['음', 'ETN'], ['아', 'EF'], ['음', 'ETN']])
        return h + [[etm, 'ETM', False], ['거', 'NNB', True], ['같', 'VA', True], [tail[0], tail[1], False]], False
    if past:
        return head + [[pick(['더라', '거든']), 'EF', False]], False
    return ms, False

DROP = {'JKS': ({'이', '가'}, .55), 'JKO': ({'을', '를'}, .65), 'JX': ({'은', '는'}, .45), 'JKG': ({'의'}, .3), 'JKB': ({'에'}, .12)}
STRONG = ('매우', '아주', '굉장히', '몹시', '무척', '상당히', '정말')
def roughen_ms(ms):
    """형태소에서 바꾸기. 돌려주는 것: (다듬은 쪽, 대충 쪽)"""
    tgt = [list(m) for m in ms]
    rough = [list(m) for m in ms]
    rate = pick([0, 0, .5, 1, 1, 1])
    out = []
    i = 0
    while i < len(rough):
        f, t, s = rough[i]
        if t in DROP and f in DROP[t][0] and R.random() < DROP[t][1] * rate:
            i += 1
            continue
        if f == '선생' and i + 1 < len(rough) and rough[i + 1][0] == '님' and chance(.5):
            out.append(['쌤', 'NNG', s]); i += 2; continue
        if (f, t) == ('것', 'NNB') and chance(.7):
            out.append(['거', t, s]); i += 1; continue
        if t == 'MAG' and f in STRONG and chance(.5):
            tgt[i][0] = '정말' if f == '정말' else '매우'
            out.append([pick(['엄청', '완전', '진짜', '되게', '겁나', '개', '진짜', '존나', '졸라']), 'MAG', s]); i += 1; continue
        if t == 'MAG' and f == '조금' and chance(.6):
            out.append([pick(['좀', '좀', '쫌']), 'MAG', s]); i += 1; continue
        if t in ('JKB', 'JC') and f in ('와', '과') and chance(.45):
            out.append([pick(['랑', '랑', '하고']), 'JKB', s]); i += 1; continue
        if t == 'JKB' and f == '에게' and chance(.5):
            out.append(['한테', 'JKB', s]); i += 1; continue
        if t in ('JKB', 'JKS', 'JKO') and not s and chance(.04):  # "120BPM 에서"
            out.append([f, t, True]); i += 1; continue
        out.append([f, t, s]); i += 1
    return tgt, out

# ---------- 글자로 바꾸기 ----------
def typo(s):
    k = R.random()
    if k < .55:  # 했 → 햇, 갔 → 갓
        idx = [i for i, c in enumerate(s) if jong(c) == 20]
        if idx:
            i = pick(idx); s = s[:i] + chr(ord(s[i]) - 1) + s[i + 1:]
    elif k < .75:
        s = s.replace('됐', '됬', 1)
    elif k < .88:
        s = re.sub('돼서|되서', lambda m: '되서' if m.group() == '돼서' else m.group(), s, 1)
    else:  # 끝 글자 늘이기
        if s and '가' <= s[-1] <= '힣':
            s = s + pick(['ㅁ', 'ㅇ', '~', s[-1]]) if chance(.3) else s
    return s

def despace(s, p):
    return ''.join(c for c in s if not (c == ' ' and R.random() < p))

START = ['음 ', '어 ', '아 ', '그 ', '그니까 ', '그러니까 ', '막 ', '그냥 ', '걍 ', '뭐 ', '음.. ', '어.. ', '아니 ', '그게 ']
MID = ['막 ', '뭐 ', '머시기 ', '뭐시기 ', '거시기 ']
END = [' ㅋㅋ', 'ㅋㅋ', 'ㅋㅋㅋ', ' ㅎㅎ', 'ㅎㅎ', 'ㅠㅠ', 'ㅜㅜ', '?', '??', '~', '..', '...', '!', '!!', ' ㅇㅇ', ' 😂', '😅', 'ㅋ', ' ㅋㅋㅋㅋ', '?ㅋㅋ']
def noise_text(s, spaces=True):
    if chance(.15):
        s = typo(s)
    if spaces:
        s = despace(s, pick([0, 0, 0, .15, .3, .5, .8, 1]))
    words = s.split(' ')
    if chance(.12):
        s = pick(START) + s
    if chance(.1) and len(words) > 1:
        i = R.randrange(1, len(words))
        s = ' '.join(words[:i]) + ' ' + pick(MID) + ' '.join(words[i:])
    if chance(.3):
        s = s + pick(END)
    s = s.replace('거를', '걸').replace('거는', '건').replace('거가', '게') if chance(.7) else s
    return re.sub(' +', ' ', s).strip()

# ---------- 보고서에 자주 나오는 낱말 ----------
SUBJ = {'통합과학': ['통과', '통합과학'], '통합사회': ['통사', '통합사회'], '생명과학': ['생명', '생과', '생명과학'], '지구과학': ['지과', '지구과학'],
        '물리학': ['물리', '물리학'], '화학': ['화학'], '과학': ['과학'], '정보': ['정보'], '수학': ['수학'], '국어': ['국어'], '영어': ['영어'],
        '한국사': ['한국사'], '사회·문화': ['사문', '사회문화'], '생활과 윤리': ['생윤'], '기술·가정': ['기가'], '환경': ['환경'], '진로': ['진로'],
        '문학': ['문학'], '확률과 통계': ['확통'], '미적분': ['미적']}
TOPIC = ['먹이그물', '먹이사슬', '광합성', '산화와 환원', '산과 염기', '전자기 유도', '판 구조론', '유전', '세포 분열', '미세플라스틱', '기후 변화', '산성비',
         '효소', '생태계 평형', '지구 온난화', '탄소 중립', '신재생 에너지', '인공지능', '빅데이터', '혈액형', '면역', '호르몬', '중화 반응', '물의 순환',
         '지진', '화산', '별의 진화', '반도체', '소리의 성질', '빛의 굴절', '열의 이동', '확률', '통계', '함수', '저출산', '고령화', '인권', '선거', '경제 성장',
         '환율', '공정 무역', '삼투 현상', '확산', '세포막', 'DNA', '단백질 합성', '바이러스', '항생제 내성', '수질 오염', '대기 오염', '플라스틱 분해',
         '자율 주행', '코딩', '알고리즘', '센서', '전기 회로', '저항', '자기장', '파동', '원소', '주기율표', '화학 결합', '용해도', '농도']
MAT = ['물벼룩', '양파', '콩나물', '강낭콩', '선인장', '무순', '새싹보리', '붉은 양배추즙', 'BTB 용액', '페놀프탈레인 용액', '거름종이', '소금물', '식초',
       '베이킹소다', '아두이노', '온도 센서', '습도 센서', '전극', '감자', '레몬', '달걀', '우유', '설탕물', '효모', '녹말', '아이오딘 용액', '플라스틱 컵',
       '종이컵', '페트병', '식용유', '세제', '비누', '쌀', '콩', '상추', '토마토', '금붕어', '개미', '지렁이', '플라나리아', '해캄', '검정말', '양배추', '사과',
       '바나나', '귤', '오이', '당근', '고무줄', '건전지', '전구', '자석', '구리선', '알루미늄 포일', '스티로폼', '모래', '흙', '자갈', '얼음', '수돗물', '증류수']
PEOPLE = ['모둠원', '친구', '짝', '선생님', '담임 선생님', '동아리 친구들', '선배', '후배', '부모님']
UNIT_N = ['cm', 'mm', 'g', 'mL', '도', '%', '번', '개', '분', '초', '일', '명', '마리', '시간']

def num(lo=1, hi=60):
    return str(R.randint(lo, hi))

TEMPLATES = [
    '{M}이/가 집에 있어서 골랐다', '{M}은/는 구하기 쉽고 값이 싸서 골랐다', '선생님이 {M}을/를 추천해 주셔서 골랐다', '잎이 커서 전극을 꽂기 쉬웠다',
    '{M}은/는 빨리 자라서 결과를 일찍 볼 수 있었다', '작년 선배들이 {M}으로/로 해서 비교하기 좋았다', '{M}이/가 {T}과/와 관련이 있어서 골랐다',
    '교과서에 나온 실험이라서 따라 하기 쉬웠다', '학교에 {M}이/가 많아서 쓰기 편했다', '전극이 자꾸 빠져서 테이프로 붙였다',
    '온도를 일정하게 맞추기 어려워서 물을 자주 갈았다', '측정값이 들쭉날쭉해서 {N}번씩 재고 평균을 냈다', '시간이 부족해서 점심시간에 모여서 실험했다',
    '처음에는 값이 안 나왔는데 센서 위치를 바꾸니까 나왔다', '{M}이/가 금방 말라서 매일 물을 줬다', '그래프 그리는 법을 몰라서 선생님께 여쭤봤다',
    '모둠원끼리 의견이 달라서 투표로 정했다', '자료가 영어로 되어 있어서 번역기를 써 가며 읽었다', '코드에서 계속 오류가 나서 한 줄씩 지우면서 찾았다',
    '{S} 시간에 {T}을/를 배울 때 궁금해졌다', '{S} 시간에 {T}을/를 배우다가 궁금해졌다', '{S} 수업에서 {T} 영상을 봤을 때', '{S} 시간에 {T}을/를 배울 때',
    '뉴스에서 {T} 기사를 보고 관심이 생겼다', '한 명이 빠지니까 실험을 못 했을 때', '회로가 안 돼서 부품을 하나씩 빼 볼 때', '발표를 준비하면서 자료를 정리할 때',
    '{N}번째 실험에서 처음으로 값이 제대로 나왔을 때', '농도가 높을수록 심장 박동이 빨라졌다', '{M}은/는 {N}도에서 가장 잘 자랐다',
    '숫자를 한 번 더 확인해야 한다는 것을 배웠다', '그럴듯한 숫자도 출처를 확인해야 한다는 것을 알게 되었다', '표만 보고도 이상한 값을 찾을 수 있게 되었다',
    '겨울방학에 다른 식물 {N}개로 다시 재 볼 것이다', '다음에는 변인을 하나씩만 바꿔서 실험할 것이다', '플랑크톤이 먹으면 물고기 몸에도 쌓인다는 것을 알았다',
    '모둠원끼리 역할을 나눠서 하니까 훨씬 빨랐다', '실험 결과를 그래프로 그리니까 차이가 잘 보였다', '{P}과/와 같이 자료를 찾으면서 {T}에 대해 더 알게 되었다',
    '처음에는 어려웠지만 끝까지 해서 뿌듯했다', '설문 결과 {N}명 중 {N2}명이 급식 줄이 길다고 답했다', '{M}을/를 {N}mL씩 넣고 {N2}분 동안 관찰했다',
    '비커 {N}개에 {M}을/를 나눠 넣고 {N2}번 관찰했다', '{N}일 동안 매일 같은 시간에 길이를 쟀다', '온도를 {N}도로 맞추고 실험했다', '{T}에 대한 책을 읽고 보고서를 썼다',
    '선생님께 질문하면서 실험 방법을 고쳤다', '친구들 앞에서 발표하니까 떨렸지만 재미있었다', '발표 자료에 그래프를 넣으니까 이해하기 쉬웠다',
    '{M}이/가 {N}cm만큼 더 자랐다', '{M}의 길이가 {N}cm에서 {N2}cm로 늘었다', '심장 박동이 {N}회에서 {N2}회로 늘었다', '물의 온도가 {N}도 올라갔다',
    '{M}을/를 넣은 쪽이 더 빨리 녹았다', '{M}을/를 넣으니까 색이 노랗게 변했다', '{M}이/가 들어 있는 비커만 색이 변했다', '역할을 나눌 때 내가 측정을 맡았다',
    '내가 자료 조사를 맡아서 기사 {N}개를 찾았다', '내가 발표를 맡아서 대본을 썼다', '친구가 그래프를 그리고 내가 결론을 썼다', '보고서 초안을 쓰고 모둠원이 고쳤다',
    '실험 전에 가설을 세우고 변인을 정했다', '조작 변인은 {M}의 양이고 종속 변인은 길이였다', '통제 변인으로 물의 양과 빛을 같게 했다',
    '결과가 예상과 달라서 다시 실험했다', '오차를 줄이려고 {N}번 반복해서 쟀다', '측정할 때마다 같은 사람이 재도록 했다', '{T}이/가 우리 생활과 가까운 문제라고 느꼈다',
    '{T}에 대해 더 깊이 공부해 보고 싶다', '진로와 관련된 {T}을/를 더 알아보고 싶어졌다', '다른 학교 친구들의 자료와 비교해 보고 싶다',
    '같은 조건에서 {N}번 더 해 볼 것이다', '처음 계획보다 시간이 오래 걸렸다', '준비물을 미리 챙기지 못해서 하루 미뤘다', '사진을 찍어서 매일 변화를 기록했다',
    '관찰 일지를 쓰면서 작은 변화도 놓치지 않으려고 했다', '현미경으로 보니까 세포가 또렷하게 보였다', '{M}을/를 현미경으로 관찰했다', '먹이를 주는 시간을 같게 했다',
]
def fill(tpl):
    s = tpl
    sub = {'{M}': pick(MAT), '{T}': pick(TOPIC), '{P}': pick(PEOPLE), '{N}': num(2, 40), '{N2}': num(2, 60)}
    subj = pick(list(SUBJ))
    s = s.replace('{S}', subj)
    for k, v in sub.items():
        s = s.replace(k, v)
    s = re.sub(r'(\S+?)(이/가|을/를|은/는|과/와|으로/로)', lambda m: ja(m.group(1), m.group(2)), s)
    return s, subj

# ---------- 숫자로 답하기 ----------
UNITS = [('cm', 'cm'), ('CM', 'cm'), ('센치', 'cm'), ('센티', 'cm'), ('mm', 'mm'), ('m', 'm'), ('km', 'km'), ('g', 'g'), ('그람', 'g'), ('kg', 'kg'),
         ('mg', 'mg'), ('mL', 'mL'), ('ml', 'ml'), ('L', 'L'), ('℃', '℃'), ('°C', '℃'), ('도씨', '℃'), ('도', '도'), ('%', '%'), ('퍼센트', '%'),
         ('퍼', '%'), ('프로', '%'), ('BPM', 'BPM'), ('bpm', 'bpm'), ('번', '번'), ('회', '회'), ('개', '개'), ('마리', '마리'), ('명', '명'),
         ('그루', '그루'), ('장', '장'), ('쪽', '쪽'), ('분', '분'), ('초', '초'), ('시간', '시간'), ('일', '일'), ('주', '주'), ('개월', '개월'),
         ('V', 'V'), ('Hz', 'Hz'), ('dB', 'dB'), ('ppm', 'ppm'), ('회/분', '회/분'), ('번/분', '번/분'), ('cm/s', 'cm/s'), ('g/L', 'g/L')]
KNUM = ['한', '두', '세', '네', '다섯', '여섯', '일곱', '여덟', '아홉', '열', '열두', '스무']
KCOUNT = ['번', '명', '개', '마리', '시간', '달', '가지', '그루', '장', '잔', '컵', '병', '배']
FILL = ['머시기', '뭐시기', '거시기', '그거', '뭐더라']

def number():
    k = R.random()
    if k < .7:
        n = str(R.randint(1, 12)) if chance(.4) else str(R.randint(1, 400))
    elif k < .9:
        n = f'{R.randint(0, 99)}.{R.randint(1, 9)}'
    else:
        n = f'{R.randint(1, 9)},{R.randint(0, 999):03d}'
    return n

def spaced_unit(n, u):  # "25 도"
    return n + (' ' if chance(.15) else '') + u

HEDGE = [('한 {x}', '약 {x}'), ('{x} 정도', '약 {x}'), ('{x}정도', '약 {x}'), ('{x}쯤', '약 {x}'), ('대략 {x}', '약 {x}'), ('{x} 정도?', '약 {x}'),
         ('{x}? 정도', '약 {x}'), ('아마 {x}', '약 {x}'), ('약 {x}', '약 {x}'), ('{x}인 듯', '{x}'), ('{x}일걸', '{x}'), ('{x}였나', '{x}')]
TAIL_COP = ['임', '이었음', '였음', '였어', '이었어', '이요', '요', '이에요', '예요', '이야', '야', '임 ㅇㅇ']
def cop(x, t):  # 받침 따라 이/없이: "3번이었음", "25도였음"
    if t in ('이었음', '이었어', '이요', '이에요', '이야') and last_sound(x) == 0: t = t[1:] if t != '이었음' and t != '이었어' else ('였음' if t == '이었음' else '였어')
    if t in ('였음', '였어', '예요', '야') and last_sound(x) > 0: t = {'였음': '이었음', '였어': '이었어', '예요': '이에요', '야': '이야'}[t]
    return x + t

def numeric():
    """돌려주는 것: (대충, 다듬은)"""
    u_r, u_t = pick(UNITS)
    a, b = number(), number()
    k = R.random()
    if k < .18:  # 한 값
        x_r, x_t = spaced_unit(a, u_r), a + u_t
        r = R.random()
        if r < .3:
            h, ht = pick(HEDGE)
            return h.format(x=x_r), ht.format(x=x_t)
        if r < .5:
            t = pick(TAIL_COP)
            return cop(x_r, t), x_t
        if r < .6:
            return x_r + ' ' + pick(FILL), x_t
        return x_r, x_t
    if k < .5:  # 얼마에서 얼마로
        froms = [
            (f'{a}{u_r}에서 {b}{u_r}', f'{a}{u_t}에서 {b}{u_t}'), (f'{a}{u_r} 에서 {b}{u_r}', f'{a}{u_t}에서 {b}{u_t}'),
            (f'{a}{u_r}에서 {b}', f'{a}{u_t}에서 {b}{u_t}'), (f'{a}{u_r} 에서 {b}', f'{a}{u_t}에서 {b}{u_t}'),
            (f'{a}에서 {b}{u_r}', f'{a}{u_t}에서 {b}{u_t}'), (f'{a}{u_r}에서 {b} {pick(FILL)}', f'{a}{u_t}에서 {b}{u_t}'),
            (f'{a}{u_r} 에서 {b} {pick(FILL)}', f'{a}{u_t}에서 {b}{u_t}'), (f'{a}{u_r}에서{b}{u_r}', f'{a}{u_t}에서 {b}{u_t}'),
            (f'{a}{u_r}->{b}{u_r}', f'{a}{u_t}에서 {b}{u_t}'), (f'{a}{u_r} -> {b}{u_r}', f'{a}{u_t}에서 {b}{u_t}'), (f'{a}->{b}{u_r}', f'{a}{u_t}에서 {b}{u_t}'),
            (f'{a}{u_r}→{b}{u_r}', f'{a}{u_t}에서 {b}{u_t}'), (f'{a}{u_r} → {b}', f'{a}{u_t}에서 {b}{u_t}'), (f'{a}{u_r}에서 {b}{u_r}까지', f'{a}{u_t}에서 {b}{u_t}까지'),
            (ja(f'{a}{u_r}에서 {b}{u_r}', '으로/로'), ja(f'{a}{u_t}에서 {b}{u_t}', '으로/로')), (f'{a}에서 {b}', f'{a}에서 {b}'), (f'{a} 에서 {b}', f'{a}에서 {b}'),
            (f'처음엔 {a}{u_r}였는데 {b}{u_r}', f'처음에는 {a}{u_t}였는데 {b}{u_t}'), (f'{a}{u_r}였다가 {b}{u_r}', f'{a}{u_t}였다가 {b}{u_t}'),
        ]
        r_, t_ = pick(froms)
        if '였' in r_ and last_sound(a + u_r) > 0:
            r_, t_ = r_.replace(f'{u_r}였', f'{u_r}이었'), t_.replace(f'{u_t}였', f'{u_t}이었')
        if chance(.15):
            v = pick([('늘어남', '늘어났다'), ('늘었음', '늘었다'), ('줄었음', '줄었다'), ('줄어듦', '줄어들었다'), ('올라감', '올라갔다'), ('바뀜', '바뀌었다'), ('됨', '되었다'), ('빨라짐', '빨라졌다')])
            if not re.search('(으로|로|까지)$', t_):
                r_, t_ = ja(r_, '으로/로'), ja(t_, '으로/로')
            r_, t_ = r_ + ' ' + v[0], t_ + ' ' + v[1]
        return r_, t_
    if k < .58:  # 얼마쯤에서 얼마쯤
        opts = [(f'{a}{u_r}인가 {b}{u_r}', f'{a}~{b}{u_t}'), (f'{a}{u_r}나 {b}{u_r}', f'{a}~{b}{u_t}'), (f'{a}~{b}{u_r}', f'{a}~{b}{u_t}'),
                (f'{a}{u_r}~{b}{u_r}', f'{a}~{b}{u_t}'), (f'{a}에서 {b}{u_r} 사이', f'{a}~{b}{u_t}'), (f'{a}-{b}{u_r}', f'{a}~{b}{u_t}')]
        return pick(opts)
    if k < .66:  # 차이
        opts = [(f'{a}{u_r} 차이', f'{a}{u_t} 차이'), (f'{a}{u_r}차이', f'{a}{u_t} 차이'), (f'{a}{u_r} 정도 차이', f'약 {a}{u_t} 차이'),
                (f'{a}{u_r}차이남', f'{a}{u_t} 차이가 났다'), (f'{a}{u_r} 차이 났음', f'{a}{u_t} 차이가 났다'), (f'{a}{u_r}정도 차이남', f'약 {a}{u_t} 차이가 났다')]
        return pick(opts)
    if k < .74:  # 몇씩 몇 번
        m = str(R.randint(2, 10))
        opts = [(f'{a}{u_r}씩 {m}번', f'{a}{u_t}씩 {m}번'), (f'{a}{u_r}씩{m}번', f'{a}{u_t}씩 {m}번'), (f'{m}번 {a}{u_r}씩', f'{m}번, {a}{u_t}씩'),
                (f'{m}번, {a}{u_r}씩', f'{m}번, {a}{u_t}씩'), (f'{a}{u_r}씩 {m}번 했음', f'{a}{u_t}씩 {m}번 했다'), (f'{m}번 {a}{u_r}씩 함', f'{m}번, {a}{u_t}씩 했다')]
        return pick(opts)
    if k < .82:  # 한글 수
        w = R.randrange(len(KNUM))
        n_, c = KNUM[w], pick(KCOUNT)
        if n_ == '스무' and c in ('번', '명', '개'): pass
        opts = [(f'{n_}{c}', f'{n_} {c}'), (f'{n_} {c}', f'{n_} {c}'), (f'{n_}{c} 정도', f'약 {n_} {c}'), (f'한 {n_}{c}', f'약 {n_} {c}') if n_ != '한' else (f'{n_}{c}', f'{n_} {c}'),
                (f'{n_}{c}쯤?', f'약 {n_} {c}'), (cop(f'{n_}{c}', pick(TAIL_COP)), f'{n_} {c}')]
        if w + 1 < len(KNUM) - 2:
            m_ = KNUM[w + 1]
            opts.append((f'{n_}{m_}{c}', f'{n_}{m_} {c}'))
            opts.append((f'{n_} {m_}{c}', f'{n_}{m_} {c}'))
        return pick(opts)
    if k < .9:  # 몇 명 중 몇 명, 몇 번 중 몇 번
        c = pick(['명', '번', '개', '마리'])
        n1 = R.randint(5, 40); n2 = R.randint(1, n1)
        opts = [(f'{n1}{c}중에 {n2}{c}', f'{n1}{c} 중 {n2}{c}'), (f'{n1}{c} 중에서 {n2}{c}', f'{n1}{c} 중 {n2}{c}'), (f'{n1}{c}중 {n2}{c}', f'{n1}{c} 중 {n2}{c}'),
                (f'{n1}{c} 중 {n2}{c}', f'{n1}{c} 중 {n2}{c}')]
        return pick(opts)
    # 언제, 몇 명에게
    mo, n1 = R.randint(1, 12), R.randint(5, 40)
    who = pick(['우리 반', '우리 학년', '동아리', '같은 반 친구', '1학년', '2학년'])
    who_r = who.replace(' ', '') if chance(.6) else who
    opts = [(f'{mo}월에 {who_r} {n1}명한테', f'{mo}월에 {who} {n1}명에게'), (f'{mo}월 {who_r} {n1}명한테', f'{mo}월에 {who} {n1}명에게'),
            (f'{mo}월에 {who_r} {n1}명', f'{mo}월에 {who} {n1}명'), (f'{who_r} {n1}명한테 {mo}월에', f'{who} {n1}명에게 {mo}월에')]
    return pick(opts)

# ---------- 이름 늘어놓기, 재료 ----------
def names():
    xs = R.sample(MAT + TOPIC[:20], R.randint(2, 3))
    t = ', '.join(xs)
    k = R.random()
    if k < .3:
        r = ''.join(ja(x, '이랑/랑') + ' ' for x in xs[:-1]) + xs[-1]
    elif k < .45:
        r = ' '.join(xs)
    elif k < .55:
        r = ','.join(xs)
    elif k < .7:
        r = ''.join(x + '하고 ' for x in xs[:-1]) + xs[-1]
    elif k < .8:
        r = ', '.join(xs[:-1]) + ' 그리고 ' + xs[-1]
    elif k < .88:
        r = t + ' 등' if chance(.5) else t
        t = r
    else:
        r = t
    return r, t

ADJ = ['빨간', '파란', '노란', '하얀', '검은', '작은', '큰', '투명한', '진한', '연한', '따뜻한', '차가운', '새', '마른', '젖은']
def material():
    m = pick(MAT)
    t = (pick(ADJ) + ' ' + m) if chance(.4) else m
    k = R.random()
    if k < .25: r = '그 ' + t
    elif k < .45: r = t + ' 같은 거'
    elif k < .55: r = t + ' 그거'
    elif k < .7: r = cop(t, pick(TAIL_COP))
    elif k < .78: r = t.replace(' ', '')
    else: r = t
    return r, t

# ---------- 위키백과 ----------
NP_TAGS = {'NNG', 'NNP', 'NNB', 'NR', 'SN', 'SL', 'XSN', 'XPN', 'MM', 'JKG', 'SH'}
def nps(ms):
    out, cur = [], []
    for m in ms + [['', 'END', False]]:
        if m[1] in NP_TAGS:
            cur.append(m)
        else:
            while cur and cur[-1][1] in ('JKG', 'MM', 'XPN'): cur.pop()
            while cur and cur[0][1] in ('JKG', 'XSN', 'NNB'): cur.pop(0)
            if cur:
                cur[0] = [cur[0][0], cur[0][1], False]
                w = J(cur)
                if 3 <= len(w) <= 18 and 1 <= w.count(' ') <= 3: out.append(w)
            cur = []
    return out

def wiki_pair(ms):
    tgt, rough = roughen_ms(ms)
    while tgt and tgt[-1][1] in ('SF', 'SP'): tgt.pop()
    rough, to_past = casual_end(rough)
    if to_past:
        if not tgt or tgt[-1][1] != 'EF': return None
        tgt = tgt[:-1] + [['었', 'EP', False], ['다', 'EF', False]]
    t, r = J(tgt), J(rough)
    if not t or not r or STRAY.search(t) or STRAY.search(r): return None
    return noise_text(r), t

def main():
    global R, kiwi
    src, out_path, TOTAL, SEED = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4])
    R = random.Random(SEED)
    kiwi = Kiwi(num_workers=int(sys.argv[5]) if len(sys.argv) > 5 else 4)
    lines = [l.strip() for l in open(src) if l.strip()]
    R.shuffle(lines)
    domain = []
    subj_of = {}
    for _ in range(min(60000, TOTAL // 5)):
        s, subj = fill(pick(TEMPLATES))
        domain.append(s + '.'); subj_of[len(domain) - 1] = subj
    want_wiki = int(TOTAL * .5); want_np = int(TOTAL * .08); want_dom = int(TOTAL * .2)
    pairs = []
    wiki = (lines * 2)[:want_wiki]  # 문장마다 두 번, 다르게 망가뜨린다
    np_pool = []
    for i, toks in enumerate(kiwi.tokenize(wiki)):
        ms = ms_of(toks)
        p = None if chance(.1) else wiki_pair(ms)
        if p is None:
            t = J([m for m in ms if m[1] not in ('SF',)])
            if t and not STRAY.search(t): p = (t, t)
        if p: pairs.append(p)
        if len(np_pool) < want_np and chance(.4): np_pool.extend(nps(ms))
    for w in np_pool[:want_np]:
        r = w
        k = R.random()
        if k < .2: r = cop(w, pick(TAIL_COP))
        elif k < .3: r = w + ' 같은 거'
        elif k < .4: r = '그 ' + w
        pairs.append((noise_text(r), w))
    dtoks = list(kiwi.tokenize(domain))
    for n in range(want_dom):
        i = R.randrange(len(dtoks))
        ms = ms_of(dtoks[i])
        p = wiki_pair(ms) if chance(.92) else None
        if p is None:
            t = J([m for m in ms if m[1] != 'SF'])
            p = (t, t)
        r, t = p
        subj = subj_of[i]
        if subj in t and chance(.5):  # 줄임말: 통과 시간에
            r = r.replace(subj, pick(SUBJ[subj]), 1) if subj in r else r
            r = r.replace(subj.replace(' ', ''), pick(SUBJ[subj]), 1)
        pairs.append((r, t))
    rest = TOTAL - len(pairs)
    for n in range(max(0, rest)):
        k = R.random()
        r, t = numeric() if k < .62 else names() if k < .8 else material()
        if chance(.6): r = noise_text(r, spaces=chance(.3))
        pairs.append((r, t))
    R.shuffle(pairs)
    with open(out_path, 'w') as f:
        for r, t in pairs:
            r, t = r.replace('\t', ' ').strip(), t.replace('\t', ' ').strip()
            if r and t and len(r) <= 72 and len(t) <= 72:
                f.write(r + '\t' + t + '\n')

if __name__ == '__main__':
    main()
