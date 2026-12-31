# 평가요소 보기 (lib/criteria.ts)

기준: 공개된 학생부종합전형 공통 평가요소(학업역량, 진로역량, 공동체역량). 글로 보이는 항목만 본다.
입학사정관 개인의 선호나 "AI 탐지"를 말하지 않는다. 막연한 문장은 "행동, 수치, 역할이 없는 문장"으로만 부른다.

## 구성
- `lib/criteria.ts` 규칙 (항목 찾기, 빈 항목, 질문). 서버, 키 없음.
- `lib/criteriaModel.ts` + `public/ai/criteria-model.json` 막연한 문장 고르기 모델 (글자 1~3그램, 약 12KB).
  못 받으면 규칙만 쓴다.
- `data/train.txt` 규칙 고치기와 학습용, `data/held.txt` 평가 전용 (보고 규칙을 고치지 않는다).

## 문장 더하기
`라벨들 | 문장` 한 줄. 라벨은 held.txt 맨 위. 모두 지어낸 문장만 (실제 학생 글, 이름, 학교 금지).
새 문장의 대부분은 train 에, 일부는 새 held 묶음에 넣는다. held 를 본 뒤 규칙을 고쳤다면 그 held 는 평가용이 아니다.

## 릴리스마다
    node ai/criteria/score.mjs held --model           # 지금 점수 (먼저 적어 둔다)
    node ai/criteria/score.mjs train --miss           # 틀린 것 보고 규칙 고치기 (train 만)
    node ai/criteria/dump.mjs > /tmp/rules.json
    python3 ai/criteria/train.py /tmp/rules.json --rules-off --only gen          # 점수만
    python3 ai/criteria/train.py /tmp/rules.json --rules-off --only gen --save   # 내보내기
    node ai/criteria/score.mjs held --model           # 다시
held 의 micro F 가 올랐을 때만 낸다. 아니면 git 에서 model.json 과 규칙을 되돌린다.
CPU, 스레드 2개, 모델 1MB 이하.
