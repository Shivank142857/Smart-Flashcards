const STORAGE_KEY = 'flashcards_subjects_v3';
const STREAK_KEY = 'flashcards_streak_v1';
const THEME_KEY = 'flashcards_theme_v1';
const LAST_SUBJECT_KEY = 'flashcards_last_subject_v1';

const defaultSubjects = [
    {
        id: 'sub-webtech',
        name: 'Web Technology',
        color: 'blue',
        cards: [
            { question: "What does HTTP stand for in web technology?", answer: "HyperText Transfer Protocol.", level: 1 },
            { question: "In which year did the World Wide Web become publicly available?", answer: "1991 (created by Tim Berners-Lee at CERN).", level: 1 },
            { question: "Which CSS property enables a 3D flip effect on child elements?", answer: "transform-style: preserve-3d; combined with perspective.", level: 1 }
        ]
    },
    {
        id: 'sub-science',
        name: 'General Science',
        color: 'emerald',
        cards: [
            { question: "Which planet in our solar system has the most moons?", answer: "Saturn (with over 140 confirmed moons).", level: 1 },
            { question: "Which element has the chemical symbol 'Au'?", answer: "Gold (from the Latin word 'Aurum').", level: 1 },
            { question: "What is the fastest land animal on Earth?", answer: "The Cheetah, capable of reaching speeds up to 70 mph (112 km/h).", level: 1 }
        ]
    }
];

// App State
let subjects = JSON.parse(localStorage.getItem(STORAGE_KEY)) || structuredClone(defaultSubjects);
subjects.forEach((s, idx) => {
    if (!s.color) {
        const palette = ['blue', 'emerald', 'amber', 'purple', 'rose'];
        s.color = palette[idx % palette.length];
    }
});

const savedSubjectId = localStorage.getItem(LAST_SUBJECT_KEY);
let currentSubjectId = subjects.some(s => s.id === savedSubjectId)
    ? savedSubjectId
    : (subjects[0]?.id || null);
let currentView = 'dashboard'; // 'dashboard' | 'study' | 'add' | 'view'
let activeCards = [];
let currentIndex = 0;

// UI & Interaction State
let selectedNewColor = 'blue';
let searchQuery = '';
let levelFilter = 'all';
let editingCardIndex = null;
let isAdvancing = false;
let lastGradeSnapshot = null;

// Timer State (Stopwatch & 25m Pomodoro)
const POMODORO_DURATION = 25 * 60;
let timerMode = 'stopwatch'; // 'stopwatch' | 'pomodoro'
let timerSeconds = 0;
let timerInterval = null;

// Helpers
function getCurrentSubject() {
    return subjects.find(s => s.id === currentSubjectId) || subjects[0];
}

function saveSubjects() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(subjects));
    if (currentSubjectId) localStorage.setItem(LAST_SUBJECT_KEY, currentSubjectId);

    if (window.currentUser && window.db) {
        window.db.collection('users').doc(window.currentUser.uid).set(
            { subjects, updatedAt: Date.now() },
            { merge: true }
        ).catch(err => console.error('Cloud sync failed:', err));
    }
}

function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, m => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[m]));
}

function shuffleCards(subject = getCurrentSubject()) {
    if (!subject || subject.cards.length <= 1) return;
    const cards = subject.cards;
    for (let i = cards.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [cards[i], cards[j]] = [cards[j], cards[i]];
    }
}

function isMobileViewport() {
    return window.innerWidth <= 820;
}

// DOM References
const appLayoutEl = document.getElementById('app-layout');
const mobileBackdropEl = document.getElementById('mobile-backdrop');
const toggleSidebarBtn = document.getElementById('btn-toggle-sidebar');
const focusModeLabelEl = document.getElementById('focus-mode-label');

const navDashboardBtn = document.getElementById('nav-dashboard');
const subjectsNavEl = document.getElementById('subjects-nav');
const sidebarDeckTitleEl = document.getElementById('sidebar-deck-title');
const sidebarPercentEl = document.getElementById('sidebar-percent');
const sidebarProgressFillEl = document.getElementById('sidebar-progress-fill');
const sidebarResetLabelEl = document.getElementById('sidebar-reset-label');
const countLvl1El = document.getElementById('count-lvl1');
const countLvl2El = document.getElementById('count-lvl2');
const countLvl3El = document.getElementById('count-lvl3');

const workspaceTopbarEl = document.getElementById('workspace-topbar');
const activeSubjectDotEl = document.getElementById('active-subject-dot');
const activeSubjectLabelEl = document.getElementById('active-subject-label');
activeSubjectDotEl.title = 'Click to change subject color';
activeSubjectDotEl.addEventListener('click', () => cycleSubjectColor(currentSubjectId));
const tabBadgeDueEl = document.getElementById('tab-badge-due');
const tabBadgeTotalEl = document.getElementById('tab-badge-total');

const flashcardEl = document.getElementById('flashcard');
const qTextEl = document.getElementById('card-question-text');
const aTextEl = document.getElementById('card-answer-text');
const levelBadgeEl = document.getElementById('card-level-badge');
const cardHintEl = document.getElementById('card-hint');
const counterEl = document.getElementById('card-counter');
const scoreEl = document.getElementById('mastery-score');
const progressFillEl = document.getElementById('progress-fill');
const studyControlsEl = document.getElementById('study-controls');
const resetControlsEl = document.getElementById('reset-controls');
const btnWrongEl = document.getElementById('btn-wrong');
const btnCorrectEl = document.getElementById('btn-correct');
const btnUndoEl = document.getElementById('btn-undo-grade');

// =========================================
// DARK MODE TOGGLE (PERSISTED)
// =========================================
const themeToggleBtn = document.getElementById('btn-theme-toggle');
const themeIconEl = document.getElementById('theme-icon');
const themeLabelEl = document.getElementById('theme-label');

function applyTheme(theme) {
    const isDark = theme === 'dark';
    document.body.classList.toggle('dark-mode', isDark);
    themeToggleBtn.setAttribute('aria-pressed', String(isDark));
    themeIconEl.textContent = isDark ? '☀️' : '🌙';
    themeLabelEl.textContent = isDark ? 'Light' : 'Dark';
    localStorage.setItem(THEME_KEY, theme);
}

themeToggleBtn.addEventListener('click', () => {
    const nextTheme = document.body.classList.contains('dark-mode') ? 'light' : 'dark';
    applyTheme(nextTheme);
});

applyTheme(localStorage.getItem(THEME_KEY) || 'light');

// =========================================
// SIDEBAR FOCUS MODE (DESKTOP) & SLIDE-OVER DRAWER (MOBILE)
// =========================================
function closeMobileDrawer() {
    appLayoutEl.classList.remove('mobile-drawer-open');
    mobileBackdropEl.classList.add('hidden');
    if (isMobileViewport()) {
        toggleSidebarBtn.setAttribute('aria-expanded', 'false');
    }
}

function openMobileDrawer() {
    appLayoutEl.classList.add('mobile-drawer-open');
    mobileBackdropEl.classList.remove('hidden');
    toggleSidebarBtn.setAttribute('aria-expanded', 'true');
}

toggleSidebarBtn.addEventListener('click', () => {
    if (isMobileViewport()) {
        if (appLayoutEl.classList.contains('mobile-drawer-open')) closeMobileDrawer();
        else openMobileDrawer();
    } else {
        const isCollapsed = appLayoutEl.classList.toggle('sidebar-collapsed');
        toggleSidebarBtn.setAttribute('aria-expanded', String(!isCollapsed));
        focusModeLabelEl.textContent = isCollapsed ? 'Show Sidebar' : 'Focus Mode';
    }
});

mobileBackdropEl.addEventListener('click', closeMobileDrawer);
document.getElementById('btn-close-mobile-drawer').addEventListener('click', closeMobileDrawer);

window.addEventListener('resize', () => {
    if (!isMobileViewport()) {
        mobileBackdropEl.classList.add('hidden');
        appLayoutEl.classList.remove('mobile-drawer-open');
        focusModeLabelEl.textContent = appLayoutEl.classList.contains('sidebar-collapsed') ? 'Show Sidebar' : 'Focus Mode';
    } else {
        focusModeLabelEl.textContent = 'Menu';
    }
});

if (isMobileViewport()) {
    focusModeLabelEl.textContent = 'Menu';
    toggleSidebarBtn.setAttribute('aria-expanded', 'false');
}

// =========================================
// DAILY STUDY STREAK (LOCALSTORAGE)
// =========================================
function getDateKey(offsetDays = 0) {
    const d = new Date();
    d.setDate(d.getDate() + offsetDays);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function loadStreak() {
    const saved = JSON.parse(localStorage.getItem(STREAK_KEY)) || { count: 0, lastDate: null };
    const today = getDateKey(0);
    const yesterday = getDateKey(-1);
    if (saved.lastDate && saved.lastDate !== today && saved.lastDate !== yesterday) {
        saved.count = 0;
    }
    return saved;
}

function renderStreak() {
    document.getElementById('streak-count').textContent = loadStreak().count;
}

function recordStudyActivity() {
    const streak = loadStreak();
    const today = getDateKey(0);
    if (streak.lastDate !== today) {
        streak.count = streak.lastDate === getDateKey(-1) ? streak.count + 1 : 1;
        streak.lastDate = today;
        localStorage.setItem(STREAK_KEY, JSON.stringify(streak));
        renderStreak();
    }
}

// =========================================
// STOPWATCH & 25m POMODORO TIMER
// =========================================
const timerDisplayEl = document.getElementById('timer-display');
const timerToggleBtn = document.getElementById('btn-timer-toggle');
const timerModeBtn = document.getElementById('btn-timer-mode');

function updateTimerDisplay() {
    const mins = String(Math.floor(timerSeconds / 60)).padStart(2, '0');
    const secs = String(timerSeconds % 60).padStart(2, '0');
    timerDisplayEl.textContent = `${mins}:${secs}`;
}

function pauseTimer() {
    if (!timerInterval) return;
    clearInterval(timerInterval);
    timerInterval = null;
    timerToggleBtn.textContent = '▶';
}

function startTimer() {
    if (timerInterval) return;
    if (timerMode === 'pomodoro' && timerSeconds <= 0) {
        timerSeconds = POMODORO_DURATION;
    }
    timerInterval = setInterval(() => {
        if (timerMode === 'stopwatch') {
            timerSeconds++;
            updateTimerDisplay();
        } else {
            timerSeconds--;
            updateTimerDisplay();
            if (timerSeconds <= 0) {
                pauseTimer();
                timerSeconds = POMODORO_DURATION;
                updateTimerDisplay();
                showCustomToast('🍅', 'Pomodoro Complete!', '25 minutes done! Take a 5-minute break to let memory consolidate.', 'toast-mastered');
            }
        }
    }, 1000);
    timerToggleBtn.textContent = '⏸';
}

timerModeBtn.addEventListener('click', () => {
    pauseTimer();
    timerMode = timerMode === 'stopwatch' ? 'pomodoro' : 'stopwatch';
    timerSeconds = timerMode === 'pomodoro' ? POMODORO_DURATION : 0;
    timerModeBtn.textContent = timerMode === 'pomodoro' ? '🍅 25m Pomo' : '⏱️ Stopwatch';
    timerModeBtn.classList.toggle('pomodoro-active', timerMode === 'pomodoro');
    updateTimerDisplay();
});

timerToggleBtn.addEventListener('click', () => {
    if (timerInterval) pauseTimer();
    else startTimer();
});

document.getElementById('btn-timer-reset').addEventListener('click', () => {
    pauseTimer();
    timerSeconds = timerMode === 'pomodoro' ? POMODORO_DURATION : 0;
    updateTimerDisplay();

});

const showStopwatchBtn = document.getElementById('btn-show-stopwatch');
const stopwatchPanelEl = document.getElementById('stopwatch-panel');

showStopwatchBtn?.addEventListener('click', () => {
    const isHidden = stopwatchPanelEl.classList.toggle('hidden');
    showStopwatchBtn.setAttribute('aria-expanded', String(!isHidden));
    showStopwatchBtn.classList.toggle('active', !isHidden);
});

// =========================================
// TEXT-TO-SPEECH (WEB SPEECH API)
// =========================================
function stopSpeech() {
    if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel();
    }
}

function speakText(text) {
    if (!('speechSynthesis' in window)) {
        showCustomToast('🔇', 'Speech Unavailable', 'Your browser does not support Text-to-Speech.', 'toast-encourage');
        return;
    }
    stopSpeech();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = 1;
    window.speechSynthesis.speak(utterance);
}

document.getElementById('btn-speak-front').addEventListener('click', (e) => {
    e.stopPropagation();
    speakText(qTextEl.textContent);
});

document.getElementById('btn-speak-back').addEventListener('click', (e) => {
    e.stopPropagation();
    speakText(aTextEl.textContent);
});

// =========================================
// NAVIGATION & VIEW SWITCHING
// =========================================
function navigateTo(view, subjectId = currentSubjectId, shouldShuffle = false) {
    stopSpeech();
    const subjectChanged = subjectId && subjectId !== currentSubjectId;
    if (subjectId) currentSubjectId = subjectId;
    currentView = view;
    editingCardIndex = null;
    if (subjectChanged) {
        lastGradeSnapshot = null;
        btnUndoEl.classList.add('hidden');
    }

    document.querySelectorAll('.tab-content').forEach(sec => sec.classList.remove('active'));
    document.getElementById(`${view}-section`).classList.add('active');

    const isDashboard = view === 'dashboard';
    workspaceTopbarEl.classList.toggle('hidden', isDashboard);
    navDashboardBtn.classList.toggle('active', isDashboard);

    document.querySelectorAll('.mode-tab').forEach(t => t.classList.remove('active'));
    const activeTabBtn = document.getElementById(`tab-${view}`);
    if (activeTabBtn) activeTabBtn.classList.add('active');

    if (shouldShuffle || (subjectChanged && view === 'study')) {
        shuffleCards();
    }

    if (view !== 'study') {
        pauseTimer();
    }

    if (isMobileViewport()) {
        closeMobileDrawer();
    }

    refreshUI();
}

function refreshUI() {
    saveSubjects();
    const subject = getCurrentSubject();
    activeCards = subject ? subject.cards.filter(c => c.level < 3) : [];
    if (currentIndex >= activeCards.length) currentIndex = 0;

    renderSidebar();
    renderDashboard();
    updateSidebarMastery();
    populateSubjectDropdown();

    if (subject) {
        if (subject.color && subject.color.startsWith('#')) {
            activeSubjectDotEl.className = 'subject-dot';
            activeSubjectDotEl.style.backgroundColor = subject.color;
            activeSubjectDotEl.style.boxShadow = `0 0 8px ${subject.color}88`;
        } else {
            activeSubjectDotEl.style.backgroundColor = '';
            activeSubjectDotEl.style.boxShadow = '';
            activeSubjectDotEl.className = `subject-dot dot-color-${subject.color || 'blue'}`;
        }
        activeSubjectLabelEl.textContent = subject.name;
        document.getElementById('study-heading').textContent = `${subject.name} — Study Session`;
        document.getElementById('add-heading').textContent = `Add Card to ${subject.name}`;
        document.getElementById('view-heading').textContent = `${subject.name} — All Cards`;

        const dueCount = activeCards.length;
        const totalCount = subject.cards.length;
        tabBadgeDueEl.textContent = dueCount;
        tabBadgeTotalEl.textContent = totalCount;

        const mastered = subject.cards.filter(c => c.level >= 3).length;
        const pct = totalCount ? Math.round((mastered / totalCount) * 100) : 0;
        scoreEl.textContent = `Mastered: ${pct}%`;
        progressFillEl.style.width = `${pct}%`;
    }

    renderCurrentCard();
    renderAllCardsList();
}

// =========================================
// DASHBOARD RENDERING
// =========================================
function getGreeting() {
    const hour = new Date().getHours();
    if (hour < 12) return "Good morning! Ready to study?";
    if (hour < 18) return "Good afternoon! Keep the momentum going.";
    return "Good evening! Time for a quick recall session.";
}

function renderDashboard() {
    const allCards = subjects.flatMap(s => s.cards);
    const totalSubjects = subjects.length;
    const totalCards = allCards.length;
    const masteredCards = allCards.filter(c => c.level >= 3).length;
    const dueCards = totalCards - masteredCards;
    const overallPct = totalCards ? Math.round((masteredCards / totalCards) * 100) : 0;

    document.getElementById('hero-greeting').textContent = getGreeting();
    const resumeSub = subjects.find(s => s.id === getResumeSubjectId());
    document.getElementById('btn-hero-study').textContent = resumeSub ? `▶ Resume: ${resumeSub.name}` : '▶ Resume Studying';
    document.getElementById('hero-subtitle').textContent = dueCards > 0
        ? `You have ${dueCards} card${dueCards === 1 ? '' : 's'} due across ${totalSubjects} subject${totalSubjects === 1 ? '' : 's'}.`
        : "All decks are 100% mastered! Add new cards or reset a deck to keep sharp.";
    document.getElementById('hero-mastery-ring').textContent = `${overallPct}%`;

    document.getElementById('dash-stat-subjects').textContent = totalSubjects;
    document.getElementById('dash-stat-cards').textContent = totalCards;
    document.getElementById('dash-stat-due').textContent = dueCards;
    document.getElementById('dash-stat-mastered').textContent = masteredCards;

    const grid = document.getElementById('dashboard-subjects-grid');
    const deckCardsHtml = subjects.map(sub => {
        const color = sub.color || 'blue';
        const isHex = color.startsWith('#');
        const total = sub.cards.length;
        const mastered = sub.cards.filter(c => c.level >= 3).length;
        const due = total - mastered;
        const pct = total ? Math.round((mastered / total) * 100) : 0;
        const isDone = total > 0 && due === 0;

        return `
            <div class="subject-deck-card ${isHex ? '' : `accent-${color}`}" ${isHex ? `style="border-top-color: ${color};"` : ''}>
                <div class="deck-card-top">
                    <div class="deck-title-wrap">
                        <span class="subject-dot ${isHex ? '' : `dot-color-${color}`}" ${isHex ? `style="background-color: ${color}; box-shadow: 0 0 8px ${color}88;"` : ''}></span>
                        <h4>${escapeHtml(sub.name)}</h4>
                    </div>
                    <span class="deck-due-tag ${isDone ? 'mastered' : ''}">
                        ${total === 0 ? 'Empty' : isDone ? '★ Mastered' : `${due} due`}
                    </span>
                </div>
                <div class="deck-card-meta">
                    <span>${total} card${total === 1 ? '' : 's'}</span>
                    <span>${pct}% mastered</span>
                </div>
                <div class="deck-card-bar">
                    <div class="deck-card-bar-fill" style="width: ${pct}%"></div>
                </div>
                <div class="deck-card-actions">
                    <button class="btn-deck-study" type="button" onclick="openSubjectView('${sub.id}', 'study')">▶ Study</button>
                    <button class="btn-deck-add" type="button" onclick="openSubjectView('${sub.id}', 'add')">＋ Card</button>
                    <button class="btn-deck-view" type="button" onclick="openSubjectView('${sub.id}', 'view')">View All</button>
                </div>
            </div>
        `;
    }).join('');

    grid.innerHTML = deckCardsHtml;
}
// =========================================
// JSON EXPORT & IMPORT (BLOB + FILEREADER)
// =========================================
const importFileInput = document.getElementById('import-file-input');

function downloadJson(data, filename) {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
}

document.getElementById('btn-export-all').addEventListener('click', () => {
    downloadJson({ version: 3, exportedAt: new Date().toISOString(), subjects }, 'flashcards-backup.json');
    showCustomToast('⬇️', 'Decks Exported', 'Saved flashcards-backup.json to your device.', 'toast-success');
});

document.getElementById('btn-import-json').addEventListener('click', () => importFileInput.click());


importFileInput.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
        try {
            const parsed = JSON.parse(event.target.result);
            let incoming = [];

            if (Array.isArray(parsed.subjects)) {
                incoming = parsed.subjects;
            } else if (Array.isArray(parsed)) {
                incoming = parsed;
            } else if (parsed && parsed.name && Array.isArray(parsed.cards)) {
                incoming = [parsed];
            }

            const validSubjects = incoming.filter(s => s && typeof s.name === 'string' && Array.isArray(s.cards));
            if (validSubjects.length === 0) throw new Error('Invalid format');

            let importedCards = 0;
            validSubjects.forEach((sub, idx) => {
                const cleanCards = sub.cards
                    .filter(c => c && c.question && c.answer)
                    .map(c => ({
                        question: String(c.question).trim(),
                        answer: String(c.answer).trim(),
                        level: Math.min(3, Math.max(1, parseInt(c.level, 10) || 1))
                    }));

                importedCards += cleanCards.length;
                subjects.push({
                    id: `sub-${Date.now()}-${idx}`,
                    name: sub.name.trim().slice(0, 28),
                    color: ['blue', 'emerald', 'amber', 'purple', 'rose'].includes(sub.color) ? sub.color : 'blue',
                    cards: cleanCards
                });
            });

            currentSubjectId = subjects[subjects.length - 1].id;
            refreshUI();
            showCustomToast('⬆️', 'Import Successful!', `Added ${validSubjects.length} subject(s) and ${importedCards} card(s).`, 'toast-success');
        } catch {
            showCustomToast('⚠️', 'Import Failed', 'Please choose a valid FlashCards .json export file.', 'toast-encourage');
        } finally {
            importFileInput.value = '';
        }
    };
    reader.readAsText(file);
});

// =========================================
// SIDEBAR RENDERING & COLOR-CODED SUBJECTS
// =========================================
function renderSidebar() {
    subjectsNavEl.innerHTML = subjects.map(sub => {
        const color = sub.color || 'blue';
        const isHex = color.startsWith('#');
        const presetHexMap = { blue: '#3b82f6', emerald: '#10b981', amber: '#f59e0b', purple: '#8b5cf6', rose: '#f43f5e' };
        const hexValue = isHex ? color : (presetHexMap[color] || '#3b82f6');
        const isExpanded = currentView !== 'dashboard' && sub.id === currentSubjectId;
        const dueCount = sub.cards.filter(c => c.level < 3).length;
        const totalCount = sub.cards.length;

        return `
            <div class="subject-group ${isExpanded ? 'expanded' : ''}">
                <div class="subject-header-row">
                    <button type="button" class="subject-header-btn" onclick="openSubjectView('${sub.id}', 'study')">
                        <span class="subject-dot ${isHex ? '' : `dot-color-${color}`}" ${isHex ? `style="background-color: ${color}; box-shadow: 0 0 8px ${color}88;"` : ''}></span>
                        <span class="subject-title-text">${escapeHtml(sub.name)}</span>
                        <svg class="subject-chevron" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                            <polyline points="9 18 15 12 9 6"></polyline>
                        </svg>
                    </button>
                    <div class="subject-row-actions">
                        <label class="btn-color-subject" title="Pick custom color" aria-label="Pick custom color for ${escapeHtml(sub.name)}" onclick="event.stopPropagation()">
                            🎨
                            <input type="color" class="subject-color-input" value="${hexValue}" onchange="setSubjectColor('${sub.id}', this.value)" />
                        </label>
                        <button type="button" class="btn-rename-subject" onclick="renameSubject('${sub.id}', event)" title="Rename subject" aria-label="Rename ${escapeHtml(sub.name)}">✏️</button>
                        ${subjects.length > 1 ? `<button type="button" class="btn-delete-subject" onclick="deleteSubject('${sub.id}', event)" title="Delete subject" aria-label="Delete ${escapeHtml(sub.name)}">✕</button>` : ''}
                    </div>
                </div>

                <div class="subject-subnav">
                    <button type="button" class="subnav-btn ${isExpanded && currentView === 'study' ? 'active' : ''}" onclick="openSubjectView('${sub.id}', 'study')">
                        <span>Study Session</span>
                        <span class="nav-pill">${dueCount}</span>
                    </button>
                    <button type="button" class="subnav-btn ${isExpanded && currentView === 'add' ? 'active' : ''}" onclick="openSubjectView('${sub.id}', 'add')">
                        <span>Add New Card</span>
                    </button>
                    <button type="button" class="subnav-btn ${isExpanded && currentView === 'view' ? 'active' : ''}" onclick="openSubjectView('${sub.id}', 'view')">
                        <span>All Cards</span>
                        <span class="nav-pill muted">${totalCount}</span>
                    </button>
                </div>
            </div>
        `;
    }).join('');
}

function updateSidebarMastery() {
    const isDashboard = currentView === 'dashboard';
    const subject = getCurrentSubject();
    const cards = isDashboard ? subjects.flatMap(s => s.cards) : (subject ? subject.cards : []);

    const lvl1 = cards.filter(c => c.level === 1).length;
    const lvl2 = cards.filter(c => c.level === 2).length;
    const lvl3 = cards.filter(c => c.level >= 3).length;
    const pct = cards.length ? Math.round((lvl3 / cards.length) * 100) : 0;

    sidebarDeckTitleEl.textContent = isDashboard ? 'Overall Mastery' : `${subject.name} Mastery`;
    sidebarResetLabelEl.textContent = isDashboard ? 'Reset All Progress' : 'Reset Subject Progress';
    sidebarPercentEl.textContent = `${pct}%`;
    sidebarProgressFillEl.style.width = `${pct}%`;

    countLvl1El.textContent = lvl1;
    countLvl2El.textContent = lvl2;
    countLvl3El.textContent = lvl3;
}

window.openSubjectView = function(subjectId, view) {
    currentIndex = 0;
    navigateTo(view, subjectId, view === 'study');
};

window.deleteSubject = function(subjectId, event) {
    event.stopPropagation();
    if (subjects.length <= 1) return;
    const target = subjects.find(s => s.id === subjectId);
    if (!target || !confirm(`Delete "${target.name}" and all its cards?`)) return;
    subjects = subjects.filter(s => s.id !== subjectId);
    if (currentSubjectId === subjectId) {
        currentSubjectId = subjects[0].id;
    }
    refreshUI();
};

window.renameSubject = function(subjectId, event) {
    if (event) event.stopPropagation();
    const target = subjects.find(s => s.id === subjectId);
    if (!target) return;

    const nextName = prompt('Rename subject:', target.name);
    if (nextName === null) return; // User clicked Cancel

    const trimmed = nextName.trim().slice(0, 28);
    if (!trimmed || trimmed === target.name) return;

    target.name = trimmed;
    refreshUI();
    showCustomToast('✏️', 'Subject Renamed', `Updated subject to "${trimmed}".`, 'toast-success');
};

window.setSubjectColor = function(subjectId, colorValue) {
    const target = subjects.find(s => s.id === subjectId);
    if (!target || !colorValue) return;

    target.color = colorValue;
    refreshUI();
};
window.cycleSubjectColor = function(subjectId, event) {
    if (event) event.stopPropagation();
    const target = subjects.find(s => s.id === subjectId);
    if (!target) return;

    const palette = ['blue', 'emerald', 'amber', 'purple', 'rose'];
    const nextIdx = (palette.indexOf(target.color || 'blue') + 1) % palette.length;
    target.color = palette[nextIdx];

    refreshUI();
};

// "+ New Subject" Form & Color Swatch Picker
const newSubjectForm = document.getElementById('new-subject-form');
const newSubjectInput = document.getElementById('new-subject-input');

document.querySelectorAll('.color-swatch').forEach(btn => {
    btn.addEventListener('click', () => {
        document.querySelectorAll('.color-swatch').forEach(s => {
            s.classList.remove('selected');
            s.setAttribute('aria-checked', 'false');
        });
        btn.classList.add('selected');
        btn.setAttribute('aria-checked', 'true');
        selectedNewColor = btn.dataset.color;
    });
});

window.openNewSubjectInput = function() {
    if (isMobileViewport()) {
        openMobileDrawer();
    } else if (appLayoutEl.classList.contains('sidebar-collapsed')) {
        appLayoutEl.classList.remove('sidebar-collapsed');
        toggleSidebarBtn.setAttribute('aria-expanded', 'true');
        focusModeLabelEl.textContent = 'Focus Mode';
    }
    newSubjectForm.classList.remove('hidden');
    newSubjectInput.focus();
};

document.getElementById('btn-add-subject').addEventListener('click', openNewSubjectInput);

document.getElementById('btn-cancel-subject').addEventListener('click', () => {
    newSubjectForm.classList.add('hidden');
    newSubjectForm.reset();
});

newSubjectForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const name = newSubjectInput.value.trim();
    if (!name) return;

    const newSub = { id: 'sub-' + Date.now(), name, color: selectedNewColor, cards: [] };
    subjects.push(newSub);
    newSubjectForm.reset();
    newSubjectForm.classList.add('hidden');

    navigateTo('add', newSub.id, false);
    document.getElementById('new-question').focus();
});

// Dashboard, Topbar & Keyboard-Accessible Brand Home
function getResumeSubjectId() {
    const active = subjects.find(s => s.id === currentSubjectId);
    if (active) return active.id;
    const withDue = subjects.find(s => s.cards.some(c => c.level < 3));
    return (withDue || subjects[0])?.id;
}

const brandHomeEl = document.getElementById('brand-home');
brandHomeEl.addEventListener('click', () => navigateTo('dashboard'));
brandHomeEl.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        navigateTo('dashboard');
    }
});

navDashboardBtn.addEventListener('click', () => navigateTo('dashboard'));
document.getElementById('btn-back-dashboard').addEventListener('click', () => navigateTo('dashboard'));

document.getElementById('btn-hero-study').addEventListener('click', () => {
    navigateTo('study', getResumeSubjectId(), false);
});


document.getElementById('tab-study').addEventListener('click', () => navigateTo('study', currentSubjectId, false));
document.getElementById('tab-add').addEventListener('click', () => navigateTo('add', currentSubjectId, false));
document.getElementById('tab-view').addEventListener('click', () => navigateTo('view', currentSubjectId, false));

// =========================================
// STUDY SESSION, ANSWER-FLASH FIX, UNDO & KEYBOARD CONTROLS
// =========================================
function renderCurrentCard() {
    const subject = getCurrentSubject();
    const cards = subject ? subject.cards : [];
    flashcardEl.classList.remove('flipped');

    if (!subject || cards.length === 0) {
        qTextEl.textContent = `📭 ${subject ? subject.name : 'This Subject'} Has No Cards Yet`;
        aTextEl.textContent = "Click 'Add Card' above to create your first flashcard for this subject!";
        levelBadgeEl.textContent = "Empty";
        levelBadgeEl.className = "badge level-1";
        cardHintEl.textContent = "No cards available";
        counterEl.textContent = "0 cards";
        studyControlsEl.classList.add('hidden');
        resetControlsEl.classList.add('hidden');
        return;
    }

    if (activeCards.length === 0) {
        qTextEl.textContent = `🎉 Every ${subject.name} Card Mastered!`;
        aTextEl.textContent = "You crushed the entire deck. Reset below whenever you're ready for another round!";
        levelBadgeEl.textContent = "100% Mastered";
        levelBadgeEl.className = "badge level-3";
        cardHintEl.textContent = "Deck Complete";
        counterEl.textContent = "0 cards remaining";
        studyControlsEl.classList.add('hidden');
        resetControlsEl.classList.remove('hidden');
        return;
    }

    studyControlsEl.classList.remove('hidden');
    resetControlsEl.classList.add('hidden');
    cardHintEl.textContent = "Click or press Spacebar to flip";

    const current = activeCards[currentIndex];
    qTextEl.textContent = current.question;
    aTextEl.textContent = current.answer;
    levelBadgeEl.textContent = `Level ${current.level}`;
    levelBadgeEl.className = `badge level-${current.level}`;
    counterEl.textContent = `Card ${currentIndex + 1} of ${activeCards.length}`;
}

function resetProgress(resetAllSubjects = false, askConfirm = false) {
    if (askConfirm) {
        const subject = getCurrentSubject();
        const scopeLabel = resetAllSubjects ? 'ALL subjects' : `"${subject?.name}"`;
        if (!confirm(`Reset mastery progress for ${scopeLabel} back to Level 1?`)) return;
    }

    if (resetAllSubjects) {
        subjects.forEach(s => {
            s.cards.forEach(c => { c.level = 1; });
            shuffleCards(s);
        });
    } else {
        const subject = getCurrentSubject();
        if (!subject || subject.cards.length === 0) return;
        subject.cards.forEach(c => { c.level = 1; });
        shuffleCards(subject);
    }

    lastGradeSnapshot = null;
    btnUndoEl.classList.add('hidden');
    currentIndex = 0;
    refreshUI();
}

document.getElementById('btn-reset-deck').addEventListener('click', () => resetProgress(false, false));
document.getElementById('sidebar-reset-btn').addEventListener('click', () => resetProgress(currentView === 'dashboard', true));

// 3D Flip + Full Keyboard Study Workflow (Space, 1/Left, 2/Right, Ctrl+Z)
flashcardEl.addEventListener('click', () => {
    if (isAdvancing) return;
    flashcardEl.classList.toggle('flipped');
});

function pulseButton(btn) {
    btn.classList.add('key-pressed');
    setTimeout(() => btn.classList.remove('key-pressed'), 160);
}

document.addEventListener('keydown', (e) => {
    const isTyping = ['TEXTAREA', 'INPUT', 'SELECT'].includes(document.activeElement.tagName);
    if (isTyping || currentView !== 'study') return;

    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && lastGradeSnapshot) {
        e.preventDefault();
        handleUndo();
        return;
    }

    if (e.code === 'Space') {
        e.preventDefault();
        if (!isAdvancing) flashcardEl.classList.toggle('flipped');
    } else if ((e.key === '1' || e.code === 'ArrowLeft') && activeCards.length > 0) {
        e.preventDefault();
        pulseButton(btnWrongEl);
        handleWrong();
    } else if ((e.key === '2' || e.code === 'ArrowRight') && activeCards.length > 0) {
        e.preventDefault();
        pulseButton(btnCorrectEl);
        handleCorrect();
    }
});

// Feedback Toasts & Confetti
let toastTimer = null;
const toastPools = {
    correct: [
        { icon: "🔥", title: "Spot On!", msg: "Sharp recall! Moving up to Level 2." },
        { icon: "⚡", title: "Nailed It!", msg: "Your memory is locking this in—keep going!" },
        { icon: "🚀", title: "Boom! Correct!", msg: "One step closer to total mastery." }
    ],
    mastered: [
        { icon: "🌟", title: "Card Mastered!", msg: "Level 3 reached! Removed from your active queue." },
        { icon: "👑", title: "Locked In!", msg: "You own this concept now. Onto the next!" }
    ],
    wrong: [
        { icon: "💡", title: "Good Catch!", msg: "Reset to Level 1 so you'll nail it on the next pass." },
        { icon: "🧠", title: "Keep Pushing!", msg: "Every miss strengthens recall for the next round." }
    ]
};

function showCustomToast(icon, title, msg, styleClass = 'toast-success') {
    const toast = document.getElementById('feedback-toast');
    document.getElementById('toast-icon').textContent = icon;
    document.getElementById('toast-title').textContent = title;
    document.getElementById('toast-msg').textContent = msg;

    toast.className = `feedback-toast ${styleClass}`;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.add('hidden'), 2600);
}

function showFeedbackToast(type) {
    const pool = toastPools[type];
    const pick = pool[Math.floor(Math.random() * pool.length)];
    const styleClass = type === 'mastered' ? 'toast-mastered' : type === 'correct' ? 'toast-success' : 'toast-encourage';
    showCustomToast(pick.icon, pick.title, pick.msg, styleClass);
}

function launchConfetti() {
    const colors = ['#3b82f6', '#10b981', '#f59e0b', '#6366f1', '#ec4899'];
    for (let i = 0; i < 45; i++) {
        const piece = document.createElement('span');
        piece.className = 'confetti-piece';
        piece.style.left = `${Math.random() * 100}vw`;
        piece.style.backgroundColor = colors[Math.floor(Math.random() * colors.length)];
        piece.style.animationDelay = `${Math.random() * 0.6}s`;
        document.body.appendChild(piece);
        setTimeout(() => piece.remove(), 3100);
    }
}

function handleCorrect() {
    if (isAdvancing || activeCards.length === 0) return;
    stopSpeech();
    recordStudyActivity();

    const card = activeCards[currentIndex];
    lastGradeSnapshot = { subjectId: currentSubjectId, cardRef: card, prevLevel: card.level, prevIndex: currentIndex };
    btnUndoEl.classList.remove('hidden');

    card.level = Math.min(3, card.level + 1);
    const wasMastered = card.level >= 3;
    showFeedbackToast(wasMastered ? 'mastered' : 'correct');
    advanceQueue(wasMastered);
}

function handleWrong() {
    if (isAdvancing || activeCards.length === 0) return;
    stopSpeech();
    recordStudyActivity();

    const card = activeCards[currentIndex];
    lastGradeSnapshot = { subjectId: currentSubjectId, cardRef: card, prevLevel: card.level, prevIndex: currentIndex };
    btnUndoEl.classList.remove('hidden');

    card.level = 1;
    showFeedbackToast('wrong');
    advanceQueue(false);
}

function handleUndo() {
    if (isAdvancing || !lastGradeSnapshot || lastGradeSnapshot.subjectId !== currentSubjectId) return;
    stopSpeech();
    lastGradeSnapshot.cardRef.level = lastGradeSnapshot.prevLevel;
    currentIndex = lastGradeSnapshot.prevIndex;
    lastGradeSnapshot = null;
    btnUndoEl.classList.add('hidden');
    refreshUI();
    showCustomToast('↩', 'Grade Undone', 'Restored previous card and mastery level.', 'toast-encourage');
}

btnCorrectEl.addEventListener('click', handleCorrect);
btnWrongEl.addEventListener('click', handleWrong);
btnUndoEl.addEventListener('click', handleUndo);

// Seamless Queue Advance (Prevents "Answer Flash" while unflipping)
function advanceQueue(cardRemoved) {
    const wasFlipped = flashcardEl.classList.contains('flipped');

    const applyNextState = () => {
        const subject = getCurrentSubject();
        activeCards = subject.cards.filter(c => c.level < 3);

        if (activeCards.length === 0) {
            currentIndex = 0;
            pauseTimer();
            launchConfetti();
        } else if (!cardRemoved) {
            currentIndex = (currentIndex + 1) % activeCards.length;
        } else if (currentIndex >= activeCards.length) {
            currentIndex = 0;
        }

        refreshUI();
        isAdvancing = false;
    };

    if (wasFlipped) {
        isAdvancing = true;
        flashcardEl.classList.remove('flipped');
        setTimeout(applyNextState, 220);
    } else {
        applyNextState();
    }
}

// =========================================
// ADD CARD FORM
// =========================================
function populateSubjectDropdown() {
    const select = document.getElementById('card-subject-select');
    select.innerHTML = subjects.map(s =>
        `<option value="${s.id}" ${s.id === currentSubjectId ? 'selected' : ''}>${escapeHtml(s.name)}</option>`
    ).join('');
}

document.getElementById('add-card-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const targetId = document.getElementById('card-subject-select').value;
    const targetSubject = subjects.find(s => s.id === targetId) || getCurrentSubject();
    const q = document.getElementById('new-question').value.trim();
    const a = document.getElementById('new-answer').value.trim();
    const l = parseInt(document.getElementById('initial-level').value, 10);

    targetSubject.cards.push({ question: q, answer: a, level: l });
    currentSubjectId = targetSubject.id;
    e.target.reset();
    refreshUI();

    const feedback = document.getElementById('form-feedback');
    feedback.textContent = `✅ Card added to ${targetSubject.name}!`;
    feedback.classList.remove('hidden');
    setTimeout(() => feedback.classList.add('hidden'), 2500);
});

// =========================================
// ALL CARDS: SEARCH, LEVEL FILTER & INLINE EDIT
// =========================================
document.getElementById('cards-search').addEventListener('input', (e) => {
    searchQuery = e.target.value.trim().toLowerCase();
    renderAllCardsList();
});

document.querySelectorAll('.filter-pill').forEach(pill => {
    pill.addEventListener('click', () => {
        document.querySelectorAll('.filter-pill').forEach(p => {
            p.classList.remove('active');
            p.setAttribute('aria-pressed', 'false');
        });
        pill.classList.add('active');
        pill.setAttribute('aria-pressed', 'true');
        levelFilter = pill.dataset.filter;
        renderAllCardsList();
    });
});

window.startEditCard = function(origIdx) {
    editingCardIndex = origIdx;
    renderAllCardsList();
};

window.cancelEditCard = function() {
    editingCardIndex = null;
    renderAllCardsList();
};

window.saveEditCard = function(event, origIdx) {
    event.preventDefault();
    const subject = getCurrentSubject();
    if (!subject || !subject.cards[origIdx]) return;

    const newQ = document.getElementById(`edit-q-${origIdx}`).value.trim();
    const newA = document.getElementById(`edit-a-${origIdx}`).value.trim();
    const newL = parseInt(document.getElementById(`edit-l-${origIdx}`).value, 10);
    if (!newQ || !newA) return;

    subject.cards[origIdx] = { question: newQ, answer: newA, level: newL };
    editingCardIndex = null;
    refreshUI();
};

window.deleteCard = function(origIdx) {
    const subject = getCurrentSubject();
    if (!subject) return;
    subject.cards.splice(origIdx, 1);
    if (editingCardIndex === origIdx) editingCardIndex = null;
    refreshUI();
};

function renderAllCardsList() {
    const subject = getCurrentSubject();
    const cards = subject ? subject.cards : [];
    const grid = document.getElementById('cards-grid');

    if (cards.length === 0) {
        grid.innerHTML = `<p class="subtitle">No flashcards in ${subject ? escapeHtml(subject.name) : 'this subject'} yet.</p>`;
        return;
    }

    const filtered = cards
        .map((c, origIdx) => ({ ...c, origIdx }))
        .filter(c => {
            const matchesLevel = levelFilter === 'all' || String(c.level) === levelFilter;
            const matchesSearch = !searchQuery ||
                c.question.toLowerCase().includes(searchQuery) ||
                c.answer.toLowerCase().includes(searchQuery);
            return matchesLevel && matchesSearch;
        });

    if (filtered.length === 0) {
        grid.innerHTML = `<p class="subtitle">No cards match your current search or filter.</p>`;
        return;
    }

    grid.innerHTML = filtered.map(c => {
        if (editingCardIndex === c.origIdx) {
            return `
                <div class="list-card editing">
                    <div class="list-card-header">
                        <strong>Editing Card #${c.origIdx + 1}</strong>
                    </div>
                    <form class="inline-edit-form" onsubmit="saveEditCard(event, ${c.origIdx})">
                        <label for="edit-q-${c.origIdx}">Question</label>
                        <textarea id="edit-q-${c.origIdx}" rows="2" required>${escapeHtml(c.question)}</textarea>
                        <label for="edit-a-${c.origIdx}">Answer</label>
                        <textarea id="edit-a-${c.origIdx}" rows="2" required>${escapeHtml(c.answer)}</textarea>
                        <label for="edit-l-${c.origIdx}">Mastery Level</label>
                        <select id="edit-l-${c.origIdx}">
                            <option value="1" ${c.level === 1 ? 'selected' : ''}>Level 1 — Learning</option>
                            <option value="2" ${c.level === 2 ? 'selected' : ''}>Level 2 — Practicing</option>
                            <option value="3" ${c.level >= 3 ? 'selected' : ''}>Level 3 — Mastered</option>
                        </select>
                        <div class="inline-edit-actions">
                            <button type="submit" class="btn-inline-save">Save</button>
                            <button type="button" class="btn-inline-cancel" onclick="cancelEditCard()">Cancel</button>
                        </div>
                    </form>
                </div>
            `;
        }

        return `
            <div class="list-card">
                <div class="list-card-header">
                    <strong>Card #${c.origIdx + 1}</strong>
                    <div class="list-card-actions">
                        <span class="list-badge level-${c.level}">
                            ${c.level >= 3 ? '★ Mastered' : `Level ${c.level}`}
                        </span>
                        <button class="btn-edit-card" type="button" onclick="startEditCard(${c.origIdx})" title="Edit card" aria-label="Edit card ${c.origIdx + 1}">✏️</button>
                        <button class="btn-delete-card" type="button" onclick="deleteCard(${c.origIdx})" title="Delete card" aria-label="Delete card ${c.origIdx + 1}">✕</button>
                    </div>
                </div>
                <p><strong>Q:</strong> ${escapeHtml(c.question)}</p>
                <p><strong>A:</strong> ${escapeHtml(c.answer)}</p>
            </div>
        `;
    }).join('');
}

// =========================================
// PDF TO FLASHCARDS GENERATOR MODULE 
// Supports OpenAI (sk-), Gemini (AIza), & Groq (gsk_)
// =========================================
(function initPdfGenerator() {
    const API_KEY_STORAGE = 'flashcards_ai_api_key_v2';

    const modalEl = document.getElementById('pdf-modal');
    if (!modalEl) return;

    const dropzoneEl = document.getElementById('pdf-dropzone');
    const fileInputEl = document.getElementById('pdf-file-input');
    const fileLabelEl = document.getElementById('pdf-file-label');
    const apiKeyInputEl = document.getElementById('pdf-api-key');
    const keySavedBadgeEl = document.getElementById('pdf-key-saved-badge');
    const keyProviderLabelEl = document.getElementById('pdf-key-provider-label');
    const changeKeyBtn = document.getElementById('btn-change-api-key');
    const targetSubjectEl = document.getElementById('pdf-target-subject');
    const generateBtn = document.getElementById('btn-generate-pdf-cards');
    const statusEl = document.getElementById('pdf-status-msg');
    const previewSectionEl = document.getElementById('pdf-preview-section');
    const previewCountEl = document.getElementById('pdf-preview-count');
    const previewListEl = document.getElementById('pdf-preview-list');
    const importBtn = document.getElementById('btn-pdf-import-selected');

    let selectedPdfFile = null;
    let generatedCards = [];

    if (window.pdfjsLib) {
        window.pdfjsLib.GlobalWorkerOptions.workerSrc =
            'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
    }

    function detectProvider(key) {
        if (!key) return null;
        if (key.startsWith('sk-')) return { id: 'openai', label: 'OpenAI (GPT-4o-mini)' };
        if (key.startsWith('AIza') || key.startsWith('AQ.')) return { id: 'gemini', label: 'Gemini 3.5 Flash-Lite' };        if (key.startsWith('gsk_')) return { id: 'groq', label: 'Groq (Llama 3.1)' };
        return { id: 'openai', label: 'OpenAI-Compatible API' };
    }

    function syncKeyUI() {
        const savedKey = (localStorage.getItem(API_KEY_STORAGE) || '').trim();
        apiKeyInputEl.value = savedKey;
        if (savedKey) {
            const provider = detectProvider(savedKey);
            keyProviderLabelEl.textContent = `🔑 ${provider.label} Ready ✓`;
            keySavedBadgeEl.classList.remove('hidden');
            apiKeyInputEl.classList.add('hidden');
        } else {
            keySavedBadgeEl.classList.add('hidden');
            apiKeyInputEl.classList.remove('hidden');
        }
    }

    function setStatus(msg, variant = '') {
        statusEl.textContent = msg;
        statusEl.className = `pdf-status ${variant}`;
        statusEl.classList.remove('hidden');
    }

    function populateTargetSubjects() {
        const fileBasedName = selectedPdfFile
            ? selectedPdfFile.name.replace(/\.pdf$/i, '').slice(0, 28)
            : 'New PDF Deck';

        targetSubjectEl.innerHTML =
            `<option value="__new__">＋ Create New Subject ("${escapeHtml(fileBasedName)}")</option>` +
            subjects.map(s =>
                `<option value="${s.id}" ${s.id === currentSubjectId ? 'selected' : ''}>${escapeHtml(s.name)}</option>`
            ).join('');
    }

    function openPdfModal() {
        syncKeyUI();
        populateTargetSubjects();
        modalEl.classList.remove('hidden');
    }

    function closePdfModal() {
        modalEl.classList.add('hidden');
    }

    window.openPdfModal = openPdfModal;

    document.addEventListener('click', (e) => {
        if (e.target.closest('#btn-hero-pdf')) openPdfModal();
    });

    document.getElementById('btn-close-pdf-modal').addEventListener('click', closePdfModal);
    document.getElementById('btn-pdf-cancel').addEventListener('click', closePdfModal);
    modalEl.addEventListener('click', (e) => {
        if (e.target === modalEl) closePdfModal();
    });
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && !modalEl.classList.contains('hidden')) closePdfModal();
    });

    // Save API key locally & switch to clean "Ready" badge
    changeKeyBtn.addEventListener('click', () => {
        keySavedBadgeEl.classList.add('hidden');
        apiKeyInputEl.classList.remove('hidden');
        apiKeyInputEl.focus();
        apiKeyInputEl.select();
    });

    apiKeyInputEl.addEventListener('change', () => {
        const key = apiKeyInputEl.value.trim();
        if (key) localStorage.setItem(API_KEY_STORAGE, key);
        else localStorage.removeItem(API_KEY_STORAGE);
        syncKeyUI();
    });

    // File selection + Drag & Drop
    function handleFilePicked(file) {
        if (!file || !file.name.toLowerCase().endsWith('.pdf')) {
            setStatus('Please select a valid .pdf file.', 'status-warn');
            return;
        }
        selectedPdfFile = file;
        fileLabelEl.textContent = `Selected: ${file.name} (${Math.round(file.size / 1024)} KB)`;
        generateBtn.disabled = false;
        statusEl.classList.add('hidden');
        populateTargetSubjects();
    }

    dropzoneEl.addEventListener('click', () => fileInputEl.click());
    dropzoneEl.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.code === 'Space') {
            e.preventDefault();
            fileInputEl.click();
        }
    });

    fileInputEl.addEventListener('change', (e) => handleFilePicked(e.target.files[0]));

    dropzoneEl.addEventListener('dragover', (e) => {
        e.preventDefault();
        dropzoneEl.classList.add('drag-over');
    });
    dropzoneEl.addEventListener('dragleave', () => dropzoneEl.classList.remove('drag-over'));
    dropzoneEl.addEventListener('drop', (e) => {
        e.preventDefault();
        dropzoneEl.classList.remove('drag-over');
        handleFilePicked(e.dataTransfer.files[0]);
    });

    // 1. Extract plain text from PDF using PDF.js
    async function extractPdfText(file) {
        if (!window.pdfjsLib) throw new Error('PDF.js library failed to load. Check internet connection.');
        const buffer = await file.arrayBuffer();
        const pdf = await window.pdfjsLib.getDocument({ data: buffer }).promise;
        const maxPages = Math.min(pdf.numPages, 15);
        let fullText = '';

        for (let p = 1; p <= maxPages; p++) {
            const page = await pdf.getPage(p);
            const content = await page.getTextContent();
            fullText += content.items.map(item => item.str).join(' ') + '\n';
        }
        return fullText.trim();
    }

    // 2A. OpenAI (ChatGPT) & Groq Compatible Request
    async function generateWithOpenAICompatible(text, apiKey, isGroq = false) {
        const endpoint = isGroq
            ? 'https://api.groq.com/openai/v1/chat/completions'
            : 'https://api.openai.com/v1/chat/completions';
        const model = isGroq ? 'llama-3.1-8b-instant' : 'gpt-4o-mini';

        const res = await fetch(endpoint, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${apiKey}`
            },
            body: JSON.stringify({
                model,
                temperature: 0.4,
                response_format: { type: 'json_object' },
                messages: [
                    {
                        role: 'system',
                        content: 'You are a study assistant. Return ONLY a valid JSON object in the exact format {"cards":[{"question":"...","answer":"..."}]} with 6 to 10 clear, concise study flashcards.'
                    },
                    {
                        role: 'user',
                        content: `Generate study flashcards from these notes:\n\n${text.slice(0, 12000)}`
                    }
                ]
            })
        });

        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
            const errMsg = data?.error?.message || `HTTP ${res.status}`;
            throw new Error(errMsg);
        }

        const raw = data?.choices?.[0]?.message?.content || '{}';
        const parsed = JSON.parse(raw);
        const list = Array.isArray(parsed) ? parsed : parsed.cards;
        if (!Array.isArray(list)) throw new Error('AI did not return a cards array.');

        return list
            .filter(c => c && c.question && c.answer)
            .map(c => ({ question: String(c.question).trim(), answer: String(c.answer).trim() }));
    }

    // 2B. Google Gemini API Request
    async function generateWithGemini(text, apiKey) {
        const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${encodeURIComponent(apiKey)}`;
        const prompt = `Extract 6 to 10 concise study flashcards from the following notes. Return ONLY a JSON array of objects with "question" and "answer" string keys.\n\nNOTES:\n${text.slice(0, 12000)}`;

        const res = await fetch(endpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                contents: [{ parts: [{ text: prompt }] }],
                generationConfig: { responseMimeType: 'application/json' }
            })
        });

        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
            const errMsg = data?.error?.message || `HTTP ${res.status}`;
            throw new Error(errMsg);
        }

        const raw = data?.candidates?.[0]?.content?.parts?.[0]?.text || '[]';
        const parsed = JSON.parse(raw);
        const list = Array.isArray(parsed) ? parsed : parsed.cards;
        if (!Array.isArray(list)) throw new Error('Unexpected Gemini response format.');

        return list
            .filter(c => c && c.question && c.answer)
            .map(c => ({ question: String(c.question).trim(), answer: String(c.answer).trim() }));
    }

    // Render Preview Checklist
    function renderPreview(cards) {
        generatedCards = cards;
        previewSectionEl.classList.remove('hidden');
        previewCountEl.textContent = `${cards.length} card${cards.length === 1 ? '' : 's'} ready to import`;

        previewListEl.innerHTML = cards.map((c, idx) => `
            <label class="pdf-preview-item">
                <input type="checkbox" class="pdf-card-check" data-idx="${idx}" checked />
                <div class="pdf-preview-text">
                    <p><strong>Q:</strong> ${escapeHtml(c.question)}</p>
                    <p><strong>A:</strong> ${escapeHtml(c.answer)}</p>
                </div>
            </label>
        `).join('');

        updateImportBtnState();
    }

    function updateImportBtnState() {
        const checkedCount = previewListEl.querySelectorAll('.pdf-card-check:checked').length;
        importBtn.disabled = checkedCount === 0;
        importBtn.textContent = `＋ Add ${checkedCount} Selected Card${checkedCount === 1 ? '' : 's'}`;
    }

    previewListEl.addEventListener('change', updateImportBtnState);

    document.getElementById('btn-pdf-select-all').addEventListener('click', () => {
        previewListEl.querySelectorAll('.pdf-card-check').forEach(cb => { cb.checked = true; });
        updateImportBtnState();
    });

    document.getElementById('btn-pdf-deselect-all').addEventListener('click', () => {
        previewListEl.querySelectorAll('.pdf-card-check').forEach(cb => { cb.checked = false; });
        updateImportBtnState();
    });

    // Generate Button Handler
    generateBtn.addEventListener('click', async () => {
        if (!selectedPdfFile) return;

        const apiKey = (apiKeyInputEl.value || localStorage.getItem(API_KEY_STORAGE) || '').trim();
        if (!apiKey) {
            setStatus('Please paste your OpenAI (sk-...), Gemini (AIza...), or Groq (gsk_...) API key first.', 'status-warn');
            apiKeyInputEl.classList.remove('hidden');
            apiKeyInputEl.focus();
            return;
        }

        // Persist key locally so it stays saved for the jury demo
        localStorage.setItem(API_KEY_STORAGE, apiKey);
        syncKeyUI();

        const provider = detectProvider(apiKey);
        generateBtn.disabled = true;
        previewSectionEl.classList.add('hidden');
        setStatus('Reading PDF pages...');

        try {
            const text = await extractPdfText(selectedPdfFile);
            if (!text || text.length < 20) {
                setStatus('No selectable text found in this PDF (scanned image PDFs cannot be read).', 'status-warn');
                return;
            }

            setStatus(`Generating flashcards with ${provider.label}...`);
            let cards = [];

            if (provider.id === 'gemini') {
                cards = await generateWithGemini(text, apiKey);
            } else if (provider.id === 'groq') {
                cards = await generateWithOpenAICompatible(text, apiKey, true);
            } else {
                cards = await generateWithOpenAICompatible(text, apiKey, false);
            }

            if (cards.length === 0) {
                setStatus('AI returned 0 cards. Try a PDF with more study notes.', 'status-warn');
            } else {
                setStatus(`✨ Generated ${cards.length} flashcards with ${provider.label}!`, 'status-ok');
                renderPreview(cards);
            }
        } catch (err) {
            setStatus(`API Error (${provider.label}): ${err.message}`, 'status-warn');
        } finally {
            generateBtn.disabled = false;
        }
    });

    // Add Selected Cards to Target Subject
    importBtn.addEventListener('click', () => {
        const chosenIndices = Array.from(previewListEl.querySelectorAll('.pdf-card-check:checked'))
            .map(cb => parseInt(cb.dataset.idx, 10));
        if (chosenIndices.length === 0) return;

        let targetId = targetSubjectEl.value;
        let targetSubject;

        if (targetId === '__new__') {
            const deckName = selectedPdfFile.name.replace(/\.pdf$/i, '').slice(0, 28) || 'PDF Notes';
            const palette = ['blue', 'emerald', 'amber', 'purple', 'rose'];
            targetSubject = {
                id: 'sub-' + Date.now(),
                name: deckName,
                color: palette[subjects.length % palette.length],
                cards: []
            };
            subjects.push(targetSubject);
            targetId = targetSubject.id;
        } else {
            targetSubject = subjects.find(s => s.id === targetId) || getCurrentSubject();
        }

        chosenIndices.forEach(idx => {
            const c = generatedCards[idx];
            if (c) targetSubject.cards.push({ question: c.question, answer: c.answer, level: 1 });
        });

        closePdfModal();
        navigateTo('study', targetSubject.id, true);
        showCustomToast('📄', 'PDF Cards Added!', `Added ${chosenIndices.length} card(s) to "${targetSubject.name}".`, 'toast-success');
    });
})();

// =========================================
// INTERACTIVE 3D TILT, GRADE FLASH & MICRO-SOUNDS
// =========================================
(function initInteractivePolish() {
    const wrapper = document.querySelector('.card-wrapper');
    const card = document.getElementById('flashcard');
    const correctBtn = document.getElementById('btn-correct');
    const wrongBtn = document.getElementById('btn-wrong');
    if (!wrapper || !card) return;

    // 1. Subtle 3D Mouse-Follow Tilt on Card Wrapper
    wrapper.addEventListener('mousemove', (e) => {
        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
        const rect = wrapper.getBoundingClientRect();
        const x = (e.clientX - rect.left) / rect.width - 0.5;
        const y = (e.clientY - rect.top) / rect.height - 0.5;
        wrapper.style.transform = `translateY(-6px) rotateX(${(-y * 8).toFixed(2)}deg) rotateY(${(x * 8).toFixed(2)}deg)`;
    });

    wrapper.addEventListener('mouseleave', () => {
        wrapper.style.transform = '';
    });

    // 2. Synthesized Web Audio Micro-Sounds (No MP3 files needed)
    let audioCtx = null;
    function playTone(freq, duration = 0.08, type = 'sine', volume = 0.05) {
        if (window.flashcardsSoundEnabled === false) return;
        try {
            audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
            const osc = audioCtx.createOscillator();
            const gain = audioCtx.createGain();
            osc.type = type;
            osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
            gain.gain.setValueAtTime(volume, audioCtx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);
            osc.connect(gain);
            gain.connect(audioCtx.destination);
            osc.start();
            osc.stop(audioCtx.currentTime + duration);
        } catch {
            // Silently ignore if browser blocks autoplay audio
        }
    }

    card.addEventListener('click', () => playTone(420, 0.06, 'triangle', 0.04));

    // 3. Visual Glow / Shake + Chime on Grading
    function triggerGradeFeedback(isCorrect) {
        const cls = isCorrect ? 'grade-flash-correct' : 'grade-flash-wrong';
        wrapper.classList.remove('grade-flash-correct', 'grade-flash-wrong');
        void wrapper.offsetWidth; // restart animation
        wrapper.classList.add(cls);
        setTimeout(() => wrapper.classList.remove(cls), 340);

        if (isCorrect) {
            playTone(587, 0.09, 'sine', 0.05);
            setTimeout(() => playTone(880, 0.12, 'sine', 0.05), 70);
        } else {
            playTone(260, 0.12, 'triangle', 0.05);
        }
    }

    correctBtn?.addEventListener('click', () => triggerGradeFeedback(true));
    wrongBtn?.addEventListener('click', () => triggerGradeFeedback(false));
})();

// =========================================
// SETTINGS & PERSONALIZATION MODULE
// =========================================
(function initSettings() {
    const SETTINGS_KEY = 'flashcards_settings_v1';
    const modalEl = document.getElementById('settings-modal');
    const openBtn = document.getElementById('btn-open-settings');
    if (!modalEl || !openBtn) return;

    const kbdToggleEl = document.getElementById('toggle-kbd-hints');
    const soundToggleEl = document.getElementById('toggle-sound-fx');

    const defaultSettings = {
        mode: localStorage.getItem('flashcards_theme_v1') || 'light',
        theme: 'ocean',
        cardStyle: 'classic',
        fontSize: 'medium',
        flipSpeed: 'normal',
        showKbdHints: true,
        soundEnabled: true
    };

    let settings = {
        ...defaultSettings,
        ...(JSON.parse(localStorage.getItem(SETTINGS_KEY)) || {})
    };

    // Keep mode synced if the user already toggled Dark Mode from the top bar
    settings.mode = document.body.classList.contains('dark-mode') ? 'dark' : 'light';

    function saveSettings() {
        localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    }

    function applyAllSettings() {
        // 1. Light / Dark Mode (reuse existing applyTheme if available)
        if (typeof applyTheme === 'function') {
            applyTheme(settings.mode);
        } else {
            document.body.classList.toggle('dark-mode', settings.mode === 'dark');
            localStorage.setItem('flashcards_theme_v1', settings.mode);
        }

        // 2. Theme, Card Style, Font Size, Flip Speed
        document.body.dataset.theme = settings.theme;
        document.body.dataset.cardStyle = settings.cardStyle;
        document.body.dataset.fontSize = settings.fontSize;
        document.body.dataset.flipSpeed = settings.flipSpeed;

        // 3. Keyboard Hints & Sound Flag
        document.body.classList.toggle('hide-kbd-hints', !settings.showKbdHints);
        window.flashcardsSoundEnabled = settings.soundEnabled;

        // 4. Sync Active UI States Inside Modal
        modalEl.querySelectorAll('[data-setting]').forEach(btn => {
            const key = btn.dataset.setting;
            btn.classList.toggle('active', settings[key] === btn.dataset.value);
        });
        kbdToggleEl.checked = settings.showKbdHints;
        soundToggleEl.checked = settings.soundEnabled;
    }

    function openSettings() {
        // Refresh Light/Dark state in case top-bar toggle was clicked
        settings.mode = document.body.classList.contains('dark-mode') ? 'dark' : 'light';
        applyAllSettings();
        modalEl.classList.remove('hidden');
        if (typeof isMobileViewport === 'function' && isMobileViewport() && typeof closeMobileDrawer === 'function') {
            closeMobileDrawer();
        }
    }

    function closeSettings() {
        modalEl.classList.add('hidden');
    }

    openBtn.addEventListener('click', openSettings);
    document.getElementById('btn-close-settings').addEventListener('click', closeSettings);
    document.getElementById('btn-settings-done').addEventListener('click', closeSettings);
    modalEl.addEventListener('click', (e) => {
        if (e.target === modalEl) closeSettings();
    });
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && !modalEl.classList.contains('hidden')) closeSettings();
    });

    // Button group clicks (mode, theme, cardStyle, fontSize, flipSpeed)
    modalEl.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-setting]');
        if (!btn) return;
        settings[btn.dataset.setting] = btn.dataset.value;
        saveSettings();
        applyAllSettings();
    });

    // Checkbox toggles
    kbdToggleEl.addEventListener('change', () => {
        settings.showKbdHints = kbdToggleEl.checked;
        saveSettings();
        applyAllSettings();
    });

    soundToggleEl.addEventListener('change', () => {
        settings.soundEnabled = soundToggleEl.checked;
        saveSettings();
        applyAllSettings();
    });

    // Reset Defaults
    document.getElementById('btn-settings-reset').addEventListener('click', () => {
        settings = { ...defaultSettings, mode: 'light' };
        saveSettings();
        applyAllSettings();
        if (typeof showCustomToast === 'function') {
            showCustomToast('⚙️', 'Settings Reset', 'Restored default theme and card appearance.', 'toast-encourage');
        }
    });

    // Keep top-bar dark mode button in sync with settings storage
    document.getElementById('btn-theme-toggle')?.addEventListener('click', () => {
        setTimeout(() => {
            settings.mode = document.body.classList.contains('dark-mode') ? 'dark' : 'light';
            saveSettings();
        }, 0);
    });

    applyAllSettings();
})();

// =========================================
// FIREBASE AUTH & PER-USER CLOUD SYNC
// =========================================
(function initCloudAuth() {
    const firebaseConfig = {
        apiKey: "AIzaSyAngcJaNr3wlbRFCsjc2eeu2YDfezXrL7E",
        authDomain: "active-recall-studio.firebaseapp.com",
        projectId: "active-recall-studio",
        storageBucket: "active-recall-studio.firebasestorage.app",
        messagingSenderId: "638183493537",
        appId: "1:638183493537:web:56901af22169053fdac5e0"
    };

    firebase.initializeApp(firebaseConfig);
    const auth = firebase.auth();
    window.db = firebase.firestore();
    window.currentUser = null;

    const overlayEl = document.getElementById('auth-overlay');
    const formEl = document.getElementById('auth-form');
    const usernameEl = document.getElementById('auth-username');
    const emailEl = document.getElementById('auth-email');
    const passEl = document.getElementById('auth-password');
    const errorEl = document.getElementById('auth-error');
    const submitBtn = document.getElementById('btn-auth-submit');
    const toggleBtn = document.getElementById('btn-auth-toggle');
    const switchTextEl = document.getElementById('auth-switch-text');
    const userPillEl = document.getElementById('user-pill');
    const userEmailLabel = document.getElementById('user-email-label');

    let isSignUp = false;

    function formatDisplayUsername(rawName, email) {
        const cleaned = (rawName || '').trim();
        if (cleaned) return cleaned.startsWith('@') ? cleaned : `@${cleaned}`;
        const handle = (email || 'student').split('@')[0].replace(/[^a-zA-Z0-9._-]/g, '');
        return `@${handle || 'student'}`;
    }

    toggleBtn.addEventListener('click', () => {
        isSignUp = !isSignUp;
        usernameEl.classList.toggle('hidden', !isSignUp);
        usernameEl.required = isSignUp;
        submitBtn.textContent = isSignUp ? 'Create Account' : 'Sign In';
        switchTextEl.textContent = isSignUp ? 'Already have an account?' : "Don't have an account?";
        toggleBtn.textContent = isSignUp ? 'Sign In' : 'Create Account';
        errorEl.classList.add('hidden');
    });

    formEl.addEventListener('submit', async (e) => {
        e.preventDefault();
        errorEl.classList.add('hidden');
        submitBtn.disabled = true;

        try {
            const email = emailEl.value.trim();
            const password = passEl.value;
            if (isSignUp) {
                const chosenUsername = formatDisplayUsername(usernameEl.value, email);
                localStorage.setItem('flashcards_pending_username_v1', chosenUsername);
                await auth.createUserWithEmailAndPassword(email, password);
            } else {
                await auth.signInWithEmailAndPassword(email, password);
            }
        } catch (err) {
            errorEl.textContent = err.message.replace('Firebase: ', '');
            errorEl.classList.remove('hidden');
        } finally {
            submitBtn.disabled = false;
        }
    });

    document.getElementById('btn-logout').addEventListener('click', () => auth.signOut());

    auth.onAuthStateChanged(async (user) => {
        window.currentUser = user;
        if (!user) {
            overlayEl.classList.remove('hidden');
            userPillEl.classList.add('hidden');
            return;
        }

        overlayEl.classList.add('hidden');
        userPillEl.classList.remove('hidden');

        const docRef = window.db.collection('users').doc(user.uid);
        const snap = await docRef.get();
        const pendingUsername = localStorage.getItem('flashcards_pending_username_v1');

        let displayUsername;
        if (snap.exists && snap.data().username) {
            displayUsername = snap.data().username;
        } else {
            displayUsername = formatDisplayUsername(pendingUsername, user.email);
            await docRef.set({ username: displayUsername }, { merge: true });
        }
        localStorage.removeItem('flashcards_pending_username_v1');
        userEmailLabel.textContent = displayUsername;

        if (snap.exists && Array.isArray(snap.data().subjects)) {
            subjects = snap.data().subjects;
        } else {
            subjects = structuredClone(defaultSubjects);
            await docRef.set({ subjects, updatedAt: Date.now() }, { merge: true });
        }

        currentSubjectId = subjects[0]?.id || null;
        navigateTo('dashboard', currentSubjectId, false);
    });
})();

// Launch App
renderStreak();
updateTimerDisplay();
navigateTo('dashboard', currentSubjectId, false);