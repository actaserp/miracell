/**
 * MiniChart — 위즈모 FlexChart / FlexPie 대신 쓰는 작은 SVG 차트 (2026-12-01)
 *
 * 왜 : 위즈모 라이선스 키가 actascld.co.kr 용이라 mes.miracell.co.kr 에서는 라이선스 창이 뜬다.
 *      남은 위즈모는 차트뿐이라(주간납품현황 · 공정불량률) 같은 사용법으로 바꿔 끼운다.
 *
 * 사용 (위즈모와 거의 같다)
 *   const c = new MiniChart('#el', {
 *     bindingX: 'label',
 *     chartType: 'column',                     // column | line | linesymbols  (시리즈 기본값)
 *     series: [{name:'수주', binding:'plan'},   // 시리즈마다 chartType · axisY:{position:'right', min, max, format, title}
 *              {name:'실적', binding:'act', chartType:'line'}],
 *     legend: {position:'bottom'},             // bottom | right | none
 *     palette: ['#C9D6EA', '#1f5fbf'],
 *     axisY: {format:'n0', min:0, title:'%'},
 *     itemsSource: []
 *   });
 *   c.itemsSource = rows;        // 데이터 넣으면 다시 그린다
 *   c.refresh();                 // 크기 바뀐 뒤 다시 그리기 (자동으로도 따라감)
 *
 *   const p = new MiniPie('#el', {bindingName:'label', binding:'value', innerRadius:0.5,
 *                                 legend:{position:'right'}, palette:[...]});
 */
(function (W) {
  'use strict';
  var NS = 'http://www.w3.org/2000/svg';

  function el(tag, attrs, parent) {
    var e = document.createElementNS(NS, tag);
    for (var k in attrs) if (attrs[k] != null) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }
  function host(sel) { return typeof sel === 'string' ? document.querySelector(sel) : sel; }
  function num(v) { var x = parseFloat(v); return isNaN(x) ? 0 : x; }
  function fmt(v, f) {
    var d = 0;
    if (f && /^n(\d)$/.test(f)) d = +f.slice(1);
    return Number(v).toLocaleString('ko-KR', {minimumFractionDigits: d, maximumFractionDigits: d});
  }
  /** 보기 좋은 눈금 (0 · 1 · 2 · 5 배수) */
  function niceMax(mx) {
    if (mx <= 0) return 1;
    var p = Math.pow(10, Math.floor(Math.log10(mx))), r = mx / p;
    var n = r <= 1 ? 1 : r <= 2 ? 2 : r <= 2.5 ? 2.5 : r <= 5 ? 5 : 10;
    return n * p;
  }
  function tip(svgHost) {
    var t = svgHost.querySelector('.mc-tip');
    if (!t) {
      t = document.createElement('div');
      t.className = 'mc-tip';
      t.style.cssText = 'position:absolute;pointer-events:none;background:rgba(30,40,55,.92);color:#fff;' +
        'font-size:12px;padding:4px 8px;border-radius:6px;white-space:nowrap;display:none;z-index:5';
      svgHost.appendChild(t);
    }
    return t;
  }
  function bindTip(node, hostEl, text) {
    node.addEventListener('mousemove', function (e) {
      var t = tip(hostEl), r = hostEl.getBoundingClientRect();
      t.textContent = text; t.style.display = 'block';
      t.style.left = (e.clientX - r.left + 10) + 'px'; t.style.top = (e.clientY - r.top - 28) + 'px';
    });
    node.addEventListener('mouseleave', function () { tip(hostEl).style.display = 'none'; });
  }
  function watch(self) {
    if (typeof ResizeObserver === 'undefined') { W.addEventListener('resize', function () { self.refresh(); }); return; }
    var lw = 0, lh = 0, tm = null;
    new ResizeObserver(function (en) {
      var w = Math.round(en[0].contentRect.width), h = Math.round(en[0].contentRect.height);
      if (w === lw && h === lh) return;
      lw = w; lh = h; clearTimeout(tm); tm = setTimeout(function () { self.refresh(); }, 60);
    }).observe(self.hostElement);
  }

  /* ───────────── 막대 · 꺾은선 ───────────── */
  function MiniChart(sel, o) {
    this.hostElement = host(sel);
    this.o = o || {};
    this._items = o.itemsSource || [];
    if (getComputedStyle(this.hostElement).position === 'static') this.hostElement.style.position = 'relative';
    watch(this);
    this.refresh();
  }
  Object.defineProperty(MiniChart.prototype, 'itemsSource', {
    get: function () { return this._items; },
    set: function (v) { this._items = Array.isArray(v) ? v : []; this.refresh(); }
  });
  MiniChart.prototype.invalidate = function () { this.refresh(); };
  MiniChart.prototype.refresh = function () {
    var h = this.hostElement, o = this.o, rows = this._items || [];
    h.querySelectorAll('svg, .mc-legend, .mc-empty').forEach(function (n) { n.remove(); });
    var W0 = h.clientWidth || 300, H0 = h.clientHeight || 200;
    var series = (o.series || []).map(function (s, i) {
      return {name: s.name, binding: s.binding, type: (s.chartType || o.chartType || 'column').toLowerCase(),
              right: !!(s.axisY && s.axisY.position === 'right'), ax: s.axisY || {},
              color: (o.palette || [])[i] || ['#1f5fbf', '#c0392b', '#2e9e5b', '#F0A741'][i % 4]};
    });
    var legPos = (o.legend && o.legend.position) || 'bottom';
    var showLeg = legPos !== 'none' && series.length > 1;
    var hasRight = series.some(function (s) { return s.right; });
    var ay = o.axisY || {};
    var padL = 44 + (ay.title ? 12 : 0), padR = hasRight ? 44 : 12, padT = 10, padB = 26 + (showLeg && legPos === 'bottom' ? 22 : 0);
    if (showLeg && legPos === 'right') padR += 90;
    var pw = Math.max(10, W0 - padL - padR), ph = Math.max(10, H0 - padT - padB);
    var svg = el('svg', {width: W0, height: H0, style: 'display:block;font-family:inherit'}, h);

    if (!rows.length) {
      var em = document.createElement('div');
      em.className = 'mc-empty';
      em.style.cssText = 'position:absolute;inset:0;display:flex;align-items:center;justify-content:center;color:#bbb;font-size:12px';
      em.textContent = '데이터 없음';
      h.appendChild(em);
    }

    function range(list, ax) {
      var mx = 0, mn = 0;
      list.forEach(function (s) { rows.forEach(function (r) { var v = num(r[s.binding]); if (v > mx) mx = v; if (v < mn) mn = v; }); });
      var lo = ax.min != null ? ax.min : Math.min(0, mn), hi = ax.max != null ? ax.max : niceMax(mx * 1.08);
      if (hi <= lo) hi = lo + 1;
      return {lo: lo, hi: hi};
    }
    var L = range(series.filter(function (s) { return !s.right; }), ay);
    var rAx = (series.filter(function (s) { return s.right; })[0] || {}).ax || {};
    var R = hasRight ? range(series.filter(function (s) { return s.right; }), rAx) : null;
    function yOf(v, rg) { return padT + ph - (num(v) - rg.lo) / (rg.hi - rg.lo) * ph; }

    // 눈금 · 격자
    var ticks = 5;
    for (var t = 0; t <= ticks; t++) {
      var v = L.lo + (L.hi - L.lo) * t / ticks, y = yOf(v, L);
      el('line', {x1: padL, x2: padL + pw, y1: y, y2: y, stroke: t === 0 ? '#c9ced6' : '#eef0f3'}, svg);
      el('text', {x: padL - 6, y: y + 4, 'text-anchor': 'end', 'font-size': 11, fill: '#7a8391'}, svg).textContent = fmt(v, ay.format);
      if (R) {
        var rv = R.lo + (R.hi - R.lo) * t / ticks;
        el('text', {x: padL + pw + 6, y: y + 4, 'font-size': 11, fill: '#7a8391'}, svg).textContent = fmt(rv, rAx.format);
      }
    }
    if (ay.title) el('text', {x: 10, y: padT + ph / 2, 'font-size': 11, fill: '#7a8391', 'text-anchor': 'middle',
      transform: 'rotate(-90 10 ' + (padT + ph / 2) + ')'}, svg).textContent = ay.title;

    // X 라벨
    var n = rows.length, band = n ? pw / n : pw, step = Math.max(1, Math.ceil(n / Math.max(1, Math.floor(pw / 46))));
    rows.forEach(function (r, i) {
      if (i % step) return;
      el('text', {x: padL + band * (i + .5), y: padT + ph + 16, 'text-anchor': 'middle', 'font-size': 11, fill: '#5b6472'}, svg)
        .textContent = String(r[o.bindingX] == null ? '' : r[o.bindingX]);
    });

    // 막대
    var cols = series.filter(function (s) { return s.type === 'column'; });
    var gw = band * 0.7, bw = cols.length ? gw / cols.length : 0;
    cols.forEach(function (s, ci) {
      var rg = s.right ? R : L;
      rows.forEach(function (r, i) {
        var v = num(r[s.binding]), y = yOf(Math.max(v, rg.lo), rg), y0 = yOf(Math.max(0, rg.lo), rg);
        var x = padL + band * i + (band - gw) / 2 + bw * ci;
        var rect = el('rect', {x: x, y: Math.min(y, y0), width: Math.max(1, bw - 2), height: Math.max(0, Math.abs(y0 - y)),
                               fill: s.color, rx: 2}, svg);
        bindTip(rect, h, (r[o.bindingX] || '') + ' · ' + s.name + ' ' + fmt(v, (s.ax.format || ay.format)));
      });
    });
    // 선
    series.filter(function (s) { return s.type !== 'column'; }).forEach(function (s) {
      var rg = s.right ? R : L, pts = rows.map(function (r, i) { return [padL + band * (i + .5), yOf(r[s.binding], rg)]; });
      if (pts.length) el('polyline', {points: pts.map(function (p) { return p.join(','); }).join(' '), fill: 'none',
        stroke: s.color, 'stroke-width': 2}, svg);
      pts.forEach(function (p, i) {
        var dot = el('circle', {cx: p[0], cy: p[1], r: s.type === 'linesymbols' ? 3.5 : 2.5, fill: '#fff', stroke: s.color, 'stroke-width': 2}, svg);
        bindTip(dot, h, (rows[i][o.bindingX] || '') + ' · ' + s.name + ' ' + fmt(rows[i][s.binding], (s.ax.format || ay.format)));
      });
    });

    // 범례
    if (showLeg) {
      var lg = document.createElement('div');
      lg.className = 'mc-legend';
      lg.style.cssText = legPos === 'right'
        ? 'position:absolute;right:4px;top:8px;display:flex;flex-direction:column;gap:4px;font-size:12px;color:#4a5260'
        : 'position:absolute;left:0;right:0;bottom:2px;display:flex;justify-content:center;gap:14px;font-size:12px;color:#4a5260';
      lg.innerHTML = series.map(function (s) {
        var mark = s.type === 'column'
          ? '<i style="display:inline-block;width:10px;height:10px;border-radius:2px;background:' + s.color + '"></i>'
          : '<i style="display:inline-block;width:14px;height:2px;background:' + s.color + ';vertical-align:middle"></i>';
        return '<span style="display:inline-flex;align-items:center;gap:5px">' + mark + s.name + '</span>';
      }).join('');
      h.appendChild(lg);
    }
  };

  /* ───────────── 원(도넛) ───────────── */
  function MiniPie(sel, o) {
    this.hostElement = host(sel);
    this.o = o || {};
    this._items = o.itemsSource || [];
    if (getComputedStyle(this.hostElement).position === 'static') this.hostElement.style.position = 'relative';
    watch(this);
    this.refresh();
  }
  Object.defineProperty(MiniPie.prototype, 'itemsSource', {
    get: function () { return this._items; },
    set: function (v) { this._items = Array.isArray(v) ? v : []; this.refresh(); }
  });
  MiniPie.prototype.invalidate = function () { this.refresh(); };
  MiniPie.prototype.refresh = function () {
    var h = this.hostElement, o = this.o, rows = (this._items || []).filter(function (r) { return num(r[o.binding]) > 0; });
    h.querySelectorAll('svg, .mc-legend, .mc-empty').forEach(function (n) { n.remove(); });
    var pal = o.palette || ['#1f5fbf', '#4A87D8', '#8FB2E8', '#2e9e5b', '#F0A741', '#c0392b'];
    var W0 = h.clientWidth || 300, H0 = h.clientHeight || 200;
    var legRight = !o.legend || o.legend.position !== 'none';
    var cw = legRight ? Math.max(120, W0 - 130) : W0;
    var R = Math.max(10, Math.min(cw, H0) / 2 - 8), cx = cw / 2, cy = H0 / 2, ir = R * (o.innerRadius || 0);
    var svg = el('svg', {width: W0, height: H0, style: 'display:block'}, h);
    var total = rows.reduce(function (a, r) { return a + num(r[o.binding]); }, 0);
    if (!total) {
      var em = document.createElement('div');
      em.className = 'mc-empty';
      em.style.cssText = 'position:absolute;inset:0;display:flex;align-items:center;justify-content:center;color:#bbb;font-size:12px';
      em.textContent = '데이터 없음';
      h.appendChild(em);
      return;
    }
    var a0 = -Math.PI / 2;
    rows.forEach(function (r, i) {
      var v = num(r[o.binding]), a1 = a0 + v / total * Math.PI * 2, big = (a1 - a0) > Math.PI ? 1 : 0;
      var p = function (rad, a) { return [cx + rad * Math.cos(a), cy + rad * Math.sin(a)]; };
      var d;
      if (rows.length === 1) {
        d = 'M' + (cx - R) + ',' + cy + 'a' + R + ',' + R + ' 0 1,0 ' + (2 * R) + ',0a' + R + ',' + R + ' 0 1,0 ' + (-2 * R) + ',0' +
            (ir ? 'M' + (cx - ir) + ',' + cy + 'a' + ir + ',' + ir + ' 0 1,1 ' + (2 * ir) + ',0a' + ir + ',' + ir + ' 0 1,1 ' + (-2 * ir) + ',0' : '');
      } else {
        var o1 = p(R, a0), o2 = p(R, a1);
        if (ir) {
          var i1 = p(ir, a1), i2 = p(ir, a0);
          d = 'M' + o1 + 'A' + R + ',' + R + ' 0 ' + big + ',1 ' + o2 + 'L' + i1 + 'A' + ir + ',' + ir + ' 0 ' + big + ',0 ' + i2 + 'Z';
        } else {
          d = 'M' + cx + ',' + cy + 'L' + o1 + 'A' + R + ',' + R + ' 0 ' + big + ',1 ' + o2 + 'Z';
        }
      }
      var path = el('path', {d: d, fill: pal[i % pal.length], stroke: '#fff', 'stroke-width': 1.5, 'fill-rule': 'evenodd'}, svg);
      bindTip(path, h, r[o.bindingName] + ' ' + fmt(v) + ' (' + (Math.round(v / total * 1000) / 10) + '%)');
      a0 = a1;
    });
    if (legRight) {
      var lg = document.createElement('div');
      lg.className = 'mc-legend';
      lg.style.cssText = 'position:absolute;right:4px;top:50%;transform:translateY(-50%);display:flex;flex-direction:column;gap:5px;font-size:12px;color:#4a5260;max-width:124px';
      lg.innerHTML = rows.map(function (r, i) {
        return '<span style="display:flex;align-items:center;gap:6px"><i style="flex:0 0 10px;height:10px;border-radius:2px;background:' +
          pal[i % pal.length] + '"></i><span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + r[o.bindingName] + '</span></span>';
      }).join('');
      h.appendChild(lg);
    }
  };

  W.MiniChart = MiniChart;
  W.MiniPie = MiniPie;
})(window);
