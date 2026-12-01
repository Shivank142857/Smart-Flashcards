// Wipe out any old stored questions from previous versions
localStorage.removeItem('flashcards');

const STORAGE_KEY = 'flashcards_deck_v2';

const defaultCards = [
    {
        question: "Which planet in our solar system has the most moons?",
        answer: "Saturn (with over 140 confirmed moons).",
        level: 1
    },
    {
        question: "What does HTTP stand for in web technology?",
        answer: "HyperText Transfer Protocol.",
        level: 1
    },
    {
        question: "Which element has the chemical symbol 'Au'?",
        answer: "Gold (from the Latin word 'Aurum').",
        level: 1
    },
    {
        question: "What is the fastest land animal on Earth?",
        answer: "The Cheetah, capable of reaching speeds up to 70 mph (112 km/h).",
        level: 1
    },
    {
        question: "In which year did the World Wide Web become publicly available?",
        answer: "1991 (created by Tim Berners-Lee at CERN).",
        level: 1
    }
];

// App State Management
let cards = JSON.parse(localStorage.getItem(STORAGE_KEY)) || [...defaultCards];
let activeCards = [];
let currentIndex = 0;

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

// Sidebar Stats & Badges
const navBadgeDueEl = document.getElementById('nav-badge-due');
const navBadgeTotalEl = document.getElementById('nav-badge-total');
const sidebarPercentEl = document.getElementById('sidebar-percent');
const sidebarProgressFillEl = document.getElementById('sidebar-progress-fill');
const countLvl1El = document.getElementById('count-lvl1');
const countLvl2El = document.getElementById('count-lvl2');
const countLvl3El = document.getElementById('count-lvl3');

// Initialize App
function initSession() {
    saveCards();
    activeCards = cards.filter(c => c.level < 3);
    currentIndex = 0;

    updateProgress();
    renderCurrentCard();
    renderAllCardsList();
}

function saveCards() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(cards));
}

function renderCurrentCard() {
    flashcardEl.classList.remove('flipped');

    // Empty deck edge case
    if (cards.length === 0) {
        qTextEl.textContent = "📭 Your Deck is Empty";
        aTextEl.textContent = "Switch to 'Add New Card' in the sidebar to create your first flashcard!";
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
        qTextEl.textContent = "🎉 All Cards Mastered!";
        aTextEl.textContent = "Every card in this deck has reached Level 3. Reset below to practice again!";
        levelBadgeEl.textContent = "100% Mastered";
        levelBadgeEl.className = "badge level-3";
        cardHintEl.textContent = "Deck Complete";
        counterEl.textContent = "0 cards remaining";

        // Show Reset button instead of rating buttons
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
    const lvl1Count = cards.filter(c => c.level === 1).length;
    const lvl2Count = cards.filter(c => c.level === 2).length;
    const lvl3Count = cards.filter(c => c.level >= 3).length;
    const dueCount = lvl1Count + lvl2Count;

    const percentage = cards.length ? Math.round((lvl3Count / cards.length) * 100) : 0;

    // Main study progress bar
    scoreEl.textContent = `Mastered: ${percentage}%`;
    progressFillEl.style.width = `${percentage}%`;

    // Sidebar badges & mastery card
    navBadgeDueEl.textContent = dueCount;
    navBadgeTotalEl.textContent = cards.length;
    sidebarPercentEl.textContent = `${percentage}%`;
    sidebarProgressFillEl.style.width = `${percentage}%`;

    countLvl1El.textContent = lvl1Count;
    countLvl2El.textContent = lvl2Count;
    countLvl3El.textContent = lvl3Count;
}

// Reset All Cards back to Level 1
function resetDeckProgress() {
    if (cards.length === 0) return;
    cards.forEach(card => {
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

// Study Rating Buttons
// Study Rating Buttons
document.getElementById('btn-correct').addEventListener('click', () => {
    if (activeCards.length === 0) return;

    const currentCard = activeCards[currentIndex];
    currentCard.level = Math.min(3, currentCard.level + 1);
    const wasMastered = currentCard.level >= 3;

    saveCards();
    nextCard(wasMastered);
});

document.getElementById('btn-wrong').addEventListener('click', () => {
    if (activeCards.length === 0) return;

    const currentCard = activeCards[currentIndex];
    currentCard.level = 1;

    saveCards();
    nextCard(false);
});

function nextCard(cardRemoved = false) {
    activeCards = cards.filter(c => c.level < 3);

    if (activeCards.length === 0) {
        currentIndex = 0;
    } else if (!cardRemoved) {
        // Move to the next card in the queue, wrapping around at the end
        currentIndex = (currentIndex + 1) % activeCards.length;
    } else if (currentIndex >= activeCards.length) {
        // If the last card in the list was mastered, wrap back to the first
        currentIndex = 0;
    }

    updateProgress();
    renderCurrentCard();
    renderAllCardsList();
}
// Form Submission (Add Card)
document.getElementById('add-card-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const q = document.getElementById('new-question').value.trim();
    const a = document.getElementById('new-answer').value.trim();
    const l = parseInt(document.getElementById('initial-level').value);

    cards.push({ question: q, answer: a, level: l });
    e.target.reset();
    initSession();

    const feedback = document.getElementById('form-feedback');
    feedback.classList.remove('hidden');
    setTimeout(() => feedback.classList.add('hidden'), 2500);
});

// Delete individual card from All Cards view
window.deleteCard = function(index) {
    cards.splice(index, 1);
    initSession();
};

// View All Cards List Generator
function renderAllCardsList() {
    const grid = document.getElementById('cards-grid');
    if (cards.length === 0) {
        grid.innerHTML = `<p class="subtitle">No flashcards in the deck yet.</p>`;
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

// Sidebar Tab Switching Mechanics
document.querySelectorAll('.nav-btn').forEach(btn => {
    btn.addEventListener('click', () => {
        document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
        document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));

        btn.classList.add('active');
        const tabId = btn.id.replace('tab-', '') + '-section';
        document.getElementById(tabId).classList.add('active');
    });
});

// Shuffle Deck (Fisher-Yates Algorithm)
function shuffleCards() {
    for (let i = cards.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [cards[i], cards[j]] = [cards[j], cards[i]];
    }
}

// Run Application (auto-shuffle once when starting a new session before any cards are viewed)
shuffleCards();
initSession();

// Run Application
initSession();