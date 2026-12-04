// =====================================================================
// Pokemon AI Adventure - game flow
// New game setup, story & dialogue, exploration, encounters, battles,
// items, Pokedex and saves. Rules: game/battle.js + game/pokemon.js.
// Rendering: scene/*.js.
// =====================================================================
const GD = window.GameData;
const M = window.Mon;
const BE = window.BattleEngine;
const W = window.World;
const SAVE_KEY = 'pokemonSave';
const SAVE_VERSION = 3;
const MAX_TEAM = 6;
const AURA = '#b06aff';

// Trainer sprites come from a host without CORS, so give the scene their measured bounds
for (const [key, bounds] of Object.entries(GD.SPRITE_BOUNDS)) Scene.registerSprite(GD.SPRITE(key), bounds);

// Wandering trainers (themed rosters per class and area) live in game/world.js.
// Prize money = base payout x level of their last Pokemon, as in the games.
const TRAINERS = W.TRAINERS;
Object.values(TRAINERS).forEach(t => { if (t.bounds) Scene.registerSprite(GD.SPRITE(t.sprite), t.bounds); });
// Blackout penalty base by story progress (like badge count in the games)
const BLACKOUT_BASE = [8, 16, 24, 36, 48, 64, 80, 100, 120];

function freshState() {
    return {
        version: SAVE_VERSION,
        player: { name: 'Ash', char: 'red', level: 1, exp: 0, expToNextLevel: 100, money: 500, sprite: GD.SPRITE('red') },
        team: [],
        box: [],
        inventory: Object.fromEntries(Object.keys(GD.ITEMS).map(k => [k, 0])),
        location: 'meadow',
        unlocked: ['meadow'],
        story: { chapter: 0, progress: {}, introSeen: {}, bossReady: false, complete: false, shards: 0, lens: false, starter: null, partnerUid: null, bonds: {}, rod: false, fossils: [], objV: 2, careCh: -1 },
        stats: { battles: 0, wins: 0, caught: 0, areas: ['meadow'], evolutions: 0, trainers: 0, playSec: 0, started: Date.now(), acts: {}, rescued: 0, quests: 0 },
        dex: { seen: [], caught: [] },
        // this save's own world: wild Pokemon per area, boss teams, side requests
        seed: 0,
        world: null,
        requests: {},
        areaStats: {},
        outbreak: null,
        // Quest Board (game/quests.js) and the last activity (game/activities.js)
        board: null,
        lastAct: null,
        currentWildPokemon: null
    };
}

// Make sure this save has its own world (older saves get one the first time they load)
function ensureWorld() {
    if (!gameState.world || !gameState.world.pools) {
        gameState.seed = gameState.seed || W.newSeed();
        gameState.world = W.generate(gameState.seed, GD.STORY);
    }
    // worlds made before an area (or chapter) existed get it filled in from the same seed
    const w = gameState.world;
    if (W.ORDER.some(a => !w.pools[a]) || (w.bosses || []).length < GD.STORY.length) {
        const fresh = W.generate(gameState.seed || W.newSeed(), GD.STORY);
        for (const a of W.ORDER) {
            if (!w.pools[a]) w.pools[a] = fresh.pools[a];
            w.requests = w.requests || {};
            if (w.requests[a] == null) w.requests[a] = fresh.requests[a];
        }
        w.bosses = (w.bosses || []).concat(fresh.bosses.slice((w.bosses || []).length));
    }
    gameState.requests = gameState.requests || {};
    gameState.areaStats = gameState.areaStats || {};
    return gameState.world;
}
const areaPool = id => (gameState.world && gameState.world.pools[id]) || GD.AREAS[id].pool;

// ---------------------------------------------------------------- time of day
// Like the Gold/Silver games, some Pokemon keep their own hours. Pokedex lore: Oddish
// wanders at night sowing seeds, Venonat is drawn to lights at night, Meowth is
// nocturnal, Zubat and Gastly avoid daylight, Clefairy gather under the moon.
// Bugs and birds are busiest in the morning and roost after dark.
const NOCTURNAL = { 19: 1.6, 20: 1.6, 35: 2.5, 36: 2, 39: 1.5, 40: 1.5, 41: 2.5, 42: 2.5, 43: 3, 44: 2, 45: 1.5, 46: 1.4, 47: 1.4, 48: 3, 49: 2.5, 52: 3, 53: 2.5, 92: 3, 93: 3, 94: 3, 96: 2.5, 97: 2 };
const DIURNAL = { 10: 0.15, 11: 0.15, 12: 0.25, 13: 0.15, 14: 0.15, 15: 0.25, 16: 0.3, 17: 0.3, 18: 0.4, 21: 0.3, 22: 0.4, 25: 0.6, 26: 0.6, 58: 0.5, 69: 0.4, 70: 0.4, 77: 0.5, 78: 0.5, 84: 0.4, 85: 0.4, 123: 0.5, 127: 0.5 };
const MORNING = { 10: 1.8, 11: 1.5, 12: 1.3, 13: 1.8, 14: 1.5, 15: 1.3, 16: 1.4, 17: 1.2, 21: 1.3, 69: 1.3 };
// who comes out after dark even if they don't live here in the daytime
const NIGHT_VISITORS = {
    meadow: [[43, 'u'], [92, 'r']], forest: [[48, 'c'], [41, 'u'], [92, 'u']], coast: [[41, 'u'], [92, 'r']],
    canyon: [[41, 'c'], [92, 'u']], marsh: [[92, 'u'], [43, 'u']], snow: [[41, 'u'], [35, 'r']]
};
const timePhase = area => (SK.DayCycle ? SK.DayCycle.phaseAt(area) : 'day');
// dark enough for night-time evolutions (Umbreon): after dusk, or somewhere the sun never reaches
const isNightNow = () => ['night', 'cave', 'hollow'].includes(timePhase(gameState.location)) || (!!SK.DayCycle && SK.DayCycle.nightK() > 0.5);
function timeMul(id, phase) {
    if (phase === 'night') return NOCTURNAL[id] || DIURNAL[id] || 1;
    if (phase === 'evening') return 1 + ((NOCTURNAL[id] || DIURNAL[id] || 1) - 1) * 0.5;
    if (phase === 'morning') return MORNING[id] || (NOCTURNAL[id] ? 0.5 : 1);
    if (phase === 'day') return NOCTURNAL[id] ? 0.5 : 1;
    return 1; // the cave keeps no hours
}
// the area's wild Pokemon right now: [id, rarity, weight multiplier, nightOnly]
function timedPool(areaId) {
    const ph = timePhase(areaId);
    const pool = areaPool(areaId).map(([id, r]) => [id, r, timeMul(id, ph), false]);
    if (ph === 'night' && areaId !== 'night') {
        for (const [id, r] of NIGHT_VISITORS[areaId] || []) if (!pool.some(p => p[0] === id)) pool.push([id, r, 1, true]);
    }
    return pool;
}

// ---------------------------------------------------------------- Pokemon in the scenery
// Only Pokemon that can come and go naturally are shown in the background
// (scene/scenery.js): fish and water Pokemon swim in the open sea and dive, ghosts fade
// in and out after dark, and Koffing and Magnemite drift slowly across the sky line.
// Land Pokemon are never shown far off (they would have to pop out of the ground);
// you meet them up close instead, walking in from the side.
const SWIMMERS = [129, 130, 118, 119, 72, 73, 116, 117, 120, 121, 90, 91, 86, 87, 131, 138, 139, 140, 141, 147, 148];
const AMPHIBIANS = [7, 8, 9, 54, 55, 60, 61, 62, 79, 80];
const GHOSTS = [92, 93, 94];
const HOVERERS = [109, 110, 81, 82];
const BATS = [41, 42];
const OPEN_WATER = ['coast'];
const SEA_LIFE = [129, 129, 129, 129, 72, 72, 116, 118, 120, 90, 130];
// bugs that live on the wing (Beedrill, Venomoth...) arrive and leave by flying
const FLUTTER = [12, 15, 49, 123];
// pond and river Pokemon (Poliwag, Goldeen) don't swim out in the open sea
const FRESHWATER = [60, 61, 62, 118, 119];
function sceneryKind(id, area, night) {
    if (SWIMMERS.includes(id) || AMPHIBIANS.includes(id)) return OPEN_WATER.includes(area) && !FRESHWATER.includes(id) ? 'swim' : null;
    if (GHOSTS.includes(id)) return night ? 'float' : null;
    if (HOVERERS.includes(id)) return 'drift';
    return null;
}
// how a Pokemon you spot up close arrives and leaves
function sightKind(id, area) {
    if (SWIMMERS.includes(id)) return OPEN_WATER.includes(area) ? 'swim' : null;
    if (AMPHIBIANS.includes(id)) return OPEN_WATER.includes(area) ? 'swim' : 'walk';
    if (GHOSTS.includes(id)) return 'float';
    if (HOVERERS.includes(id)) return 'hover';
    return BATS.includes(id) || FLUTTER.includes(id) || M.species(id).types.includes('flying') ? 'fly' : 'walk';
}
if (SK.Wildlife) {
    SK.Wildlife.source = area => {
        if (!GD.AREAS[area]) return [];
        const ph = timePhase(area), night = ph === 'night' || area === 'cave';
        const ids = timedPool(area).filter(([, r, w]) => r !== 'r' && w >= 0.6).map(([id]) => id);
        if (OPEN_WATER.includes(area)) ids.push(...SEA_LIFE);
        return ids.map(id => ({ id, url: M.spriteUrl(id, false, false), kind: sceneryKind(id, area, night) })).filter(w => w.kind);
    };
}
// A wild Pokemon that can be met on land (no fish flopping out of the grass)
function landEncounter(loc, opts) {
    let enc = rollEncounter(loc, opts);
    for (let i = 0; i < 8 && !sightKind(enc.id, 'meadow'); i++) enc = rollEncounter(loc, { noRare: true });
    return enc;
}
function areaStat(id) {
    gameState.areaStats = gameState.areaStats || {};
    return gameState.areaStats[id] || (gameState.areaStats[id] = { wins: 0, trainers: 0, finds: 0, caught: 0 });
}

// The boss team this save drew for a chapter, as [[species, level], ...]
function bossVariant(n) {
    const b = GD.STORY[n].boss;
    const list = b.teams || b.options.map(o => [o]);
    const i = (gameState.world && gameState.world.bosses && gameState.world.bosses[n]) || 0;
    return list[Math.min(i, list.length - 1)];
}
// Bosses are a little tougher than the base data from chapter 1 on
const bossBump = n => (n >= 2 ? 2 : n >= 1 ? 1 : 0);
function bossTeam(n) {
    return bossVariant(n).map(([sid, base]) => {
        const lvl = base + bossBump(n);
        return [sid === 'RIVAL' ? GD.rivalSpecies(gameState.story.starter || 25, lvl) : sid, lvl];
    });
}
function guardianName(n) {
    const ch = GD.STORY[n];
    return ch && ch.boss.kind === 'guardian' ? M.species(bossTeam(n)[0][0]).name : '';
}
// Kai's most recent team level up to chapter n (for {rivalmon})
function rivalLevel(n) {
    for (let i = n; i >= 0; i--) {
        const e = bossVariant(i).find(t => t[0] === 'RIVAL');
        if (e) return e[1] + bossBump(i);
    }
    return 5;
}
const chapterIndex = () => Math.min(gameState.story.chapter, GD.STORY.length - 1);

// Story text tokens: {name} {partner} {cry} {rivalmon} {guardian} {lead} {wild} {wild2}
function fillText(text, n = chapterIndex()) {
    const p = partner();
    const lead = gameState.team[0];
    const commons = areaPool(gameState.location || 'meadow').filter(([, r]) => r === 'c').map(([id]) => M.species(id).name);
    return String(text)
        .replace(/\{name\}/g, gameState.player.name)
        .replace(/\{partner\}/g, p ? p.name : 'your partner')
        .replace(/\{cry\}/g, p ? GD.cry(p.id, M.species(p.id).name) : '...')
        .replace(/\{rivalmon\}/g, M.species(GD.rivalSpecies(gameState.story.starter || 25, rivalLevel(n))).name)
        .replace(/\{guardian\}/g, guardianName(n) || 'Pokemon')
        .replace(/\{lead\}/g, lead ? lead.name : 'Pokemon')
        .replace(/\{wild\}/g, commons[0] || 'Pokemon')
        .replace(/\{wild2\}/g, commons[1] || commons[0] || 'Pokemon');
}

// Game State (saved) + the current battle (runtime only)
const gameState = freshState();
let battle = null;
const pendingEvolutions = [];
const pendingBonds = [];
const pendingScenes = [];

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

function markSeen(id) {
    if (gameState.dex.seen.includes(id)) return;
    gameState.dex.seen.push(id);
    if (gameStarted) Quests.event('seen', { id });
}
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
    const ch = currentChapter();
    logStory('Tap GUIDE any time to see what to do next.');
    const away = ch && ch.area !== gameState.location && gameState.unlocked.includes(ch.area);
    logStory(`You are in ${areaName(gameState.location)}.${away ? ` Your story continues in ${areaName(ch.area)}: open the MAP to travel there.` : ''}`);
    logStory(ch ? `Welcome back, ${gameState.player.name}! Chapter ${gameState.story.chapter + 1}: ${fillText(ch.goal)}`
        : `Welcome back, Champion ${gameState.player.name}! The whole region is open.`);
    enterGame();
}

function newGameFromTitle() {
    if (hasSave && !confirm('Start a new adventure? Your saved progress will be erased.')) return;
    openNewGame();
}

// Put the scene where the save says you are: the right area, the same spot on its
// road, and the same time of day. Used when continuing and when loading from the menu.
function syncSceneToSave() {
    if (!GD.AREAS[gameState.location]) gameState.location = 'meadow';
    if (Scene.biome().id !== gameState.location) Scene.setBiome(gameState.location, false);
    if (SK.Journey) {
        SK.Journey.restore(gameState.journey);
        const S = Scene._state;
        if (S) {
            const camX = SK.Journey.startX(gameState.location), dy = SK.Journey.startY(gameState.location, S.B);
            Object.assign(S, { camX, dy, pdy: dy, camSnap: true });
            // loading while indoors: you'll step out at the saved spot
            if (S.mode === 'inside' && S.outside) Object.assign(S.outside, { camX, dy, pdy: dy });
        }
    }
}

function enterGame() {
    if (gameStarted) return;
    gameStarted = true;
    // the clock and where you were standing in each area carry over from the save
    syncSceneToSave();
    if (SK.DayCycle) {
        SK.DayCycle.h = typeof gameState.clock === 'number' ? gameState.clock : 8;
        SK.DayCycle.running = true;
    }
    if (SK.Journey) SK.Journey.onPlace = (area, name) => { if (area === gameState.location) logStory(`You reach ${name}.`); };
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
        Quests.ensure();
        renderObjectives();
        await runAction(playChapterIntro);
        if (typeof Roam !== 'undefined') Roam.hint();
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
    Object.assign(gameState.inventory, { pokeballs: 5, potions: 2 });
    const mon = M.create(setup.starter, 5, { owned: true, nickname: nick });
    gameState.team = [mon];
    gameState.story.starter = setup.starter;
    gameState.story.partnerUid = mon.uid;
    gameState.seed = W.newSeed();
    ensureWorld();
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

function openInfoModal(title, html, chip, icon) {
    elements.infoTitle.innerHTML = (icon && window.Icons ? Icons.svg(icon) : '') + escapeHtml(title);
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
function promptChoice(title, html, chip, icon) {
    return new Promise(resolve => {
        openInfoModal(title, html, chip, icon);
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
    return localStorage.getItem(CHAT_KEY) || 'open';
}

function applyChatState(state) {
    document.body.classList.toggle('chat-collapsed', state === 'collapsed');
    document.body.classList.toggle('chat-off', state === 'off');
    const btn = $('chat-collapse-btn');
    if (btn) {
        btn.setAttribute('aria-expanded', String(state === 'open'));
        btn.setAttribute('aria-label', state === 'open' ? 'Collapse Professor Chat' : 'Expand Professor Chat');
    }
    if (state === 'off' && document.body.classList.contains('tab-chat')) setSideTab('log');
    if (window.Scene) Scene.resize();
}

// Phones: the log and the Professor share one panel, switched by tabs
const isPhone = () => window.matchMedia('(max-width: 600px), (orientation: landscape) and (max-height: 520px)').matches;
const portraitPhone = window.matchMedia('(max-width: 600px) and (orientation: portrait)');
elements.objectiveBar.open = !portraitPhone.matches;
portraitPhone.addEventListener('change', e => { elements.objectiveBar.open = !e.matches; });
function setSideTab(tab) {
    const chat = tab === 'chat' && chatState() !== 'off';
    document.body.classList.toggle('tab-chat', chat);
    const tl = $('tab-log'), tc = $('tab-chat');
    if (tl) tl.setAttribute('aria-selected', String(!chat));
    if (tc) {
        tc.setAttribute('aria-selected', String(chat));
        if (chat) tc.querySelector('.tab-dot').hidden = true;
    }
    if (chat) {
        if (chatState() === 'collapsed') setChatState('open');
        elements.aiChatDisplay.scrollTop = elements.aiChatDisplay.scrollHeight;
    } else {
        elements.storyText.scrollTop = 0;
        elements.storyText.parentElement.scrollTop = 0;
    }
}

// Light haptics on phones that support it (encounters, level ups, catches)
function haptic(pattern) {
    const tapped = !navigator.userActivation || navigator.userActivation.hasBeenActive;
    try { if (settings.vibrate && navigator.vibrate && tapped && isPhone()) navigator.vibrate(pattern); } catch (e) { /* unsupported */ }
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
    toast(next === 'off' ? 'Professor Chat hidden. Turn it back on in MENU > OPTIONS.' : 'Professor Chat is back!');
}
applyChatState(chatState());

// Options (saved in this browser): text speed, battle speed, vibration, chat, AI key
const SETTINGS_KEY = 'ui.settings';
const settings = Object.assign({ text: 'mid', battle: 'normal', vibrate: true, music: true, sfx: true }, (() => {
    try { return JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}'); } catch (e) { return {}; }
})());
const TEXT_SPEED = { slow: [1, 45], mid: [2, 26], fast: [4, 18], instant: [9999, 10] };

function setSetting(key, value) {
    settings[key] = value;
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    renderOptions();
}

function openSettings() {
    renderOptions();
    showModal(elements.settingsModal);
}

function closeSettings() {
    hideModal(elements.settingsModal);
}

function renderOptions() {
    const body = $('options-body');
    if (!body) return;
    const seg = (key, opts, cur) => `<div class="seg" role="group">${opts.map(([v, label]) =>
        `<button class="${cur === v ? 'on' : ''}" aria-pressed="${cur === v}" onclick="${key}(${JSON.stringify(v).replace(/"/g, '&quot;')})">${label}</button>`).join('')}</div>`;
    const hasKey = !!localStorage.getItem('gemini_api_key');
    body.innerHTML = `
        <div class="opt-row"><div><b>TEXT SPEED</b><small>How fast story text appears</small></div>
            ${seg("setSetting.bind(null,'text')", [['slow', 'SLOW'], ['mid', 'MID'], ['fast', 'FAST'], ['instant', 'NOW']], settings.text)}</div>
        <div class="opt-row"><div><b>BATTLE SPEED</b><small>Pause between battle messages</small></div>
            ${seg("setSetting.bind(null,'battle')", [['normal', 'NORMAL'], ['fast', 'FAST']], settings.battle)}</div>
        <div class="opt-row"><div><b>MUSIC</b><small>Tunes for exploring and battles</small></div>
            ${seg("setSetting.bind(null,'music')", [[true, 'ON'], [false, 'OFF']], settings.music)}</div>
        <div class="opt-row"><div><b>SOUND EFFECTS</b><small>Cries, moves, footsteps and nature</small></div>
            ${seg("setSetting.bind(null,'sfx')", [[true, 'ON'], [false, 'OFF']], settings.sfx)}</div>
        <div class="opt-row"><div><b>PROFESSOR CHAT</b><small>Show the AI chat panel</small></div>
            ${seg('setChatEnabled', [[true, 'ON'], [false, 'OFF']], chatState() !== 'off')}</div>
        <div class="opt-row"><div><b>VIBRATION</b><small>Phones: buzz on encounters and catches</small></div>
            ${seg("setSetting.bind(null,'vibrate')", [[true, 'ON'], [false, 'OFF']], settings.vibrate)}</div>
        <div class="opt-key">
            <label class="field-label" for="api-key-input">AI PROFESSOR (GOOGLE GEMINI API KEY)</label>
            <div class="key-row"><input type="password" id="api-key-input" class="field-input" placeholder="AIza..." autocomplete="off" value="">
                <button class="primary" onclick="saveSettings()">SAVE</button>${hasKey ? '<button onclick="clearApiKey()">CLEAR</button>' : ''}</div>
            <p class="field-note">${hasKey ? 'Status: <b>online</b>. The Professor answers with Gemini.' : 'Status: offline Professor. Add a key for smarter answers.'} The key is stored only in this browser.</p>
        </div>`;
    elements.apiKeyInput = $('api-key-input');
}

function setChatEnabled(on) {
    setChatState(on ? 'open' : 'off');
    renderOptions();
}

function saveSettings() {
    const input = $('api-key-input');
    const key = input ? input.value.trim() : '';
    if (!key) { toast('Paste a key first, or press CLEAR to remove the saved one.'); return; }
    localStorage.setItem('gemini_api_key', key);
    toast('API key saved. The AI Professor is online!');
    renderOptions();
}

function clearApiKey() {
    localStorage.removeItem('gemini_api_key');
    toast('API key removed. Using the offline Professor.');
    renderOptions();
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

    const fill = text => fillText(text);

    // Take the answer buttons away completely (hidden, emptied, layout class cleared)
    function hideChoices() {
        const box = elements.dialogueChoices;
        box.hidden = true;
        box.classList.remove('many');
        box.innerHTML = '';
    }

    function speaker(key) {
        if (key[0] === '@') return { name: key.slice(1).toUpperCase(), cls: 'npc' };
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
        hideChoices();
        elements.dialogue.hidden = false;
        logStory((who.name ? who.name + ': ' : '') + full);
        if (window.Sound) window.Sound.line(key, text);
        const id = ++lineId;
        return new Promise(resolve => {
            let i = 0;
            const [step, every] = TEXT_SPEED[settings.text] || TEXT_SPEED.mid;
            typer = setInterval(() => {
                i += step;
                elements.dialogueText.textContent = full.slice(0, i);
                if (i >= full.length) finishTyping();
            }, every);
            resolveLine = resolve;
            if (autoPlay) setTimeout(() => { if (id === lineId) { finishTyping(); advance(); } }, 1500);
        });
    }

    // A question with answer buttons; resolves to the chosen index (-1 if cancelled).
    // opts.auto: which answer Auto Play picks (default 0; false = the caller decides).
    // opts.who: someone asking it (their name shows, as on their lines); otherwise the game asks.
    function ask(prompt, options, opts = {}) {
        finishTyping();
        const id = ++lineId;
        full = fill(prompt);
        const who = opts.who ? speaker(opts.who) : null;
        elements.dialogueName.textContent = who ? who.name : '';
        elements.dialogueName.hidden = !(who && who.name);
        elements.dialogue.className = `dialogue-box ${who ? who.cls : 'system'} ready`;
        if (who) logStory((who.name ? who.name + ': ' : '') + full);
        elements.dialogueText.textContent = full;
        elements.dialogue.hidden = false;
        elements.dialogueChoices.innerHTML = options.map((o, i) => `<button onclick="Dialogue.pick(${i})">${escapeHtml(fill(o))}</button>`).join('');
        elements.dialogueChoices.classList.toggle('many', options.length > 3);
        elements.dialogueChoices.hidden = false;
        return new Promise(resolve => {
            pickFn = i => {
                hideChoices();
                pickFn = null;
                if (i >= 0) logStory(`> ${fill(options[i])}`);
                resolve(i);
            };
            const auto = opts.auto == null ? 0 : opts.auto;
            if (autoPlay && auto !== false) setTimeout(() => { if (id === lineId && pickFn) pickFn(Math.min(auto, options.length - 1)); }, 1200);
        });
    }

    // Change the question text while its answers stay up (timed choices)
    function setText(text) {
        full = fill(text);
        elements.dialogueText.textContent = full;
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
    document.querySelector('.visual-section').addEventListener('click', e => {
        if (!elements.dialogue.hidden && !elements.dialogue.contains(e.target)) advance();
    });
    const close = () => { finishTyping(); elements.dialogue.hidden = true; hideChoices(); };
    return {
        show, ask, advance, setText, close,
        isOpen: () => !elements.dialogue.hidden,
        isAsking: () => !!pickFn,
        pick: i => pickFn && pickFn(i),
        cancel: () => pickFn && pickFn(-1)
    };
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
    if (window.Icons) Icons.mount();
    Scene.init({ getState: () => gameState, biome: gameState.location || 'meadow' });
    Scene.start();
    updateUI();
    resolveTeamReady();
};

// Save whenever the game is put away (tab switched, app closed, phone locked)
const saveOnLeave = () => { if (gameStarted && !battle && gameState.team.length) saveGame(true); };
document.addEventListener('visibilitychange', () => { if (document.hidden) saveOnLeave(); });
window.addEventListener('pagehide', saveOnLeave);

// Play time for the Trainer Card (only while the game is on screen)
setInterval(() => {
    if (gameStarted && !document.hidden && gameState.team.length) gameState.stats.playSec = (gameState.stats.playSec || 0) + 5;
}, 5000);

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
        else if (gameStarted) saveGame(true);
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
    if (gameStarted && !battle && !Scene.isBusy() && GD.AREAS[gameState.location] && Scene.biome().id !== gameState.location) Scene.setBiome(gameState.location, false);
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
    elements.storyText.parentElement.scrollTop = 0;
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
    elements.controlPad.parentElement.dataset.mode = mode;
    if (mode === 'battle') {
        elements.controlPad.style.display = 'none';
        elements.battleControls.style.display = 'grid';
        renderBattleMenu('main');
        if (isPhone() && document.body.classList.contains('tab-chat')) setSideTab('log');
    } else {
        elements.battleControls.style.display = 'none';
        elements.controlPad.style.display = '';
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
    const title = el.querySelector('summary');
    const list = el.querySelector('ul');
    if (!ch) {
        title.textContent = '★ CHAMPION OF THE PRISM';
        list.innerHTML = `<li>Free play: every area is open. Rare Pokemon appear more often!</li>${extraObjectives().join('')}`;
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
    items.push(...extraObjectives());
    title.textContent = `CH ${st.chapter + 1} · ${ch.title.toUpperCase()}`;
    list.innerHTML = items.join('');
}

// Side request + outbreak lines for the area you are in
function extraObjectives() {
    const out = [];
    const q = areaRequest(gameState.location);
    const rs = gameState.requests[gameState.location];
    if (q && rs && rs.state === 'active') {
        const g = q.goal;
        const cur = g.type === 'level' ? (active() ? active().level : 0) : rs.n;
        const need = g.type === 'level' ? g.level : g.count;
        out.push(`<li class="side"><span>★ ${escapeHtml(q.label)}</span><b>${g.type === 'level' ? `Lv${cur}` : `${Math.min(cur, need)}/${need}`}</b></li>`);
    }
    const o = gameState.outbreak;
    if (o && o.area === gameState.location) out.push(`<li class="outbreak"><span>‼ Mass outbreak: ${escapeHtml(M.species(o.id).name)}</span></li>`);
    const parcel = Quests.deliveryHere();
    if (parcel) out.push(`<li class="quest"><span>✉ Deliver ${escapeHtml(parcel.what)}: EXPLORE here</span></li>`);
    const ready = Quests.readyCount();
    if (ready) out.push(`<li class="quest"><span>★ Quest Board: ${ready} reward${ready > 1 ? 's' : ''} to claim (MENU)</span></li>`);
    ['quest-badge', 'menu-badge'].forEach(id => { const el = $(id); if (el) { el.hidden = !ready; el.textContent = ready; } });
    return out;
}

function bossLabel(ch) {
    const b = ch.boss;
    return b.kind === 'guardian' ? `${b.title} ${guardianName(GD.STORY.indexOf(ch)).toUpperCase()}` : GD.PEOPLE[b.who].name;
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
        const who = GD.PEOPLE[ch.npc];
        const speaks = (ch.ready || []).some(l => l[0] === ch.npc);
        queueScene({
            npc: speaks && who && who.sprite ? GD.SPRITE(who.sprite) : null,
            lines: [...(ch.ready || []), ['SYS', `All objectives done! EXPLORE to face ${bossLabel(ch)}.`]],
            ctx: ch
        });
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

    if (ch.reward.shard === 7) st.champion = true;

    st.chapter++;
    st.progress = {};
    st.bossReady = false;
    const next = GD.STORY[st.chapter];
    if (next && gameState.unlocked.includes(next.area)) {
        // the story carries on in the same place (the Rocket Hideout)
        chapterCard(next.title, `CHAPTER ${st.chapter + 1}`);
        toast(`The story continues in ${areaName(next.area)}. EXPLORE to go on.`);
    } else if (next) {
        unlockArea(next.area);
        if (ch.reward.shard === 7) {
            chapterCard('The Prism is restored', 'A NEW SHADOW FALLS');
            toast(`You restored the Prism! But something stirs in ${areaName(next.area)}. Open the MAP to travel.`);
        } else {
            chapterCard(`${areaName(next.area)} unlocked`, 'NEW AREA');
            toast(`New area unlocked: ${areaName(next.area)}! Open the MAP to travel.`);
        }
    } else {
        st.complete = true;
        st.champion = true;
        GD.AREA_ORDER.forEach(unlockArea);
        chapterCard('Team Rocket has fled', 'THE END... FOR NOW');
        toast('You saved Shadow Hollow! Every area is open for free play.');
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

// Story scenes (objectives done, side requests) wait until you are back in the field
function queueScene(scene) { pendingScenes.push(scene); }

async function playBonds() {
    while (pendingScenes.length || pendingBonds.length) {
        if (pendingScenes.length) {
            const sc = pendingScenes.shift();
            if (sc.npc) await Scene.npcEnter(sc.npc);
            await Dialogue.show(sc.lines, sc.ctx || {});
            if (sc.npc) await Scene.npcLeave();
            if (sc.after) await sc.after();
        } else {
            await Dialogue.show(GD.BOND[pendingBonds.shift()]);
        }
    }
    renderObjectives();
}

// =====================================================================
// Side requests: one person per area needs a hand (different every save)
// =====================================================================
function areaRequest(area) {
    const w = gameState.world;
    if (!w || !w.requests || w.requests[area] == null || !W.REQUESTS[area]) return null;
    return W.REQUESTS[area][w.requests[area]] || null;
}
const titleName = name => name.toLowerCase().replace(/\b\w/g, c => c.toUpperCase());
const requestSprite = q => GD.SPRITE(TRAINERS[q.who] ? TRAINERS[q.who].sprite : q.who);

async function offerRequest(area) {
    const q = areaRequest(area);
    if (!q) return;
    const who = '@' + q.name;
    await Scene.npcEnter(requestSprite(q));
    await Dialogue.show(q.ask.map(t => [who, t]));
    const c = await Dialogue.ask(`${titleName(q.name)} needs a hand: ${q.label}.`, ["Sure, leave it to me!", 'Sorry, not right now']);
    if (c === 0) {
        gameState.requests[area] = { state: 'active', n: 0 };
        await Dialogue.show([[who, "Really? Thank you! I'll wait right here."]]);
        toast(`New request: ${q.label}. Check it in the JOURNAL.`);
    } else {
        gameState.requests[area] = { state: 'declined', n: 0 };
        await Dialogue.show([[who, "Oh... that's okay. I'll be around if you change your mind."]]);
    }
    await Scene.npcLeave();
    checkLevelRequest();
    renderObjectives();
}

// Progress for the active request in the area you are in
function requestEvent(type, info = {}) {
    const area = gameState.location;
    const q = areaRequest(area);
    const rs = gameState.requests[area];
    if (!q || !rs || rs.state !== 'active' || q.goal.type !== type) return;
    const g = q.goal;
    if (type === 'catch' && g.types && !(info.mon && info.mon.types.some(t => g.types.includes(t)))) return;
    rs.n = Math.min(g.count, rs.n + 1);
    if (rs.n >= g.count) requestReady(area);
    else logStory(`Request: ${q.label} (${rs.n}/${g.count})`);
    renderObjectives();
}

function checkLevelRequest() {
    const area = gameState.location;
    const q = areaRequest(area);
    const rs = gameState.requests[area];
    if (q && rs && rs.state === 'active' && q.goal.type === 'level' && active() && active().level >= q.goal.level) requestReady(area);
}

function requestReady(area) {
    const q = areaRequest(area);
    const rs = gameState.requests[area];
    rs.state = 'ready';
    toast(`Request complete! ${titleName(q.name)} wants to thank you.`);
    queueScene({ npc: requestSprite(q), lines: q.thanks.map(t => ['@' + q.name, t]), after: () => giveRequestReward(area) });
}

function giveRequestReward(area) {
    const q = areaRequest(area);
    const rs = gameState.requests[area];
    if (!q || !rs || rs.state === 'done') return;
    rs.state = 'done';
    const r = q.reward;
    if (r.money) {
        gameState.player.money += r.money;
        toast(`${titleName(q.name)} gave you $${r.money}!`);
        Scene.fx('money');
    } else if (r.item && GD.ITEMS[r.item]) {
        gameState.inventory[r.item] = (gameState.inventory[r.item] || 0) + (r.qty || 1);
        toast(`You received ${r.qty > 1 ? r.qty + ' ' : 'a '}${GD.ITEMS[r.item].name}${r.qty > 1 ? 's' : ''}!`);
        Scene.fx('item');
    }
    gameState.player.exp += 30;
    updateUI();
}

// =====================================================================
// Exploration
// =====================================================================
let battleStreak = 0; // EXPLORE steps in a row that were battles
// EXPLORE: walk on a little way by yourself, then something happens
function enhancedExploreArea() {
    if (battle) return;
    runAction(async () => {
        if (Scene.isInside()) await Scene.leave();
        const st = gameState.story;
        const ch = currentChapter();
        const here = ch && gameState.location === ch.area;
        if (here && !st.introSeen[st.chapter]) { await playChapterIntro(); return; }

        logStory(`Exploring ${Scene.biome().name}...`);
        await Scene.walk(rint(14, 18) / 10);
        if (SK.DayCycle) SK.DayCycle.advance(0.2); // each stretch of road takes a little while
        await exploreStep();
    });
}

// What happens on a stretch of road, whether you pressed EXPLORE or walked there yourself.
// opts.roam (walking by hand): the boss waits for you to press EXPLORE, and wild Pokemon
// mostly come out of the tall grass rather than jumping you on the path.
async function exploreStep(opts = {}) {
    const st = gameState.story;
    const ch = currentChapter();
    const loc = gameState.location;
    const here = ch && loc === ch.area;
    if (here && !st.introSeen[st.chapter]) { await playChapterIntro(); return; }
    const stat = areaStat(loc);
    stat.explores = (stat.explores || 0) + 1;
    // walking together builds friendship
    gameState.team.forEach(m => { if (Math.random() < 0.5) M.addFriendship(m, 1); });

    if (!ensureHealthyLead()) {
        toast("Your Pokemon are too tired to fight. Heal them with the BAG or at the Pokemon Center (MENU).");
        return;
    }
    // this map's own story moves on every few steps
    if (here && await Arcs.step()) {
        if (!battle) { await playBonds(); checkLevelUp(); saveGame(true); }
        return;
    }
    if (here && st.bossReady) {
        if (!opts.roam) { await startBossBattle(); return; }
        toast(`${bossLabel(ch)} is waiting. Press EXPLORE when your team is ready!`);
        return;
    }

    // a Quest Board parcel for someone here
    const parcel = Quests.deliveryHere();
    if (parcel) { await Quests.deliver(parcel); await playBonds(); return; }

    // someone in this area may need a hand (one request per area, different each save)
    const rs = gameState.requests[loc];
    const offer = areaRequest(loc) && stat.explores >= 2 && (!rs ? Math.random() < 0.45 : rs.state === 'declined' && Math.random() < 0.12);
    if (offer) { await offerRequest(loc); await playBonds(); return; }

    // Not every step is a battle: activities (fishing, digging, rescues, quizzes...),
    // wild Pokemon, trainers, and little events on the road. About one step in
    // three is a battle, and never more than two battles in a row.
    // Story objectives that need an activity make one more likely.
    const actP = pendingActKinds(loc).length ? 0.42 : 0.32;
    // Team Rocket grunts to beat for the story: they patrol more often
    const rocketHunt = here && !st.bossReady && ch.objectives.some((o, i) => o.type === 'rocket' && objectiveCount(i) < o.count);
    const canFight = battleStreak < 2;
    const r = Math.random();
    if (r < actP) { battleStreak = 0; await runActivity(); }
    else if (canFight && r < actP + 0.24) { battleStreak++; if (opts.roam) await wildSighting(); else await startWildBattle(); }
    else if (canFight && r < actP + (rocketHunt ? 0.42 : 0.34) && gameState.stats.battles > 1) { battleStreak++; await startTrainerBattle({ rocket: rocketHunt }); }
    else { battleStreak = 0; await randomEvent(); await playBonds(); }
}

function exploreRandomEvent() {
    enhancedExploreArea();
}

// Little things that happen on the road: partner moments, finds, news
async function randomEvent() {
    const area = gameState.location;
    const chN = Math.min(gameState.story.chapter, 7);
    const flavor = GD.FLAVOR[area] || ['A calm moment passes.'];
    const banter = W.BANTER[area] || [];
    const lead = active();
    const inv = gameState.inventory;
    const ch = currentChapter();
    const st = gameState.story;
    const partnerHere = gameState.team.some(isPartner);
    const lensHint = ch && st.lens && area === ch.area && !st.bossReady && ch.objectives.some((o, i) => o.type === 'search' && objectiveCount(i) < o.count);
    const ballKey = chN >= 4 && Math.random() < 0.3 ? 'ultraballs' : chN >= 2 && Math.random() < 0.4 ? 'greatballs' : 'pokeballs';
    const events = [
        { w: partnerHere ? 18 : 0, run: () => Dialogue.show([['PARTNER', pickOne(banter)]]) },
        { w: Arcs.has(area) ? 18 : 0, run: () => Arcs.happening() },
        { w: 4, run: () => { toast(fillText(pickOne(flavor))); Scene.fx('think'); } },
        { w: 18, run: () => wildSighting() },
        { w: 9, run: () => rustlingGrass() },
        { w: 6, run: () => followTracks() },
        { w: lensHint ? 14 : 0, run: () => Dialogue.show([['SYS', 'The Prism Lens hums softly in your pocket. There is something hidden nearby...'], ['PLAYER', "Let's SEARCH around here, {partner}."]]) },
        { w: 6, run: () => { const k = chN >= 4 ? 'superpotions' : 'potions'; inv[k]++; areaStat(area).finds++; toast(`You found a ${GD.ITEMS[k].name}!`); Scene.fx('item'); } },
        { w: 6, run: () => { const amt = rint(10, 30) * (chN + 1); gameState.player.money += amt; toast(`You found $${amt} on the path!`); Scene.fx('money'); } },
        { w: 5, run: () => { inv[ballKey]++; areaStat(area).finds++; toast(`You found a ${GD.ITEMS[ballKey].name}!`); Scene.fx('item'); } },
        { w: 9, run: () => {
            if (lead && lead.hp < lead.maxHp && lead.hp > 0) { const h = Math.min(10, lead.maxHp - lead.hp); lead.hp += h; toast(`${lead.name} found an Oran Berry and restored ${h} HP!`); Scene.fx('heal'); }
            else { M.addFriendship(lead, 3); toast(`${lead.name} found an Oran Berry and munched it happily.`); Scene.fx('item'); }
        } },
        { w: chN >= 3 ? 2 : 0, run: () => { const k = pickOne(Object.keys(GD.ITEMS).filter(k2 => GD.ITEMS[k2].stone)); inv[k]++; areaStat(area).finds++; toast(`Something glints in the dirt... a ${GD.ITEMS[k].name}!`); Scene.fx('item'); } },
        { w: gameState.outbreak ? 0 : 7, run: () => startOutbreak() },
        { w: 3, run: () => { toast(pickOne(['A flock of Pidgey flies overhead.', 'Bird Pokemon circle high above you.', 'Wings flutter past. Something is migrating.'])); Scene.fx('birds'); } },
        { w: 3, run: () => { toast('A refreshing breeze blows past. Your team looks lively!'); gameState.team.forEach(m => M.addFriendship(m, 1)); Scene.fx('breeze'); } }
    ];
    let roll = Math.random() * events.reduce((sum, e) => sum + e.w, 0);
    for (const e of events) { roll -= e.w; if (roll <= 0) { await e.run(); break; } }
    updateUI();
}

// ---------------------------------------------------------------------
// Pokemon moments on the road (EXPLORE): not every one is a battle, but
// you always get to meet a Pokemon and choose what happens.
// ---------------------------------------------------------------------
const SIGHT_DOING = {
    meadow: ['nibbling clover in the grass', 'chasing a butterfly', 'napping in a patch of sunlight'],
    forest: ['poking around between the tree roots', 'munching on fallen berries', 'peeking out from behind a stump'],
    coast: ['playing in the surf', 'digging in the warm sand', 'watching the waves roll in'],
    canyon: ['sunning itself on a warm rock', 'scratching at the red dirt', 'kicking up little clouds of dust'],
    snow: ['rolling around in the fresh snow', 'sliding down a little icy slope', 'catching snowflakes on its tongue'],
    marsh: ['splashing in a muddy puddle', 'hiding among the reeds', 'shaking rain off its back'],
    night: ['wandering in the moonlight', 'gazing up at the stars', 'nosing through the dewy grass'],
    cave: ['sniffing around the glowing crystals', 'scraping at the cave wall', 'drinking from a dripping pool'],
    hollow: ['prowling between the dead trees', 'watching you from the shadows', 'sniffing at a broken Rocket collar']
};

// A wild Pokemon in plain view: sneak up and battle it, watch it, or take a photo
async function wildSighting() {
    const loc = gameState.location;
    let enc = rollEncounter(loc, { noRare: Math.random() < 0.75 });
    for (let i = 0; i < 8 && !sightKind(enc.id, loc); i++) enc = rollEncounter(loc, { noRare: true });
    const id = enc.id, name = M.species(id).name;
    const motion = sightKind(id, loc) || 'walk';
    markSeen(id);
    await SK.Wildlife.spot(Scene._state, { id, url: M.spriteUrl(id, false, enc.shiny), kind: motion });
    const night = timePhase(loc) === 'night';
    const doing = pickOne(motion === 'swim' ? ['splashing in the shallows', 'leaping out of the waves', 'bobbing on the swell']
        : motion === 'float' || motion === 'hover' ? (night ? ['drifting through the dark', 'glowing faintly in the moonlight'] : ['drifting lazily through the air', 'hovering over the grass'])
        : motion === 'fly' ? (BATS.includes(id) ? ['flapping about restlessly', 'squeaking softly in the dark', 'resting its wings']
            : FLUTTER.includes(id) ? ['buzzing around the flowers', 'resting on a tall stalk', 'flitting about in circles']
            : ['pecking at seeds on the ground', 'preening its feathers', 'resting its wings'])
        : night && loc !== 'cave' && loc !== 'hollow' ? ['wandering in the moonlight', 'sniffing the dewy grass', 'yawning sleepily'] : SIGHT_DOING[loc] || ['wandering nearby']);
    if (enc.shiny) gameState.stats.shinySeen = (gameState.stats.shinySeen || 0) + 1;
    await Dialogue.show([['SYS', `A wild ${name} is ${doing}.${enc.shiny ? ' Its colors look unusual... it might be shiny!' : enc.rarity === 'r' ? ' You have not seen many of those around here!' : ''} It has not noticed you yet.`], ...(enc.shiny ? shinyLesson() : [])]);
    const c = await Dialogue.ask('What do you do?', ['Sneak up and battle it', 'Watch it quietly', 'Take a photo for the Professor'], { auto: Math.random() < 0.6 ? 0 : 1 });
    const chN = Math.min(gameState.story.chapter, 7);
    const battleIt = async intro => {
        SK.Wildlife.release('gone');
        Dialogue.close();
        if (!ensureHealthyLead()) { toast('Your team is too tired to battle right now.'); return; }
        await startWildBattle({ species: id, level: enc.level, shiny: enc.shiny, intro });
    };
    if (c === 0) {
        if (Math.random() < 0.72) {
            await Dialogue.show([['SYS', `You creep closer, step by careful step... the ${name} is right in front of you!`]]);
            await battleIt(`You surprised the wild ${name}!`);
        } else {
            SK.Wildlife.notice();
            await wait(500);
            SK.Wildlife.release('flee');
            await Dialogue.show([['SYS', `Snap! A twig breaks under your foot and the ${name} dashes away.`], ['PARTNER', '{cry} ({partner} looks at your feet, then at you.)']]);
        }
        return;
    }
    if (c === 1) {
        const lead = active();
        gameState.player.exp += 5;
        gameState.team.filter(isPartner).forEach(p => M.addFriendship(p, 2));
        await Dialogue.show([['SYS', `You crouch down and watch. The ${name} goes on ${doing}, completely at ease.`], ['PARTNER', '{cry} ({partner} watches too, very still and very curious.)']]);
        const r = Math.random();
        if (r < 0.28) {
            SK.Wildlife.notice();
            await Dialogue.show([['SYS', `The ${name} spots {partner}... and bounds over, eager for a battle!`]]);
            await battleIt(`The curious ${name} wants to battle!`);
            return;
        }
        if (r < 0.5 && lead) {
            if (lead.hp < lead.maxHp) {
                const h = Math.min(Math.ceil(lead.maxHp * 0.25), lead.maxHp - lead.hp);
                lead.hp += h;
                await Dialogue.show([['SYS', `Before it leaves, the ${name} nudges an Oran Berry toward ${lead.name}. ${lead.name} recovered ${h} HP!`]]);
                Scene.fx('heal');
            } else {
                M.addFriendship(lead, 3);
                await Dialogue.show([['SYS', `The ${name} and ${lead.name} sniff noses, then it trots happily away.`]]);
            }
        } else {
            await Dialogue.show([['SYS', `After a while, the ${name} wanders off. What a peaceful moment.`]]);
        }
        SK.Wildlife.release('leave');
        return;
    }
    // photo
    Scene._state.flash = { color: '#ffffff', a: 0.7, decay: 3 };
    await wait(250);
    const r = Math.random();
    if (r < 0.15) {
        SK.Wildlife.notice();
        await Dialogue.show([['SYS', `*Click!* The flash startles the ${name}, and it charges at you!`]]);
        await battleIt(`The startled ${name} attacks!`);
        return;
    }
    if (r < 0.3) {
        SK.Wildlife.release('flee');
        await Dialogue.show([['SYS', `*Click!* The ${name} jumps at the flash and scampers off. The photo is just a blur...`]]);
        return;
    }
    const pay = rint(10, 25) * (chN + 1) + (enc.rarity === 'r' ? 60 : 0) + (enc.shiny ? 200 : 0);
    giveMoney(pay, `The Professor loved your ${name} photo! He sent $${pay} for his research.`);
    await Dialogue.show([['SYS', `*Click!* A perfect shot of the ${name}${enc.shiny ? ', shiny colors and all' : ''}. You send it to the Professor.`]]);
    SK.Wildlife.release('leave');
}

// Three patches of grass rustle at once: one hides a Pokemon, one hides an item
async function rustlingGrass() {
    Scene.fx('search');
    await Dialogue.show([['SYS', pickOne(['Three patches of tall grass are rustling at once!', 'The grass ahead rustles in three different places...'])], ['PARTNER', '{cry} ({partner} perks up its ears.)']]);
    await Dialogue.ask('Which patch do you check?', ['The left one', 'The middle one', 'The right one'], { auto: rint(0, 2) });
    const r = Math.random();
    if (r < 0.5 && ensureHealthyLead()) {
        Dialogue.close();
        await startWildBattle({ intro: 'A wild Pokemon jumps out of the grass!' });
    } else if (r < 0.78) {
        const chN = Math.min(gameState.story.chapter, 7);
        const key = pickOne(chN >= 2 ? ['pokeballs', 'potions', 'greatballs'] : ['pokeballs', 'potions']);
        Dialogue.close();
        giveItem(key, 1, 'found');
        areaStat(gameState.location).finds++;
    } else {
        const enc = landEncounter(gameState.location, { noRare: true });
        const name = M.species(enc.id).name;
        const motion = sightKind(enc.id, 'meadow') || 'walk';
        markSeen(enc.id);
        // it dashes across the path; birds then take off
        await SK.Wildlife.spot(Scene._state, { id: enc.id, url: M.spriteUrl(enc.id), kind: motion === 'float' || motion === 'hover' ? motion : 'walk', flyer: motion === 'fly' });
        SK.Wildlife.notice();
        await wait(400);
        SK.Wildlife.release('flee');
        await Dialogue.show([['SYS', `A ${name} dashes across the path and zooms away! At least you got a good look at it.`]]);
    }
}

// Fresh footprints: follow them to a Pokemon (often an unusual one) or a hidden stash
async function followTracks() {
    await Dialogue.show([['SYS', pickOne(['You spot a trail of fresh footprints leading off the path.', 'Strange little tracks cross the trail here...'])], ['PARTNER', '{cry} ({partner} sniffs the tracks, tail wagging.)']]);
    const c = await Dialogue.ask('Follow the tracks?', ['Follow them', 'Stay on the path'], { auto: 0 });
    if (c !== 0) { await Dialogue.show([['SYS', 'You leave the tracks be and carry on.']]); return; }
    await Scene.walk(0.8);
    const r = Math.random();
    if (r < 0.55 && ensureHealthyLead()) {
        Dialogue.close();
        await startWildBattle({ rareBoost: 4, intro: 'The tracks lead straight to a wild Pokemon!' });
    } else if (r < 0.8) {
        Dialogue.close();
        smallGift('found');
        await Dialogue.show([['SYS', 'The tracks end at a little hollow where some Pokemon had stashed treasures. It left one behind for you!']]);
    } else {
        const enc = rollEncounter(gameState.location, { rareBoost: 3 });
        const name = M.species(enc.id).name;
        markSeen(enc.id);
        gameState.team.filter(isPartner).forEach(p => M.addFriendship(p, 2));
        await Dialogue.show([['SYS', `The tracks lead to a ${name} fast asleep under a bush. You tiptoe away and let it dream.`], ['PARTNER', '{cry} ({partner} yawns too.)']]);
    }
}

// A mass outbreak: one Pokemon shows up far more often in one area for a while
async function startOutbreak() {
    const areas = gameState.unlocked.filter(a => GD.AREAS[a]);
    const area = pickOne(areas);
    const pool = areaPool(area);
    const picks = pool.filter(([, r]) => r === 'u');
    const [id] = pickOne(picks.length ? picks : pool);
    gameState.outbreak = { area, id, left: 6 };
    const name = M.species(id).name;
    await Dialogue.show([['SYS', `Your radio crackles: "Breaking news! A mass outbreak of ${name} has been spotted in ${areaName(area)}!"`],
        ['PARTNER', area === gameState.location ? '{cry} ({partner} looks around excitedly. That is right here!)' : '{cry} ({partner} tugs at your sleeve. Want to go see?)']]);
    renderObjectives();
}

function searchForSecrets() {
    if (battle) return;
    runAction(async () => {
        if (Scene.isInside()) await Scene.leave();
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
            await playBonds();
            return;
        }
        const loc = gameState.location;
        const q = areaRequest(loc);
        const rs = gameState.requests[loc];
        if (q && rs && rs.state === 'active' && q.goal.type === 'search' && Math.random() < 0.5) {
            Scene.fx('item');
            areaStat(loc).finds++;
            toast(`You found something that belongs to ${titleName(q.name)}!`);
            requestEvent('search');
            await playBonds();
            return;
        }
        const r = Math.random();
        if (r < 0.2 && ensureHealthyLead()) {
            toast('You startled a wild Pokemon!');
            await startWildBattle({ rareBoost: 2 });
        } else if (r < 0.36) {
            const key = st.chapter >= 2 && Math.random() < 0.25 ? 'greatballs' : Math.random() < 0.5 ? 'pokeballs' : 'potions';
            gameState.inventory[key]++;
            areaStat(loc).finds++;
            toast(`You found a hidden ${GD.ITEMS[key].name}!`);
            Scene.fx('item');
        } else {
            logStory(pickOne(['You found nothing of interest.', 'Just leaves and pebbles here.', 'Nothing... but your partner found a nice stick.']));
            Scene.fx('nothing');
        }
    });
}

// GUIDE: what to do next, using this save's own Pokemon, requests and bosses
function showGuide() {
    const st = gameState.story;
    const ch = currentChapter();
    const loc = gameState.location;
    const lead = active();
    const steps = [];
    const tips = [];
    const li = (icon, html) => `<li><span class="ico">${window.Icons ? Icons.svg(icon) : ''}</span><span>${html}</span></li>`;
    if (!healthy().length) steps.push(li('center', 'Your team needs rest. Open <b>MENU > POKE CENTER</b>.'));
    else if (lead && lead.hp < lead.maxHp * 0.35) steps.push(li('potion', `${escapeHtml(lead.name)} is low on HP. Use a Potion from the <b>BAG</b> or visit the <b>POKE CENTER</b>.`));
    if (ch) {
        const n = st.chapter;
        if (loc !== ch.area) steps.push(li('map', `The story continues in <b>${escapeHtml(areaName(ch.area))}</b>. Open the <b>MAP</b> and travel there.`));
        else if (!st.introSeen[n]) steps.push(li('explore', `Press <b>EXPLORE</b> to see what is happening in ${escapeHtml(areaName(loc))}.`));
        else if (st.bossReady) {
            const team = bossTeam(n);
            const top = Math.max(...team.map(t => t[1]));
            const advice = lead && lead.level + 2 < top ? ` Your lead is Lv ${lead.level}, so train a little first.` : ' Your team looks ready!';
            steps.push(li('fight', `<b>${escapeHtml(bossLabel(ch))}</b> is waiting. EXPLORE to battle (${team.length} Pokemon, up to Lv ${top}).${advice}`));
        } else {
            ch.objectives.forEach((o, i) => {
                const cur = objectiveCount(i);
                if (cur >= o.count) return;
                let how = '';
                if (o.type === 'win') how = 'Press EXPLORE to find wild Pokemon and trainers.';
                if (o.type === 'rocket') how = 'Press EXPLORE. Rocket Grunts patrol this area.';
                if (o.type === 'search') how = 'Press SEARCH. Your Prism Lens picks up the trail.';
                if (ACT[o.type]) how = ACT[o.type].how;
                if (o.type === 'catch') {
                    const fits = areaPool(loc).filter(([pid, r]) => r !== 'r' && (!o.types || M.species(pid).types.some(t => o.types.includes(t))))
                        .map(([pid]) => (gameState.dex.seen.includes(pid) ? M.species(pid).name : '???'));
                    how = `Weaken a wild Pokemon, then CATCH.${o.types ? ` Here, try: ${[...new Set(fits)].slice(0, 4).join(', ')}.` : ''}`;
                }
                const icon = ACT[o.type] ? ACT[o.type].icon : o.type === 'search' ? 'search' : o.type === 'catch' ? 'ball' : 'fight';
                steps.push(li(icon, `<b>${escapeHtml(o.label)}</b> (${cur}/${o.count}). ${escapeHtml(how)}`));
            });
        }
    } else {
        steps.push(li('badge', 'You are the Champion of the Prism! Complete your Pokedex and help everyone in the region.'));
    }
    const q = areaRequest(loc);
    const rs = gameState.requests[loc];
    if (q && (!rs || rs.state === 'declined')) tips.push(li('journal', `Someone in ${escapeHtml(areaName(loc))} looks like they need help. Keep EXPLORING to meet them.`));
    if (q && rs && rs.state === 'active') tips.push(li('journal', `Side request: <b>${escapeHtml(q.label)}</b>.`));
    const o = gameState.outbreak;
    if (o) tips.push(li('ball', `Mass outbreak of <b>${escapeHtml(M.species(o.id).name)}</b> in ${escapeHtml(areaName(o.area))}!`));
    const ready = Quests.readyCount();
    if (ready) tips.push(li('board', `<b>${ready} Quest Board reward${ready > 1 ? 's' : ''}</b> waiting. Open <b>MENU > QUEST BOARD</b> to claim.`));
    Quests.list().filter(qq => !qq.ready && qq.kind === 'deliver').forEach(qq => tips.push(li('bag', `Parcel for <b>${escapeHtml(titleName(qq.to.name))}</b>: travel to ${escapeHtml(areaName(qq.area))} and EXPLORE.`)));
    const acts = Object.keys(ACT_AREAS[loc] || {}).filter(k => k !== 'crossroads').map(k => ACT[k].name);
    if (acts.length) tips.push(li('explore', `Things to do in ${escapeHtml(areaName(loc))} besides battling: ${escapeHtml(acts.join(', '))}. They turn up as you EXPLORE.`));
    if (lead) {
        const [lo, hi] = GD.AREAS[loc].levels;
        if (lead.level > hi + 4) tips.push(li('party', `Wild Pokemon here are Lv ${lo}-${hi}. Your lead is much stronger: great time to catch new friends.`));
    }
    if (!gameState.inventory.pokeballs && !gameState.inventory.greatballs && !gameState.inventory.ultraballs) tips.push(li('mart', 'You are out of Poke Balls. Buy more at the <b>POKE MART</b>.'));
    if (gameState.team.length < 3 && st.chapter >= 1) tips.push(li('party', 'A bigger team helps. Catch Pokemon with types your partner is weak against.'));
    const hint = pickOne(['When fishing, wait for the "!!" and tap REEL IN right away.', 'In a rescue, read the hint and pick a Pokemon whose type fits the job.', 'Dig where your partner sniffs. It is right most of the time!', 'Fossils you dig up can be revived at the Pokemon Center.', 'Super effective moves are marked SUPER in battle.', 'Status moves like Sleep Powder make catching much easier.', 'Pokemon that sit out still earn Exp from the Exp. Share.', 'The Journal tracks every request and the story so far.', 'Trainer Card shows your Prism Shards and awards.', 'Each adventure has its own wild Pokemon, so explore every area!']);
    openInfoModal('GUIDE', `<p class="guide-lead">Your Prism Lens glows. Here is what to do next:</p>
        <ul class="guide-list">${steps.join('') || li('explore', 'EXPLORE and see what you find!')}</ul>
        ${tips.length ? `<h4 class="pocket-title">ALSO</h4><ul class="guide-list">${tips.join('')}</ul>` : ''}
        <p class="field-note">TIP: ${escapeHtml(hint)}</p>`, areaName(loc).toUpperCase(), 'guide');
}
const generateAIStory = showGuide;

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
    setMapDetail(true);
    SK.RegionMap.open($('map-canvas'), mapState());
    renderMapNodes();
    renderMapInfo();
    document.querySelector('#map-modal .map-body').scrollTop = 0;
}

function setMapDetail(detailed = !$('map-viewport').classList.contains('detailed')) {
    const viewport = $('map-viewport');
    viewport.classList.toggle('detailed', detailed);
    $('map-scale').textContent = detailed ? 'SHOW FULL MAP' : 'ZOOM IN';
    if (portraitPhone.matches) {
        const area = SK.RegionMap.AREAS[mapSelected];
        viewport.scrollLeft = detailed ? viewport.scrollWidth * area.x / SK.RegionMap.W - viewport.clientWidth / 2 : 0;
    }
}

portraitPhone.addEventListener('change', () => {
    if ($('map-modal').style.display === 'flex') setMapDetail(true);
});

function mapState() {
    const ch = currentChapter();
    return { unlocked: gameState.unlocked.slice(), current: gameState.location, target: ch ? ch.area : null, selected: mapSelected, outbreak: gameState.outbreak ? gameState.outbreak.area : null };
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

// the last story chapter set in an area (Shadow Hollow has two)
const lastChapterIn = id => GD.STORY.reduce((n, c, i) => (c.area === id ? i : n), GD.AREAS[id].chapter);
function areaStatus(id) {
    const st = gameState.story;
    const ch = currentChapter();
    return {
        open: gameState.unlocked.includes(id),
        here: id === gameState.location,
        target: !!ch && ch.area === id,
        cleared: st.complete || st.chapter > lastChapterIn(id)
    };
}

function renderMapNodes() {
    const R = SK.RegionMap;
    const ico = n => (window.Icons ? Icons.svg(n) : '');
    $('map-nodes').innerHTML = R.ORDER.map(id => {
        const a = R.AREAS[id];
        const s = areaStatus(id);
        const sel = id === mapSelected;
        const cls = [s.here && 'here', !s.open && 'locked', s.cleared && 'cleared', s.target && 'target', sel && 'selected'].filter(Boolean).join(' ');
        const [c1, c2, c3] = R.tint(id);
        const name = s.open ? areaName(id) : '???';
        const rs = gameState.requests[id];
        const req = s.open && areaRequest(id) && (!rs || rs.state === 'active' || rs.state === 'declined');
        const parcel = s.open && Quests.list().some(q => !q.ready && q.kind === 'deliver' && q.area === id);
        const notes = [s.here && 'you are here', s.target && 'story goal', s.cleared && 'cleared', req && 'someone needs help', parcel && 'parcel to deliver'].filter(Boolean);
        return `<button class="map-node ${cls}" style="left:${(a.x / R.W * 100).toFixed(2)}%;top:${(a.y / R.H * 100).toFixed(2)}%;--c1:${c1};--c2:${c2};--c3:${c3}" onclick="selectMapArea('${id}')" aria-pressed="${sel}" aria-label="${escapeHtml((s.open ? name : 'Unexplored area') + (notes.length ? ': ' + notes.join(', ') : ''))}">`
            + (s.here || s.target ? '<span class="node-ring" aria-hidden="true"></span>' : '')
            + `<span class="node-plate">${ico(s.open ? 'a-' + id : 'lock')}</span>`
            + (s.here ? `<span class="node-you" aria-hidden="true"><img src="${gameState.player.sprite}" alt=""></span>` : '')
            + (s.target ? `<span class="node-flag" title="Story goal">${ico('flag')}</span>` : '')
            + (s.cleared ? `<span class="node-done" title="Cleared">${ico('check')}</span>` : '')
            + (req ? `<span class="node-badge req" title="${rs && rs.state === 'active' ? 'Request in progress' : 'Someone needs help'}">${ico('alert')}</span>` : '')
            + (parcel ? `<span class="node-badge mail" title="Parcel to deliver">${ico('mail')}</span>` : '')
            + `<span class="node-cursor" aria-hidden="true"></span><span class="node-label">${escapeHtml(name)}</span></button>`;
    }).join('');
}

const RARITY_LABEL = { c: 'COMMON', u: 'UNCOMMON', r: 'RARE' };

function renderMapInfo() {
    const id = mapSelected;
    const area = GD.AREAS[id];
    const chapter = GD.STORY[area.chapter];
    const info = W.AREA_INFO[id] || {};
    const s = areaStatus(id);
    const el = $('map-info');
    const ico = n => (window.Icons ? Icons.svg(n) : '');
    const [c1, c2, c3] = SK.RegionMap.tint(id);
    if (!s.open) {
        el.innerHTML = `<div class="mi-hero locked"><span class="mi-plate">${ico('lock')}</span>
                <div class="mi-title"><b>??? UNEXPLORED</b><span>CHAPTER ${area.chapter + 1}</span></div></div>
            <p class="map-lore">Thick fog hides this place. Finish Chapter ${area.chapter} to find the way.</p>`;
        return;
    }
    const dex = gameState.dex;
    const pool = areaPool(id);
    const o = gameState.outbreak && gameState.outbreak.area === id ? gameState.outbreak : null;
    const mons = pool.map(([pid, rar]) => {
        const sp = M.species(pid);
        if (!dex.seen.includes(pid)) return `<span class="map-mon unknown r-${rar}" title="Not seen yet (${RARITY_LABEL[rar].toLowerCase()})">?<i>${rar.toUpperCase()}</i></span>`;
        return `<span class="map-mon r-${rar} ${dex.caught.includes(pid) ? 'caught' : ''} ${o && o.id === pid ? 'outbreak' : ''}" title="${escapeHtml(sp.name)} · ${RARITY_LABEL[rar].toLowerCase()}${dex.caught.includes(pid) ? ' · caught' : ''}"><img src="${M.spriteUrl(pid)}" alt="${escapeHtml(sp.name)}"><i>${rar.toUpperCase()}</i></span>`;
    }).join('');
    const seen = pool.filter(([pid]) => dex.seen.includes(pid)).length;
    const caught = pool.filter(([pid]) => dex.caught.includes(pid)).length;
    const seenTypes = [...new Set(pool.filter(([pid]) => dex.seen.includes(pid)).flatMap(([pid]) => M.species(pid).types))];
    const status = s.here ? ['here', 'YOU ARE HERE'] : s.target ? ['story', 'STORY'] : s.cleared ? ['done', 'CLEARED'] : null;
    // how your lead compares with the wild Pokemon here
    const lead = active();
    const [lo, hi] = area.levels;
    const fit = !lead ? '' : lead.level < lo ? `<span class="fit hard">TOUGH for Lv ${lead.level}</span>` : lead.level > hi + 4 ? `<span class="fit easy">EASY for Lv ${lead.level}</span>` : `<span class="fit good">GOOD MATCH for Lv ${lead.level}</span>`;
    let goals = '';
    if (s.target) {
        const ch = currentChapter();
        const intro = gameState.story.introSeen[gameState.story.chapter];
        goals = `<ul class="map-goals">${intro ? ch.objectives.map((ob, i) => `<li class="${objectiveCount(i) >= ob.count ? 'done' : ''}">${objectiveCount(i) >= ob.count ? '✔' : '▸'} ${escapeHtml(ob.label)} <b>${Math.min(ob.count, objectiveCount(i))}/${ob.count}</b></li>`).join('') : `<li>▸ ${escapeHtml(fillText(ch.goal))}</li>`}${gameState.story.bossReady ? `<li class="boss">⚠ ${escapeHtml(bossLabel(ch))} awaits!</li>` : ''}</ul>`;
    } else if (s.cleared) {
        goals = `<ul class="map-goals"><li class="done">✔ Defeated ${escapeHtml(bossLabel(chapter))}</li></ul>`;
    }
    const q = areaRequest(id);
    const rs = gameState.requests[id];
    let req = '';
    if (q) {
        if (!rs) req = 'Someone here needs help. EXPLORE to meet them.';
        else if (rs.state === 'declined') req = `${titleName(q.name)} still needs help. EXPLORE to talk again.`;
        else if (rs.state === 'active') req = `${q.label} <b>${q.goal.type === 'level' ? `Lv ${q.goal.level}+` : `${rs.n}/${q.goal.count}`}</b>`;
        else req = `✔ Helped ${titleName(q.name)}`;
    }
    const as = (gameState.areaStats || {})[id];
    const stats = as
        ? [['WON', as.wins], ['TRAINERS', as.trainers], ['CAUGHT', as.caught], ['FINDS', as.finds]].map(([k, v]) => `<span><b>${v || 0}</b>${k}</span>`).join('')
        : '<span class="wide">Not explored yet</span>';
    const acts = Object.keys(ACT_AREAS[id] || {}).filter(k => k !== 'crossroads')
        .map(k => `<span class="act-chip" title="${escapeHtml(ACT[k].how)}">${ico(ACT[k].icon)}${escapeHtml(ACT[k].name)}</span>`).join('');
    const parcels = Quests.list().filter(q => !q.ready && q.kind === 'deliver' && q.area === id)
        .map(q => `<div class="map-req mail"><span class="ico">${ico('mail')}</span><span>Deliver ${escapeHtml(q.what)} to ${escapeHtml(titleName(q.to.name))}. EXPLORE here.</span></div>`).join('');
    el.innerHTML = `
        <div class="mi-hero" style="--c1:${c1};--c2:${c2};--c3:${c3}">
            <span class="mi-plate">${ico('a-' + id)}</span>
            <div class="mi-title"><b>${escapeHtml(areaName(id).toUpperCase())}</b><span>CH ${area.chapter + 1} · ${escapeHtml(chapter.title)}</span>${status ? `<span class="mi-status ${status[0]}">${status[1]}</span>` : ''}</div>
        </div>
        ${info.lore ? `<p class="map-lore">${escapeHtml(info.lore)}</p>` : ''}
        <div class="mi-facts">
            ${info.landmark ? `<span class="mi-fact landmark">★ ${escapeHtml(info.landmark)}</span>` : ''}
            <span class="mi-fact">${escapeHtml(SK.BIOMES[id].weather)}</span>
            <span class="mi-fact">WILD Lv ${lo}-${hi}</span>
            ${fit}
        </div>
        ${goals}
        ${o ? `<div class="map-alert">‼ MASS OUTBREAK: ${escapeHtml(M.species(o.id).name)} appears often here!</div>` : ''}
        ${req ? `<div class="map-req"><span class="ico">${ico('alert')}</span><span>${req}</span></div>` : ''}
        ${parcels}
        ${acts ? `<div class="mi-head">THINGS TO DO HERE</div><div class="map-acts">${acts}</div>` : ''}
        <div class="mi-head">POKEMON HERE <span>SEEN ${seen}/${pool.length} · CAUGHT ${caught}</span></div>
        <div class="map-mons">${mons}</div>
        ${seenTypes.length ? `<div class="map-types">${typeChips(seenTypes)}</div>` : ''}
        <div class="mi-head">YOUR RECORD HERE</div>
        <div class="mi-stats">${stats}</div>
        ${s.here ? '' : `<div class="map-actions"><button class="primary" onclick="travelTo('${id}')">TRAVEL HERE ▶</button></div>`}`;
}

function travelTo(id) {
    if (battle || !gameState.unlocked.includes(id) || id === gameState.location) return;
    SK.RegionMap.close();
    closeAllModals();
    runAction(async () => {
        try { await Scene.travel(id); } finally {
            gameState.location = id;
            if (Scene.biome().id !== id) Scene.setBiome(id, false);
        }
        if (!gameState.stats.areas.includes(id)) gameState.stats.areas.push(id);
        saveGame(true);
        logStory(`You arrived at ${areaName(id)}. (${Scene.biome().weather})`);
        const info = W.AREA_INFO[id];
        if (info) logStory(info.lore);
        renderObjectives();
        await playChapterIntro();
        const parcel = Quests.deliveryHere();
        if (parcel) await Quests.deliver(parcel);
        saveGame(true);
    });
}

// =====================================================================
// Encounters
// =====================================================================
// A species from the area's pool, at a level that fits your team: from 3 below
// to 1 above (rare ones a level higher), always inside the area's range.
// How often a rare Pokemon turns up. While your strongest Pokemon is still Lv 5 or
// lower, rares show up a lot (1 in 4) so a new player finds one early and gets hooked.
// After that they really are rare, and rarer still in later areas. Each area keeps a
// pity count, so a very long dry streak there always ends with a rare one.
const RARE_CHANCE = [0.07, 0.06, 0.05, 0.045, 0.04, 0.035, 0.03, 0.03, 0.03];
const RARE_PITY = [25, 28, 30, 32, 35, 38, 40, 40, 40];
const BEGINNER_RARE = 0.25, BEGINNER_PITY = 6;
// Shinies: while you are still a beginner (Lv 5 or lower) one is all but guaranteed in
// your first few battles, with a word on what it is. After that: 1 in 128 per wild
// Pokemon (1 in 64 in a mass outbreak).
const WILD_SHINY_ODDS = 1 / 128;
const beginner = () => !gameState.team.length || Math.max(...gameState.team.map(m => m.level)) <= 5;
function shinyChance(mul) {
    const st = gameState.stats;
    if (beginner() && !(st.shinySeen > 0) && st.battles >= 1) return st.battles >= 3 ? 1 : 0.5;
    return WILD_SHINY_ODDS * mul;
}
function pickWeighted(list) {
    let roll = Math.random() * list.reduce((s, p) => s + p.w, 0);
    for (const p of list) { roll -= p.w; if (roll <= 0) return p; }
    return list[0];
}
function rollEncounter(areaId, opts = {}) {
    const area = GD.AREAS[areaId];
    const ch = Math.min(area.chapter || 0, RARE_CHANCE.length - 1);
    const pool = timedPool(areaId).map(([id, r, mul, nightOnly]) => ({ id, r, nightOnly, mul, w: GD.RARITY[r].weight * mul })).filter(p => p.w > 0);
    const rares = pool.filter(p => p.r === 'r'), others = pool.filter(p => p.r !== 'r');
    // rares that only come out at another time of day are harder to find now
    const awake = rares.length ? Math.min(1, Math.max(...rares.map(p => p.mul))) : 0;
    const easy = beginner();
    // special spots (deep grass, fresh tracks) help, but only so much
    const boost = 1 + ((opts.rareBoost || 1) - 1) * 0.75;
    const chance = Math.min(0.35, (easy ? BEGINNER_RARE : RARE_CHANCE[ch] * boost) * (gameState.story.complete ? 1.5 : 1) * awake);
    const miss = gameState.rareMiss || (gameState.rareMiss = {});
    const counts = !opts.noRare && !opts.species;
    const pity = counts && awake >= 0.5 && (miss[areaId] || 0) >= (easy ? BEGINNER_PITY : RARE_PITY[ch]);
    const rare = rares.length > 0 && !opts.noRare && (pity || Math.random() < chance);
    let pick = pickWeighted(rare ? rares : others.length ? others : rares);
    const o = gameState.outbreak;
    let shinyMul = 1;
    if (opts.species) pick = { id: opts.species, r: (areaPool(areaId).find(([pid]) => pid === opts.species) || [0, 'u'])[1] };
    else if (o && o.area === areaId && !opts.noRare && Math.random() < 0.5) {
        pick = { id: o.id, r: 'u' };
        shinyMul = 2; // outbreaks are the best place to hunt shinies
        if (--o.left <= 0) { gameState.outbreak = null; logStory(`The ${M.species(o.id).name} outbreak is dying down.`); }
    }
    if (counts) miss[areaId] = pick.r === 'r' ? 0 : (miss[areaId] || 0) + 1;
    const [lo, hi] = area.levels;
    const lead = active();
    const top = gameState.team.length ? Math.max(...gameState.team.map(m => m.level)) : lo;
    const ref = lead ? Math.round((lead.level + top) / 2) : lo;
    let level = ref + rint(-3, 1) + (pick.r === 'r' ? 1 : 0);
    if (gameState.stats.battles === 0) level = lo; // the very first battle is always gentle
    return { id: pick.id, rarity: pick.r, level: clampN(level, lo, hi), shiny: Math.random() < shinyChance(shinyMul), nightOnly: !!pick.nightOnly };
}
// The first shiny you meet comes with a word on what it is
function shinyLesson() {
    const st = gameState.stats;
    if (st.shinyTold) return [];
    st.shinyTold = true;
    return [['SYS', '★ That sparkle means it is a SHINY Pokemon! Now and then a Pokemon is born with rare colors. It is the same species, just far harder to find. Catch it and it keeps its special colors forever.']];
}

function makeBattle(kind, foes, extra = {}) {
    battle = {
        kind,
        trainerName: extra.trainerName || '',
        boss: !!extra.boss,
        trainer: extra.trainer || null,
        rocket: !!(extra.rocket || (extra.trainer && extra.trainer.rocket)),
        prize: extra.prize || 0,
        engine: new BE.Battle({
            kind, team: gameState.team, foes, trainerName: extra.trainerName || '',
            playerName: gameState.player.name, inventory: gameState.inventory, ui: battleUI,
            aiSmart: extra.smart != null ? extra.smart : kind === 'wild' ? 0.25 : 0.6
        })
    };
    foes.forEach(f => markSeen(f.id));
    gameState.currentWildPokemon = foes[0];
    return battle;
}

// opts: rareBoost, noRare, species (a set Pokemon), intro (log line), levelBonus
async function startWildBattle(opts = {}) {
    const enc = rollEncounter(gameState.location, opts);
    if (opts.level) enc.level = opts.level;
    if (opts.shiny != null) enc.shiny = opts.shiny;
    if (opts.levelBonus) enc.level = clampN(enc.level + opts.levelBonus, 2, 100);
    logStory(opts.intro || 'Something is moving in the grass...');
    const mon = M.create(enc.id, enc.level, { shiny: enc.shiny });
    mon.wildRarity = enc.rarity;
    makeBattle('wild', [mon]);
    const appeared = await Scene.startEncounter(Scene.preload(mon.sprites.front).then(() => mon));
    if (!appeared) { battle = null; gameState.currentWildPokemon = null; return; }
    gameState.stats.battles++;
    if (mon.shiny) { gameState.stats.shinySeen = (gameState.stats.shinySeen || 0) + 1; logStory(`★ A shiny ${mon.name}! Its colors are different from the others. Don't let it get away!`); }
    else if (enc.nightOnly) logStory(`${mon.name} only comes out here after dark!`);
    haptic(mon.shiny ? [60, 60, 60, 60, 120] : 40);
    toast(`A wild ${mon.name} appeared!${mon.shiny ? " It's shiny!" : enc.rarity === 'r' ? ' It looks rare!' : ''}`);
    if (mon.shiny) { const lesson = shinyLesson(); if (lesson.length) await Dialogue.show(lesson); }
    logStory(`Go, ${active().name}!`);
    setControlsMode('battle');
}

// A wandering trainer challenges you: class fits the area, team fits the class.
// You meet someone new each time where possible: the last few trainers you met don't
// come back right away, and ones you've already beaten turn up less often.
function pickTrainer(area, only) {
    let weights = W.TRAINER_AREAS[area] || { youngster: 1 };
    if (only) {
        const keep = Object.fromEntries(Object.entries(weights).filter(([k]) => only(TRAINERS[k])));
        if (Object.keys(keep).length) weights = keep;
    }
    const met = gameState.trainersMet || (gameState.trainersMet = {});
    const recent = gameState.recentTrainers || (gameState.recentTrainers = []);
    const all = [];
    for (const [key, w] of Object.entries(weights)) {
        for (const nm of TRAINERS[key].names) {
            const id = `${key}:${nm}`;
            all.push({ key, nm, id, w: w * (met[id] ? 0.3 : 1) * (recent.includes(id) ? 0 : 1) });
        }
    }
    // the last class you met is less likely to show up again straight away
    const lastKey = recent.length ? recent[recent.length - 1].split(':')[0] : null;
    for (const t of all) if (t.key === lastKey) t.w *= 0.35;
    const live = all.filter(t => t.w > 0);
    const t = pickWeighted(live.length ? live : all.map(x => ({ ...x, w: 1 })));
    recent.push(t.id);
    while (recent.length > 6) recent.shift();
    return t;
}
const TRAINER_AGAIN = [
    "Hey, it's you again! I've been training since last time. Rematch?",
    "I knew I'd run into you! My team got stronger. Let's go again!",
    "You! I've been looking for you. Ready for round two?"
];
const TRAINER_BYE = [
    "Aww, okay. Find me if you change your mind!",
    "No worries! I'll keep training till next time.",
    "Next time, then. Don't forget me!",
    "Fair enough. Good luck out there!"
];

// opts.approach (default true): they walk up and ask first, so you can say no
// opts.name / opts.url: someone you already know (a shopper you got talking to) instead of a
// passing trainer; opts.agreed: you've already said yes, so they don't ask again
async function startTrainerBattle(opts = {}) {
    const loc = gameState.location;
    const t = pickTrainer(loc, opts.rocket ? tc0 => tc0.rocket : null);
    const tc = TRAINERS[t.key];
    const name = opts.name || `${tc.cls} ${t.nm}`;
    const url = opts.url || GD.SPRITE(tc.sprite);
    const met = gameState.trainersMet;
    const again = !!met[t.id];
    const intro = again ? pickOne(TRAINER_AGAIN) : pickOne(tc.intro);
    if (opts.approach !== false && opts.agreed) {
        await Scene.npcEnter(url);
        await Dialogue.show([['@' + name, pickOne(["Plenty of room out here. Ready?", "Alright, this is a good spot. Let's go!", "No holding back, okay?"])]]);
        Dialogue.close();
    } else if (opts.approach !== false) {
        await Scene.npcEnter(url);
        await Dialogue.show([['@' + name, intro]]);
        const c = await Dialogue.ask(`${name} wants to battle!`, ['Battle!', 'Not now'], { auto: 0 });
        if (c !== 0) {
            await Dialogue.show([['@' + name, pickOne(TRAINER_BYE)]]);
            Dialogue.close();
            await Scene.npcLeave();
            return;
        }
        Dialogue.close();
    }
    const chN = gameState.story.chapter;
    const count = chN >= 5 ? rint(2, 4) : chN >= 2 ? rint(2, 3) : rint(1, 2);
    const hi = GD.AREAS[loc].levels[1];
    const roster = tc.roster.filter(([, min]) => !min || min <= hi);
    const foes = Array.from({ length: count }, () => {
        const [sid, min] = pickOne(roster.length ? roster : tc.roster);
        // trainers train: a level or two above the wild Pokemon here (a bit more on a rematch)
        const level = Math.max(Math.min(rollEncounter(loc, { noRare: true }).level + rint(1, 2) + (again ? 1 : 0), hi + 2), min || 0);
        return M.create(W.evolvedFor(sid, level), level, { iv: rint(8, 20) });
    });
    const prize = tc.pay * foes[foes.length - 1].level;
    makeBattle('trainer', foes, { trainerName: name, prize, trainer: tc });
    battle.loseLine = pickOne(tc.lose);
    battle.trainerId = t.id;
    const appeared = await Scene.startEncounter(Scene.preload(foes[0].sprites.front).then(() => foes[0]), {
        trainerUrl: url,
        party: foes.map(() => true),
        clearNpc: true,
        onFoeShown: () => Dialogue.show([['@' + name, opts.approach === false ? intro : pickOne(["Here I come!", "Don't hold back!", "Let's do this!", "Go, my Pokemon!"])]])
    });
    if (!appeared) { battle = null; gameState.currentWildPokemon = null; return; }
    met[t.id] = (met[t.id] || 0) + 1;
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
    const foes = bossTeam(chapterIndex()).map(([id, lvl]) => M.create(id, lvl, { iv: Math.min(31, (boss.iv != null ? boss.iv : 15) + 6), shiny: false }));
    if (!isTrainer) await Dialogue.show(boss.intro, ch);
    makeBattle(boss.kind, foes, { boss: true, trainerName: isTrainer ? person.name : bossLabel(ch), prize: boss.money || 0, smart: Math.min(0.95, (boss.smart != null ? boss.smart : 0.6) + 0.15) });
    const appeared = await Scene.startEncounter(Scene.preload(foes[0].sprites.front).then(() => foes[0]), {
        trainerUrl: isTrainer ? GD.SPRITE(person.sprite) : null,
        aura: isTrainer ? null : AURA,
        party: isTrainer ? foes.map(() => true) : null,
        onFoeShown: isTrainer ? () => Dialogue.show(boss.intro, ch) : null
    });
    if (!appeared) { battle = null; gameState.currentWildPokemon = null; return; }
    gameState.stats.battles++;
    toast(isTrainer ? `${person.name} sent out ${foes[0].name}!` : `The ${bossLabel(ch)} attacks!`);
    logStory(`Go, ${active().name}!`);
    setControlsMode('battle');
}

// =====================================================================
// Battle: presentation hooks used by the engine
// =====================================================================
const sayDelay = () => (autoPlay ? 450 : settings.battle === 'fast' ? 360 : 650);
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

// icon: a pixel icon name from game/icons.js (or plain text)
function btnHtml(icon, label, onclick, cls = '', disabled = false, meta = '') {
    const ico = (window.Icons && Icons.svg(icon)) || icon;
    return `<button class="${cls}" onclick="${onclick}" ${disabled ? 'disabled' : ''}><span class="ico">${ico}</span><span class="lbl">${label}</span>${meta}</button>`;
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
            return btnHtml(k === 'fullheals' ? 'fullheal' : 'potion', `${it.name} x${inv[k] || 0}`, `battleItem('${k}')`, '', !ok);
        }).join('') + back;
    } else if (view === 'balls') {
        html = Object.entries(GD.ITEMS).filter(([, it]) => it.ball).map(([k, it]) => btnHtml('ball', `${it.name} x${inv[k] || 0}`, `throwBall('${k}')`, 'catch', !inv[k])).join('') + back;
    } else if (view === 'team') {
        html = gameState.team.map((m, i) => (i === 0 ? '' : btnHtml('party', `${escapeHtml(m.name)} ${m.hp}/${m.maxHp}`, `switchTo(${i})`, '', m.hp <= 0 || eng.vol('p').trapped > 0))).join('') + back;
    } else {
        view = 'main';
        const balls = Object.entries(GD.ITEMS).some(([k, it]) => it.ball && inv[k] > 0);
        html = [
            btnHtml('fight', 'FIGHT', "renderBattleMenu('fight')", 'battle-btn attack'),
            btnHtml('ball', 'CATCH', 'catchPokemon()', 'battle-btn catch', !eng.canCatch || !balls),
            btnHtml('bag', 'BAG', "renderBattleMenu('bag')", 'battle-btn bag'),
            btnHtml('party', 'POKEMON', "renderBattleMenu('team')", 'battle-btn team', healthy().length < 2),
            btnHtml('run', 'RUN', 'runAway()', 'battle-btn run', !eng.canRun)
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
    if (!owned.length) {
        // never stuck: out of Balls and too broke to buy one, the Professor sends a few
        const st = gameState.stats;
        if (gameState.player.money < GD.ITEMS.pokeballs.price && (st.ballAid == null || st.battles - st.ballAid >= 8)) {
            st.ballAid = st.battles;
            gameState.inventory.pokeballs += 5;
            toast('Your Pokegear buzzes. Professor Oak sent you 5 Poke Balls!');
            logStory('Prof. Oak: "Out of Poke Balls and money? Take these. Weaken a Pokemon first so none go to waste!"');
            updateUI();
            renderBattleMenu('main');
            return;
        }
        toast(gameState.player.money >= GD.ITEMS.pokeballs.price ? "You don't have any Poke Balls! Buy some at the POKE MART." : "You don't have any Poke Balls!");
        return;
    }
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
async function gainExp(mon, amount, participated, via = 'from the Exp. Share') {
    mon.exp += amount;
    const isActive = mon === gameState.team[0];
    if (participated) { toast(`${mon.name} gained ${amount} Exp. Points!`); await wait(sayDelay()); }
    else logStory(`${mon.name} gained ${amount} Exp. Points ${via}.`);
    const sp = M.species(mon.id);
    while (mon.level < 100 && mon.exp >= M.expAt(sp.growth, mon.level + 1)) {
        mon.level++;
        M.refresh(mon, false);
        M.addFriendship(mon, mon.friendship < 100 ? 5 : mon.friendship < 200 ? 3 : 2);
        toast(`${mon.name} grew to Lv. ${mon.level}!`);
        haptic([30, 40, 30]);
        if (isActive && battle) Scene.fx('levelup');
        await wait(isActive ? 750 : 250);
        for (const key of M.newMovesAt(mon.id, mon.level)) await learnMove(mon, key);
        const evo = M.levelEvolution(mon, isNightNow());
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
    if (window.Sound) window.Sound.result(outcome);
    const eng = b.engine;
    const foe = eng.mon('f');
    const st = gameState.story;
    const p = gameState.player;
    // badly poisoned returns to regular poison after battle (Gen 5+)
    gameState.team.forEach(m => { if (m.status === 'tox') m.status = 'psn'; });
    let lostMoney = 0;

    const as = areaStat(gameState.location);
    if (outcome === 'won') {
        gameState.stats.wins++;
        as.wins++;
        p.exp += Math.max(5, Math.ceil(foe.level * (b.kind === 'wild' ? 2 : 4)));
        if (b.kind === 'trainer' && !b.boss) {
            gameState.stats.trainers++;
            as.trainers++;
            if (b.prize) { p.money += b.prize; toast(`You got $${b.prize} for winning!`); await wait(sayDelay()); }
        }
        if (eng.payDay) { p.money += eng.payDay; toast(`You picked up $${eng.payDay}!`); await wait(sayDelay()); }
    } else if (outcome === 'caught') {
        gameState.stats.caught++;
        as.caught++;
        foe.owned = true;
        delete foe.wildRarity;
        if (foe.status === 'tox') foe.status = 'psn';
        markCaught(foe.id);
        if (foe.shiny) { gameState.stats.shinyCaught = (gameState.stats.shinyCaught || 0) + 1; toast(`You caught a shiny ${foe.name}!`); }
        haptic([50, 60, 120]);
        if (gameState.team.length < MAX_TEAM) {
            gameState.team.push(foe);
            if (gameState.team.length === MAX_TEAM) queueBond('teamFull');
        } else { gameState.box.push(foe); toast(`${foe.name} was sent to the PC Box.`); }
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
    if (outcome === 'won' && b.rocket && !b.boss) storyEvent('rocket');
    if (outcome === 'won' && b.kind === 'trainer' && !b.boss) requestEvent('trainers');
    if (outcome === 'won') Quests.event('win', { area: gameState.location });
    if (outcome === 'won' && b.kind === 'trainer' && b.trainer) Quests.event('trainer', { cls: b.trainer.cls });
    if (outcome === 'caught') {
        storyEvent('catch', { mon: foe });
        requestEvent('catch', { mon: foe });
        Quests.event('catch', { mon: foe });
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
        await Dialogue.show([['@' + b.trainerName, b.loseLine || 'Great battle! Good luck out there.']]);
        queueBond('firstTrainer');
    }
    // area-story battles carry on with their scene afterwards
    if (b.onEnd) await b.onEnd(outcome);
    await runEvolutions();
    checkLevelRequest();
    await playBonds();
    checkLevelUp();
    updateUI();
    saveGame(true);
}

// =====================================================================
// Services
// =====================================================================
// Care is not free any more. The fee follows each Pokemon's level, and a fainted
// Pokemon costs far more than a scratched one. Free when: nothing needs care,
// your first visit in each chapter, or basic care when you cannot pay.
const needsCare = m => m.hp < m.maxHp || !!m.status || m.moves.some(sl => sl.pp < sl.maxPp);
const careFee = m => (m.hp <= 0 ? 60 + m.level * 15 : 10 + m.level * 4);
function centerQuote() {
    const hurt = gameState.team.filter(needsCare);
    const fainted = hurt.filter(m => m.hp <= 0).length;
    return { hurt, fainted, fee: Math.ceil(hurt.reduce((sum, m) => sum + careFee(m), 0) / 10) * 10 };
}
const freeCareReady = () => gameState.story.careCh !== gameState.story.chapter;

// Basic care: status cured and awake Pokemon back to at least half HP. No PP, and
// fainted Pokemon stay fainted unless the whole team is down (then the lead wakes up).
function basicCare() {
    const team = gameState.team;
    const allDown = team.every(m => m.hp <= 0);
    team.forEach(m => {
        if (m.hp <= 0) return;
        m.status = null;
        m.sleepTurns = 0;
        m.hp = Math.max(m.hp, Math.ceil(m.maxHp / 2));
    });
    if (allDown && team[0]) { team[0].hp = Math.ceil(team[0].maxHp / 2); team[0].status = null; }
}

function visitPokemonCenter() {
    if (battle) { toast("You can't leave in the middle of a battle!"); return; }
    closeAllModals();
    runAction(async () => {
        const st = gameState.story;
        const p = gameState.player;
        const q = centerQuote();
        if (!q.hurt.length) {
            await Dialogue.show([['NURSE', 'Welcome! Your Pokemon look perfectly healthy, so there is nothing to treat today.']]);
            await reviveFossils();
            saveGame(true);
            return;
        }
        let care = 'full';
        if (freeCareReady()) {
            st.careCh = st.chapter;
            await Dialogue.show([['NURSE', 'Welcome to the Pokemon Center! Your first visit this chapter is free of charge.']]);
        } else {
            const what = `${q.hurt.length} of your Pokemon need${q.hurt.length === 1 ? 's' : ''} care${q.fainted ? ` (${q.fainted} fainted)` : ''}.`;
            if (p.money >= q.fee) {
                const c = await Dialogue.ask(`${what} Full treatment costs $${q.fee}. You have $${p.money}.`, [`Pay $${q.fee}`, 'Not now']);
                if (c !== 0) { await Dialogue.show([['NURSE', 'Take care out there! Potions from the Mart can tide you over.']]); return; }
                p.money -= q.fee;
                toast(`Paid $${q.fee} for treatment.`);
            } else {
                const c = await Dialogue.ask(`${what} Full treatment costs $${q.fee}, but you only have $${p.money}.`, ['Basic care (free)', 'Not now']);
                if (c !== 0) { await Dialogue.show([['NURSE', 'Take care out there!']]); return; }
                care = 'basic';
            }
        }
        await Dialogue.show([['NURSE', "I'll take your Pokemon for a short rest."]]);
        if (care === 'full') healAll(); else basicCare();
        updateUI();
        if (Scene.isInside() && Scene.roomKind() === 'center') {
            // the healing machine on the wall does its thing
            Scene.roomFx('heal');
            await wait(2900);
        }
        Scene.fx('heal');
        await wait(700);
        await Dialogue.show([['NURSE', care === 'full'
            ? 'Thank you for waiting. Your Pokemon are fighting fit! We hope to see you again!'
            : (q.fainted && gameState.team.some(m => m.hp <= 0)
                ? 'I patched up the ones who are awake. Fainted Pokemon need a Revive or full treatment.'
                : 'I patched them up as best I can. Full treatment also restores move PP.')]]);
        await reviveFossils();
        if (care === 'full' && partner() && gameState.team.some(isPartner)) M.addFriendship(partner(), 1);
        saveGame(true);
    });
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
    const ico = it.stone ? 'stone' : it.revive ? 'heart' : it.cure ? 'fullheal' : 'potion';
    return window.Icons ? Icons.svg(ico) : '';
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
        if (Scene.isInside()) Scene.roomFx('shop');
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
    const fossils = (gameState.story.fossils || []).filter(f => !f.done).map(f => FOSSILS[f.k].name);
    const keyItems = [gameState.story.lens ? 'Prism Lens' : null, gameState.story.shards ? `Prism Shards ${gameState.story.shards}/7` : null, gameState.story.rod ? 'Old Rod' : null, ...fossils, 'Exp. Share'].filter(Boolean).join(' · ');
    openInfoModal('BAG', `<div class="mart-items" style="padding:0">${sections || '<p>Your bag is empty.</p>'}</div><p class="field-note">Key items: ${keyItems}${fossils.length ? '<br>Take fossils to the POKE CENTER to revive them!' : ''}</p>`, `$${gameState.player.money}`, 'bag');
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

// Friendship as five pixel hearts
function hearts(f) {
    const n = f >= 250 ? 5 : f >= 200 ? 4 : f >= 150 ? 3 : f >= 100 ? 2 : f >= 50 ? 1 : 0;
    const h = window.Icons ? Icons.svg('heart') : '❤';
    return `<span class="hearts" title="Friendship ${n}/5">${Array.from({ length: 5 }, (_, i) => `<i class="${i < n ? 'on' : ''}">${h}</i>`).join('')}</span>`;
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
    }).join('') + (gameState.box.length ? `<p class="field-note">${gameState.box.length} more Pokemon in the PC Box. Swap them in from MENU > PC BOX.</p>` : '');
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
    openInfoModal('TRADING POST', body, null, 'trade');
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
    const pool = gameState.unlocked.flatMap(id => areaPool(id).map(([pid]) => pid));
    const mon = M.create(pickOne(pool), old.level, { owned: true });
    gameState.team[index] = mon;
    markCaught(mon.id);
    updateUI();
    toast(`You traded ${old.name} for ${mon.name}!`);
    showTradingPost();
}

// Pokedex: everything you have seen and caught (Kanto #001-#151, then the
// far-off species that live past the Kanto routes)
const DEX_IDS = Object.keys(window.PokeData.species).map(Number).sort((a, b) => a - b);
function showPokedex() {
    const dex = gameState.dex;
    const cells = [];
    for (const id of DEX_IDS) {
        const seen = dex.seen.includes(id), caught = dex.caught.includes(id);
        const sp = M.species(id);
        cells.push(`<button class="dex-cell ${caught ? 'caught' : seen ? 'seen' : ''}" ${seen ? `onclick="showDexEntry(${id})"` : 'disabled'}>
            <small>#${String(id).padStart(3, '0')}</small>
            ${seen ? `<img src="${M.spriteUrl(id)}" alt="${escapeHtml(sp.name)}" loading="lazy">` : '<span class="dex-unknown">?</span>'}
            <span>${seen ? escapeHtml(sp.name) : '-----'}</span>${caught ? '<i>●</i>' : ''}</button>`);
    }
    openInfoModal('POKEDEX', `<div class="dex-grid">${cells.join('')}</div>`, `SEEN ${dex.seen.length} · CAUGHT ${dex.caught.length}`, 'dex');
}

function showDexEntry(id) {
    const sp = M.species(id);
    const caught = gameState.dex.caught.includes(id);
    const labels = ['HP', 'Attack', 'Defense', 'Sp. Atk', 'Sp. Def', 'Speed'];
    const evo = sp.evo.map(e => `${M.species(e.to).name} (${M.evoHow(e)})`).join(', ');
    openInfoModal(`#${String(id).padStart(3, '0')} ${sp.name.toUpperCase()}`, `
        <div class="dex-entry">
            <img src="${M.spriteUrl(id)}" alt="${escapeHtml(sp.name)}">
            <div>
                <p><b>${escapeHtml(sp.genus)}</b></p>
                <p>${typeChips(sp.types)}</p>
                <p>Height ${(sp.h / 10).toFixed(1)} m · Weight ${(sp.w / 10).toFixed(1)} kg</p>
                <p>Catch rate ${sp.rate} · ${sp.growth.replace(/-/g, ' ')} growth${sp.gender < 0 ? ' · genderless' : ` · ${Math.round(100 - sp.gender * 12.5)}% male`}</p>
                ${evo ? `<p>Evolves into: ${escapeHtml(evo)}</p>` : ''}
                <p class="dex-where">${dexWhere(id)}</p>
            </div>
        </div>
        ${caught ? `<div class="stat-bars">${sp.base.map((v, i) => `<span>${labels[i]}</span><i style="--w:${Math.min(100, v / 1.6)}%"></i><b>${v}</b>`).join('')}</div>` : '<p class="field-note">Catch it to see its base stats.</p>'}
        <div class="modal-actions" style="padding:12px 0 0;border:0"><button onclick="showPokedex()">◀ BACK TO POKEDEX</button></div>`,
    caught ? 'CAUGHT' : 'SEEN');
}

// Where a species lives in this adventure (each save has its own spread)
function dexWhere(id) {
    const spots = GD.AREA_ORDER.filter(a => areaPool(a).some(([pid]) => pid === id)).map(a => {
        const [, r] = areaPool(a).find(([pid]) => pid === id);
        return gameState.unlocked.includes(a) ? `${escapeHtml(areaName(a))} (${RARITY_LABEL[r].toLowerCase()})` : '??? (unexplored)';
    });
    return spots.length ? `<b>Found in:</b> ${spots.join(', ')}` : '<b>Not found in the wild</b> in this adventure. Try evolving or trading.';
}

function showQuestLog() {
    showJournal();
}

// JOURNAL: this chapter's goal, side requests, and the story so far
function showJournal() {
    const st = gameState.story;
    const ch = currentChapter();
    let now = '';
    if (ch) {
        const n = st.chapter;
        const objs = st.introSeen[n] ? ch.objectives.map((o, i) => {
            const cur = Math.min(o.count, objectiveCount(i));
            return `<li class="${cur >= o.count ? 'done' : ''}">${cur >= o.count ? '✔' : '▸'} ${escapeHtml(o.label)} <b>${cur}/${o.count}</b></li>`;
        }).join('') : `<li>▸ Go to ${escapeHtml(areaName(ch.area))} and EXPLORE.</li>`;
        const boss = st.bossReady ? `<li class="boss">⚠ ${escapeHtml(bossLabel(ch))} awaits! EXPLORE to battle.</li>` : '';
        now = `<div class="journal-now"><div class="journal-ch">CHAPTER ${n + 1} · ${escapeHtml(ch.title.toUpperCase())}<span>${escapeHtml(areaName(ch.area))}</span></div>
            <p>${escapeHtml(fillText(ch.goal))}</p><ul class="map-goals">${objs}${boss}</ul></div>`;
    } else {
        now = '<div class="journal-now"><div class="journal-ch">EPILOGUE · CHAMPION OF THE PRISM</div><p>The Prism is whole again and the region is at peace. Every area is open: finish your Pokedex and help everyone who still needs a hand.</p></div>';
    }
    const reqs = GD.AREA_ORDER.filter(a => gameState.unlocked.includes(a)).map(a => {
        const q = areaRequest(a);
        if (!q) return '';
        const rs = gameState.requests[a];
        const ico = window.Icons ? Icons.svg(rs && rs.state === 'done' ? 'badge' : 'journal') : '';
        if (!rs) return `<li class="locked"><span class="ico">${ico}</span><span>??? <span class="meta">Someone in ${escapeHtml(areaName(a))} needs help. EXPLORE there.</span></span><span class="progress-chip">NEW</span></li>`;
        const prog = q.goal.type === 'level' ? `Lv ${q.goal.level}+` : `${rs.n}/${q.goal.count}`;
        const chip = rs.state === 'done' ? 'DONE' : rs.state === 'declined' ? 'LATER' : prog;
        const reward = q.reward.money ? `$${q.reward.money}` : `${q.reward.qty > 1 ? q.reward.qty + 'x ' : ''}${GD.ITEMS[q.reward.item].name}`;
        return `<li class="${rs.state === 'done' ? 'done' : ''}"><span class="ico">${ico}</span><span>${escapeHtml(q.label)}<span class="meta">${escapeHtml(titleName(q.name))} · ${escapeHtml(areaName(a))}${rs.state === 'done' ? '' : ` · Reward: ${escapeHtml(reward)}`}</span></span><span class="progress-chip">${chip}</span></li>`;
    }).join('');
    const done = GD.STORY.map((c, n) => (st.complete || n < st.chapter ? `<li><b>Ch ${n + 1} · ${escapeHtml(c.title)}</b><br>${escapeHtml(fillText(c.recap || '', n))}</li>` : '')).filter(Boolean).reverse().join('');
    const locked = GD.STORY.length - (st.complete ? GD.STORY.length : st.chapter + 1);
    const ico = n => (window.Icons ? Icons.svg(n) : '');
    const board = Quests.list().map(q => `<li class="${q.ready ? 'done' : ''}"><span class="ico">${ico(Quests.icon(q))}</span><span>${escapeHtml(q.label)}<span class="meta">${escapeHtml(titleName(q.from.name))} · Reward: ${escapeHtml(Quests.rewardText(q.reward))}</span></span><span class="progress-chip">${q.ready ? 'CLAIM' : `${q.n}/${q.count}`}</span></li>`).join('');
    openInfoModal('JOURNAL', `${now}
        <h4 class="pocket-title">SIDE REQUESTS</h4><ul class="check-list">${reqs || '<li>No requests yet.</li>'}</ul>
        ${board ? `<h4 class="pocket-title">QUEST BOARD</h4><ul class="check-list">${board}</ul><div class="modal-actions" style="padding:0 0 8px;border:0;justify-content:flex-start"><button onclick="Quests.open()">OPEN QUEST BOARD ▶</button></div>` : ''}
        <h4 class="pocket-title">THE STORY SO FAR</h4>${done ? `<ul class="journal-recaps">${done}</ul>` : '<p class="field-note">Your adventure is just beginning.</p>'}
        ${locked > 0 ? `<p class="field-note">${locked} more chapter${locked > 1 ? 's' : ''} ahead...</p>` : ''}`,
    `${st.complete ? 7 : st.shards}/7 SHARDS`, 'journal');
}

function awardList() {
    const s = gameState.stats;
    const p = partner();
    const helped = Object.values(gameState.requests || {}).filter(r => r.state === 'done').length;
    return [
        { icon: 'ball', name: 'Gotcha!', desc: 'Catch your first Pokemon', ok: s.caught >= 1 },
        { icon: 'egg', name: 'Metamorphosis', desc: 'Evolve a Pokemon', ok: s.evolutions >= 1 },
        { icon: 'fight', name: 'Trainer Tamer', desc: 'Defeat 10 trainers', ok: s.trainers >= 10 },
        { icon: 'journal', name: 'Good Neighbor', desc: 'Complete 3 side requests', ok: helped >= 3 },
        { icon: 'dex', name: 'Researcher', desc: 'Catch 30 different Pokemon', ok: gameState.dex.caught.length >= 30 },
        { icon: 'map', name: 'World Traveler', desc: 'Visit all 8 areas', ok: s.areas.length >= 8 },
        { icon: 'heart', name: 'Best Friends', desc: 'Max out friendship with your partner', ok: !!p && p.friendship >= 250 },
        { icon: 'party', name: 'Rescue Ranger', desc: 'Rescue 5 Pokemon in trouble', ok: (s.rescued || 0) >= 5 },
        { icon: 'rod', name: 'Angler', desc: 'Reel in 10 catches', ok: (s.fished || 0) >= 10 },
        { icon: 'shovel', name: 'Fossil Hunter', desc: 'Dig up a fossil', ok: (gameState.story.fossils || []).length > 0 },
        { icon: 'board', name: 'Quest Master', desc: 'Finish 10 Quest Board jobs', ok: (s.quests || 0) >= 10 },
        { icon: 'shiny', name: 'Shiny Hunter', desc: 'Catch a shiny Pokemon', ok: (s.shinyCaught || 0) >= 1 },
        { icon: 'guide', name: 'Champion of the Prism', desc: 'Restore the Prism', ok: gameState.story.complete || !!gameState.story.champion },
        { icon: 'badge', name: 'Rocket Buster', desc: 'Drive Team Rocket out of the region', ok: gameState.story.complete }
    ];
}

function showAchievements() {
    const awards = awardList();
    const got = awards.filter(a => a.ok).length;
    const ico = n => (window.Icons ? Icons.svg(n) : '');
    openInfoModal('AWARDS', `<ul class="check-list">${awards.map(a => `
        <li class="${a.ok ? 'done' : 'locked'}">
            <span class="ico">${ico(a.icon)}</span>
            <span>${a.name}<span class="meta">${a.desc}</span></span>
            <span class="progress-chip">${a.ok ? 'GOT' : '---'}</span>
        </li>`).join('')}</ul>
        <div class="modal-actions" style="padding:12px 0 0;border:0"><button onclick="showTrainerCard()">◀ TRAINER CARD</button></div>`, `${got}/${awards.length}`, 'badge');
}

const fmtTime = sec => `${Math.floor((sec || 0) / 3600)}:${String(Math.floor(((sec || 0) % 3600) / 60)).padStart(2, '0')}`;

// TRAINER CARD: who you are and how far you have come
function showTrainerCard() {
    const p = gameState.player;
    const s = gameState.stats;
    const st = gameState.story;
    const shards = st.complete ? 7 : st.shards || 0;
    const pt = partner();
    const helped = Object.values(gameState.requests || {}).filter(r => r.state === 'done').length;
    const awards = awardList();
    const got = awards.filter(a => a.ok);
    const ico = n => (window.Icons ? Icons.svg(n) : '');
    const started = s.started ? new Date(s.started).toLocaleDateString() : '---';
    const shardSlots = Array.from({ length: 7 }, (_, i) => `<span class="shard ${i < shards ? 'got' : ''}" title="Prism Shard ${i + 1}">${i < shards ? ico('guide') : ''}</span>`).join('');
    openInfoModal('TRAINER CARD', `
        <div class="tcard">
            <div class="tcard-top">
                <div class="tcard-photo"><img src="${p.sprite}" alt=""></div>
                <dl class="tcard-facts">
                    <dt>NAME</dt><dd>${escapeHtml(p.name).toUpperCase()}</dd>
                    <dt>ID No.</dt><dd>${escapeHtml((gameState.world && gameState.world.id) || '-----')}</dd>
                    <dt>MONEY</dt><dd>$${p.money}</dd>
                    <dt>POKEDEX</dt><dd>${gameState.dex.caught.length} caught · ${gameState.dex.seen.length} seen</dd>
                    <dt>TIME</dt><dd>${fmtTime(s.playSec)}</dd>
                    <dt>STARTED</dt><dd>${escapeHtml(started)}</dd>
                </dl>
            </div>
            <div class="tcard-label">PRISM SHARDS ${shards}/7</div>
            <div class="tcard-shards">${shardSlots}</div>
            ${pt ? `<div class="tcard-partner"><img src="${pt.sprites.front}" alt=""><div><b>PARTNER: ${escapeHtml(pt.name).toUpperCase()}</b><span>${escapeHtml(pt.species)} · Lv ${pt.level} · ${hearts(pt.friendship)}</span></div></div>` : ''}
            <div class="tcard-stats">
                <span><b>${s.wins}</b>WINS</span><span><b>${s.trainers}</b>TRAINERS</span><span><b>${s.caught}</b>CAUGHT</span>
                <span><b>${s.evolutions}</b>EVOLVED</span><span><b>${s.areas.length}/8</b>AREAS</span><span><b>${helped}</b>HELPED</span>
                <span><b>${s.rescued || 0}</b>RESCUED</span><span><b>${s.fished || 0}</b>FISHED</span><span><b>${s.quests || 0}</b>QUESTS</span>
            </div>
            <div class="tcard-label">AWARDS ${got.length}/${awards.length}</div>
            <div class="tcard-awards">${awards.map(a => `<span class="${a.ok ? 'got' : ''}" title="${escapeHtml(a.name)}: ${escapeHtml(a.desc)}">${ico(a.icon)}</span>`).join('')}</div>
        </div>
        <div class="modal-actions" style="padding:12px 0 0;border:0"><button onclick="showAchievements()">AWARD DETAILS ▶</button></div>`,
    `RANK ${p.level}`, 'card');
}

// PC BOX: swap Pokemon between your team and storage (the PC also heals them)
function showPCBox() {
    if (battle) { toast('The PC is out of reach during a battle!'); return; }
    const row = (m, i, where) => {
        const btn = where === 'team'
            ? `<button onclick="pcDeposit(${i})" ${gameState.team.length <= 1 ? 'disabled' : ''}>DEPOSIT</button>`
            : `<button onclick="pcWithdraw(${i})" ${gameState.team.length >= MAX_TEAM ? 'disabled' : ''}>WITHDRAW</button>`;
        return `<div class="team-card">
            <img src="${m.sprites.front}" alt="${escapeHtml(m.name)}">
            <div><div class="name-row">${escapeHtml(m.name).toUpperCase()} <span>Lv${m.level}</span>${typeChips(m.types)}</div>
            <div class="mon-facts">${escapeHtml(m.species)}${isPartner(m) ? ' · PARTNER' : ''} · HP ${m.hp}/${m.maxHp}</div></div>
            ${btn}</div>`;
    };
    const team = gameState.team.map((m, i) => row(m, i, 'team')).join('');
    const box = gameState.box.map((m, i) => row(m, i, 'box')).join('');
    openInfoModal('PC BOX', `<p style="margin-top:0">Pokemon stored in the PC are healed and kept safe. Your team can hold up to ${MAX_TEAM}.</p>
        <h4 class="pocket-title">TEAM ${gameState.team.length}/${MAX_TEAM}</h4><div class="team-list" style="padding:0">${team}</div>
        <h4 class="pocket-title">BOX ${gameState.box.length}</h4><div class="team-list" style="padding:0">${box || '<p class="field-note">The box is empty. Pokemon you catch with a full team go here.</p>'}</div>`,
    `${gameState.team.length + gameState.box.length} POKEMON`, 'pc');
}

function pcHeal(m) {
    m.hp = m.maxHp;
    m.status = null;
    m.sleepTurns = 0;
    m.moves.forEach(sl => { sl.pp = sl.maxPp; });
}

function pcDeposit(i) {
    if (battle || gameState.team.length <= 1 || !gameState.team[i]) return;
    const [m] = gameState.team.splice(i, 1);
    pcHeal(m);
    gameState.box.push(m);
    if (!ensureHealthyLead()) { /* everyone left is fainted: they still wait for the Center */ }
    logStory(`${m.name} was stored in the PC Box.`);
    updateUI();
    saveGame(true);
    showPCBox();
}

function pcWithdraw(i) {
    if (battle || gameState.team.length >= MAX_TEAM || !gameState.box[i]) return;
    const [m] = gameState.box.splice(i, 1);
    pcHeal(m);
    gameState.team.push(m);
    logStory(`${m.name} joined your team from the PC Box.`);
    updateUI();
    saveGame(true);
    showPCBox();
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
    if (SK.DayCycle) gameState.clock = Math.round(SK.DayCycle.h * 100) / 100;
    if (SK.Journey) gameState.journey = SK.Journey.snapshot(Scene._state);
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
    migrateObjectives(st, (parsed.story && parsed.story.objV) || 1);
    // Saves that finished the story before Team Rocket arrived pick it up from there
    if (st.complete && GD.STORY[st.chapter]) {
        st.complete = false;
        st.champion = true;
        st.progress = {};
        st.bossReady = false;
        unlockArea(GD.STORY[st.chapter].area);
    }
    ensureWorld();
    gameState.stats.playSec = gameState.stats.playSec || 0;
    gameState.stats.started = gameState.stats.started || Date.now();
    gameState.team.concat(gameState.box).forEach(m => markCaught(m.id));
    if (!gameState.stats.areas.includes(gameState.location)) gameState.stats.areas.push(gameState.location);
    if (!gameState.team.length) return false;
    // Restore the saved area (only once the scene is running)
    if (initial !== true && Scene.biome().name) {
        syncSceneToSave();
        if (SK.DayCycle && typeof gameState.clock === 'number') SK.DayCycle.h = gameState.clock;
    }
    updateUI();
    if (initial !== true) toast("Game Loaded!");
    return true;
}

// Saves from before activities were added kept chapter progress by objective position
// ([win, catch] or [search, win]); move it to the same objective type in the new list.
const OLD_OBJECTIVES = [['win', 'catch'], ['search', 'win'], ['win', 'catch'], ['search', 'win'], ['win', 'catch'], ['search', 'win'], ['win', 'catch'], ['search', 'win']];
function migrateObjectives(st, savedV) {
    st.objV = 2;
    if (savedV >= 2) return;
    const ch = GD.STORY[st.chapter];
    const old = OLD_OBJECTIVES[st.chapter];
    if (!ch || !old || st.complete) return;
    if (st.bossReady) { st.progress = Object.fromEntries(ch.objectives.map((o, i) => [i, o.count])); return; }
    const progress = {};
    old.forEach((type, i) => {
        const j = ch.objectives.findIndex(o => o.type === type);
        if (j >= 0 && st.progress[i]) progress[j] = Math.min(ch.objectives[j].count, st.progress[i]);
    });
    st.progress = progress;
}

function newAdventure() {
    if (confirm('Start a brand-new adventure? Your current save will be erased, and the new world will have different Pokemon, trainers and requests.')) {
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
    document.body.classList.toggle('auto-on', autoPlay);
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
    story: () => showJournal(),
    journal: () => showJournal(),
    guide: () => showGuide(),
    hint: () => showGuide(),
    card: () => showTrainerCard(),
    pc: () => showPCBox(),
    box: () => showPCBox(),
    options: () => openSettings(),
    settings: () => openSettings(),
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
    quests: () => Quests.open(),
    quest: () => Quests.open(),
    board: () => Quests.open(),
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
        ['EXPLORE', 'Walk on: wild Pokemon, trainers, activities, story'],
        ['SEARCH', 'Look for clues, lost items and hidden finds'],
        ['MAP', 'Region map: travel, Pokemon per area, requests'],
        ['GUIDE', 'What to do next'],
        ['FIGHT / CATCH / RUN', 'Battle actions'],
        ['BAG / POTION', 'Items, medicine and evolution stones'],
        ['TEAM / PC / TRADE / DEX', 'Your Pokemon, storage, trades, Pokedex'],
        ['MART / HEAL', 'Shop, or visit the Pokemon Center'],
        ['QUESTS', 'Quest Board: jobs from around the region, with rewards'],
        ['JOURNAL / CARD / AWARDS', 'Story, requests and your Trainer Card'],
        ['SAVE / LOAD / OPTIONS / AUTO', 'System']
    ];
    openInfoModal('COMMANDS', `<p style="margin-top:0">Type a command and press COMMAND (or Enter). Anything else is sent to the Professor.</p>
        <div class="help-grid">${rows.map(([c, d]) => `<code>${c}</code><span>${d}</span>`).join('')}</div>`, null, 'auto');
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
        if (Math.random() < 0.3) response += " (Add an API key in MENU > OPTIONS for smarter answers!)";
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
    - Wild Pokemon in ${areaName(gameState.location)} this adventure: ${areaPool(gameState.location).map(([id, r]) => M.species(id).name + ' (' + r + ')').join(', ')}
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

// Plain-text version of the GUIDE's first step (for the offline Professor)
function nextStepText() {
    const st = gameState.story;
    const ch = currentChapter();
    if (!healthy().length) return 'Your team needs rest first. Visit the Poke Center from the MENU.';
    if (!ch) return "You're the Champion! Try to complete your Pokedex and help everyone with their requests.";
    if (gameState.location !== ch.area) return `Head to ${areaName(ch.area)} on the MAP. That's where the story continues.`;
    if (!st.introSeen[st.chapter]) return `EXPLORE ${areaName(ch.area)} and see what's going on.`;
    if (st.bossReady) return `${bossLabel(ch)} is waiting for you. EXPLORE when your team is ready!`;
    const left = ch.objectives.filter((o, i) => objectiveCount(i) < o.count).map(o => o.label.toLowerCase());
    return left.length ? `Your next goals: ${left.join(' and ')}.` : 'Keep exploring!';
}

function generateAIResponse(text) {
    // Questions about this adventure come first
    const mon = Object.values(window.PokeData.species).find(sp => sp.name.length > 2 && text.includes(sp.name.toLowerCase()));
    if (mon && /(where|find|catch|get)/.test(text)) {
        const id = Number(Object.keys(window.PokeData.species).find(k => window.PokeData.species[k] === mon));
        return dexWhere(id).replace(/<[^>]+>/g, '').replace('Found in:', `${mon.name} can be found in:`).replace('Not found in the wild', `${mon.name} isn't found in the wild`);
    }
    if (/(what|where).*(next|now|go|do)|stuck|lost|help me|hint/.test(text)) return nextStepText();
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
    const dot = document.querySelector('#tab-chat .tab-dot');
    if (dot && div.classList.contains('from-prof') && !document.body.classList.contains('tab-chat')) dot.hidden = false;
}
