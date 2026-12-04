// =====================================================================
// Field activities: things that happen on the road besides battles.
// Pop quizzes, "Who's that Pokemon?", rescues, fishing, digging, berry
// bushes, dojo training and forks in the trail. Each area has its own mix
// (ACT_AREAS), and story chapters ask for some of them: an objective's
// type can be any key of ACT. Loaded after game.js and uses its helpers.
// =====================================================================
const ACT = {
    quiz: { name: 'Pokemon Quiz', icon: 'guide', how: "Professor Oak's aide Quinn quizzes trainers she meets. Keep EXPLORING to run into her. Get 2 of 3 right to pass." },
    silhouette: { name: "Who's That Pokemon?", icon: 'dex', how: 'Shadowy Pokemon appear while you EXPLORE. Name them from their outline!' },
    rescue: { name: 'Rescue', icon: 'heart', how: 'EXPLORE to find Pokemon in trouble. Read the hint and send the team member whose type fits the job.' },
    forage: { name: 'Berry Bush', icon: 'berry', how: 'Berry bushes turn up while you EXPLORE. Pick, share or leave the berries.' },
    fishing: { name: 'Fishing', icon: 'rod', how: 'EXPLORE near water to find a fishing spot. Tap REEL IN the moment something bites!' },
    dig: { name: 'Dig Site', icon: 'shovel', how: 'EXPLORE to find soft ground, then pick a spot. Watch where your partner sniffs!' },
    training: { name: 'Dojo Training', icon: 'fight', how: 'Black Belts offer training while you EXPLORE: power training, team drills or meditation.' },
    crossroads: { name: 'Crossroads', icon: 'map', how: 'When the trail splits, pick a path: tall grass, trainer tracks or the lookout.' }
};

// What each area offers (weights). Story objectives and Quest Board jobs boost the ones they need.
const ACT_AREAS = {
    meadow: { quiz: 3, silhouette: 3, rescue: 3, forage: 3, crossroads: 2 },
    forest: { rescue: 4, forage: 3, fishing: 2, silhouette: 2, quiz: 2, crossroads: 2 },
    coast: { fishing: 5, dig: 3, rescue: 2, silhouette: 2, quiz: 2, crossroads: 2 },
    canyon: { dig: 5, training: 3, rescue: 2, quiz: 2, silhouette: 2, crossroads: 2 },
    marsh: { fishing: 4, rescue: 4, quiz: 2, silhouette: 2, training: 1, crossroads: 2 },
    snow: { forage: 3, rescue: 3, fishing: 3, training: 3, dig: 1, silhouette: 2, crossroads: 2 },
    night: { silhouette: 4, quiz: 3, forage: 2, rescue: 2, training: 1, crossroads: 2 },
    cave: { dig: 5, training: 3, rescue: 2, quiz: 2, silhouette: 2, crossroads: 2 },
    hollow: { rescue: 4, silhouette: 4, training: 3, quiz: 2, forage: 1, crossroads: 2 }
};

const capWord = t => t.charAt(0).toUpperCase() + t.slice(1);
const monName = id => M.species(id).name;
function shuffled(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
}
function weightedKey(weights) {
    const keys = Object.keys(weights).filter(k => weights[k] > 0);
    let roll = Math.random() * keys.reduce((sum, k) => sum + weights[k], 0);
    for (const k of keys) { roll -= weights[k]; if (roll <= 0) return k; }
    return keys[keys.length - 1];
}
const allPoolIds = () => [...new Set(GD.AREA_ORDER.flatMap(a => areaPool(a).map(([id]) => id)))];
// n distinct Pokemon names other than `name` (for multiple choice)
const decoyNames = (name, n) => [...new Set(shuffled(allPoolIds()).map(monName))].filter(x => x !== name).slice(0, n);

function giveItem(key, qty = 1, verb = 'received') {
    const it = GD.ITEMS[key];
    if (!it) return;
    gameState.inventory[key] = (gameState.inventory[key] || 0) + qty;
    toast(`You ${verb} ${qty > 1 ? `${qty} ${it.name}s` : `${/^[AEIOU]/.test(it.name) ? 'an' : 'a'} ${it.name}`}!`);
    Scene.fx('item');
}
function giveMoney(amount, text) {
    gameState.player.money += amount;
    toast(text || `You got $${amount}!`);
    Scene.fx('money');
}
// A small thank-you present that fits how far you are in the story
function smallGift(verb) {
    const c = Math.min(gameState.story.chapter, 7);
    const opts = [
        ['pokeballs', 1], ['potions', 1],
        c >= 2 ? ['greatballs', 1] : null, c >= 2 ? ['superpotions', 1] : null, c >= 1 ? ['fullheals', 1] : null,
        c >= 4 ? ['ultraballs', 1] : null, c >= 3 && Math.random() < 0.25 ? [pickOne(Object.keys(GD.ITEMS).filter(k => GD.ITEMS[k].stone)), 1] : null
    ].filter(Boolean);
    const [key, qty] = pickOne(opts);
    giveItem(key, qty, verb);
}
// A Pokemon joins you without a battle (rescues, fossils)
function welcomeMon(mon) {
    mon.owned = true;
    mon.friendship = Math.max(mon.friendship, 120);
    markCaught(mon.id);
    if (gameState.team.length < MAX_TEAM) {
        gameState.team.push(mon);
        toast(`${mon.name} joined your team!`);
        if (gameState.team.length === MAX_TEAM) queueBond('teamFull');
    } else {
        gameState.box.push(mon);
        toast(`${mon.name} was sent to the PC Box.`);
    }
}

// Count a finished activity for the story, the Quest Board and the Trainer Card
function actDone(kind, ok = true) {
    if (!ok) return;
    const s = gameState.stats;
    s.acts = s.acts || {};
    s.acts[kind] = (s.acts[kind] || 0) + 1;
    storyEvent(kind);
    Quests.event('act', { kind });
}

// Activity objectives of this chapter that still need doing here
function pendingActKinds(loc) {
    const st = gameState.story;
    const ch = currentChapter();
    if (!ch || ch.area !== loc || st.bossReady || !st.introSeen[st.chapter]) return [];
    return ch.objectives.filter((o, i) => ACT[o.type] && objectiveCount(i) < o.count).map(o => o.type);
}

function pickActivity(loc) {
    const w = { ...(ACT_AREAS[loc] || { crossroads: 1 }) };
    const need = pendingActKinds(loc);
    need.forEach(k => { w[k] = (w[k] || 0) + 20; });
    Quests.wantedActs().forEach(k => { if (w[k]) w[k] += 3; });
    const last = gameState.lastAct;
    if (last && w[last] && Object.keys(w).length > 1 && !need.includes(last)) w[last] *= 0.25;
    return weightedKey(w);
}

async function runActivity(kind) {
    const loc = gameState.location;
    kind = kind || pickActivity(loc);
    gameState.lastAct = kind;
    try {
        await ACTIVITY[kind](loc);
    } finally {
        if (!battle) Dialogue.close();
    }
    updateUI();
    if (!battle) {
        await playBonds();
        checkLevelUp();
        saveGame(true);
    }
}

// ---------------------------------------------------------------- pop quiz
function quizMons() {
    const pool = areaPool(gameState.location).map(([id]) => id);
    const seen = gameState.dex.seen.filter(id => M.species(id));
    return [...new Set([...pool, ...seen])];
}
function quizQuestions() {
    const T = Object.keys(GD.TYPE_CHART);
    const eff = (a, d) => GD.effectiveness(a, [d]);
    const makers = {
        super() {
            const def = pickOne(T.filter(d => T.some(a => eff(a, d) > 1)));
            const ans = pickOne(T.filter(a => eff(a, def) > 1));
            return {
                q: `Which move type is super effective against ${capWord(def)}-type Pokemon?`,
                ans: capWord(ans), wrong: shuffled(T.filter(a => eff(a, def) <= 1)).slice(0, 3).map(capWord),
                why: `${capWord(ans)} moves deal double damage to ${capWord(def)} types.`
            };
        },
        immune() {
            const def = pickOne(T.filter(d => T.some(a => eff(a, d) === 0)));
            const ans = pickOne(T.filter(a => eff(a, def) === 0));
            return {
                q: `Which move type has NO effect on ${capWord(def)}-type Pokemon?`,
                ans: capWord(ans), wrong: shuffled(T.filter(a => eff(a, def) > 0 && a !== def)).slice(0, 3).map(capWord),
                why: `${capWord(def)} types are completely immune to ${capWord(ans)} moves.`
            };
        },
        monType() {
            const sp = M.species(pickOne(quizMons()));
            const ans = pickOne(sp.types);
            return {
                q: sp.types.length > 1 ? `${sp.name} has two types. Which of these is one of them?` : `What type is ${sp.name}?`,
                ans: capWord(ans), wrong: shuffled(T.filter(t => !sp.types.includes(t))).slice(0, 3).map(capWord),
                why: `${sp.name} is ${sp.types.map(capWord).join('/')} type.`
            };
        },
        evo() {
            const ids = quizMons().filter(id => (M.species(id).evo || []).some(e => M.species(e.to)));
            if (!ids.length) return makers.super();
            const sp = M.species(pickOne(ids));
            const e = pickOne(sp.evo.filter(x => M.species(x.to)));
            const ans = M.species(e.to).name;
            const how = e.trigger === 'level-up' && e.level ? `at level ${e.level}` : e.trigger === 'use-item' ? `with a ${GD.ITEMS[e.item] ? GD.ITEMS[e.item].name : String(e.item).replace(/-/g, ' ')}` : e.trigger === 'trade' ? 'when it is traded' : e.happiness ? `when it levels up${e.time ? ' at ' + e.time : ''} with high friendship` : 'as it grows';
            return { q: `What does ${sp.name} evolve into?`, ans, wrong: decoyNames(ans, 4).filter(n => n !== sp.name).slice(0, 3), why: `${sp.name} evolves into ${ans} ${how}.` };
        }
    };
    return shuffled(Object.keys(makers)).slice(0, 3).map(k => makers[k]());
}

async function actQuiz() {
    const st = gameState.story;
    const Q = 'QUINN';
    await Scene.npcEnter(GD.SPRITE(GD.PEOPLE.QUINN.sprite));
    const met = st.metQuinn;
    st.metQuinn = true;
    await Dialogue.show(met ? [[Q, pickOne([
        "{name}! Perfect timing. I've written some brand-new questions!",
        'Back for another round, {name}? The Professor loves my quiz data.',
        "Ooh, {partner} looks smarter every time I see it. Let's test you both!",
        "I've been studying all night. Can you keep up with me today?"
    ])]] : [
        [Q, "Oh! You must be {name}! I'm Quinn, Professor Oak's aide."],
        [Q, "I'm checking how much new trainers know about Pokemon. Three questions, and there's a prize if you get two right!"]
    ]);
    const go = await Dialogue.ask('Take the Pokemon quiz?', ['Bring it on!', 'Maybe later']);
    if (go !== 0) {
        await Dialogue.show([[Q, "No problem! I'll be around. Brush up on your type matchups!"]]);
        await Scene.npcLeave();
        return;
    }
    let score = 0;
    const qs = quizQuestions();
    for (let i = 0; i < qs.length; i++) {
        const q = qs[i];
        const opts = shuffled([q.ans, ...q.wrong]);
        const pick = await Dialogue.ask(`QUESTION ${i + 1}/3: ${q.q}`, opts, { auto: Math.random() < 0.7 ? opts.indexOf(q.ans) : Math.floor(Math.random() * opts.length) });
        if (opts[pick] === q.ans) {
            score++;
            haptic(20);
            Scene.emote('trainer', '!', 0.7);
            await Dialogue.show([[Q, `${pickOne(['Correct!', "That's right!", 'Spot on!', 'Exactly!'])} ${q.why}`]]);
        } else {
            Scene.emote('partner', '...', 1);
            await Dialogue.show([[Q, `Ooh, not quite! The answer was ${q.ans}. ${q.why}`]]);
        }
    }
    const c = Math.min(st.chapter, 7);
    gameState.player.exp += 10 + score * 10;
    if (score === 3) {
        await Dialogue.show([[Q, 'Three out of three! A perfect score! The Professor will be thrilled.'], ['PARTNER', '{cry} ({partner} looks very proud of you.)']]);
        giveItem(c >= 2 ? 'greatballs' : 'pokeballs', c >= 2 ? 1 : 2);
        giveMoney(60 * (c + 1), `Quinn also gave you $${60 * (c + 1)} for research help!`);
    } else if (score === 2) {
        await Dialogue.show([[Q, "Two out of three. You pass! Here's your prize."]]);
        giveItem(c >= 2 ? 'superpotions' : 'potions', 1);
    } else {
        await Dialogue.show([[Q, `${score} out of 3... Keep studying, okay? Try again next time!`]]);
    }
    await Scene.npcLeave();
    actDone('quiz', score >= 2);
}

// ---------------------------------------------------------------- who's that Pokemon?
async function actSilhouette(loc) {
    const pool = areaPool(loc).filter(([, r]) => r !== 'r' || Math.random() < 0.35).map(([id]) => id);
    const id = pickOne(pool);
    const name = monName(id);
    logStory('A shadow moves on the path ahead...');
    await Scene.npcEnter(M.spriteUrl(id), { mon: true, shade: true, emote: '?' });
    await Dialogue.show([
        ['SYS', pickOne(['A Pokemon-shaped shadow stops on the path, watching you.', 'Something steps out of the gloom... but you can only see its outline.', 'A mysterious silhouette blocks the trail!'])],
        ['PARTNER', '{cry} ({partner} tilts its head at the shadow.)']
    ]);
    const opts = shuffled([name, ...decoyNames(name, 3)]);
    const pick = await Dialogue.ask("Who's that Pokemon?", opts, { auto: Math.random() < 0.65 ? opts.indexOf(name) : 0 });
    await Scene.npcReveal();
    markSeen(id);
    if (opts[pick] !== name) {
        await Dialogue.show([['SYS', `It was ${name}! It darts away before you can get a better look.`], ['PARTNER', '{cry} ({partner} pats your leg. Next time!)']]);
        await Scene.npcLeave();
        return;
    }
    haptic([30, 30, 30]);
    gameState.player.exp += 15;
    await Dialogue.show([['SYS', `It's ${name}! You got it right!`], ['PARTNER', '{cry} ({partner} cheers!)']]);
    actDone('silhouette');
    const c = await Dialogue.ask(`The ${name} seems curious about you.`, ['Try to catch it!', 'Wave goodbye']);
    if (c === 0 && ensureHealthyLead()) {
        Dialogue.close();
        await Scene.npcLeave();
        await startWildBattle({ species: id, intro: `The ${name} wants to play!` });
        return;
    }
    await Dialogue.show([['SYS', `The ${name} sniffs {partner}, then scampers off. It left something behind!`]]);
    await Scene.npcLeave();
    smallGift('found');
}

// ---------------------------------------------------------------- rescue
const TROUBLES = {
    thorns: { text: '{mon} is tangled in a thorny bramble and can\'t move!', hint: 'A Pokemon that can snip branches, or talk to plants, could free it.', types: ['grass', 'bug', 'normal', 'fighting'], fix: '{helper} carefully clears the thorns away.' },
    tree: { text: '{mon} is stuck high up in a tree, too scared to climb down.', hint: 'Something that can fly, float, or reach up with vines could help.', types: ['flying', 'psychic', 'grass', 'ghost'], fix: '{helper} reaches the branch and brings {mon} down gently.' },
    stream: { text: '{mon} is clinging to a rock in the middle of a rushing stream!', hint: 'A strong swimmer, or something that can fly over the water, could reach it.', types: ['water', 'flying', 'grass'], fix: '{helper} reaches {mon} and pulls it safely to the bank.' },
    rocks: { text: 'A rockslide has pinned {mon} under heavy stones!', hint: 'A tough, strong Pokemon could shift those rocks.', types: ['fighting', 'rock', 'ground', 'steel'], fix: '{helper} heaves the rocks aside!' },
    mud: { text: '{mon} is sinking into thick, sticky mud!', hint: 'Vines to pull, wings to lift, or water to loosen the mud would help.', types: ['grass', 'flying', 'water', 'ground'], fix: '{helper} hauls {mon} out of the mud with a big squelch!' },
    ice: { text: '{mon} is frozen stuck to the ice!', hint: 'Something warm, or a strong blow to crack the ice, should work.', types: ['fire', 'fighting', 'rock', 'steel'], fix: '{helper} cracks the ice and frees {mon}.' },
    dark: { text: '{mon} is lost in the dark and too frightened to move.', hint: 'A light in the dark, or a calm and gentle mind, would reach it.', types: ['fire', 'electric', 'psychic', 'ghost', 'fairy'], fix: '{helper} lights the way, and {mon} creeps out, trembling.' },
    net: { text: '{mon} is tangled in a Team Eclipse capture net!', hint: 'Sharp claws, sharp leaves or strong hands could tear the net.', types: ['bug', 'normal', 'fighting', 'grass', 'steel'], fix: '{helper} tears the net apart!' },
    collar: { text: '{mon} is wearing a Team Rocket collar that sparks whenever it tries to run!', hint: 'Something that shrugs off electricity, or strong, careful hands, could pry it open.', types: ['ground', 'fighting', 'steel', 'electric'], fix: '{helper} pries the collar open and it clatters to the ground!' }
};
const AREA_TROUBLES = {
    meadow: ['thorns', 'tree', 'net'], forest: ['thorns', 'tree', 'stream', 'net'], coast: ['stream', 'rocks', 'net'],
    canyon: ['rocks', 'net'], marsh: ['mud', 'stream', 'net'], snow: ['ice', 'rocks'], night: ['dark', 'tree', 'net'], cave: ['rocks', 'dark'], hollow: ['collar', 'collar', 'dark', 'rocks']
};

async function actRescue(loc) {
    const tr = TROUBLES[pickOne(AREA_TROUBLES[loc] || ['net'])];
    const enc = rollEncounter(loc, { noRare: true });
    const nm = monName(enc.id);
    const fill = (t, helper) => t.replace(/\{mon\}/g, nm).replace(/\{helper\}/g, helper || 'You');
    const first = tr.text.replace('{mon}', `a wild ${nm}`).replace(/^./, ch => ch.toUpperCase());
    logStory('You hear a frightened cry nearby!');
    await Scene.npcEnter(M.spriteUrl(enc.id), { mon: true, emote: '!' });
    await Dialogue.show([['SYS', first], ['PARTNER', '{cry} ({partner} looks up at you, worried.)'], ['SYS', `HINT: ${tr.hint}`]]);
    const tried = new Set();
    let ok = false, helper = null;
    for (let attempt = 0; attempt < 2 && !ok; attempt++) {
        const cands = gameState.team.filter(m => m.hp > 0 && !tried.has(m.uid));
        const choices = cands.map(m => ({ m, label: `${m.name} (${m.types.map(capWord).join('/')})` }));
        if (!tried.has('hand')) choices.push({ m: null, label: "I'll do it myself" });
        if (!choices.length) break;
        const fits = choices.findIndex(ch => ch.m && ch.m.types.some(t => tr.types.includes(t)));
        const pick = await Dialogue.ask(attempt ? 'Try something else?' : `Who should help ${nm}?`, choices.map(ch => ch.label), { auto: fits >= 0 && Math.random() < 0.75 ? fits : 0 });
        const ch = choices[Math.max(0, pick)];
        tried.add(ch.m ? ch.m.uid : 'hand');
        if (ch.m) {
            const good = ch.m.types.some(t => tr.types.includes(t));
            ok = Math.random() < (good ? 0.95 : 0.3);
            helper = ok ? ch.m : null;
            await Dialogue.show(ok
                ? [['SYS', `${ch.m.name}, you're up!`], ['SYS', fill(tr.fix, ch.m.name)]]
                : [['SYS', `${ch.m.name}, you're up!`], ['SYS', `${ch.m.name} tries its best, but it can't quite manage...`]]);
        } else {
            ok = Math.random() < 0.45;
            await Dialogue.show(ok
                ? [['PLAYER', 'Hang on, I\'ve got you!'], ['SYS', `You work ${nm} free with your own hands. Phew!`]]
                : [['PLAYER', 'Hang on, I\'ve got you!'], ['SYS', "It's no use. You can't do it alone..."]]);
        }
    }
    if (!ok) {
        await Dialogue.show([['SYS', `With a desperate wriggle, ${nm} frees itself and flees, still frightened.`], ['PARTNER', '{cry} ({partner} watches it go, a little sad.)']]);
        await Scene.npcLeave();
        return;
    }
    gameState.stats.rescued = (gameState.stats.rescued || 0) + 1;
    gameState.player.exp += 20;
    if (helper) M.addFriendship(helper, 5);
    gameState.team.filter(isPartner).forEach(p => M.addFriendship(p, 2));
    Scene.emote('npc', '!!', 1);
    await Dialogue.show([['SYS', `${nm} is free!`], ['PARTNER', '{cry} ({partner} sighs with relief.)']]);
    actDone('rescue');
    if (Math.random() < 0.25) { // only now and then does a rescued Pokemon want to join
        const c = await Dialogue.ask(`${nm} looks up at you with shining eyes. It wants to come with you!`, ['Welcome it aboard!', 'Let it go home']);
        if (c === 0) {
            await Scene.npcVanish();
            welcomeMon(M.create(enc.id, enc.level, { owned: true, shiny: enc.shiny }));
            await Dialogue.show([['PARTNER', '{cry} ({partner} welcomes the newcomer!)']]);
            return;
        }
        await Dialogue.show([['SYS', `${nm} nuzzles your hand, then hurries home.`]]);
        await Scene.npcLeave();
        return;
    }
    await Dialogue.show([['SYS', `${nm} nuzzles {partner}, then scampers off. It left something behind as thanks!`]]);
    await Scene.npcLeave();
    smallGift('found');
}

// ---------------------------------------------------------------- fishing
// Water Pokemon that bite on a line here (on top of the area's own water types)
const FISH = {
    forest: [129, 129, 118, 60], coast: [129, 129, 72, 116, 90, 98, 120, 118],
    marsh: [129, 60, 60, 118, 54, 79], snow: [129, 86, 90, 87], cave: [129, 118, 98]
};

// Wait for the bite, then tap REEL IN in time. Resolves 'hooked' | 'early' | 'late'.
async function reelGame() {
    let bitten = false, t2 = null;
    const ask = Dialogue.ask('You cast your line... Wait for a bite, then REEL IN!', ['REEL IN!'], { auto: false });
    const windowMs = autoPlay ? 1600 : settings.text === 'slow' ? 1400 : 1100;
    const t1 = setTimeout(() => {
        bitten = true;
        Dialogue.setText('!! Something is biting! REEL IN!');
        elements.dialogue.classList.add('alert');
        Scene.emote('trainer', '!', 0.9);
        haptic([40, 30, 40]);
        if (autoPlay) setTimeout(() => Dialogue.pick(0), 300 + Math.random() * 600);
        t2 = setTimeout(() => Dialogue.cancel(), windowMs);
    }, 1300 + Math.random() * 2600);
    const pick = await ask;
    clearTimeout(t1);
    clearTimeout(t2);
    elements.dialogue.classList.remove('alert');
    return pick < 0 ? 'late' : bitten ? 'hooked' : 'early';
}

async function actFishing(loc) {
    const st = gameState.story;
    if (!st.rod) {
        const ch = currentChapter();
        const ode = ch && ch.npc === 'ODE' && ch.area === loc;
        const who = ode ? 'ODE' : `@Fisherman ${pickOne(TRAINERS.fisherman.names)}`;
        await Scene.npcEnter(GD.SPRITE('fisherman'));
        await Dialogue.show([
            [who, ode ? "Hey, kid! You can't read the sea without a rod. Here, take my old one." : 'Hey there! These waters are full of Pokemon, you know. Ever tried fishing?'],
            ...(ode ? [] : [[who, "Here, take my spare OLD ROD. I've got a dozen of 'em at home!"]]),
            ['SYS', 'You received the OLD ROD!'],
            [who, 'When something bites, REEL IN fast! Too early or too late and it gets away.']
        ]);
        st.rod = true;
        Scene.fx('item');
        await Scene.npcLeave();
    } else {
        logStory(pickOne(['You find a quiet spot by the water.', 'The water here looks deep and full of life.', 'Ripples spread across the water. Something is down there!']));
    }
    for (let cast = 0; cast < 3; cast++) {
        Scene.emote('trainer', '...', 1.4);
        const result = await reelGame();
        if (result === 'hooked') return landCatch(loc);
        await Dialogue.show([['SYS', result === 'early' ? 'You reeled in too early... nothing on the hook.' : 'Too slow! Whatever it was got away.']]);
        if (cast < 2) {
            const again = await Dialogue.ask('Cast again?', ['Cast again!', 'Pack up']);
            if (again !== 0) return;
        }
    }
}

async function landCatch(loc) {
    haptic([50, 40, 80]);
    gameState.stats.fished = (gameState.stats.fished || 0) + 1;
    actDone('fishing');
    if (Math.random() < 0.7 && ensureHealthyLead()) {
        const poolWater = areaPool(loc).filter(([pid, r]) => r !== 'r' && M.species(pid).types.includes('water')).map(([pid]) => pid);
        const id = pickOne([...poolWater, ...(FISH[loc] || [129])]);
        await Dialogue.show([['SYS', `You landed a wild ${monName(id)}!`]]);
        Dialogue.close();
        await startWildBattle({ species: id, intro: `You reeled in a ${monName(id)}!` });
        return;
    }
    const c = Math.min(gameState.story.chapter, 7);
    const finds = [
        () => Dialogue.show([['SYS', 'You fished up... an old boot.'], ['PARTNER', '{cry} ({partner} thinks this is the funniest thing ever.)']]),
        async () => { await Dialogue.show([['SYS', 'You fished up a soggy coin pouch!']]); giveMoney(40 + c * 25); },
        async () => { await Dialogue.show([['SYS', 'Something shiny is caught on the hook!']]); giveItem(c >= 2 && Math.random() < 0.5 ? 'greatballs' : 'pokeballs', 1, 'fished up'); },
        async () => { await Dialogue.show([['SYS', 'A glittering blue stone is tangled in the line!']]); giveItem('water-stone', 1, 'fished up'); }
    ];
    await pickOne(Math.random() < 0.15 ? finds.slice(3) : finds.slice(0, 3))();
}

// ---------------------------------------------------------------- digging
const DIG_SPOTS = {
    coast: ['By the driftwood', 'Under the palm tree', 'Near the tide pools'],
    canyon: ['By the old pillar', 'Under the red cliff', 'In the dry riverbed'],
    cave: ['By the glowing crystal', 'Under a fallen rock', 'In the dark corner'],
    snow: ['By the frozen pine', 'Under the snowdrift', 'Beside the icy boulder']
};
const FOSSILS = {
    helix: { name: 'Helix Fossil', id: 138 },
    dome: { name: 'Dome Fossil', id: 140 },
    amber: { name: 'Old Amber', id: 142 }
};

async function actDig(loc) {
    const st = gameState.story;
    st.fossils = st.fossils || [];
    const spots = DIG_SPOTS[loc] || ['On the left', 'In the middle', 'On the right'];
    const order = shuffled([0, 1, 2]); // [treasure, small find, empty]
    const honest = Math.random() < 0.7;
    const sniff = honest ? order[0] : pickOne([order[1], order[2]]);
    await Dialogue.show([
        ['SYS', pickOne(['You notice a patch of soft, freshly turned ground.', 'The ground here sounds hollow under your feet...', 'Something glints under the dirt!'])],
        ['PARTNER', `{cry} ({partner} sniffs around... and paws at the spot ${spots[sniff].toLowerCase()}.)`]
    ]);
    const pick = await Dialogue.ask('Where do you dig?', spots, { auto: sniff });
    Scene.fx('search');
    await wait(700);
    const c = Math.min(st.chapter, 7);
    if (pick === order[0]) {
        const missing = Object.keys(FOSSILS).filter(k => !st.fossils.some(f => f.k === k));
        if ((loc === 'canyon' || loc === 'cave') && missing.length && Math.random() < 0.4) {
            const k = pickOne(missing);
            st.fossils.push({ k, done: false });
            Scene.fx('item');
            await Dialogue.show([['SYS', `You dug up the ${FOSSILS[k].name}!`], ['SYS', 'It looks like an ancient Pokemon. Maybe the Pokemon Center lab can bring it back to life...']]);
        } else {
            const roll = Math.random();
            if (roll < 0.3) giveItem(pickOne(Object.keys(GD.ITEMS).filter(k => GD.ITEMS[k].stone)), 1, 'dug up');
            else if (roll < 0.6) giveMoney(150 + c * 80, `You dug up a Nugget! A collector paid $${150 + c * 80} for it.`);
            else giveItem(c >= 4 ? 'ultraballs' : c >= 2 ? 'greatballs' : 'pokeballs', 1, 'dug up');
        }
        haptic([30, 30, 60]);
        await Dialogue.show([['PARTNER', '{cry} ({partner} is covered in dirt and very pleased with itself.)']]);
        actDone('dig');
    } else if (pick === order[1]) {
        if (Math.random() < 0.5) giveItem(Math.random() < 0.5 ? 'pokeballs' : 'potions', 1, 'dug up');
        else giveMoney(20 + c * 15, `You dug up a few old coins worth $${20 + c * 15}.`);
        actDone('dig');
    } else {
        const diggers = areaPool(loc).filter(([pid, r]) => r !== 'r' && M.species(pid).types.some(t => t === 'ground' || t === 'rock')).map(([pid]) => pid);
        if (diggers.length && Math.random() < 0.4 && ensureHealthyLead()) {
            const id = pickOne(diggers);
            await Dialogue.show([['SYS', `Nothing but dirt... and a sleepy ${monName(id)} that you just woke up! It looks grumpy!`]]);
            Dialogue.close();
            await startWildBattle({ species: id, intro: `The grumpy ${monName(id)} attacks!` });
            return;
        }
        Scene.fx('nothing');
        await Dialogue.show([['SYS', 'Nothing but dirt and pebbles here.'], ['PARTNER', honest ? "{cry} ({partner} huffs. It was sniffing at the right spot all along!)" : '{cry} ({partner} looks a little sheepish.)']]);
    }
}

// Fossils from digging come back to life at the Pokemon Center
async function reviveFossils() {
    const st = gameState.story;
    const todo = (st.fossils || []).filter(f => !f.done);
    for (const f of todo) {
        const fo = FOSSILS[f.k];
        await Dialogue.show([['NURSE', `Oh my! Is that a ${fo.name}? Our research lab can bring the Pokemon inside back to life!`], ['SYS', 'The nurse hurries into the back room... A bright light flashes!']]);
        f.done = true;
        const lvl = clampN((active() ? active().level : 15) - 2, 10, 40);
        const mon = M.create(fo.id, lvl, { owned: true });
        Scene.fx('levelup');
        welcomeMon(mon);
        await Dialogue.show([['NURSE', `Here you go! Your ${fo.name} became ${mon.name}! Please take good care of it.`]]);
    }
}

// ---------------------------------------------------------------- berry bush
const BERRIES = ['Oran', 'Sitrus', 'Pecha', 'Rawst', 'Cheri', 'Leppa'];
async function actForage(loc) {
    const berry = pickOne(BERRIES);
    await Dialogue.show([['SYS', pickOne([`You find a bush heavy with ripe ${berry} Berries!`, `A ${berry} Berry bush grows beside the path, branches drooping with fruit.`])], ['PARTNER', '{cry} ({partner} stares at the berries. Its stomach rumbles.)']]);
    const c = Math.min(gameState.story.chapter, 7);
    const pick = await Dialogue.ask('What do you do?', ['Pick some for later', 'Share them with your team', 'Leave them for wild Pokemon'], { auto: Math.floor(Math.random() * 3) });
    if (pick === 0) {
        giveItem(c >= 3 ? 'superpotions' : 'potions', 1, 'packed berries worth');
        await Dialogue.show([['PARTNER', '{cry} ({partner} sneaks one for itself when you are not looking.)']]);
    } else if (pick === 1) {
        gameState.team.forEach(m => {
            if (m.hp > 0) { m.hp = Math.min(m.maxHp, m.hp + Math.ceil(m.maxHp * 0.3)); m.status = null; }
            M.addFriendship(m, 3);
        });
        Scene.fx('heal');
        toast('Your team shared the berries. HP restored a little, and they look happier!');
        await Dialogue.show([['PARTNER', '{cry} ({partner} munches happily, juice all over its face.)']]);
    } else {
        await Dialogue.show([['SYS', 'You leave the berries be and step back quietly...']]);
        const wild = areaPool(loc).filter(([, r]) => r !== 'c').map(([pid]) => pid);
        const id = pickOne(wild.length ? wild : areaPool(loc).map(([pid]) => pid));
        await Scene.npcEnter(M.spriteUrl(id), { mon: true, emote: '?' });
        markSeen(id);
        await Dialogue.show([['SYS', `A shy ${monName(id)} creeps out to eat. It glances at you gratefully.`]]);
        if (Math.random() < 0.5 && ensureHealthyLead()) {
            const ch = await Dialogue.ask(`The ${monName(id)} seems to trust you.`, ['Try to catch it!', 'Let it eat in peace']);
            if (ch === 0) {
                Dialogue.close();
                await Scene.npcLeave();
                actDone('forage');
                await startWildBattle({ species: id, intro: `The ${monName(id)} is ready to play!` });
                return;
            }
        }
        await Dialogue.show([['SYS', `The ${monName(id)} finishes eating and leaves something at your feet before it goes.`]]);
        await Scene.npcLeave();
        smallGift('found');
    }
    actDone('forage');
}

// ---------------------------------------------------------------- dojo training
async function actTraining(loc) {
    const ch = currentChapter();
    const jun = ch && ch.objectives.some(o => o.type === 'training') && ch.area === loc;
    const who = jun ? 'JUN' : `@Black Belt ${pickOne(TRAINERS.blackbelt.names)}`;
    await Scene.npcEnter(GD.SPRITE('blackbelt'));
    await Dialogue.show([[who, pickOne([
        'Hoo-ah! You and your Pokemon look like you could use some training!',
        "Halt! I can see it in your eyes. You want to get stronger. I'll help!",
        'Strong body, strong spirit! Will you train with me today?'
    ])]]);
    const lead = active();
    const pick = await Dialogue.ask('Train with the Black Belt?', [`Power training (${lead.name})`, 'Team drills (everyone)', 'Meditation (rest)', 'No thanks'], { auto: 1 });
    const toNext = m => (m.level >= 100 ? 0 : M.expAt(M.species(m.id).growth, m.level + 1) - m.exp);
    if (pick === 0) {
        await Dialogue.show([[who, 'Again! Faster! HARDER!'], ['SYS', `${lead.name} trains until it can barely stand!`]]);
        lead.hp = Math.max(1, lead.hp - Math.ceil(lead.maxHp * 0.35));
        await gainExp(lead, Math.max(10, Math.ceil(toNext(lead) * 0.95)), true);
        M.addFriendship(lead, 2);
    } else if (pick === 1) {
        await Dialogue.show([[who, 'One, two! One, two! Everyone together!'], ['SYS', 'Your whole team runs drills side by side.']]);
        for (const m of gameState.team) if (m.hp > 0) await gainExp(m, Math.max(5, Math.ceil(toNext(m) * 0.4)), m === lead, 'from the drills');
    } else if (pick === 2) {
        await Dialogue.show([[who, 'Breathe in... and out. Feel your strength return.'], ['SYS', 'You and your team sit in silence for a while.']]);
        healAll();
        gameState.team.forEach(m => M.addFriendship(m, 2));
        Scene.fx('heal');
        toast('Your team is fully rested!');
    } else {
        await Dialogue.show([[who, 'Hmph. Come back when your spirit is ready!']]);
        await Scene.npcLeave();
        return;
    }
    await Dialogue.show([[who, pickOne(['Excellent! Your bond is getting stronger.', 'Good work! Rest well tonight.', 'Hoo-ah! That is the spirit!'])]]);
    await Scene.npcLeave();
    actDone('training');
    await runEvolutions();
}

// ---------------------------------------------------------------- crossroads
async function actCrossroads(loc) {
    await Dialogue.show([['SYS', pickOne(['The trail splits three ways.', 'You reach a fork in the path. Which way?', 'Three paths lead off from here.'])]]);
    const pick = await Dialogue.ask('Which way do you go?', ['Into the tall grass', 'Follow the trainer tracks', 'Climb up to the lookout'], { auto: Math.floor(Math.random() * 3) });
    actDone('crossroads');
    if (pick === 0 && ensureHealthyLead()) {
        Dialogue.close();
        await startWildBattle({ rareBoost: 3, intro: 'You push into the deep grass... rare Pokemon like to hide in here!' });
    } else if (pick === 1 && ensureHealthyLead() && gameState.stats.battles > 0) {
        Dialogue.close();
        await startTrainerBattle({ approach: false }); // you chose to follow the tracks
    } else {
        const unseen = areaPool(loc).map(([pid]) => pid).filter(pid => !gameState.dex.seen.includes(pid));
        if (unseen.length) {
            const id = pickOne(unseen);
            markSeen(id);
            await Dialogue.show([['SYS', `From the lookout, you spot a wild ${monName(id)} far below! It's added to your Pokedex.`], ['PARTNER', '{cry} ({partner} points excitedly.)']]);
        } else {
            await Dialogue.show([['SYS', `You can see all of ${areaName(loc)} from up here. Something glints by your feet...`]]);
            smallGift('found');
        }
        gameState.team.forEach(m => M.addFriendship(m, 1));
    }
}

const ACTIVITY = {
    quiz: actQuiz, silhouette: actSilhouette, rescue: actRescue, fishing: actFishing,
    dig: actDig, forage: actForage, training: actTraining, crossroads: actCrossroads
};
