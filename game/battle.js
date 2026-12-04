// Battle engine following main-series rules (Gen 7 mechanics, Kanto move set).
// Presentation is delegated to `ui` hooks so the same engine can run headless.
window.BattleEngine = (function () {
    'use strict';
    const GD = window.GameData, M = window.Mon;

    const rnd = n => Math.floor(Math.random() * n);
    const chance = pct => Math.random() * 100 < pct;
    const stageMul = s => (s >= 0 ? (2 + s) / 2 : 2 / (2 - s));
    const accMul = s => (s >= 0 ? (3 + s) / 3 : 3 / (3 - s));
    const CRIT = [1 / 24, 1 / 8, 1 / 2, 1];
    const POWDER = ['sleep-powder', 'stun-spore', 'poison-powder', 'spore'];
    const THAW = ['flare-blitz', 'flame-wheel', 'sacred-fire', 'scald'];
    const CHARGE = {
        'solar-beam': 'took in sunlight!', 'razor-wind': 'whipped up a whirlwind!', 'skull-bash': 'tucked in its head!',
        'sky-attack': 'became cloaked in a harsh light!', fly: 'flew up high!', dig: 'burrowed its way under the ground!'
    };
    const INVULN = { fly: ['gust', 'thunder', 'twister', 'sky-uppercut', 'hurricane', 'smack-down'], dig: ['earthquake', 'magnitude', 'fissure'] };
    const LOCK = ['thrash', 'petal-dance', 'outrage'];
    const CRASH = ['jump-kick', 'high-jump-kick'];
    const SELF_KO = ['self-destruct', 'explosion'];
    const FIXED = {
        'sonic-boom': () => 20,
        'dragon-rage': () => 40,
        'seismic-toss': u => u.level,
        'night-shade': u => u.level,
        psywave: u => Math.max(1, Math.floor(u.level * (rnd(101) + 50) / 100)),
        'super-fang': (u, t) => Math.max(1, Math.floor(t.hp / 2))
    };
    const AIL = { paralysis: 'par', sleep: 'slp', poison: 'psn', burn: 'brn', freeze: 'frz' };
    const STATUS_TEXT = {
        par: 'is paralyzed! It may be unable to move!', slp: 'fell asleep!', psn: 'was poisoned!',
        tox: 'was badly poisoned!', brn: 'was burned!', frz: 'was frozen solid!'
    };
    const STATUS_IMMUNE = { par: ['electric'], brn: ['fire'], frz: ['ice'], psn: ['poison', 'steel'], tox: ['poison', 'steel'] };
    const FOE_TARGET = ['selected-pokemon', 'all-opponents', 'random-opponent', 'all-other-pokemon', 'selected-pokemon-me-first'];
    const NO_METRONOME = ['metronome', 'struggle', 'mimic', 'mirror-move', 'transform', 'helping-hand', 'protect', 'counter', 'mirror-coat', 'bide', 'focus-energy'];
    const CATCH_FAIL = ['Oh no! The Pokemon broke free!', 'Aww! It appeared to be caught!', 'Aargh! Almost had it!', 'Gah! It was so close, too!'];
    const CATCH_SCALE = 0.55; // global catch difficulty (1 = main-series odds)
    const CATCH_FLOOR = { c: 140, u: 90, r: 45 }; // lowest catch rate by how common it is in the area

    const vol = () => ({
        stages: { atk: 0, def: 0, spa: 0, spd: 0, spe: 0, accuracy: 0, evasion: 0 },
        confused: 0, flinch: false, seeded: false, trapped: 0, trapName: '', charging: null, invuln: null,
        recharge: false, lock: null, protect: false, protectChain: 0, sub: 0, disabled: null, encore: null,
        taunt: 0, focus: false, toxicN: 0, yawn: 0, transformed: null, types: null, mimic: null,
        lastMove: null, dmgTaken: { physical: 0, special: 0 }, bide: null, turnsIn: 0, moved: false
    });

    const DEFAULT_UI = {
        say: async () => {},
        attack: async (side, type, dmg, apply) => { if (apply) apply(); },
        hit: async (side, dmg, apply) => { if (apply) apply(); },
        selfHit: async (side, dmg, apply) => { if (apply) apply(); },
        residual: async (side, kind, apply) => { if (apply) apply(); },
        cast: async () => {}, stat: () => {}, ailment: () => {}, heal: () => {},
        faint: async () => {}, recall: async () => {}, release: async () => {}, sendNextFoe: async () => {},
        chooseSwitch: async (team) => team.findIndex((m, i) => i > 0 && m.hp > 0),
        catchBall: async () => {}, setHidden: () => {}, transform: () => {}, refresh: () => {},
        gainExp: async (mon, amount) => { mon.exp += amount; }
    };

    class Battle {
        // o: { kind: 'wild'|'trainer'|'guardian', team, foes, trainerName, playerName, inventory, ui }
        constructor(o) {
            this.kind = o.kind;
            this.team = o.team;
            this.foes = o.foes;
            this.fi = 0;
            this.trainerName = o.trainerName || '';
            this.playerName = o.playerName || 'You';
            this.inventory = o.inventory || {};
            this.ui = Object.assign({}, DEFAULT_UI, o.ui || {});
            this.aiSmart = o.aiSmart != null ? o.aiSmart : 1; // chance a trainer picks its best move
            this.canRun = this.kind === 'wild';
            this.canCatch = this.kind === 'wild';
            this.runTries = 0;
            this.turnNo = 0;
            this.payDay = 0;
            this.outcome = null; // won | lost | caught | ran | fled | ended
            this.vols = { p: vol(), f: vol() };
            this.side = { p: { reflect: 0, light: 0, mist: 0, rocks: false }, f: { reflect: 0, light: 0, mist: 0, rocks: false } };
            this.participants = new Set([this.team[0].uid]);
            this.actions = {};
        }

        // ------------------------------------------------------------ helpers
        mon(s) { return s === 'p' ? this.team[0] : this.foes[this.fi]; }
        vol(s) { return this.vols[s]; }
        other(s) { return s === 'p' ? 'f' : 'p'; }
        nameOf(s, mid) {
            const m = this.mon(s);
            if (s === 'p') return m.name;
            const pre = this.kind === 'wild' ? 'wild ' : this.kind === 'guardian' ? 'frenzied ' : 'opposing ';
            return `${mid ? 'the' : 'The'} ${pre}${m.name}`;
        }
        typesOf(s) { return this.vol(s).types || this.mon(s).types; }
        statOf(s, k) { const v = this.vol(s); return v.transformed ? v.transformed.stats[k] : this.mon(s).stats[k]; }
        speed(s) {
            const v = this.vol(s);
            return Math.floor(this.statOf(s, 'spe') * stageMul(v.stages.spe)) * (this.mon(s).status === 'par' ? 0.5 : 1);
        }
        movesOf(s) {
            const v = this.vol(s);
            if (v.transformed) return v.transformed.moves;
            const base = this.mon(s).moves;
            return v.mimic ? base.map((sl, i) => (i === v.mimic.index ? v.mimic.slot : sl)) : base;
        }
        slotOf(s, key) { return this.movesOf(s).find(sl => sl.key === key); }
        usable(s) {
            const v = this.vol(s);
            return this.movesOf(s).filter(sl => sl.pp > 0 && !(v.disabled && v.disabled.key === sl.key) && !(v.taunt && M.move(sl.key).cls === 'status'));
        }
        say(t) { return this.ui.say(t); }
        // Fresh volatile state for a Pokemon coming in. The sprite stays hidden here:
        // the ball animation (release / sendNextFoe) is what shows it.
        resetVol(s) {
            this.vols[s] = vol();
            this.ui.transform(s, null);
        }

        // Forced continuation (charge turn, recharge, Thrash, Bide, Encore)
        forced(s) {
            const v = this.vol(s);
            if (v.recharge) return { kind: 'move', key: '__recharge' };
            if (v.charging) return { kind: 'move', key: v.charging, continue: true };
            if (v.bide) return { kind: 'move', key: 'bide', continue: true };
            if (v.lock) return { kind: 'move', key: v.lock.key, continue: true };
            if (v.encore) {
                const sl = this.slotOf(s, v.encore.key);
                if (sl && sl.pp > 0) return { kind: 'move', key: v.encore.key };
                v.encore = null;
            }
            return null;
        }

        // Wild Pokemon mostly pick at random; trainers and guardians weigh their moves up
        aiAction() {
            const forced = this.forced('f');
            if (forced) return forced;
            const opts = this.usable('f');
            if (!opts.length) return { kind: 'move', key: 'struggle' };
            if (Math.random() > this.aiSmart) return { kind: 'move', key: opts[rnd(opts.length)].key };
            const u = this.mon('f'), t = this.mon('p');
            const scored = opts.map(sl => {
                const m = M.move(sl.key);
                let sc;
                if (m.cls === 'status') {
                    if (AIL[m.ail] || m.ail === 'leech-seed' || m.ail === 'yawn') sc = t.status ? 0 : 40;
                    else if (m.ail === 'confusion') sc = this.vol('p').confused ? 0 : 28;
                    else if (m.cat === 'heal' || sl.key === 'rest') sc = u.hp < u.maxHp / 2 ? 90 : 0;
                    else if (m.stats.length) sc = this.turnNo <= 2 ? 30 : 6;
                    else sc = 8;
                } else {
                    sc = (m.power || 55) * GD.effectiveness(m.type, this.typesOf('p')) * (this.typesOf('f').includes(m.type) ? 1.5 : 1) * ((m.acc || 100) / 100);
                }
                return { key: sl.key, sc: sc * (0.8 + Math.random() * 0.4) };
            }).sort((a, b) => b.sc - a.sc);
            return { kind: 'move', key: scored[0].key };
        }

        priorityOf(act) {
            if (act.kind === 'run') return 8;
            if (act.kind !== 'move') return 7;
            if (act.key === '__recharge') return 0;
            return M.move(act.key).pri || 0;
        }

        // ------------------------------------------------------------ turn
        async turn(playerAction) {
            if (this.outcome) return this.outcome;
            this.turnNo++;
            for (const s of ['p', 'f']) {
                const v = this.vol(s);
                v.moved = false; v.protect = false; v.flinch = false;
                v.dmgTaken = { physical: 0, special: 0 };
            }
            const pAct = this.forced('p') || playerAction;
            const fAct = this.aiAction();
            this.actions = { p: pAct, f: fAct };
            const actor = { p: this.mon('p').uid, f: this.mon('f').uid };
            const order = [['p', pAct], ['f', fAct]].sort((a, b) =>
                (this.priorityOf(b[1]) - this.priorityOf(a[1])) || (this.speed(b[0]) - this.speed(a[0])) || (Math.random() - 0.5));
            for (const [s, act] of order) {
                if (this.outcome) break;
                const m = this.mon(s);
                if (m.hp <= 0 || m.uid !== actor[s]) continue;
                await this.execute(s, act);
                this.vol(s).moved = true;
                await this.checkFaints();
            }
            if (!this.outcome) await this.endOfTurn();
            this.ui.refresh();
            return this.outcome;
        }

        async execute(s, act) {
            if (act.kind === 'move') return this.useMove(s, act.key, act);
            if (act.kind === 'switch') return this.doSwitch(act.index);
            if (act.kind === 'item') return this.useItem(act.key);
            if (act.kind === 'ball') return this.throwBall(act.key);
            if (act.kind === 'run') return this.tryRun();
        }

        // ------------------------------------------------------------ non-move actions
        async doSwitch(index) {
            const cur = this.mon('p');
            await this.say(`${cur.name}, come back!`);
            await this.ui.recall();
            [this.team[0], this.team[index]] = [this.team[index], this.team[0]];
            this.resetVol('p');
            this.participants.add(this.mon('p').uid);
            await this.say(`Go, ${this.mon('p').name}!`);
            await this.ui.release();
            await this.entryHazards('p');
        }

        async useItem(key) {
            const it = GD.ITEMS[key];
            const m = this.mon('p');
            if (!it || !this.inventory[key]) return;
            this.inventory[key]--;
            await this.say(`${this.playerName} used a ${it.name}!`);
            if (it.heal) {
                const h = Math.min(it.heal, m.maxHp - m.hp);
                this.ui.heal('p');
                m.hp += h;
                await this.say(`${m.name}'s HP was restored by ${h} point${h === 1 ? '' : 's'}.`);
            }
            if (it.cure) {
                m.status = null;
                this.vol('p').confused = 0;
                this.ui.heal('p');
                await this.say(`${m.name} was cured of its status condition!`);
            }
            this.ui.refresh();
        }

        // Gen 7 capture: modified catch rate, then four shake checks
        catchResult(ballMult) {
            const F = this.mon('f');
            // How common it is here sets a floor: a Pokemon that is everywhere in an area
            // is never as hard to catch as a rare one, even if its species is tough
            // (Murkrow or Skuntank as a Shadow Hollow regular).
            const rate = Math.max(M.species(F.id).rate, CATCH_FLOOR[F.wildRarity] || 0);
            const statusMul = (F.status === 'slp' || F.status === 'frz') ? 2 : F.status ? 1.5 : 1;
            // Harder than the main games: every catch is scaled down, more so for
            // higher-level Pokemon. Weaken it, put it to sleep, and use better Balls.
            const levelMul = Math.max(0.6, 1 - F.level / 120);
            const a = Math.floor(((3 * F.maxHp - 2 * F.hp) * rate * ballMult) / (3 * F.maxHp) * statusMul * CATCH_SCALE * levelMul);
            if (a >= 255) return { caught: true, shakes: 3 };
            const b = Math.floor(65536 / Math.pow(255 / Math.max(1, a), 0.1875));
            let n = 0;
            while (n < 4 && rnd(65536) < b) n++;
            return { caught: n === 4, shakes: Math.min(3, n) };
        }

        async throwBall(key) {
            const it = GD.ITEMS[key];
            if (!it || !this.inventory[key]) return;
            this.inventory[key]--;
            await this.say(`${this.playerName} threw a ${it.name}!`);
            if (!this.canCatch) {
                await this.say(this.kind === 'trainer' ? 'The Trainer blocked the Ball! Don\'t be a thief!' : 'It knocked the Ball away!');
                return;
            }
            const r = this.catchResult(it.ball);
            await this.ui.catchBall(key, r.shakes, r.caught);
            if (r.caught) {
                await this.say(`Gotcha! ${this.mon('f').name} was caught!`);
                this.outcome = 'caught';
            } else {
                await this.say(CATCH_FAIL[r.shakes]);
            }
        }

        async tryRun() {
            if (!this.canRun) { await this.say("There's no running from this battle!"); return; }
            if (this.vol('p').trapped) { await this.say("You can't escape!"); return; }
            this.runTries++;
            const A = this.speed('p'), B = Math.max(1, this.speed('f'));
            const ok = A >= B || rnd(256) < Math.floor(A * 128 / B) + 30 * this.runTries;
            if (ok) { await this.say('Got away safely!'); this.outcome = 'ran'; }
            else await this.say("You couldn't get away!");
        }

        // ------------------------------------------------------------ moves
        async canAct(s, key) {
            const u = this.mon(s), v = this.vol(s), who = this.nameOf(s);
            if (u.status === 'slp') {
                u.sleepTurns--;
                if (u.sleepTurns <= 0) { u.status = null; this.ui.refresh(); await this.say(`${who} woke up!`); }
                else { this.ui.ailment(s, 'slp'); await this.say(`${who} is fast asleep.`); return false; }
            }
            if (u.status === 'frz') {
                if (chance(20) || THAW.includes(key)) { u.status = null; this.ui.refresh(); await this.say(`${who} thawed out!`); }
                else { this.ui.ailment(s, 'frz'); await this.say(`${who} is frozen solid!`); return false; }
            }
            if (v.flinch) { await this.say(`${who} flinched and couldn't move!`); return false; }
            if (v.confused) {
                v.confused--;
                if (v.confused <= 0) await this.say(`${who} snapped out of its confusion!`);
                else {
                    this.ui.ailment(s, 'confusion');
                    await this.say(`${who} is confused!`);
                    if (chance(100 / 3)) {
                        const dmg = this.selfDamage(s);
                        await this.say('It hurt itself in its confusion!');
                        await this.ui.selfHit(s, dmg, () => { u.hp = Math.max(0, u.hp - dmg); });
                        return false;
                    }
                }
            }
            if (u.status === 'par' && chance(25)) {
                this.ui.ailment(s, 'par');
                await this.say(`${who} is paralyzed! It can't move!`);
                return false;
            }
            return true;
        }

        async useMove(s, key, act = {}) {
            const u = this.mon(s), uv = this.vol(s), who = this.nameOf(s);
            if (key === '__recharge') { uv.recharge = false; await this.say(`${who} must recharge!`); return; }
            if (!(await this.canAct(s, key))) {
                uv.charging = null; uv.lock = null; uv.bide = null;
                if (uv.invuln) { uv.invuln = null; this.ui.setHidden(s, false); }
                return;
            }
            const m = M.move(key);
            if (uv.taunt && m.cls === 'status') { await this.say(`${who} can't use ${m.name} after the taunt!`); return; }
            if (uv.disabled && uv.disabled.key === key) { await this.say(`${who}'s ${m.name} is disabled!`); return; }
            if (!act.continue && key !== 'struggle') {
                const sl = this.slotOf(s, key);
                if (sl) sl.pp = Math.max(0, sl.pp - 1);
            }
            if (key !== 'protect') uv.protectChain = 0;

            // two-turn moves: charge first
            if (CHARGE[key] && uv.charging !== key) {
                await this.say(`${who} used ${m.name}!`);
                uv.charging = key;
                if (key === 'fly' || key === 'dig') { uv.invuln = key; this.ui.setHidden(s, true); }
                await this.say(`${who} ${CHARGE[key]}`);
                if (key === 'skull-bash') await this.changeStats(s, [['defense', 1]], false);
                return;
            }
            if (uv.charging === key) {
                uv.charging = null;
                if (uv.invuln) { uv.invuln = null; this.ui.setHidden(s, false); }
            }
            uv.lastMove = key;
            if (key === 'bide' && act.continue) { await this.bideTurn(s); return; }
            await this.say(`${who} used ${m.name}!`);
            await this.perform(s, key, act);
            this.ui.refresh();
            void u;
        }

        // Carry out a move's effect (also used by Metronome / Mirror Move)
        async perform(s, key, act = {}) {
            const o = this.other(s);
            const u = this.mon(s), t = this.mon(o), uv = this.vol(s), tv = this.vol(o);
            const m = M.move(key);
            const who = this.nameOf(s), tname = this.nameOf(o, true);
            const fail = () => this.say('But it failed!');

            switch (key) {
                case 'protect': {
                    if (chance(100 / Math.pow(3, uv.protectChain)) && !tv.moved) {
                        uv.protect = true; uv.protectChain++;
                        this.ui.cast(s, 'normal');
                        return this.say(`${who} protected itself!`);
                    }
                    uv.protectChain = 0;
                    return fail();
                }
                case 'focus-energy':
                    if (uv.focus) return fail();
                    uv.focus = true; this.ui.cast(s, 'normal');
                    return this.say(`${who} is getting pumped!`);
                case 'helping-hand': return fail(); // no ally in single battles
                case 'splash': return this.say('But nothing happened!');
                case 'mirror-move': {
                    const last = tv.lastMove;
                    if (!last || last === 'mirror-move' || NO_METRONOME.includes(last) || !M.move(last)) return fail();
                    await this.say(`${who} used ${M.move(last).name}!`);
                    return this.perform(s, last);
                }
                case 'metronome': {
                    const keys = Object.keys(window.PokeData.moves).filter(k => !NO_METRONOME.includes(k) && !CHARGE[k]);
                    const pick = keys[rnd(keys.length)];
                    await this.say(`Waggling a finger let it use ${M.move(pick).name}!`);
                    return this.perform(s, pick);
                }
                case 'encore': {
                    const last = tv.lastMove;
                    if (!last || tv.encore || ['encore', 'mirror-move', 'transform', 'mimic', 'struggle'].includes(last) || !this.slotOf(o, last)) return fail();
                    tv.encore = { key: last, turns: 3 };
                    return this.say(`${this.nameOf(o)} must do an encore!`);
                }
                case 'disable': {
                    const last = tv.lastMove;
                    if (!last || tv.disabled || !this.slotOf(o, last)) return fail();
                    tv.disabled = { key: last, turns: 4 };
                    return this.say(`${this.nameOf(o)}'s ${M.move(last).name} was disabled!`);
                }
                case 'taunt':
                    if (tv.taunt) return fail();
                    tv.taunt = 3;
                    return this.say(`${this.nameOf(o)} fell for the taunt!`);
                case 'rest':
                    if (u.hp >= u.maxHp || u.status === 'slp') return fail();
                    u.status = 'slp'; u.sleepTurns = 3; u.hp = u.maxHp;
                    this.ui.heal(s);
                    return this.say(`${who} slept and became healthy!`);
                case 'mimic': {
                    const last = tv.lastMove;
                    const idx = this.mon(s).moves.findIndex(sl => sl.key === 'mimic');
                    if (!last || idx < 0 || uv.transformed || ['mimic', 'struggle', 'transform', 'metronome'].includes(last) || this.slotOf(s, last)) return fail();
                    uv.mimic = { index: idx, slot: { key: last, pp: 5, maxPp: 5 } };
                    return this.say(`${who} learned ${M.move(last).name}!`);
                }
                case 'teleport':
                    if (this.kind !== 'wild') return fail();
                    this.outcome = s === 'p' ? 'ran' : 'fled';
                    return this.say(s === 'p' ? `${who} teleported away!` : `${who} teleported away!`);
                case 'substitute': {
                    const cost = Math.floor(u.maxHp / 4);
                    if (uv.sub > 0) return this.say(`${who} already has a substitute!`);
                    if (u.hp <= cost) return this.say('But it does not have enough HP left to make a substitute!');
                    u.hp -= cost; uv.sub = cost;
                    this.ui.cast(s, 'normal');
                    return this.say(`${who} put in a substitute!`);
                }
                case 'transform': {
                    if (uv.transformed || tv.transformed || tv.invuln) return fail();
                    uv.transformed = {
                        id: t.id,
                        stats: { ...t.stats, ...(tv.transformed ? tv.transformed.stats : {}) },
                        moves: this.movesOf(o).map(sl => ({ key: sl.key, pp: 5, maxPp: 5 }))
                    };
                    uv.types = this.typesOf(o).slice();
                    uv.stages = { ...tv.stages };
                    this.ui.transform(s, t);
                    return this.say(`${who} transformed into ${t.species}!`);
                }
                case 'conversion': {
                    const first = this.movesOf(s)[0];
                    const type = first && M.move(first.key).type;
                    const types = this.typesOf(s);
                    if (!type || (types.length === 1 && types[0] === type)) return fail();
                    uv.types = [type];
                    return this.say(`${who} transformed into the ${type.toUpperCase()} type!`);
                }
                case 'bide':
                    uv.bide = { left: 2, dmg: 0 };
                    return this.say(`${who} is storing energy!`);
                case 'haze':
                    this.vols.p.stages = vol().stages;
                    this.vols.f.stages = vol().stages;
                    return this.say('All stat changes were eliminated!');
                case 'light-screen':
                case 'reflect':
                case 'mist': {
                    const sideKey = key === 'light-screen' ? 'light' : key;
                    if (this.side[s][sideKey]) return fail();
                    this.side[s][sideKey] = 5;
                    this.ui.cast(s, m.type);
                    const team = s === 'p' ? 'your team' : 'the opposing team';
                    if (key === 'mist') return this.say(`${team.charAt(0).toUpperCase() + team.slice(1)} became shrouded in mist!`);
                    return this.say(`${m.name} made ${team} stronger against ${key === 'reflect' ? 'physical' : 'special'} moves!`);
                }
                case 'stealth-rock':
                    if (this.side[o].rocks) return fail();
                    this.side[o].rocks = true;
                    this.ui.cast(s, 'rock');
                    return this.say(`Pointed stones float in the air around ${o === 'p' ? 'your team' : 'the opposing team'}!`);
                case 'whirlwind':
                case 'roar':
                    if (tv.protect && key === 'whirlwind' && false) return fail();
                    return this.forceOut(s, o);
            }

            if (m.cat === 'ailment') return this.statusMove(s, key, m);
            if (m.cat === 'net-good-stats' || (m.cat === 'unique' && m.stats.length)) return this.statMove(s, key, m);
            if (m.cat === 'heal') {
                if (u.hp >= u.maxHp) return this.say(`${who}'s HP is full!`);
                const h = Math.min(u.maxHp - u.hp, Math.max(1, Math.floor(u.maxHp * m.heal / 100)));
                this.ui.heal(s);
                u.hp += h;
                return this.say(`${who} had its HP restored.`);
            }
            if (m.power != null || FIXED[key] || ['counter', 'mirror-coat', 'low-kick', 'struggle'].includes(key) || m.cat === 'ohko') {
                try {
                    await this.damaging(s, key, m, act);
                } finally {
                    if (SELF_KO.includes(key) && u.hp > 0) { u.hp = 0; this.ui.refresh(); }
                }
                return;
            }
            return fail();
        }

        async bideTurn(s) {
            const uv = this.vol(s), who = this.nameOf(s), o = this.other(s);
            uv.bide.left--;
            if (uv.bide.left > 0) { await this.say(`${who} is storing energy!`); return; }
            const stored = uv.bide.dmg;
            uv.bide = null;
            await this.say(`${who} unleashed its energy!`);
            if (!stored || GD.effectiveness('normal', this.typesOf(o)) === 0) { await this.say('But it failed!'); return; }
            const t = this.mon(o);
            const dmg = stored * 2;
            await this.ui.attack(s, 'normal', dmg, () => { t.hp = Math.max(0, t.hp - dmg); }, { eff: 1 });
        }

        async forceOut(s, o) {
            const tname = this.nameOf(o);
            if (this.kind === 'wild') {
                this.outcome = 'ended';
                return this.say(o === 'f' ? `${tname} fled!` : `${tname} was blown away! The wild Pokemon got away.`);
            }
            const list = o === 'p' ? this.team : this.foes;
            const options = list.map((m, i) => i).filter(i => list[i].hp > 0 && (o === 'p' ? i !== 0 : i !== this.fi));
            if (!options.length) return this.say('But it failed!');
            const pick = options[rnd(options.length)];
            if (o === 'p') {
                await this.ui.recall();
                [this.team[0], this.team[pick]] = [this.team[pick], this.team[0]];
                this.resetVol('p');
                this.participants.add(this.mon('p').uid);
                await this.ui.release();
                await this.say(`${this.mon('p').name} was dragged out!`);
            } else {
                this.fi = pick;
                this.resetVol('f');
                await this.ui.sendNextFoe(this.mon('f'));
                await this.say(`${this.nameOf('f')} was dragged out!`);
            }
            await this.entryHazards(o);
        }

        hits(s, key, m) {
            const o = this.other(s), tv = this.vol(o), uv = this.vol(s);
            if (tv.invuln && !(INVULN[tv.invuln] || []).includes(key)) return false;
            if (m.acc == null) return true;
            const stage = Math.max(-6, Math.min(6, uv.stages.accuracy - tv.stages.evasion));
            return Math.random() * 100 < m.acc * accMul(stage);
        }

        blockedByProtect(s, key, m) {
            const tv = this.vol(this.other(s));
            return tv.protect && FOE_TARGET.includes(m.target) && key !== 'feint';
        }

        calcDamage(s, key, m, eff) {
            const o = this.other(s);
            const u = this.mon(s), t = this.mon(o), uv = this.vol(s), tv = this.vol(o);
            let power = m.power;
            if (key === 'low-kick') {
                const kg = M.species(tv.transformed ? tv.transformed.id : t.id).w / 10;
                power = kg < 10 ? 20 : kg < 25 ? 40 : kg < 50 ? 60 : kg < 100 ? 80 : kg < 200 ? 100 : 120;
            }
            if (key === 'facade' && u.status) power = 140;
            if (key === 'struggle') power = 50;
            const phys = m.cls === 'physical';
            const stage = Math.min(3, (m.crit || 0) + (uv.focus ? 2 : 0));
            const crit = Math.random() < CRIT[stage];
            let as = uv.stages[phys ? 'atk' : 'spa'], ds = tv.stages[phys ? 'def' : 'spd'];
            if (crit) { as = Math.max(0, as); ds = Math.min(0, ds); }
            const A = Math.max(1, Math.floor(this.statOf(s, phys ? 'atk' : 'spa') * stageMul(as)));
            const D = Math.max(1, Math.floor(this.statOf(o, phys ? 'def' : 'spd') * stageMul(ds)));
            let dmg = Math.floor(Math.floor(Math.floor((2 * u.level) / 5 + 2) * power * A / D) / 50) + 2;
            if (crit) dmg = Math.floor(dmg * 1.5);
            dmg = Math.floor(dmg * (85 + rnd(16)) / 100);
            if (m.type && this.typesOf(s).includes(m.type)) dmg = Math.floor(dmg * 1.5);
            dmg = Math.floor(dmg * eff);
            if (phys && u.status === 'brn' && key !== 'facade') dmg = Math.floor(dmg / 2);
            const screens = this.side[o];
            if (!crit && ((phys && screens.reflect) || (!phys && screens.light))) dmg = Math.floor(dmg / 2);
            if ((tv.invuln === 'dig' && key === 'earthquake') || (tv.invuln === 'fly' && (key === 'gust' || key === 'twister'))) dmg *= 2;
            return { dmg: Math.max(1, dmg), crit };
        }

        // Confusion self-hit: typeless 40-power physical attack on itself
        selfDamage(s) {
            const u = this.mon(s), v = this.vol(s);
            const A = Math.floor(this.statOf(s, 'atk') * stageMul(v.stages.atk));
            const D = Math.max(1, Math.floor(this.statOf(s, 'def') * stageMul(v.stages.def)));
            let dmg = Math.floor(Math.floor(Math.floor((2 * u.level) / 5 + 2) * 40 * A / D) / 50) + 2;
            dmg = Math.floor(dmg * (85 + rnd(16)) / 100);
            if (u.status === 'brn') dmg = Math.floor(dmg / 2);
            return Math.max(1, dmg);
        }

        async damaging(s, key, m, act) {
            const o = this.other(s);
            const u = this.mon(s), t = this.mon(o), uv = this.vol(s), tv = this.vol(o);
            const who = this.nameOf(s), tname = this.nameOf(o, true);
            const crash = async () => {
                if (!CRASH.includes(key)) return;
                const d = Math.max(1, Math.floor(u.maxHp / 2));
                await this.ui.residual(s, 'recoil', () => { u.hp = Math.max(0, u.hp - d); });
                await this.say(`${who} kept going and crashed!`);
            };

            if (this.blockedByProtect(s, key, m)) { await this.say(`${this.nameOf(o)} protected itself!`); await crash(); return; }
            if (key === 'feint' && tv.protect) { tv.protect = false; await this.say(`${this.nameOf(o)} fell for the feint!`); }
            if (key === 'fake-out' && uv.turnsIn > 0) { await this.say('But it failed!'); return; }
            if (key === 'sucker-punch') {
                const a = this.actions[o];
                const attacking = a && a.kind === 'move' && a.key !== '__recharge' && M.move(a.key).cls !== 'status';
                if (tv.moved || !attacking) { await this.say('But it failed!'); return; }
            }
            if (key === 'dream-eater' && t.status !== 'slp') { await this.say(`${this.nameOf(o)} wasn't affected!`); return; }

            const type = key === 'struggle' ? null : m.type;
            const eff = GD.effectiveness(type, this.typesOf(o));

            if (m.cat === 'ohko') {
                if (t.level > u.level) { await this.say(`${this.nameOf(o)} is unaffected!`); return; }
                if (eff === 0) { await this.say(`It doesn't affect ${tname}...`); return; }
                if (tv.invuln || Math.random() * 100 >= 30 + u.level - t.level) {
                    await this.ui.attack(s, type, 0, null, { miss: true });
                    await this.say(`${who}'s attack missed!`);
                    return;
                }
                const d = t.hp;
                await this.ui.attack(s, type, d, () => { t.hp = 0; }, { eff: 1 });
                await this.say("It's a one-hit KO!");
                return;
            }

            if (!this.hits(s, key, m)) {
                await this.ui.attack(s, type, 0, null, { miss: true });
                await this.say(`${who}'s attack missed!`);
                if (uv.lock) uv.lock = null;
                await crash();
                return;
            }
            if (eff === 0) { await this.say(`It doesn't affect ${tname}...`); await crash(); return; }

            let hits = 1;
            if (m.minH && m.maxH) {
                if (m.minH === m.maxH) hits = m.minH;
                else { const r = rnd(100); hits = r < 35 ? 2 : r < 70 ? 3 : r < 85 ? 4 : 5; }
            }
            let total = 0, landed = 0, anyCrit = false;
            const hadSub = tv.sub > 0;
            for (let i = 0; i < hits; i++) {
                if (t.hp <= 0 || u.hp <= 0) break;
                let dmg, crit = false;
                if (FIXED[key]) dmg = FIXED[key](u, t);
                else if (key === 'counter' || key === 'mirror-coat') {
                    const taken = uv.dmgTaken[key === 'counter' ? 'physical' : 'special'];
                    if (!taken) { await this.say('But it failed!'); return; }
                    dmg = taken * 2;
                } else {
                    const r = this.calcDamage(s, key, m, eff);
                    dmg = r.dmg; crit = r.crit;
                }
                anyCrit = anyCrit || crit;
                const toSub = tv.sub > 0;
                const apply = () => {
                    if (toSub) { tv.sub = Math.max(0, tv.sub - dmg); return; }
                    const real = Math.min(dmg, t.hp);
                    t.hp -= real;
                    total += real;
                    tv.dmgTaken[m.cls] = (tv.dmgTaken[m.cls] || 0) + real;
                    if (tv.bide) tv.bide.dmg += real;
                };
                const opts = { eff: FIXED[key] ? 1 : eff, crit };
                if (i === 0) await this.ui.attack(s, type, toSub ? 0 : dmg, apply, opts);
                else await this.ui.hit(o, toSub ? 0 : dmg, apply, Object.assign({ type }, opts));
                landed++;
                if (toSub) {
                    await this.say(`The substitute took damage for ${tname}!`);
                    if (tv.sub <= 0) await this.say(`${this.nameOf(o)}'s substitute faded!`);
                }
            }
            if (hits > 1) await this.say(`The Pokemon was hit ${landed} time${landed === 1 ? '' : 's'}!`);
            if (anyCrit) await this.say('A critical hit!');
            if (!FIXED[key] && key !== 'counter' && key !== 'mirror-coat') {
                if (eff > 1) await this.say("It's super effective!");
                else if (eff < 1) await this.say("It's not very effective...");
            }
            this.ui.refresh();

            // drain / recoil
            if (m.drain > 0 && total > 0 && u.hp > 0) {
                const h = Math.min(u.maxHp - u.hp, Math.max(1, Math.floor(total * m.drain / 100)));
                if (h > 0) { this.ui.heal(s); u.hp += h; await this.say(`${this.nameOf(o)} had its energy drained!`); }
            }
            const recoil = key === 'struggle' ? Math.max(1, Math.floor(u.maxHp / 4)) : (m.drain < 0 && total > 0 ? Math.max(1, Math.floor(total * -m.drain / 100)) : 0);
            if (recoil && u.hp > 0) {
                await this.ui.residual(s, 'recoil', () => { u.hp = Math.max(0, u.hp - recoil); });
                await this.say(`${who} was damaged by the recoil!`);
            }

            // secondary effects (blocked by a substitute)
            if (t.hp > 0 && !hadSub) {
                if (m.flinch && !tv.moved && chance(m.flinch)) tv.flinch = true;
                if (m.ail !== 'none' && m.ailCh && chance(m.ailCh)) await this.inflict(o, m.ail, key, true);
                if (m.cat === 'damage-lower' && m.stats.length && chance(m.statCh || 100)) await this.changeStats(o, m.stats, true);
            }
            if (m.cat === 'damage-raise' && m.stats.length && u.hp > 0 && chance(m.statCh || 100)) await this.changeStats(s, m.stats, false);
            if (key === 'clear-smog' && t.hp > 0) { tv.stages = vol().stages; await this.say(`${this.nameOf(o)}'s stat changes were removed!`); }
            if (key === 'hyper-beam') uv.recharge = true;
            if (key === 'pay-day' && s === 'p') { this.payDay += 5 * u.level; await this.say('Coins were scattered everywhere!'); }
            if (LOCK.includes(key)) {
                if (!act.continue) uv.lock = { key, left: 1 + rnd(2) };
                else uv.lock.left--;
                if (uv.lock && uv.lock.left <= 0) {
                    uv.lock = null;
                    if (!uv.confused && u.hp > 0) { uv.confused = 2 + rnd(4); await this.say(`${who} became confused due to fatigue!`); }
                }
            }
            if (key === 'dragon-tail' && t.hp > 0 && u.hp > 0) await this.forceOut(s, o);
            if (key === 'u-turn' && u.hp > 0 && !this.outcome && t.hp > 0) await this.uTurn(s);
        }

        async uTurn(s) {
            if (s === 'p') {
                if (!this.team.some((m, i) => i > 0 && m.hp > 0)) return;
                const idx = await this.ui.chooseSwitch(this.team, true);
                if (idx == null || idx <= 0) return;
                await this.say(`${this.mon('p').name} went back to ${this.playerName}!`);
                await this.ui.recall();
                [this.team[0], this.team[idx]] = [this.team[idx], this.team[0]];
                this.resetVol('p');
                this.participants.add(this.mon('p').uid);
                await this.say(`Go, ${this.mon('p').name}!`);
                await this.ui.release();
            } else if (this.kind === 'trainer') {
                const next = this.foes.findIndex((m, i) => i !== this.fi && m.hp > 0);
                if (next < 0) return;
                this.fi = next;
                this.resetVol('f');
                await this.say(`${this.trainerName} sent out ${this.mon('f').name}!`);
                await this.ui.sendNextFoe(this.mon('f'));
            }
        }

        async statusMove(s, key, m) {
            const o = this.other(s), tv = this.vol(o);
            if (this.blockedByProtect(s, key, m)) return this.say(`${this.nameOf(o)} protected itself!`);
            if (!this.hits(s, key, m)) return this.say(`${this.nameOf(s)}'s attack missed!`);
            if (key === 'thunder-wave' && GD.effectiveness('electric', this.typesOf(o)) === 0) return this.say(`It doesn't affect ${this.nameOf(o, true)}...`);
            if (tv.sub > 0) return this.say('But it failed!');
            await this.ui.cast(s, m.type, o);
            return this.inflict(o, m.ail, key, false, s);
        }

        async statMove(s, key, m) {
            const o = this.other(s);
            const toSelf = ['user', 'users-field', 'user-and-allies', 'user-or-ally'].includes(m.target);
            if (toSelf) {
                await this.ui.cast(s, m.type);
                return this.changeStats(s, m.stats, false);
            }
            if (this.blockedByProtect(s, key, m)) return this.say(`${this.nameOf(o)} protected itself!`);
            if (!this.hits(s, key, m)) return this.say(`${this.nameOf(s)}'s attack missed!`);
            if (this.vol(o).sub > 0) return this.say('But it failed!');
            await this.ui.cast(s, m.type, o);
            return this.changeStats(o, m.stats, true);
        }

        // Apply a status condition / volatile effect to side o
        async inflict(o, ail, key, secondary, from) {
            const t = this.mon(o), tv = this.vol(o);
            const tn = this.nameOf(o);
            const failMsg = () => (secondary ? null : this.say('But it failed!'));
            if (ail === 'confusion') {
                if (tv.confused) return secondary ? null : this.say(`${tn} is already confused!`);
                tv.confused = 2 + rnd(4);
                this.ui.ailment(o, 'confusion');
                return this.say(`${tn} became confused!`);
            }
            if (ail === 'trap') {
                if (tv.trapped) return null;
                tv.trapped = 4 + rnd(2);
                tv.trapName = M.move(key).name;
                return this.say(`${tn} was trapped by ${tv.trapName}!`);
            }
            if (ail === 'leech-seed') {
                if (this.typesOf(o).includes('grass')) return this.say(`It doesn't affect ${this.nameOf(o, true)}...`);
                if (tv.seeded) return failMsg();
                tv.seeded = true;
                this.ui.ailment(o, 'seed');
                return this.say(`${tn} was seeded!`);
            }
            if (ail === 'yawn') {
                if (t.status || tv.yawn) return failMsg();
                tv.yawn = 2;
                return this.say(`${this.nameOf(from || this.other(o))} made ${this.nameOf(o, true)} drowsy!`);
            }
            if (ail === 'unknown' && key === 'tri-attack') ail = ['paralysis', 'burn', 'freeze'][rnd(3)];
            let st = AIL[ail];
            if (!st) return failMsg();
            if (key === 'toxic') st = 'tox';
            if (t.status) return secondary ? null : this.say(`${tn} is already ${({ par: 'paralyzed', slp: 'asleep', psn: 'poisoned', tox: 'poisoned', brn: 'burned', frz: 'frozen' })[t.status]}!`);
            if ((STATUS_IMMUNE[st] || []).some(ty => this.typesOf(o).includes(ty)) || (POWDER.includes(key) && this.typesOf(o).includes('grass'))) {
                return secondary ? null : this.say(`It doesn't affect ${this.nameOf(o, true)}...`);
            }
            if (secondary && tv.sub > 0) return null;
            t.status = st;
            if (st === 'slp') t.sleepTurns = 2 + rnd(3);
            if (st === 'tox') tv.toxicN = 0;
            this.ui.ailment(o, st);
            this.ui.refresh();
            return this.say(`${tn} ${STATUS_TEXT[st]}`);
        }

        async changeStats(side, changes, byFoe) {
            const v = this.vol(side), who = this.nameOf(side);
            for (const [api, delta] of changes) {
                const k = M.API_STAT[api];
                if (!k || !delta) continue;
                if (byFoe && delta < 0 && this.side[side].mist) { await this.say(`${who} is protected by the mist!`); continue; }
                const before = v.stages[k];
                const after = Math.max(-6, Math.min(6, before + delta));
                if (after === before) { await this.say(`${who}'s ${M.STAT_LABEL[k]} won't go any ${delta > 0 ? 'higher' : 'lower'}!`); continue; }
                v.stages[k] = after;
                this.ui.stat(side, delta > 0);
                const n = Math.abs(after - before);
                const word = delta > 0 ? (n >= 3 ? 'rose drastically' : n === 2 ? 'rose sharply' : 'rose') : (n >= 3 ? 'severely fell' : n === 2 ? 'harshly fell' : 'fell');
                await this.say(`${who}'s ${M.STAT_LABEL[k]} ${word}!`);
            }
        }

        async entryHazards(s) {
            if (!this.side[s].rocks) return;
            const m = this.mon(s);
            const d = Math.max(1, Math.floor(m.maxHp * GD.effectiveness('rock', this.typesOf(s)) / 8));
            await this.ui.residual(s, 'rock', () => { m.hp = Math.max(0, m.hp - d); });
            await this.say(`Pointed stones dug into ${this.nameOf(s, true)}!`);
            await this.checkFaints();
        }

        // ------------------------------------------------------------ end of turn
        async residual(s, dmg, text, kind) {
            const u = this.mon(s);
            await this.ui.residual(s, kind, () => { u.hp = Math.max(0, u.hp - dmg); });
            await this.say(text);
        }

        async endOfTurn() {
            const order = ['p', 'f'].sort((a, b) => this.speed(b) - this.speed(a));
            for (const s of order) {
                const u = this.mon(s), v = this.vol(s), who = this.nameOf(s);
                if (u.hp <= 0 || this.outcome) continue;
                if (v.yawn) {
                    v.yawn--;
                    if (v.yawn === 0 && !u.status) {
                        u.status = 'slp'; u.sleepTurns = 2 + rnd(3);
                        this.ui.ailment(s, 'slp');
                        await this.say(`${who} fell asleep!`);
                    }
                }
                if (u.status === 'brn') await this.residual(s, Math.max(1, Math.floor(u.maxHp / 16)), `${who} was hurt by its burn!`, 'brn');
                else if (u.status === 'psn') await this.residual(s, Math.max(1, Math.floor(u.maxHp / 8)), `${who} was hurt by poison!`, 'psn');
                else if (u.status === 'tox') { v.toxicN++; await this.residual(s, Math.max(1, Math.floor(u.maxHp * Math.min(15, v.toxicN) / 16)), `${who} was hurt by poison!`, 'psn'); }
                if (u.hp <= 0) continue;
                if (v.seeded) {
                    const o = this.other(s), foe = this.mon(o);
                    const d = Math.min(u.hp, Math.max(1, Math.floor(u.maxHp / 8)));
                    await this.residual(s, d, `${who}'s health is sapped by Leech Seed!`, 'seed');
                    if (foe.hp > 0) { foe.hp = Math.min(foe.maxHp, foe.hp + d); this.ui.heal(o); }
                }
                if (u.hp > 0 && v.trapped > 0) {
                    v.trapped--;
                    if (v.trapped === 0) await this.say(`${who} was freed from ${v.trapName}!`);
                    else await this.residual(s, Math.max(1, Math.floor(u.maxHp / 8)), `${who} is hurt by ${v.trapName}!`, 'trap');
                }
                if (v.taunt && --v.taunt === 0) await this.say(`${who} shook off the taunt!`);
                if (v.disabled && --v.disabled.turns === 0) { await this.say(`${who}'s ${M.move(v.disabled.key).name} is no longer disabled!`); v.disabled = null; }
                if (v.encore && --v.encore.turns === 0) { await this.say(`${who}'s encore ended!`); v.encore = null; }
                v.turnsIn++;
            }
            const labels = { reflect: 'Reflect', light: 'Light Screen', mist: 'mist' };
            for (const sd of ['p', 'f']) {
                const sc = this.side[sd];
                for (const k of ['reflect', 'light', 'mist']) {
                    if (sc[k] > 0 && --sc[k] === 0) await this.say(`${sd === 'p' ? 'Your team\'s' : "The opposing team's"} ${labels[k]} wore off!`);
                }
            }
            await this.checkFaints();
        }

        // ------------------------------------------------------------ fainting
        async checkFaints() {
            if (this.outcome) return;
            if (this.mon('f').hp <= 0) await this.foeFainted();
            if (this.outcome) return;
            if (this.mon('p').hp <= 0) await this.playerFainted();
        }

        async foeFainted() {
            const F = this.mon('f');
            this.ui.setHidden('f', false);
            await this.ui.faint('f');
            await this.say(`${this.nameOf('f')} fainted!`);
            await this.awardExp(F);
            const next = this.foes.findIndex((m, i) => i !== this.fi && m.hp > 0);
            if (this.kind === 'trainer' && next >= 0) {
                this.fi = next;
                this.resetVol('f');
                this.participants = new Set(this.mon('p').hp > 0 ? [this.mon('p').uid] : []);
                await this.say(`${this.trainerName} sent out ${this.mon('f').name}!`);
                await this.ui.sendNextFoe(this.mon('f'));
                await this.entryHazards('f');
            } else {
                this.outcome = 'won';
            }
        }

        // Everyone gets EXP (Gen 6+ Exp. Share): battlers in full, the rest half
        async awardExp(F) {
            for (const m of this.team) {
                if (m.hp <= 0 || m.level >= 100) continue;
                const participated = this.participants.has(m.uid);
                const amount = M.expGain(F, m, { trainer: this.kind !== 'wild', share: !participated });
                M.gainEVs(m, F);
                await this.ui.gainExp(m, amount, participated);
            }
        }

        async playerFainted() {
            const P = this.mon('p');
            this.ui.setHidden('p', false);
            await this.ui.faint('p');
            await this.say(`${P.name} fainted!`);
            M.addFriendship(P, -1);
            this.participants.delete(P.uid);
            if (!this.team.some(m => m.hp > 0)) { this.outcome = 'lost'; return; }
            const idx = await this.ui.chooseSwitch(this.team, false);
            [this.team[0], this.team[idx]] = [this.team[idx], this.team[0]];
            this.resetVol('p');
            this.participants.add(this.mon('p').uid);
            await this.say(`Go, ${this.mon('p').name}!`);
            await this.ui.release();
            await this.entryHazards('p');
        }
    }

    return { Battle, stageMul };
})();
