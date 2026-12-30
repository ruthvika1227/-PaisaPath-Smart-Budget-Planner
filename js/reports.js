/* ============================================================
   PaisaPath – Reports Page
   Month selection, Income vs Expenses bar chart (SVG),
   Category-wise expense breakdown donut + table (SVG).
   No external chart library required; works offline & file://.
   ============================================================ */

(function () {
  'use strict';

  window.PaisaPath = window.PaisaPath || {};
  window.PaisaPath.Pages = window.PaisaPath.Pages || {};

  const Calc = window.PaisaPath.Calc;

  let selectedMonth = null;

  function getSelectedMonth() {
    if (!selectedMonth || !Calc.isValidMonthKey(selectedMonth)) {
      selectedMonth = Calc.getCurrentMonthKey();
    }
    return selectedMonth;
  }

  function niceAxisMax(maxValue) {
    if (maxValue <= 0) return 1000;
    const magnitude = Math.pow(10, Math.floor(Math.log10(maxValue)));
    const normalized = maxValue / magnitude;
    if (normalized <= 1) return magnitude;
    if (normalized <= 2) return 2 * magnitude;
    if (normalized <= 2.5) return 2.5 * magnitude;
    if (normalized <= 5) return 5 * magnitude;
    return 10 * magnitude;
  }

  function formatCompact(value, currency) {
    const abs = Math.abs(value);
    const info = window.PaisaPath.Constants.CURRENCIES[currency] || window.PaisaPath.Constants.CURRENCIES.INR;
    if (currency === 'INR') {
      if (abs >= 100000) return info.symbol + (value / 100000).toFixed(1).replace(/\.0$/, '') + 'L';
      if (abs >= 1000) return info.symbol + (value / 1000).toFixed(1).replace(/\.0$/, '') + 'k';
    } else {
      if (abs >= 1000000) return info.symbol + (value / 1000000).toFixed(1).replace(/\.0$/, '') + 'M';
      if (abs >= 1000) return info.symbol + (value / 1000).toFixed(1).replace(/\.0$/, '') + 'k';
    }
    return info.symbol + Math.round(value);
  }

  function buildBarChartSvg(series, activeMonthKey, currency, esc) {
    const W = 560;
    const H = 265;
    const padL = 56;
    const padR = 16;
    const padT = 18;
    const padB = 42;
    const innerW = W - padL - padR;
    const innerH = H - padT - padB;

    let rawMax = 0;
    series.forEach(function (pt) {
      rawMax = Math.max(rawMax, pt.income, pt.expense);
    });
    const maxVal = niceAxisMax(rawMax);
    const ticks = 4;

    let gridSvg = '';
    for (let t = 0; t <= ticks; t++) {
      const val = (maxVal / ticks) * t;
      const y = padT + innerH - (innerH * t) / ticks;
      gridSvg +=
        '<line x1="' + padL + '" y1="' + y.toFixed(1) + '" x2="' + (W - padR) + '" y2="' + y.toFixed(1) + '" stroke="#EAE6DA" stroke-width="1" />' +
        '<text x="' + (padL - 8) + '" y="' + (y + 4).toFixed(1) + '" text-anchor="end" fill="#7C8781" font-size="11">' + esc(formatCompact(val, currency)) + '</text>';
    }

    const groupW = innerW / series.length;
    const barW = Math.min(22, Math.max(10, groupW * 0.28));
    const gap = 5;

    let barsSvg = '';
    series.forEach(function (pt, idx) {
      const cx = padL + groupW * idx + groupW / 2;
      const incH = maxVal > 0 ? (pt.income / maxVal) * innerH : 0;
      const expH = maxVal > 0 ? (pt.expense / maxVal) * innerH : 0;
      const incY = padT + innerH - incH;
      const expY = padT + innerH - expH;
      const isSelected = pt.monthKey === activeMonthKey;

      if (isSelected) {
        barsSvg += '<rect x="' + (padL + groupW * idx + 4).toFixed(1) + '" y="' + padT + '" width="' + (groupW - 8).toFixed(1) + '" height="' + innerH + '" rx="8" fill="#F2F0E8" />';
      }

      const incX = cx - barW - gap / 2;
      const expX = cx + gap / 2;

      barsSvg +=
        '<g class="bar-group" data-tooltip-idx="' + idx + '" style="cursor:pointer;">' +
          '<rect x="' + (padL + groupW * idx).toFixed(1) + '" y="' + padT + '" width="' + groupW.toFixed(1) + '" height="' + innerH + '" fill="transparent" />' +
          '<rect x="' + incX.toFixed(1) + '" y="' + incY.toFixed(1) + '" width="' + barW.toFixed(1) + '" height="' + Math.max(incH, pt.income > 0 ? 2 : 0).toFixed(1) + '" rx="4" fill="#16794B" />' +
          '<rect x="' + expX.toFixed(1) + '" y="' + expY.toFixed(1) + '" width="' + barW.toFixed(1) + '" height="' + Math.max(expH, pt.expense > 0 ? 2 : 0).toFixed(1) + '" rx="4" fill="#C53030" />' +
        '</g>' +
        '<text x="' + cx.toFixed(1) + '" y="' + (H - 16) + '" text-anchor="middle" fill="' + (isSelected ? '#123524' : '#58655E') + '" font-size="11.5" font-weight="' + (isSelected ? '700' : '500') + '">' + esc(pt.shortLabel) + '</text>';
    });

    return '<svg viewBox="0 0 ' + W + ' ' + H + '" class="chart-svg" role="img" aria-label="Monthly income versus expenses bar chart">' +
      gridSvg +
      barsSvg +
      '<line x1="' + padL + '" y1="' + (padT + innerH) + '" x2="' + (W - padR) + '" y2="' + (padT + innerH) + '" stroke="#D3CEC0" stroke-width="1" />' +
    '</svg>';
  }

  function buildDonutSvg(breakdown, totalExpenses, fmt, esc) {
    const size = 196;
    const cx = size / 2;
    const cy = size / 2;
    const radius = 74;
    const strokeW = 26;
    const circumference = 2 * Math.PI * radius;

    let offset = 0;
    const segments = breakdown.map(function (item) {
      const fraction = totalExpenses > 0 ? item.amount / totalExpenses : 0;
      const dashLen = fraction * circumference;
      const seg = '<circle cx="' + cx + '" cy="' + cy + '" r="' + radius + '" fill="none" stroke="' + item.color + '" stroke-width="' + strokeW + '" stroke-dasharray="' + dashLen.toFixed(2) + ' ' + circumference.toFixed(2) + '" stroke-dashoffset="' + (-offset).toFixed(2) + '" transform="rotate(-90 ' + cx + ' ' + cy + ')">' +
        '<title>' + esc(item.category) + ': ' + esc(fmt(item.amount)) + ' (' + item.percent + '%)</title>' +
      '</circle>';
      offset += dashLen;
      return seg;
    }).join('');

    return '<div class="donut-wrap">' +
      '<svg viewBox="0 0 ' + size + ' ' + size + '" width="' + size + '" height="' + size + '" role="img" aria-label="Category expense breakdown chart">' +
        '<circle cx="' + cx + '" cy="' + cy + '" r="' + radius + '" fill="none" stroke="#EFECE3" stroke-width="' + strokeW + '" />' +
        segments +
      '</svg>' +
      '<div class="donut-center">' +
        '<span class="donut-center-label">Total Spent</span>' +
        '<span class="donut-center-value">' + fmt(totalExpenses) + '</span>' +
      '</div>' +
    '</div>';
  }

  function render(ctx) {
    const state = ctx.state;
    const currency = state.settings.currency;
    const monthKey = getSelectedMonth();
    const summary = Calc.getMonthSummary(state, monthKey);
    const series = Calc.getMultiMonthSeries(state, monthKey, 6);
    const availableMonths = Calc.getAvailableMonths(state);
    const esc = ctx.escapeHtml;
    const fmt = function (val) { return Calc.formatCurrency(val, currency); };

    ctx.setTopbar(
      'Reports',
      'Compare income, expenses, and category trends for ' + summary.monthLabel,
      '<div class="month-switcher">' +
        '<button type="button" class="icon-btn" id="repPrevMonthBtn" aria-label="Previous month">' + ctx.icons.chevronLeft + '</button>' +
        '<input type="month" class="form-input" id="repMonthInput" value="' + esc(monthKey) + '" aria-label="Select report month" />' +
        '<button type="button" class="icon-btn" id="repNextMonthBtn" aria-label="Next month">' + ctx.icons.chevronRight + '</button>' +
      '</div>'
    );

    const savingsRate = summary.monthlyIncome > 0
      ? Math.round((summary.netCashFlow / summary.monthlyIncome) * 1000) / 10
      : null;

    const fixedShare = summary.monthlyExpenses > 0
      ? Math.round((summary.fixedExpenses / summary.monthlyExpenses) * 100)
      : 0;
    const variableShare = summary.monthlyExpenses > 0
      ? Math.max(0, 100 - fixedShare)
      : 0;

    // Quick jump pills if there are multiple months recorded
    let quickMonthsHtml = '';
    if (availableMonths.length > 1) {
      quickMonthsHtml = '<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">' +
        '<span style="font-size:0.8rem;color:var(--text-muted);font-weight:600;">Recorded months:</span>' +
        availableMonths.slice(0, 6).map(function (mk) {
          const isActive = mk === monthKey;
          return '<button type="button" class="btn btn-sm ' + (isActive ? 'btn-primary' : 'btn-secondary') + '" data-jump-month="' + esc(mk) + '">' +
            esc(Calc.formatMonthLabel(mk, true)) +
          '</button>';
        }).join('') +
      '</div>';
    }

    // Category Breakdown Section
    let categorySectionHtml = '';
    if (summary.categoryBreakdown.length === 0) {
      categorySectionHtml =
        '<div class="empty-state" style="padding:32px 16px;">' +
          '<h3 class="empty-title">No expenses in ' + esc(summary.monthLabel) + '</h3>' +
          '<p class="empty-text">Add expenses for this month to see your category-wise breakdown.</p>' +
        '</div>';
    } else {
      const breakdownRows = summary.categoryBreakdown.map(function (item) {
        return '<div class="breakdown-row">' +
          '<div class="breakdown-label">' +
            '<span class="legend-dot" style="background:' + item.color + ';width:10px;height:10px;"></span>' +
            '<span>' + esc(item.category) + '</span>' +
            '<span style="font-size:0.75rem;color:var(--text-muted);">(' + item.count + ')</span>' +
          '</div>' +
          '<div class="breakdown-value">' +
            fmt(item.amount) +
            '<span class="breakdown-pct">' + item.percent + '%</span>' +
          '</div>' +
          '<div class="breakdown-bar">' +
            '<div class="breakdown-bar-fill" style="width:' + Math.min(100, item.percent) + '%;background:' + item.color + ';"></div>' +
          '</div>' +
        '</div>';
      }).join('');

      categorySectionHtml =
        '<div class="donut-layout">' +
          buildDonutSvg(summary.categoryBreakdown, summary.monthlyExpenses, fmt, esc) +
          '<div class="breakdown-list">' + breakdownRows + '</div>' +
        '</div>';
    }

    const hasAnySeriesData = series.some(function (p) { return p.income > 0 || p.expense > 0; });

    const barChartHtml = hasAnySeriesData
      ? '<div class="chart-container" id="barChartContainer">' +
          buildBarChartSvg(series, monthKey, currency, esc) +
          '<div class="chart-tooltip" id="barChartTooltip" hidden></div>' +
        '</div>' +
        '<div class="progress-legend" style="margin-top:10px;">' +
          '<div class="legend-items">' +
            '<span class="legend-dot-item"><span class="legend-dot" style="background:var(--green)"></span>Income</span>' +
            '<span class="legend-dot-item"><span class="legend-dot" style="background:var(--red)"></span>Expenses</span>' +
          '</div>' +
          '<span>Hover a month to inspect exact figures</span>' +
        '</div>'
      : '<div class="empty-state" style="padding:36px 16px;">' +
          '<h3 class="empty-title">No data yet for this period</h3>' +
          '<p class="empty-text">Once you record income or expenses, your monthly comparison chart will appear here automatically.</p>' +
        '</div>';

    // Reports-focused analytic insights (not repeating dashboard KPI cards)
    const netPositive = summary.netCashFlow >= 0;
    const insightsHtml =
      '<section class="card card-compact">' +
        '<div class="grid-3" style="gap:16px;">' +
          '<div>' +
            '<div class="planner-stat-label">Net Cash Flow (' + esc(summary.monthLabel) + ')</div>' +
            '<div class="planner-stat-value ' + (netPositive ? 'green' : 'red') + '" style="font-size:1.3rem;margin-top:2px;">' +
              (netPositive && summary.netCashFlow > 0 ? '+' : '') + fmt(summary.netCashFlow) +
            '</div>' +
            '<div class="form-hint">' + esc(summary.monthLabel) + ' income minus expenses (excl. starting balance)</div>' +
          '</div>' +
          '<div>' +
            '<div class="planner-stat-label">Savings Rate</div>' +
            '<div class="planner-stat-value ' + (savingsRate !== null && savingsRate < 0 ? 'red' : 'green') + '" style="font-size:1.3rem;margin-top:2px;">' +
              (savingsRate === null ? '—' : savingsRate + '%') +
            '</div>' +
            '<div class="form-hint">' + (savingsRate === null ? 'Add income for this month to calculate' : 'Share of monthly income kept unspent') + '</div>' +
          '</div>' +
          '<div>' +
            '<div class="planner-stat-label">Fixed vs Variable Mix</div>' +
            '<div class="planner-stat-value" style="font-size:1.3rem;margin-top:2px;">' +
              (summary.monthlyExpenses > 0 ? fixedShare + '% / ' + variableShare + '%' : '—') +
            '</div>' +
            '<div class="form-hint">' + (summary.monthlyExpenses > 0 ? 'Fixed ' + fmt(summary.fixedExpenses) + ' · Variable ' + fmt(summary.variableExpenses) : 'No expenses recorded in this month') + '</div>' +
          '</div>' +
        '</div>' +
      '</section>';

    const html =
      '<div class="stack-lg">' +
        quickMonthsHtml +
        insightsHtml +

        '<div class="grid-charts">' +
          '<section class="card">' +
            '<div class="card-header">' +
              '<div>' +
                '<h2 class="card-title">Monthly Income vs Expenses</h2>' +
                '<p class="card-subtitle">6-month trend ending in ' + esc(summary.monthLabel) + '</p>' +
              '</div>' +
            '</div>' +
            barChartHtml +
          '</section>' +

          '<section class="card">' +
            '<div class="card-header">' +
              '<div>' +
                '<h2 class="card-title">Category Breakdown</h2>' +
                '<p class="card-subtitle">Expense distribution for ' + esc(summary.monthLabel) + '</p>' +
              '</div>' +
            '</div>' +
            categorySectionHtml +
          '</section>' +
        '</div>' +
      '</div>';

    ctx.contentEl.innerHTML = html;

    // Month switcher events
    document.getElementById('repPrevMonthBtn').addEventListener('click', function () {
      selectedMonth = Calc.shiftMonthKey(monthKey, -1);
      ctx.rerender();
    });
    document.getElementById('repNextMonthBtn').addEventListener('click', function () {
      selectedMonth = Calc.shiftMonthKey(monthKey, 1);
      ctx.rerender();
    });
    document.getElementById('repMonthInput').addEventListener('change', function (e) {
      if (Calc.isValidMonthKey(e.target.value)) {
        selectedMonth = e.target.value;
        ctx.rerender();
      }
    });

    ctx.contentEl.querySelectorAll('[data-jump-month]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        selectedMonth = btn.getAttribute('data-jump-month');
        ctx.rerender();
      });
    });

    // Bar chart hover tooltip
    const chartContainer = document.getElementById('barChartContainer');
    const tooltipEl = document.getElementById('barChartTooltip');
    if (chartContainer && tooltipEl) {
      chartContainer.querySelectorAll('.bar-group').forEach(function (group) {
        group.addEventListener('mousemove', function (ev) {
          const idx = Number(group.getAttribute('data-tooltip-idx'));
          const pt = series[idx];
          if (!pt) return;
          const rect = chartContainer.getBoundingClientRect();
          const x = ev.clientX - rect.left;
          const y = ev.clientY - rect.top;
          tooltipEl.innerHTML =
            '<div style="font-weight:700;margin-bottom:2px;">' + esc(pt.fullLabel) + '</div>' +
            '<div style="color:#86EFAC;">Income: ' + fmt(pt.income) + '</div>' +
            '<div style="color:#FCA5A5;">Expenses: ' + fmt(pt.expense) + '</div>';
          tooltipEl.style.left = Math.max(70, Math.min(rect.width - 70, x)) + 'px';
          tooltipEl.style.top = Math.max(58, y) + 'px';
          tooltipEl.hidden = false;
        });

        group.addEventListener('mouseleave', function () {
          tooltipEl.hidden = true;
        });

        group.addEventListener('click', function () {
          const idx = Number(group.getAttribute('data-tooltip-idx'));
          const pt = series[idx];
          if (pt) {
            selectedMonth = pt.monthKey;
            ctx.rerender();
          }
        });
      });
    }
  }

  window.PaisaPath.Pages.reports = {
    render: render,
    onProfileChange: function () {
      selectedMonth = Calc.getCurrentMonthKey();
    }
  };
})();
