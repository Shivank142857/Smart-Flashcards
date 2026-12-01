// Wipe out any old stored questions from previous versions
localStorage.removeItem('flashcards');
localStorage.removeItem('flashcards_deck_v2');

const STORAGE_KEY = 'flashcards_subjects_v3';

const defaultSubjects = [
    {
        id: 'sub-webtech',
        name: 'Web Technology',
        cards: [
            { question: "What does HTTP stand for in web technology?", answer: "HyperText Transfer Protocol.", level: 1 },
            { question: "In which year did the World Wide Web become publicly available?", answer: "1991 (created by Tim Berners-Lee at CERN).", level: 1 },
            { question: "Which CSS property enables a 3D flip effect on child elements?", answer: "transform-style: preserve-3d; combined with perspective.", level: 1 }
        ]
    },
    {
        id: 'sub-science',
        name: 'General Science',
        cards: [
            { question: "Which planet in our solar system has the most moons?", answer: "Saturn (with over 140 confirmed moons).", level: 1 },
            { question: "Which element has the chemical symbol 'Au'?", answer: "Gold (from the Latin word 'Aurum').", level: 1 },
            { question: "What is the fastest land animal on Earth?", answer: "The Cheetah, capable of reaching speeds up to 70 mph (112 km/h).", level: 1 }
        ]
    }
];

// App State Management
let subjects = JSON.parse(localStorage.getItem(STORAGE_KEY)) || defaultSubjects;
let currentSubjectId = subjects[0]?.id || null;
let currentTab = 'study'; // 'study' | 'add' | 'view'
let activeCards = [];
let currentIndex = 0;

// Helper to get the currently selected subject object
function getCurrentSubject() {
    return subjects.find(s => s.id === currentSubjectId) || subjects[0];
}

// DOM Element References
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

// Sidebar Stats & Subject Navigation
const subjectsNavEl = document.getElementById('subjects-nav');
const sidebarDeckTitleEl = document.getElementById('sidebar-deck-title');
const sidebarPercentEl = document.getElementById('sidebar-percent');
const sidebarProgressFillEl = document.getElementById('sidebar-progress-fill');
const countLvl1El = document.getElementById('count-lvl1');
const countLvl2El = document.getElementById('count-lvl2');
const countLvl3El = document.getElementById('count-lvl3');

function saveSubjects() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(subjects));
}

// Render Gemini-style Sidebar Subjects + Nested 3 Sub-headings
function renderSidebar() {
    subjectsNavEl.innerHTML = subjects.map(sub => {
        const isExpanded = sub.id === currentSubjectId;
        const dueCount = sub.cards.filter(c => c.level < 3).length;
        const totalCount = sub.cards.length;

        return `
            <div class="subject-group ${isExpanded ? 'expanded' : ''}">
                <div class="subject-header-row">
                    <button type="button" class="subject-header-btn" onclick="selectSubject('${sub.id}')">
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                            <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"></path>
                            <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"></path>
                        </svg>
                        <span class="subject-title-text">${sub.name}</span>
                        <svg class="subject-chevron" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                            <polyline points="9 18 15 12 9 6"></polyline>
                        </svg>
                    </button>
                    ${subjects.length > 1 ? `<button type="button" class="btn-delete-subject" onclick="deleteSubject('${sub.id}', event)" title="Delete subject">✕</button>` : ''}
                </div>

                <div class="subject-subnav">
                    <button type="button" class="subnav-btn ${isExpanded && currentTab === 'study' ? 'active' : ''}" onclick="switchSubjectTab('${sub.id}', 'study')">
                        <span>Study Session</span>
                        <span class="nav-pill">${dueCount}</span>
                    </button>
                    <button type="button" class="subnav-btn ${isExpanded && currentTab === 'add' ? 'active' : ''}" onclick="switchSubjectTab('${sub.id}', 'add')">
                        <span>Add New Card</span>
                    </button>
                    <button type="button" class="subnav-btn ${isExpanded && currentTab === 'view' ? 'active' : ''}" onclick="switchSubjectTab('${sub.id}', 'view')">
                        <span>All Cards</span>
                        <span class="nav-pill muted">${totalCount}</span>
                    </button>
                </div>
            </div>
        `;
    }).join('');
}

window.selectSubject = function(subjectId) {
    if (currentSubjectId !== subjectId) {
        currentSubjectId = subjectId;
        currentTab = 'study';
        shuffleCards();
        initSession();
    } else {
        switchSubjectTab(subjectId, 'study');
    }
};

window.switchSubjectTab = function(subjectId, tabName) {
    const subjectChanged = currentSubjectId !== subjectId;
    currentSubjectId = subjectId;
    currentTab = tabName;

    document.querySelectorAll('.tab-content').forEach(sec => sec.classList.remove('active'));
    document.getElementById(`${tabName}-section`).classList.add('active');

    if (subjectChanged) {
        shuffleCards();
        initSession();
    } else {
        renderSidebar();
    }
};

window.deleteSubject = function(subjectId, event) {
    event.stopPropagation();
    if (subjects.length <= 1) return;
    subjects = subjects.filter(s => s.id !== subjectId);
    if (currentSubjectId === subjectId) {
        currentSubjectId = subjects[0].id;
        currentTab = 'study';
    }
    initSession();
};

// "+ New subject" Inline Form Controls
const addSubjectBtn = document.getElementById('btn-add-subject');
const newSubjectForm = document.getElementById('new-subject-form');
const newSubjectInput = document.getElementById('new-subject-input');

addSubjectBtn.addEventListener('click', () => {
    newSubjectForm.classList.remove('hidden');
    newSubjectInput.focus();
});

document.getElementById('btn-cancel-subject').addEventListener('click', () => {
    newSubjectForm.classList.add('hidden');
    newSubjectForm.reset();
});

newSubjectForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const name = newSubjectInput.value.trim();
    if (!name) return;

    const newSub = {
        id: 'sub-' + Date.now(),
        name,
        cards: []
    };

    subjects.push(newSub);
    currentSubjectId = newSub.id;
    newSubjectForm.reset();
    newSubjectForm.classList.add('hidden');

    // Automatically open "Add New Card" for the brand-new empty subject
    switchSubjectTab(newSub.id, 'add');
    initSession();
});

// Initialize Active Subject Session
function initSession() {
    const subject = getCurrentSubject();
    if (!subject) return;

    saveSubjects();
    activeCards = subject.cards.filter(c => c.level < 3);
    currentIndex = 0;

    // Update section titles to reflect active subject
    document.querySelector('#study-section h2').textContent = `${subject.name} — Study Session`;
    document.querySelector('#add-section h2').textContent = `Add Card to ${subject.name}`;
    document.querySelector('#view-section h2').textContent = `${subject.name} — All Cards`;

    renderSidebar();
    updateProgress();
    renderCurrentCard();
    renderAllCardsList();
}

function renderCurrentCard() {
    const subject = getCurrentSubject();
    const cards = subject ? subject.cards : [];
    flashcardEl.classList.remove('flipped');

    // Empty deck edge case
    if (cards.length === 0) {
        qTextEl.textContent = `📭 ${subject.name} Has No Cards Yet`;
        aTextEl.textContent = "Click 'Add New Card' under this subject in the sidebar to create your first flashcard!";
        levelBadgeEl.textContent = "Empty";
        levelBadgeEl.className = "badge level-1";
        cardHintEl.textContent = "No cards available";
        counterEl.textContent = "0 cards";
        studyControlsEl.classList.add('hidden');
        resetControlsEl.classList.add('hidden');
        return;
    }

    // Check if all cards are mastered
    if (activeCards.length === 0) {
        qTextEl.textContent = `🎉 Unstoppable! Every ${subject.name} Card Mastered!`;
        aTextEl.textContent = "You crushed the entire deck. Hit reset below whenever you're ready for another round!";
        levelBadgeEl.textContent = "100% Mastered";
        levelBadgeEl.className = "badge level-3";
        cardHintEl.textContent = "Deck Complete";
        counterEl.textContent = "0 cards remaining";

        // Show Celebration/Reset box instead of rating buttons
        studyControlsEl.classList.add('hidden');
        resetControlsEl.classList.remove('hidden');
        return;
    }

    // Active study state
    studyControlsEl.classList.remove('hidden');
    resetControlsEl.classList.add('hidden');
    cardHintEl.textContent = "Click card or press Spacebar to flip";

    const current = activeCards[currentIndex];
    qTextEl.textContent = current.question;
    aTextEl.textContent = current.answer;
    levelBadgeEl.textContent = `Level ${current.level}`;
    levelBadgeEl.className = `badge level-${current.level}`;
    counterEl.textContent = `Card ${currentIndex + 1} of ${activeCards.length}`;
}

function updateProgress() {
    const subject = getCurrentSubject();
    const cards = subject ? subject.cards : [];

    const lvl1Count = cards.filter(c => c.level === 1).length;
    const lvl2Count = cards.filter(c => c.level === 2).length;
    const lvl3Count = cards.filter(c => c.level >= 3).length;

    const percentage = cards.length ? Math.round((lvl3Count / cards.length) * 100) : 0;

    // Main study progress bar
    scoreEl.textContent = `Mastered: ${percentage}%`;
    progressFillEl.style.width = `${percentage}%`;

    // Sidebar mastery card
    sidebarDeckTitleEl.textContent = `${subject.name} Mastery`;
    sidebarPercentEl.textContent = `${percentage}%`;
    sidebarProgressFillEl.style.width = `${percentage}%`;

    countLvl1El.textContent = lvl1Count;
    countLvl2El.textContent = lvl2Count;
    countLvl3El.textContent = lvl3Count;
}

// Reset All Cards in Current Subject back to Level 1 & Auto-Shuffle (Teammate's feature)
function resetDeckProgress() {
    const subject = getCurrentSubject();
    if (!subject || subject.cards.length === 0) return;
    subject.cards.forEach(card => {
        card.level = 1;
    });
    shuffleCards();
    initSession();
}

document.getElementById('btn-reset-deck').addEventListener('click', resetDeckProgress);
document.getElementById('btn-reset-view').addEventListener('click', resetDeckProgress);
document.getElementById('sidebar-reset-btn').addEventListener('click', resetDeckProgress);

// 3D Card Flip Event Listeners (Click + Spacebar)
flashcardEl.addEventListener('click', () => {
    flashcardEl.classList.toggle('flipped');
});

document.addEventListener('keydown', (e) => {
    const isStudyActive = document.getElementById('study-section').classList.contains('active');
    const isTyping = ['TEXTAREA', 'INPUT', 'SELECT'].includes(document.activeElement.tagName);

    if (e.code === 'Space' && isStudyActive && !isTyping) {
        e.preventDefault();
        flashcardEl.classList.toggle('flipped');
    }
});

// Motivational Toast Helper
let toastTimer = null;

const correctMessages = [
    { icon: "🔥", title: "Spot On!", msg: "Sharp recall! Moving up to Level 2." },
    { icon: "⚡", title: "Nailed It!", msg: "Your memory is locking this in—keep going!" },
    { icon: "🚀", title: "Boom! Correct!", msg: "One step closer to total mastery." }
];

const masteredMessages = [
    { icon: "🌟", title: "Card Mastered!", msg: "Level 3 reached! Removed from your review queue." },
    { icon: "👑", title: "Locked In!", msg: "You own this concept now. Onto the next!" }
];

const encourageMessages = [
    { icon: "💡", title: "Good Catch!", msg: "Struggling is how your brain builds stronger links. You'll get it next round!" },
    { icon: "🧠", title: "Keep Pushing!", msg: "Every miss highlights what to focus on. Take a breath and tackle the next one!" },
    { icon: "🌱", title: "Progress, Not Perfection!", msg: "Reset to Level 1 so you can master it cleanly later." }
];

function showFeedbackToast(type) {
    const toast = document.getElementById('feedback-toast');
    if (!toast) return;

    const iconEl = document.getElementById('toast-icon');
    const titleEl = document.getElementById('toast-title');
    const msgEl = document.getElementById('toast-msg');

    const pool = type === 'mastered'
        ? masteredMessages
        : type === 'correct'
            ? correctMessages
            : encourageMessages;

    const pick = pool[Math.floor(Math.random() * pool.length)];

    iconEl.textContent = pick.icon;
    titleEl.textContent = pick.title;
    msgEl.textContent = pick.msg;

    toast.className = 'feedback-toast';
    toast.classList.add(
        type === 'mastered' ? 'toast-mastered' :
        type === 'correct' ? 'toast-success' : 'toast-encourage'
    );

    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
        toast.classList.add('hidden');
    }, 2600);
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

// Study Rating Buttons
document.getElementById('btn-correct').addEventListener('click', () => {
    if (activeCards.length === 0) return;

    const currentCard = activeCards[currentIndex];
    currentCard.level = Math.min(3, currentCard.level + 1);
    const wasMastered = currentCard.level >= 3;

    saveSubjects();
    showFeedbackToast(wasMastered ? 'mastered' : 'correct');
    nextCard(wasMastered);
});

document.getElementById('btn-wrong').addEventListener('click', () => {
    if (activeCards.length === 0) return;

    const currentCard = activeCards[currentIndex];
    currentCard.level = 1;

    saveSubjects();
    showFeedbackToast('wrong');
    nextCard(false);
});

function nextCard(cardRemoved = false) {
    const subject = getCurrentSubject();
    activeCards = subject.cards.filter(c => c.level < 3);

    if (activeCards.length === 0) {
        currentIndex = 0;
        launchConfetti();
    } else if (!cardRemoved) {
        // Move to the next card in the queue, wrapping around at the end
        currentIndex = (currentIndex + 1) % activeCards.length;
    } else if (currentIndex >= activeCards.length) {
        // If the last card in the list was mastered, wrap back to the first
        currentIndex = 0;
    }

    renderSidebar();
    updateProgress();
    renderCurrentCard();
    renderAllCardsList();
}

// Form Submission (Add Card)
document.getElementById('add-card-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const subject = getCurrentSubject();
    const q = document.getElementById('new-question').value.trim();
    const a = document.getElementById('new-answer').value.trim();
    const l = parseInt(document.getElementById('initial-level').value);

    subject.cards.push({ question: q, answer: a, level: l });
    e.target.reset();
    initSession();

    const feedback = document.getElementById('form-feedback');
    feedback.classList.remove('hidden');
    setTimeout(() => feedback.classList.add('hidden'), 2500);
});

// Delete individual card from All Cards view
window.deleteCard = function(index) {
    const subject = getCurrentSubject();
    subject.cards.splice(index, 1);
    initSession();
};

// View All Cards List Generator
function renderAllCardsList() {
    const subject = getCurrentSubject();
    const cards = subject ? subject.cards : [];
    const grid = document.getElementById('cards-grid');

    if (cards.length === 0) {
        grid.innerHTML = `<p class="subtitle">No flashcards in ${subject.name} yet.</p>`;
        return;
    }

    grid.innerHTML = cards.map((c, idx) => `
        <div class="list-card">
            <div class="list-card-header">
                <strong>Card #${idx + 1}</strong>
                <div class="list-card-actions">
                    <span class="list-badge level-${c.level}">
                        ${c.level >= 3 ? '★ Mastered' : `Level ${c.level}`}
                    </span>
                    <button class="btn-delete-card" onclick="deleteCard(${idx})" title="Delete card">✕</button>
                </div>
            </div>
            <p><strong>Q:</strong> ${c.question}</p>
            <p><strong>A:</strong> ${c.answer}</p>
        </div>
    `).join('');
}

// Shuffle Deck (Fisher-Yates Algorithm — Teammate's helper)
function shuffleCards() {
    const subject = getCurrentSubject();
    if (!subject || subject.cards.length <= 1) return;
    const cards = subject.cards;
    for (let i = cards.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [cards[i], cards[j]] = [cards[j], cards[i]];
    }
}

// Manual Shuffle Button in Study Header (if still present in app.html)
const shuffleBtn = document.getElementById('btn-shuffle');
if (shuffleBtn) {
    shuffleBtn.addEventListener('click', () => {
        shuffleCards();
        initSession();
    });
}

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

// Load saved theme preference (defaults to light mode)
const savedTheme = localStorage.getItem(THEME_KEY) || 'light';
applyTheme(savedTheme);

if (themeToggleBtn) {
    themeToggleBtn.addEventListener('click', () => {
        const nextTheme = document.body.classList.contains('dark-mode') ? 'light' : 'dark';
        localStorage.setItem(THEME_KEY, nextTheme);
        applyTheme(nextTheme);
    });
}

// Run Application (auto-shuffle once when starting a new session before any cards are viewed)
shuffleCards();
initSession();
