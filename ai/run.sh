#!/bin/bash
# 학습을 조각내서 돌린다: 800걸음마다 저장하고 새로 띄워서 메모리가 쌓이지 않게. 끊기면(메모리 부족 등) 저장한 데서 이어서
# 사용: bash run.sh 짝.tsv 결과폴더 걸음수   (PY=파이썬 경로)
D=$(dirname "$0")
for i in $(seq 1 30); do
  MALLOC_ARENA_MAX=2 MALLOC_MMAP_THRESHOLD_=65536 STOP=800 THREADS=${THREADS:-4} "${PY:-python}" -I "$D/train.py" "$@"
  [ $? -eq 0 ] && break
done
