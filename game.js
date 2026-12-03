// =====================================================================
// Pokemon AI Adventure - game flow
// New game setup, story & dialogue, exploration, encounters, battles,
// items, Pokedex and saves. Rules: game/battle.js + game/pokemon.js.
// Rendering: scene/*.js.
// =====================================================================
const GD = window.GameData;
const M = window.Mon;
const BE = window.BattleEngine;
const SAVE_KEY = 'pokemonSave';
const SAVE_VERSION = 3;
const MAX_TEAM = 6;
const AURA = '#b06aff';

// Trainer sprites come from a host without CORS, so give the scene their measured bounds
for (const [key, bounds] of Object.entries(GD.SPRITE_BOUNDS)) Scene.registerSprite(GD.SPRITE(key), bounds);

// Wandering trainers (prize money = base payout x level of their last Pokemon, as in the games)
const TRAINER_CLASSES = [
    { cls: 'Youngster', sprite: 'youngster', pay: 16, names: ['Joey', 'Ben', 'Calvin', 'Timmy'] },
    { cls: 'Lass', sprite: 'lass', pay: 16, names: ['Ali', 'Haley', 'Robin', 'Dana'] },
    { cls: 'Bug Catcher', sprite: 'bugcatcher', pay: 16, names: ['Rick', 'Doug', 'Sammy', 'Wade'], bounds: { x0: 12, y0: 4, x1: 65, y1: 74 } },
    { cls: 'Hiker', sprite: 'hiker', pay: 36, names: ['Marcos', 'Jeremy', 'Lenny', 'Clark'] },
    { cls: 'Fisherman', sprite: 'fisherman', pay: 36, names: ['Ned', 'Elliot', 'Barny', 'Wilton'] },
    { cls: 'Bird Keeper', sprite: 'birdkeeper', pay: 24, names: ['Perry', 'Robert', 'Donald', 'Carter'] },
    { cls: 'Black Belt', sprite: 'blackbelt', pay: 24, names: ['Koichi', 'Mike', 'Hideki', 'Aaron'] },
    { cls: 'Beauty', sprite: 'beauty', pay: 56, names: ['Bridget', 'Tamia', 'Lori', 'Olivia'], bounds: { x0: 20, y0: 4, x1: 62, y1: 77 } },
    { cls: 'Gentleman', sprite: 'gentleman', pay: 72, names: ['Arthur', 'Thomas', 'Brooks', 'Lamar'], bounds: { x0: 21, y0: 6, x1: 57, y1: 79 } }
];
TRAINER_CLASSES.forEach(t => { if (t.bounds) Scene.registerSprite(GD.SPRITE(t.sprite), t.bounds); });
// Blackout penalty base by story progress (like badge count in the games)
const BLACKOUT_BASE = [8, 16, 24, 36, 48, 64, 80, 100, 120];

function freshState() {
    return {
        version: SAVE_VERSION,
        player: { name: 'Ash', char: 'red', level: 1, exp: 0, expToNextLevel: 100, money: 3000, sprite: GD.SPRITE('red') },
        team: [],
        box: [],
        inventory: Object.fromEntries(Object.keys(GD.ITEMS).map(k => [k, 0])),
        location: 'meadow',
        unlocked: ['meadow'],
        story: { chapter: 0, progress: {}, introSeen: {}, bossReady: false, complete: false, shards: 0, lens: false, starter: null, partnerUid: null, bonds: {} },
        stats: { battles: 0, wins: 0, caught: 0, areas: ['meadow'], evolutions: 0, trainers: 0 },
        dex: { seen: [], caught: [] },
        currentWildPokemon: null
    };
}

// Game State (saved) + the current battle (runtime only)
const gameState = freshState();
let battle = null;
const pendingEvolutions = [];
const pendingBonds = [];

// DOM Elements
const $ = id => document.getElementById(id);
const elements = {
    playerName: $('player-name'),
    playerLevel: $('player-level'),
    playerExp: $('player-exp'),
    playerMoney: $('player-money'),
    storyText: $('story-text'),
    aiThinking: $('ai-thinking'),
    aiChatDisplay: $('ai-chat-display'),
    aiChatThinking: $('ai-chat-thinking'),
    playerInput: $('player-input'),
    startMenu: $('start-menu-overlay'),
    controlPad: document.querySelector('.control-pad'),
    battleControls: $('battle-controls'),
    settingsModal: $('settings-modal'),
    apiKeyInput: $('api-key-input'),
    landingPage: $('landing-page'),
    gameContainer: $('game-container'),
    transitionFlash: $('transition-flash'),
    expFill: $('player-exp-fill'),
    autoIndicator: $('auto-indicator'),
    autoPlayBtn: $('auto-play-btn'),
    saveInfo: $('save-info'),
    modalBackdrop: $('modal-backdrop'),
    infoModal: $('info-modal'),
    infoTitle: $('info-modal-title'),
    infoChip: $('info-modal-chip'),
    infoBody: $('info-modal-body'),
    infoActions: document.querySelector('#info-modal .modal-actions'),
    objectiveBar: $('objective-bar'),
    toast: $('battle-toast'),
    chapterCard: $('chapter-card'),
    dialogue: $('dialogue'),
    dialogueName: $('dialogue-name'),
    dialogueText: $('dialogue-text'),
    dialogueChoices: $('dialogue-choices'),
    titleMenu: $('title-menu'),
    startBtn: $('start-game-btn'),
    newGame: $('newgame')
};

// =====================================================================
// Small helpers
// =====================================================================
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const rint = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
const clampN = (v, a, b) => Math.max(a, Math.min(b, v));
const areaName = id => (SK.BIOMES[id] ? SK.BIOMES[id].name : id);
const pickOne = arr => arr[Math.floor(Math.random() * arr.length)];

function escapeHtml(text) {
    return String(text).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

const typeChips = types => types.map(t => `<span class="type-chip" style="background:${SK.TYPE_COLORS[t] || '#a8a878'}">${t}</span>`).join('');
const hpColor = pct => (pct > 0.5 ? '#3cb55a' : pct > 0.2 ? '#f0c020' : '#e0352b');
const STATUS_LABEL = { par: 'PAR', slp: 'SLP', psn: 'PSN', tox: 'PSN', brn: 'BRN', frz: 'FRZ' };

function markSeen(id) { if (!gameState.dex.seen.includes(id)) gameState.dex.seen.push(id); }
function markCaught(id) { markSeen(id); if (!gameState.dex.caught.includes(id)) gameState.dex.caught.push(id); }

function partner() {
    const uid = gameState.story.partnerUid;
    return gameState.team.find(m => m.uid === uid) || gameState.box.find(m => m.uid === uid) || gameState.team[0] || null;
}
const isPartner = mon => mon && mon.uid === gameState.story.partnerUid;

// =====================================================================
// Title screen -> new game / continue -> game
// =====================================================================
let gameStarted = false;
let titleStage = 'press';
let resolveTeamReady;
const teamReady = new Promise(resolve => { resolveTeamReady = resolve; });
let hasSave = false;

// PRESS START: continue a save, or set up a new game
function startGameTransition() {
    if (gameStarted || titleStage !== 'press') return;
    if (hasSave) {
        titleStage = 'menu';
        elements.startBtn.hidden = true;
        elements.titleMenu.hidden = false;
        elements.titleMenu.querySelector('button').focus();
    } else {
        openNewGame();
    }
}

function continueGame() {
    titleStage = 'done';
    enterGame();
}

function newGameFromTitle() {
    if (hasSave && !confirm('Start a new adventure? Your saved progress will be erased.')) return;
    openNewGame();
}

function enterGame() {
    if (gameStarted) return;
    gameStarted = true;
    const landing = elements.landingPage;
    landing.classList.add('closing');
    setTimeout(() => {
        landing.classList.add('closed');
        elements.gameContainer.classList.add('active');
        if (window.SK && SK.Title) SK.Title.stop();
    }, 400);
    setTimeout(() => {
        elements.transitionFlash.classList.add('active');
        setTimeout(() => elements.transitionFlash.classList.remove('active'), 500);
        landing.classList.add('opening');
        document.body.style.overflowY = 'auto';
    }, 850);
    // Remove the welcome screen entirely so its overlay never sits on the game
    setTimeout(async () => {
        landing.classList.add('done');
        Scene.showBanner();
        await teamReady;
        runAction(playChapterIntro);
    }, 1500);
}

// ---------------------------------------------------------------- new game setup
const setup = { char: 0, starter: null, name: null };

function openNewGame() {
    titleStage = 'setup';
    elements.titleMenu.hidden = true;
    elements.startBtn.hidden = true;
    document.querySelector('.landing-content').classList.add('setup-open');
    elements.newGame.hidden = false;
    renderCharacterStep();
}

function renderCharacterStep() {
    const ch = GD.CHARACTERS[setup.char];
    elements.newGame.innerHTML = `
        <div class="setup-card">
            <div class="setup-step">STEP 1 / 2</div>
            <h2>Choose your trainer</h2>
            <div class="char-grid">${GD.CHARACTERS.map((c, i) => `
                <button class="char-option ${i === setup.char ? 'selected' : ''}" onclick="pickCharacter(${i})">
                    <img src="${GD.SPRITE(c.sprite)}" alt="${escapeHtml(c.title)}">
                    <span>${escapeHtml(c.title)}</span>
                </button>`).join('')}</div>
            <p class="setup-bio">${escapeHtml(ch.bio)}</p>
            <label class="field-label" for="trainer-name">YOUR NAME</label>
            <input id="trainer-name" class="field-input" maxlength="10" value="${escapeHtml(setup.name || ch.name)}" autocomplete="off">
            <div class="setup-actions">
                <button onclick="cancelNewGame()">BACK</button>
                <button class="primary" onclick="toStarterStep()">NEXT ▶</button>
            </div>
        </div>`;
}

function pickCharacter(i) {
    const typed = $('trainer-name').value.trim();
    const prevDefault = GD.CHARACTERS[setup.char].name;
    setup.char = i;
    setup.name = typed && typed !== prevDefault ? typed : null;
    renderCharacterStep();
}

function cancelNewGame() {
    elements.newGame.hidden = true;
    document.querySelector('.landing-content').classList.remove('setup-open');
    titleStage = 'press';
    elements.startBtn.hidden = false;
}

function toStarterStep() {
    const name = $('trainer-name').value.trim().replace(/[<>]/g, '');
    setup.name = name || GD.CHARACTERS[setup.char].name;
    renderStarterStep();
}

function statBars(id) {
    const sp = M.species(id);
    const labels = ['HP', 'ATK', 'DEF', 'SPA', 'SPD', 'SPE'];
    return `<div class="stat-bars">${sp.base.map((v, i) => `<span>${labels[i]}</span><i style="--w:${Math.min(100, v / 1.3)}%"></i><b>${v}</b>`).join('')}</div>`;
}

function renderStarterStep() {
    const sel = setup.starter;
    elements.newGame.innerHTML = `
        <div class="setup-card wide">
            <div class="setup-step">STEP 2 / 2</div>
            <h2>Choose your partner Pokemon</h2>
            <div class="starter-grid">${GD.STARTERS.map(st => {
                const sp = M.species(st.id);
                return `<button class="starter-option ${sel === st.id ? 'selected' : ''}" onclick="pickStarter(${st.id})">
                    <img src="${M.spriteUrl(st.id)}" alt="${escapeHtml(sp.name)}">
                    <strong>${escapeHtml(sp.name)}</strong>
                    <span class="chips">${typeChips(sp.types)}</span>
                    <small>${escapeHtml(sp.genus)}</small>
                </button>`;
            }).join('')}</div>
            ${sel ? `<div class="starter-detail">
                <p>${escapeHtml(GD.STARTERS.find(s => s.id === sel).blurb)}</p>
                ${statBars(sel)}
                <label class="field-label" for="starter-nick">NICKNAME (OPTIONAL)</label>
                <input id="starter-nick" class="field-input" maxlength="12" placeholder="${escapeHtml(M.species(sel).name)}" autocomplete="off">
            </div>` : '<p class="setup-bio">Pick the Pokemon who will travel with you.</p>'}
            <div class="setup-actions">
                <button onclick="renderCharacterStep()">◀ BACK</button>
                <button class="primary" onclick="confirmNewGame()" ${sel ? '' : 'disabled'}>START ADVENTURE</button>
            </div>
        </div>`;
}

function pickStarter(id) {
    const nick = $('starter-nick') ? $('starter-nick').value : '';
    setup.starter = id;
    renderStarterStep();
    if (nick && $('starter-nick')) $('starter-nick').value = nick;
}

function confirmNewGame() {
    if (!setup.starter) return;
    const nick = ($('starter-nick') && $('starter-nick').value.trim().replace(/[<>]/g, '')) || null;
    localStorage.removeItem(SAVE_KEY);
    const fresh = freshState();
    Object.keys(gameState).forEach(k => delete gameState[k]);
    Object.assign(gameState, fresh);
    const ch = GD.CHARACTERS[setup.char];
    gameState.player.name = setup.name;
    gameState.player.char = ch.sprite;
    gameState.player.sprite = GD.SPRITE(ch.sprite);
    Object.assign(gameState.inventory, { pokeballs: 5, potions: 3 });
    const mon = M.create(setup.starter, 5, { owned: true, nickname: nick });
    gameState.team = [mon];
    gameState.story.starter = setup.starter;
    gameState.story.partnerUid = mon.uid;
    markCaught(setup.starter);
    if (Scene.biome().id !== 'meadow') Scene.setBiome('meadow', false);
    updateUI();
    logStory(`${gameState.player.name} and ${mon.name} set off on their adventure!`);
    elements.newGame.hidden = true;
    titleStage = 'done';
    enterGame();
}

document.addEventListener('keydown', (event) => {
    const typing = event.target && (event.target.tagName === 'INPUT' || event.target.tagName === 'TEXTAREA');
    if (!gameStarted && titleStage === 'press' && !typing && (event.key === 'Enter' || event.key === ' ')) {
        event.preventDefault();
        startGameTransition();
    } else if (Dialogue.isOpen() && !typing && (event.key === 'Enter' || event.key === ' ')) {
        event.preventDefault();
        Dialogue.advance();
    } else if (event.key === 'Escape') {
        if (elements.startMenu.style.display !== 'none') toggleStartMenu();
        if (!promptOpen) closeAllModals();
    }
});

// =====================================================================
// Menus & modals
// =====================================================================
function toggleStartMenu() {
    elements.startMenu.style.display = elements.startMenu.style.display === 'none' ? 'flex' : 'none';
}

function menuDo(fn) {
    elements.startMenu.style.display = 'none';
    fn();
}

function showModal(el) {
    document.querySelectorAll('.modal-window').forEach(m => { m.style.display = 'none'; });
    el.style.display = 'flex';
    elements.modalBackdrop.hidden = false;
}

function hideModal(el) {
    el.style.display = 'none';
    if (![...document.querySelectorAll('.modal-window')].some(m => m.style.display !== 'none')) {
        elements.modalBackdrop.hidden = true;
    }
}

function closeAllModals() {
    if (promptOpen) return;
    document.querySelectorAll('.modal-window').forEach(m => { m.style.display = 'none'; });
    elements.modalBackdrop.hidden = true;
}

function openInfoModal(title, html, chip) {
    elements.infoTitle.textContent = title;
    elements.infoBody.innerHTML = html;
    elements.infoChip.hidden = !chip;
    elements.infoChip.textContent = chip || '';
    elements.infoActions.hidden = false;
    showModal(elements.infoModal);
}

function closeInfoModal() {
    if (promptOpen) return;
    hideModal(elements.infoModal);
}

// A modal that waits for one choice (move learning, switching, item targets)
let promptOpen = false;
function promptChoice(title, html, chip) {
    return new Promise(resolve => {
        openInfoModal(title, html, chip);
        promptOpen = true;
        elements.infoActions.hidden = true;
        window.__choose = value => {
            promptOpen = false;
            window.__choose = null;
            elements.infoActions.hidden = false;
            hideModal(elements.infoModal);
            resolve(value);
        };
    });
}
function choose(value) { if (window.__choose) window.__choose(value); }

// Professor Chat: open, collapsed (header only) or off (hidden; re-enable from the menu)
const CHAT_KEY = 'ui.chat';
function chatState() {
    return localStorage.getItem(CHAT_KEY) || (window.innerWidth <= 600 ? 'collapsed' : 'open');
}

function applyChatState(state) {
    document.body.classList.toggle('chat-collapsed', state === 'collapsed');
    document.body.classList.toggle('chat-off', state === 'off');
    const btn = $('chat-collapse-btn');
    if (btn) {
        btn.setAttribute('aria-expanded', String(state === 'open'));
        btn.setAttribute('aria-label', state === 'open' ? 'Collapse Professor Chat' : 'Expand Professor Chat');
    }
    const menuBtn = $('chat-toggle-btn');
    if (menuBtn) menuBtn.querySelector('.lbl').textContent = `AI Chat: ${state === 'off' ? 'Off' : 'On'}`;
    if (window.Scene) Scene.resize();
}

function setChatState(state) {
    localStorage.setItem(CHAT_KEY, state);
    applyChatState(state);
}

function toggleChat() {
    setChatState(chatState() === 'open' ? 'collapsed' : 'open');
    if (chatState() === 'open') elements.aiChatDisplay.scrollTop = elements.aiChatDisplay.scrollHeight;
}

function toggleChatEnabled() {
    const next = chatState() === 'off' ? 'open' : 'off';
    setChatState(next);
    toast(next === 'off' ? 'Professor Chat hidden. Turn it back on from the MENU.' : 'Professor Chat is back!');
}
applyChatState(chatState());

function openSettings() {
    showModal(elements.settingsModal);
    const key = localStorage.getItem('gemini_api_key');
    if (key) elements.apiKeyInput.value = key;
}

function closeSettings() {
    hideModal(elements.settingsModal);
}

function saveSettings() {
    const key = elements.apiKeyInput.value.trim();
    if (key) {
        localStorage.setItem('gemini_api_key', key);
        logStory("API Key Saved! AI is now online.");
    } else {
        localStorage.removeItem('gemini_api_key');
        logStory("API Key Removed. Using offline AI.");
    }
    closeSettings();
}

// =====================================================================
// Dialogue (story scenes with your character, your partner and choices)
// =====================================================================
const Dialogue = (() => {
    let resolveLine = null, typer = null, full = '', lineId = 0;
    let pickFn = null;

    function finishTyping() {
        clearInterval(typer);
        typer = null;
        elements.dialogueText.textContent = full;
        elements.dialogue.classList.add('ready');
    }

    function advance() {
        if (!elements.dialogueChoices.hidden) return;
        if (typer) { finishTyping(); return; }
        if (resolveLine) {
            const r = resolveLine;
            resolveLine = null;
            r();
        }
    }

    function rivalName() {
        const ch = currentChapter() || GD.STORY[GD.STORY.length - 1];
        const entry = ch.boss.team.find(t => t[0] === 'RIVAL') || GD.STORY[0].boss.team[0];
        return M.species(GD.rivalSpecies(gameState.story.starter || 25, entry[1])).name;
    }

    function fill(text) {
        const p = partner();
        return text
            .replace(/\{name\}/g, gameState.player.name)
            .replace(/\{partner\}/g, p ? p.name : 'your partner')
            .replace(/\{cry\}/g, p ? GD.cry(p.id, M.species(p.id).name) : '...')
            .replace(/\{rivalmon\}/g, rivalName());
    }

    function speaker(key) {
        if (key === 'PLAYER') return { name: gameState.player.name.toUpperCase(), cls: 'player' };
        if (key === 'PARTNER') { const p = partner(); return { name: p ? p.name.toUpperCase() : '', cls: 'partner' }; }
        const who = GD.PEOPLE[key] || { name: key };
        return { name: who.name || '', cls: who.name ? '' : 'system' };
    }

    function line(key, text) {
        const who = speaker(key);
        full = fill(text);
        elements.dialogueName.textContent = who.name;
        elements.dialogueName.hidden = !who.name;
        elements.dialogue.className = `dialogue-box ${who.cls}`;
        elements.dialogueText.textContent = '';
        elements.dialogueChoices.hidden = true;
        elements.dialogue.hidden = false;
        logStory((who.name ? who.name + ': ' : '') + full);
        const id = ++lineId;
        return new Promise(resolve => {
            let i = 0;
            typer = setInterval(() => {
                i += 2;
                elements.dialogueText.textContent = full.slice(0, i);
                if (i >= full.length) finishTyping();
            }, 26);
            resolveLine = resolve;
            if (autoPlay) setTimeout(() => { if (id === lineId) { finishTyping(); advance(); } }, 1500);
        });
    }

    // A question with answer buttons; resolves to the chosen index
    function ask(prompt, options) {
        finishTyping();
        ++lineId;
        full = fill(prompt);
        elements.dialogueName.hidden = true;
        elements.dialogue.className = 'dialogue-box system ready';
        elements.dialogueText.textContent = full;
        elements.dialogue.hidden = false;
        elements.dialogueChoices.innerHTML = options.map((o, i) => `<button onclick="Dialogue.pick(${i})">${escapeHtml(fill(o))}</button>`).join('');
        elements.dialogueChoices.hidden = false;
        return new Promise(resolve => {
            pickFn = i => {
                elements.dialogueChoices.hidden = true;
                pickFn = null;
                logStory(`> ${fill(options[i])}`);
                resolve(i);
            };
            if (autoPlay) setTimeout(() => pickFn && pickFn(0), 1200);
        });
    }

    async function show(lines, ctx = {}) {
        for (const ln of lines) {
            if (ln[0] === 'MOMENT') {
                const st = gameState.story.starter;
                const text = ctx.moments && (ctx.moments[st] || ctx.moments[25]);
                if (text) await line('PARTNER', text);
            } else if (ln[0] === 'CHOICE') {
                const c = await ask(ln[1], ln[2].map(o => o[0]));
                await show(ln[2][c][1], ctx);
            } else {
                await line(ln[0], ln[1]);
            }
        }
        elements.dialogue.hidden = true;
    }

    elements.dialogue.addEventListener('click', advance);
    return { show, ask, advance, isOpen: () => !elements.dialogue.hidden, pick: i => pickFn && pickFn(i) };
})();

// =====================================================================
// Initialization
// =====================================================================
window.onload = async function() {
    hasSave = loadGame(true);
    if (hasSave && elements.saveInfo) {
        const p = gameState.player;
        const ch = gameState.story.complete ? 'CHAMPION' : `CH ${gameState.story.chapter + 1}`;
        const lead = gameState.team[0];
        elements.saveInfo.innerHTML = `SAVE FOUND &middot; <b>${escapeHtml(p.name).toUpperCase()}</b> &middot; ${ch}${lead ? ` &middot; ${escapeHtml(lead.name)} Lv${lead.level}` : ''}`;
        elements.saveInfo.hidden = false;
    }

    // The scene sizes its canvas to the display box and renders every frame
    Scene.init({ getState: () => gameState, biome: gameState.location || 'meadow' });
    Scene.start();
    updateUI();
    resolveTeamReady();
};

function resizeGame() {
    Scene.resize();
}

// Run one scene-driven action at a time; action buttons are locked meanwhile.
let actionRunning = false;
async function runAction(fn) {
    if (actionRunning || Scene.isBusy()) return;
    actionRunning = true;
    const controls = document.querySelector('.game-controls');
    if (controls) controls.classList.add('busy');
    try {
        await fn();
    } catch (err) {
        console.error(err);
    } finally {
        actionRunning = false;
        if (controls) controls.classList.remove('busy');
        updateUI();
        if (battle) renderBattleMenu('main');
    }
}

const active = () => gameState.team[0];
const healthy = () => gameState.team.filter(m => m.hp > 0);

function ensureHealthyLead() {
    const i = gameState.team.findIndex(m => m.hp > 0);
    if (i > 0) [gameState.team[0], gameState.team[i]] = [gameState.team[i], gameState.team[0]];
    return i >= 0;
}

// Pokemon Center: HP, PP and status restored
function healAll() {
    gameState.team.forEach(m => {
        m.hp = m.maxHp;
        m.status = null;
        m.sleepTurns = 0;
        m.moves.forEach(s => { s.pp = s.maxPp; });
    });
}

// =====================================================================
// UI
// =====================================================================
function updateUI() {
    const p = gameState.player;
    elements.playerName.textContent = p.name;
    elements.playerLevel.textContent = p.level;
    elements.playerExp.textContent = `${p.exp}/${p.expToNextLevel}`;
    if (elements.expFill) elements.expFill.style.width = `${Math.min(100, (p.exp / p.expToNextLevel) * 100)}%`;
    if (elements.playerMoney) elements.playerMoney.textContent = p.money;
    gameState.team.forEach(m => M.sync(m));
    renderObjectives();
}

function logStory(text) {
    const p = document.createElement('div');
    p.className = 'log-entry';
    p.textContent = text;
    elements.storyText.prepend(p);
    elements.storyText.scrollTop = 0;
    if (elements.storyText.children.length > 60) elements.storyText.lastChild.remove();
}

// Short message shown in the scene (and kept in the log)
function toast(text) {
    const el = elements.toast;
    el.textContent = text;
    el.classList.remove('show');
    void el.offsetWidth;
    el.classList.add('show');
    logStory(text);
}

function chapterCard(title, sub) {
    $('location-banner').classList.remove('show'); // don't stack the area banner under the card
    const el = elements.chapterCard;
    el.innerHTML = `<small>${escapeHtml(sub)}</small><span>${escapeHtml(title)}</span>`;
    el.classList.remove('show');
    void el.offsetWidth;
    el.classList.add('show');
}

function setControlsMode(mode) {
    if (mode === 'battle') {
        elements.controlPad.style.display = 'none';
        elements.battleControls.style.display = 'grid';
        renderBattleMenu('main');
    } else {
        elements.battleControls.style.display = 'none';
        elements.controlPad.style.display = 'flex';
    }
}

// =====================================================================
// Story
// =====================================================================
const currentChapter = () => (gameState.story.complete ? null : GD.STORY[gameState.story.chapter] || null);
const objectiveCount = i => gameState.story.progress[i] || 0;

function renderObjectives() {
    const el = elements.objectiveBar;
    if (!el) return;
    const ch = currentChapter();
    if (!ch) {
        el.innerHTML = '<div class="obj-title">★ CHAMPION OF THE PRISM</div><ul><li>Free play: every area is open. Rare Pokemon appear more often!</li></ul>';
        return;
    }
    const st = gameState.story;
    const items = [];
    if (gameState.location !== ch.area) items.push(`<li class="travel">🗺️ Travel to ${escapeHtml(areaName(ch.area))} (MAP)</li>`);
    ch.objectives.forEach((o, i) => {
        const cur = Math.min(o.count, objectiveCount(i));
        items.push(`<li class="${cur >= o.count ? 'done' : ''}"><span>${cur >= o.count ? '✔' : '▸'} ${escapeHtml(o.label)}</span><b>${cur}/${o.count}</b></li>`);
    });
    if (st.bossReady) items.push(`<li class="boss"><span>⚠ ${escapeHtml(bossLabel(ch))} awaits. EXPLORE!</span></li>`);
    el.innerHTML = `<div class="obj-title">CH ${st.chapter + 1} · ${escapeHtml(ch.title.toUpperCase())}</div><ul>${items.join('')}</ul>`;
}

function bossLabel(ch) {
    const b = ch.boss;
    return b.kind === 'guardian' ? b.title : GD.PEOPLE[b.who].name;
}

// Count progress for the current chapter (only in its own area)
function storyEvent(type, info = {}) {
    const st = gameState.story;
    const ch = currentChapter();
    if (!ch || st.bossReady || gameState.location !== ch.area) return;
    ch.objectives.forEach((o, i) => {
        if (o.type !== type) return;
        if (type === 'catch' && o.types && !(info.mon && info.mon.types.some(t => o.types.includes(t)))) return;
        const cur = objectiveCount(i);
        if (cur >= o.count) return;
        st.progress[i] = cur + 1;
        if (cur + 1 >= o.count) toast(`Objective complete: ${o.label}!`);
    });
    if (ch.objectives.every((o, i) => objectiveCount(i) >= o.count)) {
        st.bossReady = true;
        logStory(`All objectives done! ${bossLabel(ch)} is waiting. Keep exploring...`);
    }
    renderObjectives();
}

async function playChapterIntro() {
    const st = gameState.story;
    const ch = currentChapter();
    if (!ch || st.introSeen[st.chapter] || gameState.location !== ch.area) return;
    st.introSeen[st.chapter] = true;
    chapterCard(ch.title, `CHAPTER ${st.chapter + 1}`);
    await wait(1600);
    const who = GD.PEOPLE[ch.npc];
    const url = who && who.sprite ? GD.SPRITE(who.sprite) : null;
    if (url) await Scene.npcEnter(url);
    await Dialogue.show(ch.intro, ch);
    if (url) await Scene.npcLeave();
    renderObjectives();
    saveGame(true);
}

function unlockArea(id) {
    if (!gameState.unlocked.includes(id)) gameState.unlocked.push(id);
}

async function completeChapter() {
    const st = gameState.story;
    const ch = GD.STORY[st.chapter];
    const boss = ch.boss;
    const speaker = boss.kind === 'trainer' ? GD.PEOPLE[boss.who] : GD.PEOPLE[ch.npc];
    const url = speaker && speaker.sprite ? GD.SPRITE(speaker.sprite) : null;
    if (url) await Scene.npcEnter(url);
    await Dialogue.show(boss.win, ch);
    if (url) await Scene.npcLeave();
    if (ch.reward.item) st.lens = true;
    if (ch.reward.shard) st.shards = ch.reward.shard;

    st.chapter++;
    st.progress = {};
    st.bossReady = false;
    const next = GD.STORY[st.chapter];
    if (next) {
        unlockArea(next.area);
        chapterCard(`${areaName(next.area)} unlocked`, 'NEW AREA');
        toast(`New area unlocked: ${areaName(next.area)}! Open the MAP to travel.`);
    } else {
        st.complete = true;
        GD.AREA_ORDER.forEach(unlockArea);
        chapterCard('The Prism is restored', 'THE END... FOR NOW');
        toast('You restored the Prism! Every area is open for free play.');
    }
    renderObjectives();
    saveGame(true);
}

// Short partner scenes (anime-style), played back in the field
function queueBond(key, again) {
    const done = gameState.story.bonds;
    if ((done[key] && !again) || !GD.BOND[key]) return;
    done[key] = true;
    if (!pendingBonds.includes(key)) pendingBonds.push(key);
}

async function playBonds() {
    while (pendingBonds.length) {
        const key = pendingBonds.shift();
        await Dialogue.show(GD.BOND[key]);
    }
}

// =====================================================================
// Exploration
// =====================================================================
function enhancedExploreArea() {
    if (battle) return;
    runAction(async () => {
        const st = gameState.story;
        const ch = currentChapter();
        const here = ch && gameState.location === ch.area;
        if (here && !st.introSeen[st.chapter]) { await playChapterIntro(); return; }

        logStory(`Exploring ${Scene.biome().name}...`);
        await Scene.walk(rint(9, 13) / 10);
        // walking together builds friendship
        gameState.team.forEach(m => { if (Math.random() < 0.5) M.addFriendship(m, 1); });

        if (!ensureHealthyLead()) {
            toast("Your Pokemon are too tired to fight. Visit the Pokemon Center (MENU)!");
            return;
        }
        if (here && st.bossReady) { await startBossBattle(); return; }

        const r = Math.random();
        if (r < 0.48) await startWildBattle();
        else if (r < 0.6 && gameState.stats.battles > 1) await startTrainerBattle();
        else await randomEvent();
    });
}

function exploreRandomEvent() {
    enhancedExploreArea();
}

async function randomEvent() {
    const ch = Math.min(gameState.story.chapter, 7);
    const flavor = GD.FLAVOR[gameState.location] || [];
    const lead = active();
    const inv = gameState.inventory;
    const events = [
        { w: 26, run: () => { logStory(flavor[rint(0, flavor.length - 1)] || 'A calm moment passes.'); Scene.fx('think'); } },
        { w: 14, run: () => { inv.potions++; toast('You found a Potion!'); Scene.fx('item'); } },
        { w: 12, run: () => { const amt = rint(20, 60) * (ch + 1); gameState.player.money += amt; toast(`You found $${amt}!`); Scene.fx('money'); } },
        { w: 10, run: () => { inv.pokeballs++; toast('You found a Poke Ball!'); Scene.fx('item'); } },
        { w: 10, run: () => {
            if (lead && lead.hp < lead.maxHp && lead.hp > 0) { const h = Math.min(10, lead.maxHp - lead.hp); lead.hp += h; toast(`${lead.name} ate an Oran Berry and restored ${h} HP!`); Scene.fx('heal'); }
            else { toast('You found an Oran Berry, but everyone is healthy.'); Scene.fx('item'); }
        } },
        { w: ch >= 3 ? 4 : 0, run: () => { const stones = Object.keys(GD.ITEMS).filter(k => GD.ITEMS[k].stone); const k = pickOne(stones); inv[k]++; toast(`You found a ${GD.ITEMS[k].name}!`); Scene.fx('item'); } },
        { w: 12, run: () => { toast('A flock of birds flies overhead.'); Scene.fx('birds'); } },
        { w: 12, run: () => { toast('A refreshing breeze blows past.'); Scene.fx('breeze'); } }
    ];
    let roll = Math.random() * events.reduce((s, e) => s + e.w, 0);
    for (const e of events) { roll -= e.w; if (roll <= 0) { e.run(); break; } }
    updateUI();
}

function searchForSecrets() {
    if (battle) return;
    runAction(async () => {
        logStory("Searching the area...");
        Scene.fx('search');
        await wait(1000);
        const st = gameState.story;
        const ch = currentChapter();
        const idx = ch && gameState.location === ch.area && !st.bossReady
            ? ch.objectives.findIndex((o, i) => o.type === 'search' && objectiveCount(i) < o.count) : -1;
        if (idx >= 0 && st.introSeen[st.chapter] && Math.random() < 0.55) {
            const o = ch.objectives[idx];
            Scene.fx('item');
            await Dialogue.show([['SYS', o.clues[objectiveCount(idx)] || 'You found another clue!'], ['PARTNER', '{cry} ({partner} sniffs at the clue curiously.)']]);
            storyEvent('search');
            return;
        }
        const r = Math.random();
        if (r < 0.2 && ensureHealthyLead()) {
            toast('You startled a wild Pokemon!');
            await startWildBattle({ rareBoost: 2 });
        } else if (r < 0.45) {
            const key = st.chapter >= 2 && Math.random() < 0.3 ? 'greatballs' : Math.random() < 0.5 ? 'pokeballs' : 'potions';
            gameState.inventory[key]++;
            toast(`You found a hidden ${GD.ITEMS[key].name}!`);
            Scene.fx('item');
        } else {
            logStory("You found nothing of interest.");
            Scene.fx('nothing');
        }
    });
}

function generateAIStory() {
    if (battle) return;
    Scene.fx('think');
    elements.aiThinking.style.display = 'block';
    const ch = currentChapter();
    const p = partner();
    const lines = ch
        ? [`The Prism Lens flickers. ${ch.objectives.map(o => o.label).join(', ')}... that is the way forward.`,
            ...(GD.FLAVOR[gameState.location] || []),
            p ? `${p.name} looks up at you, ready for whatever comes next.` : 'The wind carries a distant cry.']
        : ['The Prism glows warmly. Somewhere, a rare Pokemon is waiting to be found.'];
    setTimeout(() => {
        elements.aiThinking.style.display = 'none';
        logStory("AI: " + lines[Math.floor(Math.random() * lines.length)]);
    }, 1200);
}

// =====================================================================
// Map / travel
// =====================================================================
let mapSelected = null;

// Illustrated region map: click a place to see details, GO to travel
function showMap() {
    if (battle) { toast('You cannot travel during a battle!'); return; }
    if (!mapSelected || !GD.AREAS[mapSelected]) mapSelected = gameState.location;
    showModal($('map-modal'));
    $('map-progress').textContent = `${gameState.unlocked.length}/${GD.AREA_ORDER.length} AREAS`;
    SK.RegionMap.open($('map-canvas'), mapState());
    renderMapNodes();
    renderMapInfo();
}

function mapState() {
    const ch = currentChapter();
    return { unlocked: gameState.unlocked.slice(), current: gameState.location, target: ch ? ch.area : null, selected: mapSelected };
}

function closeMap() {
    SK.RegionMap.close();
    hideModal($('map-modal'));
}

function selectMapArea(id) {
    mapSelected = id;
    SK.RegionMap.update({ selected: id });
    renderMapNodes();
    renderMapInfo();
}

function areaStatus(id) {
    const st = gameState.story;
    const ch = currentChapter();
    return {
        open: gameState.unlocked.includes(id),
        here: id === gameState.location,
        target: !!ch && ch.area === id,
        cleared: st.complete || st.chapter > GD.AREAS[id].chapter
    };
}

function renderMapNodes() {
    const R = SK.RegionMap;
    $('map-nodes').innerHTML = R.ORDER.map(id => {
        const a = R.AREAS[id];
        const s = areaStatus(id);
        const cls = [s.here && 'here', !s.open && 'locked', s.cleared && 'cleared', s.target && 'target', id === mapSelected && 'selected'].filter(Boolean).join(' ');
        const icon = s.here ? `<img src="${gameState.player.sprite}" alt="">` : !s.open ? '🔒' : s.target ? '⭐' : s.cleared ? '✓' : '•';
        const label = s.open ? areaName(id) : '???';
        return `<button class="map-node ${cls}" style="left:${(a.x / R.W * 100).toFixed(2)}%;top:${(a.y / R.H * 100).toFixed(2)}%" onclick="selectMapArea('${id}')" aria-label="${escapeHtml(s.open ? label : 'Unexplored area')}">
            <span class="node-icon">${icon}</span><span class="node-label">${escapeHtml(label)}</span></button>`;
    }).join('');
}

function renderMapInfo() {
    const id = mapSelected;
    const area = GD.AREAS[id];
    const chapter = GD.STORY[area.chapter];
    const s = areaStatus(id);
    const el = $('map-info');
    if (!s.open) {
        el.innerHTML = `<div class="map-info-head"><b>??? UNEXPLORED</b><span class="progress-chip">CHAPTER ${area.chapter + 1}</span></div>
            <p>Thick fog hides this place. Finish Chapter ${area.chapter} to find the way.</p>`;
        return;
    }
    const dex = gameState.dex;
    const mons = area.pool.map(([pid, rar]) => {
        const sp = M.species(pid);
        if (!dex.seen.includes(pid)) return `<span class="map-mon unknown" title="Not seen yet">?</span>`;
        return `<span class="map-mon ${dex.caught.includes(pid) ? 'caught' : ''} ${rar === 'r' ? 'rare' : ''}" title="${escapeHtml(sp.name)}${rar === 'r' ? ' (rare)' : ''}"><img src="${M.spriteUrl(pid)}" alt="${escapeHtml(sp.name)}"></span>`;
    }).join('');
    const seen = area.pool.filter(([pid]) => dex.seen.includes(pid)).length;
    const caught = area.pool.filter(([pid]) => dex.caught.includes(pid)).length;
    const status = s.here ? '📍 You are here' : s.target ? '⭐ The story continues here' : s.cleared ? '✅ Chapter cleared' : '';
    let goals = '';
    if (s.target) {
        const ch = currentChapter();
        goals = `<ul class="map-goals">${ch.objectives.map((o, i) => `<li class="${objectiveCount(i) >= o.count ? 'done' : ''}">${objectiveCount(i) >= o.count ? '✔' : '▸'} ${escapeHtml(o.label)} <b>${Math.min(o.count, objectiveCount(i))}/${o.count}</b></li>`).join('')}${gameState.story.bossReady ? `<li class="boss">⚠ ${escapeHtml(bossLabel(ch))} awaits!</li>` : ''}</ul>`;
    }
    el.innerHTML = `
        <div class="map-info-head"><b>${escapeHtml(areaName(id).toUpperCase())}</b><span class="progress-chip">CH ${area.chapter + 1} · ${escapeHtml(chapter.title)}</span></div>
        <div class="map-info-meta">${escapeHtml(SK.BIOMES[id].weather)} · Wild Lv ${area.levels[0]}-${area.levels[1]}${status ? ` · ${status}` : ''}</div>
        ${goals}
        <div class="map-mons-head">POKEMON HERE · SEEN ${seen}/${area.pool.length} · CAUGHT ${caught}</div>
        <div class="map-mons">${mons}</div>
        ${s.here ? '' : `<div class="map-actions"><button class="primary" onclick="travelTo('${id}')">TRAVEL HERE ▶</button></div>`}`;
}

function travelTo(id) {
    if (battle || !gameState.unlocked.includes(id) || id === gameState.location) return;
    SK.RegionMap.close();
    closeAllModals();
    runAction(async () => {
        await Scene.travel(id);
        gameState.location = id;
        if (!gameState.stats.areas.includes(id)) gameState.stats.areas.push(id);
        logStory(`You arrived at ${areaName(id)}. (${Scene.biome().weather})`);
        renderObjectives();
        await playChapterIntro();
        saveGame(true);
    });
}

// =====================================================================
// Encounters
// =====================================================================
// A species from the area's pool, at a level that fits your lead:
// never above the area's range, and only slightly above your Pokemon early on.
function rollEncounter(areaId, opts = {}) {
    const area = GD.AREAS[areaId];
    const boost = (opts.rareBoost || 1) * (gameState.story.complete ? 2 : 1);
    const pool = area.pool
        .filter(([, r]) => !opts.noRare || r !== 'r')
        .map(([id, r]) => ({ id, r, w: GD.RARITY[r].weight * (r === 'r' ? boost : 1) }));
    let roll = Math.random() * pool.reduce((s, p) => s + p.w, 0);
    let pick = pool[0];
    for (const p of pool) { roll -= p.w; if (roll <= 0) { pick = p; break; } }
    const [lo, hi] = area.levels;
    const ref = active() ? active().level : lo;
    const cap = clampN(ref + 1, lo, hi);
    let level = lo + Math.floor(Math.pow(Math.random(), 1.4) * (cap - lo + 1));
    if (gameState.stats.battles === 0) level = lo; // the very first battle is always gentle
    return { id: pick.id, rarity: pick.r, level: clampN(level, lo, cap) };
}

function makeBattle(kind, foes, extra = {}) {
    battle = {
        kind,
        boss: !!extra.boss,
        trainer: extra.trainer || null,
        prize: extra.prize || 0,
        engine: new BE.Battle({
            kind, team: gameState.team, foes, trainerName: extra.trainerName || '',
            playerName: gameState.player.name, inventory: gameState.inventory, ui: battleUI,
            aiSmart: extra.smart != null ? extra.smart : 0.4
        })
    };
    foes.forEach(f => markSeen(f.id));
    gameState.currentWildPokemon = foes[0];
    return battle;
}

async function startWildBattle(opts = {}) {
    const enc = rollEncounter(gameState.location, opts);
    logStory("Something is moving in the grass...");
    const mon = M.create(enc.id, enc.level);
    makeBattle('wild', [mon]);
    const appeared = await Scene.startEncounter(Scene.preload(mon.sprites.front).then(() => mon));
    if (!appeared) { battle = null; gameState.currentWildPokemon = null; return; }
    gameState.stats.battles++;
    toast(`A wild ${mon.name} appeared!${mon.shiny ? " It's shiny!" : enc.rarity === 'r' ? ' It looks rare!' : ''}`);
    logStory(`Go, ${active().name}!`);
    setControlsMode('battle');
}

// A wandering trainer challenges you (Pokemon from this area, fair levels)
async function startTrainerBattle() {
    const tc = pickOne(TRAINER_CLASSES);
    const name = `${tc.cls} ${pickOne(tc.names)}`;
    const count = gameState.story.chapter >= 3 ? rint(1, 3) : rint(1, 2);
    const foes = Array.from({ length: count }, () => {
        const e = rollEncounter(gameState.location, { noRare: true });
        return M.create(e.id, e.level, { iv: rint(0, 12) });
    });
    const prize = tc.pay * foes[foes.length - 1].level;
    makeBattle('trainer', foes, { trainerName: name, prize, trainer: tc });
    const appeared = await Scene.startEncounter(Scene.preload(foes[0].sprites.front).then(() => foes[0]), {
        trainerUrl: GD.SPRITE(tc.sprite),
        party: foes.map(() => true),
        onFoeShown: () => Dialogue.show([['SYS', `${name} wants to battle!`]])
    });
    if (!appeared) { battle = null; gameState.currentWildPokemon = null; return; }
    gameState.stats.battles++;
    toast(`${name} sent out ${foes[0].name}!`);
    logStory(`Go, ${active().name}!`);
    setControlsMode('battle');
}

async function startBossBattle() {
    const ch = currentChapter();
    const boss = ch.boss;
    const isTrainer = boss.kind === 'trainer';
    const person = isTrainer ? GD.PEOPLE[boss.who] : null;
    const foes = boss.team.map(([sid, lvl]) => {
        const id = sid === 'RIVAL' ? GD.rivalSpecies(gameState.story.starter || 25, lvl) : sid;
        return M.create(id, lvl, { iv: boss.iv != null ? boss.iv : 15 });
    });
    if (!isTrainer) await Dialogue.show(boss.intro, ch);
    makeBattle(boss.kind, foes, { boss: true, trainerName: isTrainer ? person.name : boss.title, prize: boss.money || 0, smart: boss.smart });
    const appeared = await Scene.startEncounter(Scene.preload(foes[0].sprites.front).then(() => foes[0]), {
        trainerUrl: isTrainer ? GD.SPRITE(person.sprite) : null,
        aura: isTrainer ? null : AURA,
        party: isTrainer ? foes.map(() => true) : null,
        onFoeShown: isTrainer ? () => Dialogue.show(boss.intro, ch) : null
    });
    if (!appeared) { battle = null; gameState.currentWildPokemon = null; return; }
    gameState.stats.battles++;
    toast(isTrainer ? `${person.name} sent out ${foes[0].name}!` : `${boss.title} attacks!`);
    logStory(`Go, ${active().name}!`);
    setControlsMode('battle');
}

// =====================================================================
// Battle: presentation hooks used by the engine
// =====================================================================
const sayDelay = () => (autoPlay ? 450 : 650);
const battleUI = {
    say: async text => { toast(text); await wait(sayDelay()); },
    attack: (side, type, dmg, apply, opts) => Scene.attack(side === 'p' ? 'player' : 'wild', type || 'normal', dmg, apply, opts),
    hit: (defSide, dmg, apply, opts) => Scene.quickHit(defSide, opts.type || 'normal', dmg, apply, opts.crit),
    selfHit: (side, dmg, apply) => Scene.residual(side, 'recoil', apply, '-' + dmg),
    residual: (side, kind, apply) => Scene.residual(side, kind, apply),
    cast: (side, type, target) => Scene.cast(side, type || 'normal', target),
    stat: (side, up) => Scene.statFx(side, up),
    ailment: (side, kind) => Scene.ailmentFx(side, kind),
    heal: side => Scene.healFx(side),
    faint: side => Scene.faint(side === 'p' ? 'ally' : 'wild'),
    recall: () => Scene.recallAlly(),
    release: () => Scene.releaseAlly(),
    sendNextFoe: mon => {
        gameState.currentWildPokemon = mon;
        markSeen(mon.id);
        if (battle) Scene.setFoeParty(battle.engine.foes.map(m => m.hp > 0));
        return Scene.sendNextFoe(mon);
    },
    chooseSwitch: (team, voluntary) => chooseSwitchPrompt(voluntary),
    catchBall: (key, shakes, caught) => Scene.catchBall({ shakes, caught }),
    setHidden: (side, h) => Scene.setHidden(side, h),
    transform: (side, mon) => Scene.transform(side, mon),
    refresh: () => updateUI(),
    gainExp: (mon, amount, participated) => gainExp(mon, amount, participated)
};

// =====================================================================
// Battle: player commands
// =====================================================================
const foeMon = () => (battle ? battle.engine.mon('f') : null);

function btnHtml(icon, label, onclick, cls = '', disabled = false, meta = '') {
    return `<button class="${cls}" onclick="${onclick}" ${disabled ? 'disabled' : ''}><span class="ico">${icon}</span><span class="lbl">${label}</span>${meta}</button>`;
}

function renderBattleMenu(view) {
    const el = elements.battleControls;
    if (!battle) return;
    const eng = battle.engine;
    const me = active(), foe = foeMon();
    if (!me || !foe) return;
    const inv = gameState.inventory;
    const back = btnHtml('↩', 'BACK', "renderBattleMenu('main')", 'back-btn');
    let html = '';
    if (view === 'fight') {
        const usable = eng.usable('p').map(s => s.key);
        html = eng.movesOf('p').map(sl => {
            const m = M.move(sl.key);
            const eff = m.cls === 'status' ? 1 : GD.effectiveness(m.type, eng.typesOf('f'));
            const hint = m.cls === 'status' ? 'STATUS' : eff === 0 ? 'NO EFFECT' : eff > 1 ? 'SUPER ▲' : eff < 1 ? 'WEAK ▼' : (m.power ? `POW ${m.power}` : 'SPECIAL');
            return `<button class="move-btn" style="--type:${SK.TYPE_COLORS[m.type] || '#a8a878'}" onclick="useMove('${sl.key}')" ${usable.includes(sl.key) ? '' : 'disabled'}>
                <span class="move-name">${m.name}</span><span class="move-meta">PP ${sl.pp}/${sl.maxPp} · ${hint}</span></button>`;
        }).join('');
        if (!usable.length) html = '<button class="move-btn" style="--type:#a8a878" onclick="useMove(\'struggle\')"><span class="move-name">Struggle</span><span class="move-meta">NO PP LEFT</span></button>';
        html += back;
    } else if (view === 'bag') {
        html = Object.entries(GD.ITEMS).filter(([, it]) => it.pocket === 'meds' && !it.revive).map(([k, it]) => {
            const ok = inv[k] > 0 && (it.heal ? me.hp < me.maxHp : !!me.status || eng.vol('p').confused > 0);
            return btnHtml(k === 'fullheals' ? '💊' : '🧪', `${it.name} x${inv[k] || 0}`, `battleItem('${k}')`, '', !ok);
        }).join('') + back;
    } else if (view === 'balls') {
        html = Object.entries(GD.ITEMS).filter(([, it]) => it.ball).map(([k, it]) => btnHtml('🥎', `${it.name} x${inv[k] || 0}`, `throwBall('${k}')`, 'catch', !inv[k])).join('') + back;
    } else if (view === 'team') {
        html = gameState.team.map((m, i) => (i === 0 ? '' : btnHtml('⚡', `${escapeHtml(m.name)} ${m.hp}/${m.maxHp}`, `switchTo(${i})`, '', m.hp <= 0 || eng.vol('p').trapped > 0))).join('') + back;
    } else {
        view = 'main';
        const balls = Object.entries(GD.ITEMS).some(([k, it]) => it.ball && inv[k] > 0);
        html = [
            btnHtml('⚔️', 'FIGHT', "renderBattleMenu('fight')", 'battle-btn attack'),
            btnHtml('🥎', 'CATCH', 'catchPokemon()', 'battle-btn catch', !eng.canCatch || !balls),
            btnHtml('🎒', 'BAG', "renderBattleMenu('bag')", 'battle-btn bag'),
            btnHtml('🔁', 'POKEMON', "renderBattleMenu('team')", 'battle-btn team', healthy().length < 2),
            btnHtml('🏃', 'RUN', 'runAway()', 'battle-btn run', !eng.canRun)
        ].join('');
    }
    el.dataset.view = view;
    el.innerHTML = html;
}

function attack() {
    if (!battle) return;
    if (autoPlay) useMove(bestMove());
    else renderBattleMenu('fight');
}
function useMove(key) { playerTurn({ kind: 'move', key }); }
function battleItem(key) { playerTurn({ kind: 'item', key }); }
function throwBall(key) { playerTurn({ kind: 'ball', key }); }
function switchTo(index) { playerTurn({ kind: 'switch', index }); }

function catchPokemon() {
    if (!battle) return;
    if (!battle.engine.canCatch) { toast("You can't catch this Pokemon!"); return; }
    const owned = Object.entries(GD.ITEMS).filter(([k, it]) => it.ball && gameState.inventory[k] > 0);
    if (!owned.length) { toast("You don't have any Poke Balls!"); return; }
    if (owned.length > 1) { renderBattleMenu('balls'); return; }
    throwBall(owned[0][0]);
}

function runAway() {
    if (!battle) return;
    if (!battle.engine.canRun) { toast("There's no running from this battle!"); return; }
    playerTurn({ kind: 'run' });
}

// Strongest expected move for the player (Auto Play)
function bestMove() {
    const eng = battle.engine;
    const opts = eng.usable('p');
    if (!opts.length) return 'struggle';
    return opts.map(sl => {
        const m = M.move(sl.key);
        const v = m.cls === 'status' ? (m.ail !== 'none' && !foeMon().status ? 20 : 2) : (m.power || 50) * GD.effectiveness(m.type, eng.typesOf('f')) * (eng.typesOf('p').includes(m.type) ? 1.5 : 1) * ((m.acc || 100) / 100);
        return { k: sl.key, v: v * (0.9 + Math.random() * 0.2) };
    }).sort((a, b) => b.v - a.v)[0].k;
}

// One turn (plus any forced follow-up turns like Fly or Thrash)
function playerTurn(action) {
    if (!battle) return;
    runAction(async () => {
        elements.battleControls.dataset.view = 'main';
        elements.battleControls.innerHTML = '';
        const eng = battle.engine;
        let outcome = await eng.turn(action);
        while (!outcome && eng.forced('p')) {
            await wait(250);
            outcome = await eng.turn(null);
        }
        if (outcome) await finishBattle(outcome);
    });
}

// Pick the next Pokemon after a faint / U-turn
async function chooseSwitchPrompt(voluntary) {
    const team = gameState.team;
    if (autoPlay) return team.findIndex((m, i) => i > 0 && m.hp > 0);
    const rows = team.map((m, i) => {
        if (i === 0) return '';
        const pct = m.hp / m.maxHp;
        return `<div class="team-card ${m.hp <= 0 ? 'fainted' : ''}">
            <img src="${m.sprites.front}" alt="${escapeHtml(m.name)}">
            <div><div class="name-row">${escapeHtml(m.name).toUpperCase()} <span>Lv${m.level}</span></div>
            <div class="hp-row">HP <span class="hp-track"><span style="width:${pct * 100}%;background:${hpColor(pct)}"></span></span> ${m.hp}/${m.maxHp}</div></div>
            <button onclick="choose(${i})" ${m.hp <= 0 ? 'disabled' : ''}>SEND OUT</button></div>`;
    }).join('');
    return promptChoice(voluntary ? 'Switch to which Pokemon?' : 'Choose the next Pokemon', `<div class="team-list" style="padding:0">${rows}</div>`);
}

// =====================================================================
// Experience, moves and evolution
// =====================================================================
async function gainExp(mon, amount, participated) {
    mon.exp += amount;
    const isActive = mon === gameState.team[0];
    if (participated) { toast(`${mon.name} gained ${amount} Exp. Points!`); await wait(sayDelay()); }
    else logStory(`${mon.name} gained ${amount} Exp. Points from the Exp. Share.`);
    const sp = M.species(mon.id);
    while (mon.level < 100 && mon.exp >= M.expAt(sp.growth, mon.level + 1)) {
        mon.level++;
        M.refresh(mon, false);
        M.addFriendship(mon, mon.friendship < 100 ? 5 : mon.friendship < 200 ? 3 : 2);
        toast(`${mon.name} grew to Lv. ${mon.level}!`);
        if (isActive && battle) Scene.fx('levelup');
        await wait(isActive ? 750 : 250);
        for (const key of M.newMovesAt(mon.id, mon.level)) await learnMove(mon, key);
        const evo = M.levelEvolution(mon);
        if (evo && !pendingEvolutions.some(e => e.mon === mon)) pendingEvolutions.push({ mon, to: evo.to });
        if (isPartner(mon) && [10, 20, 30].includes(mon.level)) queueBond('level' + mon.level);
    }
    M.sync(mon);
    updateUI();
}

// Learn a move; with four already known, ask which one to forget (as in the games)
async function learnMove(mon, key) {
    if (mon.moves.some(s => s.key === key)) return;
    const mv = M.move(key);
    if (mon.moves.length < 4) {
        mon.moves.push(M.slot(key));
        toast(`${mon.name} learned ${mv.name}!`);
        await wait(sayDelay());
        return;
    }
    let forget;
    if (autoPlay) {
        const weakest = mon.moves.reduce((w, s, i) => ((M.move(s.key).power || 0) < (M.move(mon.moves[w].key).power || 0) ? i : w), 0);
        forget = (mv.power || 0) > (M.move(mon.moves[weakest].key).power || 0) ? weakest : -1;
    } else {
        const moveRow = (k, i, isNew) => {
            const m = M.move(k);
            return `<div class="move-row ${isNew ? 'new' : ''}">
                <span class="type-chip" style="background:${SK.TYPE_COLORS[m.type] || '#a8a878'}">${m.type}</span>
                <span class="mv-name">${m.name}${isNew ? ' (NEW)' : ''}</span>
                <span class="mv-meta">${m.cls.toUpperCase()} · POW ${m.power || '-'} · ACC ${m.acc || '-'} · PP ${m.pp}</span>
                ${isNew ? '' : `<button onclick="choose(${i})">FORGET</button>`}
            </div>`;
        };
        forget = await promptChoice(`${mon.name} wants to learn ${mv.name}`,
            `<p style="margin-top:0">But ${escapeHtml(mon.name)} already knows four moves. Forget one to make room for ${mv.name}?</p>
            ${moveRow(key, -1, true)}
            <div class="move-list-choose">${mon.moves.map((s, i) => moveRow(s.key, i, false)).join('')}</div>
            <div class="modal-actions" style="padding:12px 0 0;border:0"><button onclick="choose(-1)">DON'T LEARN</button></div>`);
    }
    if (forget == null || forget < 0) {
        toast(`${mon.name} did not learn ${mv.name}.`);
        await wait(sayDelay());
        return;
    }
    const old = M.move(mon.moves[forget].key).name;
    mon.moves[forget] = M.slot(key);
    toast(`1, 2, and... Poof! ${mon.name} forgot ${old} and learned ${mv.name}!`);
    await wait(sayDelay());
}

// Evolution scene (can be stopped, like pressing B in the games)
async function evolveMon(mon, toId, viaItem) {
    const target = M.species(toId);
    const oldName = mon.name;
    const choice = viaItem ? 0 : await Dialogue.ask(`What? ${mon.name} is evolving!`, ['Let it evolve!', 'Stop the evolution']);
    if (choice === 1) {
        await Dialogue.show([['SYS', `Huh? ${mon.name} stopped evolving!`]]);
        return false;
    }
    if (viaItem) await Dialogue.show([['SYS', `What? ${mon.name} is evolving!`]]);
    await Scene.evolve(mon.sprites.front, M.spriteUrl(toId, false, mon.shiny));
    const newMoves = M.evolve(mon, toId);
    gameState.stats.evolutions++;
    markCaught(toId);
    await Dialogue.show([['SYS', `Congratulations! Your ${oldName} evolved into ${target.name}!`]]);
    for (const key of [...newMoves, ...M.newMovesAt(toId, mon.level)]) await learnMove(mon, key);
    if (isPartner(mon)) queueBond('evolved', true);
    updateUI();
    return true;
}

async function runEvolutions() {
    while (pendingEvolutions.length) {
        const { mon, to } = pendingEvolutions.shift();
        if (!gameState.team.includes(mon)) continue;
        await evolveMon(mon, to, false);
    }
}

// Trainer rank (the HUD level)
function checkLevelUp() {
    const p = gameState.player;
    while (p.exp >= p.expToNextLevel) {
        p.level++;
        p.exp -= p.expToNextLevel;
        p.expToNextLevel = Math.floor(p.expToNextLevel * 1.5);
        logStory(`Trainer rank up! You are now Trainer Lv ${p.level}.`);
        Scene.fx('levelup');
    }
    updateUI();
}

// =====================================================================
// Battle end
// =====================================================================
async function finishBattle(outcome) {
    const b = battle;
    const eng = b.engine;
    const foe = eng.mon('f');
    const st = gameState.story;
    const p = gameState.player;
    // badly poisoned returns to regular poison after battle (Gen 5+)
    gameState.team.forEach(m => { if (m.status === 'tox') m.status = 'psn'; });
    let lostMoney = 0;

    if (outcome === 'won') {
        gameState.stats.wins++;
        p.exp += Math.max(5, Math.ceil(foe.level * (b.kind === 'wild' ? 2 : 4)));
        if (b.kind === 'trainer' && !b.boss) {
            gameState.stats.trainers++;
            if (b.prize) { p.money += b.prize; toast(`You got $${b.prize} for winning!`); await wait(sayDelay()); }
        }
        if (eng.payDay) { p.money += eng.payDay; toast(`You picked up $${eng.payDay}!`); await wait(sayDelay()); }
    } else if (outcome === 'caught') {
        gameState.stats.caught++;
        foe.owned = true;
        if (foe.status === 'tox') foe.status = 'psn';
        markCaught(foe.id);
        if (gameState.team.length < MAX_TEAM) gameState.team.push(foe);
        else { gameState.box.push(foe); toast(`${foe.name} was sent to the PC box.`); }
    } else if (outcome === 'lost') {
        const highest = Math.max(...gameState.team.map(m => m.level));
        lostMoney = Math.min(p.money, highest * BLACKOUT_BASE[Math.min(st.shards || 0, 8)]);
        p.money -= lostMoney;
    }

    const partnerFainted = gameState.team.some(m => isPartner(m) && m.hp <= 0);
    await Scene.exitBattle(() => {
        gameState.currentWildPokemon = null;
        battle = null;
        setControlsMode('explore');
    });

    if (outcome === 'won' && !b.boss) storyEvent('win');
    if (outcome === 'caught') {
        storyEvent('catch', { mon: foe });
        queueBond('firstCatch');
    }
    if (outcome === 'won') queueBond('firstWin');
    if (outcome === 'lost') {
        healAll();
        const lines = b.boss ? [...GD.STORY[st.chapter].boss.lose] : [];
        lines.push(['SYS', `You have no more Pokemon that can fight! You panicked and dropped $${lostMoney}...`]);
        lines.push(['SYS', 'You rushed back to the Pokemon Center. Your team is fully healed.']);
        await Dialogue.show(lines);
        Scene.fx('heal');
    } else if (partnerFainted) {
        queueBond('fainted', true);
    }
    if (outcome === 'won' && b.boss) {
        p.money += b.prize;
        toast(`You received $${b.prize}!`);
        if (b.kind === 'trainer') gameState.stats.trainers++;
        await completeChapter();
    }
    if (outcome === 'won' && b.kind === 'trainer' && !b.boss) {
        await Dialogue.show([['SYS', pickOne(['"Wow, you and your Pokemon are tough!"', '"I lost? I need to train more!"', '"Great battle! Good luck out there."'])]]);
    }
    await runEvolutions();
    await playBonds();
    checkLevelUp();
    updateUI();
    saveGame(true);
}

// =====================================================================
// Services
// =====================================================================
function visitPokemonCenter() {
    if (battle) { toast("You can't leave in the middle of a battle!"); return; }
    logStory("Welcome to the Pokemon Center! We'll restore your Pokemon to full health.");
    setTimeout(() => {
        healAll();
        updateUI();
        Scene.fx('heal');
        toast("Your Pokemon are fighting fit! We hope to see you again!");
    }, 900);
}

const martItems = () => Object.entries(GD.ITEMS).filter(([, it]) => it.chapter <= gameState.story.chapter || gameState.story.complete);

function showPokeMart() {
    if (battle) { toast('Finish the battle first!'); return; }
    renderMart();
    showModal($('pokemart'));
}

function itemIcon(key) {
    const it = GD.ITEMS[key];
    if (it.ball) return `<span class="mini-ball ${key === 'greatballs' ? 'great' : key === 'ultraballs' ? 'ultra' : ''}"></span>`;
    if (it.stone) return '💎';
    if (it.revive) return '✨';
    return it.cure ? '💊' : '🧪';
}

function renderMart() {
    $('mart-items').innerHTML = martItems().map(([key, item]) => `
        <div class="mart-item">
            <div class="item-icon">${itemIcon(key)}</div>
            <div>
                <span class="item-name">${item.name}</span>
                <span class="item-meta">${item.desc} &middot; OWNED ${gameState.inventory[key] || 0}</span>
            </div>
            <button onclick="buyItem('${key}', ${item.price})" ${gameState.player.money < item.price ? 'disabled' : ''}>$${item.price}</button>
        </div>`).join('') + (martItems().length < Object.keys(GD.ITEMS).length ? '<p class="field-note">More items arrive as your journey continues.</p>' : '');
}

function hidePokeMart() {
    hideModal($('pokemart'));
}

function buyItem(itemKey, price) {
    const item = GD.ITEMS[itemKey];
    if (item && gameState.player.money >= price) {
        gameState.player.money -= price;
        gameState.inventory[itemKey] = (gameState.inventory[itemKey] || 0) + 1;
        logStory(`Bought a ${item.name}!`);
    } else {
        logStory("You don't have enough money.");
    }
    updateUI();
    renderMart();
}

function checkInventory() {
    renderBag();
}

function renderBag() {
    const inv = gameState.inventory;
    const pockets = [['balls', 'POKE BALLS'], ['meds', 'MEDICINE'], ['stones', 'EVOLUTION STONES']];
    const sections = pockets.map(([pocket, title]) => {
        const rows = Object.entries(GD.ITEMS).filter(([k, it]) => it.pocket === pocket && inv[k] > 0).map(([k, it]) => {
            const action = pocket === 'balls' ? `<span class="money-chip">x${inv[k]}</span>` : `<button onclick="useBagItem('${k}')" ${battle ? 'disabled' : ''}>USE</button>`;
            return `<div class="mart-item"><div class="item-icon">${itemIcon(k)}</div><div><span class="item-name">${it.name}${pocket === 'balls' ? '' : ` · x${inv[k]}`}</span><span class="item-meta">${it.desc}</span></div>${action}</div>`;
        }).join('');
        return rows ? `<h4 class="pocket-title">${title}</h4>${rows}` : '';
    }).join('');
    const keyItems = [gameState.story.lens ? 'Prism Lens' : null, gameState.story.shards ? `Prism Shards ${gameState.story.shards}/7` : null, 'Exp. Share'].filter(Boolean).join(' · ');
    openInfoModal('🎒 BAG', `<div class="mart-items" style="padding:0">${sections || '<p>Your bag is empty.</p>'}</div><p class="field-note">Key items: ${keyItems}</p>`, `$${gameState.player.money}`);
}

// Use a medicine or stone outside battle: pick a target Pokemon
async function useBagItem(key) {
    const it = GD.ITEMS[key];
    if (battle || !it || !gameState.inventory[key]) return;
    const ok = m => (it.heal ? m.hp > 0 && m.hp < m.maxHp : it.cure ? m.hp > 0 && !!m.status : it.revive ? m.hp <= 0 : it.stone ? !!M.itemEvolution(m, key) : false);
    const rows = gameState.team.map((m, i) => `<div class="team-card ${ok(m) ? '' : 'fainted'}">
        <img src="${m.sprites.front}" alt="${escapeHtml(m.name)}">
        <div><div class="name-row">${escapeHtml(m.name).toUpperCase()} <span>Lv${m.level}</span>${m.status ? `<span class="status-chip ${m.status}">${STATUS_LABEL[m.status]}</span>` : ''}</div>
        <div class="hp-row">HP ${m.hp}/${m.maxHp}${it.stone ? (ok(m) ? ' · ABLE' : ' · NOT ABLE') : ''}</div></div>
        <button onclick="choose(${i})" ${ok(m) ? '' : 'disabled'}>USE</button></div>`).join('');
    const idx = await promptChoice(`Use ${it.name} on...`, `<div class="team-list" style="padding:0">${rows}</div><div class="modal-actions" style="padding:12px 0 0;border:0"><button onclick="choose(-1)">CANCEL</button></div>`);
    if (idx == null || idx < 0) { renderBag(); return; }
    const mon = gameState.team[idx];
    gameState.inventory[key]--;
    if (it.heal) { const h = Math.min(it.heal, mon.maxHp - mon.hp); mon.hp += h; toast(`${mon.name}'s HP was restored by ${h} points.`); Scene.fx('heal'); }
    if (it.cure) { mon.status = null; toast(`${mon.name} was cured of its status condition.`); Scene.fx('heal'); }
    if (it.revive) { mon.hp = Math.max(1, Math.floor(mon.maxHp / 2)); toast(`${mon.name} was revived!`); Scene.fx('heal'); }
    if (it.stone) {
        const evo = M.itemEvolution(mon, key);
        runAction(async () => { await evolveMon(mon, evo.to, true); await playBonds(); saveGame(true); });
        return;
    }
    updateUI();
    renderBag();
}

function usePotion(key = 'potions') {
    const lead = active();
    const item = GD.ITEMS[key];
    if (battle || !lead || !item || !item.heal || !gameState.inventory[key] || lead.hp >= lead.maxHp || lead.hp <= 0) return;
    const healed = Math.min(item.heal, lead.maxHp - lead.hp);
    lead.hp += healed;
    gameState.inventory[key]--;
    updateUI();
    Scene.fx('heal');
    logStory(`${lead.name}'s HP was restored by ${healed} points.`);
}

function showPokemonManager() {
    renderTeamManager();
    showModal($('pokemon-manager'));
}

function hearts(f) {
    const n = f >= 250 ? 5 : f >= 200 ? 4 : f >= 150 ? 3 : f >= 100 ? 2 : f >= 50 ? 1 : 0;
    return '❤'.repeat(n) + '♡'.repeat(5 - n);
}

function renderTeamManager() {
    const list = $('team-summary');
    $('team-count').textContent = `${gameState.team.length}/${MAX_TEAM}${gameState.box.length ? ` +${gameState.box.length} PC` : ''}`;
    if (!gameState.team.length) { list.innerHTML = '<p>No Pokemon yet.</p>'; return; }
    list.innerHTML = gameState.team.map((p, i) => {
        const pct = Math.max(0, p.hp / p.maxHp);
        const sp = M.species(p.id);
        const nat = M.NATURES[p.nature];
        const natText = nat[0] ? `+${M.STAT_LABEL[nat[0]]} -${M.STAT_LABEL[nat[1]]}` : 'neutral';
        const next = p.level >= 100 ? 0 : M.expAt(sp.growth, p.level + 1) - p.exp;
        const moves = p.moves.map(s => `<span class="mv" style="--type:${SK.TYPE_COLORS[M.move(s.key).type] || '#aaa'}">${M.move(s.key).name} <b>${s.pp}/${s.maxPp}</b></span>`).join('');
        return `
        <div class="team-card big ${i === 0 ? 'lead' : ''} ${p.hp <= 0 ? 'fainted' : ''}">
            <img src="${p.sprites.front}" alt="${escapeHtml(p.name)}">
            <div>
                <div class="name-row">${escapeHtml(p.name).toUpperCase()}${p.nickname ? ` <small>(${escapeHtml(p.species)})</small>` : ''} <span class="gender ${p.gender || ''}">${M.genderSymbol(p)}</span>${p.shiny ? ' ★' : ''} <span>Lv${p.level}</span>${typeChips(p.types)}${p.status ? `<span class="status-chip ${p.status}">${STATUS_LABEL[p.status]}</span>` : ''}</div>
                <div class="hp-row">HP <span class="hp-track"><span style="width:${pct * 100}%;background:${hpColor(pct)}"></span></span> ${p.hp}/${p.maxHp}</div>
                <div class="mon-facts">${escapeHtml(sp.genus)} · ${escapeHtml(p.nature)} nature (${natText}) · ${next} EXP to next · ${hearts(p.friendship)}${isPartner(p) ? ' · PARTNER' : ''}</div>
                <div class="mon-stats">ATK ${p.stats.atk} · DEF ${p.stats.def} · SPA ${p.stats.spa} · SPD ${p.stats.spd} · SPE ${p.stats.spe}</div>
                <div class="move-chips">${moves}</div>
            </div>
            ${i === 0 ? '<span class="lead-badge">LEAD</span>' : `<button onclick="makeLead(${i})" ${battle || p.hp <= 0 ? 'disabled' : ''}>MAKE LEAD</button>`}
        </div>`;
    }).join('') + (gameState.box.length ? `<p class="field-note">PC box: ${gameState.box.map(m => `${escapeHtml(m.name)} Lv${m.level}`).join(', ')}</p>` : '');
}

function makeLead(index) {
    if (battle || index <= 0 || index >= gameState.team.length || gameState.team[index].hp <= 0) return;
    const [mon] = gameState.team.splice(index, 1);
    gameState.team.unshift(mon);
    updateUI();
    logStory(`${mon.name} is now leading your team!`);
    renderTeamManager();
}

function hidePokemonManager() {
    hideModal($('pokemon-manager'));
}

// Trading Post: link trades (trade evolutions) and surprise trades
function showTradingPost() {
    let body;
    if (battle) {
        body = '<p>The Trading Post is closed during battles.</p>';
    } else {
        const rows = gameState.team.map((p, i) => {
            const tradeEvo = M.tradeEvolution(p);
            const canSurprise = i > 0 && !isPartner(p) && gameState.team.length > 1;
            return `<div class="team-card">
                <img src="${p.sprites.front}" alt="${escapeHtml(p.name)}">
                <div><div class="name-row">${escapeHtml(p.name).toUpperCase()} <span>Lv${p.level}</span></div>
                <div class="mon-facts">${tradeEvo ? `Evolves when traded into ${escapeHtml(M.species(tradeEvo.to).name)}` : isPartner(p) ? 'Your partner stays with you' : 'Surprise trade available'}</div></div>
                <div class="btn-col">
                    ${tradeEvo ? `<button onclick="linkTrade(${i})">LINK TRADE</button>` : ''}
                    ${canSurprise ? `<button onclick="tradePokemon(${i}, this)">SURPRISE</button>` : ''}
                </div>
            </div>`;
        }).join('');
        body = `<p style="margin-top:0">LINK TRADE: a friend trades your Pokemon and sends it straight back, so trade evolutions happen. SURPRISE: swap for a random Pokemon of the same level.</p><div class="team-list" style="padding:0">${rows}</div>`;
    }
    openInfoModal('🔄 TRADING POST', body);
}

function linkTrade(index) {
    const mon = gameState.team[index];
    const evo = mon && M.tradeEvolution(mon);
    if (!evo || battle) return;
    closeAllModals();
    runAction(async () => {
        await Dialogue.show([['SYS', `${mon.name} was sent to a friend through a Link Trade... and comes straight back!`]]);
        await evolveMon(mon, evo.to, true);
        await playBonds();
        saveGame(true);
    });
}

function tradePokemon(index, btn) {
    const old = gameState.team[index];
    if (!old || battle || isPartner(old)) return;
    if (btn) { btn.disabled = true; btn.textContent = '...'; }
    const pool = gameState.unlocked.flatMap(id => GD.AREAS[id].pool.map(([pid]) => pid));
    const mon = M.create(pickOne(pool), old.level, { owned: true });
    gameState.team[index] = mon;
    markCaught(mon.id);
    updateUI();
    toast(`You traded ${old.name} for ${mon.name}!`);
    showTradingPost();
}

// Pokedex: everything you have seen and caught (Kanto #001-#151)
function showPokedex() {
    const dex = gameState.dex;
    const cells = [];
    for (let id = 1; id <= 151; id++) {
        const seen = dex.seen.includes(id), caught = dex.caught.includes(id);
        const sp = M.species(id);
        cells.push(`<button class="dex-cell ${caught ? 'caught' : seen ? 'seen' : ''}" ${seen ? `onclick="showDexEntry(${id})"` : 'disabled'}>
            <small>#${String(id).padStart(3, '0')}</small>
            ${seen ? `<img src="${M.spriteUrl(id)}" alt="${escapeHtml(sp.name)}" loading="lazy">` : '<span class="dex-unknown">?</span>'}
            <span>${seen ? escapeHtml(sp.name) : '-----'}</span>${caught ? '<i>●</i>' : ''}</button>`);
    }
    openInfoModal('📕 POKEDEX', `<div class="dex-grid">${cells.join('')}</div>`, `SEEN ${dex.seen.length} · CAUGHT ${dex.caught.length}`);
}

function showDexEntry(id) {
    const sp = M.species(id);
    const caught = gameState.dex.caught.includes(id);
    const labels = ['HP', 'Attack', 'Defense', 'Sp. Atk', 'Sp. Def', 'Speed'];
    const evo = sp.evo.map(e => `${M.species(e.to).name} (${e.trigger === 'level-up' ? `Lv ${e.level}` : e.trigger === 'use-item' ? (GD.ITEMS[e.item] ? GD.ITEMS[e.item].name : e.item) : 'trade'})`).join(', ');
    openInfoModal(`#${String(id).padStart(3, '0')} ${sp.name.toUpperCase()}`, `
        <div class="dex-entry">
            <img src="${M.spriteUrl(id)}" alt="${escapeHtml(sp.name)}">
            <div>
                <p><b>${escapeHtml(sp.genus)}</b></p>
                <p>${typeChips(sp.types)}</p>
                <p>Height ${(sp.h / 10).toFixed(1)} m · Weight ${(sp.w / 10).toFixed(1)} kg</p>
                <p>Catch rate ${sp.rate} · ${sp.growth.replace(/-/g, ' ')} growth${sp.gender < 0 ? ' · genderless' : ` · ${Math.round(100 - sp.gender * 12.5)}% male`}</p>
                ${evo ? `<p>Evolves into: ${escapeHtml(evo)}</p>` : ''}
            </div>
        </div>
        ${caught ? `<div class="stat-bars">${sp.base.map((v, i) => `<span>${labels[i]}</span><i style="--w:${Math.min(100, v / 1.6)}%"></i><b>${v}</b>`).join('')}</div>` : '<p class="field-note">Catch it to see its base stats.</p>'}
        <div class="modal-actions" style="padding:12px 0 0;border:0"><button onclick="showPokedex()">◀ BACK TO POKEDEX</button></div>`,
    caught ? 'CAUGHT' : 'SEEN');
}

function showQuestLog() {
    const st = gameState.story;
    const rows = GD.STORY.map((ch, n) => {
        if (st.complete || n < st.chapter) {
            return `<li class="done"><span class="ico">✅</span><span>Ch ${n + 1}: ${escapeHtml(ch.title)}<span class="meta">${escapeHtml(areaName(ch.area))}</span></span><span class="progress-chip">DONE</span></li>`;
        }
        if (n > st.chapter) {
            return `<li class="locked"><span class="ico">🔒</span><span>Ch ${n + 1}: ???<span class="meta">Keep going...</span></span><span class="progress-chip">---</span></li>`;
        }
        const objs = ch.objectives.map((o, i) => `${Math.min(o.count, objectiveCount(i))}/${o.count} ${escapeHtml(o.label)}`).join('<br>');
        const bossLine = st.bossReady ? `<br>⚠ Face ${escapeHtml(bossLabel(ch))}!` : '';
        return `<li><span class="ico">⭐</span><span>Ch ${n + 1}: ${escapeHtml(ch.title)}<span class="meta">${escapeHtml(areaName(ch.area))}<br>${objs}${bossLine}</span></span><span class="progress-chip">NOW</span></li>`;
    }).join('');
    openInfoModal('📋 STORY', `<ul class="check-list">${rows}</ul>`, `${st.complete ? 7 : st.shards}/7 SHARDS`);
}

function showAchievements() {
    const s = gameState.stats;
    const p = partner();
    const awards = [
        { icon: '🥎', name: 'Gotcha!', desc: 'Catch your first Pokemon', ok: s.caught >= 1 },
        { icon: '✨', name: 'Metamorphosis', desc: 'Evolve a Pokemon', ok: s.evolutions >= 1 },
        { icon: '🧢', name: 'Trainer Tamer', desc: 'Defeat 10 trainers', ok: s.trainers >= 10 },
        { icon: '📕', name: 'Researcher', desc: 'Catch 30 different Pokemon', ok: gameState.dex.caught.length >= 30 },
        { icon: '🧭', name: 'World Traveler', desc: 'Visit all 8 areas', ok: s.areas.length >= 8 },
        { icon: '❤', name: 'Best Friends', desc: 'Max out friendship with your partner', ok: !!p && p.friendship >= 250 },
        { icon: '💎', name: 'Champion of the Prism', desc: 'Finish the story', ok: gameState.story.complete }
    ];
    const got = awards.filter(a => a.ok).length;
    openInfoModal('🏆 AWARDS', `<ul class="check-list">${awards.map(a => `
        <li class="${a.ok ? 'done' : 'locked'}">
            <span class="ico">${a.ok ? a.icon : '🔒'}</span>
            <span>${a.name}<span class="meta">${a.desc}</span></span>
            <span class="progress-chip">${a.ok ? 'GOT' : '---'}</span>
        </li>`).join('')}</ul>`, `${got}/${awards.length}`);
}

// =====================================================================
// Save / load
// =====================================================================
function saveGame(silent) {
    if (battle) {
        if (silent !== true) toast("You can't save during a battle!");
        return;
    }
    if (!gameState.team.length) return;
    const { currentWildPokemon, ...data } = gameState;
    localStorage.setItem(SAVE_KEY, JSON.stringify(data));
    if (silent !== true) toast("Game Saved!");
}

function loadGame(initial) {
    if (battle) { toast("You can't load during a battle!"); return false; }
    const saved = localStorage.getItem(SAVE_KEY);
    if (!saved) {
        if (initial !== true) toast('No save data found.');
        return false;
    }
    let parsed;
    try { parsed = JSON.parse(saved); } catch (e) { return false; }
    const fresh = freshState();
    const oldVersion = parsed.version || 1;
    Object.keys(gameState).forEach(k => delete gameState[k]);
    Object.assign(gameState, fresh, parsed, {
        player: { ...fresh.player, ...parsed.player },
        inventory: { ...fresh.inventory, ...parsed.inventory },
        story: { ...fresh.story, ...(oldVersion >= 2 ? parsed.story : {}) },
        stats: { ...fresh.stats, ...parsed.stats },
        dex: { ...fresh.dex, ...(parsed.dex || {}) },
        currentWildPokemon: null,
        version: SAVE_VERSION
    });
    delete gameState.animation;
    delete gameState.history;
    if (oldVersion < 2 || !GD.AREAS[gameState.location]) {
        gameState.location = 'meadow';
        gameState.unlocked = ['meadow'];
    }
    gameState.unlocked = [...new Set(['meadow', gameState.location, ...gameState.unlocked])];
    gameState.team = (parsed.team || []).map(M.migrate).filter(Boolean);
    gameState.box = (parsed.box || []).map(M.migrate).filter(Boolean);
    if (!gameState.player.char) gameState.player.char = 'red';
    // Older saves: your first Pokemon becomes your story partner
    const st = gameState.story;
    if (!st.partnerUid || !gameState.team.concat(gameState.box).some(m => m.uid === st.partnerUid)) st.partnerUid = gameState.team[0] ? gameState.team[0].uid : null;
    if (!st.starter) {
        const p = partner();
        const line = p && GD.STARTERS.find(s => (s.id === 25 ? [25, 26] : [s.id, s.id + 1, s.id + 2]).includes(p.id));
        st.starter = line ? line.id : 25;
    }
    st.bonds = st.bonds || {};
    gameState.team.concat(gameState.box).forEach(m => markCaught(m.id));
    if (!gameState.stats.areas.includes(gameState.location)) gameState.stats.areas.push(gameState.location);
    if (!gameState.team.length) return false;
    // Restore the saved area (only once the scene is running)
    if (initial !== true && Scene.biome().name && Scene.biome().id !== gameState.location) Scene.setBiome(gameState.location);
    updateUI();
    if (initial !== true) toast("Game Loaded!");
    return true;
}

function newAdventure() {
    if (confirm("Are you sure? This will erase your current progress.")) {
        localStorage.removeItem(SAVE_KEY);
        location.reload();
    }
}

// =====================================================================
// Auto Play: explores and battles on its own until stopped
// =====================================================================
let autoPlay = false;
let autoRun = 0;
async function simulateAdventure() {
    autoPlay = !autoPlay;
    const run = ++autoRun;
    elements.autoIndicator.hidden = !autoPlay;
    if (elements.autoPlayBtn) elements.autoPlayBtn.querySelector('.lbl').textContent = autoPlay ? 'Stop Auto' : 'Auto Play';
    logStory(autoPlay ? "Auto Play on. Sit back and watch!" : "Auto Play off.");
    if (Dialogue.isOpen()) Dialogue.advance();
    let steps = 0;
    while (autoPlay && run === autoRun && steps < 80) {
        await wait(900);
        if (!autoPlay || run !== autoRun) break;
        if (actionRunning || Scene.isBusy() || Dialogue.isOpen() || promptOpen) continue;
        steps++;
        const me = active();
        const inv = gameState.inventory;
        if (battle) {
            const foe = foeMon();
            const eng = battle.engine;
            const med = ['hyperpotions', 'superpotions', 'potions'].find(k => inv[k] > 0);
            const ball = ['ultraballs', 'greatballs', 'pokeballs'].find(k => inv[k] > 0);
            if (me.hp < me.maxHp * 0.25 && med) battleItem(med);
            else if (eng.canCatch && ball && foe.hp / foe.maxHp < 0.4 && Math.random() < 0.6) throwBall(ball);
            else useMove(bestMove());
        } else if (!healthy().length || (me && me.hp < me.maxHp * 0.3 && !inv.potions)) {
            visitPokemonCenter();
        } else if (me && me.hp < me.maxHp * 0.35 && inv.potions) {
            usePotion('potions');
        } else {
            const ch = currentChapter();
            if (ch && gameState.location !== ch.area && gameState.unlocked.includes(ch.area)) travelTo(ch.area);
            else if (ch && ch.objectives.some((o, i) => o.type === 'search' && objectiveCount(i) < o.count) && Math.random() < 0.4) searchForSecrets();
            else enhancedExploreArea();
        }
    }
    if (autoPlay && run === autoRun) simulateAdventure(); // step limit reached: switch off
}

// =====================================================================
// Chat input: known commands run directly, anything else goes to the AI
// =====================================================================
const COMMANDS = {
    help: () => showHelp(),
    explore: () => enhancedExploreArea(),
    search: () => searchForSecrets(),
    map: () => showMap(),
    story: () => showQuestLog(),
    dex: () => showPokedex(),
    pokedex: () => showPokedex(),
    fight: () => attack(),
    attack: () => attack(),
    catch: () => catchPokemon(),
    run: () => runAway(),
    heal: () => visitPokemonCenter(),
    center: () => visitPokemonCenter(),
    mart: () => showPokeMart(),
    shop: () => showPokeMart(),
    bag: () => checkInventory(),
    potion: () => (battle ? battleItem('potions') : usePotion('potions')),
    team: () => showPokemonManager(),
    trade: () => showTradingPost(),
    quests: () => showQuestLog(),
    awards: () => showAchievements(),
    save: () => saveGame(),
    load: () => loadGame(),
    menu: () => toggleStartMenu(),
    auto: () => simulateAdventure()
};

function handleInput(event) {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    const word = elements.playerInput.value.trim().toLowerCase();
    if (COMMANDS[word]) enhancedProcessPlayerInput();
    else handleAIChat();
}

function enhancedProcessPlayerInput() {
    const raw = elements.playerInput.value.trim();
    if (!raw) {
        showHelp();
        return;
    }
    const word = raw.toLowerCase().split(/\s+/)[0];
    addChatMessage('Player: ' + raw);
    elements.playerInput.value = '';
    if (COMMANDS[word]) {
        addChatMessage(`System: Running "${word}".`);
        COMMANDS[word]();
    } else {
        addChatMessage(`System: Unknown command "${word}". Type HELP to see commands, or press ASK AI.`);
    }
}

function showHelp() {
    const rows = [
        ['EXPLORE', 'Walk on: wild Pokemon, trainers, items, story'],
        ['SEARCH', 'Look for clues and hidden items'],
        ['MAP', 'Travel to unlocked areas'],
        ['FIGHT / CATCH / RUN', 'Battle actions'],
        ['BAG / POTION', 'Items, medicine and evolution stones'],
        ['TEAM / TRADE / DEX', 'Your Pokemon, trades and the Pokedex'],
        ['MART / HEAL', 'Shop, or visit the Pokemon Center'],
        ['STORY / AWARDS', 'Track your progress'],
        ['SAVE / LOAD / AUTO', 'System']
    ];
    openInfoModal('🎮 COMMANDS', `<p style="margin-top:0">Type a command and press COMMAND (or Enter). Anything else is sent to the Professor.</p>
        <div class="help-grid">${rows.map(([c, d]) => `<code>${c}</code><span>${d}</span>`).join('')}</div>`);
}

// AI Chat
async function handleAIChat() {
    const input = elements.playerInput.value;
    if (!input) return;
    
    addChatMessage("Player: " + input);
    elements.playerInput.value = '';
    elements.aiChatThinking.style.display = 'block';
    
    // Check for Real AI Key
    const apiKey = localStorage.getItem('gemini_api_key');
    let response;
    
    if (apiKey) {
        try {
            response = await fetchGeminiResponse(apiKey, input);
        } catch (e) {
            console.error("AI Error Details:", e);
            response = "AI Error: " + e.message + " | Using offline fallback. " + generateAIResponse(input.toLowerCase());
        }
    } else {
        // Fallback to Offline Rules
        response = generateAIResponse(input.toLowerCase());
        // Add hint
        if (Math.random() < 0.3) response += " (Add an API Key in Settings for smarter answers!)";
    }
    
    elements.aiChatThinking.style.display = 'none';
    addChatMessage("Prof. Oak: " + response);
}

async function fetchGeminiResponse(apiKey, userPrompt) {
    const url = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent';
    const maxRetries = 3;
    let lastError;
    
    const systemContext = `You are Professor Oak, a Pokemon researcher. 
    Current Game State: 
    - Player: ${gameState.player.name} (Lv ${gameState.player.level})
    - Team: ${gameState.team.map(p => p.name + " (Lv " + p.level + ", " + p.types.join("/") + ")").join(", ")}
    - Inventory: ${gameState.inventory.pokeballs} Pokeballs, ${gameState.inventory.potions} Potions.
    - Location: ${areaName(gameState.location)}
    - Story: ${currentChapter() ? `Chapter ${gameState.story.chapter + 1} "${currentChapter().title}" - objectives: ${currentChapter().objectives.map(o => o.label).join(', ')}` : 'Story complete (Champion of the Prism).'}
    - Partner Pokemon: ${partner() ? partner().name + ' (' + partner().species + ')' : 'none'}
    Story background: strange violet lights and Prism Shards are making Pokemon frenzied; Team Eclipse (leader Nyx) is collecting the shards. The player's rival is Kai.
    Give accurate Pokemon facts (types, evolutions, moves) consistent with the main series games.
    
    Answer the user's question about Pokemon, strategy, or the current game state briefly and in character. 
    Keep it under 2 sentences if possible. Be helpful and encouraging.`;

    for (let attempt = 0; attempt < maxRetries; attempt++) {
        try {
            const response = await fetch(url, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'x-goog-api-key': apiKey
                },
                body: JSON.stringify({
                    contents: [{
                        parts: [{
                            text: systemContext + "\n\nUser: " + userPrompt
                        }]
                    }]
                })
            });

            if (!response.ok) {
                const errorData = await response.json().catch(() => ({}));
                const status = response.status;
                const message = errorData.error?.message || response.statusText || 'Unknown error';

                if ((status === 503 || status === 429) && attempt < maxRetries - 1) {
                    const delay = 500 * (attempt + 1);
                    await new Promise(resolve => setTimeout(resolve, delay));
                    continue;
                }

                throw new Error(`API Request Failed: ${status} ${response.statusText} - ${message}`);
            }
            
            const data = await response.json();
            if (!data.candidates || !data.candidates[0] || !data.candidates[0].content) {
                 throw new Error("Invalid API Response format");
            }
            return data.candidates[0].content.parts[0].text;
        } catch (error) {
            lastError = error;
            if (attempt < maxRetries - 1) {
                const delay = 500 * (attempt + 1);
                await new Promise(resolve => setTimeout(resolve, delay));
                continue;
            }
        }
    }

    if (lastError) {
        throw lastError;
    }

    throw new Error("AI is temporarily unavailable. Please try again in a moment.");
}

function generateAIResponse(text) {
    // Greetings
    if (text.includes("hello") || text.includes("hi") || text.includes("hey")) {
        return "Hello there! Welcome to the world of Pokemon!";
    }
    
    // Game Mechanics
    if (text.includes("catch") || text.includes("ball")) {
        return "To catch a Pokemon, weaken it first! Status conditions like Sleep help too.";
    }
    if (text.includes("battle") || text.includes("fight")) {
        return "Pokemon grow stronger through battle. Remember to watch your HP!";
    }
    if (text.includes("heal") || text.includes("potion") || text.includes("center")) {
        return "You can heal at the Pokemon Center or use Potions from your bag.";
    }
    if (text.includes("money") || text.includes("cash")) {
        return "You earn money by winning battles or finding it while exploring.";
    }
    
    // Type Matchups (Simplified)
    if (text.includes("type") || text.includes("weak")) {
        if (text.includes("fire")) return "Fire is weak to Water and Ground.";
        if (text.includes("water")) return "Water is weak to Electric and Grass.";
        if (text.includes("grass")) return "Grass is weak to Fire and Flying.";
        if (text.includes("electric")) return "Electric is weak to Ground.";
        return "Types are crucial! Water beats Fire, Fire beats Grass, and Grass beats Water.";
    }
    
    // Specific Pokemon
    if (text.includes("pikachu")) return "Ah, Pikachu! An Electric-type mouse Pokemon. Very cute and strong!";
    if (text.includes("charizard")) return "Charizard is a powerful Fire/Flying type. It evolves from Charmander.";
    if (text.includes("mewtwo")) return "Mewtwo... a legendary Pokemon created by science. Very dangerous.";
    
    // Simulation / Features
    if (text.includes("sim") || text.includes("auto")) {
        return "You can use the 'Auto Play' feature in the Start Menu to let me handle the adventure for a bit!";
    }
    
    // Default / "Rubbish" Handler
    const defaults = [
        "That's interesting! Tell me more about your journey.",
        "I'm studying Pokemon behavior right now. Did you know they have different natures?",
        "Have you checked your Pokedex lately? There are so many to discover!",
        "Remember, the bond between trainer and Pokemon is the source of true power."
    ];
    return defaults[Math.floor(Math.random() * defaults.length)];
}

function addChatMessage(text) {
    const div = document.createElement('div');
    div.className = 'ai-message ' + (text.startsWith('Player:') ? 'from-player' : text.startsWith('System:') ? 'from-system' : 'from-prof');
    div.textContent = text.startsWith('Player: ') ? text.slice(8) : text;
    elements.aiChatDisplay.appendChild(div);
    elements.aiChatDisplay.scrollTop = elements.aiChatDisplay.scrollHeight;
}
