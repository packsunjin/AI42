# 학습 고리: 글자리 AI를 달마다 조금씩 낫게

기술이 계속 느는 건 세 가지가 있을 때만이다: (1) 진짜 데이터가 계속 들어오고, (2) 정답이 믿을 만하고, (3) 새 모델을 늘 같은 시험으로 재서 점수가 오를 때만 내보낸다.

- 데이터: 켠 사람(기본 꺼짐)의 짧은 답 짝만. 브라우저와 서버에서 두 번 가린다 (`lib/learnPii.ts`, `lib/learn.ts`). 보고서 전체는 받지 않는다.
- 정답: "고쳐 씀"(사람이 고친 문장)과 "다듬은 대로"(사람이 받아들인 문장)만 쓴다. "내가 쓴 대로"는 버린다.
- 시험: `ai/cases.tsv`(고정) + `held.tsv`(받은 짝 중 해시로 정한 10%, 달이 바뀌어도 같은 짝) + `ai/criteria/data/held.txt`.

## 한 달에 한 번

```bash
# 1. 내보내기 (서버에 LEARN_EXPORT_TOKEN 이 있어야 한다. 없으면 404)
curl -sf -H "Authorization: Bearer $LEARN_EXPORT_TOKEN" https://<서버>/api/learn/export > 2027-01.jsonl
# 2. 합치기: 겹친 것 빼고, 사람 정보가 남은 짝은 버린다. 지난달 것도 같이 넣는다 (12개월 지난 것은 서버가 지운다)
python3 -I ai/learn/merge.py learn ai/learn/*.jsonl          # learn/pairs.tsv, learn/held.tsv, learn/criteria.txt
# 3. 학습: 늘 쓰던 짝에 받은 짝을 더한다 (지난 모델에서 이어서)
cat pairs.tsv learn/pairs.tsv > all.tsv && bash ai/run.sh all.tsv run 4200
# 4. 시험: 옛 모델보다 나아야만 통과 (exit 0)
python3 -I ai/learn/gate.py polish "python3 -I ai/learn/run_pt.py old/last.pt old/wl.json" "python3 -I ai/learn/run_pt.py run/last.pt run/wl.json" learn/held.tsv
# 5. 내보내기: 새 이름으로 (브라우저가 옛 파일을 오래 들고 있다)
python3 -I ai/export.py run/last.pt run/wl.json public/ai/polish-N.bin   # 그리고 lib/polishClient.ts 의 MODEL_URL 을 바꾼다
```

- 평가요소: `learn/criteria.txt` 에 사람이 라벨을 달아 `ai/criteria/data/train.txt` 에 더한다. `held.txt` 는 바꾸지 않는다.
  규칙이나 모델을 바꾸면 `gate.py criteria "옛 명령" "새 명령"` (한 줄에 문장, 한 줄에 라벨들).
- 받은 jsonl 과 learn/ 폴더는 저장소에 올리지 않는다. 다 쓰면 지운다.
- `run_pt.py` 는 모델만 잰다. 앱은 그 앞뒤에 규칙(`lib/polish.ts` 의 `prep`, `trust`)이 있다.
