// Game content: type chart, areas, characters, starters, items and the story.
// Pokemon species/move facts come from game/pokedata.js (generated from PokeAPI).
window.GameData = (function () {
    'use strict';

    // ------------------------------------------------------------------ type chart (Gen 6+)
    // attacking type -> { defending type: multiplier } (unlisted = 1x)
    const TYPE_CHART = {
        normal: { rock: 0.5, ghost: 0, steel: 0.5 },
        fire: { fire: 0.5, water: 0.5, grass: 2, ice: 2, bug: 2, rock: 0.5, dragon: 0.5, steel: 2 },
        water: { fire: 2, water: 0.5, grass: 0.5, ground: 2, rock: 2, dragon: 0.5 },
        electric: { water: 2, electric: 0.5, grass: 0.5, ground: 0, flying: 2, dragon: 0.5 },
        grass: { fire: 0.5, water: 2, grass: 0.5, poison: 0.5, ground: 2, flying: 0.5, bug: 0.5, rock: 2, dragon: 0.5, steel: 0.5 },
        ice: { fire: 0.5, water: 0.5, grass: 2, ice: 0.5, ground: 2, flying: 2, dragon: 2, steel: 0.5 },
        fighting: { normal: 2, ice: 2, poison: 0.5, flying: 0.5, psychic: 0.5, bug: 0.5, rock: 2, ghost: 0, dark: 2, steel: 2, fairy: 0.5 },
        poison: { grass: 2, poison: 0.5, ground: 0.5, rock: 0.5, ghost: 0.5, steel: 0, fairy: 2 },
        ground: { fire: 2, electric: 2, grass: 0.5, poison: 2, flying: 0, bug: 0.5, rock: 2, steel: 2 },
        flying: { electric: 0.5, grass: 2, fighting: 2, bug: 2, rock: 0.5, steel: 0.5 },
        psychic: { fighting: 2, poison: 2, psychic: 0.5, dark: 0, steel: 0.5 },
        bug: { fire: 0.5, grass: 2, fighting: 0.5, poison: 0.5, flying: 0.5, psychic: 2, ghost: 0.5, dark: 2, steel: 0.5, fairy: 0.5 },
        rock: { fire: 2, ice: 2, fighting: 0.5, ground: 0.5, flying: 2, bug: 2, steel: 0.5 },
        ghost: { normal: 0, psychic: 2, ghost: 2, dark: 0.5 },
        dragon: { dragon: 2, steel: 0.5, fairy: 0 },
        dark: { fighting: 0.5, psychic: 2, ghost: 2, dark: 0.5, fairy: 0.5 },
        steel: { fire: 0.5, water: 0.5, electric: 0.5, ice: 2, rock: 2, steel: 0.5, fairy: 2 },
        fairy: { fire: 0.5, fighting: 2, poison: 0.5, dragon: 2, dark: 2, steel: 0.5 }
    };

    function effectiveness(moveType, defTypes) {
        if (!moveType) return 1; // typeless (Struggle, confusion)
        const row = TYPE_CHART[moveType] || {};
        return (defTypes || []).reduce((m, t) => m * (row[t] != null ? row[t] : 1), 1);
    }

    // ------------------------------------------------------------------ areas (in story order)
    // pool: [species id, rarity]. levels: wild level range (also capped near your lead's level)
    const RARITY = { c: { weight: 60, label: 'Common' }, u: { weight: 28, label: 'Uncommon' }, r: { weight: 8, label: 'Rare' } };
    const AREAS = {
        meadow: { chapter: 0, levels: [2, 5], pool: [[16, 'c'], [19, 'c'], [10, 'c'], [13, 'c'], [21, 'u'], [29, 'u'], [32, 'u'], [39, 'r'], [133, 'r']] },
        forest: { chapter: 1, levels: [5, 9], pool: [[10, 'c'], [13, 'c'], [11, 'c'], [14, 'c'], [43, 'u'], [69, 'u'], [46, 'u'], [48, 'u'], [25, 'r'], [1, 'r'], [123, 'r']] },
        coast: { chapter: 2, levels: [9, 14], pool: [[72, 'c'], [129, 'c'], [98, 'c'], [116, 'c'], [54, 'u'], [79, 'u'], [120, 'u'], [90, 'u'], [86, 'u'], [7, 'r'], [131, 'r']] },
        canyon: { chapter: 3, levels: [13, 18], pool: [[27, 'c'], [50, 'c'], [74, 'c'], [23, 'c'], [104, 'u'], [111, 'u'], [37, 'u'], [58, 'u'], [77, 'u'], [4, 'r'], [95, 'r']] },
        marsh: { chapter: 4, levels: [17, 22], pool: [[88, 'c'], [109, 'c'], [60, 'c'], [23, 'c'], [48, 'u'], [100, 'u'], [81, 'u'], [114, 'u'], [54, 'u'], [125, 'r'], [147, 'r']] },
        snow: { chapter: 5, levels: [21, 26], pool: [[86, 'c'], [90, 'c'], [66, 'c'], [74, 'c'], [87, 'u'], [124, 'u'], [35, 'u'], [143, 'r'], [131, 'r']] },
        night: { chapter: 6, levels: [25, 31], pool: [[41, 'c'], [92, 'c'], [52, 'c'], [96, 'c'], [63, 'u'], [39, 'u'], [35, 'u'], [93, 'u'], [133, 'r'], [132, 'r']] },
        cave: { chapter: 7, levels: [30, 37], pool: [[41, 'c'], [42, 'c'], [74, 'c'], [66, 'c'], [75, 'u'], [95, 'u'], [67, 'u'], [140, 'r'], [138, 'r'], [147, 'r'], [148, 'r']] }
    };
    const AREA_ORDER = ['meadow', 'forest', 'coast', 'canyon', 'marsh', 'snow', 'night', 'cave'];

    // ------------------------------------------------------------------ people
    const SPRITE = n => `https://play.pokemonshowdown.com/sprites/trainers/${n}.png`;
    // opaque bounds measured from the 80x80 sprites (the host has no CORS headers)
    const SPRITE_BOUNDS = {
        red: { x0: 22, y0: 8, x1: 58, y1: 76 },
        acetrainerf: { x0: 15, y0: 8, x1: 64, y1: 79 },
        youngster: { x0: 21, y0: 23, x1: 60, y1: 78 },
        lass: { x0: 18, y0: 8, x1: 60, y1: 78 },
        birdkeeper: { x0: 13, y0: 8, x1: 69, y1: 76 },
        blackbelt: { x0: 14, y0: 9, x1: 65, y1: 78 },
        acetrainer: { x0: 25, y0: 2, x1: 53, y1: 79 },
        pokemonranger: { x0: 13, y0: 6, x1: 67, y1: 78 },
        fisherman: { x0: 20, y0: 14, x1: 60, y1: 78 },
        hiker: { x0: 12, y0: 4, x1: 68, y1: 78 },
        scientist: { x0: 23, y0: 5, x1: 56, y1: 79 },
        veteran: { x0: 19, y0: 2, x1: 59, y1: 79 },
        psychic: { x0: 19, y0: 6, x1: 60, y1: 78 }
    };

    // Playable characters (pick one at the start)
    const CHARACTERS = [
        { sprite: 'red', name: 'Ash', title: 'Classic Cap', bio: 'Never backs down from a challenge and always believes in their partner.' },
        { sprite: 'acetrainerf', name: 'Rin', title: 'Ace Trainer', bio: 'A calm strategist who studies every battle twice.' },
        { sprite: 'youngster', name: 'Leo', title: 'Youngster', bio: 'Full of energy and ready to battle anyone, anytime.' },
        { sprite: 'lass', name: 'Mia', title: 'Lass', bio: 'Cheerful and curious, she wants to befriend every Pokemon.' },
        { sprite: 'birdkeeper', name: 'Sora', title: 'Bird Keeper', bio: 'Dreams of soaring over every region with Flying-types.' },
        { sprite: 'blackbelt', name: 'Kenji', title: 'Black Belt', bio: 'Trains body and spirit side by side with Pokemon.' }
    ];

    // Starter choices. The rival always picks the one with the type advantage.
    const STARTERS = [
        { id: 1, blurb: 'A steady Grass/Poison partner that grows into a powerhouse.' },
        { id: 4, blurb: 'A fiery Fire-type whose tail flame shows its feelings.' },
        { id: 7, blurb: 'A tough Water-type that hides in its shell when danger comes.' },
        { id: 25, blurb: 'An Electric-type that stores electricity in its cheeks.' }
    ];
    const RIVAL_STARTER = { 1: [4, 5, 6], 4: [7, 8, 9], 7: [1, 2, 3], 25: [133, 134] };
    // Rival's starter evolves at the same levels it would in the games (Eevee uses a Water Stone)
    function rivalSpecies(playerStarter, level) {
        const line = RIVAL_STARTER[playerStarter] || RIVAL_STARTER[25];
        if (line[0] === 133) return level >= 18 ? 134 : 133;
        return level >= 36 ? line[2] : level >= 16 ? line[1] : line[0];
    }

    // How each Pokemon "speaks" in dialogue (anime style)
    const CRIES = {
        1: 'Bulba!', 2: 'Ivy-saur!', 3: 'Venu-saur!', 4: 'Char!', 5: 'Char-meleon!', 6: 'ROOOAR!',
        7: 'Squirtle squirt!', 8: 'War-tortle!', 9: 'Blast-oise!', 25: 'Pika pika!', 26: 'Rai-chu!',
        133: 'Vee!', 134: 'Vaporeon!'
    };
    function cry(id, name) {
        if (CRIES[id]) return CRIES[id];
        const m = name.match(/^[^aeiouy]*[aeiouy]+[^aeiouy]?/i);
        const part = m ? m[0] : name;
        return `${part}! ${part}-${name.slice(part.length).toLowerCase() || part.toLowerCase()}!`;
    }

    const PEOPLE = {
        OAK: { name: 'PROF. OAK' },
        KAI: { name: 'KAI', sprite: 'acetrainer' },
        HAZEL: { name: 'RANGER HAZEL', sprite: 'pokemonranger' },
        ODE: { name: 'FISHER ODE', sprite: 'fisherman' },
        BRAM: { name: 'HIKER BRAM', sprite: 'hiker' },
        ROOK: { name: 'GRUNT ROOK', sprite: 'scientist' },
        VEX: { name: 'ADMIN VEX', sprite: 'veteran' },
        NYX: { name: 'LEADER NYX', sprite: 'psychic' },
        SYS: { name: '' }
    };

    // ------------------------------------------------------------------ story
    // Speakers: PLAYER (you), PARTNER (your starter), or a PEOPLE key.
    // Text tokens: {name} you, {partner} your starter, {cry} its cry, {rivalmon} Kai's starter.
    // ['CHOICE', prompt, [[option, [reply lines]], ...]] lets you answer.
    // ['MOMENT'] plays a partner line that depends on which starter you chose.
    // Boss team entries: [species, level] or ['RIVAL', level] (Kai's starter line).
    const STORY = [
        {
            area: 'meadow', title: 'The Silent Lights', npc: 'OAK',
            intro: [
                ['OAK', 'Ah, {name}! Right on time. Last night, strange violet lights flickered over every region.'],
                ['OAK', 'Since then, Pokemon everywhere have grown restless... even a little afraid.'],
                ['PLAYER', 'Is that why the Pidgey were acting so strange this morning?'],
                ['OAK', 'Exactly. I need a trainer with a steady heart to find out why. And {partner} already trusts you.'],
                ['MOMENT'],
                ['OAK', 'Start here in the meadow. Win a couple of battles together and catch a new friend. Then we will talk.'],
                ['PLAYER', 'Leave it to us, Professor! Come on, {partner}!']
            ],
            moments: {
                1: '{cry} ({partner} sniffs the wildflowers, the bulb on its back swaying happily.)',
                4: "{cry} ({partner}'s tail flame flickers brightly in the breeze.)",
                7: '{cry} ({partner} squints at the bright sun, then splashes in a puddle.)',
                25: "{cry} ({partner}'s red cheeks crackle with excitement!)"
            },
            objectives: [
                { type: 'win', count: 2, label: 'Win 2 battles' },
                { type: 'catch', count: 1, label: 'Catch a Pokemon' }
            ],
            boss: {
                kind: 'trainer', who: 'KAI', team: [['RIVAL', 5]], money: 300, iv: 0, smart: 0.3,
                intro: [
                    ['KAI', "So you're the rookie the Professor picked? I'm Kai. I've been chasing those lights for a week!"],
                    ['CHOICE', 'Kai sizes you up.', [
                        ["Let's battle!", [['KAI', 'Ha! I like your guts.']]],
                        ['Want to team up?', [['KAI', 'Team up? Beat me first, then we will talk.']]]
                    ]],
                    ['KAI', 'My {rivalmon} has the type advantage, you know. Go easy? Not a chance!']
                ],
                win: [
                    ['KAI', 'Hah... not bad for a rookie. {rivalmon}, you did great.'],
                    ['PLAYER', '{partner} and I had to give it everything we had!'],
                    ['PARTNER', '{cry} ({partner} pants, then grins proudly.)'],
                    ['KAI', 'I found this lens in the grass. It hums whenever those lights are near. Take it.'],
                    ['SYS', 'You received the PRISM LENS!'],
                    ['KAI', 'Rangers say the lights are brightest in Whispering Woods. Race you there!']
                ],
                lose: [['KAI', 'Come back when you are stronger. The lights will not wait forever!']]
            },
            reward: { item: 'PRISM LENS' }
        },
        {
            area: 'forest', title: 'Whispers in the Woods', npc: 'HAZEL',
            intro: [
                ['HAZEL', 'Hold it, trainer! The forest Pokemon are fleeing toward the meadow.'],
                ['PLAYER', 'Fleeing? From what?'],
                ['HAZEL', 'Something deep in the trees is glowing violet, and it is driving the Bug Pokemon into a frenzy.'],
                ['MOMENT'],
                ['HAZEL', 'Your Prism Lens can pick up the trail. SEARCH the undergrowth for glowing traces.'],
                ['PLAYER', 'Got it. Stay close, {partner}.']
            ],
            moments: {
                1: '{cry} ({partner} looks right at home among the trees.)',
                4: '{cry} ({partner} holds its tail flame close, careful not to singe the leaves.)',
                7: '{cry} ({partner} catches a raindrop falling from the canopy.)',
                25: '{cry} ({partner} twitches its ears at every buzzing sound.)'
            },
            objectives: [
                { type: 'search', count: 2, label: 'Find glowing traces', clues: ['A trail of glittering dust leads deeper into the trees.', 'A broken branch still pulses with a faint violet light.'] },
                { type: 'win', count: 3, label: 'Win 3 battles' }
            ],
            boss: {
                kind: 'guardian', team: [[12, 9]], title: 'FRENZIED BUTTERFREE', iv: 0, smart: 0.3,
                intro: [
                    ['SYS', 'The Prism Lens shrieks! A huge Butterfree swoops down, its wings glowing violet!'],
                    ['PLAYER', "It's not angry... it's in pain. {partner}, let's calm it down!"]
                ],
                win: [
                    ['SYS', "The violet glow fades from Butterfree's wings. It flutters away, calm again."],
                    ['HAZEL', 'You did it! And look where it fell... a real Prism Shard.'],
                    ['PARTNER', '{cry} ({partner} nudges the glittering shard toward you.)'],
                    ['SYS', 'You received PRISM SHARD 1/7!'],
                    ['HAZEL', 'I saw people in dark coats with strange machines heading for the coast. Be careful.']
                ],
                lose: [['SYS', 'Butterfree drove you back. Heal up and try again!']]
            },
            reward: { shard: 1 }
        },
        {
            area: 'coast', title: 'Tides of Eclipse', npc: 'ODE',
            intro: [
                ['ODE', "Thirty years I've fished this coast, and I've never seen the tide pull back like this."],
                ['ODE', 'Folks in black coats set up a machine on the rocks. Since then the Water Pokemon have gone wild.'],
                ['MOMENT'],
                ['PLAYER', 'Black coats... the same people the ranger saw.'],
                ['ODE', "Toughen up out there, and make friends with a Water-type. You'll need one."]
            ],
            moments: {
                1: '{cry} ({partner} stretches out in the warm sand, soaking up the sun.)',
                4: '{cry} ({partner} keeps a careful distance from the crashing waves.)',
                7: '{cry} ({partner} dives straight into the surf, overjoyed!)',
                25: '{cry} ({partner} eyes the water nervously and hops onto your shoulder.)'
            },
            objectives: [
                { type: 'win', count: 4, label: 'Win 4 battles' },
                { type: 'catch', count: 1, types: ['water'], label: 'Catch a Water-type' }
            ],
            boss: {
                kind: 'trainer', who: 'ROOK', team: [[72, 13], [98, 14]], money: 600, iv: 12, smart: 0.6,
                intro: [
                    ['ROOK', 'Hey! This beach is closed by order of Team Eclipse.'],
                    ['PLAYER', "You're the ones hurting the Pokemon here!"],
                    ['ROOK', 'We are collecting the light of the Prism. Every shard makes our leader stronger. Now scram!']
                ],
                win: [
                    ['ROOK', 'No way... beaten by a kid?'],
                    ['ROOK', "Whatever. Admin Vex is already digging in Sunset Canyon. You're too late!"],
                    ['SYS', 'Rook dropped something. You received PRISM SHARD 2/7!'],
                    ['PLAYER', 'Team Eclipse... we have to stop them, {partner}.'],
                    ['PARTNER', '{cry}']
                ],
                lose: [['ROOK', 'Ha! Team Eclipse always wins. Get lost!']]
            },
            reward: { shard: 2 }
        },
        {
            area: 'canyon', title: 'Echoes of the Ancients', npc: 'BRAM',
            intro: [
                ['BRAM', 'Ho there! These ruins are older than any map. The carvings speak of a Prism that kept the regions in balance.'],
                ['BRAM', 'Team Eclipse has been prying the walls apart. Read the glyphs before they are gone!'],
                ['MOMENT'],
                ['PLAYER', 'A Prism that keeps the balance... and they are breaking it apart.']
            ],
            moments: {
                1: '{cry} ({partner} wilts a little in the dry heat. You share your water.)',
                4: '{cry} ({partner} loves the heat, its flame burning tall and bright!)',
                7: '{cry} ({partner} ducks into its shell to escape the scorching sun.)',
                25: '{cry} ({partner} traces the old carvings with a curious paw.)'
            },
            objectives: [
                { type: 'search', count: 3, label: 'Read the ruin glyphs', clues: ['A glyph shows seven lights circling a great crystal.', 'A glyph shows a shadow swallowing the moon.', 'A glyph shows a trainer and a Pokemon holding the crystal together.'] },
                { type: 'win', count: 4, label: 'Win 4 battles' }
            ],
            boss: {
                kind: 'trainer', who: 'KAI', team: [[17, 16], [56, 15], ['RIVAL', 17]], money: 900, iv: 10, smart: 0.55,
                intro: [
                    ['KAI', 'You read the glyphs too? Then you know. Seven shards, one Prism.'],
                    ['CHOICE', 'Kai: "Why do you keep pushing forward?"', [
                        ['To protect the Pokemon.', [['KAI', 'Heh. Spoken like a real trainer.']]],
                        ['To get stronger with {partner}.', [['KAI', 'Then show me how strong you two have become!']]]
                    ]],
                    ['KAI', "I'm not letting Team Eclipse get them first... and I'm not holding back against you either!"]
                ],
                win: [
                    ['KAI', "...You've gotten really strong. You and {partner} move like one."],
                    ['PLAYER', 'Your {rivalmon} too. You trained hard.'],
                    ['KAI', 'Okay. Truce. Take the shard I found.'],
                    ['SYS', 'You received PRISM SHARD 3/7!'],
                    ['KAI', 'Vex headed into Misty Marsh with some kind of storm machine. Let us stop them, together.']
                ],
                lose: [['KAI', 'Not yet! Train harder and come back.']]
            },
            reward: { shard: 3 }
        },
        {
            area: 'marsh', title: 'Storm Signal', npc: 'KAI',
            intro: [
                ['KAI', "This rain hasn't stopped in days. The storm machine must be hidden in the reeds."],
                ['MOMENT'],
                ['PLAYER', 'The wild Pokemon look exhausted from all this thunder.'],
                ['KAI', 'Then we end it fast. Stay sharp!']
            ],
            moments: {
                1: '{cry} ({partner} perks up in the rain, its leaves glistening.)',
                4: '{cry} ({partner} shivers as raindrops hiss against its flame. You shield it with your jacket.)',
                7: '{cry} ({partner} splashes happily through every puddle.)',
                25: "{cry} ({partner}'s cheeks spark each time lightning flashes.)"
            },
            objectives: [
                { type: 'win', count: 5, label: 'Win 5 battles' },
                { type: 'catch', count: 1, label: 'Catch a Pokemon' }
            ],
            boss: {
                kind: 'trainer', who: 'VEX', team: [[88, 20], [109, 20], [81, 21], [24, 22]], money: 1400, iv: 18, smart: 0.75,
                intro: [
                    ['VEX', 'So you are the pest who keeps beating my grunts.'],
                    ['VEX', 'This storm feeds the shards to our leader, Nyx. One child will not change that.'],
                    ['PLAYER', "I'm not alone. {partner}, let's go!"]
                ],
                win: [
                    ['VEX', 'Impossible! My storm engine...!'],
                    ['SYS', 'The machine sputters and dies. For the first time in days, the clouds break.'],
                    ['VEX', 'Enjoy your little victory. Nyx is on Frostpeak, waking something ancient.'],
                    ['SYS', 'You received PRISM SHARD 4/7!']
                ],
                lose: [['VEX', 'Run home, child. The storm is only getting started.']]
            },
            reward: { shard: 4 }
        },
        {
            area: 'snow', title: 'The Frozen Song', npc: 'HAZEL',
            intro: [
                ['HAZEL', 'You made it up the mountain! Listen... the ice is singing.'],
                ['HAZEL', 'Team Eclipse woke an ancient guardian under the snow. It is trapped in the same frenzy as that Butterfree.'],
                ['MOMENT'],
                ['HAZEL', 'Find where the song is strongest. SEARCH near the frozen pines.']
            ],
            moments: {
                1: '{cry} ({partner} huddles against you to stay warm.)',
                4: '{cry} ({partner} glows a little brighter so everyone can warm their hands.)',
                7: '{cry} ({partner} slides across the ice on its shell!)',
                25: '{cry} ({partner} burrows into your scarf, only its ears poking out.)'
            },
            objectives: [
                { type: 'search', count: 2, label: 'Trace the frozen song', clues: ['The ice hums louder near the tallest pine.', 'Violet light shines up through a crack in the frozen lake.'] },
                { type: 'win', count: 5, label: 'Win 5 battles' }
            ],
            boss: {
                kind: 'guardian', team: [[131, 28]], title: 'ANCIENT LAPRAS', iv: 31, smart: 0.85,
                intro: [
                    ['SYS', 'The ice cracks open! An ancient Lapras rises from the lake, glowing violet!'],
                    ['PLAYER', "Its song sounds so sad... We'll set you free!"]
                ],
                win: [
                    ['SYS', 'Lapras lets out a gentle song. The violet light drains away.'],
                    ['HAZEL', 'It is thanking you. And look... a shard was frozen inside the ice.'],
                    ['SYS', 'You received PRISM SHARD 5/7!'],
                    ['HAZEL', 'Nyx means to finish this under the full moon on the plains. Hurry!']
                ],
                lose: [['SYS', 'The ancient Lapras is too strong for now. Warm up and try again!']]
            },
            reward: { shard: 5 }
        },
        {
            area: 'night', title: 'Night of the Eclipse', npc: 'KAI',
            intro: [
                ['KAI', 'There! Under the moon, the shards are glowing on their own.'],
                ['KAI', 'Ghost Pokemon are drawn to the light. Clear a path and I will hold off the grunts.'],
                ['PLAYER', 'Kai... thanks. For everything.'],
                ['KAI', "Don't get sappy on me. We're not done yet!"],
                ['MOMENT']
            ],
            moments: {
                1: '{cry} ({partner} curls up next to you under the stars.)',
                4: "{cry} ({partner}'s flame is the brightest light on the dark plains.)",
                7: '{cry} ({partner} gazes at the moon reflected in a pond.)',
                25: '{cry} ({partner} climbs onto your shoulder and nuzzles your cheek.)'
            },
            objectives: [
                { type: 'win', count: 6, label: 'Win 6 battles' },
                { type: 'catch', count: 1, types: ['ghost', 'psychic', 'poison', 'normal', 'fairy'], label: 'Catch a night Pokemon' }
            ],
            boss: {
                kind: 'trainer', who: 'VEX', team: [[42, 29], [93, 30], [97, 30], [110, 31], [24, 30]], money: 2000, iv: 22, smart: 0.85,
                intro: [
                    ['VEX', 'You again! Then you will be the first to witness the Eclipse.'],
                    ['PLAYER', 'Not tonight, Vex!']
                ],
                win: [
                    ['VEX', 'Gah... Nyx! Nyx, they are coming!'],
                    ['SYS', 'You received PRISM SHARD 6/7!'],
                    ['KAI', "Vex ran into the Crystal Cavern. That's where the Prism's heart must be."]
                ],
                lose: [['VEX', 'The moon belongs to Team Eclipse!']]
            },
            reward: { shard: 6 }
        },
        {
            area: 'cave', title: 'Heart of the Prism', npc: 'OAK',
            intro: [
                ['OAK', 'Can you hear me, {name}? The readings from the cavern are off the charts!'],
                ['OAK', "The Prism's heart is down there. If Nyx joins the shards to it, every region will fall into endless night."],
                ['PLAYER', 'We can do this, Professor. {partner} and I have come too far to stop now.'],
                ['MOMENT'],
                ['OAK', 'Then go. I am counting on you... both of you.']
            ],
            moments: {
                1: "{cry} ({partner}'s bulb glows softly, lighting the way.)",
                4: "{cry} ({partner}'s flame burns fierce and steady.)",
                7: '{cry} ({partner} stands firm, ready to face anything.)',
                25: '{cry} ({partner} crackles with determination!)'
            },
            objectives: [
                { type: 'search', count: 3, label: 'Locate the Prism core', clues: ['The crystals here pulse in time, like a heartbeat.', 'A tunnel of violet light opens deeper in the cave.', 'You can feel the core humming just ahead.'] },
                { type: 'win', count: 5, label: 'Win 5 battles' }
            ],
            boss: {
                kind: 'trainer', who: 'NYX', team: [[42, 34], [24, 34], [97, 35], [94, 36], [148, 37]], money: 5000, iv: 20, smart: 0.9,
                intro: [
                    ['NYX', 'So you are the trainer who gathered my shards for me. How thoughtful.'],
                    ['NYX', 'With the Prism I will silence this noisy world. Let your Pokemon fall silent first!'],
                    ['CHOICE', 'Nyx raises the final shard.', [
                        ['Pokemon are not tools!', [['NYX', 'Brave words. Let us see if they survive the dark.']]],
                        ['Give back the shards!', [['NYX', 'Take them from me... if you can.']]]
                    ]]
                ],
                win: [
                    ['NYX', '...Your Pokemon fought for you, not because you commanded them. I never understood that.'],
                    ['SYS', 'You received PRISM SHARD 7/7!'],
                    ['SYS', 'The seven shards rise and join the Prism core. Warm light floods the cavern.'],
                    ['PARTNER', '{cry} ({partner} leaps into your arms!)'],
                    ['PLAYER', 'We did it, {partner}... we really did it!'],
                    ['OAK', 'Every region is calm again. I am so proud of you, Champion of the Prism!'],
                    ['KAI', "Don't think this means you're done. There are still rare Pokemon out there. Let's keep exploring!"]
                ],
                lose: [['NYX', 'Silence suits you. Come back when you have something to prove.']]
            },
            reward: { shard: 7 }
        }
    ];

    // Little scenes between you and your partner (anime style)
    const BOND = {
        firstWin: [['PARTNER', '{cry} ({partner} looks back at you, beaming.)'], ['PLAYER', "That's our first win, {partner}! Many more to come!"]],
        firstCatch: [['PLAYER', 'We caught one! Welcome to the team!'], ['PARTNER', '{cry} ({partner} greets its new teammate.)']],
        level10: [['PLAYER', "{partner}, you're getting stronger every day."], ['PARTNER', '{cry} ({partner} flexes proudly.)']],
        level20: [['PARTNER', '{cry} ({partner} stares at the horizon, eager for the next challenge.)'], ['PLAYER', 'Ready for anything, right?']],
        level30: [['PLAYER', 'Remember when we first met? Look how far we have come.'], ['PARTNER', '{cry} ({partner} leans against you happily.)']],
        evolved: [['PLAYER', '{partner}... you look amazing! Still the same partner, though.'], ['PARTNER', '{cry}']],
        fainted: [['PLAYER', '{partner}! Are you okay? You were so brave...'], ['PARTNER', '{cry}... ({partner} smiles weakly. A rest will do it good.)']]
    };

    // ------------------------------------------------------------------ items (prices follow the main series)
    const ITEMS = {
        pokeballs: { name: 'Poke Ball', price: 200, desc: 'Catches wild Pokemon', ball: 1, chapter: 0, pocket: 'balls' },
        greatballs: { name: 'Great Ball', price: 600, desc: 'Higher catch rate (x1.5)', ball: 1.5, chapter: 2, pocket: 'balls' },
        ultraballs: { name: 'Ultra Ball', price: 800, desc: 'High catch rate (x2)', ball: 2, chapter: 4, pocket: 'balls' },
        potions: { name: 'Potion', price: 200, desc: 'Restores 20 HP', heal: 20, chapter: 0, pocket: 'meds' },
        superpotions: { name: 'Super Potion', price: 700, desc: 'Restores 60 HP', heal: 60, chapter: 2, pocket: 'meds' },
        hyperpotions: { name: 'Hyper Potion', price: 1500, desc: 'Restores 120 HP', heal: 120, chapter: 4, pocket: 'meds' },
        fullheals: { name: 'Full Heal', price: 400, desc: 'Cures any status condition', cure: true, chapter: 1, pocket: 'meds' },
        revives: { name: 'Revive', price: 2000, desc: 'Revives a fainted Pokemon to half HP', revive: true, chapter: 3, pocket: 'meds' },
        'fire-stone': { name: 'Fire Stone', price: 3000, desc: 'Evolves certain Pokemon', stone: true, chapter: 3, pocket: 'stones' },
        'water-stone': { name: 'Water Stone', price: 3000, desc: 'Evolves certain Pokemon', stone: true, chapter: 3, pocket: 'stones' },
        'thunder-stone': { name: 'Thunder Stone', price: 3000, desc: 'Evolves certain Pokemon', stone: true, chapter: 3, pocket: 'stones' },
        'leaf-stone': { name: 'Leaf Stone', price: 3000, desc: 'Evolves certain Pokemon', stone: true, chapter: 3, pocket: 'stones' },
        'moon-stone': { name: 'Moon Stone', price: 3000, desc: 'Evolves certain Pokemon', stone: true, chapter: 3, pocket: 'stones' }
    };

    // ------------------------------------------------------------------ area flavour
    const FLAVOR = {
        meadow: ['Wildflowers sway in the warm breeze.', 'A Pidgey lands nearby, then flutters off.', 'You hear the distant hum of the strange lights.'],
        forest: ['Sunlight filters through the leaves.', 'Something rustles high in the branches.', 'A faint violet glimmer fades between the trees.'],
        coast: ['Waves crash against the rocks.', 'The tide is strangely low today.', 'Seagulls cry overhead.'],
        canyon: ['Hot wind whistles through the canyon walls.', 'Ancient carvings line the cliffs.', 'A tumbleweed rolls past.'],
        marsh: ['Thunder rumbles across the marsh.', 'Rain drums on the reeds.', 'Strange machinery beeps somewhere in the fog.'],
        snow: ['Snow crunches under your feet.', 'Your breath fogs in the cold air.', 'The ice seems to hum softly.'],
        night: ['Stars glitter overhead.', 'Fireflies drift across the plains.', 'The moon seems unusually bright.'],
        cave: ['Crystals pulse with soft light.', 'Water drips somewhere in the dark.', 'The cave walls hum with energy.']
    };

    return {
        TYPE_CHART, effectiveness, RARITY, AREAS, AREA_ORDER, SPRITE, SPRITE_BOUNDS, CHARACTERS, STARTERS,
        RIVAL_STARTER, rivalSpecies, cry, PEOPLE, STORY, BOND, ITEMS, FLAVOR
    };
})();
