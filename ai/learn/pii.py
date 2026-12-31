# 학습 짝에 사람을 알아볼 것이 남았는지. lib/learnPii.ts 의 무늬와 같게 (이름은 서버가 이미 가렸다)
import re

PII = [re.compile(p) for p in [
    r'[\w.+-]+@[\w-]+(?:\.[\w-]+)+',
    r'https?://\S+|www\.\S+|\b[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.(?:com|net|org|kr|io|me|ly|gl|site|app)\b',
    r'@[^\s@]{1,30}',
    r'(?:\+82[-.\s]?|0)1[016789][-.\s]?\d{3,4}[-.\s]?\d{4}|0\d{1,2}[-.\s]\d{3,4}[-.\s]\d{4}',
    r'[가-힣A-Za-z0-9]+\s?(?:고등학교|중학교|초등학교|대학교|고교)',
    r'[가-힣]{1,8}(?:여고|고|여중|중)(?:\s?[1-3]\s?학년|재학|출신|학생|에\s?다니)',
    r'\d{1,4}\s?동\s?\d{1,4}\s?호',
    r'\d{1,2}\s?반\s?\d{1,2}\s?번',
    r'(?<![\d.,])\d{5,}(?![\d.,])(?!\s?(?:원|명|개|회|배|%|년|km|m|g|kg|mL|ml|L|Hz|BPM|bpm))',
]]
NOT_SCHOOL = ('최고', '참고', '사고', '보고', '하고', '했고', '수업중', '실험중', '집중', '도중')
MASK = re.compile(r'\[(?:이름|학교|전화|메일|주소|링크|번호|언급)\]')


def risky(s):
    """애매하면 True (그 짝은 버린다)"""
    for p in PII:
        for m in p.finditer(s):
            if not m.group(0).startswith(NOT_SCHOOL): return True
    return False
