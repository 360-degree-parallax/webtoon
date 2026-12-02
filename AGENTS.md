# webtoon — 에이전트 안내

이 파일은 Claude Code(`CLAUDE.md`가 이 파일을 불러옴)와 Codex 등 다른 에이전트가 세션을 시작할 때 읽는 지도입니다. 사람용 설명은 `README.md`에 있습니다.

**작업 전에 [`docs/index.md`](docs/index.md)를 읽으세요.** 지금 유효한 결정만 모아 둔 요약입니다. `docs/rough-plan.md`(150개 넘는 섹션의 변경 기록)는 통째로 읽지 말고, index가 가리키는 섹션만 찾아 읽습니다.
```bash
python3 tools/plan.py               # 섹션 목차 (번호 · 제목 · 줄 수)
python3 tools/plan.py 147 150       # 섹션 본문만
python3 tools/plan.py --find 소품   # 낱말이 나오는 섹션
python3 tools/plan.py --check-index # index의 §번호가 맞는지, 최신 섹션이 들어 있는지
```

## 원본과 파생 (파생 파일은 직접 고치지 않음)
| 고칠 곳 (원본) | 만들어지는 곳 (파생) | 다시 만들기 |
|---|---|---|
| `rough/src/*.js` | `rough/app.js` | `python3 tools/build_app.py` (검사: `--check`) |
| 연출 DB 시트(Claude Docs) → `rough/db/db.json` | `rough/patterns.json` · `rough/nai-stats.js` · `rough/cuts/index.min.json` | `python3 tools/build_patterns.py && python3 tools/build_nai_stats.py && python3 tools/build_index_min.py` |
| 시트 xlsx | `rough/db/*.json` 사본 | `python3 tools/sync_db.py 시트1.xlsx 시트2.xlsx` |
| SD 작업 DB(은휘 가이드 ②~⑤) | `rough/sd-db.js` 그대로 씀(빌드 없음) | — |
| 배운 동작 내보내기 파일 | `rough/learned-actions.json` | `python3 tools/merge_learned.py 파일.json` (시험 세트로 되돌림 검사 포함) |

중계 서버(`worker/`)는 사이트와 따로 Cloudflare에 배포합니다(`worker/README.md`). GitHub Pages에는 올라가지 않습니다.

## 고친 뒤 돌릴 것 (CI와 같음)
```bash
python3 tools/validate_db.py          # DB 값 검사
node rough/test_engine.js             # 엔진 단위 테스트 (소품·동작 시험 정확도 기준 포함)
python3 tools/build_app.py --check    # app.js가 rough/src 조각과 같은지
node tools/check_sfx_rules.js         # 효과음 추천 규칙
node tests/e2e/run.js [이름 일부]     # 브라우저 회귀 테스트 (Playwright 필요)
node worker/test.mjs && node worker/e2e.mjs && node worker/e2e-cors.mjs   # 사이트 비번 중계 서버(e2e-cors는 실제 CORS)
```
엔진·규칙을 고쳤으면 `node tools/eval_actions.js --all`, `node tools/eval_props.js --all`로 정확도가 떨어지지 않았는지도 봅니다. 확인용(holdout) 세트는 규칙을 고칠 때 보지 않습니다.

## 지킬 것
- 연출 값(샷·앵글·역할·감정·강도·연출명 …)은 [`docs/codebook.md`](docs/codebook.md)가 기준. 새 값은 코드표에 먼저 추가하고 씁니다.
- `cuts/`는 비공개 서브모듈. 원본 컷 이미지·작품 내용 데이터(`*.png`, `*.xlsx`, `data/`, `work/` …)는 이 저장소에 올리지 않습니다(`.gitignore`).
- 화면 표기와 코드값이 다른 용어가 있습니다. 예: 화면 '하이라이트' = 코드·DB '정점'(§46). 코드값은 바꾸지 않습니다.
- 실제 API(Anthropic·NovelAI)로 돌려 보지 못한 기능은 변경 기록에 그렇게 적습니다.
- API 키·비번 값은 코드·문서·커밋 어디에도 넣지 않습니다. 키는 Cloudflare 비밀값에만(§153). `rough/pass.js`를 고치면 planning `site/pass.js`도 같이 고칩니다.
- 사용자에게 보이는 글과 문서는 쉬운 한국어로, 기존 문서의 말투(짧은 문장, '~함/~음' 목록)를 따릅니다.

## 결정을 남기는 방법
1. 기능·규칙을 바꾸면 `docs/rough-plan.md` 끝에 `## 번호. 제목(YYYY-MM-DD)` 섹션을 추가합니다. 이전 결정을 뒤집으면 제목이나 첫 줄에 `§번호를 대체`라고 적습니다.
2. 같은 커밋에서 `docs/index.md`의 해당 영역 줄을 고칩니다(대체된 섹션은 「대체된 결정」 표로).
3. 사용자에게 같은 지적을 두 번 받았으면 아래 「배운 규칙」에 한 줄로 올릴지 물어봅니다(`/harvest`).

## 배운 규칙
사용자가 반복해서 고쳐 준 것을 한 줄씩 쌓습니다. 사용자가 승인한 것만 적고, 낡으면 지웁니다. 형식: `- 규칙 — 까닭 (YYYY-MM-DD, §번호)`

- `rough/app.js`를 직접 고치지 않고 `rough/src/` 조각을 고친 뒤 빌드한다 — CI가 둘이 다르면 실패시킴 (2026-11-29, §113)
