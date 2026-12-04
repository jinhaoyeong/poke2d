// =====================================================================
// Walking around by hand. Hold the arrow keys / WASD, or the pad on the scene, to
// walk along the path, up and down it, or diagonally. Walk up to a door, a sign,
// water or a berry bush and press E / Enter (or the button that pops up) to use
// it. Wild Pokemon hide in the tall grass between places, and the road has its
// own surprises every so often, the same ones EXPLORE finds.
// Loaded after game.js and activities.js and uses their helpers.
// =====================================================================
const Roam = (() => {
    const held = { left: false, right: false, up: false, down: false };
    const padDir = { x: 0, y: 0 }; // what the on-screen pad is pressing
    let stop = null, stopLabel = '';
    let pathDist = 0, grassDist = 0, dirty = false, stillSince = 0, tiredAt = 0;
    const used = {}; // stop key -> time it was last used (bushes, campfires, lookouts)

    // ------------------------------------------------------------- when you may walk
    function canRoam() {
        return gameStarted && !battle && !actionRunning && !autoPlay && !Scene.isBusy() && !Dialogue.isOpen()
            && elements.modalBackdrop.hidden && elements.startMenu.style.display === 'none' && !promptOpen;
    }

    // ------------------------------------------------------------- what each stop does
    const CHAPTER = () => gameState.story.chapter;
    const once = (bucket, key) => {
        const seen = gameState[bucket] || (gameState[bucket] = {});
        if (seen[key] === CHAPTER()) return false;
        seen[key] = CHAPTER();
        return true;
    };
    const cooled = (key, sec) => {
        const t = used[key];
        if (t && performance.now() - t < sec * 1000) return false;
        used[key] = performance.now();
        return true;
    };
    const healTeam = frac => {
        let healed = 0;
        gameState.team.forEach(m => {
            if (m.hp <= 0 || m.hp >= m.maxHp) return;
            const h = Math.min(m.maxHp - m.hp, Math.ceil(m.maxHp * frac));
            m.hp += h; healed += h;
        });
        return healed;
    };
    const RESIDENTS = ['@Neighbor', '@Old Lady', '@Young Boy', '@Retired Trainer', '@Shopkeeper', '@Gardener'];

    // ------------------------------------------------------------- conversations
    // Someone says their piece, then you pick what to say back from a few answers; they
    // reply and ask if there's anything else, until you say goodbye. A topic's run() may
    // return 'end' to finish the chat (a battle starting, say).
    async function converse(who, opening, topics, opts = {}) {
        if (opening && opening.length) await say(who, ...opening);
        let prompt = opts.prompt || 'What can I do for you?';
        const done = new Set();
        for (let turn = 0; turn < 10; turn++) {
            const live = topics.filter(t => !(t.once && done.has(t)) && (!t.when || t.when()));
            const labels = live.map(t => t.label).concat([opts.bye || 'Bye!']);
            const c = await Dialogue.ask(pickOne([].concat(prompt)), labels, { who, auto: labels.length - 1 });
            if (c < 0 || c >= live.length) {
                if (opts.farewell) await say(who, pickOne(opts.farewell));
                else Dialogue.close();
                return;
            }
            const t = live[c];
            done.add(t);
            if (await t.run() === 'end') return;
            prompt = opts.again || ['Anything else?', 'What else is on your mind?', 'Is there something else?'];
        }
    }
    const bond = () => {
        const p = partner();
        const f = p ? p.friendship || 0 : 0;
        return f >= 200 ? 'high' : f >= 120 ? 'mid' : 'low';
    };
    // a person you're chatting with offers to battle: they follow you outside
    async function friendlyBattle(s, name) {
        if (!ensureHealthyLead()) { await say('@' + name, 'Your Pokemon look worn out! Get them healed first, then come find me.'); return; }
        if (!once('chatBattles', s.key)) { await say('@' + name, pickOne(["You already beat me today! My team's still catching their breath.", 'Again? Give us a little while to recover first!'])); return; }
        await say('@' + name, pickOne(["A battle? You're on! Not in here, though. Let's take it outside.", "Ha! I was hoping you'd ask. Outside, where there's room!"]));
        Dialogue.close();
        await startTrainerBattle({ name, url: s.url, agreed: true });
        return 'end';
    }

    async function lab() {
        await say('OAK', pickOne(['Ah, {name}! Come in, come in.', 'Welcome back to the lab, {name}!', '{name}! And {partner} too. Good to see you both.']));
        if (once('labGifts', 'lab')) {
            await say('OAK', 'Before I forget! Take a few of these. A trainer can never have too many.');
            giveItem('pokeballs', 3, 'received');
        }
        await converse('OAK', [], [
            { label: 'Where should I go next?', run: () => say('OAK', nextStepText(), pickOne(['Take it one step at a time.', "You'll do fine. I'm sure of it."])) },
            { label: 'How is {partner} doing?', run: async () => {
                const b = bond();
                await say('OAK', b === 'high' ? "{partner} adores you, that much is plain! Pokemon this close to their trainer can do remarkable things."
                    : b === 'mid' ? '{partner} trusts you more every day. Keep resting, playing and battling side by side.'
                    : "You two are still getting to know each other. Spend time together, rest by a fire, share a snack. It all adds up.");
                await say('PARTNER', b === 'low' ? '{cry} ({partner} tilts its head at you.)' : '{cry} ({partner} nuzzles up against you.)');
            } },
            { label: 'Tell me about your research', run: () => say('OAK', pickOne([
                'Lately I\'ve been studying the strange lights seen over the region at night. Pokemon act differently whenever they appear.',
                'That machine records the signals Pokemon give off. Some nights the readings go completely wild!',
                'Every Pokemon you meet out there teaches us something. Your Pokedex is real research, you know.'
            ])) },
            { label: 'Check my Pokedex', run: () => {
                const seen = gameState.dex.seen.length, caught = gameState.dex.caught.length;
                return say('OAK', `You've seen ${seen} kinds of Pokemon and caught ${caught}.`, caught >= 30 ? 'Outstanding! You could teach my students a thing or two.' : caught >= 10 ? 'A fine start! Keep it up and the pages will fill themselves.' : 'Every great Pokedex starts small. Walk the tall grass and see who turns up!');
            } }
        ], { prompt: ['What can I help you with, {name}?', 'Ask me anything!'], bye: "I'd better get going", farewell: ['Take care out there, {name}!', 'Off you go! And look after {partner}.'] });
    }
    async function knock(s) {
        if (!once('knocks', s.key)) {
            await Dialogue.show([['SYS', pickOne(['Nobody answers. They must be out.', 'You hear snoring inside. Better not wake them.', 'A voice calls: "Good luck out there!"'])]]);
            return;
        }
        const who = pickOne(RESIDENTS);
        const r = Math.random();
        const hurt = gameState.team.some(m => m.hp > 0 && m.hp < m.maxHp);
        if (r < 0.4 && hurt) {
            await Dialogue.show([[who, 'Oh my, your Pokemon look worn out! Come in and rest a while.']]);
            healTeam(0.4);
            Scene.fx('heal');
            await Dialogue.show([['SYS', 'Your team rested by the fire and got some HP back.']]);
        } else if (r < 0.75) {
            await Dialogue.show([[who, pickOne(['Hello there! A young trainer? Here, take this.', "You look like you're on a big journey. This might help!", "I found this out back. I've no use for it!"])]]);
            smallGift('received');
        } else {
            await Dialogue.show([[who, pickOne(['Hello there!', 'Oh, a visitor!', 'Hmm? Can I help you?'])], [who, pickOne(['Tall grass is where wild Pokemon hide. Walk through it and see what jumps out!', "The Pokemon Center heals your team. Don't push your luck out there!", 'Some Pokemon only come out at night. Keep your eyes open after dark.', nextStepText()])]]);
        }
    }
    async function camper(s) {
        const hollow = gameState.location === 'hollow';
        if (!once('campers', s.key)) {
            await Dialogue.show([['SYS', hollow ? 'The tent is empty. Whoever was here left in a hurry.' : 'Someone is fast asleep in the tent.']]);
            return;
        }
        if (!ensureHealthyLead()) { await Dialogue.show([['SYS', 'Your team is too tired for trouble right now.']]); return; }
        await startTrainerBattle({ rocket: hollow });
    }
    async function hideout() {
        const ch = currentChapter();
        const hunt = ch && gameState.location === ch.area && ch.objectives.some((o, i) => o.type === 'rocket' && objectiveCount(i) < o.count);
        if ((hunt || Math.random() < 0.4) && ensureHealthyLead()) {
            await Dialogue.show([['SYS', 'You creep up to the door... and it slides open!'], ['GRUNT', 'Hey! What are YOU doing here?!']]);
            await startTrainerBattle({ rocket: true });
            return;
        }
        await Dialogue.show([['SYS', 'The steel door is locked tight. You can hear machines humming inside.']]);
    }
    async function fish(s) {
        await runActivity('fishing');
    }
    async function bush(s) {
        if (!cooled(s.key, 180)) { await Dialogue.show([['SYS', 'This bush has been picked clean. The berries will grow back later.']]); return; }
        await runActivity('forage');
    }
    async function sign(s) {
        await Dialogue.show([['SYS', `"${s.place.toUpperCase()}"`], ['SYS', nextStepText()]]);
    }
    async function campfire(s) {
        if (!cooled(s.key, 150)) { await Dialogue.show([['SYS', 'The fire has burned low. Maybe later.']]); return; }
        const h = healTeam(0.25);
        gameState.team.forEach(m => M.addFriendship(m, 1));
        Scene.fx('heal');
        await Dialogue.show([['SYS', h ? 'You sit by the fire for a while. Your team feels a little better.' : 'You sit by the fire with your team. It is warm and quiet.'], ['PARTNER', '{cry} ({partner} curls up close to the flames.)']]);
    }
    async function shrine(s) {
        if (!once('shrines', s.key)) { await Dialogue.show([['SYS', 'You bow your head. It is peaceful here.']]); return; }
        gameState.team.forEach(m => M.addFriendship(m, 2));
        await Dialogue.show([['SYS', 'You ring the little bell and make a wish for your team.'], ['PARTNER', '{cry} ({partner} looks happy. Your bond grew a little stronger.)']]);
    }
    async function lookout(s) {
        if (!cooled(s.key, 60)) { await Dialogue.show([['SYS', 'You take in the view again. Nothing new down there yet.']]); return; }
        await Dialogue.show([['SYS', 'You climb up and look out over the area...']]);
        await wildSighting();
    }

    // ------------------------------------------------------------- going inside
    async function goIn(s) {
        await Scene.enter(s.kind, { key: s.key, place: s.place, area: gameState.location });
        Scene.roomFx('greet');
    }

    // kind -> [verb, name, handler]; `direct` handlers manage their own action lock
    const USE = {
        lab: ['ENTER', s => s.place, goIn],
        center: ['ENTER', 'Pokemon Center', goIn],
        mart: ['ENTER', 'Poke Mart', goIn],
        house: ['ENTER', 'House', goIn], cabin: ['ENTER', 'Cabin', goIn], lodge: ['ENTER', 'Lodge', goIn],
        hut: ['ENTER', 'Hut', goIn], stilthut: ['ENTER', 'Stilt Hut', goIn], igloo: ['KNOCK', 'Igloo', knock], barn: ['KNOCK', 'Barn', knock],
        tent: ['VISIT', 'Tent', camper],
        hideout: ['SNEAK IN', 'Hideout', hideout],
        pond: ['FISH', 'Pond', fish], lake: ['FISH', 'Lake', fish], pier: ['FISH', 'Pier', fish], tidepool: ['FISH', 'Tide Pool', fish],
        bush: ['PICK', 'Berry Bush', bush],
        sign: ['READ', 'Sign', sign],
        campfire: ['REST', 'Campfire', campfire],
        shrine: ['PRAY', 'Shrine', shrine],
        lookout: ['CLIMB', 'Lookout', lookout], lighthouse: ['CLIMB', 'Lighthouse', lookout], windmill: ['CLIMB', 'Windmill', lookout],
        fossil: ['DIG', 'Fossil Wall', () => runActivity('dig')],
        tablet: ['EXAMINE', 'Old Tablet', () => searchForSecrets(), true], ruins: ['EXAMINE', 'Ruins', () => searchForSecrets(), true],
        stones: ['EXAMINE', 'Standing Stones', () => searchForSecrets(), true], prism: ['EXAMINE', 'Prism', () => searchForSecrets(), true],
        machine: ['EXAMINE', 'Machine', () => searchForSecrets(), true], stormtower: ['EXAMINE', 'Storm Tower', () => searchForSecrets(), true],
        minecart: ['EXAMINE', 'Minecart', () => searchForSecrets(), true]
    };

    // ------------------------------------------------------------- inside a building
    const say = (who, ...lines) => Dialogue.show(lines.map(l => [who, l]));
    const TIPS = [
        'Tall grass is where wild Pokemon hide. Walk through it and see what jumps out!',
        'Some Pokemon only come out at night. Keep your eyes open after dark.',
        "Potions are cheap insurance. Don't head out without a few!",
        'A Pokemon that trusts you fights harder. Spend time with your partner.',
        'Weakened wild Pokemon are much easier to catch. Get their HP into the red first.',
        "Trainers on the road won't go easy on you. Heal up before you take them on."
    ];
    async function rest(s) {
        const nap = /NAP|LIE/.test(s.label);
        if (!cooled(s.key, 150)) { await say('SYS', 'You already rested a while ago. Time to get moving!'); return; }
        const h = healTeam(nap ? 0.5 : 0.3);
        if (SK.DayCycle) SK.DayCycle.advance(nap ? 1.5 : 0.4);
        gameState.team.forEach(m => M.addFriendship(m, 1));
        Scene.fx('heal');
        await say('SYS', nap ? 'You lie down and close your eyes for a while...' : 'You take a seat and rest your feet.',
            h ? 'Your team rested too and got some HP back.' : 'Your team curls up beside you. Everyone feels refreshed.');
    }
    const PLACE_TALK = [
        p => `${p}? It's quiet, mostly. The kind of place where everyone knows everyone's Pokemon by name.`,
        p => `I've lived in ${p} my whole life. Wild Pokemon wander right up to the windows some mornings!`,
        p => `People pass through ${p} all the time on their journeys. You're not the first trainer I've had in!`,
        p => `There's tall grass all around ${p}. Lovely to look at, but watch your step after dark.`
    ];
    async function resident(s) {
        const who = s.who || '@Resident';
        const first = once('knocks', s.key);
        if (first) {
            await say(who, pickOne(['Oh, a visitor! Come in, come in.', 'Hello there! Did you come a long way?', "Well now, a young trainer! Don't be shy."]));
            if (Math.random() < 0.55) {
                await say(who, pickOne(["You look like you're on a big journey. Here, this might help!", "I found this out back. I've no use for it!", 'Take this, for the road.']));
                smallGift('received');
            }
        } else await say(who, pickOne(['Back again? Good to see you.', 'Make yourself at home, {name}!', 'Oh, hello again!']));
        await converse(who, [], [
            { label: 'Just saying hello', run: async () => {
                await say(who, pickOne(['Well, hello to you too! And to your little friend there.', "It's nice to have company. Your {partner} is lovely.", "Hello, hello! It's been a quiet day until now."]));
                await say('PARTNER', '{cry} ({partner} waves a paw.)');
            } },
            { label: "What's this place like?", run: () => say(who, pickOne(PLACE_TALK)(s.place || areaName(gameState.location))) },
            { label: 'Could we rest a while?', run: async () => {
                if (!cooled(s.key + ':rest', 150)) { await say(who, 'You only just rested! Your team looks ready to go.'); return; }
                const h = healTeam(0.4);
                if (SK.DayCycle) SK.DayCycle.advance(0.5);
                Scene.fx('heal');
                await say(who, 'Of course! Sit down, put your feet up.');
                await say('SYS', h ? 'Your team rested for a while and got some HP back.' : 'You all rest for a while. Everyone feels refreshed.');
            } },
            { label: 'Any advice?', run: () => say(who, pickOne(TIPS), pickOne(['And one more thing...', 'Oh, and...']), nextStepText()) }
        ], { prompt: ['So, what brings you by?', 'What can I do for you, dear?'], bye: 'I should go', farewell: ['Take care out there, {name}.', 'Come back any time!', 'Safe travels, you two!'] });
    }
    async function treat(s, bucket, what, frac) {
        if (!once(bucket, s.key)) { await say('SYS', 'You already had some. It would be rude to take more!'); return; }
        const h = healTeam(frac);
        Scene.fx('heal');
        await say('SYS', what, h ? 'Your team shares it with you and feels a bit better.' : 'Your team shares it with you. Delicious!');
    }
    const timeText = () => {
        const DC = SK.DayCycle;
        if (!DC) return 'It looks nice out.';
        const ph = DC.phase();
        return `It's ${DC.label()}. ${ph === 'night' ? 'Stars are out over the roofs.' : ph === 'evening' ? 'The sky is turning orange.' : ph === 'morning' ? 'The morning light is soft and clear.' : 'The sun is high and bright.'}`;
    };
    // spot act -> handler (all run inside runAction)
    const INSIDE = {
        exit: () => Scene.leave(),
        shop: null,   // opens the shop window (see useStop)
        heal: null,   // the nurse handles her own action lock
        pc: null,
        oak: lab,
        resident,
        rest,
        chat: s => {
            const who = s.who || '@Trainer', name = who.replace(/^@/, '');
            const mart = s.room === 'mart';
            return converse(who, [], [
                mart
                    ? { label: 'What are you buying?', run: () => say(who, pickOne(["Potions, potions and more potions. My team is a little reckless.", "Poke Balls! I saw something rare by the pond and I'm not missing it twice.", 'Just a cold drink from the cooler. Shopping is thirsty work!'])) }
                    : { label: "How's your team?", run: () => say(who, pickOne(['All patched up and raring to go, thanks to the nurse!', 'We had a rough battle earlier, but we pulled through.', 'My lead just learned a new move. I can\'t wait to try it!'])) },
                { label: 'Any tips?', run: () => say(who, pickOne(mart
                    ? ['I always stock up on Potions before a long trip.', 'Poke Balls work best once a wild Pokemon is worn down. Save your money!', 'Prices here are fair. Buy before you need it, not after!']
                    : ["Don't forget the PC! You can swap your Pokemon around.", 'Heal up before you take on the trainers on the road. They don\'t go easy.', ...TIPS])) },
                { label: 'Want to battle?', run: () => friendlyBattle(s, name) }
            ], { prompt: mart ? ['Hm? Can I help you?', 'Oh! Shopping too?'] : ['Hey! You a trainer too?', 'Oh, hi there!'], bye: 'See you around', farewell: ['See you around!', 'Good luck out there!'] });
        },
        aide: s => converse('@Lab Aide', [], [
            { label: 'What does that machine do?', run: () => say('@Lab Aide', 'It picks up the signals Pokemon give off, from all over the region.', pickOne(['Lately the readings spike at night. Nobody knows why yet!', 'Those wavy lines? Every one of them is a Pokemon somewhere out there.'])) },
            { label: 'What are you working on?', run: () => say('@Lab Aide', pickOne(['Sorting a mountain of field notes. The Professor writes very... enthusiastically.', 'Calibrating the scanners. Again. Please don\'t touch the red button!', 'Labelling samples. Fur, feathers, a scale or two. It all goes in the files.'])) },
            { label: 'Can I help with anything?', run: async () => {
                if (!once('aideHelp', s.key)) { await say('@Lab Aide', "You've helped plenty already! Go on, the road's waiting."); return; }
                await say('@Lab Aide', "Would you? Then take these off my hands. We get more supplies than we can use!");
                giveItem('potions', 2, 'received');
            } }
        ], { prompt: ['Oh! Did you need something?', 'Hello! Can I help?'], bye: "I'll let you work", farewell: ['Good luck on your journey!', 'Come by any time!'] }),
        shelf: () => say('SYS', 'Shelves of Potions, Poke Balls and snacks, all with neat little price tags.', 'Bring what you want to the counter to buy it.'),
        cooler: s => once('coolers', s.key)
            ? (async () => { await say('@Clerk', "First drink's on the house! Stay cool out there."); healTeam(0.2); Scene.fx('heal'); await say('SYS', 'You share a cold Fresh Water with your team. Refreshing!'); })()
            : say('SYS', 'Rows of cold drinks. The glass is all frosty.'),
        board: () => say('SYS', 'The board is covered in notes from trainers.', pickOne(TIPS), nextStepText()),
        vend: s => once('vending', s.key)
            ? (async () => { await say('SYS', 'You press a button. CLUNK! Two cans drop out by mistake!'); healTeam(0.15); Scene.fx('heal'); await say('SYS', 'You and your team share a soda. Lucky!'); })()
            : say('SYS', 'Fresh Water, Soda Pop, Lemonade... the machine hums quietly.'),
        balls: () => say('SYS', 'Three Poke Balls sit in a neat row on the table, each in its own little stand.', "They're for the Professor's next young trainers."),
        books: s => say('SYS', pickOne(s.room === 'lab'
            ? ['"Pokemon Evolution: Patterns and Puzzles". It is full of hand-drawn charts.', '"A Field Guide to Wild Pokemon Habitats". Some pages are dog-eared.', 'A thick binder labelled "Research Notes - DO NOT REMOVE".']
            : ['A well-loved book about a trainer who befriended a wild Pokemon.', 'A cookbook. Several pages are stuck together with berry jam.', 'An old photo album full of Pokemon pictures.', 'A travel guide to the region, full of notes in the margins.']), pickOne(TIPS)),
        machine: () => say('SYS', 'Screens flicker with wavy lines and numbers. Lights blink on and off.', 'The machine is recording Pokemon signals from all over the region.'),
        computer: () => say('SYS', 'The screen shows the Professor\'s notes on your journey...', nextStepText()),
        bench: () => say('SYS', 'Flasks bubble away in bright colours next to a big microscope.', "Better not touch anything."),
        fridge: s => treat(s, 'fridges', 'The fridge is full. "Help yourself!" someone calls. You grab a snack.', 0.15),
        kitchen: s => treat(s, 'kitchens', 'Something warm is bubbling on the stove. You get a bowl of berry stew.', 0.25),
        stove: s => treat(s, 'kitchens', 'A pot of fish soup simmers on the stove. You get a steaming bowl.', 0.25),
        tv: () => say('SYS', pickOne(['A cartoon is on: a little Pokemon chasing a bouncing ball.', 'The news: "Strange signals reported deep in the region..."', 'A replay of a big Pokemon battle! The crowd goes wild.']), '{partner} watches the screen closely.'),
        window: () => say('SYS', timeText()),
        fire: s => {
            if (!cooled(s.key, 150)) return say('SYS', 'The fire crackles softly. You are already warm.');
            const h = healTeam(0.25);
            gameState.team.forEach(m => M.addFriendship(m, 1));
            Scene.fx('heal');
            return say('SYS', h ? 'You warm up by the fire. Your team feels a little better.' : 'You warm your hands by the fire. Cosy.', '{cry} ({partner} curls up close to the flames.)');
        },
        map: () => say('SYS', 'A hand-drawn map of the area, with a trail marked in red.', nextStepText()),
        net: s => say('SYS', s.room === 'hut' ? 'A fishing net full of shells, starfish and a few lucky floats.' : 'Old nets with red floats, mended many times over.'),
        boards: () => say('SYS', 'Three surfboards, waxed and ready. The yellow one has a lot of scratches.')
    };
    const label = s => {
        if (s.act) return s.label;
        const u = USE[s.kind];
        return u ? `${u[0]} ${(typeof u[1] === 'function' ? u[1](s) : u[1]).toUpperCase()}` : '';
    };

    function useStop() {
        if (!stop || !canRoam()) return;
        const s = stop;
        Scene.move(0);
        if (s.act) {   // something inside a building
            if (s.act === 'shop') { showPokeMart(); return; }
            if (s.act === 'heal') { visitPokemonCenter(); return; }
            if (s.act === 'pc') { Scene.roomFx('pc'); showPCBox(); return; }
            const fn = INSIDE[s.act];
            if (fn) runAction(async () => { await fn(s); updateUI(); });
            return;
        }
        const u = USE[s.kind];
        if (!u) return;
        if (u[3]) u[2](s);
        else runAction(async () => { await u[2](s); updateUI(); });
    }

    // ------------------------------------------------------------- on the road
    function grassEncounter() {
        runAction(async () => {
            if (!ensureHealthyLead()) { toast('Your Pokemon are too tired to battle. Rest at a Pokemon Center first.'); return; }
            const enc = landEncounter(gameState.location);
            await startWildBattle({ species: enc.id, level: enc.level, shiny: enc.shiny, intro: 'Something jumps out of the tall grass!' });
        });
    }
    function roadEvent() {
        if (!healthy().length) {
            if (performance.now() - tiredAt > 20000) { tiredAt = performance.now(); toast('Your Pokemon are too tired to fight. Heal them at a Pokemon Center (MENU).'); }
            return;
        }
        runAction(() => exploreStep({ roam: true }));
    }

    // ------------------------------------------------------------- the on-screen controls
    // An 8-way pad: press anywhere on it and slide; the direction from its centre is where
    // you walk (straight or diagonal).
    let pad, dpad, useBtn, pointerId = null;
    function releasePad(e) {
        if (e && e.pointerId !== pointerId) return;
        pointerId = null;
        padDir.x = padDir.y = 0;
        showPad();
    }
    // the pad's arms: [name, highlight rect, arrow]
    const ARMS = [
        ['up', 'M33.5 5.5H62.5V32H33.5Z', 'M48 12L56 22H40Z'],
        ['down', 'M33.5 64H62.5V90.5H33.5Z', 'M48 84L56 74H40Z'],
        ['left', 'M5.5 33.5H32V62.5H5.5Z', 'M12 48L22 40V56Z'],
        ['right', 'M64 33.5H90.5V62.5H64Z', 'M84 48L74 40V56Z']
    ];
    function build() {
        const host = document.querySelector('.visual-section');
        if (!host || pad) return;
        pad = document.createElement('div');
        pad.className = 'walk-pad';
        pad.innerHTML = '<div class="walk-dpad" role="group" aria-label="Walking pad (or use the arrow keys)">'
            + '<svg viewBox="0 0 96 96" aria-hidden="true"><path class="walk-cross" d="M32 4H64V32H92V64H64V92H32V64H4V32H32Z"/>'
            + ARMS.map(([a, box, tri]) => `<g class="walk-arm walk-${a}"><path class="walk-lit" d="${box}"/><path class="walk-tri" d="${tri}"/></g>`).join('')
            + '<circle class="walk-hub" cx="48" cy="48" r="7"/></svg></div>'
            + '<button type="button" class="walk-use" hidden></button>';
        dpad = pad.querySelector('.walk-dpad');
        useBtn = pad.querySelector('.walk-use');
        const placePad = () => {
            releasePad();
            (portraitPhone.matches ? elements.controlPad.parentElement : host).prepend(pad);
        };
        placePad();
        portraitPhone.addEventListener('change', placePad);
        const aim = e => {
            const r = dpad.getBoundingClientRect();
            const dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
            const len = Math.hypot(dx, dy);
            // a small dead zone in the middle; past it, 8 directions (sin 22.5deg ~ 0.38)
            if (len < r.width * 0.12) { padDir.x = padDir.y = 0; }
            else {
                padDir.x = dx / len > 0.38 ? 1 : dx / len < -0.38 ? -1 : 0;
                padDir.y = dy / len > 0.38 ? 1 : dy / len < -0.38 ? -1 : 0;
            }
            showPad();
        };
        dpad.addEventListener('pointerdown', e => {
            e.preventDefault(); e.stopPropagation();
            if (!canRoam() || pointerId !== null) return;
            pointerId = e.pointerId;
            if (dpad.setPointerCapture) try { dpad.setPointerCapture(pointerId); } catch (_) { /* fine */ }
            aim(e);
        });
        dpad.addEventListener('pointermove', e => { if (e.pointerId === pointerId) { e.preventDefault(); aim(e); } });
        for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) dpad.addEventListener(ev, releasePad);
        dpad.addEventListener('click', e => e.stopPropagation());
        dpad.addEventListener('contextmenu', e => e.preventDefault());
        useBtn.addEventListener('click', e => { e.stopPropagation(); useStop(); });
    }
    // light up the arms being pressed (by the pad or the keyboard)
    let shown = '';
    function showPad(x = padDir.x, y = padDir.y) {
        if (!dpad) return;
        const key = `${x},${y}`;
        if (key === shown) return;
        shown = key;
        dpad.querySelector('.walk-up').classList.toggle('down', y < 0);
        dpad.querySelector('.walk-down').classList.toggle('down', y > 0);
        dpad.querySelector('.walk-left').classList.toggle('down', x < 0);
        dpad.querySelector('.walk-right').classList.toggle('down', x > 0);
    }
    function setStop(s) {
        stop = s;
        const text = s ? label(s) : '';
        if (!useBtn || text === stopLabel) return;
        stopLabel = text;
        useBtn.innerHTML = text ? `<span class="walk-key" aria-hidden="true">E</span>${escapeHtml(text)}` : '';
        useBtn.hidden = !text;
    }

    // ------------------------------------------------------------- keyboard
    const typing = e => e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.isContentEditable);
    const KEYS = {
        left: ['ArrowLeft', 'a', 'A'], right: ['ArrowRight', 'd', 'D'],
        up: ['ArrowUp', 'w', 'W'], down: ['ArrowDown', 's', 'S']
    };
    const USEK = ['e', 'E'];
    const which = key => Object.keys(KEYS).find(k => KEYS[k].includes(key));
    document.addEventListener('keydown', e => {
        if (typing(e) || !gameStarted) return;
        const k = which(e.key);
        if (k) { held[k] = true; if (canRoam()) e.preventDefault(); }
        else if (USEK.includes(e.key) || ((e.key === 'Enter' || e.key === ' ') && !e.defaultPrevented && !(document.activeElement && document.activeElement.tagName === 'BUTTON'))) {
            if (stop && canRoam() && !e.repeat) { e.preventDefault(); useStop(); }
        }
    });
    document.addEventListener('keyup', e => {
        const k = which(e.key);
        if (k) held[k] = false;
    });
    // let go of everything if the window loses focus mid-step
    window.addEventListener('blur', () => { held.left = held.right = held.up = held.down = false; releasePad(); });

    // ------------------------------------------------------------- every frame
    function tick() {
        requestAnimationFrame(tick);
        if (!pad) build();
        const ok = canRoam();
        if (!ok && pointerId !== null) releasePad();
        document.body.classList.toggle('can-roam', ok);
        const kx = (held.right ? 1 : 0) - (held.left ? 1 : 0), ky = (held.down ? 1 : 0) - (held.up ? 1 : 0);
        const dx = ok ? Math.sign(kx + padDir.x) : 0, dy = ok ? Math.sign(ky + padDir.y) : 0;
        Scene.move(dx, dy);
        showPad(dx, dy);
        const walked = Scene.takeRoam();
        if (!ok) { setStop(null); return; }
        const info = Scene.roamInfo();
        setStop(info.stop);
        if (info.stop && info.stop.act === 'exit' && dy > 0) { useStop(); return; }
        if (walked > 0) {
            dirty = true;
            stillSince = 0;
            if (info.grass) {
                grassDist += walked;
                if (grassDist > 36) { grassDist = 0; if (Math.random() < 0.14) { grassEncounter(); return; } }
            } else {
                pathDist += walked;
                // about one surprise per place you pass (a bit more than three seconds of walking)
                if (pathDist > Scene._state.VH * 1.5) {
                    pathDist = 0;
                    if (SK.DayCycle) SK.DayCycle.advance(0.15);
                    if (Math.random() < 0.5) roadEvent();
                }
            }
        } else if (dirty && !Scene.isMoving()) {
            // stopped walking: keep where you are
            if (!stillSince) stillSince = performance.now();
            else if (performance.now() - stillSince > 1200) { dirty = false; stillSince = 0; saveGame(true); }
        }
    }
    requestAnimationFrame(tick);

    // first time in the world: say how to walk
    function hint() {
        try { if (localStorage.getItem('ui.roamHint')) return; localStorage.setItem('ui.roamHint', '1'); } catch (_) { return; }
        toast(isPhone() ? 'Hold the pad to walk in any direction. Walk up to doors, signs and water to use them!' : 'Walk with the arrow keys or WASD (or the pad), diagonals too. Walk up to doors, signs and water and press E to use them!');
    }
    return { canRoam, useStop, hint, held };
})();
