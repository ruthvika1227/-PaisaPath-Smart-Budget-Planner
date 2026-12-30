/* ============================================================
   PaisaPath – Expense Management Page
   Add, edit, delete expenses with category, date, Fixed vs Variable
   selection, validation, duplicate protection, and filtering.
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
    filterCategory: 'ALL',
    filterType: 'ALL',
    searchQuery: '',
    formType: 'Variable'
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
      ? state.expenses.find(function (e) { return e.id === uiState.editingId; }) || null
      : null;

    if (uiState.editingId && !editingItem) {
      uiState.editingId = null;
    }

    const activeType = editingItem ? editingItem.type : uiState.formType;

    ctx.setTopbar(
      'Expenses',
      'Track fixed bills and variable daily spending',
      '<div class="month-switcher">' +
        '<button type="button" class="icon-btn" id="expPrevMonthBtn" aria-label="Previous month">' + ctx.icons.chevronLeft + '</button>' +
        '<input type="month" class="form-input" id="expMonthInput" value="' + esc(monthKey) + '" aria-label="Select month" />' +
        '<button type="button" class="icon-btn" id="expNextMonthBtn" aria-label="Next month">' + ctx.icons.chevronRight + '</button>' +
      '</div>'
    );

    const monthSummary = Calc.getMonthSummary(state, monthKey);
    const filteredExpenses = monthSummary.expenses.filter(function (item) {
      if (uiState.filterCategory !== 'ALL' && item.category !== uiState.filterCategory) return false;
      if (uiState.filterType !== 'ALL' && item.type !== uiState.filterType) return false;
      if (uiState.searchQuery.trim()) {
        const q = uiState.searchQuery.trim().toLowerCase();
        const hay = (item.title + ' ' + item.category + ' ' + item.type + ' ' + (item.note || '')).toLowerCase();
        if (hay.indexOf(q) === -1) return false;
      }
      return true;
    });

    const filteredTotal = Calc.roundMoney(
      filteredExpenses.reduce(function (sum, item) { return sum + item.amount; }, 0)
    );
    const filteredFixed = Calc.roundMoney(
      filteredExpenses.filter(function (i) { return i.type === 'Fixed'; }).reduce(function (s, i) { return s + i.amount; }, 0)
    );
    const filteredVar = Calc.roundMoney(filteredTotal - filteredFixed);

    const categoryOptions = Constants.EXPENSE_CATEGORIES.map(function (cat) {
      const selected = editingItem && editingItem.category === cat ? ' selected' : '';
      return '<option value="' + esc(cat) + '"' + selected + '>' + esc(cat) + '</option>';
    }).join('');

    const filterCatOptions = '<option value="ALL">All categories</option>' +
      Constants.EXPENSE_CATEGORIES.map(function (cat) {
        const selected = uiState.filterCategory === cat ? ' selected' : '';
        return '<option value="' + esc(cat) + '"' + selected + '>' + esc(cat) + '</option>';
      }).join('');

    const filterTypeOptions =
      '<option value="ALL"' + (uiState.filterType === 'ALL' ? ' selected' : '') + '>All types</option>' +
      '<option value="Fixed"' + (uiState.filterType === 'Fixed' ? ' selected' : '') + '>Fixed</option>' +
      '<option value="Variable"' + (uiState.filterType === 'Variable' ? ' selected' : '') + '>Variable</option>';

    // History table or empty state
    let listHtml = '';
    if (monthSummary.expenses.length === 0) {
      listHtml =
        '<div class="empty-state">' +
          '<div class="empty-icon">' + ctx.icons.arrowDown + '</div>' +
          '<h3 class="empty-title">No expenses recorded for ' + esc(monthSummary.monthLabel) + '</h3>' +
          '<p class="empty-text">Add fixed expenses like hostel rent and variable expenses like food or transport to track your budget accurately.</p>' +
        '</div>';
    } else if (filteredExpenses.length === 0) {
      listHtml =
        '<div class="empty-state">' +
          '<h3 class="empty-title">No matching expenses</h3>' +
          '<p class="empty-text">Try adjusting your filters or search query.</p>' +
          '<button type="button" class="btn btn-secondary btn-sm" id="expClearFiltersBtn">Clear Filters</button>' +
        '</div>';
    } else {
      const rows = filteredExpenses.map(function (item) {
        const typeBadge = item.type === 'Fixed'
          ? '<span class="badge badge-amber">Fixed</span>'
          : '<span class="badge badge-red">Variable</span>';

        return '<tr>' +
          '<td>' +
            '<div class="tx-title">' + esc(item.title) + '</div>' +
            (item.note ? '<div class="tx-note">' + esc(item.note) + '</div>' : '') +
          '</td>' +
          '<td><span class="badge badge-neutral">' + esc(item.category) + '</span></td>' +
          '<td>' + typeBadge + '</td>' +
          '<td>' + esc(Calc.formatDateDisplay(item.date)) + '</td>' +
          '<td class="align-right amount-cell expense">-' + fmt(item.amount) + '</td>' +
          '<td class="align-right">' +
            '<div class="row-actions">' +
              '<button type="button" class="icon-btn" data-edit-id="' + esc(item.id) + '" aria-label="Edit expense" title="Edit">' + ctx.icons.edit + '</button>' +
              '<button type="button" class="icon-btn danger" data-delete-id="' + esc(item.id) + '" aria-label="Delete expense" title="Delete">' + ctx.icons.trash + '</button>' +
            '</div>' +
          '</td>' +
        '</tr>';
      }).join('');

      listHtml =
        '<div class="table-wrap">' +
          '<table class="data-table">' +
            '<thead><tr>' +
              '<th>Description</th>' +
              '<th>Category</th>' +
              '<th>Type</th>' +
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
        '<section class="card" id="expenseFormCard">' +
          '<div class="card-header" style="margin-bottom:14px;">' +
            '<div>' +
              '<h2 class="card-title">' + (editingItem ? 'Edit Expense' : 'Add Expense') + '</h2>' +
              '<p class="card-subtitle">' + (editingItem ? 'Update the details and save your changes.' : 'Fixed bills (rent, fees) and variable spending (food, travel) are tracked separately and never double-counted.') + '</p>' +
            '</div>' +
            (editingItem ? '<span class="badge badge-amber">Editing</span>' : '') +
          '</div>' +

          '<form id="expenseForm" novalidate>' +
            '<div id="expenseFormAlert" hidden style="margin-bottom:12px;"></div>' +
            '<div class="form-grid">' +
              '<div class="form-group">' +
                '<label class="form-label" for="expAmount">Amount (' + esc(symbol) + ') *</label>' +
                '<input type="number" id="expAmount" class="form-input" placeholder="e.g. 6500" min="0.01" step="0.01" inputmode="decimal" value="' + (editingItem ? esc(String(editingItem.amount)) : '') + '" required />' +
              '</div>' +
              '<div class="form-group">' +
                '<label class="form-label" for="expCategory">Category *</label>' +
                '<select id="expCategory" class="form-select" required>' + categoryOptions + '</select>' +
              '</div>' +
              '<div class="form-group">' +
                '<label class="form-label" for="expDate">Date *</label>' +
                '<input type="date" id="expDate" class="form-input" value="' + esc(editingItem ? editingItem.date : Calc.getTodayString()) + '" required />' +
              '</div>' +
              '<div class="form-group">' +
                '<label class="form-label">Expense Type *</label>' +
                '<div class="radio-segmented" role="radiogroup" aria-label="Expense type">' +
                  '<label class="radio-pill ' + (activeType === 'Fixed' ? 'selected' : '') + '" data-type-pill="Fixed">' +
                    '<input type="radio" name="expType" value="Fixed"' + (activeType === 'Fixed' ? ' checked' : '') + ' />' +
                    '<span>Fixed</span>' +
                  '</label>' +
                  '<label class="radio-pill ' + (activeType === 'Variable' ? 'selected' : '') + '" data-type-pill="Variable">' +
                    '<input type="radio" name="expType" value="Variable"' + (activeType === 'Variable' ? ' checked' : '') + ' />' +
                    '<span>Variable</span>' +
                  '</label>' +
                '</div>' +
                '<span class="form-hint">Fixed: rent, subscriptions, fees. Variable: food, travel, shopping.</span>' +
              '</div>' +
              '<div class="form-group">' +
                '<label class="form-label" for="expTitle">Description (optional)</label>' +
                '<input type="text" id="expTitle" class="form-input" maxlength="80" placeholder="e.g. Hostel rent" value="' + (editingItem ? esc(editingItem.title) : '') + '" />' +
              '</div>' +
              '<div class="form-group">' +
                '<label class="form-label" for="expNote">Note (optional)</label>' +
                '<input type="text" id="expNote" class="form-input" maxlength="160" placeholder="Any extra detail..." value="' + (editingItem ? esc(editingItem.note || '') : '') + '" />' +
              '</div>' +
            '</div>' +

            '<div class="form-actions" style="margin-top:16px;">' +
              '<button type="submit" class="btn btn-primary">' +
                (editingItem ? 'Save Changes' : 'Add Expense') +
              '</button>' +
              (editingItem
                ? '<button type="button" class="btn btn-secondary" id="expCancelEditBtn">Cancel Edit</button>'
                : '') +
            '</div>' +
          '</form>' +
        '</section>' +

        // History Card
        '<section class="card">' +
          '<div class="card-header">' +
            '<div>' +
              '<h2 class="card-title">Expense History · ' + esc(monthSummary.monthLabel) + '</h2>' +
              '<p class="card-subtitle">' +
                filteredExpenses.length + ' entr' + (filteredExpenses.length === 1 ? 'y' : 'ies') +
                ' · Total: <strong style="color:var(--red);">' + fmt(filteredTotal) + '</strong>' +
                (filteredExpenses.length > 0 ? ' (Fixed ' + fmt(filteredFixed) + ' · Variable ' + fmt(filteredVar) + ')' : '') +
              '</p>' +
            '</div>' +
            '<div class="filter-bar">' +
              '<select id="expFilterCat" class="form-select" aria-label="Filter by category">' + filterCatOptions + '</select>' +
              '<select id="expFilterType" class="form-select" aria-label="Filter by type">' + filterTypeOptions + '</select>' +
              '<input type="search" id="expSearchInput" class="form-input" placeholder="Search..." value="' + esc(uiState.searchQuery) + '" aria-label="Search expenses" />' +
            '</div>' +
          '</div>' +
          listHtml +
        '</section>' +
      '</div>';

    ctx.contentEl.innerHTML = html;

    if (options && options.focusForm) {
      const amountEl = document.getElementById('expAmount');
      if (amountEl) amountEl.focus();
    }

    // Segmented Fixed/Variable radio toggle
    const pills = ctx.contentEl.querySelectorAll('[data-type-pill]');
    pills.forEach(function (pill) {
      pill.addEventListener('click', function () {
        const val = pill.getAttribute('data-type-pill');
        uiState.formType = val;
        pills.forEach(function (p) {
          const isMatch = p.getAttribute('data-type-pill') === val;
          p.classList.toggle('selected', isMatch);
          const input = p.querySelector('input');
          if (input) input.checked = isMatch;
        });
      });
    });

    // Month switcher
    document.getElementById('expPrevMonthBtn').addEventListener('click', function () {
      uiState.selectedMonth = Calc.shiftMonthKey(monthKey, -1);
      ctx.rerender();
    });
    document.getElementById('expNextMonthBtn').addEventListener('click', function () {
      uiState.selectedMonth = Calc.shiftMonthKey(monthKey, 1);
      ctx.rerender();
    });
    document.getElementById('expMonthInput').addEventListener('change', function (e) {
      if (Calc.isValidMonthKey(e.target.value)) {
        uiState.selectedMonth = e.target.value;
        ctx.rerender();
      }
    });

    // Auto-suggest Fixed when Hostel / Room Rent is chosen on a new entry
    if (!editingItem) {
      const catSelect = document.getElementById('expCategory');
      catSelect.addEventListener('change', function () {
        if (catSelect.value === 'Hostel / Room Rent') {
          uiState.formType = 'Fixed';
          pills.forEach(function (p) {
            const isMatch = p.getAttribute('data-type-pill') === 'Fixed';
            p.classList.toggle('selected', isMatch);
            const input = p.querySelector('input');
            if (input) input.checked = isMatch;
          });
        }
      });
    }

    // Filters
    document.getElementById('expFilterCat').addEventListener('change', function (e) {
      uiState.filterCategory = e.target.value;
      ctx.rerender();
    });
    document.getElementById('expFilterType').addEventListener('change', function (e) {
      uiState.filterType = e.target.value;
      ctx.rerender();
    });
    const searchEl = document.getElementById('expSearchInput');
    searchEl.addEventListener('input', function (e) {
      uiState.searchQuery = e.target.value;
      ctx.rerender();
      const restored = document.getElementById('expSearchInput');
      if (restored) {
        restored.focus();
        const len = restored.value.length;
        restored.setSelectionRange(len, len);
      }
    });

    const clearBtn = document.getElementById('expClearFiltersBtn');
    if (clearBtn) {
      clearBtn.addEventListener('click', function () {
        uiState.filterCategory = 'ALL';
        uiState.filterType = 'ALL';
        uiState.searchQuery = '';
        ctx.rerender();
      });
    }

    // Cancel edit
    const cancelBtn = document.getElementById('expCancelEditBtn');
    if (cancelBtn) {
      cancelBtn.addEventListener('click', function () {
        uiState.editingId = null;
        uiState.formType = 'Variable';
        ctx.rerender();
      });
    }

    // Edit & Delete
    ctx.contentEl.querySelectorAll('[data-edit-id]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const id = btn.getAttribute('data-edit-id');
        const target = ctx.state.expenses.find(function (e) { return e.id === id; });
        if (!target) return;
        uiState.editingId = id;
        uiState.formType = target.type;
        ctx.rerender({ focusForm: true });
        const formCard = document.getElementById('expenseFormCard');
        if (formCard) formCard.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    });

    ctx.contentEl.querySelectorAll('[data-delete-id]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const id = btn.getAttribute('data-delete-id');
        const target = ctx.state.expenses.find(function (e) { return e.id === id; });
        if (!target) return;
        ctx.confirm({
          title: 'Delete Expense',
          message: 'Remove <strong>' + esc(target.title) + '</strong> (' + fmt(target.amount) + ' on ' + esc(Calc.formatDateDisplay(target.date)) + ')? Your monthly balance and daily spending recommendation will update immediately.',
          confirmLabel: 'Delete',
          danger: true,
          onConfirm: function () {
            Storage.deleteExpense(id);
            if (uiState.editingId === id) uiState.editingId = null;
            ctx.reloadAndRender();
            ctx.toast('Expense deleted.', 'success');
          }
        });
      });
    });

    // Submit form
    document.getElementById('expenseForm').addEventListener('submit', function (e) {
      e.preventDefault();
      const alertEl = document.getElementById('expenseFormAlert');
      const amountVal = parseFloat(document.getElementById('expAmount').value);
      const categoryVal = document.getElementById('expCategory').value;
      const dateVal = document.getElementById('expDate').value;
      const checkedType = document.querySelector('input[name="expType"]:checked');
      const typeVal = checkedType ? checkedType.value : 'Variable';
      const titleInput = document.getElementById('expTitle').value.trim();
      const noteVal = document.getElementById('expNote').value.trim();

      const showError = function (msg) {
        alertEl.hidden = false;
        alertEl.className = 'form-alert error';
        alertEl.textContent = msg;
      };

      if (!Number.isFinite(amountVal) || amountVal <= 0) {
        showError('Please enter a valid expense amount greater than 0.');
        document.getElementById('expAmount').focus();
        return;
      }
      if (amountVal > 1000000000) {
        showError('Amount is too large. Please double-check your entry.');
        return;
      }
      if (!Constants.EXPENSE_CATEGORIES.includes(categoryVal)) {
        showError('Please select a valid category.');
        return;
      }
      if (!Constants.EXPENSE_TYPES.includes(typeVal)) {
        showError('Please choose Fixed or Variable.');
        return;
      }
      if (!Storage.isValidDateString(dateVal)) {
        showError('Please select a valid date.');
        document.getElementById('expDate').focus();
        return;
      }

      const payload = {
        amount: Calc.roundMoney(amountVal),
        category: categoryVal,
        type: typeVal,
        date: dateVal,
        title: titleInput || categoryVal,
        note: noteVal
      };

      const checkBudgetToast = function (savedDate) {
        const freshSummary = Calc.getMonthSummary(Storage.getState(), savedDate.slice(0, 7));
        const catStatus = freshSummary.categoryBudgets.find(function (cb) { return cb.category === payload.category; });
        if (catStatus && catStatus.status === 'exceeded') {
          ctx.toast(payload.category + ' budget exceeded by ' + fmt(catStatus.exceededBy) + '!', 'error');
        } else if (freshSummary.monthlyBudgetStatus.status === 'exceeded') {
          ctx.toast('Monthly budget exceeded by ' + fmt(freshSummary.monthlyBudgetStatus.exceededBy) + '!', 'error');
        } else if (catStatus && catStatus.status === 'warning') {
          ctx.toast(payload.category + ' budget is ' + catStatus.percent + '% used.', 'warning');
        } else if (freshSummary.monthlyBudgetStatus.status === 'warning') {
          ctx.toast('Monthly budget is ' + freshSummary.monthlyBudgetStatus.percent + '% used.', 'warning');
        }
      };

      const saveRecord = function () {
        if (uiState.editingId) {
          const res = Storage.updateExpense(uiState.editingId, payload);
          if (!res.ok) {
            showError(res.error || 'Could not update expense.');
            return;
          }
          uiState.editingId = null;
          uiState.formType = 'Variable';
          uiState.selectedMonth = payload.date.slice(0, 7);
          ctx.reloadAndRender();
          ctx.toast('Expense updated successfully.', 'success');
          checkBudgetToast(payload.date);
        } else {
          const res = Storage.addExpense(payload);
          if (!res.ok) {
            showError(res.error || 'Could not save expense.');
            return;
          }
          uiState.formType = 'Variable';
          uiState.selectedMonth = payload.date.slice(0, 7);
          ctx.reloadAndRender();
          ctx.toast('Expense added: ' + fmt(payload.amount), 'success');
          checkBudgetToast(payload.date);
        }
      };

      const duplicate = Storage.findDuplicateExpense(ctx.state, payload, uiState.editingId);
      if (duplicate) {
        ctx.confirm({
          title: 'Possible Duplicate Expense',
          message: 'An identical expense already exists: <strong>' + esc(duplicate.title) + '</strong> (' +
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

  window.PaisaPath.Pages.expenses = {
    render: render,
    onProfileChange: function () {
      uiState.editingId = null;
      uiState.selectedMonth = Calc.getCurrentMonthKey();
      uiState.filterCategory = 'ALL';
      uiState.filterType = 'ALL';
      uiState.searchQuery = '';
      uiState.formType = 'Variable';
    }
  };
})();
