#!/usr/bin/env python3
"""단보루 태그 한국어 DB(https://danbooru-tag.mephistopheles.moe/)를 모은다.

    python tools/fetch_danbooru_tags.py            # data/danbooru-tags/raw.json(전체 · 설명 포함, git 제외) + rough/danbooru-ko.js(번역용 압축)
    python tools/fetch_danbooru_tags.py --pack     # 이미 받은 raw.json으로 rough/danbooru-ko.js만 다시 만듦

사이트 API: POST /api/data {major, page} → 50개씩. 대분류 11개를 차례로, 요청 사이에 쉬면서 받음(사이트 부담 줄이기).
rough/danbooru-ko.js: window.DANBOORU_KO = [[영어 태그, 한국어 이름, 키워드, 대분류 번호, 소분류, 게시물 수], ...] — 한글 프롬프트 번역(그림 작업·인페인트)에 씀
"""
import json, sys, time, urllib.request, pathlib

ROOT = pathlib.Path(__file__).resolve().parents[1]
RAW = ROOT / 'data' / 'danbooru-tags' / 'raw.json'
OUT = ROOT / 'rough' / 'danbooru-ko.js'
API = 'https://danbooru-tag.mephistopheles.moe/api/data'
MAJORS = ['Image Composition', 'Source and Artist', 'Character', 'Clothing and Accessories', 'Pose', 'Action',
          'Backgrounds', 'Objects', 'Concepts & Themes', 'Adult Content', 'Other']
MAJOR_KO = ['이미지의 구성', '출처 및 작가', '인물', '복장 및 악세서리', '포즈', '행동', '배경', '물체', '개념 및 테마', '성인용', '기타']


def post(body, tries=4):
    data = json.dumps(body).encode()
    for k in range(tries):
        try:
            req = urllib.request.Request(API, data=data, method='POST', headers={'Content-Type': 'application/json', 'User-Agent': 'rough-tag-fetch/1.0'})
            with urllib.request.urlopen(req, timeout=60) as r:
                return json.loads(r.read())
        except Exception as e:
            if k == tries - 1:
                raise
            time.sleep(2 + k * 3)


def fetch():
    out, seen = [], set()
    for m in MAJORS:
        page, n0 = 1, len(out)
        while True:
            rows = post({'major': m, 'page': page})
            for r in rows:
                key = (r.get('english_name'), r.get('major_categories'), r.get('minor_categories'))
                if key in seen:
                    continue
                seen.add(key)
                out.append(r)
            if len(rows) < 50:
                break
            page += 1
            time.sleep(0.25)
        print(f'{m}: {len(out) - n0}개 ({page}쪽)', flush=True)
        time.sleep(0.5)
    RAW.parent.mkdir(parents=True, exist_ok=True)
    RAW.write_text(json.dumps(out, ensure_ascii=False), encoding='utf-8')
    print(f'전체 {len(out)}개 → {RAW}')
    return out


def pack(rows):
    best = {}
    for r in rows:
        en = (r.get('english_name') or '').strip()
        if not en:
            continue
        # 작가 태그는 번역에 안 씀(작가 이름이 흔한 한국어 낱말을 가로채지 않게) — raw.json에는 그대로 남음
        if r.get('major_categories') == 'Source and Artist' and r.get('minor_categories') == 'Artist':
            continue
        mi = MAJORS.index(r['major_categories']) if r.get('major_categories') in MAJORS else 10
        row = [en, (r.get('korean_name') or '').strip(), (r.get('keyword') or '').strip(), mi, r.get('minor_categories') or '', int(r.get('count') or 0)]
        old = best.get(en)
        if not old or row[5] > old[5]:
            best[en] = row
    L = sorted(best.values(), key=lambda x: -x[5])
    body = ('// 자동 생성: tools/fetch_danbooru_tags.py — 단보루 태그 한국어 DB(danbooru-tag.mephistopheles.moe) 압축본\n'
            '// [영어 태그, 한국어 이름, 키워드, 대분류 번호, 소분류, 게시물 수] · 대분류: ' + ' / '.join(f'{i} {k}' for i, k in enumerate(MAJOR_KO)) + '\n'
            'window.DANBOORU_KO_MAJOR=' + json.dumps(MAJOR_KO, ensure_ascii=False) + ';\n'
            'window.DANBOORU_KO=[\n' + ',\n'.join(json.dumps(x, ensure_ascii=False, separators=(',', ':')) for x in L) + '];\n')
    OUT.write_text(body, encoding='utf-8')
    print(f'번역용 {len(L)}개 → {OUT} ({len(body.encode()) // 1024}KB)')


if __name__ == '__main__':
    rows = json.loads(RAW.read_text(encoding='utf-8')) if '--pack' in sys.argv else fetch()
    pack(rows)
