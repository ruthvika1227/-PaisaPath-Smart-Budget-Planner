/* ============================================================
   PaisaPath – Unified Calculation Engine
   All pages MUST read totals, daily spending, and budget states
   from this module so every number stays 100% consistent.
   ============================================================ */

(function () {
  'use strict';

  window.PaisaPath = window.PaisaPath || {};

  const Constants = window.PaisaPath.Constants;
  const Storage = window.PaisaPath.Storage;

  function roundMoney(value) {
    return Storage.roundMoney(value);
  }

  function pad2(n) {
    return n < 10 ? '0' + n : String(n);
  }

  function getTodayParts() {
    const now = new Date();
    return {
      year: now.getFullYear(),
      month: now.getMonth() + 1, // 1..12
      day: now.getDate()
    };
  }

  function getTodayString() {
    const p = getTodayParts();
    return p.year + '-' + pad2(p.month) + '-' + pad2(p.day);
  }

  function getCurrentMonthKey() {
    const p = getTodayParts();
    return p.year + '-' + pad2(p.month);
  }

  function isValidMonthKey(key) {
    return typeof key === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(key);
  }

  function getDaysInMonth(monthKey) {
    const parts = monthKey.split('-').map(Number);
    return new Date(parts[0], parts[1], 0).getDate();
  }

  function getRemainingDaysInMonth(monthKey) {
    const currentKey = getCurrentMonthKey();
    const totalDays = getDaysInMonth(monthKey);
    if (monthKey === currentKey) {
      const todayDay = getTodayParts().day;
      // Inclusive of today so users can plan what to spend starting today.
      return Math.max(1, totalDays - todayDay + 1);
    }
    if (monthKey > currentKey) {
      return totalDays;
    }
    return 0;
  }

  function shiftMonthKey(monthKey, delta) {
    const parts = monthKey.split('-').map(Number);
    const dt = new Date(parts[0], parts[1] - 1 + delta, 1);
    return dt.getFullYear() + '-' + pad2(dt.getMonth() + 1);
  }

  function formatMonthLabel(monthKey, shortFormat) {
    if (!isValidMonthKey(monthKey)) return monthKey;
    const parts = monthKey.split('-').map(Number);
    const dt = new Date(parts[0], parts[1] - 1, 1);
    return dt.toLocaleDateString('en-IN', {
      month: shortFormat ? 'short' : 'long',
      year: shortFormat ? '2-digit' : 'numeric'
    });
  }

  function formatDateDisplay(dateStr) {
    if (!Storage.isValidDateString(dateStr)) return dateStr || '';
    const parts = dateStr.split('-').map(Number);
    const dt = new Date(parts[0], parts[1] - 1, parts[2]);
    return dt.toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric'
    });
  }

  function formatCurrency(amount, currencyCode, options) {
    const opts = options || {};
    const info = Constants.CURRENCIES[currencyCode] || Constants.CURRENCIES.INR;
    const num = Number(amount);
    const safe = Number.isFinite(num) ? num : 0;
    const abs = Math.abs(safe);

    // Show decimals when explicitly requested or when fractional paisa/cents exist
    const hasFraction = Math.abs(abs - Math.round(abs)) >= 0.005;
    const fractionDigits = opts.decimals !== undefined
      ? opts.decimals
      : (hasFraction ? 2 : 0);

    const formatted = abs.toLocaleString(info.locale, {
      minimumFractionDigits: fractionDigits,
      maximumFractionDigits: fractionDigits
    });

    if (safe < -0.004) {
      return '-' + info.symbol + formatted;
    }
    return info.symbol + formatted;
  }

  function getMonthTransactions(state, monthKey) {
    const key = isValidMonthKey(monthKey) ? monthKey : getCurrentMonthKey();

    const incomes = state.incomes
      .filter(function (i) { return typeof i.date === 'string' && i.date.slice(0, 7) === key; })
      .sort(function (a, b) {
        if (b.date !== a.date) return b.date.localeCompare(a.date);
        return (b.createdAt || 0) - (a.createdAt || 0);
      });

    const expenses = state.expenses
      .filter(function (e) { return typeof e.date === 'string' && e.date.slice(0, 7) === key; })
      .sort(function (a, b) {
        if (b.date !== a.date) return b.date.localeCompare(a.date);
        return (b.createdAt || 0) - (a.createdAt || 0);
      });

    return { incomes: incomes, expenses: expenses };
  }

  function getBudgetStatus(spent, limit) {
    const cleanSpent = roundMoney(spent);
    const cleanLimit = roundMoney(limit);
    if (cleanLimit <= 0) {
      return {
        hasLimit: false,
        limit: 0,
        spent: cleanSpent,
        remaining: 0,
        exceededBy: 0,
        percent: 0,
        status: 'unset'
      };
    }
    const rawPct = (cleanSpent / cleanLimit) * 100;
    const percent = Math.round(rawPct * 10) / 10;
    const diff = roundMoney(cleanLimit - cleanSpent);

    let status = 'ok';
    if (cleanSpent > cleanLimit + 0.001) {
      status = 'exceeded';
    } else if (rawPct >= 80) {
      status = 'warning';
    }

    return {
      hasLimit: true,
      limit: cleanLimit,
      spent: cleanSpent,
      remaining: Math.max(0, diff),
      exceededBy: diff < 0 ? Math.abs(diff) : 0,
      percent: percent,
      status: status
    };
  }

  function getCategoryTotals(expenses) {
    const map = {};
    Constants.EXPENSE_CATEGORIES.forEach(function (cat) {
      map[cat] = { category: cat, amount: 0, count: 0, color: Constants.CATEGORY_COLORS[cat] || '#64748B' };
    });
    expenses.forEach(function (exp) {
      const cat = Constants.EXPENSE_CATEGORIES.includes(exp.category) ? exp.category : 'Other';
      map[cat].amount = roundMoney(map[cat].amount + exp.amount);
      map[cat].count += 1;
    });
    return map;
  }

  /**
   * Primary calculation function used across Dashboard, Income, Expenses, Budgets, and Reports.
   * Formula guarantees fixed expenses are NEVER subtracted twice:
   *   monthlyExpenses    = fixedExpenses + variableExpenses
   *   availableThisMonth = startingBalance + monthlyIncome - monthlyExpenses
   *   dailyRecommendation = max(0, remainingMonthlyBudget) / remainingDays
   */
  function getMonthSummary(state, monthKey) {
    const key = isValidMonthKey(monthKey) ? monthKey : getCurrentMonthKey();
    const currentKey = getCurrentMonthKey();
    const isCurrentMonth = key === currentKey;

    const tx = getMonthTransactions(state, key);

    const monthlyIncome = roundMoney(
      tx.incomes.reduce(function (sum, i) { return sum + i.amount; }, 0)
    );

    const fixedExpenses = roundMoney(
      tx.expenses
        .filter(function (e) { return e.type === 'Fixed'; })
        .reduce(function (sum, e) { return sum + e.amount; }, 0)
    );

    const variableExpenses = roundMoney(
      tx.expenses
        .filter(function (e) { return e.type === 'Variable'; })
        .reduce(function (sum, e) { return sum + e.amount; }, 0)
    );

    const monthlyExpenses = roundMoney(fixedExpenses + variableExpenses);

    // Starting balance applies to the user's current month cash pool.
    // For historical comparison reports, netCashFlow = monthlyIncome - monthlyExpenses.
    const startingBalance = isCurrentMonth ? Math.max(0, roundMoney(state.settings.startingBalance)) : 0;
    const totalFunds = roundMoney(startingBalance + monthlyIncome);
    const availableThisMonth = roundMoney(totalFunds - monthlyExpenses);
    const netCashFlow = roundMoney(monthlyIncome - monthlyExpenses);

    const totalDays = getDaysInMonth(key);
    const remainingDays = getRemainingDaysInMonth(key);

    // Daily Spending Planner calculation
    // Never subtract fixed expenses twice; avoid negative recommendations.
    const monthlyBudget = Math.max(0, roundMoney(state.settings.monthlyBudget));
    const remainingFromFunds = roundMoney(totalFunds - fixedExpenses - variableExpenses);
    const remainingFromBudget = monthlyBudget > 0 ? roundMoney(monthlyBudget - monthlyExpenses) : null;

    let plannerBasis = 'funds'; // 'funds' | 'budget' | 'budget-no-income'
    let planningPool = totalFunds;
    let rawRemainingBudget = remainingFromFunds;

    if (monthlyBudget > 0) {
      if (totalFunds <= 0) {
        // User configured a budget before adding income
        plannerBasis = 'budget-no-income';
        planningPool = monthlyBudget;
        rawRemainingBudget = remainingFromBudget;
      } else if (remainingFromBudget < remainingFromFunds) {
        // Monthly budget cap is stricter than remaining funds
        plannerBasis = 'budget';
        planningPool = monthlyBudget;
        rawRemainingBudget = remainingFromBudget;
      }
    }

    const safeRemainingBudget = Math.max(0, rawRemainingBudget);
    const isOverBudget = rawRemainingBudget < -0.004;
    const overBudgetAmount = isOverBudget ? roundMoney(Math.abs(rawRemainingBudget)) : 0;

    const recommendedDaily = remainingDays > 0 && safeRemainingBudget > 0
      ? roundMoney(safeRemainingBudget / remainingDays)
      : 0;

    const spentPercentOfPool = planningPool > 0
      ? Math.round((monthlyExpenses / planningPool) * 1000) / 10
      : (monthlyExpenses > 0 ? 100 : 0);

    const fixedPercentOfPool = planningPool > 0
      ? Math.min(100, Math.round((fixedExpenses / planningPool) * 1000) / 10)
      : 0;

    const variablePercentOfPool = planningPool > 0
      ? Math.min(Math.max(0, 100 - fixedPercentOfPool), Math.round((variableExpenses / planningPool) * 1000) / 10)
      : (monthlyExpenses > 0 ? 100 : 0);

    // Budget statuses
    const monthlyBudgetStatus = getBudgetStatus(monthlyExpenses, monthlyBudget);
    const categoryTotalsMap = getCategoryTotals(tx.expenses);

    const categoryBudgets = Constants.EXPENSE_CATEGORIES.map(function (cat) {
      const limit = state.categoryBudgets[cat] || 0;
      const spent = categoryTotalsMap[cat].amount;
      const status = getBudgetStatus(spent, limit);
      return {
        category: cat,
        color: Constants.CATEGORY_COLORS[cat] || '#64748B',
        count: categoryTotalsMap[cat].count,
        ...status
      };
    });

    const categoryBreakdown = Constants.EXPENSE_CATEGORIES
      .map(function (cat) {
        const entry = categoryTotalsMap[cat];
        return {
          category: entry.category,
          amount: entry.amount,
          count: entry.count,
          color: entry.color,
          percent: monthlyExpenses > 0 ? Math.round((entry.amount / monthlyExpenses) * 1000) / 10 : 0
        };
      })
      .filter(function (item) { return item.amount > 0; })
      .sort(function (a, b) { return b.amount - a.amount; });

    // Recent transactions merged for the month
    const combined = []
      .concat(tx.incomes.map(function (i) {
        return {
          kind: 'income',
          id: i.id,
          title: i.title,
          label: i.source,
          sublabel: 'Income',
          amount: i.amount,
          date: i.date,
          note: i.note,
          createdAt: i.createdAt || 0
        };
      }))
      .concat(tx.expenses.map(function (e) {
        return {
          kind: 'expense',
          id: e.id,
          title: e.title,
          label: e.category,
          sublabel: e.type,
          amount: e.amount,
          date: e.date,
          note: e.note,
          createdAt: e.createdAt || 0
        };
      }))
      .sort(function (a, b) {
        if (b.date !== a.date) return b.date.localeCompare(a.date);
        return b.createdAt - a.createdAt;
      });

    return {
      monthKey: key,
      monthLabel: formatMonthLabel(key, false),
      isCurrentMonth: isCurrentMonth,
      incomes: tx.incomes,
      expenses: tx.expenses,
      monthlyIncome: monthlyIncome,
      fixedExpenses: fixedExpenses,
      variableExpenses: variableExpenses,
      monthlyExpenses: monthlyExpenses,
      startingBalance: startingBalance,
      totalFunds: totalFunds,
      availableThisMonth: availableThisMonth,
      netCashFlow: netCashFlow,
      totalDays: totalDays,
      remainingDays: remainingDays,
      dailyPlanner: {
        basis: plannerBasis,
        planningPool: planningPool,
        rawRemainingBudget: rawRemainingBudget,
        remainingBudget: safeRemainingBudget,
        isOverBudget: isOverBudget,
        overBudgetAmount: overBudgetAmount,
        remainingDays: remainingDays,
        recommendedDaily: recommendedDaily,
        spentPercentOfPool: spentPercentOfPool,
        fixedPercentOfPool: fixedPercentOfPool,
        variablePercentOfPool: variablePercentOfPool
      },
      monthlyBudgetStatus: monthlyBudgetStatus,
      categoryBudgets: categoryBudgets,
      categoryBreakdown: categoryBreakdown,
      recentTransactions: combined.slice(0, 6),
      allTransactionsCount: combined.length
    };
  }

  function getMultiMonthSeries(state, endMonthKey, count) {
    const endKey = isValidMonthKey(endMonthKey) ? endMonthKey : getCurrentMonthKey();
    const numMonths = Math.max(1, count || 6);
    const series = [];
    for (let i = numMonths - 1; i >= 0; i--) {
      const mKey = shiftMonthKey(endKey, -i);
      const tx = getMonthTransactions(state, mKey);
      const income = roundMoney(tx.incomes.reduce(function (s, x) { return s + x.amount; }, 0));
      const expense = roundMoney(tx.expenses.reduce(function (s, x) { return s + x.amount; }, 0));
      series.push({
        monthKey: mKey,
        shortLabel: formatMonthLabel(mKey, true),
        fullLabel: formatMonthLabel(mKey, false),
        income: income,
        expense: expense
      });
    }
    return series;
  }

  function getAvailableMonths(state) {
    const set = new Set([getCurrentMonthKey()]);
    state.incomes.forEach(function (i) {
      if (i.date && i.date.length >= 7) set.add(i.date.slice(0, 7));
    });
    state.expenses.forEach(function (e) {
      if (e.date && e.date.length >= 7) set.add(e.date.slice(0, 7));
    });
    return Array.from(set).sort().reverse();
  }

  function getBudgetAlerts(summary) {
    const alerts = [];
    if (summary.monthlyBudgetStatus.status === 'exceeded') {
      alerts.push({
        level: 'exceeded',
        label: 'Monthly Budget',
        spent: summary.monthlyBudgetStatus.spent,
        limit: summary.monthlyBudgetStatus.limit,
        exceededBy: summary.monthlyBudgetStatus.exceededBy,
        percent: summary.monthlyBudgetStatus.percent
      });
    } else if (summary.monthlyBudgetStatus.status === 'warning') {
      alerts.push({
        level: 'warning',
        label: 'Monthly Budget',
        spent: summary.monthlyBudgetStatus.spent,
        limit: summary.monthlyBudgetStatus.limit,
        remaining: summary.monthlyBudgetStatus.remaining,
        percent: summary.monthlyBudgetStatus.percent
      });
    }

    summary.categoryBudgets.forEach(function (cb) {
      if (cb.status === 'exceeded') {
        alerts.push({
          level: 'exceeded',
          label: cb.category,
          spent: cb.spent,
          limit: cb.limit,
          exceededBy: cb.exceededBy,
          percent: cb.percent
        });
      } else if (cb.status === 'warning') {
        alerts.push({
          level: 'warning',
          label: cb.category,
          spent: cb.spent,
          limit: cb.limit,
          remaining: cb.remaining,
          percent: cb.percent
        });
      }
    });

    return alerts;
  }

  window.PaisaPath.Calc = {
    roundMoney: roundMoney,
    getTodayString: getTodayString,
    getCurrentMonthKey: getCurrentMonthKey,
    isValidMonthKey: isValidMonthKey,
    getDaysInMonth: getDaysInMonth,
    getRemainingDaysInMonth: getRemainingDaysInMonth,
    shiftMonthKey: shiftMonthKey,
    formatMonthLabel: formatMonthLabel,
    formatDateDisplay: formatDateDisplay,
    formatCurrency: formatCurrency,
    getBudgetStatus: getBudgetStatus,
    getMonthSummary: getMonthSummary,
    getMultiMonthSeries: getMultiMonthSeries,
    getAvailableMonths: getAvailableMonths,
    getBudgetAlerts: getBudgetAlerts
  };
})();
