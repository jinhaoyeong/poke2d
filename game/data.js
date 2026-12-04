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
        cave: { chapter: 7, levels: [30, 37], pool: [[41, 'c'], [42, 'c'], [74, 'c'], [66, 'c'], [75, 'u'], [95, 'u'], [67, 'u'], [140, 'r'], [138, 'r'], [147, 'r'], [148, 'r']] },
        hollow: { chapter: 8, levels: [35, 42], pool: [[262, 'c'], [510, 'c'], [229, 'c'], [552, 'c'], [215, 'u'], [302, 'u'], [624, 'u'], [42, 'u'], [359, 'r'], [571, 'r']] }
    };
    const AREA_ORDER = ['meadow', 'forest', 'coast', 'canyon', 'marsh', 'snow', 'night', 'cave', 'hollow'];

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
        psychic: { x0: 19, y0: 6, x1: 60, y1: 78 },
        scientistf: { x0: 19, y0: 6, x1: 57, y1: 79 },
        aromalady: { x0: 15, y0: 7, x1: 62, y1: 78 },
        picnicker: { x0: 22, y0: 25, x1: 56, y1: 78 },
        pokefanf: { x0: 20, y0: 12, x1: 59, y1: 79 },
        teacher: { x0: 16, y0: 5, x1: 54, y1: 74 },
        supernerd: { x0: 9, y0: 17, x1: 66, y1: 72 },
        rocketgrunt: { x0: 17, y0: 9, x1: 58, y1: 73 },
        rocketgruntf: { x0: 18, y0: 9, x1: 67, y1: 75 },
        ariana: { x0: 13, y0: 1, x1: 58, y1: 79 },
        giovanni: { x0: 22, y0: 0, x1: 60, y1: 79 },
        // people inside buildings
        nurse: { x0: 22, y0: 8, x1: 56, y1: 78 },
        oak: { x0: 24, y0: 6, x1: 56, y1: 78 },
        'clerk-boss': { x0: 16, y0: 3, x1: 63, y1: 78 },
        gentleman: { x0: 21, y0: 6, x1: 57, y1: 79 },
        lady: { x0: 13, y0: 8, x1: 66, y1: 78 },
        madame: { x0: 28, y0: 11, x1: 53, y1: 79 },
        sailor: { x0: 20, y0: 6, x1: 58, y1: 78 },
        skier: { x0: 5, y0: 12, x1: 78, y1: 78 },
        beauty: { x0: 20, y0: 4, x1: 62, y1: 77 },
        pokemonrangerf: { x0: 17, y0: 10, x1: 62, y1: 78 }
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
        QUINN: { name: 'AIDE QUINN', sprite: 'scientistf' },
        JUN: { name: 'BLACK BELT JUN', sprite: 'blackbelt' },
        GRUNT: { name: 'ROCKET GRUNT', sprite: 'rocketgrunt' },
        GRUNTF: { name: 'ROCKET GRUNT', sprite: 'rocketgruntf' },
        SABLE: { name: 'EXECUTIVE SABLE', sprite: 'ariana' },
        GIOVANNI: { name: 'GIOVANNI', sprite: 'giovanni' },
        NURSE: { name: 'NURSE' },
        SYS: { name: '' }
    };

    // ------------------------------------------------------------------ story
    // Speakers: PLAYER (you), PARTNER (your starter), or a PEOPLE key.
    // Text tokens: {name} you, {partner} your starter, {cry} its cry, {rivalmon} Kai's starter,
    // {guardian} this chapter's frenzied guardian, {wild}/{wild2} common wild Pokemon where you are
    // (each save has its own), {lead} your lead Pokemon.
    // ['CHOICE', prompt, [[option, [reply lines]], ...]] lets you answer.
    // ['MOMENT'] plays a partner line that depends on which starter you chose.
    // goal: what the chapter is about (journal). ready: scene once every objective is done.
    // recap: the journal's summary after the chapter. Boss teams: each save picks one of
    // `teams` (trainers) or `options` (guardians); entries are [species, level] or ['RIVAL', level].
    const STORY = [
        {
            area: 'meadow', title: 'The Silent Lights', npc: 'OAK',
            goal: 'Seven violet lights fell over the Prism Region and the Pokemon are frightened. Professor Oak wants you to prove yourself in Sunny Meadow.',
            intro: [
                ['OAK', 'Ah, {name}! Right on time. Did you see the sky last night?'],
                ['PLAYER', 'The violet lights? The whole town was outside watching them!'],
                ['OAK', 'Seven of them, falling like stars across the Prism Region. Since then, the Pokemon have been... uneasy.'],
                ['OAK', "The {wild} won't come out of the tall grass, and the {wild2} keep pacing in circles. Something has them spooked."],
                ['MOMENT'],
                ['CHOICE', 'Professor Oak looks at you and {partner}.', [
                    ["We'll find out what's going on!", [['OAK', "Ha! That's the spirit. And {partner} clearly agrees."]]],
                    ['Is it dangerous?', [['OAK', "Perhaps. That's exactly why you'll have a partner by your side."]]]
                ]],
                ['OAK', 'Start here in Sunny Meadow. Win a couple of battles and catch a new friend. A trainer learns by doing!'],
                ['OAK', "Oh, and my aide Quinn is out in the meadow testing new trainers. Pass her Pokemon quiz and she'll share some supplies!"],
                ['PLAYER', "Let's go, {partner}!"]
            ],
            moments: {
                1: '{cry} ({partner} sniffs the wildflowers, the bulb on its back swaying happily.)',
                4: "{cry} ({partner}'s tail flame flickers brightly in the breeze.)",
                7: '{cry} ({partner} squints at the bright sun, then splashes in a puddle.)',
                25: "{cry} ({partner}'s red cheeks crackle with excitement!)"
            },
            objectives: [
                { type: 'win', count: 3, label: 'Win 3 battles' },
                { type: 'catch', count: 1, label: 'Catch a Pokemon' },
                { type: 'quiz', count: 1, label: "Pass Aide Quinn's quiz" }
            ],
            ready: [
                ['SYS', 'The grass rustles behind you. Someone has been watching your battles...'],
                ['PARTNER', '{cry} ({partner} spins around, ready for a challenge.)']
            ],
            boss: {
                kind: 'trainer', who: 'KAI', money: 300, iv: 0, smart: 0.3,
                teams: [[['RIVAL', 5]]],
                intro: [
                    ['KAI', "Not bad, rookie. I'm Kai. I've been chasing those lights all week while you were sleeping in."],
                    ['KAI', 'The Professor gave you a Pokemon too, huh? Then you know what happens next.'],
                    ['CHOICE', 'Kai grins and reaches for a Poke Ball.', [
                        ["Let's battle!", [['KAI', 'Ha! No hesitation. I like that.']]],
                        ["Can't we work together?", [['KAI', 'Work together? Beat me first. Then maybe.']]]
                    ]],
                    ['KAI', "My {rivalmon} has the type advantage. Don't cry when it's over!"]
                ],
                win: [
                    ['KAI', 'Wait, what? We lost to a rookie?! ...{rivalmon}, you did your best.'],
                    ['PLAYER', '{partner} and I gave it everything we had!'],
                    ['PARTNER', '{cry} ({partner} puffs out its chest proudly.)'],
                    ['KAI', "Fine. You earned this. I found it where the first light fell. It hums whenever the lights are close."],
                    ['SYS', 'You received the PRISM LENS!'],
                    ['KAI', 'Ranger Hazel says the lights are brightest in Whispering Woods. Last one there is a Slowpoke!']
                ],
                lose: [['KAI', "Told you! Train up and come find me, rookie. The lights won't wait."]]
            },
            reward: { item: 'PRISM LENS' },
            recap: 'You and {partner} beat your new rival Kai in Sunny Meadow and received the Prism Lens, which hums whenever the violet lights are near.'
        },
        {
            area: 'forest', title: 'Whispers in the Woods', npc: 'HAZEL',
            goal: 'Ranger Hazel says something glowing violet is terrifying the Bug Pokemon of Whispering Woods. Follow the trail with your Prism Lens.',
            intro: [
                ['HAZEL', "Hold it, trainer! Turn back. The woods aren't safe today."],
                ['PLAYER', "We're following the violet lights. This lens hums whenever they're close."],
                ['HAZEL', 'A Prism Lens? Then the old stories are true...'],
                ['HAZEL', 'Something deep in the trees is glowing violet. Every Bug Pokemon near it has gone wild with fear.'],
                ['MOMENT'],
                ['HAZEL', "If you're set on helping, SEARCH the undergrowth. Your lens can pick up the glowing trail."],
                ['HAZEL', 'And if you find a Pokemon stuck or hurt out there, help it. A scared Pokemon never forgets a kind hand.'],
                ['PLAYER', "Stay close, {partner}. We'll find it."]
            ],
            moments: {
                1: '{cry} ({partner} looks right at home among the trees.)',
                4: '{cry} ({partner} holds its tail flame close, careful not to singe the leaves.)',
                7: '{cry} ({partner} catches a raindrop falling from the canopy.)',
                25: '{cry} ({partner} twitches its ears at every buzzing sound.)'
            },
            objectives: [
                { type: 'search', count: 2, label: 'Find glowing traces', clues: ['A trail of glittering violet dust leads deeper into the trees.', 'A broken branch still pulses with violet light. Something big passed through here.'] },
                { type: 'rescue', count: 1, label: 'Rescue a frightened Pokemon' },
                { type: 'win', count: 3, label: 'Win 3 battles' }
            ],
            ready: [
                ['SYS', 'The Prism Lens starts to shriek! Something huge is thrashing through the trees nearby...'],
                ['HAZEL', "That's the source! Careful, {name}. Whatever it is, it's terrified."]
            ],
            boss: {
                kind: 'guardian', title: 'FRENZIED', iv: 0, smart: 0.3,
                options: [[12, 9], [15, 9], [47, 10]],
                intro: [
                    ['SYS', 'A huge {guardian} bursts out of the undergrowth, glowing violet!'],
                    ['PLAYER', "It isn't angry... it's in pain! {partner}, let's calm it down!"]
                ],
                win: [
                    ['SYS', 'The violet glow drains out of {guardian}. It blinks, calm at last, and slips away into the trees.'],
                    ['HAZEL', 'You did it! And look what it was carrying...'],
                    ['PARTNER', '{cry} ({partner} nudges a glittering crystal toward you.)'],
                    ['SYS', 'You received PRISM SHARD 1/7!'],
                    ['HAZEL', "A shard of the Prism. The legends say the Prism kept the region's weather in balance."],
                    ['HAZEL', "One more thing. I saw people in black coats hauling a machine toward Azure Coast. That's no coincidence."]
                ],
                lose: [['SYS', '{guardian} drove you back! Heal up at a Pokemon Center and try again.']]
            },
            reward: { shard: 1 },
            recap: 'In Whispering Woods you calmed a frenzied {guardian} and found the first Prism Shard. Ranger Hazel saw black-coated strangers heading for the coast.'
        },
        {
            area: 'coast', title: 'Tides of Eclipse', npc: 'ODE',
            goal: 'The tide at Azure Coast has pulled back since strangers in black coats set up a machine on the rocks. Find out who they are.',
            intro: [
                ['ODE', "Thirty years I've fished Azure Coast. Never once seen the tide pull back this far."],
                ['ODE', "Folks in black coats set up a big humming machine on the rocks. Every Water Pokemon's been jumpy since."],
                ['PLAYER', 'Black coats... Ranger Hazel saw them too.'],
                ['MOMENT'],
                ['ODE', "If you're gonna poke around, make friends with a Water-type first. The sea respects those who respect it."],
                ['ODE', "And cast a line now and then. Whatever bites tells you how the sea is feeling."]
            ],
            moments: {
                1: '{cry} ({partner} stretches out in the warm sand, soaking up the sun.)',
                4: '{cry} ({partner} keeps a careful distance from the crashing waves.)',
                7: '{cry} ({partner} dives straight into the surf, overjoyed!)',
                25: '{cry} ({partner} eyes the water nervously and hops onto your shoulder.)'
            },
            objectives: [
                { type: 'fishing', count: 2, label: 'Reel in 2 catches' },
                { type: 'catch', count: 1, types: ['water'], label: 'Catch a Water-type' },
                { type: 'win', count: 4, label: 'Win 4 battles' }
            ],
            ready: [
                ['ODE', 'Psst! Over by the rocks. One of those coat-wearers is fiddling with the machine.'],
                ['PLAYER', "Then it's time we asked some questions. Ready, {partner}?"]
            ],
            boss: {
                kind: 'trainer', who: 'ROOK', money: 600, iv: 12, smart: 0.6,
                teams: [[[72, 13], [98, 14]], [[109, 12], [90, 13]], [[23, 13], [118, 14]]],
                intro: [
                    ['ROOK', 'Hey, hey! Beach is closed. Official Team Eclipse business.'],
                    ['PLAYER', 'Your machine is hurting the Pokemon here!'],
                    ['ROOK', "It's a Tide Siphon, kid. Pulls the Prism's light out of the sea. Every shard makes our leader stronger."],
                    ['ROOK', "Ugh, why am I telling you this? Admin Vex is gonna flatten me. Just... battle!"]
                ],
                win: [
                    ['ROOK', "Beaten by a kid... Vex is gonna make me scrub the airship for a month."],
                    ['PLAYER', 'Who is Vex? What is Team Eclipse after?'],
                    ['ROOK', "Like I'd tell you! ...Vex is digging up ruins in Sunset Canyon, okay? Leave me alone!"],
                    ['SYS', 'Rook drops something as he flees. You received PRISM SHARD 2/7!'],
                    ['SYS', 'With a sputter, the Tide Siphon dies. Out on the water, the waves rush back to the shore.'],
                    ['ODE', "Would you look at that. The tide's coming home. Thank you, kid."]
                ],
                lose: [['ROOK', 'Ha! Team Eclipse one, kid zero! Now scram before Vex sees you.']]
            },
            reward: { shard: 2 },
            recap: 'At Azure Coast you beat Grunt Rook of Team Eclipse, shut down their Tide Siphon and recovered Shard 2. Team Eclipse is collecting the shards for their leader.'
        },
        {
            area: 'canyon', title: 'Echoes of the Ancients', npc: 'BRAM',
            goal: 'Team Eclipse is prying apart the ruins of Sunset Canyon. Read the ancient glyphs before they are destroyed.',
            intro: [
                ['BRAM', 'Ho there, young trainer! Mind your step. These ruins are older than any map.'],
                ['BRAM', 'The carvings tell of a great Prism that kept the seasons in balance, and seven lights that guarded it.'],
                ['PLAYER', 'Seven lights... and seven shards. Team Eclipse is collecting them!'],
                ['BRAM', "Then read the glyphs before they're gone. Those vandals have been prying the walls apart."],
                ['BRAM', 'The canyon floor hides relics too. Where the ground looks soft, DIG! Fossils, old coins... you never know.'],
                ['MOMENT']
            ],
            moments: {
                1: '{cry} ({partner} wilts a little in the dry heat. You share your water.)',
                4: '{cry} ({partner} loves the heat, its flame burning tall and bright!)',
                7: '{cry} ({partner} ducks into its shell to escape the scorching sun.)',
                25: '{cry} ({partner} traces the old carvings with a curious paw.)'
            },
            objectives: [
                { type: 'search', count: 3, label: 'Read the ruin glyphs', clues: ['A glyph shows seven lights circling a great crystal.', 'A glyph shows a shadow swallowing the moon, and every Pokemon falling silent.', 'A glyph shows a trainer and a Pokemon holding the crystal together.'] },
                { type: 'dig', count: 2, label: 'Dig up 2 relics' },
                { type: 'win', count: 4, label: 'Win 4 battles' }
            ],
            ready: [
                ['SYS', 'Footsteps echo through the canyon. Someone has been following your trail...'],
                ['KAI', 'Took you long enough, rookie!']
            ],
            boss: {
                kind: 'trainer', who: 'KAI', money: 900, iv: 10, smart: 0.55,
                teams: [[[17, 16], [56, 15], ['RIVAL', 17]], [[21, 17], [66, 15], ['RIVAL', 17]], [[84, 16], [27, 15], ['RIVAL', 17]]],
                intro: [
                    ['KAI', 'You read the glyphs too? Then you know. Seven shards, one Prism. Whoever holds it controls the weather itself.'],
                    ['KAI', "Team Eclipse's machines scared every Pokemon off my family's farm. I'm not letting them win."],
                    ['CHOICE', 'Kai: "So why are YOU still chasing this?"', [
                        ['To protect the Pokemon.', [['KAI', '...Yeah. Me too, honestly.']]],
                        ['To get stronger with {partner}.', [['KAI', "Then show me how strong you two have gotten!"]]]
                    ]],
                    ['KAI', "Either way, I'm not holding back. Show me you can handle what's coming!"]
                ],
                win: [
                    ['KAI', "...You've gotten seriously strong. You and {partner} move like one Pokemon."],
                    ['PLAYER', "Your {rivalmon} too. You've trained hard."],
                    ['KAI', "Okay. Truce. You take this shard. It's safer with you than with me."],
                    ['SYS', 'You received PRISM SHARD 3/7!'],
                    ['KAI', "Vex dragged a storm machine into Misty Marsh. Let's stop it. Together this time."]
                ],
                lose: [['KAI', "Not yet. If you can't beat me, you can't beat Team Eclipse. Train harder!"]]
            },
            reward: { shard: 3 },
            recap: 'In Sunset Canyon the glyphs revealed the legend of the Prism. Kai told you why he fights Team Eclipse, and after your battle the two of you became allies. Shard 3 recovered.'
        },
        {
            area: 'marsh', title: 'Storm Signal', npc: 'KAI',
            goal: "Admin Vex's storm machine has trapped Misty Marsh in endless rain. Find it with Kai and shut it down.",
            intro: [
                ['KAI', "This rain hasn't stopped in four days. Vex's storm machine has to be somewhere in the reeds."],
                ['PLAYER', "The wild Pokemon look exhausted. They can't rest with all this thunder."],
                ['MOMENT'],
                ['KAI', "Then we end it fast. I'll take the east bank, you take the west. Shout if you see a black coat!"],
                ['KAI', "And if the flood has stranded any Pokemon, get them out. The storm isn't their fault."]
            ],
            moments: {
                1: '{cry} ({partner} perks up in the rain, its leaves glistening.)',
                4: '{cry} ({partner} shivers as raindrops hiss against its flame. You shield it with your jacket.)',
                7: '{cry} ({partner} splashes happily through every puddle.)',
                25: "{cry} ({partner}'s cheeks spark each time lightning flashes.)"
            },
            objectives: [
                { type: 'rescue', count: 2, label: 'Rescue stranded Pokemon' },
                { type: 'win', count: 5, label: 'Win 5 battles' },
                { type: 'catch', count: 1, label: 'Catch a Pokemon' }
            ],
            ready: [
                ['SYS', 'A red light blinks through the fog. A tower of humming metal stands at the heart of the marsh.'],
                ['KAI', 'There it is! And look who is guarding it...']
            ],
            boss: {
                kind: 'trainer', who: 'VEX', money: 1400, iv: 18, smart: 0.75,
                teams: [[[88, 20], [109, 20], [81, 21], [24, 22]], [[24, 20], [109, 21], [81, 21], [88, 22]], [[41, 21], [88, 21], [81, 22], [109, 22]]],
                intro: [
                    ['VEX', "So you're the pest who keeps beating my grunts. Rook won't stop whining about you."],
                    ['VEX', "This storm pulls the Prism's light from the sky itself. Every bolt brings Nyx closer to her dream."],
                    ['CHOICE', 'Vex: "Walk away now, child."', [
                        ['Never!', [['VEX', 'Brave. Foolish, but brave.']]],
                        ['What does Nyx want?', [['VEX', 'A quiet world. No more storms. No more battles. No more pain. Is that so terrible?']]]
                    ]],
                    ['PLAYER', "Not like this. {partner}, let's go!"]
                ],
                win: [
                    ['VEX', 'Impossible... my storm engine!'],
                    ['SYS', 'The machine sputters and dies. For the first time in days, the clouds break apart.'],
                    ['VEX', 'Enjoy your little victory. Nyx is already on Frostpeak, waking something ancient beneath the ice.'],
                    ['SYS', 'You received PRISM SHARD 4/7!'],
                    ['KAI', 'A quiet world... What did Vex mean by that?']
                ],
                lose: [['VEX', 'Run home. The storm is only getting started.']]
            },
            reward: { shard: 4 },
            recap: "In Misty Marsh you defeated Admin Vex and shut down the storm engine. You learned that Team Eclipse's leader, Nyx, dreams of a 'quiet world'. Shard 4 recovered."
        },
        {
            area: 'snow', title: 'The Frozen Song', npc: 'HAZEL',
            goal: 'Nyx has woken an ancient guardian beneath the frozen lake on Frostpeak. Follow its song and set it free.',
            intro: [
                ['HAZEL', 'You made it up Frostpeak! Listen... can you hear it? The ice is singing.'],
                ['HAZEL', "Team Eclipse broke open the frozen lake. There's an ancient Pokemon down there, trapped in the same frenzy as the woods."],
                ['MOMENT'],
                ['HAZEL', 'Follow the song. SEARCH near the frozen pines, and stay warm!'],
                ['HAZEL', "One more thing: the wild Pokemon are starving in this cold. If you find a berry bush, gather what you can for my shelter."]
            ],
            moments: {
                1: '{cry} ({partner} huddles against you to stay warm.)',
                4: '{cry} ({partner} glows a little brighter so everyone can warm their hands.)',
                7: '{cry} ({partner} slides across the ice on its shell!)',
                25: '{cry} ({partner} burrows into your scarf, only its ears poking out.)'
            },
            objectives: [
                { type: 'search', count: 2, label: 'Trace the frozen song', clues: ['The ice hums louder near the tallest pine.', 'Violet light shines up through a crack in the frozen lake.'] },
                { type: 'forage', count: 2, label: 'Gather berries for the shelter' },
                { type: 'win', count: 5, label: 'Win 5 battles' }
            ],
            ready: [
                ['SYS', 'The song becomes a roar. Cracks race across the frozen lake!'],
                ['HAZEL', "It's waking up! {name}, get back!"]
            ],
            boss: {
                kind: 'guardian', title: 'ANCIENT', iv: 31, smart: 0.85,
                options: [[131, 28], [87, 26], [91, 31], [124, 27]],
                intro: [
                    ['SYS', 'The ice explodes upward! An ancient {guardian} rises from the lake, wreathed in violet light!'],
                    ['PLAYER', "Its cry sounds so sad... Hang on, we'll set you free!"]
                ],
                win: [
                    ['SYS', '{guardian} lets out a long, gentle note. The violet light melts away like frost in the sun.'],
                    ['HAZEL', "It's thanking you. And look, a shard was frozen right in the heart of the lake."],
                    ['SYS', 'You received PRISM SHARD 5/7!'],
                    ['SYS', 'High on the ridge, a figure in a long violet coat watches you in silence.'],
                    ['NYX', 'You freed it. How sentimental. We will meet under the full moon, little trainer.'],
                    ['HAZEL', "That was Nyx herself. If she's heading for Moonlit Plains, the full moon is tomorrow night. Hurry!"]
                ],
                lose: [['SYS', 'The ancient {guardian} is too strong for now. Warm up and try again!']]
            },
            reward: { shard: 5 },
            recap: 'On Frostpeak Trail you freed an ancient {guardian} trapped beneath the ice and recovered Shard 5. For the first time, you saw Nyx herself.'
        },
        {
            area: 'night', title: 'Night of the Eclipse', npc: 'KAI',
            goal: 'Nyx plans to use the full moon over Moonlit Plains to power the Eclipse. Get there before Team Eclipse does.',
            intro: [
                ['KAI', 'There! Under the moon, the shards in your bag are glowing on their own.'],
                ['SYS', 'A call comes in from Professor Oak.'],
                ['OAK', '{name}, listen carefully. I know who Nyx is. She was my assistant, years ago.'],
                ['OAK', 'She lost her first Pokemon in a terrible storm. Ever since, she has believed the world would be kinder if it were... still.'],
                ['PLAYER', 'So she wants to stop everything. Storms, battles... even Pokemon being free.'],
                ['KAI', "Sad story. Doesn't make it right. Clear a path through the Ghost Pokemon. I'll handle the grunts!"],
                ['KAI', "Out here you'll only see shadows. Learn to tell who's who before something jumps you."],
                ['MOMENT']
            ],
            moments: {
                1: '{cry} ({partner} curls up next to you under the stars.)',
                4: "{cry} ({partner}'s flame is the brightest light on the dark plains.)",
                7: '{cry} ({partner} gazes at the moon reflected in a pond.)',
                25: '{cry} ({partner} climbs onto your shoulder and nuzzles your cheek.)'
            },
            objectives: [
                { type: 'silhouette', count: 2, label: 'Name 2 Pokemon in the dark' },
                { type: 'win', count: 6, label: 'Win 6 battles' },
                { type: 'catch', count: 1, types: ['ghost', 'psychic', 'poison', 'normal', 'fairy'], label: 'Catch a night Pokemon' }
            ],
            ready: [
                ['SYS', "The moon turns a deep violet. Team Eclipse's banner snaps in the wind on top of the hill."],
                ['VEX', "You again! Then you'll have front-row seats for the Eclipse."]
            ],
            boss: {
                kind: 'trainer', who: 'VEX', money: 2000, iv: 22, smart: 0.85,
                teams: [[[42, 29], [93, 30], [97, 30], [110, 31], [24, 30]], [[42, 29], [89, 29], [93, 30], [97, 30], [24, 30]], [[24, 29], [93, 30], [110, 30], [97, 31], [42, 30]]],
                intro: [
                    ['VEX', "Every shard you've taken from us, I'll take back tonight."],
                    ['PLAYER', "They were never yours, Vex. Nyx is hurting everyone!"],
                    ['VEX', "Nyx gave me a home when no one else would. I won't let a child ruin her dream!"]
                ],
                win: [
                    ['VEX', "...Gah. Nyx, I'm sorry."],
                    ['SYS', 'You received PRISM SHARD 6/7!'],
                    ['VEX', "She's gone into Crystal Cavern, to the Prism's heart. If she joins the shards, there's no going back. Not even for her."],
                    ['KAI', 'Vex... you sound worried about her.'],
                    ['VEX', '...Just stop her. Please.']
                ],
                lose: [['VEX', 'The moon belongs to Team Eclipse!']]
            },
            reward: { shard: 6 },
            recap: 'Under the full moon, Professor Oak revealed that Nyx was once his assistant. You defeated Vex again, and Vex begged you to stop Nyx before it was too late. Shard 6 recovered.'
        },
        {
            area: 'cave', title: 'Heart of the Prism', npc: 'OAK',
            goal: "Nyx is at the Prism's heart deep in Crystal Cavern. Stop her before she plunges every region into endless night.",
            intro: [
                ['OAK', 'Can you hear me, {name}? The readings from the cavern are off the charts!'],
                ['OAK', "If Nyx joins the shards to the Prism's heart, every region will fall into an endless, silent night."],
                ['PLAYER', "We won't let that happen. {partner} and I have come too far."],
                ['MOMENT'],
                ['OAK', 'A Black Belt named Jun trains at the cavern mouth. Train with him before you face Nyx.'],
                ['OAK', 'Then go. And {name}... if you can, bring her home.']
            ],
            moments: {
                1: "{cry} ({partner}'s bulb glows softly, lighting the way.)",
                4: "{cry} ({partner}'s flame burns fierce and steady.)",
                7: '{cry} ({partner} stands firm, ready to face anything.)',
                25: '{cry} ({partner} crackles with determination!)'
            },
            objectives: [
                { type: 'search', count: 3, label: 'Locate the Prism core', clues: ['The crystals here pulse in time, like a heartbeat.', 'A tunnel of violet light opens deeper in the cave.', 'You can feel the core humming just ahead.'] },
                { type: 'training', count: 1, label: 'Train with Black Belt Jun' },
                { type: 'win', count: 5, label: 'Win 5 battles' }
            ],
            ready: [
                ['SYS', "A wall of crystal parts like a curtain. Violet light pours from the cavern's heart."],
                ['NYX', "Come in, little trainer. I've been expecting you."]
            ],
            boss: {
                kind: 'trainer', who: 'NYX', money: 5000, iv: 20, smart: 0.9,
                teams: [[[42, 34], [24, 34], [97, 35], [94, 36], [148, 37]], [[89, 32], [93, 34], [97, 34], [94, 36], [148, 37]], [[110, 33], [24, 34], [122, 34], [94, 36], [148, 37]]],
                intro: [
                    ['NYX', "So you're the one who gathered my shards for me. How thoughtful."],
                    ['NYX', 'Storms. Battles. Fear. I will silence all of it. No Pokemon will ever be hurt again.'],
                    ['CHOICE', 'Nyx raises the last shard.', [
                        ["Pokemon aren't tools!", [['NYX', "No. They're fragile. That's why they need protecting."]]],
                        ["You're scared of losing them.", [['NYX', '...Be quiet. Be QUIET!']]]
                    ]],
                    ['NYX', 'Then I will show you the silence of the Eclipse!']
                ],
                win: [
                    ['NYX', "Why won't they stay down? They keep fighting for you, even when they're hurt."],
                    ['PLAYER', "Because we're in this together. That's what a partner is."],
                    ['SYS', 'The Prism core flares! Shards of violet light whip through the cavern!'],
                    ['SYS', "Nyx's Dragonair throws itself in front of her, shielding her from the blast."],
                    ['NYX', "Dragonair! You... you chose to protect me. Not because I told you to."],
                    ['SYS', 'You received PRISM SHARD 7/7!'],
                    ['SYS', 'The seven shards rise and join the Prism core. Warm, golden light floods the cavern.'],
                    ['PARTNER', '{cry} ({partner} leaps into your arms!)'],
                    ['OAK', 'The readings are calm! Every region is calm! {name}, you did it!'],
                    ['NYX', "The Professor always said the bond was the strongest force there is. I didn't want to believe him."],
                    ['NYX', "...Maybe it's time I went home and helped him fix what I broke."],
                    ['KAI', "Don't think this means you're done, Champion. There are still rare Pokemon out there. Race you!"]
                ],
                lose: [['NYX', 'Silence suits you. Come back when you understand what you are protecting.']]
            },
            reward: { shard: 7 },
            recap: "Deep in Crystal Cavern you defeated Nyx. When her Dragonair chose to protect her, she finally understood. The Prism was restored, and you became Champion of the Prism!"
        },
        // ---- after the Prism: Team Rocket comes for the Dark-types of Shadow Hollow
        {
            area: 'hollow', title: 'Shadows over the Hollow', npc: 'KAI',
            goal: 'Team Rocket has crept into Shadow Hollow and is putting collars on its Dark-type Pokemon. Find out what they are planning and stop them.',
            intro: [
                ['SYS', 'A few nights after the Prism was restored, Professor Oak calls. He sounds worried.'],
                ['OAK', '{name}, sorry to wake you. Something is wrong beyond Crystal Cavern.'],
                ['OAK', 'There is a valley out there that hardly any map shows. Shadow Hollow. The sun never fully rises over it, and Dark-type Pokemon live there that you will not find anywhere else.'],
                ['OAK', 'Tonight every Dark-type in the Hollow went silent at once. Then my instruments caught a signal on an old Team Eclipse frequency.'],
                ['PLAYER', 'Team Eclipse? But Nyx gave up!'],
                ['OAK', "Nyx is right here in my lab, helping me. Whoever is out there, it isn't her."],
                ['KAI', 'Yo! Knew you would come. I followed a bunch of people in black uniforms through the cavern. Big red R on their shirts.'],
                ['KAI', "Team Rocket. They're a gang from Kanto. They steal Pokemon and sell them, and they never care who gets hurt."],
                ['MOMENT'],
                ['KAI', "They're catching every Dark-type they can find. Let's crash their party. You take the trails, I'll scout the cliffs."],
                ['OAK', 'Be careful, both of you. Dark-types are clever, not cruel. If one stares at you, it may be trying to warn you.']
            ],
            moments: {
                1: '{cry} ({partner} presses close against your leg. The dark trees make its leaves droop.)',
                4: "{cry} ({partner}'s flame flares up, pushing back the gloom around you.)",
                7: '{cry} ({partner} peers into the dusk, ready to spray anything that moves.)',
                25: '{cry} ({partner} sparks a little light from its cheeks so you can see the path.)'
            },
            objectives: [
                { type: 'rocket', count: 4, label: 'Defeat 4 Team Rocket Grunts' },
                { type: 'catch', count: 1, types: ['dark'], label: 'Catch a Dark-type' },
                { type: 'win', count: 6, label: 'Win 6 battles' }
            ],
            ready: [
                ['SYS', 'A siren wails across the valley. Searchlights sweep the treetops from the hill.'],
                ['KAI', "That's their hideout! And someone is coming out of it... someone important."]
            ],
            boss: {
                kind: 'trainer', who: 'SABLE', money: 4000, iv: 22, smart: 0.88,
                teams: [[[510, 39], [435, 40], [552, 40], [229, 41], [215, 42]], [[262, 39], [198, 40], [435, 40], [302, 41], [229, 42]], [[510, 39], [552, 40], [215, 40], [262, 41], [229, 42]]],
                intro: [
                    ['SABLE', "So you're the kid who knocked Team Eclipse flat. I expected someone taller."],
                    ['SABLE', "I'm Sable, Executive of Team Rocket. Eclipse left their toys lying around, so we picked them up."],
                    ['SABLE', "Their shard tech makes a lovely collar. Snap one on a Dark-type and it obeys whoever holds the remote. An army that never says no."],
                    ['CHOICE', 'Sable twirls a black collar around one finger.', [
                        ['Take those collars off them!', [['SABLE', "Make me. That's how this works, isn't it?"]]],
                        ["You're just thieves with gadgets.", [['SABLE', 'Thieves with a business plan, sweetie. Big difference.']]]
                    ]],
                    ['SABLE', "Let's see if you're worth the fuss the Boss makes about you."]
                ],
                win: [
                    ['SABLE', 'Unbelievable. You fight like your Pokemon actually trust you.'],
                    ['PLAYER', "They do. That's something a collar can never give you."],
                    ['SABLE', 'Cute speech. Save it for the Boss. He lands at the hideout tonight, and he does not lose.'],
                    ['SYS', 'Sable throws down a smoke bomb. When it clears she is gone, and a ring of keys lies in the dirt.'],
                    ['KAI', "Hideout keys! Either she dropped them on purpose, or she's sloppier than she looks."],
                    ['SYS', 'Your Pokegear crackles. It is a voice you know.'],
                    ['NYX', "{name}, it's Nyx. Those collars run on my old shard designs. I can switch them off from inside, but I have to get close."],
                    ['NYX', "I'm coming to the Hollow. This time, let me help fix what I started."]
                ],
                lose: [['SABLE', 'Run along home, little Champion. The grown-ups are working.']]
            },
            reward: {},
            recap: 'Team Rocket invaded Shadow Hollow to collar its Dark-type Pokemon with stolen Team Eclipse technology. You beat Executive Sable, who warned that the Rocket Boss himself was on his way. Nyx offered to help shut the collars down.'
        },
        {
            area: 'hollow', arc: 'hideout', title: 'The Rocket Hideout', npc: 'NYX',
            goal: "Team Rocket's Boss is coming to Shadow Hollow. Sneak into the hideout with Nyx, free the collared Pokemon and stop him.",
            intro: [
                ['NYX', 'Hello again, {name}. I know. The last time we met, I was trying to freeze the whole world.'],
                ['NYX', 'The Professor took me back as his assistant. I have been trying to earn that ever since.'],
                ['CHOICE', 'Nyx waits for your answer.', [
                    ['Welcome to the team.', [['NYX', "...Thank you. I won't waste it."]]],
                    ['Prove it.', [['NYX', "That's fair. Watch me."]]]
                ]],
                ['NYX', 'Every collar listens to one transmitter inside the hideout. A Shadow Amplifier. I know, because I designed it.'],
                ['KAI', "Someone else wants to help us get in. Don't freak out."],
                ['ROOK', 'Heh... hey, kid. Remember me? Rook. From the beach.'],
                ['ROOK', "When Eclipse fell apart, Team Rocket hired half of us. I lasted a week. They kick their Pokemon. I couldn't do it."],
                ['ROOK', 'I know the guard routes and the door codes. Let me make up for the Tide Siphon.'],
                ['MOMENT'],
                ['NYX', "Clear the guards, find the Amplifier and free every Pokemon you can. I'll handle the machine."]
            ],
            moments: {
                1: "{cry} ({partner} sniffs at a cage door, then looks at you. 'Open it,' its eyes say.)",
                4: "{cry} ({partner}'s tail flame lights the dark corridor ahead.)",
                7: '{cry} ({partner} tucks into its shell at every clank of the pipes... then bravely pops back out.)',
                25: "{cry} ({partner}'s ears twitch at the hum of the machines. It does not like this place.)"
            },
            objectives: [
                { type: 'rocket', count: 3, label: 'Clear 3 hideout guards' },
                { type: 'search', count: 3, label: 'Track down the Shadow Amplifier', clues: ['A thick cable runs under the floor grate, glowing faint violet.', 'The cable splits into dozens of thin wires, each one tagged with a Pokemon name.', 'Behind a heavy door, something huge thrums like a heartbeat. The Amplifier!'] },
                { type: 'win', count: 5, label: 'Win 5 battles' }
            ],
            ready: [
                ['SYS', 'Every light in the hideout turns red. Slow, heavy footsteps echo down the corridor.'],
                ['NYX', "{name}... he's here. I'll keep working on the Amplifier. Don't let him reach me."]
            ],
            boss: {
                kind: 'trainer', who: 'GIOVANNI', money: 10000, iv: 26, smart: 0.92,
                teams: [[[53, 42], [112, 43], [34, 43], [553, 44], [248, 46]], [[53, 42], [31, 43], [553, 43], [112, 44], [248, 46]], [[53, 42], [34, 43], [625, 43], [553, 44], [248, 46]]],
                intro: [
                    ['GIOVANNI', 'So this is the child who has been taking my operation apart. Sable did not exaggerate.'],
                    ['GIOVANNI', 'Do you know why I came to this forgotten valley? Dark-type Pokemon fear nothing. With the Amplifier, every one of them would answer to me.'],
                    ['GIOVANNI', 'An army without fear and without doubt. Every region would pay whatever I asked.'],
                    ['CHOICE', 'Giovanni straightens his hat.', [
                        ["Pokemon aren't soldiers!", [['GIOVANNI', 'Everything is a soldier, child. The only question is whose.']]],
                        ["You'll have to get past me.", [['GIOVANNI', 'I intend to. Thoroughly.']]]
                    ]],
                    ['GIOVANNI', 'Come. Show me what a Champion is worth.']
                ],
                win: [
                    ['GIOVANNI', '...Hm. Remarkable. No one has pushed me this far in years.'],
                    ['SYS', 'A deep hum fills the hideout, then cuts out. Nyx has shut down the Shadow Amplifier!'],
                    ['SYS', 'All across Shadow Hollow, collars click open and drop into the grass.'],
                    ['NYX', "It's off! Every collar is open. They're free!"],
                    ['GIOVANNI', 'So the Eclipse girl turned against her own invention. How sentimental.'],
                    ['GIOVANNI', 'Very well. Team Rocket leaves this region. For now.'],
                    ['GIOVANNI', 'Remember my face, Champion. To a patient man, a setback is only a lesson.'],
                    ['SYS', 'Giovanni walks out into the dusk without looking back. A helicopter lifts over the dead trees and is gone.'],
                    ['ROOK', "Ha! HA! We did it! I've never seen the Boss walk away from anything!"],
                    ['KAI', "Not bad, Champion. Okay, really good. Don't let it go to your head."],
                    ['OAK', '{name}, Nyx, Kai... and Rook, was it? Shadow Hollow is safe because of all of you.'],
                    ['PARTNER', '{cry} ({partner} watches a pack of freed Mightyena run howling into the dusk, and howls right along with them.)']
                ],
                lose: [['GIOVANNI', 'Predictable. Go home, child, and leave the world to those who know how to run it.']]
            },
            reward: {},
            recap: 'With Nyx, Kai and Rook you stormed the Rocket Hideout. You defeated Giovanni, the Boss of Team Rocket, while Nyx shut down the Shadow Amplifier and freed every collared Pokemon. Team Rocket fled the Prism Region.'
        }
    ];

    // Little scenes between you and your partner (anime style)
    const BOND = {
        firstWin: [['PARTNER', '{cry} ({partner} looks back at you, beaming.)'], ['PLAYER', "That's our first win, {partner}! Many more to come!"]],
        firstCatch: [['PLAYER', 'We caught one! Welcome to the team!'], ['PARTNER', '{cry} ({partner} sniffs its new teammate, then gives it a friendly nudge.)']],
        firstTrainer: [['PLAYER', 'Our first real trainer battle, and we won!'], ['PARTNER', '{cry} ({partner} does a little victory dance.)']],
        level10: [['PLAYER', "{partner}, you're getting stronger every day."], ['PARTNER', '{cry} ({partner} flexes proudly, then trips over its own feet.)']],
        level20: [['PARTNER', '{cry} ({partner} stares at the horizon, eager for the next challenge.)'], ['PLAYER', 'Ready for anything, right partner?']],
        level30: [['PLAYER', 'Remember the day we met in the lab? Look how far we have come.'], ['PARTNER', '{cry} ({partner} leans against you happily.)']],
        evolved: [['PLAYER', '{partner}... you look amazing! Still the same partner, though.'], ['PARTNER', '{cry} ({partner} grins. Its voice is deeper now, but the grin is the same.)']],
        fainted: [['PLAYER', '{partner}! Are you okay? You were so brave...'], ['PARTNER', '{cry}... ({partner} smiles weakly. A rest will do it good.)']],
        teamFull: [['PLAYER', 'Six Pokemon! Our team is complete.'], ['PARTNER', '{cry} ({partner} stands proudly at the front of the group.)']]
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
        revives: { name: 'Revive', price: 2500, desc: 'Revives a fainted Pokemon to half HP', revive: true, chapter: 3, pocket: 'meds' },
        'fire-stone': { name: 'Fire Stone', price: 3000, desc: 'Evolves certain Pokemon', stone: true, chapter: 3, pocket: 'stones' },
        'water-stone': { name: 'Water Stone', price: 3000, desc: 'Evolves certain Pokemon', stone: true, chapter: 3, pocket: 'stones' },
        'thunder-stone': { name: 'Thunder Stone', price: 3000, desc: 'Evolves certain Pokemon', stone: true, chapter: 3, pocket: 'stones' },
        'leaf-stone': { name: 'Leaf Stone', price: 3000, desc: 'Evolves certain Pokemon', stone: true, chapter: 3, pocket: 'stones' },
        'moon-stone': { name: 'Moon Stone', price: 3000, desc: 'Evolves certain Pokemon', stone: true, chapter: 3, pocket: 'stones' }
    };

    // ------------------------------------------------------------------ area flavour
    const FLAVOR = {
        meadow: ['Wildflowers sway in the warm breeze.', 'A wild {wild} peeks out of the grass, then scurries away.', 'You hear the distant hum of the strange lights.'],
        forest: ['Sunlight filters through the leaves.', 'Something rustles high in the branches.', 'A faint violet glimmer fades between the trees.'],
        coast: ['Waves crash against the rocks.', 'The tide is strangely low today.', 'Seagulls cry overhead.'],
        canyon: ['Hot wind whistles through the canyon walls.', 'Ancient carvings line the cliffs.', 'A tumbleweed rolls past.'],
        marsh: ['Thunder rumbles across the marsh.', 'Rain drums on the reeds.', 'Strange machinery beeps somewhere in the fog.'],
        snow: ['Snow crunches under your feet.', 'Your breath fogs in the cold air.', 'The ice seems to hum softly.'],
        night: ['Stars glitter overhead.', 'Fireflies drift across the plains.', 'The moon seems unusually bright.'],
        cave: ['Crystals pulse with soft light.', 'Water drips somewhere in the dark.', 'The cave walls hum with energy.'],
        hollow: ['Something howls far off in the dusk.', 'A pair of red eyes blinks in the trees, then is gone.', 'A searchlight sweeps over the treetops.', 'A broken black collar lies in the grass.']
    };

    return {
        TYPE_CHART, effectiveness, RARITY, AREAS, AREA_ORDER, SPRITE, SPRITE_BOUNDS, CHARACTERS, STARTERS,
        RIVAL_STARTER, rivalSpecies, cry, PEOPLE, STORY, BOND, ITEMS, FLAVOR
    };
})();
