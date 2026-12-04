// Pokemon individuals: stats, natures, IVs/EVs, experience curves, moves, evolution.
// Formulas follow the main series (Gen 3+ stats, Gen 7 experience).
window.Mon = (function () {
    'use strict';
    const PD = window.PokeData;

    const STATS = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'];
    const STAT_LABEL = { hp: 'HP', atk: 'Attack', def: 'Defense', spa: 'Sp. Atk', spd: 'Sp. Def', spe: 'Speed', accuracy: 'accuracy', evasion: 'evasiveness' };
    const API_STAT = { attack: 'atk', defense: 'def', 'special-attack': 'spa', 'special-defense': 'spd', speed: 'spe', accuracy: 'accuracy', evasion: 'evasion' };

    // nature: [raised stat, lowered stat]
    const NATURES = {
        Hardy: [null, null], Lonely: ['atk', 'def'], Brave: ['atk', 'spe'], Adamant: ['atk', 'spa'], Naughty: ['atk', 'spd'],
        Bold: ['def', 'atk'], Docile: [null, null], Relaxed: ['def', 'spe'], Impish: ['def', 'spa'], Lax: ['def', 'spd'],
        Timid: ['spe', 'atk'], Hasty: ['spe', 'def'], Serious: [null, null], Jolly: ['spe', 'spa'], Naive: ['spe', 'spd'],
        Modest: ['spa', 'atk'], Mild: ['spa', 'def'], Quiet: ['spa', 'spe'], Bashful: [null, null], Rash: ['spa', 'spd'],
        Calm: ['spd', 'atk'], Gentle: ['spd', 'def'], Sassy: ['spd', 'spe'], Careful: ['spd', 'spa'], Quirky: [null, null]
    };

    // Shiny odds for a Pokemon met in the wild (much better than the main games' 1/4096)
    const SHINY_ODDS = 1 / 300;
    const species = id => PD.species[id];
    const move = key => (key === 'struggle' ? STRUGGLE : PD.moves[key]);
    const STRUGGLE = { name: 'Struggle', type: null, power: 50, acc: null, pp: 1, pri: 0, cls: 'physical', cat: 'damage', ail: 'none', ailCh: 0, crit: 0, drain: 0, heal: 0, flinch: 0, minH: null, maxH: null, statCh: 0, stats: [], target: 'selected-pokemon' };

    // Experience needed to reach a level, per growth rate
    function expAt(growth, L) {
        if (L <= 1) return 0;
        const c = L * L * L;
        switch (growth) {
            case 'fast': return Math.floor(4 * c / 5);
            case 'medium': return c;
            case 'medium-slow': return Math.max(0, Math.floor(1.2 * c - 15 * L * L + 100 * L - 140));
            case 'slow': return Math.floor(5 * c / 4);
            case 'slow-then-very-fast': // Erratic
                if (L < 50) return Math.floor(c * (100 - L) / 50);
                if (L < 68) return Math.floor(c * (150 - L) / 100);
                if (L < 98) return Math.floor(c * Math.floor((1911 - 10 * L) / 3) / 500);
                return Math.floor(c * (160 - L) / 100);
            case 'fast-then-very-slow': // Fluctuating
                if (L < 15) return Math.floor(c * (Math.floor((L + 1) / 3) + 24) / 50);
                if (L < 36) return Math.floor(c * (L + 14) / 50);
                return Math.floor(c * (Math.floor(L / 2) + 32) / 50);
            default: return c;
        }
    }

    const spriteUrl = (id, back, shiny) =>
        `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${back ? 'back/' : ''}${shiny ? 'shiny/' : ''}${id}.png`;

    function calcStats(mon) {
        const sp = species(mon.id);
        const nat = NATURES[mon.nature] || [null, null];
        const out = {};
        STATS.forEach((k, i) => {
            const core = Math.floor((2 * sp.base[i] + mon.ivs[i] + Math.floor(mon.evs[i] / 4)) * mon.level / 100);
            if (k === 'hp') out.hp = core + mon.level + 10;
            else out[k] = Math.floor((core + 5) * (nat[0] === k ? 1.1 : nat[1] === k ? 0.9 : 1));
        });
        return out;
    }

    // Species-derived fields (name, types, sprites) + experience bar
    function sync(mon) {
        const sp = species(mon.id);
        mon.species = sp.name;
        mon.name = mon.nickname || sp.name;
        mon.types = sp.types.slice();
        mon.type = mon.types[0];
        mon.sprites = { front: spriteUrl(mon.id, false, mon.shiny), back: spriteUrl(mon.id, true, mon.shiny) };
        const lo = expAt(sp.growth, mon.level), hi = expAt(sp.growth, mon.level + 1);
        mon.expPct = mon.level >= 100 ? 1 : Math.max(0, Math.min(1, (mon.exp - lo) / (hi - lo)));
    }

    // Recalculate stats; HP keeps the damage already taken (as in the games)
    function refresh(mon, fullHeal) {
        const oldMax = mon.maxHp || 0;
        mon.stats = calcStats(mon);
        mon.maxHp = mon.stats.hp;
        if (fullHeal) mon.hp = mon.maxHp;
        else if (mon.hp > 0 || !oldMax) mon.hp = Math.max(1, Math.min(mon.maxHp, (mon.hp || 0) + (mon.maxHp - oldMax)));
        sync(mon);
    }

    // The four most recent level-up moves at this level (how wild Pokemon get their moves)
    function movesAt(id, level) {
        const list = species(id).learn.filter(([l]) => l <= level).map(([, m]) => m);
        const out = [];
        for (const m of list) {
            const i = out.indexOf(m);
            if (i >= 0) out.splice(i, 1);
            out.push(m);
        }
        return out.slice(-4);
    }
    const newMovesAt = (id, level) => [...new Set(species(id).learn.filter(([l]) => l === level).map(([, m]) => m))];
    const evolutionMoves = id => [...new Set(species(id).learn.filter(([l]) => l === 0).map(([, m]) => m))];
    const slot = key => ({ key, pp: move(key).pp, maxPp: move(key).pp });

    function create(id, level, opts = {}) {
        const sp = species(id);
        const iv = () => (opts.iv != null ? opts.iv : Math.floor(Math.random() * 32));
        const names = Object.keys(NATURES);
        const mon = {
            uid: Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
            id, level,
            nickname: opts.nickname || null,
            exp: expAt(sp.growth, level),
            nature: opts.nature || names[Math.floor(Math.random() * names.length)],
            ivs: STATS.map(iv),
            evs: [0, 0, 0, 0, 0, 0],
            gender: sp.gender < 0 ? null : (Math.random() * 8 < sp.gender ? 'F' : 'M'),
            shiny: opts.shiny != null ? opts.shiny : Math.random() < SHINY_ODDS,
            friendship: sp.happy != null ? sp.happy : 70,
            moves: (opts.moves || movesAt(id, level)).map(slot),
            status: null,
            sleepTurns: 0,
            owned: !!opts.owned
        };
        refresh(mon, true);
        return mon;
    }

    // Gen 7 experience formula (scaled by the level difference)
    function expGain(foe, recipient, { trainer, share }) {
        const b = species(foe.id).exp || 50;
        const L = foe.level, Lp = recipient.level;
        const base = (b * L) / (5 * (share ? 3 : 1)); // the bench gets a third (Exp. Share)
        const scale = Math.pow((2 * L + 10) / (L + Lp + 10), 2.5);
        return Math.floor(base * scale * (trainer ? 1.5 : 1)) + 1;
    }

    // Effort values from defeating a Pokemon (max 252 per stat, 510 total)
    function gainEVs(mon, foe) {
        const y = species(foe.id).ev;
        for (let i = 0; i < 6; i++) {
            const total = mon.evs.reduce((s, v) => s + v, 0);
            const add = Math.min(y[i], 252 - mon.evs[i], 510 - total);
            if (add > 0) mon.evs[i] += add;
        }
    }

    function addFriendship(mon, amount) {
        mon.friendship = Math.max(0, Math.min(255, (mon.friendship || 70) + amount));
    }

    // level-up evolutions; some need high friendship (and the right time of day) instead of a level
    const levelEvolution = (mon, night) => (species(mon.id).evo || []).find(e => e.trigger === 'level-up' && (
        (e.level && mon.level >= e.level) ||
        (!e.level && e.happiness && (mon.friendship || 0) >= e.happiness && (!e.time || (e.time === 'night') === !!night)))) || null;
    const evoHow = e => (e.trigger === 'level-up' && e.level ? `Lv ${e.level}`
        : e.trigger === 'level-up' && e.happiness ? `high friendship${e.time ? ', at ' + e.time : ''}`
        : e.trigger === 'use-item' ? (window.GameData && GameData.ITEMS[e.item] ? GameData.ITEMS[e.item].name : String(e.item).replace(/-/g, ' '))
        : 'trade');
    const itemEvolution = (mon, item) => (species(mon.id).evo || []).find(e => e.trigger === 'use-item' && e.item === item) || null;
    const tradeEvolution = mon => (species(mon.id).evo || []).find(e => e.trigger === 'trade') || null;

    function evolve(mon, toId) {
        mon.id = toId;
        refresh(mon, false);
        return evolutionMoves(toId);
    }

    // Keep older save data usable
    function migrate(old) {
        if (!old) return null;
        if (old.ivs && old.evs && old.nature && Array.isArray(old.moves) && typeof old.moves[0] === 'object') {
            sync(old);
            return old;
        }
        const id = species(old.id) ? old.id : 25;
        const mon = create(id, old.level || 5, { owned: true });
        if (old.hp != null && old.maxHp) mon.hp = Math.max(0, Math.min(mon.maxHp, Math.round(mon.maxHp * old.hp / old.maxHp)));
        return mon;
    }

    const genderSymbol = mon => (mon.gender === 'F' ? '♀' : mon.gender === 'M' ? '♂' : '');

    return {
        SHINY_ODDS,
        STATS, STAT_LABEL, API_STAT, NATURES, STRUGGLE, species, move, expAt, spriteUrl, calcStats, refresh, sync,
        movesAt, newMovesAt, evolutionMoves, slot, create, expGain, gainEVs, addFriendship,
        levelEvolution, evoHow, itemEvolution, tradeEvolution, evolve, migrate, genderSymbol
    };
})();
