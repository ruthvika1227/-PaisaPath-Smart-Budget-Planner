/* ============================================================
   PaisaPath – Income Management Page
   Add, edit, delete income entries with validation, duplicate
   prevention, month filtering, and source filtering.
   ============================================================ */

(function () {
  'use strict';

  window.PaisaPath = window.PaisaPath || {};
  window.PaisaPath.Pages = window.PaisaPath.Pages || {};

  const Constants = window.PaisaPath.Constants;
  const Storage = window.PaisaPath.Storage;
  const Calc = window.PaisaPath.Calc;

  let uiState = {
    editingId: null,
    selectedMonth: null,
    filterSource: 'ALL',
    searchQuery: ''
  };

  function getSelectedMonth() {
    if (!uiState.selectedMonth || !Calc.isValidMonthKey(uiState.selectedMonth)) {
      uiState.selectedMonth = Calc.getCurrentMonthKey();
    }
    return uiState.selectedMonth;
  }

  function render(ctx, options) {
    const state = ctx.state;
    const currency = state.settings.currency;
    const symbol = (Constants.CURRENCIES[currency] || Constants.CURRENCIES.INR).symbol;
    const monthKey = getSelectedMonth();
    const esc = ctx.escapeHtml;
    const fmt = function (val) { return Calc.formatCurrency(val, currency); };

    const editingItem = uiState.editingId
      ? state.incomes.find(function (i) { return i.id === uiState.editingId; }) || null
      : null;

    if (uiState.editingId && !editingItem) {
      uiState.editingId = null;
    }

    ctx.setTopbar(
      'Income',
      'Track pocket money, salary, scholarships, and other earnings',
      '<div class="month-switcher">' +
        '<button type="button" class="icon-btn" id="incPrevMonthBtn" aria-label="Previous month">' + ctx.icons.chevronLeft + '</button>' +
        '<input type="month" class="form-input" id="incMonthInput" value="' + esc(monthKey) + '" aria-label="Select month" />' +
        '<button type="button" class="icon-btn" id="incNextMonthBtn" aria-label="Next month">' + ctx.icons.chevronRight + '</button>' +
      '</div>'
    );

    const monthSummary = Calc.getMonthSummary(state, monthKey);
    const filteredIncomes = monthSummary.incomes.filter(function (item) {
      if (uiState.filterSource !== 'ALL' && item.source !== uiState.filterSource) return false;
      if (uiState.searchQuery.trim()) {
        const q = uiState.searchQuery.trim().toLowerCase();
        const hay = (item.title + ' ' + item.source + ' ' + (item.note || '')).toLowerCase();
        if (hay.indexOf(q) === -1) return false;
      }
      return true;
    });

    const filteredTotal = Calc.roundMoney(
      filteredIncomes.reduce(function (sum, item) { return sum + item.amount; }, 0)
    );

    const sourceOptions = Constants.INCOME_SOURCES.map(function (src) {
      const selected = editingItem && editingItem.source === src ? ' selected' : '';
      return '<option value="' + esc(src) + '"' + selected + '>' + esc(src) + '</option>';
    }).join('');

    const filterSourceOptions = '<option value="ALL">All sources</option>' +
      Constants.INCOME_SOURCES.map(function (src) {
        const selected = uiState.filterSource === src ? ' selected' : '';
        return '<option value="' + esc(src) + '"' + selected + '>' + esc(src) + '</option>';
      }).join('');

    // History table or empty state
    let listHtml = '';
    if (monthSummary.incomes.length === 0) {
      listHtml =
        '<div class="empty-state">' +
          '<div class="empty-icon">' + ctx.icons.arrowUp + '</div>' +
          '<h3 class="empty-title">No income recorded for ' + esc(monthSummary.monthLabel) + '</h3>' +
          '<p class="empty-text">Use the form above to record pocket money, salary, scholarship, or other income for this month.</p>' +
        '</div>';
    } else if (filteredIncomes.length === 0) {
      listHtml =
        '<div class="empty-state">' +
          '<h3 class="empty-title">No matching income entries</h3>' +
          '<p class="empty-text">Try clearing your search or switching the source filter.</p>' +
          '<button type="button" class="btn btn-secondary btn-sm" id="incClearFiltersBtn">Clear Filters</button>' +
        '</div>';
    } else {
      const rows = filteredIncomes.map(function (item) {
        return '<tr>' +
          '<td>' +
            '<div class="tx-title">' + esc(item.title) + '</div>' +
            (item.note ? '<div class="tx-note">' + esc(item.note) + '</div>' : '') +
          '</td>' +
          '<td><span class="badge badge-green">' + esc(item.source) + '</span></td>' +
          '<td>' + esc(Calc.formatDateDisplay(item.date)) + '</td>' +
          '<td class="align-right amount-cell income">+' + fmt(item.amount) + '</td>' +
          '<td class="align-right">' +
            '<div class="row-actions">' +
              '<button type="button" class="icon-btn" data-edit-id="' + esc(item.id) + '" aria-label="Edit income" title="Edit">' + ctx.icons.edit + '</button>' +
              '<button type="button" class="icon-btn danger" data-delete-id="' + esc(item.id) + '" aria-label="Delete income" title="Delete">' + ctx.icons.trash + '</button>' +
            '</div>' +
          '</td>' +
        '</tr>';
      }).join('');

      listHtml =
        '<div class="table-wrap">' +
          '<table class="data-table">' +
            '<thead><tr>' +
              '<th>Description</th>' +
              '<th>Source</th>' +
              '<th>Date</th>' +
              '<th class="align-right">Amount</th>' +
              '<th class="align-right">Actions</th>' +
            '</tr></thead>' +
            '<tbody>' + rows + '</tbody>' +
          '</table>' +
        '</div>';
    }

    const html =
      '<div class="stack-lg">' +
        // Add / Edit Form Card
        '<section class="card" id="incomeFormCard">' +
          '<div class="card-header" style="margin-bottom:14px;">' +
            '<div>' +
              '<h2 class="card-title">' + (editingItem ? 'Edit Income Entry' : 'Add Income') + '</h2>' +
              '<p class="card-subtitle">' + (editingItem ? 'Update the details and save your changes.' : 'New entries immediately update your monthly balance and daily spending limit.') + '</p>' +
            '</div>' +
            (editingItem ? '<span class="badge badge-amber">Editing</span>' : '') +
          '</div>' +

          '<form id="incomeForm" novalidate>' +
            '<div id="incomeFormAlert" hidden style="margin-bottom:12px;"></div>' +
            '<div class="form-grid">' +
              '<div class="form-group">' +
                '<label class="form-label" for="incAmount">Amount (' + esc(symbol) + ') *</label>' +
                '<input type="number" id="incAmount" class="form-input" placeholder="e.g. 9000" min="0.01" step="0.01" inputmode="decimal" value="' + (editingItem ? esc(String(editingItem.amount)) : '') + '" required />' +
              '</div>' +
              '<div class="form-group">' +
                '<label class="form-label" for="incSource">Income Source *</label>' +
                '<select id="incSource" class="form-select" required>' + sourceOptions + '</select>' +
              '</div>' +
              '<div class="form-group">' +
                '<label class="form-label" for="incDate">Date *</label>' +
                '<input type="date" id="incDate" class="form-input" value="' + esc(editingItem ? editingItem.date : Calc.getTodayString()) + '" required />' +
              '</div>' +
              '<div class="form-group">' +
                '<label class="form-label" for="incTitle">Description (optional)</label>' +
                '<input type="text" id="incTitle" class="form-input" maxlength="80" placeholder="e.g. Monthly pocket money" value="' + (editingItem ? esc(editingItem.title) : '') + '" />' +
              '</div>' +
              '<div class="form-group full-width">' +
                '<label class="form-label" for="incNote">Note (optional)</label>' +
                '<input type="text" id="incNote" class="form-input" maxlength="160" placeholder="Any extra detail..." value="' + (editingItem ? esc(editingItem.note || '') : '') + '" />' +
              '</div>' +
            '</div>' +

            '<div class="form-actions" style="margin-top:16px;">' +
              '<button type="submit" class="btn btn-green">' +
                (editingItem ? 'Save Changes' : 'Add Income') +
              '</button>' +
              (editingItem
                ? '<button type="button" class="btn btn-secondary" id="incCancelEditBtn">Cancel Edit</button>'
                : '') +
            '</div>' +
          '</form>' +
        '</section>' +

        // History Card
        '<section class="card">' +
          '<div class="card-header">' +
            '<div>' +
              '<h2 class="card-title">Income History · ' + esc(monthSummary.monthLabel) + '</h2>' +
              '<p class="card-subtitle">' +
                filteredIncomes.length + ' entr' + (filteredIncomes.length === 1 ? 'y' : 'ies') +
                ' · Total: <strong style="color:var(--green);">' + fmt(filteredTotal) + '</strong>' +
              '</p>' +
            '</div>' +
            '<div class="filter-bar">' +
              '<select id="incFilterSource" class="form-select" aria-label="Filter by source">' + filterSourceOptions + '</select>' +
              '<input type="search" id="incSearchInput" class="form-input" placeholder="Search..." value="' + esc(uiState.searchQuery) + '" aria-label="Search income" />' +
            '</div>' +
          '</div>' +
          listHtml +
        '</section>' +
      '</div>';

    ctx.contentEl.innerHTML = html;

    if (options && options.focusForm) {
      const amountEl = document.getElementById('incAmount');
      if (amountEl) amountEl.focus();
    }

    // Bind month switcher
    document.getElementById('incPrevMonthBtn').addEventListener('click', function () {
      uiState.selectedMonth = Calc.shiftMonthKey(monthKey, -1);
      ctx.rerender();
    });
    document.getElementById('incNextMonthBtn').addEventListener('click', function () {
      uiState.selectedMonth = Calc.shiftMonthKey(monthKey, 1);
      ctx.rerender();
    });
    document.getElementById('incMonthInput').addEventListener('change', function (e) {
      if (Calc.isValidMonthKey(e.target.value)) {
        uiState.selectedMonth = e.target.value;
        ctx.rerender();
      }
    });

    // Filters
    document.getElementById('incFilterSource').addEventListener('change', function (e) {
      uiState.filterSource = e.target.value;
      ctx.rerender();
    });
    const searchEl = document.getElementById('incSearchInput');
    searchEl.addEventListener('input', function (e) {
      uiState.searchQuery = e.target.value;
      ctx.rerender();
      const restored = document.getElementById('incSearchInput');
      if (restored) {
        restored.focus();
        const len = restored.value.length;
        restored.setSelectionRange(len, len);
      }
    });

    const clearBtn = document.getElementById('incClearFiltersBtn');
    if (clearBtn) {
      clearBtn.addEventListener('click', function () {
        uiState.filterSource = 'ALL';
        uiState.searchQuery = '';
        ctx.rerender();
      });
    }

    // Cancel edit
    const cancelBtn = document.getElementById('incCancelEditBtn');
    if (cancelBtn) {
      cancelBtn.addEventListener('click', function () {
        uiState.editingId = null;
        ctx.rerender();
      });
    }

    // Edit & Delete buttons
    ctx.contentEl.querySelectorAll('[data-edit-id]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        uiState.editingId = btn.getAttribute('data-edit-id');
        ctx.rerender({ focusForm: true });
        const formCard = document.getElementById('incomeFormCard');
        if (formCard) formCard.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    });

    ctx.contentEl.querySelectorAll('[data-delete-id]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const id = btn.getAttribute('data-delete-id');
        const target = ctx.state.incomes.find(function (i) { return i.id === id; });
        if (!target) return;
        ctx.confirm({
          title: 'Delete Income Entry',
          message: 'Remove <strong>' + esc(target.title) + '</strong> (' + fmt(target.amount) + ' on ' + esc(Calc.formatDateDisplay(target.date)) + ')? Your monthly balance and daily spending recommendation will update immediately.',
          confirmLabel: 'Delete',
          danger: true,
          onConfirm: function () {
            Storage.deleteIncome(id);
            if (uiState.editingId === id) uiState.editingId = null;
            ctx.reloadAndRender();
            ctx.toast('Income entry deleted.', 'success');
          }
        });
      });
    });

    // Submit form
    document.getElementById('incomeForm').addEventListener('submit', function (e) {
      e.preventDefault();
      const alertEl = document.getElementById('incomeFormAlert');
      const amountVal = parseFloat(document.getElementById('incAmount').value);
      const sourceVal = document.getElementById('incSource').value;
      const dateVal = document.getElementById('incDate').value;
      const titleInput = document.getElementById('incTitle').value.trim();
      const noteVal = document.getElementById('incNote').value.trim();

      const showError = function (msg) {
        alertEl.hidden = false;
        alertEl.className = 'form-alert error';
        alertEl.textContent = msg;
      };

      if (!Number.isFinite(amountVal) || amountVal <= 0) {
        showError('Please enter a valid income amount greater than 0.');
        document.getElementById('incAmount').focus();
        return;
      }
      if (amountVal > 1000000000) {
        showError('Amount is too large. Please double-check your entry.');
        return;
      }
      if (!Constants.INCOME_SOURCES.includes(sourceVal)) {
        showError('Please select a valid income source.');
        return;
      }
      if (!Storage.isValidDateString(dateVal)) {
        showError('Please select a valid date.');
        document.getElementById('incDate').focus();
        return;
      }

      const payload = {
        amount: Calc.roundMoney(amountVal),
        source: sourceVal,
        date: dateVal,
        title: titleInput || sourceVal,
        note: noteVal
      };

      const saveRecord = function () {
        if (uiState.editingId) {
          const res = Storage.updateIncome(uiState.editingId, payload);
          if (!res.ok) {
            showError(res.error || 'Could not update income.');
            return;
          }
          uiState.editingId = null;
          uiState.selectedMonth = payload.date.slice(0, 7);
          ctx.reloadAndRender();
          ctx.toast('Income updated successfully.', 'success');
        } else {
          const res = Storage.addIncome(payload);
          if (!res.ok) {
            showError(res.error || 'Could not save income.');
            return;
          }
          uiState.selectedMonth = payload.date.slice(0, 7);
          ctx.reloadAndRender();
          ctx.toast('Income added: ' + fmt(payload.amount), 'success');
        }
      };

      // Duplicate entry check
      const duplicate = Storage.findDuplicateIncome(ctx.state, payload, uiState.editingId);
      if (duplicate) {
        ctx.confirm({
          title: 'Possible Duplicate Income',
          message: 'An identical income entry already exists: <strong>' + esc(duplicate.title) + '</strong> (' +
            fmt(duplicate.amount) + ' on ' + esc(Calc.formatDateDisplay(duplicate.date)) + '). Do you still want to save this?',
          confirmLabel: 'Save Anyway',
          danger: false,
          onConfirm: saveRecord
        });
        return;
      }

      saveRecord();
    });
  }

  window.PaisaPath.Pages.income = {
    render: render,
    onProfileChange: function () {
      uiState.editingId = null;
      uiState.selectedMonth = Calc.getCurrentMonthKey();
      uiState.filterSource = 'ALL';
      uiState.searchQuery = '';
    }
  };
})();
