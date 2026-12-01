const STORAGE_KEY = 'flashcards_subjects_v3';
const STREAK_KEY = 'flashcards_streak_v1';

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
// Backfill default accent colors for any previously saved subjects
subjects.forEach((s, idx) => {
    if (!s.color) {
        const palette = ['blue', 'emerald', 'amber', 'purple', 'rose'];
        s.color = palette[idx % palette.length];
    }
});

let currentSubjectId = subjects[0]?.id || null;
let currentView = 'dashboard'; // 'dashboard' | 'study' | 'add' | 'view'
let activeCards = [];
let currentIndex = 0;

// Subject Creation, Search/Filter & Inline Edit State
let selectedNewColor = 'blue';
let searchQuery = '';
let levelFilter = 'all';
let editingCardIndex = null;

// Session Timer State
let timerSeconds = 0;
let timerInterval = null;

// Helpers
function getCurrentSubject() {
    return subjects.find(s => s.id === currentSubjectId) || subjects[0];
}

function saveSubjects() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(subjects));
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

// DOM References
const appLayoutEl = document.getElementById('app-layout');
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

// =========================================
// COLLAPSIBLE SIDEBAR (FOCUS MODE)
// =========================================
toggleSidebarBtn.addEventListener('click', () => {
    const isCollapsed = appLayoutEl.classList.toggle('sidebar-collapsed');
    toggleSidebarBtn.setAttribute('aria-expanded', String(!isCollapsed));
    focusModeLabelEl.textContent = isCollapsed ? 'Show Sidebar' : 'Focus Mode';
});

// =========================================
// DAILY STUDY STREAK (LOCALSTORAGE)
// =========================================
function getTodayKey() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function getYesterdayKey() {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function loadStreak() {
    const saved = JSON.parse(localStorage.getItem(STREAK_KEY)) || { count: 0, lastDate: null };
    const today = getTodayKey();
    const yesterday = getYesterdayKey();

    if (saved.lastDate && saved.lastDate !== today && saved.lastDate !== yesterday) {
        saved.count = 0;
    }
    return saved;
}

function renderStreak() {
    const streak = loadStreak();
    document.getElementById('streak-count').textContent = streak.count;
}

function recordStudyActivity() {
    const streak = loadStreak();
    const today = getTodayKey();
    if (streak.lastDate !== today) {
        streak.count = streak.lastDate === getYesterdayKey() ? streak.count + 1 : 1;
        streak.lastDate = today;
        localStorage.setItem(STREAK_KEY, JSON.stringify(streak));
        renderStreak();
    }
}

// =========================================
// SESSION TIMER (AUTO-START IN STUDY MODE)
// =========================================
const timerDisplayEl = document.getElementById('timer-display');
const timerToggleBtn = document.getElementById('btn-timer-toggle');

function updateTimerDisplay() {
    const mins = String(Math.floor(timerSeconds / 60)).padStart(2, '0');
    const secs = String(timerSeconds % 60).padStart(2, '0');
    timerDisplayEl.textContent = `${mins}:${secs}`;
}

function startTimer() {
    if (timerInterval) return;
    timerInterval = setInterval(() => {
        timerSeconds++;
        updateTimerDisplay();
    }, 1000);
    timerToggleBtn.textContent = '⏸';
}

function pauseTimer() {
    if (!timerInterval) return;
    clearInterval(timerInterval);
    timerInterval = null;
    timerToggleBtn.textContent = '▶';
}

timerToggleBtn.addEventListener('click', () => {
    if (timerInterval) pauseTimer();
    else startTimer();
});

document.getElementById('btn-timer-reset').addEventListener('click', () => {
    pauseTimer();
    timerSeconds = 0;
    updateTimerDisplay();
});

// =========================================
// NAVIGATION & VIEW SWITCHING
// =========================================
function navigateTo(view, subjectId = currentSubjectId, shouldShuffle = false) {
    const subjectChanged = subjectId && subjectId !== currentSubjectId;
    if (subjectId) currentSubjectId = subjectId;
    currentView = view;
    editingCardIndex = null;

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

    if (view === 'study') {
        startTimer();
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
        activeSubjectDotEl.className = `subject-dot dot-color-${subject.color || 'blue'}`;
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
        const total = sub.cards.length;
        const mastered = sub.cards.filter(c => c.level >= 3).length;
        const due = total - mastered;
        const pct = total ? Math.round((mastered / total) * 100) : 0;
        const isDone = total > 0 && due === 0;

        return `
            <div class="subject-deck-card accent-${color}">
                <div class="deck-card-top">
                    <div class="deck-title-wrap">
                        <span class="subject-dot dot-color-${color}"></span>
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
                    <button class="btn-deck-view" type="button" onclick="openSubjectView('${sub.id}', 'view')">View Cards</button>
                </div>
            </div>
        `;
    }).join('');

    grid.innerHTML = deckCardsHtml + `
        <button class="subject-add-tile" type="button" onclick="openNewSubjectInput()">
            <span>＋</span>
            <strong>Create New Subject</strong>
        </button>
    `;
}

// =========================================
// SIDEBAR RENDERING & COLOR-CODED SUBJECTS
// =========================================
function renderSidebar() {
    subjectsNavEl.innerHTML = subjects.map(sub => {
        const color = sub.color || 'blue';
        const isExpanded = currentView !== 'dashboard' && sub.id === currentSubjectId;
        const dueCount = sub.cards.filter(c => c.level < 3).length;
        const totalCount = sub.cards.length;

        return `
            <div class="subject-group ${isExpanded ? 'expanded' : ''}">
                <div class="subject-header-row">
                    <button type="button" class="subject-header-btn" onclick="openSubjectView('${sub.id}', 'study')">
                        <span class="subject-dot dot-color-${color}"></span>
                        <span class="subject-title-text">${escapeHtml(sub.name)}</span>
                        <svg class="subject-chevron" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                            <polyline points="9 18 15 12 9 6"></polyline>
                        </svg>
                    </button>
                    ${subjects.length > 1 ? `<button type="button" class="btn-delete-subject" onclick="deleteSubject('${sub.id}', event)" title="Delete subject" aria-label="Delete ${escapeHtml(sub.name)}">✕</button>` : ''}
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
    subjects = subjects.filter(s => s.id !== subjectId);
    if (currentSubjectId === subjectId) {
        currentSubjectId = subjects[0].id;
    }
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
    if (appLayoutEl.classList.contains('sidebar-collapsed')) {
        appLayoutEl.classList.remove('sidebar-collapsed');
        toggleSidebarBtn.setAttribute('aria-expanded', 'true');
        focusModeLabelEl.textContent = 'Focus Mode';
    }
    newSubjectForm.classList.remove('hidden');
    newSubjectInput.focus();
    newSubjectInput.scrollIntoView({ behavior: 'smooth', block: 'center' });
};

document.getElementById('btn-add-subject').addEventListener('click', openNewSubjectInput);
document.getElementById('btn-hero-new-subject').addEventListener('click', openNewSubjectInput);
document.getElementById('qa-add-subject').addEventListener('click', openNewSubjectInput);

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

// Dashboard Quick Actions & Topbar Navigation
function getBestSubjectToStudy() {
    const withDue = subjects.find(s => s.cards.some(c => c.level < 3));
    return (withDue || subjects[0])?.id;
}

navDashboardBtn.addEventListener('click', () => navigateTo('dashboard'));
document.getElementById('brand-home').addEventListener('click', () => navigateTo('dashboard'));
document.getElementById('btn-back-dashboard').addEventListener('click', () => navigateTo('dashboard'));

document.getElementById('btn-hero-study').addEventListener('click', () => navigateTo('study', getBestSubjectToStudy(), true));
document.getElementById('qa-study').addEventListener('click', () => navigateTo('study', getBestSubjectToStudy(), true));
document.getElementById('qa-add-card').addEventListener('click', () => navigateTo('add', currentSubjectId, false));
document.getElementById('qa-view-cards').addEventListener('click', () => navigateTo('view', currentSubjectId, false));

document.getElementById('tab-study').addEventListener('click', () => navigateTo('study', currentSubjectId, false));
document.getElementById('tab-add').addEventListener('click', () => navigateTo('add', currentSubjectId, false));
document.getElementById('tab-view').addEventListener('click', () => navigateTo('view', currentSubjectId, false));

// =========================================
// STUDY SESSION, FULL KEYBOARD WORKFLOW & GRADING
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

function resetProgress(resetAllSubjects = false) {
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
    currentIndex = 0;
    refreshUI();
}

document.getElementById('btn-reset-deck').addEventListener('click', () => resetProgress(false));
document.getElementById('btn-reset-view').addEventListener('click', () => resetProgress(false));
document.getElementById('sidebar-reset-btn').addEventListener('click', () => resetProgress(currentView === 'dashboard'));

// 3D Flip + Full Keyboard Study Controls (Space, 1/Left, 2/Right)
flashcardEl.addEventListener('click', () => flashcardEl.classList.toggle('flipped'));

function pulseButton(btn) {
    btn.classList.add('key-pressed');
    setTimeout(() => btn.classList.remove('key-pressed'), 160);
}

document.addEventListener('keydown', (e) => {
    const isTyping = ['TEXTAREA', 'INPUT', 'SELECT'].includes(document.activeElement.tagName);
    if (isTyping || currentView !== 'study') return;

    if (e.code === 'Space') {
        e.preventDefault();
        flashcardEl.classList.toggle('flipped');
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

function showFeedbackToast(type) {
    const toast = document.getElementById('feedback-toast');
    const pool = toastPools[type];
    const pick = pool[Math.floor(Math.random() * pool.length)];

    document.getElementById('toast-icon').textContent = pick.icon;
    document.getElementById('toast-title').textContent = pick.title;
    document.getElementById('toast-msg').textContent = pick.msg;

    toast.className = 'feedback-toast';
    toast.classList.add(
        type === 'mastered' ? 'toast-mastered' :
        type === 'correct' ? 'toast-success' : 'toast-encourage'
    );

    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.add('hidden'), 2400);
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
    if (activeCards.length === 0) return;
    recordStudyActivity();
    const card = activeCards[currentIndex];
    card.level = Math.min(3, card.level + 1);
    const wasMastered = card.level >= 3;
    showFeedbackToast(wasMastered ? 'mastered' : 'correct');
    advanceQueue(wasMastered);
}

function handleWrong() {
    if (activeCards.length === 0) return;
    recordStudyActivity();
    activeCards[currentIndex].level = 1;
    showFeedbackToast('wrong');
    advanceQueue(false);
}

btnCorrectEl.addEventListener('click', handleCorrect);
btnWrongEl.addEventListener('click', handleWrong);

function advanceQueue(cardRemoved) {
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

    // Preserve original index before filtering so Edit/Delete target the exact card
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

// Launch App
renderStreak();
updateTimerDisplay();
navigateTo('dashboard', currentSubjectId, false);

// =========================================
// LIGHT / DARK THEME TOGGLE
// =========================================
const THEME_KEY = 'flashcards_theme';
const themeToggleBtn = document.getElementById('theme-toggle-btn');
const themeIconEl = document.getElementById('theme-icon');
const themeLabelEl = document.getElementById('theme-label');

function applyTheme(theme) {
    const isDark = theme === 'dark';
    document.body.classList.toggle('dark-mode', isDark);
    if (themeIconEl && themeLabelEl) {
        themeIconEl.textContent = isDark ? '☀️' : '🌙';
        themeLabelEl.textContent = isDark ? 'Light Mode' : 'Dark Mode';
    }
}

applyTheme(localStorage.getItem(THEME_KEY) || 'light');

if (themeToggleBtn) {
    themeToggleBtn.addEventListener('click', () => {
        const nextTheme = document.body.classList.contains('dark-mode') ? 'light' : 'dark';
        localStorage.setItem(THEME_KEY, nextTheme);
        applyTheme(nextTheme);
    });
}