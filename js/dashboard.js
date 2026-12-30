/* ============================================================
   PaisaPath – Dashboard Page
   Shows only essential current-month figures with zero clutter:
   - Available This Month, Monthly Income, Monthly Expenses
   - Daily Spending Planner (recommended daily spend + progress)
   - Recent Transactions
   ============================================================ */

(function () {
  'use strict';

  window.PaisaPath = window.PaisaPath || {};
  window.PaisaPath.Pages = window.PaisaPath.Pages || {};

  const Calc = window.PaisaPath.Calc;

  function render(ctx) {
    const state = ctx.state;
    const currency = state.settings.currency;
    const summary = Calc.getMonthSummary(state, Calc.getCurrentMonthKey());
    const dp = summary.dailyPlanner;
    const esc = ctx.escapeHtml;
    const fmt = function (val, opts) { return Calc.formatCurrency(val, currency, opts); };

    // Topbar actions
    const displayLabel = state.settings.userName || state.activeProfile.name;
    ctx.setTopbar(
      'Dashboard',
      displayLabel + ' · ' + summary.monthLabel,
      '<button type="button" class="btn btn-secondary btn-sm" id="dashAddIncomeBtn">' +
        ctx.icons.plus + '<span>Add Income</span></button>' +
      '<button type="button" class="btn btn-primary btn-sm" id="dashAddExpenseBtn">' +
        ctx.icons.plus + '<span>Add Expense</span></button>'
    );

    // Budget alert banner (compact, only shown when a budget reaches 80% or is exceeded)
    const alerts = Calc.getBudgetAlerts(summary);
    let alertsHtml = '';
    if (alerts.length > 0) {
      const exceededCount = alerts.filter(function (a) { return a.level === 'exceeded'; }).length;
      const topAlert = alerts[0];
      const isExceeded = exceededCount > 0;
      const bannerClass = isExceeded ? 'exceeded' : 'warning';
      const msg = isExceeded
        ? '<strong>' + esc(topAlert.label) + ' exceeded</strong> by ' + fmt(topAlert.exceededBy) +
          (alerts.length > 1 ? ' (+' + (alerts.length - 1) + ' more budget alert' + (alerts.length > 2 ? 's' : '') + ').' : '.')
        : '<strong>' + esc(topAlert.label) + ' at ' + topAlert.percent + '%</strong> of your limit' +
          (alerts.length > 1 ? ' (+' + (alerts.length - 1) + ' more warning' + (alerts.length > 2 ? 's' : '') + ').' : '.');

      alertsHtml =
        '<div class="alert-banner ' + bannerClass + '">' +
          ctx.icons.alert +
          '<div style="flex:1">' + msg + ' <a href="#budgets" style="text-decoration:underline;font-weight:600;margin-left:4px;">Review Budgets</a></div>' +
        '</div>';
    }

    // Available This Month status styling
    const availPositive = summary.availableThisMonth >= 0;
    const availCaption = summary.startingBalance > 0
      ? 'Includes ' + fmt(summary.startingBalance) + ' starting balance'
      : (summary.availableThisMonth < 0
        ? 'Expenses exceed income this month'
        : 'Income minus all expenses');

    // Daily Spending Planner eyebrow & helper copy
    let plannerEyebrowClass = '';
    let plannerEyebrowText = 'Daily Spending Recommendation';
    let plannerHelper = '';

    if (dp.isOverBudget) {
      plannerEyebrowClass = 'is-danger';
      plannerEyebrowText = 'Over Monthly Limit';
      plannerHelper = 'You are over your ' + (dp.basis === 'budget' || dp.basis === 'budget-no-income' ? 'monthly budget' : 'available funds') +
        ' by ' + fmt(dp.overBudgetAmount) + '. Daily target is set to ' + fmt(0) + ' to avoid further overspending.';
    } else if (dp.planningPool <= 0) {
      plannerEyebrowClass = '';
      plannerEyebrowText = 'Daily Spending Recommendation';
      plannerHelper = 'Add your monthly income or set a monthly budget to get a personalized daily spending limit.';
    } else if (dp.spentPercentOfPool >= 80) {
      plannerEyebrowClass = 'is-warning';
      plannerEyebrowText = 'Pace Carefully';
      plannerHelper = 'You can safely spend up to ' + fmt(dp.recommendedDaily) + ' per day for the remaining ' +
        dp.remainingDays + ' day' + (dp.remainingDays === 1 ? '' : 's') + ' of ' + summary.monthLabel + '.';
    } else {
      plannerHelper = dp.basis === 'budget'
        ? 'Calculated from your monthly budget cap (' + fmt(dp.planningPool) + ') divided across ' + dp.remainingDays + ' day' + (dp.remainingDays === 1 ? '' : 's') + ' left.'
        : (dp.basis === 'budget-no-income'
          ? 'Based on your monthly budget (' + fmt(dp.planningPool) + ') since no income is recorded yet.'
          : 'Calculated from your remaining balance after fixed and variable expenses across ' + dp.remainingDays + ' day' + (dp.remainingDays === 1 ? '' : 's') + ' left.');
    }

    const barFixedPct = Math.min(100, dp.fixedPercentOfPool);
    const barVarPct = Math.min(Math.max(0, 100 - barFixedPct), dp.variablePercentOfPool);
    const spentPctDisplay = dp.planningPool > 0 ? Math.min(999, Math.round(dp.spentPercentOfPool)) + '%' : '0%';

    // Recent transactions table or empty state
    let recentHtml = '';
    if (summary.recentTransactions.length === 0) {
      recentHtml =
        '<div class="empty-state">' +
          '<div class="empty-icon">' + ctx.icons.wallet + '</div>' +
          '<h3 class="empty-title">No transactions for ' + esc(summary.monthLabel) + ' yet</h3>' +
          '<p class="empty-text">Start by adding your income (like pocket money or salary) and fixed expenses (like rent) to see your daily spending limit.</p>' +
          '<div style="display:flex;gap:10px;flex-wrap:wrap;justify-content:center;margin-top:6px;">' +
            '<button type="button" class="btn btn-green btn-sm" id="emptyAddIncomeBtn">' + ctx.icons.plus + '<span>Add Income</span></button>' +
            '<button type="button" class="btn btn-secondary btn-sm" id="emptyAddExpenseBtn">' + ctx.icons.plus + '<span>Add Expense</span></button>' +
          '</div>' +
        '</div>';
    } else {
      const rows = summary.recentTransactions.map(function (tx) {
        const isIncome = tx.kind === 'income';
        const badgeHtml = isIncome
          ? '<span class="badge badge-green">' + esc(tx.label) + '</span>'
          : '<span class="badge badge-neutral">' + esc(tx.label) + '</span> ' +
            '<span class="badge ' + (tx.sublabel === 'Fixed' ? 'badge-amber' : 'badge-red') + '">' + esc(tx.sublabel) + '</span>';

        return '<tr>' +
          '<td>' +
            '<div class="tx-title">' + esc(tx.title) + '</div>' +
            (tx.note ? '<div class="tx-note">' + esc(tx.note) + '</div>' : '') +
          '</td>' +
          '<td>' + badgeHtml + '</td>' +
          '<td>' + esc(Calc.formatDateDisplay(tx.date)) + '</td>' +
          '<td class="align-right amount-cell ' + (isIncome ? 'income' : 'expense') + '">' +
            (isIncome ? '+' : '-') + fmt(tx.amount) +
          '</td>' +
        '</tr>';
      }).join('');

      recentHtml =
        '<div class="table-wrap">' +
          '<table class="data-table">' +
            '<thead><tr>' +
              '<th>Description</th>' +
              '<th>Category / Source</th>' +
              '<th>Date</th>' +
              '<th class="align-right">Amount</th>' +
            '</tr></thead>' +
            '<tbody>' + rows + '</tbody>' +
          '</table>' +
        '</div>';
    }

    const html =
      '<div class="stack-lg">' +
        alertsHtml +

        // Row 1: Essential Monthly Totals
        '<section class="grid-3" aria-label="Monthly summary">' +
          '<article class="kpi-card ' + (availPositive ? 'is-positive' : 'is-negative') + '">' +
            '<div class="kpi-top">' +
              '<span class="kpi-label">Available This Month</span>' +
              '<span class="kpi-icon-wrap ' + (availPositive ? 'green' : 'red') + '">' + ctx.icons.wallet + '</span>' +
            '</div>' +
            '<div class="kpi-value ' + (availPositive ? 'green' : 'red') + '">' + fmt(summary.availableThisMonth) + '</div>' +
            '<div class="kpi-meta">' + esc(availCaption) + '</div>' +
          '</article>' +

          '<article class="kpi-card">' +
            '<div class="kpi-top">' +
              '<span class="kpi-label">Monthly Income</span>' +
              '<span class="kpi-icon-wrap green">' + ctx.icons.arrowUp + '</span>' +
            '</div>' +
            '<div class="kpi-value green">' + fmt(summary.monthlyIncome) + '</div>' +
            '<div class="kpi-meta">' + summary.incomes.length + ' income entr' + (summary.incomes.length === 1 ? 'y' : 'ies') + ' this month</div>' +
          '</article>' +

          '<article class="kpi-card">' +
            '<div class="kpi-top">' +
              '<span class="kpi-label">Monthly Expenses</span>' +
              '<span class="kpi-icon-wrap red">' + ctx.icons.arrowDown + '</span>' +
            '</div>' +
            '<div class="kpi-value red">' + fmt(summary.monthlyExpenses) + '</div>' +
            '<div class="kpi-meta">Fixed ' + fmt(summary.fixedExpenses) + ' · Variable ' + fmt(summary.variableExpenses) + '</div>' +
          '</article>' +
        '</section>' +

        // Row 2: Daily Spending Planner
        '<section class="planner-card" aria-label="Daily Spending Planner">' +
          '<div class="planner-hero">' +
            '<div class="planner-eyebrow ' + plannerEyebrowClass + '">' +
              ctx.icons.calendar + '<span>' + esc(plannerEyebrowText) + '</span>' +
            '</div>' +
            '<div class="planner-amount-row">' +
              '<span class="planner-amount ' + (dp.isOverBudget ? 'red' : (dp.recommendedDaily > 0 ? 'green' : '')) + '">' +
                fmt(dp.recommendedDaily) +
              '</span>' +
              '<span class="planner-per-day">/ day</span>' +
            '</div>' +
            '<p class="planner-helper">' + esc(plannerHelper) + '</p>' +
          '</div>' +

          '<div class="planner-details">' +
            '<div class="planner-stats-row">' +
              '<div class="planner-stat">' +
                '<span class="planner-stat-label">Remaining Monthly Budget</span>' +
                '<span class="planner-stat-value ' + (dp.isOverBudget ? 'red' : 'green') + '">' + fmt(dp.remainingBudget) + '</span>' +
              '</div>' +
              '<div class="planner-stat">' +
                '<span class="planner-stat-label">Days Remaining</span>' +
                '<span class="planner-stat-value">' + dp.remainingDays + ' day' + (dp.remainingDays === 1 ? '' : 's') + ' <span style="font-weight:400;font-size:0.78rem;color:var(--text-muted);">(incl. today)</span></span>' +
              '</div>' +
              '<div class="planner-stat">' +
                '<span class="planner-stat-label">Spent</span>' +
                '<span class="planner-stat-value">' + spentPctDisplay + '</span>' +
              '</div>' +
            '</div>' +

            '<div class="progress-track" role="progressbar" aria-label="Monthly spending progress" aria-valuenow="' + Math.min(100, Math.round(dp.spentPercentOfPool)) + '" aria-valuemin="0" aria-valuemax="100">' +
              '<div class="progress-fill fixed-seg" style="width:' + barFixedPct + '%" title="Fixed expenses"></div>' +
              '<div class="progress-fill var-seg" style="width:' + barVarPct + '%" title="Variable expenses"></div>' +
            '</div>' +

            '<div class="progress-legend">' +
              '<div class="legend-items">' +
                '<span class="legend-dot-item"><span class="legend-dot" style="background:#23533B"></span>Fixed</span>' +
                '<span class="legend-dot-item"><span class="legend-dot" style="background:var(--red)"></span>Variable</span>' +
                '<span class="legend-dot-item"><span class="legend-dot" style="background:var(--bg-cream-alt);border:1px solid var(--border-strong)"></span>Remaining</span>' +
              '</div>' +
              '<span>Pool: ' + fmt(dp.planningPool) + '</span>' +
            '</div>' +
          '</div>' +
        '</section>' +

        // Row 3: Recent Transactions
        '<section class="card" aria-label="Recent transactions">' +
          '<div class="card-header">' +
            '<div>' +
              '<h2 class="card-title">Recent Transactions</h2>' +
              '<p class="card-subtitle">Latest activity from ' + esc(summary.monthLabel) + '</p>' +
            '</div>' +
            (summary.allTransactionsCount > 0
              ? '<div style="display:flex;gap:8px;flex-wrap:wrap;">' +
                  '<a href="#income" class="btn btn-secondary btn-sm">View Income</a>' +
                  '<a href="#expenses" class="btn btn-secondary btn-sm">View Expenses</a>' +
                '</div>'
              : '') +
          '</div>' +
          recentHtml +
        '</section>' +
      '</div>';

    ctx.contentEl.innerHTML = html;

    // Bind quick action buttons
    const bindNav = function (id, page) {
      const btn = document.getElementById(id);
      if (btn) {
        btn.addEventListener('click', function () {
          ctx.navigate(page, { focusForm: true });
        });
      }
    };

    bindNav('dashAddIncomeBtn', 'income');
    bindNav('dashAddExpenseBtn', 'expenses');
    bindNav('emptyAddIncomeBtn', 'income');
    bindNav('emptyAddExpenseBtn', 'expenses');
  }

  window.PaisaPath.Pages.dashboard = {
    render: render
  };
})();
