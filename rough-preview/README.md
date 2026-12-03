# 러프 툴 미리보기

main에 합치기 전 화면을 사이트에서 보는 폴더예요. 지금은 브랜치 `ui-conti-unified`(콘티 한 화면, §175)의 화면.

- 주소: https://360-degree-parallax.github.io/webtoon/rough-preview/
- `index.html`은 `rough/index.html` 복사본 + `<base href="../rough/">` — 데이터·다른 스크립트는 `rough/` 것을 같이 씀
- 이 폴더 것: `app.js`·`app.css`(브랜치에서 `python3 tools/build_app.py`로 만든 것)만
- 같은 사이트 주소라 저장 데이터(브라우저 저장·IndexedDB)와 사이트 비번 중계도 원래 툴과 같이 씀
- 브랜치를 main에 합치면 이 폴더는 지움
