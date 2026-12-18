/**
 * KPI 사업계획서 기준 패널 — KPI 시간당 생산량 · KPI 공정불량률 화면 상단 공용.
 *
 *   <div id="kpiPlan" data-mode="uph"></div>      (또는 data-mode="defect")
 *   <script th:src="@{/js/kpi/kpiPlan.js}"></script>
 *
 * 데이터 : /api/support/kpi_plan/monthly , /daily   (KpiPlanService — 1공장 조립 용기, 완료 차수)
 *
 * ★ 구축 전·목표·가중치는 사업계획서 1.5 핵심성과지표 값 그대로다.
 *   바꾸면 사업계획서와 어긋나므로 화면 입력칸으로 두지 않는다.
 * ★ 공식 시간당 생산량 = 양품 ÷ 근무시간(사업계획서 4573 ÷ 176 과 같은 기준).
 *   실작업시간 기준 값은 참고로 같이 보여준다.
 */
(function () {
  'use strict';

  var PLAN = {
    uph:    { name: '시간당 생산량', unit: '개/h', base: 25, target: 120, weight: 0.5, up: true },
    defect: { name: '공정 불량률',   unit: '%',    base: 6,  target: 3,   weight: 0.5, up: false }
  };

  var CSS = '' +
    '[data-kpi-plan]{flex:0 0 auto}' +
    /* 패널이 들어가면 section 높이를 넘는다. 세로 flex 라 나머지 칸이 눌려 겹치므로 줄지 않게 하고 section 스크롤에 맡긴다 */
    '.layout-contents > .section > *{flex-shrink:0}' +
    '.kp-wrap{background:#fff;border:1px solid #dde3ea;border-radius:6px;margin:0 0 14px;padding:12px 16px}' +
    '.kp-head{display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:10px}' +
    '.kp-head h3{font-size:14px;font-weight:700;color:#22303c;margin:0}' +
    '.kp-head .kp-sub{font-size:12px;color:#7a8794}' +
    '.kp-head .kp-ctl{margin-left:auto;display:flex;align-items:center;gap:6px;font-size:12px;color:#46535f}' +
    '.kp-head input[type=month]{height:28px}' +
    '.kp-head label{display:inline-flex;align-items:center;gap:4px;white-space:nowrap;margin:0}' +
    '.kp-cards{display:grid;grid-template-columns:1fr 300px;gap:12px;margin-bottom:12px}' +
    '.kp-card{border:1px solid #e4e9ef;border-radius:6px;padding:10px 14px;border-left:4px solid #c9d2e3}' +
    '.kp-card.main{border-left-color:#1f5fbf}' +
    '.kp-card .t{font-size:12px;color:#7a8794;margin-bottom:6px}' +
    '.kp-card .row{display:flex;gap:16px;align-items:flex-end;flex-wrap:wrap}' +
    '.kp-card .v{font-size:22px;font-weight:700;color:#22303c;line-height:1.1}' +
    '.kp-card .v small{font-size:12px;font-weight:500;color:#7a8794;margin-left:2px}' +
    '.kp-card .v.ok{color:#1a8a4c}.kp-card .v.bad{color:#cc2f3e}' +
    '.kp-card .l{font-size:11px;color:#8a94a4;margin-bottom:2px}' +
    '.kp-card .f{font-size:11px;color:#8a94a4;margin-top:6px}' +
    '.kp-bar{height:6px;background:#eef1f6;border-radius:3px;overflow:hidden;margin-top:6px}' +
    '.kp-bar>i{display:block;height:100%;background:#2e9e5b}' +
    '.kp-tbl{width:100%;border-collapse:collapse;font-size:12px}' +
    '.kp-tbl th,.kp-tbl td{border:1px solid #e4e9ef;padding:5px 8px;text-align:right;white-space:nowrap}' +
    '.kp-tbl th{background:#f4f6f9;color:#46535f;font-weight:600;text-align:center}' +
    '.kp-tbl td:first-child{text-align:center}' +
    '.kp-tbl tr.sum td{font-weight:700;background:#eef3f9}' +
    '.kp-tbl td.ok{color:#1a8a4c;font-weight:700}.kp-tbl td.bad{color:#cc2f3e;font-weight:700}.kp-tbl td.na{color:#b6bfc8}' +
    '.kp-tbl tr.pick{cursor:pointer}.kp-tbl tr.pick:hover td{background:#f7fafd}' +
    '.kp-note{font-size:11px;color:#8a94a4;margin-top:8px;line-height:1.6}' +
    '.kp-ev{margin-top:12px;border-top:1px dashed #dde3ea;padding-top:10px;display:none}' +
    '.kp-ev .kp-ev-h{display:flex;align-items:center;gap:8px;margin-bottom:6px;font-size:13px;font-weight:700;color:#22303c}' +
    '.kp-ev .kp-ev-h .btn{margin-left:auto}';

  function num(v) { var n = Number(String(v == null ? '' : v).replace(/,/g, '')); return isFinite(n) ? n : 0; }
  function fmt(v, d) {
    if (v == null || !isFinite(v)) return '-';
    return Number(v).toLocaleString('ko-KR', { minimumFractionDigits: d || 0, maximumFractionDigits: d || 0 });
  }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function ym(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); }

  /** 달성률(%) — 구축 전에서 목표까지 간 비율. 100 이면 목표 도달 */
  function achieve(p, act) {
    if (act == null) return null;
    return (p.up ? (act - p.base) : (p.base - act)) / Math.abs(p.target - p.base) * 100;
  }
  /** 개선율(%) — 구축 전 대비 (증가율 / 감소율) */
  function improve(p, v) {
    if (v == null) return null;
    return (p.up ? (v - p.base) : (p.base - v)) / p.base * 100;
  }
  function isOk(p, act) { return act != null && (p.up ? act >= p.target : act <= p.target); }

  function KpiPlan(el) {
    this.$el = $(el);
    this.mode = this.$el.data('mode') === 'defect' ? 'defect' : 'uph';
    this.rows = [];
    this.evGrid = null;
    this.render();
    this.search();
  }

  KpiPlan.prototype.render = function () {
    var now = new Date();
    var html =
      '<div class="kp-wrap">' +
      ' <div class="kp-head">' +
      '  <h3>사업계획서 기준 KPI · ' + PLAN[this.mode].name + '</h3>' +
      '  <span class="kp-sub">1공장 조립 용기 · 완료 실적 기준</span>' +
      '  <div class="kp-ctl">' +
      '   <input type="month" class="kp-from"> ~ <input type="month" class="kp-to">' +
      '   <label style="margin-left:8px"><input type="checkbox" class="kp-eq"> 장비 불량 포함</label>' +
      '   <a class="btn btn-delete kp-btn" style="margin-left:6px">조회</a>' +
      '  </div>' +
      ' </div>' +
      ' <div class="kp-cards"></div>' +
      ' <table class="kp-tbl"><thead></thead><tbody></tbody></table>' +
      ' <div class="kp-note"></div>' +
      ' <div class="kp-ev">' +
      '  <div class="kp-ev-h"><span class="kp-ev-t">일별 근거표</span>' +
      '   <a class="btn btn-excell kp-ev-x">엑셀 다운로드</a><a class="btn kp-ev-c">닫기</a></div>' +
      '  <div class="kp-ev-g" style="height:300px"></div>' +
      ' </div>' +
      '</div>';
    this.$el.html(html);
    // ★ 화면 section 이 세로 flex 라 감싼 칸이 높이 0 으로 눌려 아래 내용과 겹친다 — 줄지 않게 고정
    this.$el.css('flex', '0 0 auto').parent('.container-fluid').css('flex', '0 0 auto');
    this.$el.find('.kp-from').val(now.getFullYear() + '-01');
    this.$el.find('.kp-to').val(ym(now));
    if (this.mode === 'uph') this.$el.find('.kp-eq').closest('label').hide();

    var _this = this;
    this.$el.on('click', '.kp-btn', function () { _this.search(); });
    this.$el.on('change', '.kp-eq', function () { _this.draw(); if (_this.evGrid && _this.evMonth) _this.openEvidence(_this.evMonth); });
    this.$el.on('click', 'tr.pick', function () { _this.openEvidence($(this).data('ym')); });
    this.$el.on('click', '.kp-ev-c', function () { _this.$el.find('.kp-ev').hide(); });
    this.$el.on('click', '.kp-ev-x', function () {
      if (_this.evGrid) _this.evGrid.exportXlsx('KPI_근거표_' + (_this.evMonth || ''));
    });
  };

  KpiPlan.prototype.search = function () {
    var _this = this;
    var from = this.$el.find('.kp-from').val(), to = this.$el.find('.kp-to').val();
    if (!from || !to) { Alert.alert('', '조회 기간을 선택하세요.'); return; }
    AjaxUtil.getAsyncData('/api/support/kpi_plan/monthly', { start_month: from, end_month: to }, function (res) {
      if (res && res.success === false) { Alert.alert('', res.message || 'KPI 조회 실패'); }
      _this.rows = (res && res.data) ? res.data : [];
      _this.draw();
    });
  };

  /** 한 행(또는 합계) → KPI 값 */
  KpiPlan.prototype.calc = function (r) {
    var incEq = this.$el.find('.kp-eq').is(':checked');
    var good = num(r.good_qty), wh = num(r.work_hr), rh = num(r.run_hr);
    var def = num(r.reg_defect_qty) + (incEq ? num(r.eq_defect_qty) : 0);
    return {
      good: good, def: def, wh: wh, rh: rh,
      uph: (good > 0 && wh > 0) ? good / wh : null,
      uphRun: (good > 0 && rh > 0) ? good / rh : null,
      rate: (good + def) > 0 ? def / (good + def) * 100 : null,
      part: num(r.part_defect_qty),
      dflt: r.work_hr_src === 'default'
    };
  };

  KpiPlan.prototype.card = function (key, act, main, extra) {
    var p = PLAN[key], a = achieve(p, act), ok = isOk(p, act);
    var d = key === 'uph' ? 1 : 2;
    var bar = a == null ? 0 : Math.max(0, Math.min(100, a));
    return '<div class="kp-card' + (main ? ' main' : '') + '">' +
      '<div class="t">' + p.name + ' (' + p.unit + ') · 가중치 ' + p.weight + '</div>' +
      '<div class="row">' +
      ' <div><div class="l">구축 전</div><div class="v">' + fmt(p.base, 0) + '</div></div>' +
      ' <div><div class="l">목표</div><div class="v">' + fmt(p.target, 0) + '</div></div>' +
      ' <div><div class="l">실적</div><div class="v ' + (act == null ? '' : (ok ? 'ok' : 'bad')) + '">' + fmt(act, d) + '<small>' + p.unit + '</small></div></div>' +
      ' <div><div class="l">개선율 (목표 ' + fmt(improve(p, p.target), 0) + '%)</div><div class="v">' + fmt(improve(p, act), 1) + '<small>%</small></div></div>' +
      '</div>' +
      '<div class="kp-bar"><i style="width:' + bar + '%;background:' + (ok ? '#2e9e5b' : '#e05260') + '"></i></div>' +
      '<div class="f">목표 달성률 ' + fmt(a, 1) + '%' + (extra ? ' · ' + extra : '') + '</div>' +
      '</div>';
  };

  KpiPlan.prototype.draw = function () {
    var _this = this;
    var tot = { good_qty: 0, eq_defect_qty: 0, reg_defect_qty: 0, part_defect_qty: 0, work_hr: 0, run_hr: 0 };
    var anyDflt = false;
    // 실적이 있는 달만 기간 합계에 넣는다 (아직 MES 를 안 쓴 달의 근무시간이 분모를 키우지 않게)
    this.rows.forEach(function (r) {
      if (num(r.good_qty) <= 0) return;
      Object.keys(tot).forEach(function (k) { tot[k] += num(r[k]); });
      if (r.work_hr_src === 'default') anyDflt = true;
    });
    var T = this.calc(tot);
    T.dflt = anyDflt;
    var U = this.mode === 'uph';

    // ★ 화면마다 자기 지표만 — 시간당 생산량 화면은 시간당 생산량, 공정불량률 화면은 불량률
    var side = U
      ? '<div class="kp-card"><div class="t">기간 합계</div>' +
        '<div class="f">양품 ' + fmt(T.good) + '개</div>' +
        '<div class="f">근무시간 ' + fmt(T.wh, 1) + 'h' + (T.dflt ? ' *' : '') + '</div>' +
        '<div class="f">조립 실작업시간 ' + fmt(T.rh, 1) + 'h → ' + fmt(T.uphRun, 1) + '개/h (참고)</div></div>'
      : '<div class="kp-card"><div class="t">기간 합계</div>' +
        '<div class="f">양품 ' + fmt(T.good) + '개 · 용기 불량 ' + fmt(T.def) + '개</div>' +
        '<div class="f">부품 불량(참고) ' + fmt(T.part) + '개</div>' +
        '<div class="f">고무·에어밴트 등 부품 폐기는 단위가 달라 KPI 에서 분리</div></div>';
    this.$el.find('.kp-cards').html(
      (U ? this.card('uph', T.uph, true, '실작업시간 기준 ' + fmt(T.uphRun, 1) + ' 개/h (참고)')
         : this.card('defect', T.rate, true, '용기 불량 ' + fmt(T.def) + ' ÷ (양품 ' + fmt(T.good) + ' + 불량)')) + side);

    this.$el.find('.kp-tbl thead').html(U
      ? '<tr><th rowspan="2">월</th><th rowspan="2">양품</th><th colspan="3">시간당 생산량 (목표 ' + PLAN.uph.target + '개/h)</th>' +
        '<th colspan="2">참고 (조립 실작업시간)</th><th rowspan="2">근거</th></tr>' +
        '<tr><th>근무시간(h)</th><th>개/h</th><th>달성률</th><th>실작업(h)</th><th>개/h</th></tr>'
      : '<tr><th rowspan="2">월</th><th rowspan="2">양품</th><th colspan="3">공정 불량률 (목표 ' + PLAN.defect.target + '%)</th>' +
        '<th rowspan="2">부품 불량<br>(참고)</th><th rowspan="2">근거</th></tr>' +
        '<tr><th>용기 불량</th><th>불량률(%)</th><th>달성률</th></tr>');

    var body = '';
    var line = function (label, c, cls, attr) {
      var h = '<tr class="' + (cls || '') + '"' + (attr || '') + '><td>' + esc(label) + '</td><td>' + fmt(c.good) + '</td>';
      if (U) {
        var uOk = c.uph == null ? 'na' : (isOk(PLAN.uph, c.uph) ? 'ok' : 'bad');
        h += '<td>' + fmt(c.wh, 1) + (c.dflt ? '*' : '') + '</td>' +
          '<td class="' + uOk + '">' + fmt(c.uph, 1) + '</td>' +
          '<td class="' + uOk + '">' + (c.uph == null ? '-' : fmt(achieve(PLAN.uph, c.uph), 0) + '%') + '</td>' +
          '<td>' + fmt(c.rh, 1) + '</td><td>' + fmt(c.uphRun, 1) + '</td>';
      } else {
        var dOk = c.rate == null ? 'na' : (isOk(PLAN.defect, c.rate) ? 'ok' : 'bad');
        h += '<td>' + fmt(c.def) + '</td>' +
          '<td class="' + dOk + '">' + fmt(c.rate, 2) + '</td>' +
          '<td class="' + dOk + '">' + (c.rate == null ? '-' : fmt(achieve(PLAN.defect, c.rate), 0) + '%') + '</td>' +
          '<td class="na">' + fmt(c.part) + '</td>';
      }
      return h + '<td>' + (attr ? '<a>보기</a>' : '') + '</td></tr>';
    };
    // 실적(양품·불량)이 없는 달은 표에서 뺀다 — MES 를 쓰기 전 달이 줄줄이 '-' 로 나온다
    var shown = this.rows.filter(function (r) { return num(r.good_qty) > 0 || num(r.reg_defect_qty) > 0 || num(r.eq_defect_qty) > 0 || num(r.part_defect_qty) > 0; });
    if (!shown.length) body += '<tr><td colspan="8" style="text-align:center;color:#8a94a4">조회 기간에 조립 완료 실적이 없습니다.</td></tr>';
    shown.forEach(function (r) {
      body += line(r.period, _this.calc(r), 'pick', ' data-ym="' + esc(r.period) + '"');
    });
    body += line('기간 합계', T, 'sum');
    this.$el.find('.kp-tbl tbody').html(body);

    this.$el.find('.kp-note').html(U
      ? '※ 사업계획서 1.5 핵심성과지표 기준. 대상 = 1공장 조립(용기) 완료 실적. 구축 전 = 2025-12 조립 용기 4,573개 ÷ 176h = 25개/h.<br>' +
        '※ 시간당 생산량 = 양품 ÷ 근무시간(근무월력, 휴일 제외). <b>*</b> = 근무월력이 없는 달이라 평일 × 8h로 계산(공휴일 미반영). 진행 중인 달은 오늘까지.<br>' +
        '※ 실작업시간 기준 값은 참고용(조립 설비 가동 구간 합). 기간 합계는 실적이 있는 달만 더한다. 월을 누르면 일별 근거표가 나온다.'
      : '※ 사업계획서 1.5 핵심성과지표 기준. 대상 = 1공장 조립(용기) 완료 실적. 구축 전 = 2025-12 조립 용기 불량 296 ÷ 4,573 = 6%.<br>' +
        '※ 공정 불량률 = 용기 불량 ÷ (양품 + 용기 불량) × 100. 용기 불량 = 조립 공정 부적합 등록(확정) 중 조립 산출품(용기)' +
        (this.$el.find('.kp-eq').is(':checked') ? ' + 자동조립기 불량 카운트.' : '. 자동조립기 불량 카운트는 「장비 불량 포함」을 켜면 더한다.') +
        '<br>※ 고무·에어밴트 등 부품 폐기는 단위가 달라 「부품 불량(참고)」로 따로 표시. 기간 합계는 실적이 있는 달만 더한다. 월을 누르면 일별 근거표가 나온다.');
  };

  KpiPlan.prototype.openEvidence = function (month) {
    var _this = this;
    this.evMonth = month;
    var $ev = this.$el.find('.kp-ev').show();
    $ev.find('.kp-ev-t').text(month + ' 일별 근거표 (조립 용기)');
    if (!this.evGrid) {
      this.evGrid = new EditTable(this.$el.find('.kp-ev-g')[0], {
        readOnly: true,
        footerLabel: '합계',
        columns: this.mode === 'uph' ? [
          { key: 'period', header: '작업일', width: 100, align: 'center' },
          { key: 'mat_names', header: '품목', width: '1*', align: 'left' },
          { key: 'produce_cnt', header: '차수', width: 60, format: 'n0', sum: true },
          { key: 'good_qty', header: '양품', width: 90, format: 'n0', sum: true },
          { key: 'work_hr', header: '근무시간(h)', width: 90, format: 'n2', sum: true },
          { key: 'uph', header: '개/h(근무)', width: 90, format: 'n2' },
          { key: 'run_hr', header: '실작업(h)', width: 90, format: 'n2', sum: true },
          { key: 'uph_run', header: '개/h(실작업)', width: 100, format: 'n2' }
        ] : [
          { key: 'period', header: '작업일', width: 100, align: 'center' },
          { key: 'mat_names', header: '품목', width: '1*', align: 'left' },
          { key: 'produce_cnt', header: '차수', width: 60, format: 'n0', sum: true },
          { key: 'good_qty', header: '양품', width: 90, format: 'n0', sum: true },
          { key: 'reg_defect_qty', header: '용기 불량', width: 90, format: 'n0', sum: true },
          { key: 'eq_defect_qty', header: '장비 불량', width: 80, format: 'n0', sum: true },
          { key: 'defect_qty', header: '불량(집계)', width: 90, format: 'n0', sum: true },
          { key: 'rate', header: '불량률(%)', width: 90, format: 'n2' },
          { key: 'part_defect_qty', header: '부품 불량(참고)', width: 110, format: 'n0', sum: true }
        ]
      });
    }
    AjaxUtil.getAsyncData('/api/support/kpi_plan/daily', { month: month }, function (res) {
      var list = (res && res.data) ? res.data : [];
      list = list.filter(function (r) { return num(r.good_qty) > 0 || num(r.reg_defect_qty) > 0 || num(r.eq_defect_qty) > 0 || num(r.part_defect_qty) > 0 || num(r.work_hr) > 0; });
      list.forEach(function (r) {
        var c = _this.calc(r);
        r.defect_qty = c.def;
        r.uph = c.uph;
        r.uph_run = c.uphRun;
        r.rate = c.rate;
      });
      _this.evGrid.setData(list);
    });
  };

  window.KpiPlan = KpiPlan;
  $(function () {
    if (!document.getElementById('kp-style')) {
      var st = document.createElement('style'); st.id = 'kp-style'; st.textContent = CSS; document.head.appendChild(st);
    }
    $('[data-kpi-plan]').each(function () { this._kpiPlan = new KpiPlan(this); });
  });
})();
