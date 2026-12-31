# 글자리 AI: 대충 쓴 답을 글에 넣을 말로 다듬는 작은 모델

학생이 빈 곳 질문에 "120BPM 에서 150 머시기"처럼 적으면 "120BPM에서 150BPM"으로 다듬는다.
띄어쓰기, 조사, 말끝(붙임·붙였어 → 붙였다), 줄임말(쌤 → 선생님), 군말(머시기, ㅋㅋ)만 손대고 내용은 그대로 둔다.
과목 줄임말(통과 시간 → 통합과학 시간), 욕(존나 → 매우), 되서 → 돼서 는 모델 앞에서 규칙으로 먼저 고친다(`prep`).
브라우저(웹 워커)에서 돌고 답은 서버로 가지 않는다(학습을 켠 사람의 짧은 답 짝만 이름을 가려 보낸다, `ai/learn/`). 키도 필요 없다. (`lib/polish.ts`, `lib/polishClient.ts`)

- 모델: 글자 하나가 토큰 하나인 인코더-디코더(4층 + 3층, 폭 192, 약 580만 개). 한글 음절은 초성·중성·종성 칸을 더해 처음 보는 글자도 안다.
- 답에 없던 글자는 조사·말끝 같은 "더해도 되는 글자"(`wl.json`)에서만 고른다. 학습할 때도 쓸 때도 똑같이 막는다.
- 그래도 숫자·영어가 바뀌거나, 끝말이 빠지거나, 내용이 줄거나, 글자 하나라도 자신 없게 골랐으면(`SURE`) 쓰지 않고 규칙으로 넣는다(`lib/polish.ts` 의 `trust`).
- 학습 짝은 한국어 위키백과 문장(CC BY-SA)과 보고서 문장 틀로 만든다. 다듬은 쪽이 정답이고, 학생 말투로 망가뜨린 쪽이 문제다.

## 다시 학습하기 (CPU 4개로 2시간쯤)

```bash
pip install torch numpy kiwipiepy
python -I wiki.py sents.txt 위키백과-*.tfrecord          # 문장 뽑기 (tfds wikipedia/20230601.ko)
python -I gen.py sents.txt pairs.tsv 1200000 11 4       # 학습 짝 만들기
JEMALLOC=/usr/lib/x86_64-linux-gnu/libjemalloc.so.2 PY=python bash run.sh pairs.tsv run 3600               # 학습 3600걸음. 600걸음마다 저장하고 새로 띄운다(메모리). 끊기면 같은 명령으로 이어서
python -I export.py run/last.pt run/wl.json ../public/ai/polish-2.bin
```

모델 파일 이름을 바꾸면 `lib/polishClient.ts` 의 `MODEL_URL` 도 바꾼다. 브라우저가 옛 파일을 오래 들고 있기 때문이다.
`lib/polish.ts` 는 `model.py` 와 똑같이 계산한다. 하나를 고치면 둘 다 고치고, `rand.py` + `ref.py` 로 같은 답이 나오는지 본다.
