// =====================================================================
// Quest Board: three jobs posted by people around the region at a time.
// Catch a certain Pokemon, beat some trainers, deliver a parcel, go fishing,
// spot new Pokemon... Finish one, CLAIM the reward on the board (MENU > QUESTS)
// and a new job goes up. Loaded after game.js and game/activities.js.
// =====================================================================
const Quests = (() => {
    // People who post jobs (sprites with measured bounds; f = name list)
    const GIVERS = [
        { sprite: 'lass', cls: 'Lass', f: 1 }, { sprite: 'beauty', cls: 'Beauty', f: 1 }, { sprite: 'picnicker', cls: 'Picnicker', f: 1 },
        { sprite: 'pokefanf', cls: 'Pokefan', f: 1 }, { sprite: 'teacher', cls: 'Teacher', f: 1 }, { sprite: 'aromalady', cls: 'Aroma Lady', f: 1 },
        { sprite: 'youngster', cls: 'Youngster', f: 0 }, { sprite: 'hiker', cls: 'Hiker', f: 0 }, { sprite: 'gentleman', cls: 'Gentleman', f: 0 },
        { sprite: 'supernerd', cls: 'Super Nerd', f: 0 }, { sprite: 'fisherman', cls: 'Fisherman', f: 0 }, { sprite: 'bugcatcher', cls: 'Bug Catcher', f: 0 }
    ];
    const NAMES = [['Milo', 'Theo', 'Otto', 'Finn', 'Gus', 'Cyrus', 'Pip', 'Hugo'], ['Ada', 'Juno', 'Rosa', 'Ivy', 'Lulu', 'Maple', 'Nell', 'Poppy']];
    const person = () => { const g = pickOne(GIVERS); return { sprite: g.sprite, name: `${g.cls} ${pickOne(NAMES[g.f])}` }; };

    const ACT_GOAL = {
        quiz: [1, 'Pass a Pokemon quiz'], silhouette: [2, 'Name 2 shadow Pokemon'], rescue: [1, 'Rescue a Pokemon in trouble'],
        forage: [2, 'Visit 2 berry bushes'], fishing: [2, 'Reel in 2 catches'], dig: [2, 'Dig up 2 finds'], training: [1, 'Train with a Black Belt']
    };
    const ACT_NOTE = {
        quiz: "Quinn says nobody has passed her quiz this week. Prove her wrong!",
        silhouette: "There are shadows on the trails at dusk. Can you tell me who they are?",
        rescue: 'Wild Pokemon keep getting stuck since the lights fell. Please help one out!',
        forage: "I'm baking berry pies for the Pokemon Center. Find me some bushes!",
        fishing: "I bet you can't out-fish me. Reel in two and I'll eat my hat!",
        dig: 'My grandpa buried treasure somewhere out there. Help me dig!',
        training: 'A real trainer trains with a Black Belt at least once!'
    };

    const unlockedAreas = () => gameState.unlocked.filter(a => GD.AREAS[a]);
    const plural = w => (/man$/.test(w) ? w.replace(/man$/, 'men') : /[^aeiou]y$/.test(w) ? w.replace(/y$/, 'ies') : /s$/.test(w) ? w + 'es' : w + 's');
    const label = q => q.label;

    // Each maker returns a quest or null when it doesn't fit this save yet
    const MAKERS = {
        catch() {
            const ids = [...new Set(unlockedAreas().flatMap(a => areaPool(a).filter(([, r]) => r !== 'r').map(([id]) => id)))];
            const fresh = ids.filter(id => !gameState.dex.caught.includes(id));
            const id = pickOne(fresh.length && Math.random() < 0.75 ? fresh : ids);
            const name = M.species(id).name;
            return { kind: 'catch', species: id, count: 1, label: `Catch ${/^[AEIOU]/.test(name) ? 'an' : 'a'} ${name}`, note: pickOne([`I've always wanted to see a ${name} up close!`, `My little brother keeps asking about ${name}. Can you catch one?`, `For my research: one ${name}, please. It stays with you, I just need the Pokedex data!`]) };
        },
        trainer() {
            const keys = [...new Set(unlockedAreas().flatMap(a => Object.keys(W.TRAINER_AREAS[a] || {})))].filter(k => TRAINERS[k]);
            if (!keys.length) return null;
            const tc = TRAINERS[pickOne(keys)];
            const many = plural(tc.cls);
            return { kind: 'trainer', cls: tc.cls, count: 2, label: `Beat 2 ${many}`, note: pickOne([`The ${many} around here are getting cocky. Teach them a lesson!`, `I lost to a ${tc.cls} yesterday... Can you win one back for me? Two, even?`]) };
        },
        act() {
            const kinds = [...new Set(unlockedAreas().flatMap(a => Object.keys(ACT_AREAS[a] || {})))].filter(k => ACT_GOAL[k]);
            if (!kinds.length) return null;
            const k = pickOne(kinds);
            return { kind: 'act', act: k, count: ACT_GOAL[k][0], label: ACT_GOAL[k][1], note: ACT_NOTE[k] };
        },
        deliver() {
            const areas = unlockedAreas().filter(a => a !== gameState.location);
            if (!areas.length) return null;
            const area = pickOne(areas);
            const to = person();
            const what = pickOne(['a parcel', 'a letter', 'a basket of berries', 'a lost scarf', 'a jar of honey']);
            return { kind: 'deliver', area, to, what, count: 1, label: `Bring ${what} to ${titleName(to.name)} (${areaName(area)})`, note: `Could you take ${what} to ${titleName(to.name)} in ${areaName(area)}? Just EXPLORE there and they'll find you.` };
        },
        seen() {
            const unseen = unlockedAreas().flatMap(a => areaPool(a).map(([id]) => id)).filter(id => !gameState.dex.seen.includes(id));
            if (new Set(unseen).size < 3) return null;
            return { kind: 'seen', count: 3, label: 'Spot 3 new Pokemon', note: 'Professor Oak needs more Pokedex data. Any 3 Pokemon you have never seen before!' };
        },
        win() {
            const area = pickOne(unlockedAreas());
            return { kind: 'win', area, count: 3, label: `Win 3 battles in ${areaName(area)}`, note: `Wild Pokemon in ${areaName(area)} have been rowdy lately. Show them who's boss!` };
        }
    };
    const WEIGHTS = { catch: 3, trainer: 2, act: 4, deliver: 2, seen: 2, win: 1 };
    const ICON = q => (q.kind === 'act' ? ACT[q.act].icon : { catch: 'ball', trainer: 'fight', deliver: 'bag', seen: 'dex', win: 'explore' }[q.kind]);

    function reward(kind) {
        const c = Math.min(gameState.story.chapter, 7);
        const stones = Object.keys(GD.ITEMS).filter(k => GD.ITEMS[k].stone);
        const opts = [
            { money: 150 + c * 100 + (kind === 'deliver' ? 100 : 0) },
            { item: c >= 2 ? 'greatballs' : 'pokeballs', qty: 2 },
            { item: c >= 4 ? 'hyperpotions' : c >= 2 ? 'superpotions' : 'potions', qty: 1 },
            c >= 1 ? { item: 'fullheals', qty: 1 } : null,
            c >= 4 && Math.random() < 0.3 ? { item: 'revives', qty: 1 } : null,
            c >= 4 ? { item: 'ultraballs', qty: 1 } : null,
            c >= 3 && Math.random() < 0.35 ? { item: pickOne(stones), qty: 1 } : null
        ].filter(Boolean);
        return pickOne(opts);
    }
    const rewardText = r => (r.money ? `$${r.money}` : `${r.qty > 1 ? r.qty + 'x ' : ''}${GD.ITEMS[r.item].name}`);

    function make(avoid = []) {
        const w = { ...WEIGHTS };
        avoid.forEach(k => { w[k] = (w[k] || 0) * 0.15; });
        for (let tries = 0; tries < 12; tries++) {
            const q = MAKERS[weightedKey(w)]();
            if (!q) continue;
            const b = gameState.board;
            if (b && b.quests.some(o => o.label === q.label)) continue;
            return Object.assign(q, {
                id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
                from: person(), n: 0, ready: false, reward: reward(q.kind)
            });
        }
        return Object.assign(MAKERS.win(), { id: Date.now().toString(36), from: person(), n: 0, ready: false, reward: reward('win') });
    }

    function ensure() {
        if (!gameState.team.length) return null;
        let b = gameState.board;
        if (!b || !Array.isArray(b.quests)) b = gameState.board = { quests: [], done: 0 };
        while (b.quests.length < 3) b.quests.push(make(b.quests.map(q => q.kind)));
        return b;
    }
    const list = () => (gameState.board && gameState.board.quests) || [];

    // Progress from the rest of the game
    function event(type, info = {}) {
        let changed = false;
        list().forEach(q => {
            if (q.ready) return;
            const hit = (type === 'catch' && q.kind === 'catch' && info.mon && info.mon.id === q.species)
                || (type === 'trainer' && q.kind === 'trainer' && info.cls === q.cls)
                || (type === 'act' && q.kind === 'act' && info.kind === q.act)
                || (type === 'seen' && q.kind === 'seen')
                || (type === 'win' && q.kind === 'win' && info.area === q.area);
            if (!hit) return;
            q.n = Math.min(q.count, q.n + 1);
            changed = true;
            if (q.n >= q.count) {
                q.ready = true;
                toast(`Quest complete: ${label(q)}! Claim your reward on the QUEST BOARD.`);
                haptic([20, 40, 20]);
            } else logStory(`Quest: ${label(q)} (${q.n}/${q.count})`);
        });
        if (changed) renderObjectives();
    }

    const readyCount = () => list().filter(q => q.ready).length;
    const wantedActs = () => list().filter(q => !q.ready && q.kind === 'act').map(q => q.act);
    const deliveryHere = () => list().find(q => !q.ready && q.kind === 'deliver' && q.area === gameState.location) || null;

    // The parcel's recipient finds you
    async function deliver(q) {
        const who = '@' + q.to.name;
        await Scene.npcEnter(GD.SPRITE(q.to.sprite));
        await Dialogue.show([
            [who, pickOne([`Excuse me! Are you {name}? ${titleName(q.from.name)} said you'd be coming!`, `Oh! That must be ${q.what} from ${titleName(q.from.name)}!`])],
            ['SYS', `You hand over ${q.what}.`],
            [who, pickOne(['Thank you so much! Tell them I said hi!', "You came all this way? You're a lifesaver!", 'Perfect timing. I was just thinking about it!'])]
        ]);
        await Scene.npcLeave();
        q.n = 1;
        q.ready = true;
        gameState.player.exp += 15;
        toast(`Delivered! Claim your reward on the QUEST BOARD.`);
        renderObjectives();
        saveGame(true);
    }

    function render() {
        const b = ensure();
        if (!b) return;
        const ico = n => (window.Icons ? Icons.svg(n) : '');
        const cards = b.quests.map(q => {
            const where = q.kind === 'catch' ? (() => {
                const areas = unlockedAreas().filter(a => areaPool(a).some(([id]) => id === q.species)).map(areaName);
                return areas.length ? ` · Found in ${areas.join(', ')}` : '';
            })() : q.kind === 'act' ? ` · ${unlockedAreas().filter(a => (ACT_AREAS[a] || {})[q.act]).map(areaName).slice(0, 3).join(', ')}` : '';
            return `<div class="quest-card ${q.ready ? 'ready' : ''}">
                <span class="ico">${ico(ICON(q))}</span>
                <div class="q-main"><b>${escapeHtml(label(q))}</b>
                    <span class="q-note">"${escapeHtml(q.note)}" <i>- ${escapeHtml(titleName(q.from.name))}</i></span>
                    <span class="q-meta">Reward: ${escapeHtml(rewardText(q.reward))}${escapeHtml(where)}</span></div>
                <div class="q-side"><span class="progress-chip">${q.ready ? 'DONE!' : `${q.n}/${q.count}`}</span>
                    ${q.ready ? `<button class="primary" onclick="Quests.claim('${q.id}')">CLAIM</button>` : `<button onclick="Quests.skip('${q.id}')" title="Swap this job for a different one">SKIP</button>`}</div>
            </div>`;
        }).join('');
        openInfoModal('QUEST BOARD', `<p class="guide-lead">Jobs posted by people around the region. Finish one, then CLAIM it here and a new job goes up.</p>
            <div class="quest-list">${cards}</div>
            <p class="field-note">Jobs finished: ${b.done}. Activities like fishing, digging and rescues happen while you EXPLORE.</p>`,
        readyCount() ? `${readyCount()} READY` : `${b.done} DONE`, 'board');
    }

    function claim(id) {
        const b = ensure();
        const i = b ? b.quests.findIndex(q => q.id === id && q.ready) : -1;
        if (i < 0) return;
        if (battle) { toast('Finish the battle first!'); return; }
        const q = b.quests[i];
        if (q.reward.money) giveMoney(q.reward.money, `${titleName(q.from.name)} paid you $${q.reward.money}!`);
        else giveItem(q.reward.item, q.reward.qty, 'received');
        gameState.player.exp += 25;
        b.done++;
        gameState.stats.quests = (gameState.stats.quests || 0) + 1;
        b.quests.splice(i, 1, make(b.quests.filter(o => o !== q).map(o => o.kind)));
        checkLevelUp();
        renderObjectives();
        saveGame(true);
        render();
    }

    function skip(id) {
        const b = ensure();
        const i = b ? b.quests.findIndex(q => q.id === id && !q.ready) : -1;
        if (i < 0) return;
        const old = b.quests[i];
        b.quests.splice(i, 1, make([old.kind, ...b.quests.filter(o => o !== old).map(o => o.kind)]));
        saveGame(true);
        render();
    }

    return { ensure, list, event, readyCount, wantedActs, deliveryHere, deliver, open: render, claim, skip, icon: ICON, rewardText };
})();
