/* ============================================================
   PaisaPath – Budgets Page
   Monthly spending budget + category-wise limits, progress bars,
   80% warning badges, and exceeded alerts.
   ============================================================ */

(function () {
  'use strict';

  window.PaisaPath = window.PaisaPath || {};
  window.PaisaPath.Pages = window.PaisaPath.Pages || {};

  const Constants = window.PaisaPath.Constants;
  const Storage = window.PaisaPath.Storage;
  const Calc = window.PaisaPath.Calc;

  function render(ctx) {
    const state = ctx.state;
    const currency = state.settings.currency;
    const symbol = (Constants.CURRENCIES[currency] || Constants.CURRENCIES.INR).symbol;
    const summary = Calc.getMonthSummary(state, Calc.getCurrentMonthKey());
    const mb = summary.monthlyBudgetStatus;
    const alerts = Calc.getBudgetAlerts(summary);
    const esc = ctx.escapeHtml;
    const fmt = function (val) { return Calc.formatCurrency(val, currency); };

    ctx.setTopbar(
      'Budgets',
      'Set monthly and category limits for ' + summary.monthLabel,
      ''
    );

    // Alerts stack
    let alertsHtml = '';
    if (alerts.length > 0) {
      alertsHtml = '<div class="stack-md">' + alerts.map(function (a) {
        const isEx = a.level === 'exceeded';
        const message = isEx
          ? '<strong>' + esc(a.label) + ' exceeded:</strong> You have spent ' + fmt(a.spent) + ' of your ' + fmt(a.limit) + ' limit (over by ' + fmt(a.exceededBy) + ').'
          : '<strong>' + esc(a.label) + ' warning (' + a.percent + '% used):</strong> You have spent ' + fmt(a.spent) + ' of ' + fmt(a.limit) + '. ' + fmt(a.remaining) + ' remaining.';
        return '<div class="alert-banner ' + a.level + '">' + ctx.icons.alert + '<div>' + message + '</div></div>';
      }).join('') + '</div>';
    }

    // Overall monthly budget progress
    let mbBadge = '<span class="badge badge-neutral">Not set</span>';
    let mbProgressColor = 'green';
    let mbStatusText = 'Set a monthly spending limit to track overall progress and receive 80% alerts.';
    let mbStatusClass = '';
    if (mb.hasLimit) {
      if (mb.status === 'exceeded') {
        mbBadge = '<span class="badge badge-red">Exceeded</span>';
        mbProgressColor = 'red';
        mbStatusText = 'Over monthly budget by ' + fmt(mb.exceededBy) + ' (' + mb.percent + '% used).';
        mbStatusClass = 'exceeded';
      } else if (mb.status === 'warning') {
        mbBadge = '<span class="badge badge-amber">Warning · ' + mb.percent + '%</span>';
        mbProgressColor = 'amber';
        mbStatusText = 'Approaching your limit — ' + fmt(mb.remaining) + ' left for ' + summary.monthLabel + '.';
        mbStatusClass = 'warning';
      } else {
        mbBadge = '<span class="badge badge-green">On track · ' + mb.percent + '%</span>';
        mbProgressColor = 'green';
        mbStatusText = fmt(mb.remaining) + ' remaining in your monthly budget.';
        mbStatusClass = 'ok';
      }
    }

    const totalCategoryLimits = Calc.roundMoney(
      summary.categoryBudgets.reduce(function (s, cb) { return s + cb.limit; }, 0)
    );

    const mbBarWidth = mb.hasLimit ? Math.min(100, mb.percent) : 0;

    // Category budget cards
    const categoryCardsHtml = summary.categoryBudgets.map(function (cb) {
      let badge = '<span class="badge badge-neutral">No limit</span>';
      let itemStatusClass = '';
      let fillColor = 'green';
      let statusMsg = '';

      if (cb.hasLimit) {
        if (cb.status === 'exceeded') {
          badge = '<span class="badge badge-red">Exceeded</span>';
          itemStatusClass = 'status-exceeded';
          fillColor = 'red';
          statusMsg = '<div class="budget-status-msg exceeded">Exceeded by ' + fmt(cb.exceededBy) + ' (' + cb.percent + '% used)</div>';
        } else if (cb.status === 'warning') {
          badge = '<span class="badge badge-amber">80%+ Warning</span>';
          itemStatusClass = 'status-warning';
          fillColor = 'amber';
          statusMsg = '<div class="budget-status-msg warning">' + cb.percent + '% used · ' + fmt(cb.remaining) + ' remaining</div>';
        } else {
          badge = '<span class="badge badge-green">' + cb.percent + '% used</span>';
          fillColor = 'green';
          statusMsg = '<div class="budget-status-msg ok">' + fmt(cb.remaining) + ' remaining</div>';
        }
      } else if (cb.spent > 0) {
        statusMsg = '<div class="form-hint">' + cb.count + ' expense' + (cb.count === 1 ? '' : 's') + ' this month · no limit set</div>';
      } else {
        statusMsg = '<div class="form-hint">No expenses this month</div>';
      }

      const barWidth = cb.hasLimit ? Math.min(100, cb.percent) : 0;

      return '<article class="budget-item ' + itemStatusClass + '">' +
        '<div class="budget-item-top">' +
          '<div style="display:flex;align-items:center;gap:8px;min-width:0;">' +
            '<span class="legend-dot" style="background:' + cb.color + ';width:10px;height:10px;"></span>' +
            '<span class="budget-cat-name">' + esc(cb.category) + '</span>' +
          '</div>' +
          badge +
        '</div>' +

        '<div class="budget-numbers">' +
          '<span>Spent: <strong style="color:' + (cb.spent > 0 ? 'var(--text-primary)' : 'var(--text-muted)') + ';">' + fmt(cb.spent) + '</strong></span>' +
          '<span>' + (cb.hasLimit ? 'Limit: <strong>' + fmt(cb.limit) + '</strong>' : 'Limit: Not set') + '</span>' +
        '</div>' +

        '<div class="progress-track progress-track-sm">' +
          '<div class="progress-fill ' + fillColor + '" style="width:' + barWidth + '%"></div>' +
        '</div>' +

        statusMsg +

        '<form class="budget-input-row" data-cat-form="' + esc(cb.category) + '" novalidate>' +
          '<input type="number" class="form-input" min="0" step="0.01" inputmode="decimal" placeholder="Set limit (' + esc(symbol) + ')" value="' + (cb.hasLimit ? esc(String(cb.limit)) : '') + '" aria-label="Budget limit for ' + esc(cb.category) + '" />' +
          '<button type="submit" class="btn btn-secondary btn-sm">Save</button>' +
          (cb.hasLimit
            ? '<button type="button" class="icon-btn danger" data-clear-cat="' + esc(cb.category) + '" title="Remove limit" aria-label="Remove limit for ' + esc(cb.category) + '">' + ctx.icons.trash + '</button>'
            : '') +
        '</form>' +
      '</article>';
    }).join('');

    const html =
      '<div class="stack-lg">' +
        alertsHtml +

        // Overall Monthly Spending Budget Card
        '<section class="card">' +
          '<div class="card-header">' +
            '<div>' +
              '<h2 class="card-title">Monthly Spending Budget</h2>' +
              '<p class="card-subtitle">Applies to total expenses (fixed + variable) for ' + esc(summary.monthLabel) + '. Synced with Settings.</p>' +
            '</div>' +
            mbBadge +
          '</div>' +

          '<div class="stack-md">' +
            '<div class="budget-numbers" style="font-size:0.95rem;">' +
              '<span>Spent this month: <strong>' + fmt(summary.monthlyExpenses) + '</strong></span>' +
              '<span>' + (mb.hasLimit ? 'Budget: <strong>' + fmt(mb.limit) + '</strong>' : 'Budget: Not set') + '</span>' +
            '</div>' +

            '<div class="progress-track">' +
              '<div class="progress-fill ' + mbProgressColor + '" style="width:' + mbBarWidth + '%"></div>' +
            '</div>' +

            '<div class="budget-status-msg ' + mbStatusClass + '" style="font-size:0.86rem;">' + esc(mbStatusText) + '</div>' +

            '<form id="monthlyBudgetForm" class="form-actions" style="margin-top:4px;" novalidate>' +
              '<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;width:100%;max-width:440px;">' +
                '<input type="number" id="monthlyBudgetInput" class="form-input" style="flex:1;min-width:170px;" min="0" step="0.01" inputmode="decimal" placeholder="Enter monthly limit (' + esc(symbol) + ')" value="' + (mb.hasLimit ? esc(String(mb.limit)) : '') + '" aria-label="Monthly spending budget" />' +
                '<button type="submit" class="btn btn-primary">Save Budget</button>' +
                (mb.hasLimit
                  ? '<button type="button" class="btn btn-secondary" id="clearMonthlyBudgetBtn">Clear</button>'
                  : '') +
              '</div>' +
            '</form>' +
            '<div id="monthlyBudgetError" class="form-error" hidden></div>' +
          '</div>' +
        '</section>' +

        // Category-wise Budgets Card
        '<section class="card">' +
          '<div class="card-header">' +
            '<div>' +
              '<h2 class="card-title">Category-Wise Limits</h2>' +
              '<p class="card-subtitle">' +
                'Track individual spending areas. You get a warning at 80% and an alert if exceeded.' +
                (totalCategoryLimits > 0 ? ' · Combined limits: <strong>' + fmt(totalCategoryLimits) + '</strong>' : '') +
              '</p>' +
            '</div>' +
          '</div>' +

          '<div class="budget-list">' + categoryCardsHtml + '</div>' +
        '</section>' +
      '</div>';

    ctx.contentEl.innerHTML = html;

    // Bind Monthly Budget form
    document.getElementById('monthlyBudgetForm').addEventListener('submit', function (e) {
      e.preventDefault();
      const inputEl = document.getElementById('monthlyBudgetInput');
      const errEl = document.getElementById('monthlyBudgetError');
      const raw = inputEl.value.trim();

      if (raw === '') {
        Storage.updateMonthlyBudget(0);
        ctx.reloadAndRender();
        ctx.toast('Monthly budget cleared.', 'success');
        return;
      }

      const val = parseFloat(raw);
      if (!Number.isFinite(val) || val < 0) {
        errEl.hidden = false;
        errEl.textContent = 'Please enter a valid non-negative budget amount.';
        inputEl.focus();
        return;
      }
      if (val > 1000000000) {
        errEl.hidden = false;
        errEl.textContent = 'Amount is too large. Please double-check your entry.';
        return;
      }

      Storage.updateMonthlyBudget(val);
      ctx.reloadAndRender();
      ctx.toast(val > 0 ? 'Monthly budget saved: ' + fmt(val) : 'Monthly budget cleared.', 'success');
    });

    const clearMbBtn = document.getElementById('clearMonthlyBudgetBtn');
    if (clearMbBtn) {
      clearMbBtn.addEventListener('click', function () {
        Storage.updateMonthlyBudget(0);
        ctx.reloadAndRender();
        ctx.toast('Monthly budget cleared.', 'success');
      });
    }

    // Bind Category Budget forms
    ctx.contentEl.querySelectorAll('[data-cat-form]').forEach(function (form) {
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        const cat = form.getAttribute('data-cat-form');
        const input = form.querySelector('input');
        const raw = input.value.trim();
        if (raw === '') {
          Storage.updateCategoryBudget(cat, 0);
          ctx.reloadAndRender();
          ctx.toast(cat + ' limit cleared.', 'success');
          return;
        }
        const val = parseFloat(raw);
        if (!Number.isFinite(val) || val < 0 || val > 1000000000) {
          ctx.toast('Please enter a valid budget amount for ' + cat + '.', 'error');
          input.focus();
          return;
        }
        Storage.updateCategoryBudget(cat, val);
        ctx.reloadAndRender();
        ctx.toast(val > 0 ? cat + ' limit saved: ' + fmt(val) : cat + ' limit cleared.', 'success');
      });
    });

    ctx.contentEl.querySelectorAll('[data-clear-cat]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const cat = btn.getAttribute('data-clear-cat');
        Storage.updateCategoryBudget(cat, 0);
        ctx.reloadAndRender();
        ctx.toast(cat + ' limit removed.', 'success');
      });
    });
  }

  window.PaisaPath.Pages.budgets = {
    render: render
  };
})();
