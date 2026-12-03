(() => {
  'use strict';

  const STORAGE_KEY = 'situations_kompass_entries_v1';

  const CATEGORIES = {
    idee: { id: 'idee', emoji: '💡', label: 'Idee' },
    problem: { id: 'problem', emoji: '⚡', label: 'Problem / Ärger' },
    energie: { id: 'energie', emoji: '🔋', label: 'Energie-Moment' },
    gedanke: { id: 'gedanke', emoji: '🧠', label: 'Gedanke' }
  };

  const RATING_LABELS = {
    1: '1/5 – Nebensächlich',
    2: '2/5 – Geringe Relevanz',
    3: '3/5 – Interessant',
    4: '4/5 – Wichtig',
    5: '5/5 – Sehr wichtig / Top-Priorität'
  };

  // App State
  const state = {
    entries: [],
    activeTab: 'capture',
    selectedCategory: 'idee',
    filter: 'alle',
    sort: 'date-desc',
    reviewDrafts: new Map(), // entryId -> { rating: number|null, nextStep: string }
    editRating: null,
    pendingImportEntries: null,
    deferredInstallPrompt: null,
    toastTimer: null
  };

  // DOM References
  const dom = {
    todayDateLabel: document.getElementById('today-date-label'),
    offlinePill: document.getElementById('offline-pill'),
    installBtn: document.getElementById('install-btn'),

    // Tabs
    navTabs: document.querySelectorAll('.nav-tab'),
    panels: {
      capture: document.getElementById('panel-capture'),
      review: document.getElementById('panel-review'),
      history: document.getElementById('panel-history')
    },
    navReviewBadge: document.getElementById('nav-review-badge'),
    reviewHeaderBadge: document.getElementById('review-header-badge'),
    historyTotalBadge: document.getElementById('history-total-badge'),

    // Tab 1: Capture
    captureForm: document.getElementById('capture-form'),
    categoryBtns: document.querySelectorAll('.category-btn'),
    entryText: document.getElementById('entry-text'),
    voiceBtn: document.getElementById('voice-btn'),
    selectedCategoryHint: document.getElementById('selected-category-hint'),
    charCount: document.getElementById('char-count'),
    saveEntryBtn: document.getElementById('save-entry-btn'),
    recentTodaySection: document.getElementById('recent-today-section'),
    todayCountPill: document.getElementById('today-count-pill'),
    recentTodayList: document.getElementById('recent-today-list'),

    // Tab 2: Review
    reviewList: document.getElementById('review-list'),
    reviewEmpty: document.getElementById('review-empty'),
    jumpToHistoryBtn: document.getElementById('jump-to-history-btn'),

    // Tab 3: History & Export
    copyGeminiBtn: document.getElementById('copy-gemini-btn'),
    downloadMdBtn: document.getElementById('download-md-btn'),
    exportJsonBtn: document.getElementById('export-json-btn'),
    importJsonBtn: document.getElementById('import-json-btn'),
    importJsonInput: document.getElementById('import-json-input'),
    filterChips: document.querySelectorAll('.filter-chip'),
    countAlle: document.getElementById('count-alle'),
    countBewertet: document.getElementById('count-bewertet'),
    countUnbewertet: document.getElementById('count-unbewertet'),
    sortSelect: document.getElementById('sort-select'),
    historyList: document.getElementById('history-list'),
    historyEmpty: document.getElementById('history-empty'),
    historyEmptyTitle: document.getElementById('history-empty-title'),
    historyEmptyDesc: document.getElementById('history-empty-desc'),
    jumpToCaptureBtn: document.getElementById('jump-to-capture-btn'),

    // Modals & Toast
    editModal: document.getElementById('edit-modal'),
    editForm: document.getElementById('edit-form'),
    editEntryId: document.getElementById('edit-entry-id'),
    editCategory: document.getElementById('edit-category'),
    editText: document.getElementById('edit-text'),
    editStars: document.getElementById('edit-stars'),
    editRatingLabel: document.getElementById('edit-rating-label'),
    editClearRating: document.getElementById('edit-clear-rating'),
    editNextStep: document.getElementById('edit-next-step'),
    closeEditModal: document.getElementById('close-edit-modal'),
    cancelEditBtn: document.getElementById('cancel-edit-btn'),

    importModal: document.getElementById('import-modal'),
    importSummary: document.getElementById('import-summary'),
    importMergeBtn: document.getElementById('import-merge-btn'),
    importReplaceBtn: document.getElementById('import-replace-btn'),
    importCancelBtn: document.getElementById('import-cancel-btn'),
    closeImportModal: document.getElementById('close-import-modal'),

    toast: document.getElementById('toast')
  };

  /* ------------------------------------------------------------------------
     Helpers
     ------------------------------------------------------------------------ */

  function generateId() {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID();
    }
    return `sk-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
  }

  function formatDateDE(dateObj) {
    const d = String(dateObj.getDate()).padStart(2, '0');
    const m = String(dateObj.getMonth() + 1).padStart(2, '0');
    const y = dateObj.getFullYear();
    return `${d}.${m}.${y}`;
  }

  function formatTimeDE(dateObj) {
    const h = String(dateObj.getHours()).padStart(2, '0');
    const min = String(dateObj.getMinutes()).padStart(2, '0');
    return `${h}:${min}`;
  }

  function formatISODate(dateObj) {
    const y = dateObj.getFullYear();
    const m = String(dateObj.getMonth() + 1).padStart(2, '0');
    const d = String(dateObj.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function getCategoryInfo(categoryKey) {
    return CATEGORIES[categoryKey] || CATEGORIES.gedanke;
  }

  function renderStarsText(rating) {
    if (!rating) return '☆☆☆☆☆';
    return '★'.repeat(rating) + '☆'.repeat(5 - rating);
  }

  function showToast(message, isError = false) {
    if (state.toastTimer) {
      clearTimeout(state.toastTimer);
    }
    dom.toast.textContent = message;
    dom.toast.classList.toggle('toast--error', isError);
    dom.toast.hidden = false;

    state.toastTimer = setTimeout(() => {
      dom.toast.hidden = true;
    }, 2800);
  }

  function updateHeaderDate() {
    const now = new Date();
    const formatted = new Intl.DateTimeFormat('de-DE', {
      weekday: 'long',
      day: '2-digit',
      month: 'long',
      year: 'numeric'
    }).format(now);
    dom.todayDateLabel.textContent = formatted;
  }

  /* ------------------------------------------------------------------------
     Storage
     ------------------------------------------------------------------------ */

  function sanitizeEntry(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const text = typeof raw.text === 'string' ? raw.text.trim() : '';
    if (!text) return null;

    const createdDate = raw.createdAt ? new Date(raw.createdAt) : new Date();
    const validDate = Number.isNaN(createdDate.getTime()) ? new Date() : createdDate;
    const category = CATEGORIES[raw.category] ? raw.category : 'gedanke';
    const numericRating = Number(raw.rating);
    const hasValidRating = Number.isInteger(numericRating) && numericRating >= 1 && numericRating <= 5;
    const status = raw.status === 'bewertet' && hasValidRating ? 'bewertet' : 'unbewertet';

    return {
      id: typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : generateId(),
      createdAt: validDate.toISOString(),
      date: typeof raw.date === 'string' && raw.date.trim() ? raw.date.trim() : formatDateDE(validDate),
      time: typeof raw.time === 'string' && raw.time.trim() ? raw.time.trim() : formatTimeDE(validDate),
      category,
      text,
      status,
      rating: status === 'bewertet' ? numericRating : null,
      nextStep: typeof raw.nextStep === 'string' ? raw.nextStep.trim() : '',
      reviewedAt: status === 'bewertet' ? (raw.reviewedAt || new Date().toISOString()) : null
    };
  }

  function loadEntries() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed.map(sanitizeEntry).filter(Boolean);
    } catch (err) {
      console.error('Fehler beim Laden aus LocalStorage:', err);
      return [];
    }
  }

  function saveEntries() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state.entries));
    } catch (err) {
      console.error('Fehler beim Speichern in LocalStorage:', err);
      showToast('Speicher voll – bitte JSON-Backup erstellen.', true);
    }
  }

  /* ------------------------------------------------------------------------
     Tab Navigation & Badges
     ------------------------------------------------------------------------ */

  function switchTab(tabName) {
    if (!dom.panels[tabName]) return;
    state.activeTab = tabName;

    dom.navTabs.forEach((btn) => {
      const isActive = btn.dataset.tab === tabName;
      btn.classList.toggle('is-active', isActive);
      btn.setAttribute('aria-selected', String(isActive));
    });

    Object.entries(dom.panels).forEach(([key, panel]) => {
      const isActive = key === tabName;
      panel.hidden = !isActive;
      panel.classList.toggle('is-active', isActive);
    });

    window.scrollTo(0, 0);
  }

  function updateBadges() {
    const total = state.entries.length;
    const unratedCount = state.entries.filter((e) => e.status === 'unbewertet').length;
    const ratedCount = total - unratedCount;

    // Bottom nav badge on Tab 2
    if (unratedCount > 0) {
      dom.navReviewBadge.textContent = unratedCount > 99 ? '99+' : String(unratedCount);
      dom.navReviewBadge.hidden = false;
    } else {
      dom.navReviewBadge.hidden = true;
    }

    // Header badge inside Tab 2
    dom.reviewHeaderBadge.textContent = unratedCount === 1 ? '1 offen' : `${unratedCount} offen`;
    dom.reviewHeaderBadge.classList.toggle('header-badge--zero', unratedCount === 0);

    // Header badge & filter counts in Tab 3
    dom.historyTotalBadge.textContent = total === 1 ? '1 Eintrag' : `${total} Einträge`;
    dom.countAlle.textContent = String(total);
    dom.countBewertet.textContent = String(ratedCount);
    dom.countUnbewertet.textContent = String(unratedCount);
  }

  /* ------------------------------------------------------------------------
     Tab 1: Schnell-Erfassung
     ------------------------------------------------------------------------ */

  function selectCategory(categoryKey) {
    if (!CATEGORIES[categoryKey]) return;
    state.selectedCategory = categoryKey;

    dom.categoryBtns.forEach((btn) => {
      const isSelected = btn.dataset.category === categoryKey;
      btn.classList.toggle('is-selected', isSelected);
      btn.setAttribute('aria-checked', String(isSelected));
    });

    const cat = getCategoryInfo(categoryKey);
    dom.selectedCategoryHint.textContent = `${cat.emoji} ${cat.label} · Status: unbewertet`;
  }

  function updateCharCount() {
    const len = dom.entryText.value.trim().length;
    dom.charCount.textContent = len === 1 ? '1 Zeichen' : `${len} Zeichen`;
  }

  function handleCaptureSubmit(event) {
    event.preventDefault();
    const text = dom.entryText.value.trim();

    if (!text) {
      dom.entryText.focus();
      dom.entryText.classList.remove('is-shaking');
      void dom.entryText.offsetWidth;
      dom.entryText.classList.add('is-shaking');
      showToast('Bitte gib zuerst einen kurzen Text ein.', true);
      return;
    }

    const now = new Date();
    const newEntry = {
      id: generateId(),
      createdAt: now.toISOString(),
      date: formatDateDE(now),
      time: formatTimeDE(now),
      category: state.selectedCategory,
      text,
      status: 'unbewertet',
      rating: null,
      nextStep: '',
      reviewedAt: null
    };

    state.entries.unshift(newEntry);
    saveEntries();

    dom.entryText.value = '';
    updateCharCount();
    renderAll();

    const cat = getCategoryInfo(newEntry.category);
    showToast(`${cat.emoji} ${cat.label} gespeichert!`);
  }

  function renderRecentToday() {
    const todayStr = formatDateDE(new Date());
    const todayEntries = state.entries
      .filter((e) => e.date === todayStr)
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

    if (todayEntries.length === 0) {
      dom.recentTodaySection.hidden = true;
      dom.recentTodayList.innerHTML = '';
      return;
    }

    dom.recentTodaySection.hidden = false;
    dom.todayCountPill.textContent = String(todayEntries.length);

    dom.recentTodayList.innerHTML = '';
    todayEntries.slice(0, 3).forEach((entry) => {
      const cat = getCategoryInfo(entry.category);
      const li = document.createElement('li');
      li.className = 'recent-item';

      const emojiSpan = document.createElement('span');
      emojiSpan.textContent = cat.emoji;
      emojiSpan.setAttribute('aria-label', cat.label);

      const textSpan = document.createElement('span');
      textSpan.className = 'recent-item-text';
      textSpan.textContent = entry.text;

      const timeSpan = document.createElement('span');
      timeSpan.className = 'recent-item-time';
      timeSpan.textContent = entry.time;

      li.append(emojiSpan, textSpan, timeSpan);
      dom.recentTodayList.appendChild(li);
    });
  }

  function setupVoiceInput() {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) return;

    dom.voiceBtn.hidden = false;
    let recognition = null;
    let isRecording = false;

    dom.voiceBtn.addEventListener('click', () => {
      if (isRecording && recognition) {
        recognition.stop();
        return;
      }

      try {
        recognition = new SpeechRecognition();
        recognition.lang = 'de-DE';
        recognition.interimResults = false;
        recognition.maxAlternatives = 1;

        recognition.onstart = () => {
          isRecording = true;
          dom.voiceBtn.classList.add('is-recording');
          dom.voiceBtn.querySelector('.voice-btn-text').textContent = 'Stopp';
        };

        recognition.onresult = (evt) => {
          const transcript = evt.results[0]?.[0]?.transcript?.trim();
          if (transcript) {
            const current = dom.entryText.value.trim();
            dom.entryText.value = current ? `${current} ${transcript}` : transcript;
            updateCharCount();
          }
        };

        recognition.onerror = () => {
          showToast('Spracheingabe abgebrochen – nutze ggf. das Tastatur-Mikrofon.', true);
        };

        recognition.onend = () => {
          isRecording = false;
          dom.voiceBtn.classList.remove('is-recording');
          dom.voiceBtn.querySelector('.voice-btn-text').textContent = 'Sprechen';
        };

        recognition.start();
      } catch (err) {
        showToast('Spracheingabe konnte nicht gestartet werden.', true);
      }
    });
  }

  /* ------------------------------------------------------------------------
     Tab 2: Abend-Review
     ------------------------------------------------------------------------ */

  function createStarRow(selectedRating, onSelect) {
    const row = document.createElement('div');
    row.className = 'star-row';
    row.setAttribute('role', 'radiogroup');
    row.setAttribute('aria-label', 'Relevanz von 1 bis 5 Sternen');

    for (let i = 1; i <= 5; i += 1) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `star-btn${selectedRating && i <= selectedRating ? ' is-filled' : ''}`;
      btn.dataset.value = String(i);
      btn.setAttribute('role', 'radio');
      btn.setAttribute('aria-checked', String(selectedRating === i));
      btn.setAttribute('aria-label', `${i} von 5 Sternen`);
      btn.textContent = selectedRating && i <= selectedRating ? '★' : '☆';
      btn.addEventListener('click', () => onSelect(i));
      row.appendChild(btn);
    }

    return row;
  }

  function updateStarRowVisuals(rowEl, rating) {
    rowEl.querySelectorAll('.star-btn').forEach((btn) => {
      const val = Number(btn.dataset.value);
      const filled = rating !== null && val <= rating;
      btn.classList.toggle('is-filled', filled);
      btn.textContent = filled ? '★' : '☆';
      btn.setAttribute('aria-checked', String(rating === val));
    });
  }

  function renderReviewList() {
    const unratedEntries = state.entries
      .filter((e) => e.status === 'unbewertet')
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

    dom.reviewList.innerHTML = '';

    if (unratedEntries.length === 0) {
      dom.reviewEmpty.hidden = false;
      return;
    }

    dom.reviewEmpty.hidden = true;

    unratedEntries.forEach((entry) => {
      const cat = getCategoryInfo(entry.category);
      const draft = state.reviewDrafts.get(entry.id) || { rating: null, nextStep: entry.nextStep || '' };

      const card = document.createElement('article');
      card.className = 'entry-card';
      card.dataset.id = entry.id;

      // Top metadata row
      const topRow = document.createElement('div');
      topRow.className = 'entry-card-top';

      const metaLeft = document.createElement('div');
      metaLeft.className = 'entry-meta-left';

      const catBadge = document.createElement('span');
      catBadge.className = `category-badge category-badge--${cat.id}`;
      catBadge.textContent = `${cat.emoji} ${cat.label}`;

      const timeSpan = document.createElement('span');
      timeSpan.className = 'entry-timestamp';
      timeSpan.textContent = `${entry.date} · ${entry.time}`;

      metaLeft.append(catBadge, timeSpan);

      const deleteBtn = document.createElement('button');
      deleteBtn.type = 'button';
      deleteBtn.className = 'icon-btn icon-btn--danger';
      deleteBtn.setAttribute('aria-label', 'Eintrag löschen');
      deleteBtn.title = 'Eintrag löschen';
      deleteBtn.textContent = '🗑️';
      deleteBtn.addEventListener('click', () => deleteEntry(entry.id));

      topRow.append(metaLeft, deleteBtn);

      // Body text
      const body = document.createElement('p');
      body.className = 'entry-body';
      body.textContent = entry.text;

      // Review controls
      const controls = document.createElement('div');
      controls.className = 'review-controls';

      const starSection = document.createElement('div');
      starSection.className = 'star-section';

      const starLabel = document.createElement('span');
      starLabel.className = 'input-label';
      starLabel.textContent = 'Relevanz bewerten';

      const ratingHint = document.createElement('span');
      ratingHint.className = 'rating-hint';
      ratingHint.textContent = draft.rating ? RATING_LABELS[draft.rating] : 'Tippe auf 1 bis 5 Sterne';

      const saveBtn = document.createElement('button');
      saveBtn.type = 'button';
      saveBtn.className = 'primary-btn';
      saveBtn.disabled = !draft.rating;
      saveBtn.textContent = 'Bewertung speichern';

      const starRow = createStarRow(draft.rating, (chosenRating) => {
        draft.rating = chosenRating;
        state.reviewDrafts.set(entry.id, draft);
        updateStarRowVisuals(starRow, chosenRating);
        ratingHint.textContent = RATING_LABELS[chosenRating];
        saveBtn.disabled = false;
      });

      starSection.append(starLabel, starRow, ratingHint);

      // Optional next mini-step
      const stepWrap = document.createElement('div');
      stepWrap.className = 'modal-field';

      const stepLabel = document.createElement('label');
      stepLabel.className = 'input-label';
      const stepInputId = `next-step-${entry.id}`;
      stepLabel.setAttribute('for', stepInputId);
      stepLabel.textContent = 'Nächster Mini-Schritt (optional)';

      const stepInput = document.createElement('input');
      stepInput.type = 'text';
      stepInput.id = stepInputId;
      stepInput.className = 'text-input';
      stepInput.placeholder = 'z. B. 5 Minuten Recherche, Person kurz anschreiben…';
      stepInput.value = draft.nextStep;
      stepInput.addEventListener('input', () => {
        draft.nextStep = stepInput.value;
        state.reviewDrafts.set(entry.id, draft);
      });

      stepWrap.append(stepLabel, stepInput);

      saveBtn.addEventListener('click', () => {
        if (!draft.rating) {
          showToast('Bitte wähle zuerst 1 bis 5 Sterne aus.', true);
          return;
        }
        completeReview(entry.id, draft.rating, stepInput.value.trim(), card);
      });

      controls.append(starSection, stepWrap, saveBtn);
      card.append(topRow, body, controls);
      dom.reviewList.appendChild(card);
    });
  }

  function completeReview(entryId, rating, nextStep, cardEl) {
    const entry = state.entries.find((e) => e.id === entryId);
    if (!entry) return;

    entry.rating = rating;
    entry.nextStep = nextStep;
    entry.status = 'bewertet';
    entry.reviewedAt = new Date().toISOString();

    state.reviewDrafts.delete(entryId);
    saveEntries();

    if (cardEl) {
      cardEl.classList.add('is-leaving');
      setTimeout(() => {
        renderAll();
      }, 200);
    } else {
      renderAll();
    }

    showToast(`Bewertet mit ${rating}/5 Sternen ✓`);
  }

  /* ------------------------------------------------------------------------
     Tab 3: Verlauf & Filter / Sortierung
     ------------------------------------------------------------------------ */

  function getFilteredAndSortedEntries() {
    let list = [...state.entries];

    if (state.filter === 'bewertet') {
      list = list.filter((e) => e.status === 'bewertet');
    } else if (state.filter === 'unbewertet') {
      list = list.filter((e) => e.status === 'unbewertet');
    }

    list.sort((a, b) => {
      const timeA = new Date(a.createdAt).getTime();
      const timeB = new Date(b.createdAt).getTime();

      switch (state.sort) {
        case 'date-asc':
          return timeA - timeB;
        case 'rating-desc': {
          const rA = a.rating ?? -1;
          const rB = b.rating ?? -1;
          if (rB !== rA) return rB - rA;
          return timeB - timeA;
        }
        case 'rating-asc': {
          const rA = a.rating ?? 99;
          const rB = b.rating ?? 99;
          if (rA !== rB) return rA - rB;
          return timeB - timeA;
        }
        case 'date-desc':
        default:
          return timeB - timeA;
      }
    });

    return list;
  }

  function renderHistoryList() {
    const items = getFilteredAndSortedEntries();
    dom.historyList.innerHTML = '';

    if (items.length === 0) {
      dom.historyEmpty.hidden = false;
      if (state.entries.length === 0) {
        dom.historyEmptyTitle.textContent = 'Noch keine Einträge';
        dom.historyEmptyDesc.textContent =
          'Starte in der Schnell-Erfassung mit deiner ersten Idee, Beobachtung oder einem Energie-Moment.';
        dom.jumpToCaptureBtn.hidden = false;
      } else {
        dom.historyEmptyTitle.textContent = 'Keine Einträge in diesem Filter';
        dom.historyEmptyDesc.textContent =
          'Wechsle den Filter auf „Alle“, um deine gespeicherten Einträge zu sehen.';
        dom.jumpToCaptureBtn.hidden = true;
      }
      return;
    }

    dom.historyEmpty.hidden = true;

    items.forEach((entry) => {
      const cat = getCategoryInfo(entry.category);
      const card = document.createElement('article');
      card.className = 'entry-card';

      const topRow = document.createElement('div');
      topRow.className = 'entry-card-top';

      const metaLeft = document.createElement('div');
      metaLeft.className = 'entry-meta-left';

      const catBadge = document.createElement('span');
      catBadge.className = `category-badge category-badge--${cat.id}`;
      catBadge.textContent = `${cat.emoji} ${cat.label}`;

      const statusBadge = document.createElement('span');
      statusBadge.className = `status-badge status-badge--${entry.status}`;
      statusBadge.textContent = entry.status === 'bewertet' ? 'Bewertet' : 'Unbewertet';

      const timeSpan = document.createElement('span');
      timeSpan.className = 'entry-timestamp';
      timeSpan.textContent = `${entry.date} · ${entry.time}`;

      metaLeft.append(catBadge, statusBadge, timeSpan);

      const actionsInline = document.createElement('div');
      actionsInline.className = 'entry-actions-inline';

      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'icon-btn';
      editBtn.setAttribute('aria-label', 'Eintrag bearbeiten');
      editBtn.title = 'Bearbeiten / Bewerten';
      editBtn.textContent = '✏️';
      editBtn.addEventListener('click', () => openEditModal(entry.id));

      const deleteBtn = document.createElement('button');
      deleteBtn.type = 'button';
      deleteBtn.className = 'icon-btn icon-btn--danger';
      deleteBtn.setAttribute('aria-label', 'Eintrag löschen');
      deleteBtn.title = 'Löschen';
      deleteBtn.textContent = '🗑️';
      deleteBtn.addEventListener('click', () => deleteEntry(entry.id));

      actionsInline.append(editBtn, deleteBtn);
      topRow.append(metaLeft, actionsInline);

      const body = document.createElement('p');
      body.className = 'entry-body';
      body.textContent = entry.text;

      card.append(topRow, body);

      if (entry.status === 'bewertet' || entry.nextStep) {
        const details = document.createElement('div');
        details.className = 'history-details';

        if (entry.rating) {
          const ratingRow = document.createElement('div');
          ratingRow.className = 'rating-display';

          const starsSpan = document.createElement('span');
          starsSpan.className = 'rating-stars-text';
          starsSpan.setAttribute('aria-label', `${entry.rating} von 5 Sternen`);
          starsSpan.textContent = renderStarsText(entry.rating);

          const numSpan = document.createElement('span');
          numSpan.className = 'rating-number';
          numSpan.textContent = RATING_LABELS[entry.rating];

          ratingRow.append(starsSpan, numSpan);
          details.appendChild(ratingRow);
        }

        if (entry.nextStep) {
          const nextBox = document.createElement('div');
          nextBox.className = 'next-step-box';
          const lbl = document.createElement('span');
          lbl.className = 'next-step-label';
          lbl.textContent = 'Mini-Schritt:';
          const txt = document.createElement('span');
          txt.textContent = entry.nextStep;
          nextBox.append(lbl, txt);
          details.appendChild(nextBox);
        }

        card.appendChild(details);
      }

      dom.historyList.appendChild(card);
    });
  }

  function deleteEntry(entryId) {
    const entry = state.entries.find((e) => e.id === entryId);
    if (!entry) return;

    const preview = entry.text.length > 50 ? `${entry.text.slice(0, 50)}…` : entry.text;
    const confirmed = window.confirm(`Eintrag wirklich löschen?\n\n„${preview}“`);
    if (!confirmed) return;

    state.entries = state.entries.filter((e) => e.id !== entryId);
    state.reviewDrafts.delete(entryId);
    saveEntries();
    renderAll();
    showToast('Eintrag gelöscht.');
  }

  /* ------------------------------------------------------------------------
     Edit Modal
     ------------------------------------------------------------------------ */

  function openEditModal(entryId) {
    const entry = state.entries.find((e) => e.id === entryId);
    if (!entry) return;

    dom.editEntryId.value = entry.id;
    dom.editCategory.value = entry.category;
    dom.editText.value = entry.text;
    dom.editNextStep.value = entry.nextStep || '';
    state.editRating = entry.rating;

    renderEditStars();

    if (typeof dom.editModal.showModal === 'function') {
      dom.editModal.showModal();
    } else {
      dom.editModal.setAttribute('open', '');
    }
  }

  function renderEditStars() {
    dom.editStars.innerHTML = '';
    for (let i = 1; i <= 5; i += 1) {
      const btn = document.createElement('button');
      btn.type = 'button';
      const filled = state.editRating !== null && i <= state.editRating;
      btn.className = `star-btn${filled ? ' is-filled' : ''}`;
      btn.textContent = filled ? '★' : '☆';
      btn.setAttribute('aria-label', `${i} von 5 Sternen`);
      btn.addEventListener('click', () => {
        state.editRating = i;
        renderEditStars();
      });
      dom.editStars.appendChild(btn);
    }

    dom.editRatingLabel.textContent = state.editRating
      ? RATING_LABELS[state.editRating]
      : 'Noch nicht bewertet (Status: unbewertet)';
  }

  function closeEditModal() {
    if (typeof dom.editModal.close === 'function' && dom.editModal.open) {
      dom.editModal.close();
    } else {
      dom.editModal.removeAttribute('open');
    }
  }

  function handleEditSubmit(event) {
    event.preventDefault();
    const id = dom.editEntryId.value;
    const entry = state.entries.find((e) => e.id === id);
    if (!entry) return;

    const newText = dom.editText.value.trim();
    if (!newText) {
      showToast('Der Text darf nicht leer sein.', true);
      return;
    }

    entry.category = CATEGORIES[dom.editCategory.value] ? dom.editCategory.value : entry.category;
    entry.text = newText;
    entry.nextStep = dom.editNextStep.value.trim();

    if (state.editRating && state.editRating >= 1 && state.editRating <= 5) {
      entry.rating = state.editRating;
      entry.status = 'bewertet';
      entry.reviewedAt = entry.reviewedAt || new Date().toISOString();
    } else {
      entry.rating = null;
      entry.status = 'unbewertet';
      entry.reviewedAt = null;
    }

    saveEntries();
    closeEditModal();
    renderAll();
    showToast('Eintrag aktualisiert ✓');
  }

  /* ------------------------------------------------------------------------
     Exports: Gemini Clipboard, NotebookLM Markdown, JSON Backup/Import
     ------------------------------------------------------------------------ */

  function buildEntriesMarkdown(entries) {
    const sorted = [...entries].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

    const ratedCount = sorted.filter((e) => e.status === 'bewertet').length;
    const unratedCount = sorted.length - ratedCount;

    const categoryCounts = Object.values(CATEGORIES)
      .map((cat) => {
        const count = sorted.filter((e) => e.category === cat.id).length;
        return `- ${cat.emoji} **${cat.label}**: ${count}`;
      })
      .join('\n');

    const entriesBlock = sorted
      .map((entry, idx) => {
        const cat = getCategoryInfo(entry.category);
        const ratingLine = entry.rating
          ? `${renderStarsText(entry.rating)} (${entry.rating}/5)`
          : 'Noch nicht bewertet';
        const nextStepLine = entry.nextStep ? entry.nextStep : '—';

        return [
          `### ${idx + 1}. ${cat.emoji} ${cat.label} – ${entry.date} um ${entry.time}`,
          `- **Status:** ${entry.status}`,
          `- **Bewertung:** ${ratingLine}`,
          `- **Eintrag:** ${entry.text}`,
          `- **Nächster Mini-Schritt:** ${nextStepLine}`
        ].join('\n');
      })
      .join('\n\n---\n\n');

    const now = new Date();
    return [
      `# Situations-Kompass – Export (${formatDateDE(now)}, ${formatTimeDE(now)})`,
      '',
      '## Übersicht',
      `- **Einträge gesamt:** ${sorted.length}`,
      `- **Bewertet:** ${ratedCount}`,
      `- **Unbewertet:** ${unratedCount}`,
      categoryCounts,
      '',
      '## Einträge',
      '',
      entriesBlock
    ].join('\n');
  }

  function buildGeminiPromptWithMarkdown(entries) {
    const prompt = [
      'Du bist mein persönlicher Reflexions- und Klarheits-Coach.',
      'Unten findest du Einträge aus meinem „Situations-Kompass“ (Ideen, Probleme/Ärger, Energie-Momente und Gedanken inkl. meiner Relevanz-Bewertung von 1–5 Sternen und optionaler Mini-Schritte).',
      '',
      'Bitte analysiere meine Einträge strukturiert auf Deutsch:',
      '1. **Muster & Themen:** Welche wiederkehrenden Themen, Chancen oder Reibungspunkte fallen auf?',
      '2. **Energie-Bilanz:** Was gibt mir Energie (🔋 / 💡) und was zieht mir Energie (⚡)?',
      '3. **Top-3-Fokus:** Welche 3 Punkte (besonders mit 4–5 Sternen) verdienen als Nächstes meine Aufmerksamkeit – und was ist jeweils ein realistischer 15-Minuten-Schritt?',
      '4. **Offene Impulse:** Gibt es noch unbewertete Einträge, die besonders vielversprechend wirken?',
      '5. **Reflexionsfragen:** Stelle mir 2–3 kurze, klärende Fragen für meine nächste Entscheidung.',
      '',
      '---',
      ''
    ].join('\n');

    return prompt + buildEntriesMarkdown(entries);
  }

  async function copyTextToClipboard(text) {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return;
    }

    const helper = document.createElement('textarea');
    helper.value = text;
    helper.setAttribute('readonly', '');
    helper.style.position = 'fixed';
    helper.style.top = '-9999px';
    document.body.appendChild(helper);
    helper.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(helper);
    if (!ok) {
      throw new Error('Kopieren fehlgeschlagen');
    }
  }

  async function handleCopyForGemini() {
    if (state.entries.length === 0) {
      showToast('Noch keine Einträge zum Exportieren vorhanden.', true);
      return;
    }

    const payload = buildGeminiPromptWithMarkdown(state.entries);
    try {
      await copyTextToClipboard(payload);
      showToast(`Für Gemini kopiert (${state.entries.length} Einträge) ✓`);
    } catch (err) {
      console.error(err);
      showToast('Kopieren nicht möglich – nutze bitte den .md-Download.', true);
    }
  }

  function triggerDownload(filename, content, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function handleDownloadMarkdown() {
    if (state.entries.length === 0) {
      showToast('Noch keine Einträge zum Speichern vorhanden.', true);
      return;
    }

    const md = buildEntriesMarkdown(state.entries);
    triggerDownload('kompass-export.md', md, 'text/markdown;charset=utf-8');
    showToast('kompass-export.md heruntergeladen ✓');
  }

  function handleExportJson() {
    const backup = {
      app: 'Situations-Kompass',
      version: 1,
      exportedAt: new Date().toISOString(),
      entries: state.entries
    };
    const filename = `situations-kompass-backup-${formatISODate(new Date())}.json`;
    triggerDownload(filename, JSON.stringify(backup, null, 2), 'application/json;charset=utf-8');
    showToast(`JSON-Backup gespeichert (${state.entries.length} Einträge) ✓`);
  }

  function handleImportFileSelected(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        const rawList = Array.isArray(parsed) ? parsed : parsed?.entries;
        if (!Array.isArray(rawList)) {
          throw new Error('Ungültiges Backup-Format');
        }

        const cleaned = rawList.map(sanitizeEntry).filter(Boolean);
        if (cleaned.length === 0) {
          showToast('Die Datei enthält keine gültigen Einträge.', true);
          return;
        }

        if (state.entries.length === 0) {
          state.entries = cleaned;
          saveEntries();
          renderAll();
          showToast(`${cleaned.length} Einträge importiert ✓`);
          return;
        }

        state.pendingImportEntries = cleaned;
        dom.importSummary.textContent =
          `In der Backup-Datei wurden ${cleaned.length} gültige Einträge gefunden. Wie möchtest du vorgehen?`;

        if (typeof dom.importModal.showModal === 'function') {
          dom.importModal.showModal();
        } else {
          dom.importModal.setAttribute('open', '');
        }
      } catch (err) {
        console.error(err);
        showToast('Ungültige JSON-Backup-Datei.', true);
      }
    };
    reader.onerror = () => {
      showToast('Datei konnte nicht gelesen werden.', true);
    };
    reader.readAsText(file);
  }

  function closeImportModal() {
    state.pendingImportEntries = null;
    if (typeof dom.importModal.close === 'function' && dom.importModal.open) {
      dom.importModal.close();
    } else {
      dom.importModal.removeAttribute('open');
    }
  }

  function applyImport(mode) {
    if (!state.pendingImportEntries) return;
    const incoming = state.pendingImportEntries;

    if (mode === 'replace') {
      state.entries = incoming;
      state.reviewDrafts.clear();
      saveEntries();
      closeImportModal();
      renderAll();
      showToast(`${incoming.length} Einträge wiederhergestellt ✓`);
      return;
    }

    // Merge without duplicating IDs
    const existingById = new Map(state.entries.map((e) => [e.id, e]));
    let added = 0;
    incoming.forEach((entry) => {
      if (!existingById.has(entry.id)) {
        existingById.set(entry.id, entry);
        added += 1;
      }
    });

    state.entries = Array.from(existingById.values()).sort(
      (a, b) => new Date(b.createdAt) - new Date(a.createdAt)
    );
    saveEntries();
    closeImportModal();
    renderAll();
    showToast(added > 0 ? `${added} neue Einträge zusammengeführt ✓` : 'Alle Einträge waren bereits vorhanden.');
  }

  /* ------------------------------------------------------------------------
     PWA Registration, Install Prompt & Online Status
     ------------------------------------------------------------------------ */

  function setupPWA() {
    if ('serviceWorker' in navigator) {
      window.addEventListener('load', () => {
        navigator.serviceWorker.register('./service-worker.js').catch((err) => {
          console.warn('Service Worker Registrierung übersprungen:', err);
        });
      });
    }

    window.addEventListener('beforeinstallprompt', (event) => {
      event.preventDefault();
      state.deferredInstallPrompt = event;
      dom.installBtn.hidden = false;
    });

    dom.installBtn.addEventListener('click', async () => {
      if (!state.deferredInstallPrompt) return;
      state.deferredInstallPrompt.prompt();
      const result = await state.deferredInstallPrompt.userChoice;
      state.deferredInstallPrompt = null;
      dom.installBtn.hidden = true;
      if (result.outcome === 'accepted') {
        showToast('Situations-Kompass wird installiert ✓');
      }
    });

    window.addEventListener('appinstalled', () => {
      dom.installBtn.hidden = true;
      state.deferredInstallPrompt = null;
    });

    const syncOnlineStatus = () => {
      dom.offlinePill.hidden = navigator.onLine;
    };
    window.addEventListener('online', syncOnlineStatus);
    window.addEventListener('offline', syncOnlineStatus);
    syncOnlineStatus();
  }

  /* ------------------------------------------------------------------------
     Render All & Event Binding
     ------------------------------------------------------------------------ */

  function renderAll() {
    updateBadges();
    renderRecentToday();
    renderReviewList();
    renderHistoryList();
  }

  function bindEvents() {
    // Bottom Navigation
    dom.navTabs.forEach((btn) => {
      btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    });

    // Tab 1: Capture
    dom.categoryBtns.forEach((btn) => {
      btn.addEventListener('click', () => selectCategory(btn.dataset.category));
    });

    dom.entryText.addEventListener('input', updateCharCount);
    dom.entryText.addEventListener('keydown', (event) => {
      if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
        handleCaptureSubmit(event);
      }
    });

    dom.captureForm.addEventListener('submit', handleCaptureSubmit);

    // Quick jump buttons in empty states
    dom.jumpToHistoryBtn.addEventListener('click', () => switchTab('history'));
    dom.jumpToCaptureBtn.addEventListener('click', () => {
      switchTab('capture');
      dom.entryText.focus();
    });

    // Tab 3: Filters & Sort
    dom.filterChips.forEach((chip) => {
      chip.addEventListener('click', () => {
        state.filter = chip.dataset.filter;
        dom.filterChips.forEach((c) => {
          const active = c === chip;
          c.classList.toggle('is-active', active);
          c.setAttribute('aria-selected', String(active));
        });
        renderHistoryList();
      });
    });

    dom.sortSelect.addEventListener('change', () => {
      state.sort = dom.sortSelect.value;
      renderHistoryList();
    });

    // Exports & Backup
    dom.copyGeminiBtn.addEventListener('click', handleCopyForGemini);
    dom.downloadMdBtn.addEventListener('click', handleDownloadMarkdown);
    dom.exportJsonBtn.addEventListener('click', handleExportJson);
    dom.importJsonBtn.addEventListener('click', () => dom.importJsonInput.click());
    dom.importJsonInput.addEventListener('change', handleImportFileSelected);

    // Edit Modal
    dom.editForm.addEventListener('submit', handleEditSubmit);
    dom.editClearRating.addEventListener('click', () => {
      state.editRating = null;
      renderEditStars();
    });
    dom.closeEditModal.addEventListener('click', closeEditModal);
    dom.cancelEditBtn.addEventListener('click', closeEditModal);
    dom.editModal.addEventListener('click', (event) => {
      if (event.target === dom.editModal) closeEditModal();
    });

    // Import Modal
    dom.importMergeBtn.addEventListener('click', () => applyImport('merge'));
    dom.importReplaceBtn.addEventListener('click', () => applyImport('replace'));
    dom.importCancelBtn.addEventListener('click', closeImportModal);
    dom.closeImportModal.addEventListener('click', closeImportModal);
    dom.importModal.addEventListener('click', (event) => {
      if (event.target === dom.importModal) closeImportModal();
    });
  }

  function init() {
    state.entries = loadEntries();
    updateHeaderDate();
    selectCategory(state.selectedCategory);
    updateCharCount();
    bindEvents();
    setupVoiceInput();
    setupPWA();
    renderAll();
  }

  init();
})();
