(() => {
  'use strict';

  /* =========================================================
     CONSTANTS & STORAGE
     ========================================================= */
  const STORAGE_KEY = 'lowk_pwa_state_v1';
  const LEGACY_STORAGE_KEY = 'cadence_pwa_state_v1';

  const BUILTIN_LISTS = [
    { id: 'urgent', name: 'Do Right Now / Hard Deadline', short: 'Do Right Now' },
    { id: 'important', name: 'Imp Tasks', short: 'Imp Tasks' },
    { id: 'daily', name: 'Daily Tasks', short: 'Daily Tasks' }
  ];

  const ICONS = {
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6L9 17l-5-5"/></svg>',
    star: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>',
    starFilled: '<svg viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>',
    bolt: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>',
    boltFilled: '<svg viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>',
    trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/></svg>',
    restore: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg>',
    edit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9M16.5 3.5a2.12 2.12 0 1 1 3 3L7 19l-4 1 1-4Z"/></svg>'
  };

  /* =========================================================
     DATE HELPERS
     ========================================================= */
  function toDateKey(date = new Date()) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function parseDateKey(key) {
    const [y, m, d] = key.split('-').map(Number);
    return new Date(y, m - 1, d);
  }

  function addDays(date, days) {
    const next = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    next.setDate(next.getDate() + days);
    return next;
  }

  function diffDaysFromToday(dateKey) {
    if (!dateKey) return null;
    return Math.round((parseDateKey(dateKey) - parseDateKey(toDateKey())) / 86400000);
  }

  function formatShortDate(dateKey) {
    if (!dateKey) return '';
    return parseDateKey(dateKey).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  }

  function uid(prefix = 'id') {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  }

  function escapeHtml(str = '') {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function intervalToMs(value, unit) {
    const n = Math.max(1, Number(value) || 1);
    return unit === 'hours' ? n * 3600000 : n * 60000;
  }

  function formatCountdown(nextTriggerAt) {
    if (!nextTriggerAt) return '';
    const diff = nextTriggerAt - Date.now();
    if (diff <= 0) return 'Due now';
    const sec = Math.ceil(diff / 1000);
    if (sec < 60) return `Next in ${sec}s`;
    const min = Math.ceil(sec / 60);
    if (min < 60) return `Next in ${min}m`;
    const hrs = Math.floor(min / 60);
    const rem = min % 60;
    return rem > 0 ? `Next in ${hrs}h ${rem}m` : `Next in ${hrs}h`;
  }

  /* =========================================================
     SEED & STATE MIGRATION
     ========================================================= */
  function buildSeedNudges() {
    return [
      { id: uid('n'), message: 'BE CALM', title: 'Lowk', intervalValue: 30, intervalUnit: 'minutes', category: 'Focus', enabled: false, nextTriggerAt: null },
      { id: uid('n'), message: 'NGA HYDRATE', title: 'Lowk', intervalValue: 60, intervalUnit: 'minutes', category: 'Hydration', enabled: false, nextTriggerAt: null }
    ];
  }

  function normalizeTask(t) {
    if (!t || typeof t !== 'object') return t;
    const isDaily = t.listId === 'daily';
    const finished = isDaily ? false : Boolean(t.finished !== undefined ? t.finished : t.completed);
    const isImportant = isDaily
      ? false
      : typeof t.isImportant === 'boolean'
      ? t.isImportant
      : t.listId === 'important';
    const isDoRightNow = isDaily
      ? false
      : typeof t.isDoRightNow === 'boolean'
      ? t.isDoRightNow
      : t.listId === 'urgent';
    return {
      ...t,
      finished,
      finishedAt: finished ? (t.finishedAt || null) : null,
      completed: isDaily ? Boolean(t.completed) : finished,
      isImportant,
      isDoRightNow
    };
  }

  function buildSeedState() {
    const today = new Date();
    const todayKey = toDateKey(today);
    const makeHistory = (missed = [], includeToday = false) => {
      const h = {};
      for (let i = 1; i <= 14; i++) {
        if (!missed.includes(i)) h[toDateKey(addDays(today, -i))] = true;
      }
      if (includeToday) h[todayKey] = true;
      return h;
    };

    return {
      theme: 'dark',
      lastResetDate: todayKey,
      notifiedLog: {},
      socialMode: false,
      homeBg: { dataUrl: '', dim: 52 },
      quietHours: { enabled: false, start: '00:00', end: '07:30' },
      ntfy: { enabled: false, url: '' },
      nudges: buildSeedNudges(),
      lists: [
        { id: 'topic_college', name: 'College' },
        { id: 'topic_projects', name: 'Side Projects' },
        { id: 'topic_errands', name: 'Errands' }
      ],
      tasks: [
        { id: uid('t'), title: 'Submit OS lab report PDF', notes: 'Double-check scheduling diagrams and upload to the course portal.', listId: 'urgent', deadline: toDateKey(addDays(today, 1)), completed: false, finished: false, finishedAt: null, isImportant: true, isDoRightNow: true, createdAt: Date.now() - 86400000 * 3 },
        { id: uid('t'), title: 'Pay electricity bill', notes: 'Before late fee triggers on the utility portal.', listId: 'urgent', deadline: toDateKey(addDays(today, 2)), completed: false, finished: false, finishedAt: null, isImportant: false, isDoRightNow: true, createdAt: Date.now() - 86400000 * 2 },
        { id: uid('t'), title: 'Plan next week sprint milestones', notes: 'Prioritize top 3 deliverables and block deep-work slots.', listId: 'important', deadline: toDateKey(addDays(today, 5)), completed: false, finished: false, finishedAt: null, isImportant: true, isDoRightNow: false, createdAt: Date.now() - 86400000 * 2 },
        { id: uid('t'), title: 'Prepare slides for Friday demo', notes: 'Keep it under 8 slides with a live walkthrough.', listId: 'important', deadline: toDateKey(addDays(today, 8)), completed: false, finished: false, finishedAt: null, isImportant: true, isDoRightNow: false, createdAt: Date.now() - 86400000 },
        { id: uid('h'), title: 'Workout', notes: '35 min strength training or core session.', listId: 'daily', deadline: null, completed: false, history: makeHistory([3, 7, 11], false), createdAt: Date.now() - 86400000 * 15 },
        { id: uid('h'), title: 'Study', notes: 'Focused 60-minute deep study block, phone away.', listId: 'daily', deadline: null, completed: true, history: makeHistory([5, 10], true), createdAt: Date.now() - 86400000 * 15 },
        { id: uid('h'), title: 'Evening Walk', notes: '20 minutes outside after dinner.', listId: 'daily', deadline: null, completed: false, history: makeHistory([2, 6, 9, 13], false), createdAt: Date.now() - 86400000 * 15 },
        { id: uid('t'), title: 'Review DBMS normalization notes', notes: 'Focus on 3NF and BCNF practice questions.', listId: 'topic_college', deadline: toDateKey(addDays(today, 2)), completed: false, finished: false, finishedAt: null, isImportant: false, isDoRightNow: false, createdAt: Date.now() - 86400000 },
        { id: uid('t'), title: 'Ship dark mode polish for portfolio', notes: 'Tweak spacing and verify mobile breakpoints.', listId: 'topic_projects', deadline: null, completed: false, finished: false, finishedAt: null, isImportant: false, isDoRightNow: false, createdAt: Date.now() - 86400000 * 2 },
        { id: uid('t'), title: 'Pick up prescription & groceries', notes: 'Oats, berries, coffee beans, and cold brew filter.', listId: 'topic_errands', deadline: null, completed: false, finished: false, finishedAt: null, isImportant: false, isDoRightNow: false, createdAt: Date.now() - 86400000 }
      ]
    };
  }

  let state = loadState();
  let currentView = 'home';
  let activeTopicId = null;
  let calendarCursor = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
  let undoTimer = null;
  let bannerTimer = null;
  let midnightTimer = null;
  let nudgeTicker = null;
  const crumplingTaskIds = new Set();
  const finishedOpenSections = new Set();

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY) || localStorage.getItem(LEGACY_STORAGE_KEY);
      if (!raw) {
        const seed = buildSeedState();
        localStorage.setItem(STORAGE_KEY, JSON.stringify(seed));
        return seed;
      }
      const p = JSON.parse(raw);
      const migrated = {
        theme: p.theme === 'light' ? 'light' : 'dark',
        lastResetDate: p.lastResetDate || toDateKey(),
        notifiedLog: p.notifiedLog || {},
        socialMode: Boolean(p.socialMode),
        homeBg: {
          dataUrl: (p.homeBg && p.homeBg.dataUrl) || '',
          dim: p.homeBg && typeof p.homeBg.dim === 'number' ? p.homeBg.dim : 52
        },
        quietHours: {
          enabled: Boolean(p.quietHours && p.quietHours.enabled),
          start: (p.quietHours && p.quietHours.start) || '00:00',
          end: (p.quietHours && p.quietHours.end) || '07:30'
        },
        ntfy: {
          enabled: Boolean(p.ntfy && p.ntfy.enabled),
          url: (p.ntfy && p.ntfy.url) || ''
        },
        nudges: Array.isArray(p.nudges) ? p.nudges : buildSeedNudges(),
        lists: Array.isArray(p.lists) ? p.lists : [],
        tasks: Array.isArray(p.tasks) ? p.tasks.map(normalizeTask) : []
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(migrated));
      return migrated;
    } catch {
      const seed = buildSeedState();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(seed));
      return seed;
    }
  }

  function saveState(options = {}) {
    const { sync = true } = options;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      showToast('Storage full — try a smaller wallpaper image.');
    }
    if (sync && !isApplyingRemote && currentUser && supabaseClient) {
      scheduleCloudPush();
    }
  }

  /* =========================================================
     DOM REFS
     ========================================================= */
  const el = {
    html: document.documentElement,
    body: document.body,
    themeMeta: document.getElementById('meta-theme-color'),
    btnOpenDrawer: document.getElementById('btn-open-drawer'),
    btnCloseDrawer: document.getElementById('btn-close-drawer'),
    drawerBackdrop: document.getElementById('drawer-backdrop'),
    navDrawer: document.getElementById('nav-drawer'),
    drawerCustomLists: document.getElementById('drawer-custom-lists'),
    btnDrawerNewList: document.getElementById('btn-drawer-new-list'),
    drawerDate: document.getElementById('drawer-date'),
    btnDrawerTheme: document.getElementById('btn-drawer-theme'),
    navCountUrgent: document.getElementById('nav-count-urgent'),
    navCountImportant: document.getElementById('nav-count-important'),
    navCountDaily: document.getElementById('nav-count-daily'),
    btnTheme: document.getElementById('btn-theme'),
    themeToggleLabel: document.getElementById('theme-toggle-label'),
    btnSettingsTheme: document.getElementById('btn-settings-theme'),
    homeWallpaper: document.getElementById('home-wallpaper'),
    homeScrim: document.getElementById('home-scrim'),
    homeTasksCount: document.getElementById('home-tasks-count'),
    homeDailyCount: document.getElementById('home-daily-count'),
    homeCalMonth: document.getElementById('home-cal-month'),
    homeCalGrid: document.getElementById('home-cal-grid'),
    yearTrackerCount: document.getElementById('year-tracker-count'),
    yearTrackerYear: document.getElementById('year-tracker-year'),
    yearProgressFill: document.getElementById('year-progress-fill'),
    yearTrackerSub: document.getElementById('year-tracker-sub'),
    alertStrip: document.getElementById('alert-strip'),
    alertStripText: document.getElementById('alert-strip-text'),
    btnAlertJump: document.getElementById('btn-alert-jump'),
    btnAlertEnable: document.getElementById('btn-alert-enable'),
    urgentTaskList: document.getElementById('urgent-task-list'),
    importantTaskList: document.getElementById('important-task-list'),
    dailyTaskList: document.getElementById('daily-task-list'),
    calendarMonthLabel: document.getElementById('calendar-month-label'),
    btnPrevMonth: document.getElementById('btn-prev-month'),
    btnNextMonth: document.getElementById('btn-next-month'),
    calendarStats: document.getElementById('calendar-stats'),
    calendarHabitsList: document.getElementById('calendar-habits-list'),
    topicViewTitle: document.getElementById('topic-view-title'),
    topicTaskList: document.getElementById('topic-task-list'),
    btnEditCurrentTopic: document.getElementById('btn-edit-current-topic'),
    btnAddTopicTask: document.getElementById('btn-add-topic-task'),
    notifStatusText: document.getElementById('notif-status-text'),
    notifStatusBadge: document.getElementById('notif-status-badge'),
    btnRequestPerm: document.getElementById('btn-request-perm'),
    btnNewNudge: document.getElementById('btn-new-nudge'),
    nudgesList: document.getElementById('nudges-list'),
    bgUploadInput: document.getElementById('bg-upload-input'),
    bgPreview: document.getElementById('bg-preview'),
    bgDimSlider: document.getElementById('bg-dim-slider'),
    bgDimValue: document.getElementById('bg-dim-value'),
    btnResetBg: document.getElementById('btn-reset-bg'),
    quietEnabledToggle: document.getElementById('quiet-enabled-toggle'),
    quietTimesRow: document.getElementById('quiet-times-row'),
    quietStartInput: document.getElementById('quiet-start-input'),
    quietEndInput: document.getElementById('quiet-end-input'),
    quietHoursStatus: document.getElementById('quiet-hours-status'),
    ntfyEnabledToggle: document.getElementById('ntfy-enabled-toggle'),
    ntfyUrlInput: document.getElementById('ntfy-url-input'),
    syncAccountSub: document.getElementById('sync-account-sub'),
    syncStatusBadge: document.getElementById('sync-status-badge'),
    authForm: document.getElementById('auth-form'),
    authEmailInput: document.getElementById('auth-email-input'),
    authPasswordInput: document.getElementById('auth-password-input'),
    btnAuthSignIn: document.getElementById('btn-auth-signin'),
    btnAuthSignUp: document.getElementById('btn-auth-signup'),
    authFeedback: document.getElementById('auth-feedback'),
    authSignedIn: document.getElementById('auth-signed-in'),
    authUserEmail: document.getElementById('auth-user-email'),
    syncLastUpdated: document.getElementById('sync-last-updated'),
    btnSyncNow: document.getElementById('btn-sync-now'),
    btnAuthSignOut: document.getElementById('btn-auth-signout'),
    nudgeBanner: document.getElementById('nudge-banner'),
    nudgeBannerTitle: document.getElementById('nudge-banner-title'),
    nudgeBannerBody: document.getElementById('nudge-banner-body'),
    btnCloseBanner: document.getElementById('btn-close-banner'),
    backdrop: document.getElementById('modal-backdrop'),
    taskSheet: document.getElementById('task-sheet'),
    taskSheetTitle: document.getElementById('task-sheet-title'),
    taskForm: document.getElementById('task-form'),
    taskIdInput: document.getElementById('task-id-input'),
    taskTitleInput: document.getElementById('task-title-input'),
    taskNotesInput: document.getElementById('task-notes-input'),
    taskListSelect: document.getElementById('task-list-select'),
    taskDeadlineInput: document.getElementById('task-deadline-input'),
    deadlineField: document.getElementById('deadline-field'),
    dailyHint: document.getElementById('daily-hint'),
    btnDeleteTask: document.getElementById('btn-delete-task'),
    btnSaveTask: document.getElementById('btn-save-task'),
    listSheet: document.getElementById('list-sheet'),
    listSheetTitle: document.getElementById('list-sheet-title'),
    listForm: document.getElementById('list-form'),
    listIdInput: document.getElementById('list-id-input'),
    listNameInput: document.getElementById('list-name-input'),
    btnDeleteList: document.getElementById('btn-delete-list'),
    btnSaveList: document.getElementById('btn-save-list'),
    nudgeSheet: document.getElementById('nudge-sheet'),
    nudgeSheetTitle: document.getElementById('nudge-sheet-title'),
    nudgeForm: document.getElementById('nudge-form'),
    nudgeIdInput: document.getElementById('nudge-id-input'),
    nudgeMessageInput: document.getElementById('nudge-message-input'),
    nudgeTitleInput: document.getElementById('nudge-title-input'),
    nudgeIntervalInput: document.getElementById('nudge-interval-input'),
    nudgeUnitSelect: document.getElementById('nudge-unit-select'),
    nudgeCategorySelect: document.getElementById('nudge-category-select'),
    btnDeleteNudge: document.getElementById('btn-delete-nudge'),
    btnSaveNudge: document.getElementById('btn-save-nudge'),
    daySheet: document.getElementById('day-sheet'),
    daySheetTitle: document.getElementById('day-sheet-title'),
    daySheetSubtitle: document.getElementById('day-sheet-subtitle'),
    daySheetContent: document.getElementById('day-sheet-content'),
    alertsSheet: document.getElementById('alerts-sheet'),
    alertsSheetBody: document.getElementById('alerts-sheet-body'),
    toastContainer: document.getElementById('toast-container')
  };

  /* =========================================================
     THEME & HOME WALLPAPER
     ========================================================= */
  function applyTheme(theme) {
    state.theme = theme === 'light' ? 'light' : 'dark';
    el.html.setAttribute('data-theme', state.theme);
    el.themeMeta.setAttribute('content', state.theme === 'light' ? '#F4F1EA' : '#0B0C0E');
    const isLight = state.theme === 'light';
    el.themeToggleLabel.textContent = isLight ? 'Ink' : 'Paper';
    el.btnDrawerTheme.textContent = isLight ? 'Dark Mode' : 'Light Mode';
    el.btnSettingsTheme.textContent = isLight ? 'Switch to Dark Ink' : 'Switch to Warm Paper';
    saveState();
  }

  function applyHomeWallpaper() {
    const dim = typeof state.homeBg.dim === 'number' ? state.homeBg.dim : 52;
    document.documentElement.style.setProperty('--home-scrim-opacity', (dim / 100).toFixed(2));
    el.bgDimSlider.value = String(dim);
    el.bgDimValue.textContent = `${dim}%`;

    if (state.homeBg.dataUrl) {
      const bgVal = `url("${state.homeBg.dataUrl}")`;
      el.homeWallpaper.style.backgroundImage = bgVal;
      el.bgPreview.style.backgroundImage = bgVal;
      el.btnResetBg.classList.remove('hidden');
    } else {
      el.homeWallpaper.style.backgroundImage = 'none';
      el.bgPreview.style.backgroundImage = 'none';
      el.btnResetBg.classList.add('hidden');
    }
  }

  function compressAndSaveWallpaper(file) {
    if (!file || !file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        const maxDim = 1600;
        let w = img.width;
        let h = img.height;
        if (w > maxDim || h > maxDim) {
          if (w > h) {
            h = Math.round((h * maxDim) / w);
            w = maxDim;
          } else {
            w = Math.round((w * maxDim) / h);
            h = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, w, h);
        const compressed = canvas.toDataURL('image/jpeg', 0.78);
        state.homeBg.dataUrl = compressed;
        saveState();
        applyHomeWallpaper();
        showToast('Home wallpaper updated');
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  }

  /* =========================================================
     SLIDE-OUT DRAWER & NAVIGATION
     ========================================================= */
  function openDrawer() {
    el.navDrawer.classList.add('open');
    el.navDrawer.setAttribute('aria-hidden', 'false');
    el.drawerBackdrop.classList.remove('hidden');
    el.btnOpenDrawer.setAttribute('aria-expanded', 'true');
  }

  function closeDrawer() {
    el.navDrawer.classList.remove('open');
    el.navDrawer.setAttribute('aria-hidden', 'true');
    el.drawerBackdrop.classList.add('hidden');
    el.btnOpenDrawer.setAttribute('aria-expanded', 'false');
  }

  function switchView(viewName, topicId = null) {
    currentView = viewName;
    if (viewName === 'topic' && topicId) {
      activeTopicId = topicId;
    }

    el.body.classList.toggle('is-home', viewName === 'home');

    document.querySelectorAll('.view').forEach((v) => v.classList.remove('active'));
    const target = document.getElementById(`view-${viewName}`);
    if (target) target.classList.add('active');

    document.querySelectorAll('.drawer-link').forEach((btn) => {
      const isMatch =
        viewName === 'topic'
          ? btn.dataset.navTopic === activeTopicId
          : btn.dataset.navView === viewName;
      btn.classList.toggle('active', isMatch);
    });

    closeDrawer();
    renderAll();
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  /* =========================================================
     MIDNIGHT RESET FOR DAILY TASKS
     ========================================================= */
  function checkDailyReset() {
    const todayKey = toDateKey();
    if (state.lastResetDate !== todayKey) {
      state.tasks.forEach((task) => {
        if (task.listId === 'daily') {
          if (!task.history) task.history = {};
          task.completed = Boolean(task.history[todayKey]);
        }
      });
      state.lastResetDate = todayKey;
      saveState();
      renderAll();
    }
    if (midnightTimer) clearTimeout(midnightTimer);
    const now = new Date();
    const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 2);
    midnightTimer = setTimeout(() => {
      checkDailyReset();
      showToast('Daily tasks reset.');
    }, Math.max(1000, next - now));
  }

  /* =========================================================
     NUDGES, SOCIAL MODE & QUIET HOURS
     ========================================================= */
  function parseTimeToMinutes(hhmm) {
    if (!hhmm || !hhmm.includes(':')) return 0;
    const [h, m] = hhmm.split(':').map(Number);
    return h * 60 + m;
  }

  function isInQuietHours(date = new Date()) {
    if (!state.quietHours || !state.quietHours.enabled) return false;
    const start = parseTimeToMinutes(state.quietHours.start || '00:00');
    const end = parseTimeToMinutes(state.quietHours.end || '07:30');
    const now = date.getHours() * 60 + date.getMinutes();
    if (start === end) return false;
    return start < end ? now >= start && now < end : now >= start || now < end;
  }

  function supportsNotifications() {
    return 'Notification' in window;
  }

  function showNudgeBanner(title, rawMessage) {
    if (bannerTimer) clearTimeout(bannerTimer);
    el.nudgeBannerTitle.textContent = title || 'Lowk';
    el.nudgeBannerBody.textContent = rawMessage;
    el.nudgeBanner.classList.remove('hidden');
    bannerTimer = setTimeout(() => el.nudgeBanner.classList.add('hidden'), 5200);
  }

  function sendNtfyPush(title, rawMessage) {
    if (!state.ntfy.enabled) return;
    const url = (state.ntfy.url || '').trim();
    if (!url || !/^https?:\/\//i.test(url)) return;
    fetch(url, { method: 'POST', headers: { Title: title || 'Lowk' }, body: rawMessage }).catch(() => {});
  }

  function fireOsNotification(title, rawMessage, tag = 'lowk-nudge') {
    if (!supportsNotifications() || Notification.permission !== 'granted') return;
    const options = { body: rawMessage, icon: './icons/icon.svg', badge: './icons/icon-192.png', tag, renotify: true };
    if (navigator.serviceWorker && navigator.serviceWorker.controller) {
      navigator.serviceWorker.ready
        .then((reg) => reg.showNotification(title || 'Lowk', options))
        .catch(() => { try { new Notification(title || 'Lowk', options); } catch {} });
    } else {
      try { new Notification(title || 'Lowk', options); } catch {}
    }
  }

  function deliverNudge(nudge, isTest = false) {
    const title = nudge.title && nudge.title.length > 0 ? nudge.title : 'Lowk';
    showNudgeBanner(title, nudge.message);
    fireOsNotification(title, nudge.message, isTest ? `lowk-test-${nudge.id}` : `lowk-nudge-${nudge.id}`);
    sendNtfyPush(title, nudge.message);
  }

  function checkDueNudges() {
    const now = Date.now();
    const quiet = isInQuietHours(new Date(now));
    let changed = false;

    state.nudges.forEach((n) => {
      if (!n.enabled) return;
      const ms = intervalToMs(n.intervalValue, n.intervalUnit);
      if (!n.nextTriggerAt) {
        n.nextTriggerAt = now + ms;
        changed = true;
        return;
      }
      if (now >= n.nextTriggerAt) {
        n.nextTriggerAt = now + ms;
        changed = true;
        if (!quiet) deliverNudge(n, false);
      }
    });

    if (changed) {
      saveState();
      if (currentView === 'nudges') renderNudgesView();
    } else if (currentView === 'nudges') {
      renderNudgesListOnly();
    }
  }

  function toggleSocialMode() {
    const next = !state.socialMode;
    state.socialMode = next;
    const now = Date.now();
    let count = 0;
    state.nudges.forEach((n) => {
      if (n.category === 'Social / Chill') {
        n.enabled = next;
        n.nextTriggerAt = next ? now + intervalToMs(n.intervalValue, n.intervalUnit) : null;
        count++;
      }
    });
    saveState();
    renderAll();
    showToast(next ? `Social Mode on (${count} active)` : `Social Mode off (${count} paused)`);
  }

  async function requestNotificationPermission() {
    if (!supportsNotifications()) {
      showToast('OS notifications unavailable in this browser.');
      return;
    }
    if (Notification.permission === 'granted') {
      showToast('Notifications already granted.');
      return;
    }
    if (Notification.permission === 'denied') {
      showToast('Notifications blocked in browser settings.');
      return;
    }
    const res = await Notification.requestPermission().catch(() => 'default');
    showToast(res === 'granted' ? 'Notifications enabled.' : 'Permission dismissed.');
    renderAll();
  }

  /* =========================================================
     DEADLINE & HABIT HELPERS
     ========================================================= */
  function getDueSoonTasks() {
    return state.tasks
      .filter((t) => !t.finished && !t.completed && t.listId !== 'daily' && t.deadline)
      .map((t) => ({ task: t, daysLeft: diffDaysFromToday(t.deadline) }))
      .filter((x) => x.daysLeft !== null && x.daysLeft <= 3)
      .sort((a, b) => a.daysLeft - b.daysLeft);
  }

  function formatDeadlineText(deadline, completed) {
    if (!deadline) return null;
    const d = diffDaysFromToday(deadline);
    if (completed) return { text: formatShortDate(deadline), cls: '' };
    if (d < 0) return { text: `Overdue ${Math.abs(d)}d`, cls: 'urgent' };
    if (d === 0) return { text: 'Due Today', cls: 'urgent' };
    if (d === 1) return { text: 'Due Tomorrow', cls: 'urgent' };
    if (d <= 3) return { text: `Due in ${d}d`, cls: 'soon' };
    return { text: formatShortDate(deadline), cls: '' };
  }

  function isHabitDoneOn(task, dateKey) {
    return Boolean(task.history && task.history[dateKey]);
  }

  function getHabitStreak(task) {
    const today = new Date();
    let streak = 0;
    let offset = isHabitDoneOn(task, toDateKey(today)) ? 0 : 1;
    while (offset < 365) {
      if (isHabitDoneOn(task, toDateKey(addDays(today, -offset)))) {
        streak++;
        offset++;
      } else break;
    }
    return streak;
  }

  function getMonthStats(task, year, month) {
    const todayKey = toDateKey();
    const days = new Date(year, month + 1, 0).getDate();
    let done = 0;
    let elapsed = 0;
    for (let d = 1; d <= days; d++) {
      const k = toDateKey(new Date(year, month, d));
      if (k > todayKey) continue;
      elapsed++;
      if (isHabitDoneOn(task, k)) done++;
    }
    return { done, elapsed, rate: elapsed ? Math.round((done / elapsed) * 100) : 0 };
  }

  function sortTasks(list) {
    const todayKey = toDateKey();
    return [...list].sort((a, b) => {
      const aDone = a.listId === 'daily' ? isHabitDoneOn(a, todayKey) : Boolean(a.finished || a.completed);
      const bDone = b.listId === 'daily' ? isHabitDoneOn(b, todayKey) : Boolean(b.finished || b.completed);
      if (aDone !== bDone) return aDone ? 1 : -1;
      if (aDone && bDone && a.finishedAt && b.finishedAt) {
        return String(b.finishedAt).localeCompare(String(a.finishedAt));
      }
      if (a.deadline && b.deadline && a.deadline !== b.deadline) return a.deadline.localeCompare(b.deadline);
      if (a.deadline && !b.deadline) return -1;
      if (!a.deadline && b.deadline) return 1;
      return (b.createdAt || 0) - (a.createdAt || 0);
    });
  }

  /* =========================================================
     RENDERING
     ========================================================= */
  function renderTaskRow(task) {
    const isDaily = task.listId === 'daily';
    const isFinished = !isDaily && Boolean(task.finished || task.completed);
    const isDone = isDaily ? isHabitDoneOn(task, toDateKey()) : isFinished;
    const dl = !isDaily ? formatDeadlineText(task.deadline, isFinished) : null;
    const dueSoon = Boolean(dl && dl.cls && !isFinished);
    const streak = isDaily ? getHabitStreak(task) : 0;

    if (isFinished) {
      return `
        <article class="task-row is-finished" data-task-id="${escapeHtml(task.id)}">
          <div class="task-body" data-action="edit">
            <h3 class="task-title">${escapeHtml(task.title)}</h3>
            ${task.notes ? `<p class="task-notes">${escapeHtml(task.notes)}</p>` : ''}
            ${dl ? `<div class="task-meta"><span>${escapeHtml(dl.text)}</span></div>` : ''}
          </div>
          <div class="task-actions">
            <button class="action-icon restore-btn" data-action="restore" type="button" title="Restore task" aria-label="Restore task">${ICONS.restore}<span>Restore</span></button>
            <button class="action-icon delete-btn" data-action="delete" type="button" title="Delete permanently" aria-label="Delete permanently">${ICONS.trash}</button>
          </div>
        </article>
      `;
    }

    if (isDaily) {
      return `
        <article class="task-row ${isDone ? 'completed' : ''}" data-task-id="${escapeHtml(task.id)}">
          <button class="check-btn habit-check ${isDone ? 'checked' : ''}" data-action="toggle" type="button" aria-label="Toggle habit">${ICONS.check}</button>
          <div class="task-body" data-action="edit">
            <h3 class="task-title">${escapeHtml(task.title)}</h3>
            ${task.notes ? `<p class="task-notes">${escapeHtml(task.notes)}</p>` : ''}
            <div class="task-meta"><span>${streak > 0 ? `${streak}d streak` : 'Resets midnight'}</span></div>
          </div>
          <div class="task-actions">
            <button class="action-icon delete-btn" data-action="delete" type="button" title="Delete permanently" aria-label="Delete permanently">${ICONS.trash}</button>
          </div>
        </article>
      `;
    }

    const isImp = Boolean(task.isImportant);
    const isUrg = Boolean(task.isDoRightNow);

    return `
      <article class="task-row ${dueSoon ? 'due-soon' : ''}" data-task-id="${escapeHtml(task.id)}">
        <button class="check-btn" data-action="finish" type="button" title="Finish task" aria-label="Finish task">${ICONS.check}</button>
        <div class="task-body" data-action="edit">
          <h3 class="task-title">${escapeHtml(task.title)}</h3>
          ${task.notes ? `<p class="task-notes">${escapeHtml(task.notes)}</p>` : ''}
          ${dl ? `<div class="task-meta"><span class="task-meta-date ${dl.cls}">${escapeHtml(dl.text)}</span></div>` : ''}
        </div>
        <div class="task-actions">
          <button class="action-icon finish-btn" data-action="finish" type="button" title="Finish task" aria-label="Finish task">${ICONS.check}</button>
          <button class="action-icon promote-imp ${isImp ? 'is-active' : ''}" data-action="toggle-imp" type="button" title="${isImp ? 'Remove from Imp Tasks' : 'Add to Imp Tasks'}" aria-pressed="${isImp}">${isImp ? ICONS.starFilled : ICONS.star}</button>
          <button class="action-icon promote-urgent ${isUrg ? 'is-active' : ''}" data-action="toggle-urgent" type="button" title="${isUrg ? 'Remove from Do Right Now' : 'Add to Do Right Now'}" aria-pressed="${isUrg}">${isUrg ? ICONS.boltFilled : ICONS.bolt}</button>
          <button class="action-icon delete-btn" data-action="delete" type="button" title="Delete permanently" aria-label="Delete permanently">${ICONS.trash}</button>
        </div>
      </article>
    `;
  }

  function renderSectionWithFinished(sectionKey, tasks, emptyText) {
    const active = sortTasks(tasks.filter((t) => !t.finished && !t.completed));
    const finished = sortTasks(tasks.filter((t) => t.finished || t.completed));
    const isOpen = finishedOpenSections.has(sectionKey) ? 'open' : '';

    const activeHtml = active.length
      ? active.map(renderTaskRow).join('')
      : `<div class="empty-state">${emptyText}</div>`;

    const finishedHtml = finished.length
      ? `
        <details class="finished-section" data-finished-section="${escapeHtml(sectionKey)}" ${isOpen}>
          <summary class="finished-summary">
            <span>Finished · ${finished.length}</span>
            <span class="finished-summary-chevron">›</span>
          </summary>
          <div class="finished-list">
            ${finished.map(renderTaskRow).join('')}
          </div>
        </details>
      `
      : '';

    return activeHtml + finishedHtml;
  }

  function getDayOfYear(date = new Date()) {
    const start = new Date(date.getFullYear(), 0, 1);
    const current = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    return Math.floor((current - start) / 86400000) + 1;
  }

  function renderHomeWidgets() {
    const now = new Date();
    const year = now.getFullYear();
    const month = now.getMonth();
    const todayDate = now.getDate();

    // Simple current-month calendar
    el.homeCalMonth.textContent = now.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
    const firstWeekday = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells = [];
    for (let i = 0; i < firstWeekday; i++) cells.push('<span class="home-cal-day"></span>');
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push(`<span class="home-cal-day ${d === todayDate ? 'today' : ''}">${d}</span>`);
    }
    el.homeCalGrid.innerHTML = cells.join('');

    // 365-Day Year Tracker (Dec 30, 2026 => 364/365, Dec 31, 2026 => 365/365, Jan 1, 2027 => 1/365)
    const isLeap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
    const totalDays = isLeap ? 366 : 365;
    const dayNum = getDayOfYear(now);
    const remaining = Math.max(0, totalDays - dayNum);
    const pct = Math.min(100, Math.max(0, (dayNum / totalDays) * 100));

    el.yearTrackerCount.textContent = `${dayNum} / ${totalDays}`;
    el.yearTrackerYear.textContent = String(year);
    el.yearProgressFill.style.width = `${pct.toFixed(2)}%`;
    el.yearTrackerSub.textContent = remaining === 0 ? 'Final day of the year' : remaining === 1 ? '1 day remaining' : `${remaining} days remaining`;
  }

  function renderHomeAndDrawer() {
    const todayKey = toDateKey();
    const activeTasks = state.tasks.filter((t) => t.listId !== 'daily' && !t.finished && !t.completed).length;
    const dailyAll = state.tasks.filter((t) => t.listId === 'daily');
    const dailyDone = dailyAll.filter((t) => isHabitDoneOn(t, todayKey)).length;

    el.homeTasksCount.textContent = String(activeTasks);
    el.homeDailyCount.textContent = `${dailyDone} / ${dailyAll.length}`;
    renderHomeWidgets();

    el.navCountUrgent.textContent = String(state.tasks.filter((t) => t.listId !== 'daily' && !t.finished && !t.completed && t.isDoRightNow).length);
    el.navCountImportant.textContent = String(state.tasks.filter((t) => t.listId !== 'daily' && !t.finished && !t.completed && t.isImportant).length);
    el.navCountDaily.textContent = `${dailyDone}/${dailyAll.length}`;
    el.drawerDate.textContent = new Date().toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });

    el.drawerCustomLists.innerHTML = state.lists
      .map((list) => {
        const count = state.tasks.filter((t) => t.listId === list.id && !t.finished && !t.completed).length;
        const active = currentView === 'topic' && activeTopicId === list.id ? 'active' : '';
        return `
          <div class="drawer-custom-row">
            <button class="drawer-link ${active}" data-nav-topic="${escapeHtml(list.id)}" type="button">
              <span>${escapeHtml(list.name)}</span>
              <span class="mono-count">${count}</span>
            </button>
            <button class="drawer-delete-btn" data-delete-topic="${escapeHtml(list.id)}" type="button" title="Delete list" aria-label="Delete ${escapeHtml(list.name)}">×</button>
          </div>
        `;
      })
      .join('');
  }

  function renderAlertLine() {
    const due = getDueSoonTasks();
    if (due.length === 0 || currentView === 'home' || currentView === 'settings' || currentView === 'nudges') {
      el.alertStrip.classList.add('hidden');
      return;
    }
    el.alertStrip.classList.remove('hidden');
    const overdue = due.filter((x) => x.daysLeft < 0).length;
    el.alertStripText.textContent = overdue
      ? `${due.length} deadline alert${due.length > 1 ? 's' : ''} (${overdue} overdue)`
      : `${due.length} task${due.length > 1 ? 's' : ''} due within 3 days`;
    el.btnAlertEnable.classList.toggle('hidden', !supportsNotifications() || Notification.permission !== 'default');
  }

  function renderTaskViews() {
    const urgent = state.tasks.filter((t) => t.listId !== 'daily' && t.isDoRightNow);
    const imp = state.tasks.filter((t) => t.listId !== 'daily' && t.isImportant);
    const daily = sortTasks(state.tasks.filter((t) => t.listId === 'daily'));

    el.urgentTaskList.innerHTML = renderSectionWithFinished('urgent', urgent, 'Clear slate — no urgent deadlines.');
    el.importantTaskList.innerHTML = renderSectionWithFinished('important', imp, 'Star any task from your lists to promote it here.');
    el.dailyTaskList.innerHTML = daily.length ? daily.map(renderTaskRow).join('') : '<div class="empty-state">No daily habits yet.</div>';

    if (currentView === 'topic' && activeTopicId) {
      const list = state.lists.find((l) => l.id === activeTopicId);
      if (list) {
        el.topicViewTitle.textContent = list.name;
        const items = state.tasks.filter((t) => t.listId === list.id);
        el.topicTaskList.innerHTML = renderSectionWithFinished(`topic:${list.id}`, items, `Nothing in ${escapeHtml(list.name)} yet.`);
      }
    }
  }

  function renderCalendar() {
    const year = calendarCursor.getFullYear();
    const month = calendarCursor.getMonth();
    const todayKey = toDateKey();
    el.calendarMonthLabel.textContent = calendarCursor.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });

    const habits = state.tasks.filter((t) => t.listId === 'daily');
    if (habits.length === 0) {
      el.calendarStats.innerHTML = '';
      el.calendarHabitsList.innerHTML = '<div class="empty-state">Add a daily task to track consistency.</div>';
      return;
    }

    const doneToday = habits.filter((h) => isHabitDoneOn(h, todayKey)).length;
    const avgRate = Math.round(habits.reduce((s, h) => s + getMonthStats(h, year, month).rate, 0) / habits.length);
    const bestStreak = Math.max(...habits.map(getHabitStreak));

    el.calendarStats.innerHTML = `
      <div class="cal-stat-item"><span class="cal-stat-num">${doneToday}/${habits.length}</span><span class="mono-label">Today</span></div>
      <div class="cal-stat-item"><span class="cal-stat-num">${avgRate}%</span><span class="mono-label">Month Rate</span></div>
      <div class="cal-stat-item"><span class="cal-stat-num">${bestStreak}d</span><span class="mono-label">Best Streak</span></div>
    `;

    const firstWeekday = new Date(year, month, 1).getDay();
    const days = new Date(year, month + 1, 0).getDate();
    const wk = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

    el.calendarHabitsList.innerHTML = habits
      .map((habit) => {
        const stats = getMonthStats(habit, year, month);
        const cells = [];
        for (let i = 0; i < firstWeekday; i++) cells.push('<span class="cal-cell empty"></span>');
        for (let d = 1; d <= days; d++) {
          const k = toDateKey(new Date(year, month, d));
          const isFuture = k > todayKey;
          const isToday = k === todayKey;
          const done = isHabitDoneOn(habit, k);
          let cls = 'cal-cell';
          if (isFuture) cls += ' future';
          else if (done) cls += ' done';
          else if (isToday) cls += ' today-pending';
          else cls += ' missed';
          cells.push(`<button class="${cls}" type="button" ${isFuture ? 'disabled' : ''} data-cal-habit="${escapeHtml(habit.id)}" data-cal-date="${k}">${d}</button>`);
        }
        return `
          <article class="habit-cal-block">
            <div class="habit-cal-head">
              <h3 class="habit-cal-name">${escapeHtml(habit.title)}</h3>
              <span class="mono-label">${stats.rate}% · ${getHabitStreak(habit)}d</span>
            </div>
            <div class="cal-weekdays">${wk.map((x) => `<span>${x}</span>`).join('')}</div>
            <div class="cal-grid">${cells.join('')}</div>
          </article>
        `;
      })
      .join('');
  }

  function renderNudgesListOnly() {
    if (state.nudges.length === 0) {
      el.nudgesList.innerHTML = '<div class="empty-state">No nudges configured yet.</div>';
      return;
    }
    const quiet = isInQuietHours();
    el.nudgesList.innerHTML = state.nudges
      .map((n) => {
        const unit = n.intervalUnit === 'hours' ? 'hr' : 'min';
        const status = n.enabled ? (quiet ? 'Silenced (Quiet Hours)' : formatCountdown(n.nextTriggerAt)) : 'Paused';
        return `
          <article class="nudge-row ${n.enabled ? '' : 'is-paused'}" data-nudge-id="${escapeHtml(n.id)}">
            <div class="nudge-info" data-nudge-action="edit">
              <h3 class="nudge-message">${escapeHtml(n.message)}</h3>
              <div class="nudge-meta">
                <span>${escapeHtml(n.title || 'Lowk')}</span>
                <span class="${n.category === 'Social / Chill' ? 'social-tag' : ''}">${escapeHtml(n.category || 'Custom')}</span>
                <span>Every ${escapeHtml(n.intervalValue)} ${unit}</span>
                <span>${escapeHtml(status)}</span>
              </div>
            </div>
            <div class="nudge-controls">
              <button class="text-btn" type="button" data-nudge-action="test">Test</button>
              <label class="switch" aria-label="Toggle nudge">
                <input type="checkbox" data-nudge-action="toggle" ${n.enabled ? 'checked' : ''} />
                <span class="switch-slider"></span>
              </label>
              <button class="action-icon delete-btn" type="button" data-nudge-action="delete" title="Delete">${ICONS.trash}</button>
            </div>
          </article>
        `;
      })
      .join('');
  }

  function renderNudgesView() {
    if (!supportsNotifications()) {
      el.notifStatusBadge.textContent = 'Unavailable';
      el.notifStatusText.textContent = 'Browser lacks OS notifications; foreground banner still works.';
      el.btnRequestPerm.classList.add('hidden');
    } else if (Notification.permission === 'granted') {
      el.notifStatusBadge.textContent = 'Granted';
      el.notifStatusText.textContent = 'Real OS popups + foreground banner enabled.';
      el.btnRequestPerm.classList.add('hidden');
    } else if (Notification.permission === 'denied') {
      el.notifStatusBadge.textContent = 'Blocked';
      el.notifStatusText.textContent = 'Unblock notifications in browser site settings.';
      el.btnRequestPerm.classList.add('hidden');
    } else {
      el.notifStatusBadge.textContent = 'Default';
      el.notifStatusText.textContent = 'Tap Enable to allow OS popup notifications.';
      el.btnRequestPerm.classList.remove('hidden');
    }
    renderNudgesListOnly();
  }

  function renderSettingsView() {
    applyHomeWallpaper();
    el.quietEnabledToggle.checked = Boolean(state.quietHours.enabled);
    el.quietStartInput.value = state.quietHours.start || '00:00';
    el.quietEndInput.value = state.quietHours.end || '07:30';
    el.quietTimesRow.classList.toggle('is-disabled', !state.quietHours.enabled);
    el.quietHoursStatus.textContent = state.quietHours.enabled
      ? isInQuietHours()
        ? 'Active now — nudges silenced'
        : `Scheduled ${state.quietHours.start} – ${state.quietHours.end}`
      : 'Silence recurring nudges automatically';

    el.ntfyEnabledToggle.checked = Boolean(state.ntfy.enabled);
    if (document.activeElement !== el.ntfyUrlInput) {
      el.ntfyUrlInput.value = state.ntfy.url || '';
    }
  }

  function renderAll() {
    renderHomeAndDrawer();
    renderAlertLine();
    renderTaskViews();
    renderCalendar();
    renderNudgesView();
    renderSettingsView();
  }

  /* =========================================================
     MODALS / SHEETS
     ========================================================= */
  function closeAllSheets() {
    el.backdrop.classList.add('hidden');
    [el.taskSheet, el.listSheet, el.nudgeSheet, el.daySheet, el.alertsSheet].forEach((s) => s.classList.add('hidden'));
  }

  function openSheet(sheet) {
    closeAllSheets();
    el.backdrop.classList.remove('hidden');
    sheet.classList.remove('hidden');
  }

  function populateListSelect(selectedId) {
    const builtins = BUILTIN_LISTS.map((l) => `<option value="${l.id}">${escapeHtml(l.name)}</option>`).join('');
    const customs = state.lists.map((l) => `<option value="${escapeHtml(l.id)}">${escapeHtml(l.name)}</option>`).join('');
    el.taskListSelect.innerHTML = customs ? `<optgroup label="Core">${builtins}</optgroup><optgroup label="Custom Lists">${customs}</optgroup>` : builtins;
    el.taskListSelect.value = selectedId || 'important';
    const isDaily = el.taskListSelect.value === 'daily';
    el.deadlineField.classList.toggle('hidden', isDaily);
    el.dailyHint.classList.toggle('hidden', !isDaily);
  }

  function openTaskSheet(taskId = null, defaultListId = null) {
    if (taskId) {
      const t = state.tasks.find((x) => x.id === taskId);
      if (!t) return;
      el.taskSheetTitle.textContent = 'Edit Task';
      el.btnSaveTask.textContent = 'Update';
      el.btnDeleteTask.classList.remove('hidden');
      el.taskIdInput.value = t.id;
      el.taskTitleInput.value = t.title;
      el.taskNotesInput.value = t.notes || '';
      populateListSelect(t.listId);
      el.taskDeadlineInput.value = t.deadline || '';
    } else {
      el.taskSheetTitle.textContent = 'New Task';
      el.btnSaveTask.textContent = 'Save Task';
      el.btnDeleteTask.classList.add('hidden');
      el.taskIdInput.value = '';
      el.taskTitleInput.value = '';
      el.taskNotesInput.value = '';
      populateListSelect(defaultListId || (currentView === 'topic' ? activeTopicId : 'important'));
      el.taskDeadlineInput.value = '';
    }
    openSheet(el.taskSheet);
    setTimeout(() => el.taskTitleInput.focus(), 60);
  }

  function openListSheet(listId = null) {
    if (listId) {
      const l = state.lists.find((x) => x.id === listId);
      if (!l) return;
      el.listSheetTitle.textContent = 'Edit List';
      el.btnSaveList.textContent = 'Save';
      el.btnDeleteList.classList.remove('hidden');
      el.listIdInput.value = l.id;
      el.listNameInput.value = l.name;
    } else {
      el.listSheetTitle.textContent = 'New List';
      el.btnSaveList.textContent = 'Create';
      el.btnDeleteList.classList.add('hidden');
      el.listIdInput.value = '';
      el.listNameInput.value = '';
    }
    openSheet(el.listSheet);
    setTimeout(() => el.listNameInput.focus(), 60);
  }

  function openNudgeSheet(nudgeId = null) {
    if (nudgeId) {
      const n = state.nudges.find((x) => x.id === nudgeId);
      if (!n) return;
      el.nudgeSheetTitle.textContent = 'Edit Nudge';
      el.btnSaveNudge.textContent = 'Update';
      el.btnDeleteNudge.classList.remove('hidden');
      el.nudgeIdInput.value = n.id;
      el.nudgeMessageInput.value = n.message;
      el.nudgeTitleInput.value = n.title || 'Lowk';
      el.nudgeIntervalInput.value = n.intervalValue || 30;
      el.nudgeUnitSelect.value = n.intervalUnit || 'minutes';
      el.nudgeCategorySelect.value = n.category || 'Custom';
    } else {
      el.nudgeSheetTitle.textContent = 'New Nudge';
      el.btnSaveNudge.textContent = 'Save Nudge';
      el.btnDeleteNudge.classList.add('hidden');
      el.nudgeIdInput.value = '';
      el.nudgeMessageInput.value = '';
      el.nudgeTitleInput.value = 'Lowk';
      el.nudgeIntervalInput.value = '30';
      el.nudgeUnitSelect.value = 'minutes';
      el.nudgeCategorySelect.value = 'Focus';
    }
    openSheet(el.nudgeSheet);
    setTimeout(() => el.nudgeMessageInput.focus(), 60);
  }

  function openDaySheet(dateKey) {
    el.daySheetTitle.textContent = formatShortDate(dateKey);
    el.daySheetSubtitle.textContent = parseDateKey(dateKey).toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
    renderDaySheetRows(dateKey);
    openSheet(el.daySheet);
  }

  function renderDaySheetRows(dateKey) {
    const habits = state.tasks.filter((t) => t.listId === 'daily');
    el.daySheetContent.innerHTML = habits
      .map((h) => {
        const done = isHabitDoneOn(h, dateKey);
        return `
          <div class="day-habit-row">
            <div>
              <div class="row-label">${escapeHtml(h.title)}</div>
              <div class="mono-label">${done ? 'Completed' : dateKey === toDateKey() ? 'Pending' : 'Missed'}</div>
            </div>
            <button class="btn-outline" type="button" data-day-toggle-habit="${escapeHtml(h.id)}" data-day-toggle-date="${dateKey}">${done ? 'Undo' : 'Mark Done'}</button>
          </div>
        `;
      })
      .join('');
  }

  function openAlertsSheet() {
    const due = getDueSoonTasks();
    el.alertsSheetBody.innerHTML = due.length ? due.map((x) => renderTaskRow(x.task)).join('') : '<div class="empty-state">No urgent deadlines right now.</div>';
    openSheet(el.alertsSheet);
  }

  function showToast(msg, actionLabel = null, onAction = null) {
    if (undoTimer) clearTimeout(undoTimer);
    el.toastContainer.innerHTML = '';
    const t = document.createElement('div');
    t.className = 'toast';
    t.innerHTML = `<span>${escapeHtml(msg)}</span>`;
    if (actionLabel && onAction) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'toast-action';
      b.textContent = actionLabel;
      b.addEventListener('click', () => { onAction(); t.remove(); });
      t.appendChild(b);
    }
    el.toastContainer.appendChild(t);
    undoTimer = setTimeout(() => t.remove(), 3400);
  }

  /* =========================================================
     EVENTS
     ========================================================= */
  function bindEvents() {
    // Drawer
    el.btnOpenDrawer.addEventListener('click', openDrawer);
    el.btnCloseDrawer.addEventListener('click', closeDrawer);
    el.drawerBackdrop.addEventListener('click', closeDrawer);
    el.navDrawer.addEventListener('click', (e) => {
      const delBtn = e.target.closest('[data-delete-topic]');
      if (delBtn) {
        e.stopPropagation();
        const topicId = delBtn.dataset.deleteTopic;
        const list = state.lists.find((l) => l.id === topicId);
        if (!list) return;
        if (!window.confirm(`Delete "${list.name}"? Tasks inside will move to Imp Tasks.`)) return;
        state.tasks.forEach((t) => { if (t.listId === topicId) t.listId = 'important'; });
        state.lists = state.lists.filter((l) => l.id !== topicId);
        if (currentView === 'topic' && activeTopicId === topicId) {
          activeTopicId = null;
          switchView('important');
        }
        saveState();
        renderAll();
        showToast(`Deleted "${list.name}"`);
        return;
      }
      const viewBtn = e.target.closest('[data-nav-view]');
      if (viewBtn) return switchView(viewBtn.dataset.navView);
      const topicBtn = e.target.closest('[data-nav-topic]');
      if (topicBtn) return switchView('topic', topicBtn.dataset.navTopic);
    });
    el.btnDrawerNewList.addEventListener('click', () => { closeDrawer(); openListSheet(); });

    // Home stat jump
    document.querySelectorAll('[data-jump-view]').forEach((node) => {
      node.addEventListener('click', () => switchView(node.dataset.jumpView));
      node.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') switchView(node.dataset.jumpView); });
    });

    // Theme toggles
    const flipTheme = () => applyTheme(state.theme === 'dark' ? 'light' : 'dark');
    el.btnTheme.addEventListener('click', flipTheme);
    el.btnDrawerTheme.addEventListener('click', flipTheme);
    el.btnSettingsTheme.addEventListener('click', flipTheme);

    // Wallpaper uploader & dim slider
    el.bgUploadInput.addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (file) compressAndSaveWallpaper(file);
      e.target.value = '';
    });
    el.bgDimSlider.addEventListener('input', () => {
      state.homeBg.dim = parseInt(el.bgDimSlider.value, 10) || 52;
      applyHomeWallpaper();
      saveState();
    });
    el.btnResetBg.addEventListener('click', () => {
      state.homeBg.dataUrl = '';
      saveState();
      applyHomeWallpaper();
      showToast('Wallpaper reset');
    });

    // Alerts
    el.btnAlertJump.addEventListener('click', openAlertsSheet);
    el.btnAlertEnable.addEventListener('click', requestNotificationPermission);
    el.btnRequestPerm.addEventListener('click', requestNotificationPermission);
    el.btnCloseBanner.addEventListener('click', () => el.nudgeBanner.classList.add('hidden'));

    // New task triggers
    document.querySelectorAll('[data-open-new-task]').forEach((btn) => {
      btn.addEventListener('click', () => openTaskSheet(null, btn.dataset.openNewTask));
    });
    el.btnAddTopicTask.addEventListener('click', () => openTaskSheet(null, activeTopicId));
    el.btnEditCurrentTopic.addEventListener('click', () => activeTopicId && openListSheet(activeTopicId));
    el.btnNewNudge.addEventListener('click', () => openNudgeSheet());

    // Sheet closing
    el.backdrop.addEventListener('click', closeAllSheets);
    document.querySelectorAll('[data-close-sheet]').forEach((b) => b.addEventListener('click', closeAllSheets));
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { closeAllSheets(); closeDrawer(); } });

    // Task form
    el.taskListSelect.addEventListener('change', () => {
      const isDaily = el.taskListSelect.value === 'daily';
      el.deadlineField.classList.toggle('hidden', isDaily);
      el.dailyHint.classList.toggle('hidden', !isDaily);
    });
    el.taskForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const title = el.taskTitleInput.value.trim();
      if (!title) return;
      const id = el.taskIdInput.value;
      const listId = el.taskListSelect.value;
      const notes = el.taskNotesInput.value.trim();
      const deadline = listId === 'daily' ? null : el.taskDeadlineInput.value || null;
      if (id) {
        const t = state.tasks.find((x) => x.id === id);
        if (t) {
          t.title = title; t.notes = notes; t.listId = listId; t.deadline = deadline;
          if (listId === 'daily') {
            if (!t.history) t.history = {};
            t.completed = Boolean(t.history[toDateKey()]);
            t.finished = false;
            t.finishedAt = null;
            t.isImportant = false;
            t.isDoRightNow = false;
          } else {
            if (listId === 'urgent') t.isDoRightNow = true;
            if (listId === 'important') t.isImportant = true;
          }
        }
        showToast('Task updated');
      } else {
        state.tasks.unshift(normalizeTask({
          id: uid(listId === 'daily' ? 'h' : 't'),
          title,
          notes,
          listId,
          deadline,
          completed: false,
          finished: false,
          finishedAt: null,
          isImportant: listId === 'important',
          isDoRightNow: listId === 'urgent',
          history: listId === 'daily' ? {} : undefined,
          createdAt: Date.now()
        }));
        showToast('Task added');
      }
      saveState(); closeAllSheets(); renderAll();
    });
    el.btnDeleteTask.addEventListener('click', () => {
      const id = el.taskIdInput.value;
      if (!id) return;
      const idx = state.tasks.findIndex((t) => t.id === id);
      if (idx === -1) return;
      const [removed] = state.tasks.splice(idx, 1);
      saveState(); closeAllSheets(); renderAll();
      showToast('Task deleted', 'Undo', () => { state.tasks.splice(idx, 0, removed); saveState(); renderAll(); });
    });

    // List form
    el.listForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const name = el.listNameInput.value.trim();
      if (!name) return;
      const id = el.listIdInput.value;
      if (id) {
        const l = state.lists.find((x) => x.id === id);
        if (l) l.name = name;
        showToast('List renamed');
      } else {
        const nl = { id: uid('topic'), name };
        state.lists.push(nl);
        activeTopicId = nl.id;
        currentView = 'topic';
        el.body.classList.remove('is-home');
        document.querySelectorAll('.view').forEach((v) => v.classList.remove('active'));
        document.getElementById('view-topic').classList.add('active');
        showToast(`Created "${name}"`);
      }
      saveState(); closeAllSheets(); renderAll();
    });
    el.btnDeleteList.addEventListener('click', () => {
      const id = el.listIdInput.value;
      if (!id) return;
      state.tasks.forEach((t) => {
        if (t.listId === id) {
          t.listId = 'important';
          if (!t.isDoRightNow) t.isImportant = true;
        }
      });
      state.lists = state.lists.filter((l) => l.id !== id);
      saveState(); closeAllSheets(); switchView('important');
      showToast('List deleted (tasks moved to Imp Tasks)');
    });

    // Nudge form (EXACT verbatim text preserved — zero trim, zero case change)
    el.nudgeForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const rawMessage = el.nudgeMessageInput.value;
      if (!rawMessage || !/\S/.test(rawMessage)) return;
      const rawTitle = el.nudgeTitleInput.value.length > 0 ? el.nudgeTitleInput.value : 'Lowk';
      const intervalValue = Math.max(1, parseInt(el.nudgeIntervalInput.value, 10) || 30);
      const intervalUnit = el.nudgeUnitSelect.value === 'hours' ? 'hours' : 'minutes';
      const category = el.nudgeCategorySelect.value || 'Custom';
      const id = el.nudgeIdInput.value;
      if (id) {
        const n = state.nudges.find((x) => x.id === id);
        if (n) {
          n.message = rawMessage; n.title = rawTitle; n.intervalValue = intervalValue; n.intervalUnit = intervalUnit; n.category = category;
          if (n.enabled) n.nextTriggerAt = Date.now() + intervalToMs(intervalValue, intervalUnit);
        }
        showToast('Nudge updated');
      } else {
        state.nudges.push({ id: uid('n'), message: rawMessage, title: rawTitle, intervalValue, intervalUnit, category, enabled: false, nextTriggerAt: null });
        showToast('Nudge created');
      }
      saveState(); closeAllSheets(); renderAll();
    });
    el.btnDeleteNudge.addEventListener('click', () => {
      const id = el.nudgeIdInput.value;
      if (!id) return;
      state.nudges = state.nudges.filter((n) => n.id !== id);
      saveState(); closeAllSheets(); renderAll(); showToast('Nudge deleted');
    });

    // Delegated task actions
    const onTaskClick = (e) => {
      const row = e.target.closest('.task-row');
      const btn = e.target.closest('[data-action]');
      if (!row || !btn) return;
      const id = row.dataset.taskId;
      const action = btn.dataset.action;
      const t = state.tasks.find((x) => x.id === id);
      if (!t) return;

      if (action === 'toggle') {
        const todayKey = toDateKey();
        if (t.listId === 'daily') {
          if (!t.history) t.history = {};
          if (t.history[todayKey]) delete t.history[todayKey];
          else t.history[todayKey] = true;
          t.completed = Boolean(t.history[todayKey]);
          saveState(); renderAll();
        }
      } else if (action === 'finish') {
        if (t.listId === 'daily' || t.finished || crumplingTaskIds.has(id)) return;
        crumplingTaskIds.add(id);
        // Restart animation cleanly if needed
        row.classList.remove('is-crumpling');
        void row.offsetWidth;
        row.classList.add('is-crumpling');
        setTimeout(() => {
          crumplingTaskIds.delete(id);
          t.finished = true;
          t.completed = true;
          t.finishedAt = new Date().toISOString();
          saveState();
          renderAll();
          if (!el.alertsSheet.classList.contains('hidden')) openAlertsSheet();
          showToast('Finished', 'Undo', () => {
            t.finished = false;
            t.completed = false;
            t.finishedAt = null;
            saveState();
            renderAll();
          });
        }, 560);
        return;
      } else if (action === 'restore') {
        if (t.listId === 'daily') return;
        t.finished = false;
        t.completed = false;
        t.finishedAt = null;
        saveState();
        renderAll();
        showToast('Task restored');
      } else if (action === 'edit') {
        openTaskSheet(id);
      } else if (action === 'toggle-imp') {
        t.isImportant = !t.isImportant;
        saveState();
        renderAll();
        showToast(t.isImportant ? 'Added to Imp Tasks' : 'Removed from Imp Tasks');
      } else if (action === 'toggle-urgent') {
        t.isDoRightNow = !t.isDoRightNow;
        saveState();
        renderAll();
        showToast(t.isDoRightNow ? 'Added to Do Right Now' : 'Removed from Do Right Now');
      } else if (action === 'delete') {
        const idx = state.tasks.findIndex((x) => x.id === id);
        const [removed] = state.tasks.splice(idx, 1);
        saveState(); renderAll();
        showToast('Task deleted', 'Undo', () => { state.tasks.splice(idx, 0, removed); saveState(); renderAll(); });
      }
      if (!el.alertsSheet.classList.contains('hidden')) openAlertsSheet();
    };
    const onFinishedToggle = (e) => {
      const details = e.target;
      if (!details || !details.matches || !details.matches('details[data-finished-section]')) return;
      const key = details.dataset.finishedSection;
      if (details.open) finishedOpenSections.add(key);
      else finishedOpenSections.delete(key);
    };
    [el.urgentTaskList, el.importantTaskList, el.dailyTaskList, el.topicTaskList, el.alertsSheetBody].forEach((c) => {
      c.addEventListener('click', onTaskClick);
      c.addEventListener('toggle', onFinishedToggle, true);
    });

    // Calendar events
    el.btnPrevMonth.addEventListener('click', () => { calendarCursor = new Date(calendarCursor.getFullYear(), calendarCursor.getMonth() - 1, 1); renderCalendar(); });
    el.btnNextMonth.addEventListener('click', () => { calendarCursor = new Date(calendarCursor.getFullYear(), calendarCursor.getMonth() + 1, 1); renderCalendar(); });
    el.calendarHabitsList.addEventListener('click', (e) => {
      const cell = e.target.closest('[data-cal-date]');
      if (!cell) return;
      const dateKey = cell.dataset.calDate;
      if (dateKey === toDateKey()) {
        const h = state.tasks.find((x) => x.id === cell.dataset.calHabit);
        if (h) {
          if (!h.history) h.history = {};
          if (h.history[dateKey]) delete h.history[dateKey];
          else h.history[dateKey] = true;
          h.completed = Boolean(h.history[dateKey]);
          saveState(); renderAll();
        }
      } else openDaySheet(dateKey);
    });
    el.daySheetContent.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-day-toggle-habit]');
      if (!btn) return;
      const h = state.tasks.find((x) => x.id === btn.dataset.dayToggleHabit);
      const dk = btn.dataset.dayToggleDate;
      if (h) {
        if (!h.history) h.history = {};
        if (h.history[dk]) delete h.history[dk];
        else h.history[dk] = true;
        if (dk === toDateKey()) h.completed = Boolean(h.history[dk]);
        saveState(); renderAll(); renderDaySheetRows(dk);
      }
    });

    // Nudges list delegation
    el.nudgesList.addEventListener('click', (e) => {
      const row = e.target.closest('.nudge-row');
      const act = e.target.closest('[data-nudge-action]');
      if (!row || !act) return;
      const n = state.nudges.find((x) => x.id === row.dataset.nudgeId);
      if (!n) return;
      const a = act.dataset.nudgeAction;
      if (a === 'toggle') {
        n.enabled = act.checked;
        n.nextTriggerAt = n.enabled ? Date.now() + intervalToMs(n.intervalValue, n.intervalUnit) : null;
        saveState(); renderAll();
      } else if (a === 'test') {
        deliverNudge(n, true);
      } else if (a === 'edit') {
        openNudgeSheet(n.id);
      } else if (a === 'delete') {
        const idx = state.nudges.findIndex((x) => x.id === n.id);
        const [removed] = state.nudges.splice(idx, 1);
        saveState(); renderAll();
        showToast('Nudge deleted', 'Undo', () => { state.nudges.splice(idx, 0, removed); saveState(); renderAll(); });
      }
    });

    // Quiet Hours & ntfy
    const saveQuiet = () => {
      state.quietHours.enabled = el.quietEnabledToggle.checked;
      state.quietHours.start = el.quietStartInput.value || '00:00';
      state.quietHours.end = el.quietEndInput.value || '07:30';
      saveState(); renderSettingsView(); renderNudgesListOnly();
    };
    el.quietEnabledToggle.addEventListener('change', saveQuiet);
    el.quietStartInput.addEventListener('change', saveQuiet);
    el.quietEndInput.addEventListener('change', saveQuiet);
    el.ntfyEnabledToggle.addEventListener('change', () => { state.ntfy.enabled = el.ntfyEnabledToggle.checked; saveState(); });
    el.ntfyUrlInput.addEventListener('input', () => { state.ntfy.url = el.ntfyUrlInput.value.trim(); saveState(); });

    // Background & focus timers
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { checkDailyReset(); checkDueNudges(); } });
    window.addEventListener('focus', () => checkDueNudges());
    window.addEventListener('online', () => { if (currentUser && pendingCloudPush) scheduleCloudPush(100); });

    // Supabase Auth & Sync events
    if (el.authForm) {
      el.authForm.addEventListener('submit', (e) => {
        e.preventDefault();
        handleSignIn();
      });
    }
    if (el.btnAuthSignUp) el.btnAuthSignUp.addEventListener('click', handleSignUp);
    if (el.btnAuthSignOut) el.btnAuthSignOut.addEventListener('click', handleSignOut);
    if (el.btnSyncNow) el.btnSyncNow.addEventListener('click', () => currentUser && pushStateToCloud());
  }

  /* =========================================================
     SUPABASE AUTH, OFFLINE-FIRST SYNC & REALTIME
     ========================================================= */
  const SB_CFG = window.LOWK_SUPABASE_CONFIG || {
    SUPABASE_URL: 'https://mnhbbmxgplxynsqbpazz.supabase.co',
    SUPABASE_ANON_KEY: 'sb_publishable_fdQvl6q8xZgUgktloduBRQ_QKz9C7jV',
    TABLE: 'lowk_state',
    MAX_WALLPAPER_BYTES: 950 * 1024
  };

  let supabaseClient = null;
  let currentUser = null;
  let realtimeChannel = null;
  let pushTimer = null;
  let isApplyingRemote = false;
  let pendingCloudPush = false;
  let lastLocalPushIso = null;

  function setSyncStatus(mode, text, lastUpdatedText = null) {
    if (!el.syncStatusBadge) return;
    el.syncStatusBadge.dataset.state = mode;
    el.syncStatusBadge.textContent = text;
    if (lastUpdatedText !== null && el.syncLastUpdated) {
      el.syncLastUpdated.textContent = lastUpdatedText;
    }
  }

  function setAuthFeedback(message, kind = '') {
    if (!el.authFeedback) return;
    el.authFeedback.textContent = message;
    el.authFeedback.className = 'auth-feedback' + (kind ? ` is-${kind}` : '');
  }

  function renderAuthUI() {
    if (!el.authForm || !el.authSignedIn) return;
    if (currentUser) {
      el.authForm.classList.add('hidden');
      el.authSignedIn.classList.remove('hidden');
      el.authUserEmail.textContent = currentUser.email || 'Signed in';
      el.syncAccountSub.textContent = 'Synced in real time across your devices via Supabase.';
    } else {
      el.authForm.classList.remove('hidden');
      el.authSignedIn.classList.add('hidden');
      el.syncAccountSub.textContent = 'Sign in to sync tasks, habits, and nudges across devices.';
      setSyncStatus('local', 'LOCAL ONLY', 'Ready');
    }
  }

  function buildCloudPayload() {
    const bgDataUrl = (state.homeBg && state.homeBg.dataUrl) || '';
    const keepBg = bgDataUrl.length <= (SB_CFG.MAX_WALLPAPER_BYTES || 950 * 1024);
    return {
      theme: state.theme,
      lastResetDate: state.lastResetDate,
      homeBg: {
        dataUrl: keepBg ? bgDataUrl : '',
        dim: state.homeBg && typeof state.homeBg.dim === 'number' ? state.homeBg.dim : 52
      },
      quietHours: state.quietHours,
      ntfy: state.ntfy,
      nudges: state.nudges,
      lists: state.lists,
      tasks: state.tasks
    };
  }

  function hydrateFromCloud(remoteData, updatedAtIso = null) {
    if (!remoteData || typeof remoteData !== 'object') return;
    isApplyingRemote = true;
    try {
      const localBgUrl = (state.homeBg && state.homeBg.dataUrl) || '';
      const remoteBgUrl = (remoteData.homeBg && remoteData.homeBg.dataUrl) || '';
      state = {
        theme: remoteData.theme === 'light' ? 'light' : 'dark',
        lastResetDate: remoteData.lastResetDate || toDateKey(),
        notifiedLog: state.notifiedLog || {},
        socialMode: false,
        homeBg: {
          dataUrl: remoteBgUrl || localBgUrl,
          dim: remoteData.homeBg && typeof remoteData.homeBg.dim === 'number' ? remoteData.homeBg.dim : state.homeBg.dim
        },
        quietHours: {
          enabled: Boolean(remoteData.quietHours && remoteData.quietHours.enabled),
          start: (remoteData.quietHours && remoteData.quietHours.start) || '00:00',
          end: (remoteData.quietHours && remoteData.quietHours.end) || '07:30'
        },
        ntfy: {
          enabled: Boolean(remoteData.ntfy && remoteData.ntfy.enabled),
          url: (remoteData.ntfy && remoteData.ntfy.url) || ''
        },
        nudges: Array.isArray(remoteData.nudges) ? remoteData.nudges : buildSeedNudges(),
        lists: Array.isArray(remoteData.lists) ? remoteData.lists : [],
        tasks: Array.isArray(remoteData.tasks) ? remoteData.tasks.map(normalizeTask) : []
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      applyTheme(state.theme);
      renderAll();
      if (updatedAtIso) {
        const ts = new Date(updatedAtIso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        setSyncStatus('synced', 'SYNCED', `Updated ${ts}`);
      } else {
        setSyncStatus('synced', 'SYNCED');
      }
    } finally {
      isApplyingRemote = false;
    }
  }

  function scheduleCloudPush(delayMs = 500) {
    if (!currentUser || !supabaseClient) return;
    pendingCloudPush = true;
    setSyncStatus('syncing', 'SYNCING...');
    if (pushTimer) clearTimeout(pushTimer);
    pushTimer = setTimeout(() => {
      pushStateToCloud();
    }, delayMs);
  }

  async function pushStateToCloud() {
    if (!currentUser || !supabaseClient) return;
    if (!navigator.onLine) {
      pendingCloudPush = true;
      setSyncStatus('error', 'OFFLINE', 'Will sync when back online');
      return;
    }
    setSyncStatus('syncing', 'SYNCING...');
    const nowIso = new Date().toISOString();
    lastLocalPushIso = nowIso;
    const { error } = await supabaseClient
      .from(SB_CFG.TABLE)
      .upsert(
        { user_id: currentUser.id, data: buildCloudPayload(), updated_at: nowIso },
        { onConflict: 'user_id' }
      );
    if (error) {
      pendingCloudPush = true;
      setSyncStatus('error', 'SYNC ERROR', error.message || 'Retry failed');
      return;
    }
    pendingCloudPush = false;
    const ts = new Date(nowIso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    setSyncStatus('synced', 'SYNCED', `Saved ${ts}`);
  }

  async function pullOrSeedCloud() {
    if (!currentUser || !supabaseClient) return;
    setSyncStatus('syncing', 'SYNCING...');
    const { data, error } = await supabaseClient
      .from(SB_CFG.TABLE)
      .select('data, updated_at')
      .eq('user_id', currentUser.id)
      .maybeSingle();

    if (error) {
      setSyncStatus('error', 'SYNC ERROR', error.message || 'Could not reach cloud');
      return;
    }
    if (!data || !data.data) {
      await pushStateToCloud();
      showToast('Local data backed up to cloud.');
    } else {
      hydrateFromCloud(data.data, data.updated_at);
    }
  }

  function unsubscribeRealtime() {
    if (realtimeChannel && supabaseClient) {
      supabaseClient.removeChannel(realtimeChannel);
    }
    realtimeChannel = null;
  }

  function subscribeRealtime(user) {
    unsubscribeRealtime();
    if (!user || !supabaseClient) return;
    realtimeChannel = supabaseClient
      .channel(`lowk-state-${user.id}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: SB_CFG.TABLE, filter: `user_id=eq.${user.id}` },
        (payload) => {
          const row = payload && payload.new;
          if (!row || !row.data) return;
          if (lastLocalPushIso && row.updated_at && Math.abs(new Date(row.updated_at) - new Date(lastLocalPushIso)) < 1500) {
            return;
          }
          hydrateFromCloud(row.data, row.updated_at);
        }
      )
      .subscribe();
  }

  async function handleSignedInUser(user) {
    currentUser = user;
    renderAuthUI();
    if (!user) {
      unsubscribeRealtime();
      return;
    }
    await pullOrSeedCloud();
    subscribeRealtime(user);
  }

  async function handleSignIn() {
    if (!supabaseClient) return setAuthFeedback('Supabase client unavailable offline.', 'error');
    const email = el.authEmailInput.value.trim();
    const password = el.authPasswordInput.value;
    if (!email || !password) return;
    setAuthFeedback('Signing in...');
    el.btnAuthSignIn.disabled = true;
    const { data, error } = await supabaseClient.auth.signInWithPassword({ email, password });
    el.btnAuthSignIn.disabled = false;
    if (error) return setAuthFeedback(error.message, 'error');
    setAuthFeedback('');
    el.authPasswordInput.value = '';
    await handleSignedInUser(data.user);
    showToast('Signed in & synced');
  }

  async function handleSignUp() {
    if (!supabaseClient) return setAuthFeedback('Supabase client unavailable offline.', 'error');
    const email = el.authEmailInput.value.trim();
    const password = el.authPasswordInput.value;
    if (!email || password.length < 6) {
      return setAuthFeedback('Enter a valid email and 6+ char password.', 'error');
    }
    setAuthFeedback('Creating account...');
    el.btnAuthSignUp.disabled = true;
    const { data, error } = await supabaseClient.auth.signUp({ email, password });
    el.btnAuthSignUp.disabled = false;
    if (error) return setAuthFeedback(error.message, 'error');
    if (data.session && data.user) {
      setAuthFeedback('');
      el.authPasswordInput.value = '';
      await handleSignedInUser(data.user);
      showToast('Account created & synced');
    } else {
      setAuthFeedback('Check your email to confirm your account, then sign in.', 'ok');
    }
  }

  async function handleSignOut() {
    if (!supabaseClient) return;
    if (pushTimer) clearTimeout(pushTimer);
    unsubscribeRealtime();
    await supabaseClient.auth.signOut().catch(() => {});
    currentUser = null;
    pendingCloudPush = false;
    renderAuthUI();
    showToast('Signed out — local data kept');
  }

  async function initSupabase() {
    if (!window.supabase || typeof window.supabase.createClient !== 'function') {
      setSyncStatus('local', 'LOCAL ONLY');
      return;
    }
    try {
      supabaseClient = window.supabase.createClient(SB_CFG.SUPABASE_URL, SB_CFG.SUPABASE_ANON_KEY);
      const { data } = await supabaseClient.auth.getSession();
      if (data && data.session && data.session.user) {
        await handleSignedInUser(data.session.user);
      } else {
        renderAuthUI();
      }
      supabaseClient.auth.onAuthStateChange((_event, session) => {
        const nextUser = session && session.user ? session.user : null;
        if (nextUser && (!currentUser || currentUser.id !== nextUser.id)) {
          handleSignedInUser(nextUser);
        } else if (!nextUser && currentUser) {
          currentUser = null;
          unsubscribeRealtime();
          renderAuthUI();
        }
      });
    } catch {
      setSyncStatus('local', 'LOCAL ONLY');
    }
  }

  function init() {
    el.body.classList.add('is-home');
    applyTheme(state.theme);
    checkDailyReset();
    bindEvents();
    renderAll();
    initSupabase();
    if ('serviceWorker' in navigator && location.protocol !== 'file:') {
      window.addEventListener('load', () => navigator.serviceWorker.register('./service-worker.js').catch(() => {}));
    }
    if (nudgeTicker) clearInterval(nudgeTicker);
    checkDueNudges();
    nudgeTicker = setInterval(checkDueNudges, 15000);
  }

  init();
})();
