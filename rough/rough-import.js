/* 러프 원고 불러오기 — 그림만으로 하는 1차 분석(브라우저 캔버스)
   세로로 긴 러프(흰 바탕에 컷 그림 + 컷 사이 연출 메모 글)를 가로줄 단위로 훑어
   - 빈 줄(거의 흰색)이 이어지는 곳에서 덩어리를 나눔
   - 덩어리마다: 그림 컷(panel) / 글(text, 연출 메모·제목) / 회색 면(fill, 어둠·그라데이션) 판단
   - 덩어리 높이 = 컷 길이, 덩어리 사이 빈 칸 = 컷 간격
   그 뒤 Claude가 덩어리 번호와 그림을 함께 보고 컷마다 샷·앵글·인물·동작·대사·메모를 읽음(claude.js analyzeRough)
   브라우저 전용(window.RoughImport) */
(function (A) {
  'use strict';
  const W = 400; // 분석용 너비

  function loadImage(src) {
    return new Promise((ok, no) => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => no(new Error('그림을 읽지 못했어요')); im.src = src; });
  }

  // 한 장(세로로 긴 그림)을 덩어리로 나눔 → { w, h, blocks:[{id, y0, y1, x0, x1, kind, ink, gray}] } (좌표는 원본 픽셀)
  function segment(im, opt = {}) {
    const k = W / im.naturalWidth, H = Math.max(1, Math.round(im.naturalHeight * k));
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); g.drawImage(im, 0, 0, W, H);
    const d = g.getImageData(0, 0, W, H).data;
    const rows = new Array(H);
    for (let y = 0; y < H; y++) {
      let dark = 0, sum = 0, gray = 0, x0 = W, x1 = -1, run = 0, best = 0;
      for (let x = 0; x < W; x++) {
        const i = (y * W + x) * 4, v = (d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11);
        sum += v; if (v < 200) { dark++; if (x < x0) x0 = x; x1 = x; run++; if (run > best) best = run; } else run = 0;
        if (v > 40 && v < 225) gray++;
      }
      rows[y] = { dark, mean: sum / W, gray, x0, x1, run: best };
    }
    const blankRow = r => r.dark <= Math.max(1, W * 0.004) && r.mean > 246;
    const minGap = opt.minGap || 6;
    // 빈 줄이 minGap 이상 이어지면 끊음
    const spans = []; let s = -1, blank = 0;
    for (let y = 0; y < H; y++) {
      if (blankRow(rows[y])) { blank++; if (s >= 0 && blank >= minGap) { spans.push([s, y - blank + 1]); s = -1; } }
      else { if (s < 0) s = y; blank = 0; }
    }
    if (s >= 0) spans.push([s, H]);
    // 컷 테두리(가로로 거의 꽉 찬 선)가 있으면 그 바깥의 글(연출 메모)을 따로 떼어 냄
    const isLine = r => r.run >= W * 0.5;  // 끊기지 않고 너비 절반 넘게 이어진 선(글자는 사이가 떠서 아님)
    const pieces = [];
    for (const [a, b] of spans) {
      let top = -1, bot = -1;
      for (let y = a; y < b; y++) if (isLine(rows[y])) { if (top < 0) top = y; bot = y; }
      const inkIn = (y0, y1) => { let n = 0; for (let y = y0; y < y1; y++) n += rows[y].dark; return n; };
      if (top >= 0 && bot - top > 20) {
        if (top - a > 6 && inkIn(a, top - 2) > 0) pieces.push([a, top - 2]);
        pieces.push([top, bot + 1]);
        if (b - bot > 6 && inkIn(bot + 2, b) > 0) pieces.push([bot + 2, b]);
      } else pieces.push([a, b]);
    }
    const blocks = pieces.filter(([a, b]) => b - a >= 3).map(([a, b], n) => {
      let dark = 0, gray = 0, x0 = W, x1 = -1, wide = 0, hasLine = false;
      for (let y = a; y < b; y++) { const r = rows[y]; dark += r.dark; gray += r.gray; if (isLine(r)) hasLine = true; if (r.x1 >= 0) { x0 = Math.min(x0, r.x0); x1 = Math.max(x1, r.x1); } if (r.x1 - r.x0 > W * 0.8) wide++; }
      const h = b - a, area = h * W, ink = dark / area, grayR = gray / area, span = (x1 - x0 + 1) / W;
      // 글: 낮고(한두 줄) 가로로 좁거나 잉크가 듬성듬성 · 회색 면: 회색 화소가 많음 · 나머지: 그림 컷
      const kind = h <= 6 && wide >= h - 1 ? 'rule' : grayR > 0.35 && h > 30 ? 'fill' : (h < 30 && !hasLine) || (h < 46 && (span < 0.92 || ink < 0.08) && wide < h * 0.5) ? 'text' : 'panel';
      return { id: 0, y0: Math.round(a / k), y1: Math.round(b / k), x0: Math.round(Math.max(0, x0) / k), x1: Math.round((x1 + 1) / k), kind, ink: +ink.toFixed(3), gray: +grayR.toFixed(3) };
    });
    // 아주 가까운 그림 조각(같은 컷이 빈 줄로 잠깐 끊긴 것)은 붙임: 사이 빈 칸이 너비의 4% 미만이고 둘 다 그림
    const merged = [];
    for (const b of blocks.filter(b => b.kind !== 'rule')) {
      const p = merged[merged.length - 1];
      if (p && p.kind !== 'text' && b.kind !== 'text' && (b.y0 - p.y1) < im.naturalWidth * 0.04) { p.y1 = b.y1; p.x0 = Math.min(p.x0, b.x0); p.x1 = Math.max(p.x1, b.x1); if (b.kind === 'fill') p.kind = p.kind === 'fill' ? 'fill' : 'panel'; }
      else merged.push({ ...b });
    }
    merged.forEach((b, n) => { b.id = n + 1; });
    return { w: im.naturalWidth, h: im.naturalHeight, blocks: merged };
  }

  // 덩어리 하나를 잘라 JPEG dataURL(너비 maxW 이하)
  function crop(im, b, maxW = 768, pad = 0) {
    const y0 = Math.max(0, b.y0 - pad), y1 = Math.min(im.naturalHeight, b.y1 + pad), x0 = Math.max(0, (b.x0 ?? 0) - pad), x1 = Math.min(im.naturalWidth, (b.x1 ?? im.naturalWidth) + pad);
    const w = x1 - x0, h = y1 - y0, s = Math.min(1, maxW / w);
    const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * s)); c.height = Math.max(1, Math.round(h * s));
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, x0, y0, w, h, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.85);
  }

  // Claude에 보낼 조각: 너비 maxW로 줄이고, 높이 maxH를 넘으면 덩어리 사이 빈 칸에서 끊음 → [{data(base64 jpeg), y0, y1, blocks:[id…]}]
  function chunks(im, seg, maxW = 720, maxH = 1800) {
    const s = Math.min(1, maxW / im.naturalWidth), lim = maxH / s, out = [];
    let start = 0, ids = [];
    const cut = end => { if (end <= start) return; const c = document.createElement('canvas'); c.width = Math.round(im.naturalWidth * s); c.height = Math.max(1, Math.round((end - start) * s));
      const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, start, im.naturalWidth, end - start, 0, 0, c.width, c.height);
      out.push({ data: c.toDataURL('image/jpeg', 0.82).split(',')[1], y0: start, y1: end, blocks: ids }); start = end; ids = []; };
    seg.blocks.forEach((b, n) => {
      if (b.y1 - start > lim && ids.length) cut(Math.round((seg.blocks[n - 1].y1 + b.y0) / 2));
      ids.push(b.id);
    });
    cut(im.naturalHeight);
    return out;
  }

  Object.assign(A, { loadImage, segment, crop, chunks });
})(window.RoughImport = {});
