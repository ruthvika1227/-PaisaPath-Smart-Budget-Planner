/* ============================================================
   PaisaPath – Storage Layer (LocalStorage, Multi-Person v2)
   Single source of truth for constants, safe v1->v2 migration,
   independent profile storage, and profile-scoped CRUD.
   ============================================================ */

(function () {
  'use strict';

  window.PaisaPath = window.PaisaPath || {};

  const LEGACY_STORAGE_KEY = 'paisapath_data_v1';
  const LEGACY_BACKUP_KEY = 'paisapath_data_v1_backup';
  const STORAGE_KEY = 'paisapath_data_v2';
  const SCHEMA_VERSION = 2;
  const DEFAULT_PROFILE_ID = 'prof_default';
  const DEFAULT_PROFILE_LABEL = 'My Budget';

  const INCOME_SOURCES = [
    'Pocket Money',
    'Salary',
    'Scholarship',
    'Other'
  ];

  const EXPENSE_CATEGORIES = [
    'Hostel / Room Rent',
    'Food & Dining',
    'Transportation',
    'Education',
    'Shopping',
    'Entertainment',
    'Health',
    'Other'
  ];

  const EXPENSE_TYPES = ['Fixed', 'Variable'];

  const CURRENCIES = {
    INR: { code: 'INR', symbol: '₹', label: 'Indian Rupee (INR ₹)', locale: 'en-IN' },
    USD: { code: 'USD', symbol: '$', label: 'US Dollar (USD $)', locale: 'en-US' },
    EUR: { code: 'EUR', symbol: '€', label: 'Euro (EUR €)', locale: 'en-IE' },
    GBP: { code: 'GBP', symbol: '£', label: 'British Pound (GBP £)', locale: 'en-GB' }
  };

  const CATEGORY_COLORS = {
    'Hostel / Room Rent': '#1B4D35',
    'Food & Dining': '#C53030',
    'Transportation': '#D97706',
    'Education': '#2563EB',
    'Shopping': '#7C3AED',
    'Entertainment': '#DB2777',
    'Health': '#0D9488',
    'Other': '#64748B'
  };

  function generateId(prefix) {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return prefix + '_' + crypto.randomUUID();
    }
    return prefix + '_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 9);
  }

  function roundMoney(value) {
    const num = Number(value);
    if (!Number.isFinite(num)) return 0;
    return Math.round(num * 100) / 100;
  }

  function isValidDateString(str) {
    if (typeof str !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(str)) return false;
    const parts = str.split('-').map(Number);
    const y = parts[0];
    const m = parts[1];
    const d = parts[2];
    if (m < 1 || m > 12 || d < 1 || d > 31) return false;
    const dt = new Date(y, m - 1, d);
    return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
  }

  function normalizeText(value) {
    return String(value || '').trim().toLowerCase().replace(/\s+/g, ' ');
  }

  function getDefaultSettings(userName) {
    return {
      userName: typeof userName === 'string' ? userName.trim().slice(0, 60) : '',
      currency: 'INR',
      startingBalance: 0,
      monthlyBudget: 0
    };
  }

  function sanitizeSettings(rawSettings) {
    const s = rawSettings && typeof rawSettings === 'object' ? rawSettings : {};
    return {
      userName: typeof s.userName === 'string' ? s.userName.trim().slice(0, 60) : '',
      currency: CURRENCIES[s.currency] ? s.currency : 'INR',
      startingBalance: Math.max(0, roundMoney(s.startingBalance)),
      monthlyBudget: Math.max(0, roundMoney(s.monthlyBudget))
    };
  }

  function sanitizeCategoryBudgets(rawBudgets) {
    const clean = {};
    if (rawBudgets && typeof rawBudgets === 'object') {
      EXPENSE_CATEGORIES.forEach(function (cat) {
        const limit = roundMoney(rawBudgets[cat]);
        if (limit > 0) {
          clean[cat] = limit;
        }
      });
    }
    return clean;
  }

  function sanitizeProfile(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const id = typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : generateId('prof');
    const settings = sanitizeSettings(raw.settings);
    const rawName = typeof raw.name === 'string' ? raw.name.trim().slice(0, 50) : '';
    const name = rawName || settings.userName || DEFAULT_PROFILE_LABEL;
    return {
      id: id,
      name: name,
      isOriginal: Boolean(raw.isOriginal),
      createdAt: Number.isFinite(Number(raw.createdAt)) ? Number(raw.createdAt) : Date.now(),
      settings: settings,
      categoryBudgets: sanitizeCategoryBudgets(raw.categoryBudgets)
    };
  }

  function sanitizeIncome(item, fallbackProfileId) {
    if (!item || typeof item !== 'object') return null;
    const amount = roundMoney(item.amount);
    if (amount <= 0 || !isValidDateString(item.date)) return null;
    const source = INCOME_SOURCES.includes(item.source) ? item.source : 'Other';
    const profileId = typeof item.profileId === 'string' && item.profileId.trim()
      ? item.profileId.trim()
      : fallbackProfileId;
    return {
      id: typeof item.id === 'string' && item.id.trim() ? item.id.trim() : generateId('inc'),
      profileId: profileId,
      title: typeof item.title === 'string' && item.title.trim() ? item.title.trim() : source,
      source: source,
      amount: amount,
      date: item.date,
      note: typeof item.note === 'string' ? item.note.trim() : '',
      createdAt: Number.isFinite(Number(item.createdAt)) ? Number(item.createdAt) : Date.now()
    };
  }

  function sanitizeExpense(item, fallbackProfileId) {
    if (!item || typeof item !== 'object') return null;
    const amount = roundMoney(item.amount);
    if (amount <= 0 || !isValidDateString(item.date)) return null;
    const category = EXPENSE_CATEGORIES.includes(item.category) ? item.category : 'Other';
    const type = EXPENSE_TYPES.includes(item.type) ? item.type : 'Variable';
    const profileId = typeof item.profileId === 'string' && item.profileId.trim()
      ? item.profileId.trim()
      : fallbackProfileId;
    return {
      id: typeof item.id === 'string' && item.id.trim() ? item.id.trim() : generateId('exp'),
      profileId: profileId,
      title: typeof item.title === 'string' && item.title.trim() ? item.title.trim() : category,
      category: category,
      type: type,
      amount: amount,
      date: item.date,
      note: typeof item.note === 'string' ? item.note.trim() : '',
      createdAt: Number.isFinite(Number(item.createdAt)) ? Number(item.createdAt) : Date.now()
    };
  }

  function createDefaultProfile(name, isOriginal) {
    const label = (typeof name === 'string' && name.trim()) ? name.trim().slice(0, 50) : DEFAULT_PROFILE_LABEL;
    return {
      id: isOriginal ? DEFAULT_PROFILE_ID : generateId('prof'),
      name: label,
      isOriginal: Boolean(isOriginal),
      createdAt: Date.now(),
      settings: getDefaultSettings(isOriginal ? '' : label),
      categoryBudgets: {}
    };
  }

  function getDefaultStore() {
    const initial = createDefaultProfile(DEFAULT_PROFILE_LABEL, true);
    return {
      schemaVersion: SCHEMA_VERSION,
      migratedFromV1: false,
      activeProfileId: initial.id,
      profiles: [initial],
      incomes: [],
      expenses: []
    };
  }

  function sanitizeStore(raw) {
    if (!raw || typeof raw !== 'object') return getDefaultStore();

    const seenProfileIds = new Set();
    const profiles = [];
    if (Array.isArray(raw.profiles)) {
      raw.profiles.forEach(function (entry) {
        const clean = sanitizeProfile(entry);
        if (clean && !seenProfileIds.has(clean.id)) {
          seenProfileIds.add(clean.id);
          profiles.push(clean);
        }
      });
    }

    if (profiles.length === 0) {
      profiles.push(createDefaultProfile(DEFAULT_PROFILE_LABEL, true));
    }

    const fallbackProfileId = profiles[0].id;
    const validProfileIds = new Set(profiles.map(function (p) { return p.id; }));

    const activeProfileId = validProfileIds.has(raw.activeProfileId)
      ? raw.activeProfileId
      : fallbackProfileId;

    const seenIncomeIds = new Set();
    const incomes = [];
    if (Array.isArray(raw.incomes)) {
      raw.incomes.forEach(function (entry) {
        const clean = sanitizeIncome(entry, fallbackProfileId);
        if (clean && validProfileIds.has(clean.profileId) && !seenIncomeIds.has(clean.id)) {
          seenIncomeIds.add(clean.id);
          incomes.push(clean);
        }
      });
    }

    const seenExpenseIds = new Set();
    const expenses = [];
    if (Array.isArray(raw.expenses)) {
      raw.expenses.forEach(function (entry) {
        const clean = sanitizeExpense(entry, fallbackProfileId);
        if (clean && validProfileIds.has(clean.profileId) && !seenExpenseIds.has(clean.id)) {
          seenExpenseIds.add(clean.id);
          expenses.push(clean);
        }
      });
    }

    return {
      schemaVersion: SCHEMA_VERSION,
      migratedFromV1: Boolean(raw.migratedFromV1),
      migratedAt: raw.migratedAt || null,
      activeProfileId: activeProfileId,
      profiles: profiles,
      incomes: incomes,
      expenses: expenses
    };
  }

  /**
   * Safe, idempotent migration from legacy single-user key (paisapath_data_v1)
   * to multi-person v2 key (paisapath_data_v2).
   * - Never deletes or modifies paisapath_data_v1.
   * - Saves a one-time backup copy in paisapath_data_v1_backup.
   * - Preserves all original IDs, dates, categories, amounts, types, and settings.
   * - Prevents duplicates.
   */
  function migrateLegacyV1() {
    let legacyRaw = null;
    try {
      legacyRaw = window.localStorage.getItem(LEGACY_STORAGE_KEY);
    } catch (err) {
      return getDefaultStore();
    }

    if (!legacyRaw) {
      return getDefaultStore();
    }

    // Create one-time backup before migrating (never overwrite an existing backup)
    try {
      if (!window.localStorage.getItem(LEGACY_BACKUP_KEY)) {
        window.localStorage.setItem(LEGACY_BACKUP_KEY, legacyRaw);
      }
    } catch (err) {
      // Proceed cautiously even if backup quota fails
    }

    let parsed = null;
    try {
      parsed = JSON.parse(legacyRaw);
    } catch (err) {
      return getDefaultStore();
    }

    if (!parsed || typeof parsed !== 'object') {
      return getDefaultStore();
    }

    const oldSettings = sanitizeSettings(parsed.settings);
    const oldBudgets = sanitizeCategoryBudgets(parsed.categoryBudgets);
    const originalName = oldSettings.userName ? oldSettings.userName : DEFAULT_PROFILE_LABEL;

    const originalProfile = {
      id: DEFAULT_PROFILE_ID,
      name: originalName,
      isOriginal: true,
      createdAt: Date.now(),
      settings: oldSettings,
      categoryBudgets: oldBudgets
    };

    const migratedIncomes = Array.isArray(parsed.incomes)
      ? parsed.incomes.map(function (inc) { return { ...inc, profileId: DEFAULT_PROFILE_ID }; })
      : [];

    const migratedExpenses = Array.isArray(parsed.expenses)
      ? parsed.expenses.map(function (exp) { return { ...exp, profileId: DEFAULT_PROFILE_ID }; })
      : [];

    const store = sanitizeStore({
      schemaVersion: SCHEMA_VERSION,
      migratedFromV1: true,
      migratedAt: Date.now(),
      activeProfileId: DEFAULT_PROFILE_ID,
      profiles: [originalProfile],
      incomes: migratedIncomes,
      expenses: migratedExpenses
    });

    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
    } catch (err) {
      // Keep store in memory even if storage write fails
    }

    return store;
  }

  let memoryStore = null;

  function persistStore(store) {
    const clean = sanitizeStore(store);
    memoryStore = clean;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(clean));
      return true;
    } catch (err) {
      return false;
    }
  }

  function loadStore() {
    try {
      const v2Text = window.localStorage.getItem(STORAGE_KEY);
      if (v2Text) {
        const parsed = JSON.parse(v2Text);
        if (parsed && parsed.schemaVersion === SCHEMA_VERSION && Array.isArray(parsed.profiles) && parsed.profiles.length > 0) {
          memoryStore = sanitizeStore(parsed);
          return memoryStore;
        }
      }
    } catch (err) {
      // Fall through to legacy migration / default store
    }

    memoryStore = migrateLegacyV1();
    try {
      if (!window.localStorage.getItem(STORAGE_KEY)) {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(memoryStore));
      }
    } catch (err) {
      // Ignore write failure
    }
    return memoryStore;
  }

  function getStore() {
    if (!memoryStore) return loadStore();
    return memoryStore;
  }

  function getActiveProfileRecord(store) {
    return store.profiles.find(function (p) { return p.id === store.activeProfileId; }) || store.profiles[0];
  }

  function buildScopedState(store) {
    const active = getActiveProfileRecord(store);
    const activeId = active.id;

    const txCounts = {};
    store.profiles.forEach(function (p) { txCounts[p.id] = 0; });
    store.incomes.forEach(function (i) {
      if (txCounts[i.profileId] !== undefined) txCounts[i.profileId] += 1;
    });
    store.expenses.forEach(function (e) {
      if (txCounts[e.profileId] !== undefined) txCounts[e.profileId] += 1;
    });

    return {
      activeProfileId: activeId,
      activeProfile: {
        id: active.id,
        name: active.name,
        isOriginal: active.isOriginal,
        createdAt: active.createdAt
      },
      profiles: store.profiles.map(function (p) {
        return {
          id: p.id,
          name: p.name,
          isOriginal: p.isOriginal,
          createdAt: p.createdAt,
          transactionCount: txCounts[p.id] || 0,
          currency: p.settings.currency
        };
      }),
      settings: { ...active.settings },
      categoryBudgets: { ...active.categoryBudgets },
      incomes: store.incomes
        .filter(function (i) { return i.profileId === activeId; })
        .map(function (i) { return { ...i }; }),
      expenses: store.expenses
        .filter(function (e) { return e.profileId === activeId; })
        .map(function (e) { return { ...e }; })
    };
  }

  function load() {
    return buildScopedState(loadStore());
  }

  function getState() {
    return buildScopedState(getStore());
  }

  /* ============================================================
     Profile Management
     ============================================================ */

  function findProfileByName(store, name, excludeId) {
    const target = normalizeText(name);
    if (!target) return null;
    return store.profiles.find(function (p) {
      if (excludeId && p.id === excludeId) return false;
      return normalizeText(p.name) === target;
    }) || null;
  }

  function createProfile(name) {
    const trimmed = String(name || '').trim().slice(0, 50);
    if (!trimmed) {
      return { ok: false, error: 'Please enter a person name.' };
    }
    const store = getStore();
    if (findProfileByName(store, trimmed)) {
      return { ok: false, error: 'A profile with this name already exists.' };
    }

    const newProfile = createDefaultProfile(trimmed, false);
    const nextStore = {
      ...store,
      activeProfileId: newProfile.id,
      profiles: store.profiles.concat([newProfile])
    };
    persistStore(nextStore);
    return { ok: true, profile: { id: newProfile.id, name: newProfile.name } };
  }

  function renameProfile(id, newName) {
    const trimmed = String(newName || '').trim().slice(0, 50);
    if (!trimmed) {
      return { ok: false, error: 'Please enter a valid name.' };
    }
    const store = getStore();
    const idx = store.profiles.findIndex(function (p) { return p.id === id; });
    if (idx === -1) {
      return { ok: false, error: 'Profile not found.' };
    }
    if (findProfileByName(store, trimmed, id)) {
      return { ok: false, error: 'Another profile already uses this name.' };
    }

    const existing = store.profiles[idx];
    const shouldSyncUserName = !existing.settings.userName || normalizeText(existing.settings.userName) === normalizeText(existing.name);
    const updatedProfile = {
      ...existing,
      name: trimmed,
      settings: {
        ...existing.settings,
        userName: shouldSyncUserName ? trimmed : existing.settings.userName
      }
    };

    const nextProfiles = store.profiles.slice();
    nextProfiles[idx] = updatedProfile;
    persistStore({ ...store, profiles: nextProfiles });
    return { ok: true, profile: { id: updatedProfile.id, name: updatedProfile.name } };
  }

  function setActiveProfile(id) {
    const store = getStore();
    const exists = store.profiles.some(function (p) { return p.id === id; });
    if (!exists) return false;
    persistStore({ ...store, activeProfileId: id });
    return true;
  }

  function deleteProfile(id) {
    const store = getStore();
    if (store.profiles.length <= 1) {
      return { ok: false, error: 'At least one profile must remain.' };
    }
    const target = store.profiles.find(function (p) { return p.id === id; });
    if (!target) {
      return { ok: false, error: 'Profile not found.' };
    }

    const remainingProfiles = store.profiles.filter(function (p) { return p.id !== id; });
    const nextActiveId = store.activeProfileId === id
      ? (remainingProfiles.find(function (p) { return p.isOriginal; }) || remainingProfiles[0]).id
      : store.activeProfileId;

    persistStore({
      ...store,
      activeProfileId: nextActiveId,
      profiles: remainingProfiles,
      incomes: store.incomes.filter(function (i) { return i.profileId !== id; }),
      expenses: store.expenses.filter(function (e) { return e.profileId !== id; })
    });

    return { ok: true, deletedName: target.name, activeProfileId: nextActiveId };
  }

  /* ============================================================
     Duplicate Detection (scoped to active profile)
     ============================================================ */

  function findDuplicateIncome(state, candidate, excludeId) {
    return state.incomes.find(function (item) {
      if (excludeId && item.id === excludeId) return false;
      return (
        item.date === candidate.date &&
        item.source === candidate.source &&
        roundMoney(item.amount) === roundMoney(candidate.amount) &&
        normalizeText(item.title) === normalizeText(candidate.title)
      );
    }) || null;
  }

  function findDuplicateExpense(state, candidate, excludeId) {
    return state.expenses.find(function (item) {
      if (excludeId && item.id === excludeId) return false;
      return (
        item.date === candidate.date &&
        item.category === candidate.category &&
        item.type === candidate.type &&
        roundMoney(item.amount) === roundMoney(candidate.amount) &&
        normalizeText(item.title) === normalizeText(candidate.title)
      );
    }) || null;
  }

  /* ============================================================
     Profile-Scoped Financial CRUD
     ============================================================ */

  function addIncome(payload) {
    const store = getStore();
    const activeId = getActiveProfileRecord(store).id;
    const record = sanitizeIncome({
      ...payload,
      id: generateId('inc'),
      profileId: activeId,
      createdAt: Date.now()
    }, activeId);
    if (!record) return { ok: false, error: 'Invalid income entry.' };
    persistStore({
      ...store,
      incomes: store.incomes.concat([record])
    });
    return { ok: true, record: record };
  }

  function updateIncome(id, payload) {
    const store = getStore();
    const activeId = getActiveProfileRecord(store).id;
    const idx = store.incomes.findIndex(function (i) {
      return i.id === id && i.profileId === activeId;
    });
    if (idx === -1) return { ok: false, error: 'Income record not found.' };
    const existing = store.incomes[idx];
    const updated = sanitizeIncome({
      ...existing,
      ...payload,
      id: existing.id,
      profileId: activeId,
      createdAt: existing.createdAt
    }, activeId);
    if (!updated) return { ok: false, error: 'Invalid income entry.' };
    const nextIncomes = store.incomes.slice();
    nextIncomes[idx] = updated;
    persistStore({ ...store, incomes: nextIncomes });
    return { ok: true, record: updated };
  }

  function deleteIncome(id) {
    const store = getStore();
    const activeId = getActiveProfileRecord(store).id;
    const nextIncomes = store.incomes.filter(function (i) {
      return !(i.id === id && i.profileId === activeId);
    });
    if (nextIncomes.length === store.incomes.length) return false;
    persistStore({ ...store, incomes: nextIncomes });
    return true;
  }

  function addExpense(payload) {
    const store = getStore();
    const activeId = getActiveProfileRecord(store).id;
    const record = sanitizeExpense({
      ...payload,
      id: generateId('exp'),
      profileId: activeId,
      createdAt: Date.now()
    }, activeId);
    if (!record) return { ok: false, error: 'Invalid expense entry.' };
    persistStore({
      ...store,
      expenses: store.expenses.concat([record])
    });
    return { ok: true, record: record };
  }

  function updateExpense(id, payload) {
    const store = getStore();
    const activeId = getActiveProfileRecord(store).id;
    const idx = store.expenses.findIndex(function (e) {
      return e.id === id && e.profileId === activeId;
    });
    if (idx === -1) return { ok: false, error: 'Expense record not found.' };
    const existing = store.expenses[idx];
    const updated = sanitizeExpense({
      ...existing,
      ...payload,
      id: existing.id,
      profileId: activeId,
      createdAt: existing.createdAt
    }, activeId);
    if (!updated) return { ok: false, error: 'Invalid expense entry.' };
    const nextExpenses = store.expenses.slice();
    nextExpenses[idx] = updated;
    persistStore({ ...store, expenses: nextExpenses });
    return { ok: true, record: updated };
  }

  function deleteExpense(id) {
    const store = getStore();
    const activeId = getActiveProfileRecord(store).id;
    const nextExpenses = store.expenses.filter(function (e) {
      return !(e.id === id && e.profileId === activeId);
    });
    if (nextExpenses.length === store.expenses.length) return false;
    persistStore({ ...store, expenses: nextExpenses });
    return true;
  }

  function updateSettings(patch) {
    const store = getStore();
    const activeId = getActiveProfileRecord(store).id;
    const idx = store.profiles.findIndex(function (p) { return p.id === activeId; });
    const existing = store.profiles[idx];
    const nextSettings = sanitizeSettings({
      ...existing.settings,
      ...patch
    });

    const nextProfiles = store.profiles.slice();
    nextProfiles[idx] = {
      ...existing,
      settings: nextSettings
    };
    persistStore({ ...store, profiles: nextProfiles });
    return { ...nextSettings };
  }

  function updateCategoryBudget(category, limit) {
    if (!EXPENSE_CATEGORIES.includes(category)) return false;
    const store = getStore();
    const activeId = getActiveProfileRecord(store).id;
    const idx = store.profiles.findIndex(function (p) { return p.id === activeId; });
    const existing = store.profiles[idx];
    const nextBudgets = { ...existing.categoryBudgets };
    const num = Math.max(0, roundMoney(limit));
    if (num > 0) {
      nextBudgets[category] = num;
    } else {
      delete nextBudgets[category];
    }
    const nextProfiles = store.profiles.slice();
    nextProfiles[idx] = {
      ...existing,
      categoryBudgets: nextBudgets
    };
    persistStore({ ...store, profiles: nextProfiles });
    return true;
  }

  function updateMonthlyBudget(limit) {
    const num = Math.max(0, roundMoney(limit));
    return updateSettings({ monthlyBudget: num });
  }

  function resetCurrentProfileData() {
    const store = getStore();
    const activeId = getActiveProfileRecord(store).id;
    const idx = store.profiles.findIndex(function (p) { return p.id === activeId; });
    const existing = store.profiles[idx];
    const nextProfiles = store.profiles.slice();
    nextProfiles[idx] = {
      ...existing,
      settings: {
        ...getDefaultSettings(existing.isOriginal ? '' : existing.name),
        userName: existing.settings.userName
      },
      categoryBudgets: {}
    };
    persistStore({
      ...store,
      profiles: nextProfiles,
      incomes: store.incomes.filter(function (i) { return i.profileId !== activeId; }),
      expenses: store.expenses.filter(function (e) { return e.profileId !== activeId; })
    });
    return getState();
  }

  window.PaisaPath.Constants = {
    STORAGE_KEY: STORAGE_KEY,
    LEGACY_STORAGE_KEY: LEGACY_STORAGE_KEY,
    LEGACY_BACKUP_KEY: LEGACY_BACKUP_KEY,
    DEFAULT_PROFILE_ID: DEFAULT_PROFILE_ID,
    INCOME_SOURCES: INCOME_SOURCES,
    EXPENSE_CATEGORIES: EXPENSE_CATEGORIES,
    EXPENSE_TYPES: EXPENSE_TYPES,
    CURRENCIES: CURRENCIES,
    CATEGORY_COLORS: CATEGORY_COLORS
  };

  window.PaisaPath.Storage = {
    load: load,
    getState: getState,
    roundMoney: roundMoney,
    isValidDateString: isValidDateString,
    createProfile: createProfile,
    renameProfile: renameProfile,
    setActiveProfile: setActiveProfile,
    deleteProfile: deleteProfile,
    findDuplicateIncome: findDuplicateIncome,
    findDuplicateExpense: findDuplicateExpense,
    addIncome: addIncome,
    updateIncome: updateIncome,
    deleteIncome: deleteIncome,
    addExpense: addExpense,
    updateExpense: updateExpense,
    deleteExpense: deleteExpense,
    updateSettings: updateSettings,
    updateCategoryBudget: updateCategoryBudget,
    updateMonthlyBudget: updateMonthlyBudget,
    resetCurrentProfileData: resetCurrentProfileData
  };
})();
