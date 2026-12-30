/* ============================================================
   PaisaPath – Main App Controller & Settings Page
   Handles routing across all 6 pages, dynamic Person Selector,
   Add/Rename/Delete Profile modals, responsive sidebar,
   confirmation modal, toast notifications, and Settings.
   ============================================================ */

(function () {
  'use strict';

  window.PaisaPath = window.PaisaPath || {};
  window.PaisaPath.Pages = window.PaisaPath.Pages || {};

  const Constants = window.PaisaPath.Constants;
  const Storage = window.PaisaPath.Storage;
  const Calc = window.PaisaPath.Calc;

  const VALID_PAGES = ['dashboard', 'income', 'expenses', 'budgets', 'reports', 'settings'];
  const ADD_NEW_OPTION_VALUE = '__add_new__';

  const ICONS = {
    plus: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>',
    wallet: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12V7a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-1"></path><path d="M16 12h6v4h-6a2 2 0 0 1 0-4z"></path></svg>',
    arrowUp: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="19" x2="12" y2="5"></line><polyline points="5 12 12 5 19 12"></polyline></svg>',
    arrowDown: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="5" x2="12" y2="19"></line><polyline points="19 12 12 19 5 12"></polyline></svg>',
    calendar: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"></rect><line x1="16" y1="2" x2="16" y2="6"></line><line x1="8" y1="2" x2="8" y2="6"></line><line x1="3" y1="10" x2="21" y2="10"></line></svg>',
    edit: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path></svg>',
    trash: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"></path><path d="M10 11v6"></path><path d="M14 11v6"></path><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"></path></svg>',
    alert: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0;margin-top:1px;"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"></path><line x1="12" y1="9" x2="12" y2="13"></line><line x1="12" y1="17" x2="12.01" y2="17"></line></svg>',
    chevronLeft: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"></polyline></svg>',
    chevronRight: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"></polyline></svg>'
  };

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  /* ============================================================
     Settings Page (with Profile Management)
     ============================================================ */
  window.PaisaPath.Pages.settings = {
    render: function (ctx) {
      const state = ctx.state;
      const s = state.settings;
      const activeProfile = state.activeProfile;
      const esc = ctx.escapeHtml;
      const currencySymbol = (Constants.CURRENCIES[s.currency] || Constants.CURRENCIES.INR).symbol;

      ctx.setTopbar(
        'Settings',
        'Manage profiles and preferences for ' + activeProfile.name,
        ''
      );

      const currencyOptions = Object.keys(Constants.CURRENCIES).map(function (code) {
        const info = Constants.CURRENCIES[code];
        return '<option value="' + esc(code) + '"' + (s.currency === code ? ' selected' : '') + '>' + esc(info.label) + '</option>';
      }).join('');

      const totalEntries = state.incomes.length + state.expenses.length;
      const canDeleteAny = state.profiles.length > 1;

      const profilesHtml = state.profiles.map(function (profile) {
        const isActive = profile.id === state.activeProfileId;
        const initial = (profile.name || '?').trim().charAt(0).toUpperCase();
        const txText = profile.transactionCount + ' transaction' + (profile.transactionCount === 1 ? '' : 's');

        return '<div class="profile-row ' + (isActive ? 'is-active' : '') + '">' +
          '<div class="profile-info">' +
            '<div class="profile-avatar" aria-hidden="true">' + esc(initial) + '</div>' +
            '<div>' +
              '<div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">' +
                '<span class="profile-name">' + esc(profile.name) + '</span>' +
                (isActive ? '<span class="badge badge-green">Active</span>' : '') +
              '</div>' +
              '<div class="profile-meta">' + esc(txText) + ' · ' + esc(profile.currency) + '</div>' +
            '</div>' +
          '</div>' +
          '<div class="profile-actions">' +
            (!isActive
              ? '<button type="button" class="btn btn-secondary btn-sm" data-switch-profile="' + esc(profile.id) + '">Switch</button>'
              : '') +
            '<button type="button" class="btn btn-secondary btn-sm" data-rename-profile="' + esc(profile.id) + '">Rename</button>' +
            '<button type="button" class="btn btn-danger-outline btn-sm" data-delete-profile="' + esc(profile.id) + '"' +
              (canDeleteAny ? '' : ' disabled title="At least one profile must remain"') +
            '>Delete</button>' +
          '</div>' +
        '</div>';
      }).join('');

      ctx.contentEl.innerHTML =
        '<div class="stack-lg settings-card">' +
          // Profile Management Card
          '<section class="card">' +
            '<div class="card-header">' +
              '<div>' +
                '<h2 class="card-title">Profiles</h2>' +
                '<p class="card-subtitle">Each person has completely separate income, expenses, budgets, and reports.</p>' +
              '</div>' +
              '<button type="button" class="btn btn-green btn-sm" id="settingsAddProfileBtn">' +
                ctx.icons.plus + '<span>Add New Person</span>' +
              '</button>' +
            '</div>' +
            '<div class="profile-list">' + profilesHtml + '</div>' +
            (!canDeleteAny
              ? '<p class="form-hint" style="margin:10px 0 0;">At least one profile is required. You can rename it or add another person anytime.</p>'
              : '') +
          '</section>' +

          // Preferences for Active Profile
          '<section class="card">' +
            '<div class="card-header">' +
              '<div>' +
                '<h2 class="card-title">Preferences · ' + esc(activeProfile.name) + '</h2>' +
                '<p class="card-subtitle">These settings apply only to <strong>' + esc(activeProfile.name) + '</strong>.</p>' +
              '</div>' +
            '</div>' +

            '<form id="settingsForm" novalidate>' +
              '<div id="settingsAlert" hidden style="margin-bottom:14px;"></div>' +
              '<div class="form-grid">' +
                '<div class="form-group">' +
                  '<label class="form-label" for="setName">Display Greeting Name</label>' +
                  '<input type="text" id="setName" class="form-input" maxlength="60" placeholder="Optional" value="' + esc(s.userName || '') + '" />' +
                  '<span class="form-hint">Optional — shown in the dashboard greeting for this profile.</span>' +
                '</div>' +

                '<div class="form-group">' +
                  '<label class="form-label" for="setCurrency">Currency</label>' +
                  '<select id="setCurrency" class="form-select">' + currencyOptions + '</select>' +
                  '<span class="form-hint">Default is Indian Rupee (INR ₹).</span>' +
                '</div>' +

                '<div class="form-group">' +
                  '<label class="form-label" for="setStartBalance">Monthly Starting Balance (<span id="setStartSym">' + esc(currencySymbol) + '</span>)</label>' +
                  '<input type="number" id="setStartBalance" class="form-input" min="0" step="0.01" inputmode="decimal" value="' + esc(String(s.startingBalance || 0)) + '" />' +
                  '<span class="form-hint">Default is 0. Added to this profile\'s current month available funds.</span>' +
                '</div>' +

                '<div class="form-group">' +
                  '<label class="form-label" for="setMonthlyBudget">Monthly Budget (<span id="setBudgetSym">' + esc(currencySymbol) + '</span>)</label>' +
                  '<input type="number" id="setMonthlyBudget" class="form-input" min="0" step="0.01" inputmode="decimal" value="' + esc(String(s.monthlyBudget || 0)) + '" />' +
                  '<span class="form-hint">Optional spending cap (0 means no cap). Synced with Budgets page.</span>' +
                '</div>' +
              '</div>' +

              '<div class="form-actions" style="margin-top:20px;">' +
                '<button type="submit" class="btn btn-primary">Save Settings</button>' +
              '</div>' +
            '</form>' +
          '</section>' +

          // Reset Current Profile Data
          '<section class="card danger-zone">' +
            '<div class="card-header" style="margin-bottom:12px;">' +
              '<div>' +
                '<h2 class="card-title" style="color:var(--red-dark);">Reset ' + esc(activeProfile.name) + '\'s Data</h2>' +
                '<p class="card-subtitle">Clear all income entries, expenses, budgets, and starting balance for <strong>' + esc(activeProfile.name) + '</strong> only. Other profiles will not be affected.</p>' +
              '</div>' +
            '</div>' +
            '<div style="display:flex;align-items:center;justify-content:space-between;gap:14px;flex-wrap:wrap;">' +
              '<span style="font-size:0.84rem;color:var(--text-secondary);">Stored in this profile: <strong>' + totalEntries + '</strong> transaction' + (totalEntries === 1 ? '' : 's') + '</span>' +
              '<button type="button" class="btn btn-danger-outline" id="resetDataBtn">Reset This Profile</button>' +
            '</div>' +
          '</section>' +
        '</div>';

      // Profile Management buttons
      document.getElementById('settingsAddProfileBtn').addEventListener('click', function () {
        ctx.openAddPersonModal();
      });

      ctx.contentEl.querySelectorAll('[data-switch-profile]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          const id = btn.getAttribute('data-switch-profile');
          ctx.switchProfile(id);
        });
      });

      ctx.contentEl.querySelectorAll('[data-rename-profile]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          const id = btn.getAttribute('data-rename-profile');
          const target = ctx.state.profiles.find(function (p) { return p.id === id; });
          if (target) ctx.openRenamePersonModal(target);
        });
      });

      ctx.contentEl.querySelectorAll('[data-delete-profile]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          const id = btn.getAttribute('data-delete-profile');
          const target = ctx.state.profiles.find(function (p) { return p.id === id; });
          if (!target) return;
          ctx.confirm({
            title: 'Delete Profile "' + target.name + '"?',
            message: 'This will permanently delete <strong>' + esc(target.name) + '</strong> and their <strong>' + target.transactionCount + '</strong> transaction' + (target.transactionCount === 1 ? '' : 's') + ', budgets, and settings. Other profiles will remain untouched.',
            confirmLabel: 'Delete Profile',
            danger: true,
            onConfirm: function () {
              const res = Storage.deleteProfile(id);
              if (!res.ok) {
                ctx.toast(res.error || 'Could not delete profile.', 'error');
                return;
              }
              notifyPagesProfileChanged();
              ctx.reloadAndRender();
              ctx.toast('Profile "' + res.deletedName + '" deleted.', 'success');
            }
          });
        });
      });

      // Live currency symbol update on dropdown change
      document.getElementById('setCurrency').addEventListener('change', function (e) {
        const sym = (Constants.CURRENCIES[e.target.value] || Constants.CURRENCIES.INR).symbol;
        document.getElementById('setStartSym').textContent = sym;
        document.getElementById('setBudgetSym').textContent = sym;
      });

      // Save active profile settings
      document.getElementById('settingsForm').addEventListener('submit', function (e) {
        e.preventDefault();
        const alertEl = document.getElementById('settingsAlert');
        const nameVal = document.getElementById('setName').value.trim();
        const currVal = document.getElementById('setCurrency').value;
        const startRaw = document.getElementById('setStartBalance').value.trim();
        const budgetRaw = document.getElementById('setMonthlyBudget').value.trim();

        const startVal = startRaw === '' ? 0 : parseFloat(startRaw);
        const budgetVal = budgetRaw === '' ? 0 : parseFloat(budgetRaw);

        const showError = function (msg) {
          alertEl.hidden = false;
          alertEl.className = 'form-alert error';
          alertEl.textContent = msg;
        };

        if (!Constants.CURRENCIES[currVal]) {
          showError('Please select a valid currency.');
          return;
        }
        if (!Number.isFinite(startVal) || startVal < 0 || startVal > 1000000000) {
          showError('Starting balance must be 0 or a positive number.');
          document.getElementById('setStartBalance').focus();
          return;
        }
        if (!Number.isFinite(budgetVal) || budgetVal < 0 || budgetVal > 1000000000) {
          showError('Monthly budget must be 0 or a positive number.');
          document.getElementById('setMonthlyBudget').focus();
          return;
        }

        Storage.updateSettings({
          userName: nameVal,
          currency: currVal,
          startingBalance: Calc.roundMoney(startVal),
          monthlyBudget: Calc.roundMoney(budgetVal)
        });

        ctx.reloadAndRender();
        ctx.toast('Settings saved for ' + activeProfile.name + '.', 'success');
      });

      // Reset current profile data with confirmation modal
      document.getElementById('resetDataBtn').addEventListener('click', function () {
        ctx.confirm({
          title: 'Reset Data for "' + activeProfile.name + '"?',
          message: 'This will permanently erase all income records, expenses, category limits, monthly budget, and starting balance for <strong>' + esc(activeProfile.name) + '</strong>. Other profiles will not be affected.',
          confirmLabel: 'Yes, Reset Profile',
          danger: true,
          onConfirm: function () {
            Storage.resetCurrentProfileData();
            notifyPagesProfileChanged();
            ctx.reloadAndRender();
            ctx.toast('Data reset for ' + activeProfile.name + '.', 'success');
          }
        });
      });
    }
  };

  /* ============================================================
     Bootstrap & Controller
     ============================================================ */
  let appState = Storage.load();
  let currentPage = 'dashboard';
  let activeConfirmHandler = null;

  const sidebarEl = document.getElementById('sidebar');
  const backdropEl = document.getElementById('sidebarBackdrop');
  const menuToggleBtn = document.getElementById('menuToggleBtn');
  const sidebarCloseBtn = document.getElementById('sidebarCloseBtn');
  const sidebarMonthLabel = document.getElementById('sidebarMonthLabel');
  const pageTitleEl = document.getElementById('pageTitle');
  const pageSubtitleEl = document.getElementById('pageSubtitle');
  const personSelectorEl = document.getElementById('personSelector');
  const topbarActionsEl = document.getElementById('topbarActions');
  const contentEl = document.getElementById('pageContent');
  const modalOverlay = document.getElementById('modalOverlay');
  const modalTitle = document.getElementById('modalTitle');
  const modalBody = document.getElementById('modalBody');
  const modalFooter = document.getElementById('modalFooter');
  const modalCloseBtn = document.getElementById('modalCloseBtn');
  const toastRegion = document.getElementById('toastRegion');

  function updateSidebarMonth() {
    if (sidebarMonthLabel) {
      sidebarMonthLabel.textContent = Calc.formatMonthLabel(Calc.getCurrentMonthKey(), false);
    }
  }

  function renderPersonSelector() {
    if (!personSelectorEl) return;
    const optionsHtml = appState.profiles.map(function (p) {
      const selected = p.id === appState.activeProfileId ? ' selected' : '';
      return '<option value="' + escapeHtml(p.id) + '"' + selected + '>' + escapeHtml(p.name) + '</option>';
    }).join('');

    personSelectorEl.innerHTML =
      optionsHtml +
      '<option disabled>────────────</option>' +
      '<option value="' + ADD_NEW_OPTION_VALUE + '">+ Add New Person</option>';

    personSelectorEl.value = appState.activeProfileId;
  }

  function notifyPagesProfileChanged() {
    VALID_PAGES.forEach(function (pageKey) {
      const mod = window.PaisaPath.Pages[pageKey];
      if (mod && typeof mod.onProfileChange === 'function') {
        mod.onProfileChange();
      }
    });
  }

  function switchProfile(profileId) {
    if (profileId === appState.activeProfileId) return;
    if (!Storage.setActiveProfile(profileId)) return;
    notifyPagesProfileChanged();
    appState = Storage.getState();
    renderPersonSelector();
    renderCurrentPage();
    showToast('Switched to ' + appState.activeProfile.name + '.', 'success');
  }

  function openMobileMenu() {
    sidebarEl.classList.add('open');
    backdropEl.classList.add('visible');
    backdropEl.setAttribute('aria-hidden', 'false');
    menuToggleBtn.setAttribute('aria-expanded', 'true');
  }

  function closeMobileMenu() {
    sidebarEl.classList.remove('open');
    backdropEl.classList.remove('visible');
    backdropEl.setAttribute('aria-hidden', 'true');
    menuToggleBtn.setAttribute('aria-expanded', 'false');
  }

  function closeModal() {
    modalOverlay.hidden = true;
    activeConfirmHandler = null;
  }

  function openConfirmModal(options) {
    const opts = options || {};
    modalTitle.textContent = opts.title || 'Confirm Action';
    modalBody.innerHTML = opts.message || 'Are you sure?';
    activeConfirmHandler = typeof opts.onConfirm === 'function' ? opts.onConfirm : null;

    const confirmBtnClass = opts.danger ? 'btn btn-danger' : 'btn btn-primary';
    modalFooter.innerHTML =
      '<button type="button" class="btn btn-secondary" id="modalCancelBtn">' + escapeHtml(opts.cancelLabel || 'Cancel') + '</button>' +
      '<button type="button" class="' + confirmBtnClass + '" id="modalConfirmBtn">' + escapeHtml(opts.confirmLabel || 'Confirm') + '</button>';

    modalOverlay.hidden = false;

    const cancelBtn = document.getElementById('modalCancelBtn');
    const confirmBtn = document.getElementById('modalConfirmBtn');

    cancelBtn.addEventListener('click', closeModal);
    confirmBtn.addEventListener('click', function () {
      const handler = activeConfirmHandler;
      closeModal();
      if (handler) handler();
    });

    confirmBtn.focus();
  }

  function openAddPersonModal() {
    modalTitle.textContent = 'Add New Person';
    activeConfirmHandler = null;
    modalBody.innerHTML =
      '<form id="addPersonForm" novalidate>' +
        '<div id="addPersonError" class="form-alert error" hidden style="margin-bottom:12px;"></div>' +
        '<div class="form-group">' +
          '<label class="form-label" for="newPersonNameInput">Person Name *</label>' +
          '<input type="text" id="newPersonNameInput" class="form-input" maxlength="50" placeholder="Enter name" autocomplete="off" required />' +
          '<span class="form-hint">Starts with zero income, zero expenses, and completely separate budgets.</span>' +
        '</div>' +
      '</form>';

    modalFooter.innerHTML =
      '<button type="button" class="btn btn-secondary" id="addPersonCancelBtn">Cancel</button>' +
      '<button type="submit" form="addPersonForm" class="btn btn-green" id="addPersonSubmitBtn">Create Profile</button>';

    modalOverlay.hidden = false;

    const inputEl = document.getElementById('newPersonNameInput');
    const errEl = document.getElementById('addPersonError');
    const cancelBtn = document.getElementById('addPersonCancelBtn');
    const formEl = document.getElementById('addPersonForm');

    cancelBtn.addEventListener('click', function () {
      renderPersonSelector();
      closeModal();
    });

    formEl.addEventListener('submit', function (e) {
      e.preventDefault();
      const res = Storage.createProfile(inputEl.value);
      if (!res.ok) {
        errEl.hidden = false;
        errEl.textContent = res.error;
        inputEl.focus();
        return;
      }
      closeModal();
      notifyPagesProfileChanged();
      appState = Storage.getState();
      renderPersonSelector();
      navigate('dashboard');
      showToast('Profile "' + res.profile.name + '" created.', 'success');
    });

    inputEl.focus();
  }

  function openRenamePersonModal(profile) {
    modalTitle.textContent = 'Rename Profile';
    activeConfirmHandler = null;
    modalBody.innerHTML =
      '<form id="renamePersonForm" novalidate>' +
        '<div id="renamePersonError" class="form-alert error" hidden style="margin-bottom:12px;"></div>' +
        '<div class="form-group">' +
          '<label class="form-label" for="renamePersonInput">Person Name *</label>' +
          '<input type="text" id="renamePersonInput" class="form-input" maxlength="50" value="' + escapeHtml(profile.name) + '" autocomplete="off" required />' +
        '</div>' +
      '</form>';

    modalFooter.innerHTML =
      '<button type="button" class="btn btn-secondary" id="renamePersonCancelBtn">Cancel</button>' +
      '<button type="submit" form="renamePersonForm" class="btn btn-primary">Save Name</button>';

    modalOverlay.hidden = false;

    const inputEl = document.getElementById('renamePersonInput');
    const errEl = document.getElementById('renamePersonError');

    document.getElementById('renamePersonCancelBtn').addEventListener('click', closeModal);
    document.getElementById('renamePersonForm').addEventListener('submit', function (e) {
      e.preventDefault();
      const res = Storage.renameProfile(profile.id, inputEl.value);
      if (!res.ok) {
        errEl.hidden = false;
        errEl.textContent = res.error;
        inputEl.focus();
        return;
      }
      closeModal();
      appState = Storage.getState();
      renderPersonSelector();
      renderCurrentPage();
      showToast('Profile renamed to "' + res.profile.name + '".', 'success');
    });

    inputEl.focus();
    inputEl.select();
  }

  function showToast(message, type) {
    const el = document.createElement('div');
    el.className = 'toast' + (type ? ' ' + type : '');
    el.textContent = message;
    toastRegion.appendChild(el);
    window.setTimeout(function () {
      if (el.parentNode) el.parentNode.removeChild(el);
    }, 3400);
  }

  function setTopbar(title, subtitle, actionsHtml) {
    pageTitleEl.textContent = title || 'PaisaPath';
    pageSubtitleEl.textContent = subtitle || '';
    topbarActionsEl.innerHTML = actionsHtml || '';
    document.title = (title ? title + ' – ' : '') + 'PaisaPath – Smart Budget Planner';
  }

  function updateActiveNav(page) {
    document.querySelectorAll('#sidebarNav .nav-item').forEach(function (link) {
      const isMatch = link.getAttribute('data-page') === page;
      link.classList.toggle('active', isMatch);
      if (isMatch) {
        link.setAttribute('aria-current', 'page');
      } else {
        link.removeAttribute('aria-current');
      }
    });
  }

  function createContext() {
    return {
      get state() { return appState; },
      contentEl: contentEl,
      icons: ICONS,
      escapeHtml: escapeHtml,
      setTopbar: setTopbar,
      toast: showToast,
      confirm: openConfirmModal,
      navigate: navigate,
      switchProfile: switchProfile,
      openAddPersonModal: openAddPersonModal,
      openRenamePersonModal: openRenamePersonModal,
      rerender: function (opts) {
        renderCurrentPage(opts);
      },
      reloadAndRender: function (opts) {
        appState = Storage.getState();
        renderPersonSelector();
        updateSidebarMonth();
        renderCurrentPage(opts);
      }
    };
  }

  function renderCurrentPage(options) {
    const pageModule = window.PaisaPath.Pages[currentPage];
    if (!pageModule || typeof pageModule.render !== 'function') {
      currentPage = 'dashboard';
    }
    updateActiveNav(currentPage);
    renderPersonSelector();
    updateSidebarMonth();
    window.PaisaPath.Pages[currentPage].render(createContext(), options);
  }

  function resolveHashPage() {
    const raw = (window.location.hash || '').replace(/^#\/?/, '').trim().toLowerCase();
    return VALID_PAGES.includes(raw) ? raw : 'dashboard';
  }

  function navigate(page, options) {
    const target = VALID_PAGES.includes(page) ? page : 'dashboard';
    currentPage = target;
    closeMobileMenu();
    if (window.location.hash !== '#' + target) {
      window.location.hash = '#' + target;
      renderCurrentPage(options);
    } else {
      renderCurrentPage(options);
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
  }

  // Event bindings
  if (personSelectorEl) {
    personSelectorEl.addEventListener('change', function (e) {
      const val = e.target.value;
      if (val === ADD_NEW_OPTION_VALUE) {
        personSelectorEl.value = appState.activeProfileId;
        openAddPersonModal();
      } else {
        switchProfile(val);
      }
    });
  }

  menuToggleBtn.addEventListener('click', openMobileMenu);
  sidebarCloseBtn.addEventListener('click', closeMobileMenu);
  backdropEl.addEventListener('click', closeMobileMenu);
  modalCloseBtn.addEventListener('click', function () {
    renderPersonSelector();
    closeModal();
  });

  modalOverlay.addEventListener('click', function (e) {
    if (e.target === modalOverlay) {
      renderPersonSelector();
      closeModal();
    }
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') {
      if (!modalOverlay.hidden) {
        renderPersonSelector();
        closeModal();
      } else {
        closeMobileMenu();
      }
    }
  });

  document.querySelectorAll('#sidebarNav .nav-item').forEach(function (link) {
    link.addEventListener('click', function (e) {
      e.preventDefault();
      navigate(link.getAttribute('data-page'));
    });
  });

  window.addEventListener('hashchange', function () {
    const next = resolveHashPage();
    if (next !== currentPage) {
      currentPage = next;
      closeMobileMenu();
      renderCurrentPage();
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  });

  // Sync across tabs if LocalStorage changes in another tab
  window.addEventListener('storage', function (e) {
    if (e.key === Constants.STORAGE_KEY) {
      appState = Storage.load();
      notifyPagesProfileChanged();
      renderCurrentPage();
    }
  });

  // Initialize
  currentPage = resolveHashPage();
  if (!window.location.hash) {
    window.history.replaceState(null, '', '#' + currentPage);
  }
  renderCurrentPage();
})();
