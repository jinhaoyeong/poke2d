// =====================================================================
// Area stories. On top of the main chapter plot, every map has a small
// story of its own that unfolds over three parts as you EXPLORE it: people
// to meet, choices that change what you get, little puzzles, and a battle
// or two. Finishing it is one of the chapter's objectives, so each chapter
// takes a while and each place feels like somewhere with its own life.
// Also here: "happenings", short moments that only happen in one area.
// Loaded after game.js and game/activities.js.
// =====================================================================
const Arcs = (() => {
    const lv = (area, d = 0) => GD.AREAS[area].levels[1] + d;
    const commonId = area => (areaPool(area).find(([, r]) => r === 'c') || [16])[0];
    // steps into the chapter (EXPLOREs in its area) when each part can happen
    const AT = [1, 4, 8];

    // ---------------------------------------------------------------- helpers for the scenes
    const h = {
        enter: sprite => Scene.npcEnter(GD.SPRITE(sprite)),
        mon: id => Scene.npcEnter(M.spriteUrl(id), { mon: true }),
        leave: () => Scene.npcLeave(),
        say: lines => Dialogue.show(lines),
        ask: (q, opts, auto = 0) => Dialogue.ask(q, opts, { auto }),
        hurt(frac) {
            const m = active();
            if (m && m.hp > 0) m.hp = Math.max(1, m.hp - Math.ceil(m.maxHp * frac));
            updateUI();
        },
        heal(frac) {
            gameState.team.forEach(m => { if (m.hp > 0) m.hp = Math.min(m.maxHp, m.hp + Math.ceil(m.maxHp * frac)); });
            Scene.fx('heal');
            updateUI();
        },
        bond: n => gameState.team.forEach(m => M.addFriendship(m, n)),
        welcome: (id, level) => welcomeMon(M.create(id, level, { owned: true })),
        give: (k, q = 1) => giveItem(k, q),
        money: n => giveMoney(n),
        exp: n => (active() ? gainExp(active(), n, true) : null),
        time: k => { if (SK.DayCycle) SK.DayCycle.advance(k); },
        // a trainer battle from the story; `then` plays after you win
        async trainer({ name, sprite, team, prize = 0, intro, winLine, then, smart = 0.65 }) {
            Dialogue.close();
            const foes = team.map(([id, l]) => M.create(W.evolvedFor(id, l), l, { iv: rint(12, 22) }));
            const rocket = /^rocket|^(ariana|giovanni)$/.test(sprite);
            makeBattle('trainer', foes, { trainerName: name, prize, trainer: { cls: name.split(' ')[0] }, smart, rocket });
            battle.loseLine = winLine;
            battle.onEnd = async o => { if (o === 'won' && then) await then(); };
            const ok = await Scene.startEncounter(Scene.preload(foes[0].sprites.front).then(() => foes[0]), {
                trainerUrl: GD.SPRITE(sprite), party: foes.map(() => true), clearNpc: true,
                onFoeShown: () => Dialogue.show([['@' + name, intro]])
            });
            if (!ok) { battle = null; gameState.currentWildPokemon = null; return false; }
            gameState.stats.battles++;
            toast(`${name} sent out ${foes[0].name}!`);
            logStory(`Go, ${active().name}!`);
            setControlsMode('battle');
            return 'battle';
        },
        // a wild Pokemon from the story; `then` plays after you beat or catch it
        async wild({ species, level, intro, then }) {
            Dialogue.close();
            await startWildBattle({ species, level, intro });
            if (!battle) return false;
            battle.onEnd = async o => { if ((o === 'won' || o === 'caught') && then) await then(o); };
            return 'battle';
        }
    };
    const shuffle = list => list.map(v => [Math.random(), v]).sort((a, b) => a[0] - b[0]).map(p => p[1]);
    // multiple choice: resolves true when the right answer was picked
    async function quiz(q, right, wrong) {
        const opts = shuffle([right, ...wrong]);
        const c = await h.ask(q, opts, 0);
        return opts[c] === right;
    }

    // ---------------------------------------------------------------- the stories
    // run(area) resolves to true (part done), 'battle' (done once that battle is won) or false (try later)
    const ARCS = {
        meadow: { label: "Find Daisy's lost Eevee", parts: [
            { title: 'A tearful picnic', async run() {
                await h.enter('picnicker');
                await h.say([
                    ['@Picnicker Daisy', "*sniff* ...Oh! Sorry, I didn't see you there."],
                    ['@Picnicker Daisy', 'When the violet lights fell, my Eevee got so scared it ran off into the tall grass. I have been calling for it all morning.'],
                    ['PARTNER', '{cry} ({partner} looks up at you, then out at the swaying grass.)']
                ]);
                const c = await h.ask('What do you say to Daisy?', ["We'll find your Eevee!", 'What does Eevee like?']);
                await h.say([c === 1
                    ? ['@Picnicker Daisy', 'Sweet smells! Flowers, berries, honey... she follows her nose everywhere. Oh, and she wears a pink ribbon.']
                    : ['@Picnicker Daisy', 'You will? Thank you! She wears a pink ribbon, and she can never resist a sweet smell.'],
                ['@Picnicker Daisy', "I'll wait here by the blanket in case she comes back. Please hurry!"]]);
                await h.leave();
                return true;
            } },
            { title: 'Paw prints in the grass', async run() {
                await h.say([
                    ['SYS', 'Tiny paw prints cross the path. A pink ribbon is snagged on a thistle!'],
                    ['PARTNER', '{cry} ({partner} sniffs the ribbon, then the air.)'],
                    ['SYS', 'Three trails lead away: one into a patch of wildflowers, one down to a muddy stream, one to a dark hollow log.']
                ]);
                const c = await h.ask('Which trail do you follow?', ['The wildflowers', 'The muddy stream', 'The hollow log']);
                if (c === 0) {
                    await h.say([['SYS', 'The flowers smell of honey, and there are fresh paw prints in the petals! Something glints between the stems, too.']]);
                    h.give('potions', 2); h.bond(2);
                } else {
                    await h.say([
                        ['SYS', c === 1 ? 'Only webbed footprints by the stream. A dead end.' : 'Just a sleepy bug Pokemon curled up in the log. A dead end.'],
                        ['PARTNER', '{cry} ({partner} tugs you back toward the wildflowers. Daisy said Eevee follows sweet smells!)'],
                        ['SYS', 'Sure enough, fresh paw prints wind through the petals.']
                    ]);
                }
                await h.say([['SYS', "The prints head for the old oak at the far end of the meadow. You'll have to keep exploring to catch up."]]);
                return true;
            } },
            { title: 'Eevee comes home', async run(area) {
                await h.say([
                    ['SYS', 'Under the old oak, an Eevee with a torn pink ribbon is backed up against the roots!'],
                    ['SYS', 'A grumpy wild {wild} stands over it, puffed up and refusing to let it go.'],
                    ['PLAYER', "Leave it alone! {partner}, let's help!"]
                ]);
                return h.wild({ species: commonId(area), level: lv(area), intro: 'You jump in to protect the Eevee!', then: async () => {
                    await h.mon(133);
                    await h.say([['SYS', 'The Eevee creeps out, sniffs your hand... and licks it!'], ['PARTNER', '{cry} ({partner} and Eevee touch noses.)'], ['SYS', 'You carry Eevee back to the picnic blanket.']]);
                    await h.leave();
                    await h.enter('picnicker');
                    await h.say([
                        ['@Picnicker Daisy', 'EEVEE! You found her! Oh, thank you, thank you!'],
                        ['@Picnicker Daisy', "Please take these. And a tip from Eevee and me: rare Pokemon hide in the deepest grass. Keep your eyes open, and you'll find one someday!"]
                    ]);
                    h.give('pokeballs', 5); h.money(200);
                    await h.leave();
                } });
            } }
        ] },

        forest: { label: 'Find the lost Bug Catcher', parts: [
            { title: 'A worried mother', async run() {
                await h.enter('teacher');
                await h.say([
                    ['@Ms. Fern', "Excuse me! Have you seen a boy with a bug net? My son Wade went chasing a glowing bug last night and he hasn't come home."],
                    ['@Ms. Fern', 'He swore it shone violet, like those lights in the sky. I told him the woods are dangerous right now...']
                ]);
                const c = await h.ask('What do you do?', ["I'll find him. I promise.", 'Does Ranger Hazel know?']);
                await h.say([c === 1
                    ? ['@Ms. Fern', "Hazel's searching the north trail. Please, would you check the deep woods? You have a Pokemon with you, at least."]
                    : ['@Ms. Fern', 'Thank you! He always leaves his name stitched on everything. Look for his things.'],
                ['PARTNER', '{cry} ({partner} stands up straight, ready to search.)']]);
                await h.leave();
                return true;
            } },
            { title: 'The Beedrill nest', async run(area) {
                await h.say([
                    ['SYS', 'You spot a bug net caught high in a branch. "WADE" is stitched on the handle.'],
                    ['SYS', 'Right above it hangs a huge, humming Beedrill nest.']
                ]);
                const c = await h.ask('How do you get the net?', ['Climb up very quietly', 'Have {partner} lure the Beedrill away', 'Leave the net']);
                if (c === 0) {
                    if (Math.random() < 0.5) {
                        await h.say([['SYS', 'Branch by branch... you grab the net without a sound!'], ['PARTNER', '{cry} ({partner} lets out a huge breath.)']]);
                        h.bond(2);
                    } else {
                        await h.say([['SYS', 'CRACK! A twig snaps. An angry Beedrill zooms out of the nest!']]);
                        return h.wild({ species: 15, level: lv(area), intro: 'An angry Beedrill attacks!', then: () => h.say([['SYS', 'The Beedrill buzzes back to its nest. You grab the net and slip away.']]) });
                    }
                } else if (c === 1) {
                    await h.say([['SYS', '{partner} darts around the tree, the Beedrill hot on its heels... while you grab the net!'], ['SYS', '{partner} comes back panting, but very proud of itself.']]);
                    h.hurt(0.1); h.bond(4);
                } else {
                    await h.say([['SYS', 'You leave the nest alone. Wade can get a new net. Finding Wade matters more.']]);
                }
                await h.say([['SYS', 'Small sneaker prints lead deeper, toward a clearing that glows faintly violet.']]);
                return true;
            } },
            { title: 'Cornered in the clearing', async run(area) {
                await h.enter('bugcatcher');
                await h.say([
                    ['@Bug Catcher Wade', 'H-help! Over here!'],
                    ['SYS', 'Wade is pressed against a tree. In front of him, a Pinsir glows violet, snapping its horns.'],
                    ['PLAYER', "It's like the lights got into it. {partner}, we have to calm it down!"]
                ]);
                await h.leave();
                return h.wild({ species: 127, level: lv(area, 1), intro: 'The glowing Pinsir charges!', then: async () => {
                    await h.enter('bugcatcher');
                    await h.say([
                        ['@Bug Catcher Wade', "You did it! The glow's gone... it's just a normal Pinsir now."],
                        ['@Bug Catcher Wade', "Before it went crazy, I saw people in black coats in here with a machine. They pointed it at the bugs and the bugs went wild!"],
                        ['@Bug Catcher Wade', "Here, these are the best things in my bag. Thanks for coming for me. Mom's gonna ground me forever..."]
                    ]);
                    h.give('greatballs', 3); h.give('superpotions', 1);
                    await h.leave();
                } });
            } }
        ] },

        coast: { label: 'Bring back the lighthouse', parts: [
            { title: 'A message in a bottle', async run() {
                await h.say([
                    ['SYS', 'A bottle washes up at your feet. There is a note rolled up inside.'],
                    ['SYS', '"The light is out. Men in black coats took my lens. I rowed after them to Seal Rock. If you find this, please help. - Morris, lighthouse keeper"'],
                    ['PARTNER', '{cry} ({partner} stares out at the dark lighthouse on the cliff.)']
                ]);
                const c = await h.ask('What now?', ['Show the note to Fisher Ode', 'Run to the lighthouse']);
                if (c === 0) {
                    await h.enter('fisherman');
                    await h.say([['ODE', "Morris? He's kept that light burning for forty years. Without it, boats can't find the harbor at night."], ['ODE', "Seal Rock's out past the reef. You can only reach it at low tide. Careful, kid."]]);
                    await h.leave();
                } else {
                    await h.say([['SYS', "The lighthouse door is wide open and the great lamp at the top is empty. Footprints lead down to the beach... and a rowboat's gone."], ['PLAYER', 'Seal Rock... we have to get out there.']]);
                }
                return true;
            } },
            { title: "The swimmer's warning", async run() {
                await h.enter('beauty');
                await h.say([
                    ['@Swimmer Coral', 'Are you looking for old Morris? I saw a black-coat dragging a big glass lens onto Seal Rock this morning!'],
                    ['@Swimmer Coral', "The tide's still high though. The current out there is brutal."]
                ]);
                const c = await h.ask('How do you get to Seal Rock?', ['Swim out right now', 'Wait for low tide']);
                if (c === 0) {
                    await h.say([['SYS', 'You plunge into the waves. The current drags at you, but {partner} keeps you pointed the right way!'], ['SYS', 'You crawl onto the reef, soaked and tired.']]);
                    h.hurt(0.2); h.bond(3);
                } else {
                    await h.say([['SYS', 'You wait with Coral, watching the water slowly pull back...'], ['@Swimmer Coral', 'There! A path of rocks. Go!']]);
                    h.time(0.5);
                }
                await h.say([['@Swimmer Coral', 'Here, take this. Good luck out there!']]);
                h.give('fullheals', 1);
                await h.leave();
                return true;
            } },
            { title: 'Showdown on Seal Rock', async run(area) {
                await h.enter('scientistf');
                await h.say([
                    ['SYS', "On Seal Rock, a Team Eclipse grunt is polishing the lighthouse lens. An old man in a keeper's cap is tied to a post nearby!"],
                    ['@Grunt Mara', "This lens focuses the Prism's light SO nicely. Rook's machine will run twice as fast. Shoo, kid!"]
                ]);
                return h.trainer({
                    name: 'Grunt Mara', sprite: 'scientistf', prize: 500, team: [[72, lv(area)], [109, lv(area)], [90, lv(area, 1)]],
                    intro: "You want the lens? Come and take it!", winLine: 'Fine! Take your dumb lens! Rook is going to be SO mad...',
                    then: async () => {
                        await h.enter('gentleman');
                        await h.say([
                            ['@Keeper Morris', 'Bless you, young one! Help me carry this back up the cliff...'],
                            ['SYS', 'That night, the lighthouse blazes again. Far out at sea, a fishing boat flashes its lights in thanks.'],
                            ['@Keeper Morris', "That grunt said their Tide Siphon feeds on the lens light. Without it, their machine is weak. Now's your chance to shut it down!"]
                        ]);
                        h.give('greatballs', 3); h.money(400);
                        await h.leave();
                    }
                });
            } }
        ] },

        canyon: { label: 'Open the sealed door', parts: [
            { title: 'Sandstorm shelter', async run() {
                await h.say([['SYS', 'A wall of red sand roars down the canyon! You dive into a small cave.']]);
                h.hurt(0.08);
                await h.enter('acetrainerf');
                await h.say([
                    ['@Apprentice Tess', "Oh! Another person! I'm Tess, Hiker Bram's apprentice. I was mapping the ruins when the storm hit."],
                    ['@Apprentice Tess', "There's a door deep in the canyon with three glyph stones on it. Nobody has ever opened it. Team Eclipse is trying to blast it open!"]
                ]);
                const c = await h.ask('While the storm howls outside...', ['Share your water with Tess', 'Ask about the door']);
                if (c === 0) {
                    await h.say([['@Apprentice Tess', "Thanks, I ran out an hour ago. Here, I've got a spare. Fair trade!"]]);
                    h.give('superpotions', 1);
                } else {
                    await h.say([['@Apprentice Tess', "The stones show the old story: the lights, the shadow and the hands. Bram thinks you have to press them in the story's order."]]);
                }
                await h.say([['SYS', 'The storm passes. Tess waves goodbye and heads off to find Bram.']]);
                await h.leave();
                return true;
            } },
            { title: 'The door of three glyphs', async run() {
                await h.say([
                    ['SYS', 'You find it: a stone door carved into the cliff. Three glyph stones stick out of it.'],
                    ['SYS', 'One shows seven LIGHTS. One shows a SHADOW over the moon. One shows two HANDS holding a crystal.']
                ]);
                const ok = await quiz('In what order do you press the stones?', 'Lights, then Shadow, then Hands', ['Shadow, then Lights, then Hands', 'Hands, then Shadow, then Lights']);
                if (ok) {
                    await h.say([['SYS', 'Click... click... CLICK. The door grinds open onto a small chamber, untouched for centuries!'], ['SYS', 'Something glows on an old stone shelf.']]);
                    h.give(pickOne(['fire-stone', 'water-stone', 'thunder-stone', 'leaf-stone']), 1);
                    await h.exp(40 + chapterIndex() * 10);
                } else {
                    await h.say([
                        ['SYS', 'The door rumbles... and rocks rain down from above!'],
                        ['PARTNER', '{cry} ({partner} shoves you clear just in time.)'],
                        ['SYS', 'You remember the glyphs you read: first the lights, then the shadow, then the hands. This time the door opens.'],
                        ['SYS', 'Inside, most of the chamber has caved in. You find only a dusty old potion.']
                    ]);
                    h.hurt(0.15); h.give('superpotions', 1);
                }
                return true;
            } },
            { title: 'Relic thieves', async run(area) {
                await h.enter('scientist');
                await h.say([
                    ['SYS', 'Back at the canyon floor, a Team Eclipse grunt is loading crates of glowing relics onto a cart.'],
                    ['@Grunt Pike', "Finders keepers, kid. Admin Vex needs these to tune the storm machine."]
                ]);
                return h.trainer({
                    name: 'Grunt Pike', sprite: 'scientist', prize: 700, team: [[27, lv(area)], [23, lv(area)], [104, lv(area, 1)]],
                    intro: "Nobody touches Vex's crates!", winLine: "Argh! Keep the junk then. I'm outta here!",
                    then: async () => {
                        await h.enter('hiker');
                        await h.say([
                            ['BRAM', 'Ho! Tess told me everything. You saved the relics AND opened the old door. The canyon owes you one, young trainer.'],
                            ['BRAM', 'But a storm machine... I saw black coats carrying cables east, toward Misty Marsh. Mark my words, that is where this goes next.']
                        ]);
                        h.money(600); h.give('greatballs', 2);
                        await h.leave();
                    }
                });
            } }
        ] },

        marsh: { label: "Help the herbalist's remedy", parts: [
            { title: "Wren's soggy garden", async run() {
                await h.enter('aromalady');
                await h.say([
                    ['@Herbalist Wren', "Four days of rain. My herb garden is rotting, and the marsh Pokemon are catching colds without my remedies."],
                    ['@Herbalist Wren', 'The storm is not natural, dear. There are black cables running through the reeds, humming like angry bees.']
                ]);
                const c = await h.ask('What do you say?', ["I'll stop the storm.", 'Can I help with the remedy?']);
                await h.say([c === 1
                    ? ['@Herbalist Wren', 'Bless you. Keep an eye out for stranded Pokemon, and if you find the source of these cables... pull the plug!']
                    : ['@Herbalist Wren', 'Brave words. Follow the cables. Whatever is at the end of them is making this rain.']]);
                await h.say([['@Herbalist Wren', 'Take this for the road. It keeps out the chill.']]);
                h.give('fullheals', 1);
                await h.leave();
                return true;
            } },
            { title: 'Sparks in the reeds', async run() {
                await h.say([
                    ['SYS', 'A thick black cable snakes through the reeds, buzzing. A cluster of Voltorb hums around it, soaking up the power.'],
                    ['PARTNER', '{cry} ({partner} keeps well back from the sparks.)']
                ]);
                const c = await h.ask('What do you do?', ['Follow the cable', 'Yank the plug out']);
                if (c === 0) {
                    await h.say([['SYS', 'You follow the cable for an hour through the mud... it leads to a tall metal tower flashing in the rain. Their machine!']]);
                    h.time(0.35); h.bond(2);
                } else {
                    await h.say([['SYS', 'ZAP! The shock knocks you on your back, but the cable sparks and goes dead. For a moment, the rain softens.'], ['SYS', 'Something is fused to the plug... a Thunder Stone!']]);
                    h.hurt(0.2); h.give('thunder-stone', 1);
                }
                return true;
            } },
            { title: 'The flooded bridge', async run(area) {
                await h.say([['SYS', 'At the flooded bridge, a Psyduck clings to a post as the water rises. A grunt stands in your way, laughing.']]);
                await h.enter('scientistf');
                await h.say([['@Grunt Sable', "The bridge is closed by order of Admin Vex. That duck can swim. Probably."]]);
                return h.trainer({
                    name: 'Grunt Sable', sprite: 'scientistf', prize: 900, team: [[100, lv(area)], [81, lv(area)], [88, lv(area, 1)]],
                    intro: 'You want to cross? Beat me first!', winLine: "Ugh. Fine. Save your duck.",
                    then: async () => {
                        await h.mon(54);
                        await h.say([['SYS', 'You wade out and pull the Psyduck to safety. It holds its head... and gives you a grateful quack.']]);
                        await h.leave();
                        await h.enter('aromalady');
                        await h.say([['@Herbalist Wren', "You saved the little one! Here, my remedies. They're finally dry enough to use. And let me patch up your team."]]);
                        h.give('fullheals', 3); h.heal(0.5);
                        await h.leave();
                    }
                });
            } }
        ] },

        snow: { label: 'Bring Pip\'s Seel home', parts: [
            { title: 'Blizzard at the lodge', async run() {
                await h.say([['SYS', 'A blizzard whips across the trail. You stumble into the ski lodge, frozen to the bone.']]);
                await h.enter('pokefanf');
                await h.say([
                    ['@Lodge Keeper Bea', "Get in, get in! Here's some hot cocoa for you and your Pokemon."],
                    ['@Lodge Keeper Bea', "My son Pip's Seel heard some strange song coming from the frozen lake and swam off after it. He's been crying all day."]
                ]);
                h.heal(0.3);
                const c = await h.ask('What do you say?', ["We'll bring Seel home.", 'What kind of song?']);
                await h.say([c === 1
                    ? ['@Lodge Keeper Bea', 'Low and sad, like something crying under the ice. Every water Pokemon on the mountain is following it.']
                    : ['@Lodge Keeper Bea', "Oh, thank you! The lake ice is thick in some spots and thin as paper in others. Please be careful."]]);
                await h.leave();
                return true;
            } },
            { title: 'Crossing the frozen lake', async run() {
                await h.say([['SYS', 'The frozen lake stretches out before you. Far across it, you can hear a faint, sad song.']]);
                const c = await h.ask('Which way do you cross?', ['Where the ice is white and cloudy', 'Where the ice is clear and blue', "Follow the Seel's flipper tracks"]);
                if (c === 1) {
                    await h.say([['SYS', 'CRACK! The clear ice gives way and you plunge into freezing water!'], ['PARTNER', '{cry} ({partner} grabs your sleeve and hauls you out!)'], ['SYS', "Shivering, you take the cloudy white ice. Thick ice is white; clear ice is thin."]]);
                    h.hurt(0.25); h.bond(4);
                } else {
                    await h.say([['SYS', c === 0 ? 'The cloudy ice is thick and solid. You cross safely.' : 'The Seel knew the way. Its tracks keep to the thick ice.'], ['SYS', "Halfway across, you find a little rubber ball with \"PIP\" written on it."]]);
                    h.bond(2);
                }
                await h.say([['SYS', 'From the far shore comes the whine of a drill.']]);
                return true;
            } },
            { title: 'The ice drillers', async run(area) {
                await h.enter('scientist');
                await h.say([
                    ['SYS', 'A Team Eclipse grunt is drilling into the ice. Next to the drill, a Seel is caught in a net!'],
                    ['@Grunt Rime', "Nyx says the thing under this lake is singing for the Prism. Every water Pokemon that comes to listen goes in the net!"]
                ]);
                return h.trainer({
                    name: 'Grunt Rime', sprite: 'scientist', prize: 1100, team: [[124, lv(area)], [91, lv(area)], [82, lv(area, 1)]],
                    intro: "You'll freeze before you beat me!", winLine: "Brr... I quit. I'm going somewhere warm.",
                    then: async () => {
                        await h.mon(86);
                        await h.say([['SYS', 'You cut the net open. The Seel wriggles free and bonks its nose against your hand.']]);
                        await h.leave();
                        await h.enter('pokefanf');
                        await h.say([['@Lodge Keeper Bea', "SEEL! Pip, look who's back! Oh, you wonderful kid. Take these, and you're always welcome by our fire."]]);
                        h.give('hyperpotions', 2); h.money(800);
                        await h.leave();
                    }
                });
            } }
        ] },

        night: { label: 'Save the moonlight festival', parts: [
            { title: 'A festival in the dark', async run() {
                await h.enter('gentleman');
                await h.say([
                    ['@Elder Rowan', 'Welcome to Bell Village, traveler. Tonight should be the Moonlight Festival, when the Clefairy come down from the hills to dance.'],
                    ['@Elder Rowan', 'But since those people in black coats arrived, not a single Clefairy has been seen. Without them... there is no festival.']
                ]);
                const c = await h.ask('What do you say?', ["I'll find the Clefairy.", 'What happens at the festival?']);
                await h.say([c === 1
                    ? ['@Elder Rowan', 'The Clefairy dance in a ring under the full moon, and their light blesses the harvest. We have danced with them for three hundred years.']
                    : ['@Elder Rowan', 'You would? The hills are dangerous at night, but... thank you. The whole village is counting on you.']]);
                await h.leave();
                return true;
            } },
            { title: 'Wish on a falling star', async run() {
                await h.say([
                    ['SYS', 'A shooting star streaks across the sky and lands somewhere in the hills!'],
                    ['SYS', 'You find the spot: a glowing stone in a little crater. An old festival sign beside it is half worn away:'],
                    ['SYS', '"Under the full moon, the ____ dance, and the falling stars are their gift."']
                ]);
                const ok = await quiz('Which Pokemon is missing from the sign?', 'Clefairy', ['Gastly', 'Zubat']);
                if (ok) {
                    await h.say([['SYS', 'Of course: Clefairy! You pick up the glowing stone. It feels warm, like moonlight.'], ['SYS', 'You got a Moon Stone!']]);
                    h.give('moon-stone', 1);
                } else {
                    await h.say([['PARTNER', '{cry} ({partner} hums the festival song the villagers were singing... it was about Clefairy!)'], ['SYS', 'By the time you work it out, the stone has cooled to plain grey rock. Still, you know where the Clefairy must be: up in the hills.']]);
                }
                return true;
            } },
            { title: 'Cages on the hill', async run(area) {
                await h.enter('scientist');
                await h.say([
                    ['SYS', 'At the top of the hill, a row of cages glows pink. Inside, Clefairy huddle together. And guarding them is...'],
                    ['@Grunt Rook', "YOU AGAIN?! Do you know how long I scrubbed that airship because of you?!"],
                    ['@Grunt Rook', "Nyx needs moon-charged Pokemon for the Eclipse. These pink puffballs are perfect. So BACK OFF!"]
                ]);
                return h.trainer({
                    name: 'Grunt Rook', sprite: 'scientist', prize: 1400, team: [[20, lv(area)], [42, lv(area)], [110, lv(area, 1)]],
                    intro: "This time I've been training! Sort of!", winLine: 'Not AGAIN! ...Nyx is gonna make me scrub the moon.',
                    then: async () => {
                        await h.mon(35);
                        await h.say([['SYS', 'You open the cages. The Clefairy hop out, spin around you three times... and begin to dance.'], ['SYS', 'Down in Bell Village, the bells ring out. The Moonlight Festival has begun!']]);
                        await h.leave();
                        await h.enter('gentleman');
                        await h.say([['@Elder Rowan', 'In three hundred years, the Clefairy have never danced around a stranger before. You must be someone special.']]);
                        h.money(1000); h.give('ultraballs', 2); h.heal(0.5);
                        await h.leave();
                    }
                });
            } }
        ] },

        cave: { label: "Uncover Nyx's past", parts: [
            { title: 'Pages in the dark', async run() {
                await h.say([
                    ['SYS', 'Pages of an old notebook are scattered between the crystals. The handwriting is neat and careful.'],
                    ['SYS', '"Day 12. Professor Oak says the Prism keeps the seasons in balance. I could listen to him for hours."'],
                    ['SYS', '"Day 203. The storm took our village. Everyone. If the sky could only be QUIET... nobody would ever lose anything again. - N."']
                ]);
                const c = await h.ask('What do you think?', ['Nyx lost everything...', "That doesn't make it right."]);
                await h.say([c === 0
                    ? ['PARTNER', '{cry} ({partner} leans against your leg, quiet.)']
                    : ['PARTNER', '{cry} ({partner} nods firmly.)'],
                ['PLAYER', "She wants to stop every storm, forever. But without weather, nothing grows... nothing lives. We have to stop her."]]);
                return true;
            } },
            { title: 'The singing crystals', async run() {
                await h.say([
                    ['SYS', 'A wall of crystals blocks the tunnel. When you touch one, it rings out a note.'],
                    ['SYS', 'Deep in the wall, a crystal plays a tune on its own: HIGH... LOW... MIDDLE. Then everything goes silent, waiting.']
                ]);
                const ok = await quiz('Which crystals do you ring?', 'High, Low, Middle', ['Low, Middle, High', 'Middle, High, Low']);
                if (ok) {
                    await h.say([['SYS', 'The wall shimmers and slides apart. Behind it, a stash of supplies left by an old expedition!']]);
                    h.give('ultraballs', 2);
                    await h.exp(80 + chapterIndex() * 10);
                } else {
                    await h.say([['SYS', 'The crystals SHRIEK! Shards rain down from the ceiling.'], ['PARTNER', '{cry} ({partner} taps the crystals in order: high, low, middle.)'], ['SYS', 'The wall slides apart.']]);
                    h.hurt(0.15);
                }
                return true;
            } },
            { title: 'The machine maker', async run(area) {
                await h.enter('supernerd');
                await h.say([
                    ['@Dr. Lumen', "So you're the one who keeps breaking my machines. The Siphon. The storm engine. Years of work!"],
                    ['@Dr. Lumen', "Nyx promised me a world with no more disasters. If you want to reach her, you'll have to get past me."]
                ]);
                return h.trainer({
                    name: 'Dr. Lumen', sprite: 'supernerd', prize: 2500, team: [[82, lv(area)], [101, lv(area)], [137, lv(area, 1)]],
                    intro: 'My Pokemon are precision engineered!', winLine: '...Calculations incorrect. Again.',
                    then: async () => {
                        await h.enter('supernerd');
                        await h.say([
                            ['@Dr. Lumen', "I built every machine she asked for. I told myself it was for a good cause..."],
                            ['@Dr. Lumen', "The Prism's core is past the great crystal. Nyx is there. Take these. And... please don't hurt her. She was kind, once."]
                        ]);
                        h.give('revives', 2); h.give('ultraballs', 2);
                        await h.leave();
                    }
                });
            } }
        ] },

        hollow: { label: "Heed the Absol's warning", parts: [
            { title: 'Eyes on the ridge', async run() {
                await h.mon(359);
                await h.say([
                    ['SYS', 'On a ridge above the path stands a white Pokemon with a curved black horn. It does not move. It just watches you.'],
                    ['PARTNER', '{cry} ({partner} stares back, fur bristling.)']
                ]);
                await h.leave();
                await h.enter('gentleman');
                await h.say([
                    ['@Old Corbin', "An Absol. Don't be scared of it, young one. Folks used to chase them off with sticks."],
                    ['@Old Corbin', 'They said Absol brought disasters. It is the other way around. Absol can sense trouble coming, and it comes down from the mountains to warn people.'],
                    ['@Old Corbin', 'That one has been pacing the ridges for days. Whatever it smells, it is bad.']
                ]);
                const c = await h.ask('What do you do?', ['Bow to the Absol', 'Call out to it']);
                await h.say([c === 0
                    ? ['SYS', 'You bow your head. When you look up, the Absol dips its horn back at you... then bounds away east, toward the searchlights.']
                    : ['SYS', 'Your voice echoes through the dead trees. The Absol flinches, then bolts east, toward the searchlights.'],
                ['@Old Corbin', 'East. Toward those people in black. Mark my words, that is where the trouble is.']]);
                h.bond(2);
                await h.leave();
                return true;
            } },
            { title: 'Collared', async run(area) {
                await h.say([
                    ['SYS', 'A metal clang rings out ahead. Two Rocket Grunts are dragging a net. Inside it, the Absol thrashes, a black collar blinking on its neck.'],
                    ['@Rocket Grunt', 'Ha! A Disaster Pokemon. The Boss is gonna LOVE this one.']
                ]);
                await h.enter('rocketgrunt');
                return h.trainer({
                    name: 'Rocket Grunt', sprite: 'rocketgrunt', prize: 1800, team: [[262, lv(area, -2)], [109, lv(area, -1)], [41, lv(area)]],
                    intro: 'Finders keepers, kid! That Absol is Team Rocket property now!', winLine: 'No way! Okay, okay, take the stupid thing!',
                    then: async () => {
                        await h.say([
                            ['SYS', 'The grunts run. The Absol is still tangled in the net, and the collar on its neck pulses violet.'],
                            ['SYS', 'Your Pokegear buzzes. It is Professor Oak, with Nyx beside him.'],
                            ['NYX', "That collar is my old shard design. Three wires: red, black and violet. Cut the one that carries the shard's light."]
                        ]);
                        const ok = await quiz('Which wire do you cut?', 'The violet wire', ['The red wire', 'The black wire']);
                        if (ok) await h.say([['SYS', 'Snip. The violet glow dies and the collar falls open.'], ['NYX', 'Perfect. The shard light was the only thing holding it shut.']]);
                        else {
                            await h.say([['SYS', 'ZAP! The collar jolts your hand. The Absol yelps.'], ['NYX', 'The VIOLET one! The one that glows!'], ['SYS', 'You cut the violet wire. The collar falls open.']]);
                            h.hurt(0.1);
                        }
                        await h.mon(359);
                        await h.say([['SYS', 'The Absol shakes off the net. It looks at you for a long moment, then disappears into the dusk.']]);
                        await h.leave();
                        h.give('hyperpotions', 2);
                    }
                });
            } },
            { title: 'The warning', async run(area) {
                await h.mon(359);
                await h.say([
                    ['SYS', 'The Absol steps out onto the trail in front of you and plants its feet. It will not let you pass.'],
                    ['PARTNER', '{cry} ({partner} sniffs the air. Something smells of dust and machine oil.)']
                ]);
                const c = await h.ask('The Absol blocks the trail.', ['Trust it and take the long way', 'Push past it']);
                if (c === 0) {
                    await h.say([
                        ['SYS', 'You follow the Absol up a steep side path. Moments later, boulders thunder down onto the trail you were about to take!'],
                        ['SYS', 'From the ridge you can see two Rocket Grunts below, holding the rope that set it off.']
                    ]);
                    h.bond(3);
                } else {
                    await h.say([
                        ['SYS', 'You step around the Absol. With a rumble, boulders tumble down the slope toward you!'],
                        ['SYS', 'The Absol slams into you and knocks you clear. The rocks crash down where you were standing.']
                    ]);
                    h.hurt(0.2);
                }
                await h.say([
                    ['@Rocket Grunt', 'Did we get the kid? ...Ugh, missed. The Boss is gonna be mad.'],
                    ['@Rocket Grunt', "Relax. Once the Amplifier is running, every Dark-type in this valley will hunt that kid for us. Operation Nightfall, baby!"],
                    ['PLAYER', 'An Amplifier... so that is what the collars are for.'],
                    ['SYS', 'The Absol walks up and presses its head against your hand. It does not leave.'],
                    ['PLAYER', 'You want to come with us? To make sure the disaster never happens?'],
                    ['SYS', 'The Absol gives a low, certain cry.']
                ]);
                await h.leave();
                h.welcome(359, lv(area, -2));
                return true;
            } }
        ] },

        // the Rocket Hideout (the second chapter in Shadow Hollow)
        hideout: { label: 'Free the captured Pokemon', parts: [
            { title: 'The keypad', async run(area) {
                await h.enter('scientist');
                await h.say([
                    ['ROOK', 'Okay. Side door. The code changes every day, but the grunts are lazy. They always tape a hint next to the keypad.'],
                    ['SYS', 'A sticky note reads: "BOSS\'S INITIAL, then LEGS ON A MIGHTYENA, then the TYPE that Dark-types are weak to. -Do NOT lose this"']
                ]);
                const ok = await quiz('Which code do you type?', 'G - 4 - FIGHTING', ['G - 4 - PSYCHIC', 'R - 4 - FIGHTING', 'G - 2 - GHOST']);
                if (ok) {
                    await h.say([
                        ['SYS', 'Beep. The door hisses open. Fighting moves are super effective on Dark-types, after all.'],
                        ['ROOK', "Nice! I was gonna guess Psychic. Psychic moves don't even touch Dark-types, huh?"],
                        ['SYS', 'Inside is a supply closet. You help yourself.']
                    ]);
                    h.give('ultraballs', 2); h.give('hyperpotions', 1);
                    await h.leave();
                    return true;
                }
                await h.say([['SYS', 'BZZT! WRONG CODE. An alarm whoops!'], ['ROOK', 'Fighting! FIGHTING beats Dark! Uh oh, someone is coming!']]);
                await h.leave();
                await h.enter('rocketgruntf');
                return h.trainer({
                    name: 'Rocket Grunt', sprite: 'rocketgruntf', prize: 1800, team: [[510, lv(area, -1)], [88, lv(area)]],
                    intro: 'An intruder? On MY shift? Not happening!', winLine: 'Fine! The code is G-4-Fighting, okay?! Just stop!'
                });
            } },
            { title: "A grunt who isn't", async run(area) {
                await h.enter('rocketgrunt');
                await h.say([
                    ['@Rocket Grunt', 'Psst. Hey. You. Yeah, you with the {partner}. Follow me. Quick.'],
                    ['PARTNER', '{cry} ({partner} sniffs at the grunt, puzzled. It smells... like a Pokemon?)']
                ]);
                const c = await h.ask('What do you do?', ['Follow the grunt', 'Get ready to battle']);
                await h.say([c === 0
                    ? ['SYS', 'The grunt leads you down a dark corridor to a door marked CAGE ROOM, then spins around and... POOF!']
                    : ['SYS', 'You reach for a Poke Ball. The grunt yelps, leaps backwards and... POOF!']]);
                await h.leave();
                await h.mon(570);
                await h.say([
                    ['SYS', 'In a puff of shadow, the grunt is gone. A small grey fox Pokemon stands in its place, grinning. A Zorua!'],
                    ['SYS', 'Zorua can take the shape of people to trick them. This one has been sneaking around the hideout disguised as a grunt.'],
                    ['SYS', 'It scratches at the cage room door, then looks back at you. Its mother must be inside.']
                ]);
                await h.leave();
                await h.enter('rocketgruntf');
                return h.trainer({
                    name: 'Rocket Grunt', sprite: 'rocketgruntf', prize: 2000, team: [[435, lv(area, -1)], [198, lv(area, -1)], [229, lv(area)]],
                    intro: 'There you are, you little fox! And you brought a friend? Lucky me!', winLine: "Take the cage keys. I'm SO done with this job.",
                    then: async () => {
                        await h.say([
                            ['SYS', 'Behind the door, rows of cages line the walls. Houndour, Murkrow, Sneasel... all wearing blinking collars.'],
                            ['SYS', 'You unlock every cage. In the last one, a tall Zoroark lifts its head, and the Zorua leaps into its arms.'],
                            ['NYX', "(over the Pokegear) Good work! Keep them close. Once I reach the Amplifier, those collars will fall off for good."]
                        ]);
                        await h.mon(570);
                        await h.say([['SYS', 'Zorua trots back to you, tugs your sleeve, and points at your Poke Balls. It wants to come along!']]);
                        await h.leave();
                        h.welcome(570, Math.max(26, lv(area, -10)));
                    }
                });
            } },
            { title: "Sable's choice", async run(area) {
                await h.enter('ariana');
                await h.say([
                    ['SABLE', 'You again. Of course it is you again.'],
                    ['SABLE', 'You want to know why I wear this R? Team Rocket paid my family\'s debts when nobody else would. I owe them.'],
                    ['SABLE', "So I can't just let you walk up to that Amplifier. Even if... never mind. Battle me."]
                ]);
                return h.trainer({
                    name: 'Executive Sable', sprite: 'ariana', prize: 4000, smart: 0.85,
                    team: [[510, lv(area, 1)], [215, lv(area, 1)], [435, lv(area, 2)], [229, lv(area, 3)]],
                    intro: "Don't hold back. I won't.", winLine: '...Go. Before I change my mind.',
                    then: async () => {
                        await h.enter('ariana');
                        await h.say([
                            ['SABLE', 'You fight for them, not with them. I forgot that was possible.'],
                            ['SABLE', 'The Amplifier room is through the red door. The Boss arrives any minute. Take these. You will need them.']
                        ]);
                        h.give('revives', 2); h.give('hyperpotions', 2);
                        await h.say([['SABLE', "And kid... I was never here."]]);
                        await h.leave();
                    }
                });
            } }
        ] }
    };

    // every chapter's map gets "finish the area story" as its last objective
    for (const ch of GD.STORY) {
        const arc = ARCS[ch.arc || ch.area];
        if (arc && !ch.objectives.some(o => o.type === 'story')) ch.objectives.push({ type: 'story', count: arc.parts.length, label: arc.label });
    }

    function progress(st) {
        st.arc = st.arc || {};
        return st.arc[st.chapter] || (st.arc[st.chapter] = { i: 0, steps: 0, last: -9 });
    }
    function finish(a, part, arc) {
        a.i++;
        toast(`Story: ${part.title} (${a.i}/${arc.parts.length})`);
        storyEvent('story');
        renderObjectives();
        saveGame(true);
    }
    // Called on each EXPLORE. Resolves true when a story scene played (that's the step).
    async function step() {
        const st = gameState.story, ch = currentChapter();
        if (!ch || st.complete || gameState.location !== ch.area || !st.introSeen[st.chapter]) return false;
        const arc = ARCS[ch.arc || ch.area];
        if (!arc) return false;
        const a = progress(st);
        // saves from before the area stories: the boss waits until the story is done
        const si = ch.objectives.findIndex(o => o.type === 'story');
        if (si >= 0 && st.bossReady && objectiveCount(si) < ch.objectives[si].count) st.bossReady = false;
        if (si >= 0 && objectiveCount(si) > a.i) a.i = objectiveCount(si);
        if (a.i >= arc.parts.length) return false;
        a.steps++;
        if (a.steps < AT[a.i] || a.steps - a.last < 2) return false;
        a.last = a.steps;
        const part = arc.parts[a.i];
        let res = false;
        try { res = await part.run(ch.area); } finally { if (!battle) Dialogue.close(); }
        if (res === true) finish(a, part, arc);
        else if (res === 'battle' && battle) {
            const after = battle.onEnd;
            battle.onEnd = async o => {
                if (after) await after(o);
                if (o === 'won' || o === 'caught') finish(a, part, arc);
            };
        }
        return true;
    }

    // ---------------------------------------------------------------- happenings
    // Short moments that only happen in one area, with a choice to make
    const HAPPEN = {
        meadow: [
            async () => {
                await h.say([['SYS', 'A cloud of Butterfree drifts over the meadow on the warm breeze.']]);
                if (await h.ask('What do you do?', ['Lie in the grass and watch', 'Follow them']) === 0) { await h.say([['PARTNER', '{cry} ({partner} lies down next to you, watching the wings sparkle.)']]); h.bond(3); }
                else { await h.say([['SYS', 'They lead you to a sunny patch of clover. Something is hidden in it!']]); h.give(pickOne(['potions', 'pokeballs'])); }
            },
            async () => {
                await h.say([['SYS', 'A family having a picnic waves you over. "Hungry? We made far too many sandwiches!"']]);
                if (await h.ask('Join them?', ['Sit down and eat', 'Thank them and keep going']) === 0) { await h.say([['SYS', 'Your Pokemon get the crusts and you get a full belly. Everyone feels better.']]); h.heal(0.35); h.time(0.15); }
                else await h.say([['SYS', 'They wave as you go. "Good luck, young trainer!"']]);
            }
        ],
        forest: [
            async () => {
                await h.say([['SYS', 'A huge fallen log blocks the trail.']]);
                const c = await h.ask('What do you do?', ['Climb over it', 'Look underneath', 'Go around']);
                if (c === 1) { await h.say([['SYS', 'Under the log, something glints in the moss!']]); h.give(chapterIndex() >= 3 && Math.random() < 0.3 ? 'leaf-stone' : 'superpotions'); }
                else if (c === 2) { await h.say([['SYS', 'The long way around passes a bush heavy with Oran Berries. Your team snacks as you walk.']]); h.heal(0.2); h.time(0.2); }
                else { await h.say([['SYS', 'Up and over! {partner} scrambles after you.']]); h.bond(1); }
            },
            async () => {
                await h.say([['SYS', 'A ring of mushrooms glows softly in the shade. Paras are swaying in the middle of it, as if dancing.']]);
                if (await h.ask('What do you do?', ['Watch quietly', 'Step into the ring']) === 0) { await h.say([['SYS', 'The Paras dance until the glow fades, then wander off. What a sight!']]); h.bond(2); }
                else { await h.say([['SYS', 'POOF! A cloud of spores! You sneeze for ten minutes straight... but the Paras leave a Full Heal behind as an apology.']]); h.give('fullheals'); h.time(0.1); }
            }
        ],
        coast: [
            async () => {
                await h.say([['SYS', 'Some kids are holding a sandcastle contest. "Wanna enter? The winner gets the prize pot!"']]);
                const c = await h.ask('What do you build?', ['A tall tower', 'A castle with a moat', 'A giant sand {partner}']);
                const win = Math.random() < [0.3, 0.4, 0.6][c];
                if (win) { await h.say([['SYS', 'The judges love it! You win the prize pot!']]); h.money(150 + chapterIndex() * 60); }
                else { await h.say([['SYS', 'A wave washes your masterpiece away just before judging. The kids give you a seashell for trying.']]); h.bond(1); }
            },
            async () => {
                await h.say([['SYS', 'A Shellder has washed up on the hot sand. It is drying out fast.']]);
                if (await h.ask('What do you do?', ['Carry it back to the sea', 'Leave it']) === 0) {
                    await h.say([['SYS', 'You carry it into the surf. It spits something out before it swims away... a pearl!'], ['SYS', 'You sell it to a beach vendor.']]);
                    h.money(300); h.bond(3);
                } else await h.say([['SYS', 'A big wave rolls in and takes it home anyway. {partner} looks relieved.']]);
            }
        ],
        canyon: [
            async () => {
                await h.say([['SYS', 'A rumble overhead... ROCKSLIDE!']]);
                const c = await h.ask('Quick!', ['Dive left', 'Dive right', 'Freeze and hug the wall']);
                if (c === Math.floor(Math.random() * 3)) { await h.say([['SYS', 'You get hit by a few stones. Ouch!']]); h.hurt(0.12); }
                else { await h.say([['SYS', 'The rocks crash past, just missing you. Phew!'], ['PARTNER', '{cry} ({partner} shakes the dust off.)']]); h.bond(1); }
            },
            async () => {
                await h.say([['SYS', 'You find a tiny oasis: a cold spring under a lone palm tree.']]);
                if (await h.ask('What do you do?', ['Rest in the shade', 'Fill your bottles and move on']) === 0) { await h.say([['SYS', 'Your team splashes and naps in the shade. Everyone feels much better.']]); h.heal(0.4); h.time(0.3); }
                else { await h.say([['SYS', 'You fill up and press on. Fresh water is worth more than a potion out here.']]); h.give('potions'); }
            }
        ],
        marsh: [
            async () => {
                await h.say([['SYS', 'An old ferryman poles his flat boat out of the mist. "Shortcut across the bog? $100."']]);
                const c = await h.ask('Take the ferry?', ['Pay $100', 'Wade through the mud']);
                if (c === 0 && gameState.player.money >= 100) {
                    gameState.player.money -= 100;
                    await h.say([['SYS', 'You glide over the dark water. On the far bank, the ferryman points out a dry spot where a traveler dropped some supplies.']]);
                    h.give('superpotions'); h.time(0.2);
                } else {
                    await h.say([['SYS', c === 0 ? '"No money? Then it\'s the mud for you."' : 'You squelch through knee-deep mud.'], ['SYS', 'It takes forever, and everyone is filthy.']]);
                    h.hurt(0.08); h.bond(1); h.time(0.3);
                }
            },
            async () => {
                await h.say([['SYS', 'From a pond comes a chorus of croaks. Dozens of Poliwag are singing in the rain.']]);
                if (await h.ask('What do you do?', ['Sing along', 'Sit and listen']) === 0) { await h.say([['SYS', 'You sing (badly). The Poliwag do not seem to mind. {partner} joins in!']]); h.bond(3); }
                else { await h.say([['SYS', 'The song is oddly peaceful. Your team rests while it lasts.']]); h.heal(0.15); }
            }
        ],
        snow: [
            async () => {
                await h.say([['SYS', 'SPLAT! A snowball hits your back. Three kids are giggling behind a snowbank. "Snowball fight!"']]);
                const c = await h.ask('What do you do?', ['Throw back!', 'Dodge!', 'Build a fort first']);
                if (Math.random() < [0.4, 0.45, 0.6][c]) { await h.say([['SYS', 'You win the snowball war! The kids treat you to hot cocoa.']]); h.heal(0.3); }
                else { await h.say([['SYS', "You're buried in snow. {partner} digs you out, laughing."]]); h.bond(2); }
            },
            async () => {
                await h.say([['SYS', 'Huge footprints lead off the trail into the snow. Something big walked by here.']]);
                if (await h.ask('Follow them?', ['Follow the tracks', 'Stay on the trail']) === 0 && ensureHealthyLead()) {
                    Dialogue.close();
                    await startWildBattle({ rareBoost: 3, intro: 'The tracks end at a Pokemon digging in the snow!' });
                } else await h.say([['SYS', 'You stay on the trail. Somewhere behind you, something big yawns.']]);
            }
        ],
        night: [
            async () => {
                await h.say([['SYS', 'A shooting star streaks across the sky. Quick, make a wish!']]);
                const c = await h.ask('What do you wish for?', ['To get stronger', 'More friends', 'Good luck']);
                if (c === 0) { await h.say([['SYS', 'You feel a little stronger already. So does {lead}.']]); await h.exp(15 + chapterIndex() * 8); }
                else if (c === 1) { await h.say([['PARTNER', '{cry} ({partner} snuggles closer. Wish granted.)']]); h.bond(4); }
                else { await h.say([['SYS', 'You look down... there is money in the grass!']]); h.money(200 + chapterIndex() * 40); }
            },
            async () => {
                await h.enter('psychic');
                await h.say([['@Fortune Teller Luna', 'Ahh, a traveler under the moon. For $50, I shall read your fortune...']]);
                if (await h.ask('Pay the fortune teller?', ['Pay $50', 'No thanks']) === 0 && gameState.player.money >= 50) {
                    gameState.player.money -= 50;
                    const rares = areaPool(gameState.location).filter(([, r]) => r === 'r').map(([id]) => monName(id));
                    await h.say([['@Fortune Teller Luna', rares.length
                        ? `I see... ${rares.join(' and ')}. Rare ones, hiding here. Patience, and you shall meet them.`
                        : 'I see... friendship. Lots of it. That will be $50, thank you.']]);
                } else await h.say([['@Fortune Teller Luna', 'The stars will wait for you, traveler.']]);
                await h.leave();
            }
        ],
        cave: [
            async () => {
                await h.say([['SYS', 'The tunnel opens into a huge, dark chamber.']]);
                if (await h.ask('What do you do?', ['Shout "HELLO!"', 'Whisper "hello"']) === 0 && ensureHealthyLead()) {
                    await h.say([['SYS', 'HELLO... hello... hello... and a cloud of angry Zubat pours out of the dark!']]);
                    Dialogue.close();
                    await startWildBattle({ species: 41, intro: 'You woke up the Zubat!' });
                } else { await h.say([['SYS', 'Your whisper echoes softly... and a crystal on the wall rings in reply. Beneath it lies an old supply cache.']]); h.give('ultraballs'); }
            },
            async () => {
                await h.say([['SYS', 'You find an underground stream, ice cold and crystal clear.']]);
                if (await h.ask('What do you do?', ['Drink and rest', 'Follow it downstream']) === 0) { await h.say([['SYS', 'The water is so fresh your team perks right up.']]); h.heal(0.3); }
                else { await h.say([['SYS', 'The stream leads to a pool full of glittering pebbles... and a lost backpack!']]); h.give(pickOne(['hyperpotions', 'revives', 'ultraballs'])); }
            }
        ]
    };
    HAPPEN.hollow = [
        async () => {
            await h.mon(215);
            await h.say([['SYS', 'A Sneasel darts out of the shadows, snatches something from your bag and scrambles up a dead tree!']]);
            if (await h.ask('What do you do?', ['Chase it', 'Let it go']) === 0) {
                await h.say([['SYS', "You follow it to a hollow in the tree. It's stuffed with things the Sneasel has stolen from Team Rocket!"]]);
                h.give(pickOne(['ultraballs', 'hyperpotions', 'revives']));
            } else {
                await h.say([['SYS', 'You shrug. A minute later the Sneasel drops a ripe berry at your feet, looking a little guilty.']]);
                h.heal(0.25); h.bond(1);
            }
            await h.leave();
        },
        async () => {
            await h.say([['SYS', 'A pack of Houndoom watches you from a ridge, eyes glowing like coals. The leader takes a slow step forward.']]);
            if (await h.ask('What do you do?', ['Stand still and stay calm', 'Back away fast']) === 0) {
                await h.say([['SYS', 'You hold your ground. The leader sniffs, snorts a puff of smoke, and the pack melts back into the dusk.'], ['PARTNER', '{cry} ({partner} lets out a long breath.)']]);
                h.bond(2);
            } else {
                await h.say([['SYS', 'You turn to go, and the leader springs! It wants to test you.']]);
                return h.wild({ species: 229, level: lv('hollow'), intro: 'The Houndoom leader leaps down from the ridge!' });
            }
        },
        async () => {
            await h.say([['SYS', 'A Team Rocket supply crate has fallen off a cart. The lid is loose.']]);
            if (await h.ask('What do you do?', ['Open it', 'Leave it alone']) === 0) {
                if (Math.random() < 0.5) {
                    await h.say([['SYS', 'Inside: medicine and spare Poke Balls, meant for Rocket grunts. Not any more!']]);
                    h.give(pickOne(['hyperpotions', 'ultraballs', 'fullheals']), 2);
                } else {
                    await h.enter('rocketgrunt');
                    return h.trainer({
                        name: 'Rocket Grunt', sprite: 'rocketgrunt', prize: 1600, team: [[23, lv('hollow', -3)], [261, lv('hollow', -2)], [109, lv('hollow', -1)]],
                        intro: 'HEY! Paws off the merchandise!', winLine: 'Fine, keep the crate! It was mostly socks anyway!',
                        then: async () => { h.give('hyperpotions', 1); }
                    });
                }
            } else await h.say([['SYS', 'Better not. You leave the crate where it is.']]);
        }
    ];

    // ---------------------------------------------------------------- Team Rocket around the region
    // Before they show up in Shadow Hollow, Rocket grunts are up to no good all over
    // the region. Each area has one run-in (once per save); every grunt lets slip a
    // little more about the plan.
    const ROCKET = {
        meadow: { sprite: 'rocketgrunt', team: [[19, 0], [23, 1]],
            scene: [['SYS', 'A man in a black uniform with a big red R has spread a blanket by the road. On it: Poke Balls with price tags.'], ['@Rocket Grunt', 'Step right up! Super rare Pokemon, only $500! What is inside? Ha, ha, that is the surprise!']],
            ask: ['That sounds like a scam!', 'Just walk past'],
            intro: 'A scam? I prefer "creative business". Let me show you!',
            win: ["Ugh! Fine, I'm packing up. Team Rocket will come back to this region when the Boss finds what he's looking for."] },
        forest: { sprite: 'rocketgruntf', team: [[41, 0], [109, 0]],
            scene: [['SYS', 'Sticky nets have been strung between the trees. Caterpie and Weedle wriggle helplessly in them.'], ['@Rocket Grunt', "Don't look at me like that. Bug Pokemon sell for good money in Kanto."]],
            ask: ['Let them go!', 'Cut the nets quietly'],
            intro: 'You want them? Come and take them!',
            win: ['Tch! Keep your bugs. We are after something much bigger in the far east of this region anyway.'] },
        coast: { sprite: 'rocketgrunt', team: [[72, 0], [109, 1]],
            scene: [['SYS', 'A Rocket Grunt is hauling a huge net of Magikarp up the beach.'], ['@Rocket Grunt', 'Magikarp today, Gyarados tomorrow! I will sell them to anyone dumb enough to wait.']],
            ask: ['Put them back in the sea!', 'Ask what Team Rocket wants'],
            intro: 'Back in the sea? After I worked so hard? No chance!',
            win: ['Fine! Throw the fish back. I only came to scout for the Boss anyway. He wants Pokemon that never back down.'] },
        canyon: { sprite: 'rocketgruntf', team: [[27, 0], [88, 1]],
            scene: [['SYS', 'Two shovels clank behind a rock. A Rocket Grunt is digging up the canyon floor, a sack of bones beside her.'], ['@Rocket Grunt', "Fossils are worth a fortune. And no, I don't have a permit."]],
            ask: ['These belong to the canyon!', 'Stand in her way'],
            intro: 'Out of the way, history nerd!',
            win: ["Whatever. Fossils are small time. The Boss says there's a valley past the crystal cave where the sun never comes up. THAT's the real prize."] },
        marsh: { sprite: 'rocketgrunt', team: [[88, 0], [109, 0], [23, 1]],
            scene: [['SYS', 'A Rocket Grunt crouches in the reeds, scribbling notes and taking photos of the Storm Tower.'], ['@Rocket Grunt', "Eclipse's weather tech... the Boss would kill for blueprints like these."]],
            ask: ['Spying on Team Eclipse?', 'Snatch the notes'],
            intro: 'Nobody sees my notes. Nobody!',
            win: ['My notes! ...Fine. But once Team Eclipse is finished, we will just pick up the pieces they leave behind.'] },
        snow: { sprite: 'rocketgruntf', team: [[41, 0], [52, 1]], kind: 'help',
            scene: [['SYS', 'A Rocket Grunt is huddled behind a rock, shivering, her uniform crusted with snow.'], ['@Rocket Grunt', "D-don't look at me. Our team got lost in the blizzard and left me behind..."]],
            ask: ['Give her a Potion and directions', 'Battle her anyway'],
            help: [['@Rocket Grunt', "...You'd help a Rocket? W-weird kid. Okay. Here's a tip back."], ['@Rocket Grunt', 'Team Rocket has a project called Operation Nightfall. Dark-type Pokemon, a valley in the east, and a lot of collars. That is all I know.'], ['@Rocket Grunt', 'And... thanks.']],
            intro: 'Even f-frozen I can still battle!',
            win: ["Ugh... fine. Operation Nightfall is going to happen with or without me."] },
        night: { sprite: 'rocketgrunt', team: [[41, 0], [96, 0], [261, 1]],
            scene: [['SYS', "A Rocket Grunt is chatting into a radio under the moon. He hasn't noticed you."], ['@Rocket Grunt', "...Yes, Executive Sable. The Hollow's Dark-types are perfect. Once Eclipse is out of the way, we move in."]],
            ask: ['Who is Executive Sable?', 'Grab the radio'],
            intro: 'Eavesdropping, huh? Bad habit, kid!',
            win: ["Sable's gonna be furious... You'll meet her soon enough. Everybody does."] },
        cave: { sprite: 'rocketgruntf', team: [[41, 0], [109, 1], [509, 1]],
            scene: [['SYS', 'A Rocket Grunt is scraping glittering violet dust off the cave walls into a jar.'], ['@Rocket Grunt', "Prism dust! Nyx's shards leave it everywhere. Our engineers use it to make the collars work."]],
            ask: ['Collars? For what?', 'Stop scraping the walls!'],
            intro: "You'll find out when you're wearing one! Kidding. Mostly.",
            win: ['Okay, okay! Keep the dust. We already have plenty. Our base is ready and waiting.'] }
    };
    async function rocketIncident(area) {
        const R = ROCKET[area];
        const seen = gameState.story.rocketSeen || (gameState.story.rocketSeen = {});
        seen[area] = true;
        await h.enter(R.sprite);
        await h.say(R.scene);
        const c = await h.ask('What do you do?', R.ask);
        if (R.kind === 'help' && c === 0) {
            if (gameState.inventory.potions > 0) gameState.inventory.potions--;
            await h.say(R.help);
            await h.leave();
            h.bond(2);
            return;
        }
        if (!R.kind && c === 1 && area === 'meadow') {
            await h.say([['@Rocket Grunt', 'Hmph. No sale? Your loss!'], ['SYS', 'The grunt packs up and hurries off down the road.']]);
            await h.leave();
            return;
        }
        const lvl = Math.max(3, GD.AREAS[area].levels[1] - 1);
        return h.trainer({
            name: 'Rocket Grunt', sprite: R.sprite, prize: 40 * lvl, team: R.team.map(([id, d]) => [id, lvl + d]),
            intro: R.intro, winLine: R.win[0],
            then: async () => { logStory('You ran into Team Rocket. What are they doing so far from Kanto?'); }
        });
    }
    const rocketDue = area => {
        const st = gameState.story;
        return !!ROCKET[area] && !(st.rocketSeen && st.rocketSeen[area]) && gameState.stats.battles >= 3 && Math.random() < 0.35;
    };

    async function happening() {
        if (rocketDue(gameState.location)) {
            try { await rocketIncident(gameState.location); } finally { if (!battle) Dialogue.close(); }
            updateUI();
            return true;
        }
        const list = HAPPEN[gameState.location];
        if (!list) return false;
        let i = Math.floor(Math.random() * list.length);
        if (list.length > 1 && i === gameState.lastHap) i = (i + 1) % list.length;
        gameState.lastHap = i;
        try { await list[i](); } finally { if (!battle) Dialogue.close(); }
        updateUI();
        return true;
    }

    return { step, happening, has: area => !!HAPPEN[area] || !!ROCKET[area], ARCS };
})();
