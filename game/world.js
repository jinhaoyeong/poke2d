// Per-save world: every adventure gets its own seed, so the wild Pokemon in each
// area, the trainers you meet, the bosses' teams and the side requests differ
// from one playthrough to the next. The story itself stays the same.
window.World = (function () {
    'use strict';
    const PD = window.PokeData;
    const ORDER = ['meadow', 'forest', 'coast', 'canyon', 'marsh', 'snow', 'night', 'cave', 'hollow'];

    // ------------------------------------------------------------------ seeded random
    function rng(seed) {
        let a = seed >>> 0;
        return () => {
            a = (a + 0x6D2B79F5) | 0;
            let t = Math.imul(a ^ (a >>> 15), 1 | a);
            t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
    }
    const newSeed = () => ((Math.random() * 0xffffffff) >>> 0) || 7;
    function pickN(list, n, r) {
        const a = list.slice();
        for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
        return a.slice(0, n);
    }
    const typesOf = id => (PD.species[id] ? PD.species[id].types : []);

    // ------------------------------------------------------------------ wild Pokemon
    // Candidates per area and rarity; each save draws its own mix (n per rarity).
    // Every candidate fits the area's level range, as it would in the main series.
    const CANDIDATES = {
        meadow: { c: [16, 19, 10, 13, 21, 29, 32], u: [39, 52, 43, 69, 23, 56], r: [133, 63, 35, 25, 58, 37], n: { c: 4, u: 3, r: 2 } },
        forest: { c: [10, 13, 11, 14, 43, 69, 16], u: [46, 48, 25, 102, 56, 52], r: [1, 123, 127, 113, 25], n: { c: 4, u: 4, r: 2 } },
        coast: { c: [72, 129, 98, 116, 118, 60, 120], u: [54, 79, 90, 86, 61, 21, 83], r: [7, 131, 138, 140, 147], n: { c: 4, u: 4, r: 2 } },
        canyon: { c: [27, 50, 74, 23, 66, 104], u: [111, 37, 58, 77, 95, 84, 28], r: [4, 126, 142, 128, 106, 107], n: { c: 4, u: 4, r: 2 } },
        marsh: { c: [88, 109, 60, 23, 43, 48, 118], u: [100, 81, 114, 54, 61, 44, 70, 24], r: [125, 147, 108, 123, 25], n: { c: 4, u: 4, r: 2 } },
        snow: { c: [86, 90, 66, 74, 41, 20], u: [87, 124, 35, 67, 75, 117], r: [143, 131, 133, 113], n: { c: 4, u: 4, r: 2 } },
        night: { c: [41, 92, 52, 96, 20, 43], u: [63, 39, 35, 93, 49, 42, 53, 97], r: [133, 132, 122, 113, 137], n: { c: 4, u: 4, r: 2 } },
        cave: { c: [41, 42, 74, 75, 66, 67, 46, 47], u: [95, 104, 105, 111, 50, 51, 28], r: [138, 140, 147, 148, 142, 132, 137, 115], n: { c: 4, u: 4, r: 3 } },
        // Shadow Hollow: the Dark-types that live past the Kanto routes
        hollow: { c: [262, 198, 510, 552, 435, 229], u: [215, 559, 302, 624, 42, 93], r: [359, 571, 247, 633, 442], n: { c: 4, u: 4, r: 2 } }
    };

    // ------------------------------------------------------------------ trainers
    // roster: [species, min level] (species evolve to fit the trainer's level)
    const TRAINERS = {
        youngster: {
            cls: 'Youngster', sprite: 'youngster', pay: 16, names: ['Joey', 'Ben', 'Calvin', 'Timmy', 'Owen', 'Dex'],
            roster: [[19], [21], [23], [27], [32], [56], [16], [52]],
            intro: ["Hey! Our eyes met. You know what that means. BATTLE!", "I've been training since breakfast. My Pokemon are SO ready!", "Wanna see the coolest Pokemon in the whole region? It's mine!", "My big sister says I'm too young to win. Help me prove her wrong by losing!"],
            lose: ["Aww... I'm gonna train until dinner. No, until midnight!", "Okay, okay. YOUR Pokemon are pretty cool too.", "Mom's gonna ask why I'm sulking. I'll say I met a future Champion."]
        },
        lass: {
            cls: 'Lass', sprite: 'lass', pay: 16, names: ['Ali', 'Haley', 'Robin', 'Dana', 'Kelsey', 'Nina'],
            roster: [[29], [35], [39], [43], [52], [25], [69], [37]],
            intro: ["Oh! Your {lead} is adorable. Mine is cuter, though. Let's settle it!", "I promised my Pokemon a win today. Sorry, it has to be you!", "Battling is like dancing. Try to keep up!", "I just brushed my Pokemon's fur. Please don't mess it up!"],
            lose: ["Hmph. Fine. Your {lead} is the cutest. This time.", "My Pokemon tried so hard... I'm proud of them anyway.", "Let's be friends! Losing to a friend hurts less."]
        },
        bugcatcher: {
            cls: 'Bug Catcher', sprite: 'bugcatcher', pay: 16, names: ['Rick', 'Doug', 'Sammy', 'Wade', 'Kent', 'Abner'], bounds: { x0: 12, y0: 4, x1: 65, y1: 74 },
            roster: [[10], [13], [46], [48], [10], [13], [123, 22], [127, 22]],
            intro: ["Shh! You'll scare off the Bugs. ...Oh, a trainer? Battle time!", "My net has caught a hundred Bug Pokemon. Well, eleven. Let's battle!", "Bug-types are the coolest, and I'll prove it!"],
            lose: ["My bugs need a nap. So do I.", "You win... but Bug-types will rule the world someday!", "I'm going back to the tall grass to think about what I've done."]
        },
        hiker: {
            cls: 'Hiker', sprite: 'hiker', pay: 36, names: ['Marcos', 'Jeremy', 'Lenny', 'Clark', 'Bruno', 'Dwight'],
            roster: [[74], [95, 14], [66], [50], [111, 16], [27], [104]],
            intro: ["Hoo-hah! I've climbed every rock in this region. Are you as tough?", "Mountains teach patience. Battles teach the rest. Ready?", "My boots are worn out, but my Pokemon are fresh! Come on!"],
            lose: ["Ho ho! You hit like a landslide!", "Rock-solid teamwork. I respect that.", "Time for a long walk and an even longer think."]
        },
        fisherman: {
            cls: 'Fisherman', sprite: 'fisherman', pay: 36, names: ['Ned', 'Elliot', 'Barny', 'Wilton', 'Hank', 'Marty'],
            roster: [[129], [118], [60], [72], [98], [116], [90], [54]],
            intro: ["Not a single bite all day. Maybe a battle will change my luck!", "You scared off the fish! Now you owe me a battle.", "The big one got away again. I won't let you get away too!"],
            lose: ["Reeled in... by you. Ha!", "Well, that's one more story about the one that got away.", "I'll stick to fishing. For today, anyway."]
        },
        birdkeeper: {
            cls: 'Bird Keeper', sprite: 'birdkeeper', pay: 24, names: ['Perry', 'Robert', 'Donald', 'Carter', 'Wren', 'Hal'],
            roster: [[16], [21], [84, 12], [83, 12], [16], [21]],
            intro: ["My birds spotted you a mile away. No hiding from this battle!", "Feel that wind? That's my Pokemon getting ready to soar!", "The sky is the best training ground. Let me show you!"],
            lose: ["Grounded... for now.", "You clipped our wings. We'll grow them back stronger!", "Even birds have off days. Today was ours."]
        },
        blackbelt: {
            cls: 'Black Belt', sprite: 'blackbelt', pay: 24, names: ['Koichi', 'Mike', 'Hideki', 'Aaron', 'Takao', 'Lung'],
            roster: [[66], [56], [66], [56], [106, 25], [107, 25]],
            intro: ["Hyah! I trained under a waterfall for this moment!", "A true battle is a conversation without words. Let's talk!", "My Pokemon and I train as one. Show me your bond!"],
            lose: ["Osu! A fine battle. I bow to you.", "My training is not over. It never is!", "Your bond is stronger than my fists."]
        },
        beauty: {
            cls: 'Beauty', sprite: 'beauty', pay: 56, names: ['Bridget', 'Tamia', 'Lori', 'Olivia', 'Celeste', 'Grace'], bounds: { x0: 20, y0: 4, x1: 62, y1: 77 },
            roster: [[35], [39], [37], [43], [133, 18], [77, 14], [120]],
            intro: ["A trainer should be strong AND stylish. Let's see if you're both!", "My Pokemon are groomed to perfection. Try not to ruffle them!", "I never lose. Well... rarely."],
            lose: ["How rude, winning like that! ...Well done.", "At least my Pokemon still look fabulous.", "I'll forgive you. Your Pokemon have lovely manners."]
        },
        gentleman: {
            cls: 'Gentleman', sprite: 'gentleman', pay: 72, names: ['Arthur', 'Thomas', 'Brooks', 'Lamar', 'Edwin', 'Rupert'], bounds: { x0: 21, y0: 6, x1: 57, y1: 79 },
            roster: [[58], [77], [52], [128, 22], [114, 15], [37], [83]],
            intro: ["Ah, a young trainer. Shall we have a civilized battle?", "My Pokemon have traveled with me for forty years. They've seen it all.", "Allow an old traveler to test your mettle."],
            lose: ["Splendid! Simply splendid.", "In my day, trainers weren't half this good.", "You remind me of myself, long ago."]
        },
        // Team Rocket grunts (Shadow Hollow, and up to no good all over the region)
        rocket: {
            cls: 'Rocket Grunt', sprite: 'rocketgrunt', pay: 40, rocket: true, names: ['Kade', 'Brix', 'Mort', 'Dash', 'Vince', 'Lars'],
            roster: [[19], [41], [23], [109], [88], [261], [434], [228], [509, 18], [552, 30]],
            intro: ["A kid? Out here? You picked the wrong valley to go for a walk!", "Halt! This area is off limits by order of Team Rocket!", "Your Pokemon look healthy. Healthy Pokemon sell for a LOT. Hand them over!", "The Boss said no witnesses. I say no problem!"],
            lose: ["What?! I'm gonna be scrubbing hideout floors for a month...", "Tch. Fine. But Team Rocket never forgets a face.", "You haven't seen the last of us! ...Probably."]
        },
        rocketf: {
            cls: 'Rocket Grunt', sprite: 'rocketgruntf', pay: 40, rocket: true, names: ['Tess', 'Viv', 'Roxy', 'Nell', 'Gwen', 'Mara'],
            roster: [[23], [52], [109], [88], [41], [509], [261], [434], [198, 25], [215, 28]],
            intro: ["Ugh, a do-gooder. Let me guess, you're here to 'save the Pokemon'?", "Stop right there! Team Rocket business. Kids keep out!", "Cute team. They'd look even cuter in a Team Rocket cage!", "I've got a promotion riding on this. Out of my way!"],
            lose: ["Hmph! The Boss won't hear about this from ME.", "You got lucky. Next time I'm bringing friends.", "This is SO not in my job description."]
        }
    };
    // How often each class shows up in each area
    const TRAINER_AREAS = {
        meadow: { youngster: 4, lass: 3, bugcatcher: 2, birdkeeper: 1 },
        forest: { bugcatcher: 4, lass: 2, youngster: 2, birdkeeper: 1 },
        coast: { fisherman: 4, beauty: 2, birdkeeper: 2, youngster: 1 },
        canyon: { hiker: 4, blackbelt: 2, youngster: 1, birdkeeper: 1 },
        marsh: { fisherman: 2, bugcatcher: 2, gentleman: 2, hiker: 1, lass: 1 },
        snow: { hiker: 3, blackbelt: 3, beauty: 2 },
        night: { gentleman: 2, beauty: 2, lass: 2, blackbelt: 1, youngster: 1 },
        cave: { hiker: 4, blackbelt: 2, gentleman: 1 },
        hollow: { rocket: 5, rocketf: 4, hiker: 1, blackbelt: 1 }
    };

    // A species at the stage it would be for a trainer's Pokemon of this level
    function evolvedFor(id, level) {
        let cur = id;
        for (let i = 0; i < 3; i++) {
            const evo = (PD.species[cur].evo || []).find(e =>
                (e.trigger === 'level-up' && e.level && level >= e.level) ||
                (e.trigger === 'use-item' && level >= 32) ||
                (e.trigger === 'trade' && level >= 38));
            if (!evo) break;
            cur = evo.to;
        }
        return cur;
    }

    // ------------------------------------------------------------------ side requests
    // goal types: catch (in this area, optional types), trainers (beat N here),
    // search (find N hidden items here), level (lead at least this level)
    const REQUESTS = {
        meadow: [
            { who: 'lass', name: 'LASS AMY', goal: { type: 'catch', types: ['bug'], count: 1 }, label: 'Catch a Bug-type for Amy\'s brother',
                ask: ["Excuse me! My little brother is too scared to go into the grass.", "He's never seen a Bug Pokemon up close. Could you catch one and show him?"],
                thanks: ["You caught one! Look at him, he's not scared at all now!", "Here, these are for you. Thank you so much!"], reward: { item: 'pokeballs', qty: 3 } },
            { who: 'youngster', name: 'YOUNGSTER TED', goal: { type: 'trainers', count: 2 }, label: 'Beat 2 trainers in the meadow',
                ask: ["Everyone around here says they're the toughest trainer in the meadow.", "Bet you can't beat two of them! If you do, I'll give you my allowance."],
                thanks: ["You actually did it?! Wow. A deal's a deal..."], reward: { money: 500 } },
            { who: 'birdkeeper', name: 'BIRD KEEPER PIA', goal: { type: 'search', count: 2 }, label: 'Search the grass for Pia\'s lost supplies',
                ask: ["The lights spooked my Pidgey and it scattered my supplies all over the meadow!", "Could you SEARCH the grass and bring back anything you find?"],
                thanks: ["My supplies! Thank you. Keep the medicine, you'll need it more than me."], reward: { item: 'potions', qty: 3 } }
        ],
        forest: [
            { who: 'bugcatcher', name: 'BUG CATCHER SAM', goal: { type: 'catch', count: 2 }, label: 'Catch 2 Pokemon in the woods',
                ask: ["I'm writing a field guide to the woods, but the Pokemon keep running from me.", "Catch two Pokemon here so I can sketch them? Pleeease?"],
                thanks: ["Perfect! Hold still... done! My best drawings yet. Take these Great Balls!"], reward: { item: 'greatballs', qty: 2 } },
            { who: 'lass', name: 'LASS IVY', goal: { type: 'search', count: 2 }, label: 'Find Ivy\'s missing ribbons',
                ask: ["The wind blew my ribbons into the undergrowth. My Oddish was going to wear them in a contest!", "Could you SEARCH for them?"],
                thanks: ["You found them! Oddish, look! ...Here, please take this as thanks."], reward: { item: 'fullheals', qty: 2 } },
            { who: 'youngster', name: 'YOUNGSTER CAL', goal: { type: 'trainers', count: 2 }, label: 'Beat 2 trainers in the woods',
                ask: ["The Bug Catchers here never let me pass. They say I'm 'not buggy enough'.", "Beat two of them for me. Show them!"],
                thanks: ["Ha! Not so buggy now, are they? Here, take this!"], reward: { money: 800 } }
        ],
        coast: [
            { who: 'fisherman', name: 'FISHER GIL', goal: { type: 'catch', types: ['water'], count: 1 }, label: 'Catch a Water-type for Gil',
                ask: ["My grandson thinks every Water Pokemon is a Magikarp.", "Catch a Water-type here so I can show him how wrong he is!"],
                thanks: ["Look at that! He'll never doubt his grandpa again. Here, take these!"], reward: { item: 'superpotions', qty: 2 } },
            { who: 'beauty', name: 'BEAUTY CORA', goal: { type: 'search', count: 2 }, label: 'Find Cora\'s pearl in the sand',
                ask: ["I lost a pearl from my necklace somewhere on this beach!", "It was a gift. Could you SEARCH the sand for me?"],
                thanks: ["My pearl! You're a sweetheart. Please, take this reward."], reward: { money: 1000 } },
            { who: 'birdkeeper', name: 'BIRD KEEPER LOU', goal: { type: 'trainers', count: 3 }, label: 'Beat 3 trainers on the coast',
                ask: ["Team Eclipse scared off the beach crowd, and now the bored trainers are picking fights.", "Battle three of them and calm things down?"],
                thanks: ["Peace and quiet at last. These Great Balls are yours."], reward: { item: 'greatballs', qty: 3 } }
        ],
        canyon: [
            { who: 'hiker', name: 'HIKER DUNN', goal: { type: 'catch', types: ['rock', 'ground'], count: 1 }, label: 'Catch a Rock- or Ground-type',
                ask: ["A rockslide blocked my trail and my back's not what it used to be.", "Catch a Rock- or Ground-type here. They're great at moving boulders!"],
                thanks: ["Look at it go! Trail's clear. Take this Revive, it once saved my life."], reward: { item: 'revives', qty: 1 } },
            { who: 'blackbelt', name: 'BLACK BELT ROKU', goal: { type: 'trainers', count: 3 }, label: 'Beat 3 trainers in the canyon',
                ask: ["I train in this canyon to sharpen my spirit. But the trainers here are too soft.", "Defeat three of them. If you can, you are worthy of my gift."],
                thanks: ["Your spirit is sharp. Accept these, warrior."], reward: { item: 'superpotions', qty: 3 } },
            { who: 'hiker', name: 'HIKER OLGA', goal: { type: 'search', count: 3 }, label: 'Dig up 3 relics for Olga',
                ask: ["I'm cataloguing relics before Team Eclipse smashes them all.", "SEARCH the canyon floor. Bring me three relics and I'll trade you something special."],
                thanks: ["Splendid finds! Here, a Fire Stone. The ancients prized them."], reward: { item: 'fire-stone', qty: 1 } }
        ],
        marsh: [
            { who: 'gentleman', name: 'GENTLEMAN ROLF', goal: { type: 'catch', count: 2 }, label: 'Catch 2 Pokemon in the marsh',
                ask: ["The storm has scattered the marsh Pokemon far from their homes.", "If you catch two and care for them, they'll be safe from this weather."],
                thanks: ["Bless you. They'll be safe with you. Please take these Ultra Balls."], reward: { item: 'ultraballs', qty: 2 } },
            { who: 'fisherman', name: 'FISHER MOE', goal: { type: 'trainers', count: 3 }, label: 'Beat 3 trainers in the marsh',
                ask: ["Everyone's cranky in this rain. They keep challenging me while I'm fishing!", "Wear a few of them out for me, would ya?"],
                thanks: ["Finally, some quiet. Here's what I owe ya."], reward: { money: 1400 } },
            { who: 'bugcatcher', name: 'BUG CATCHER TOM', goal: { type: 'search', count: 2 }, label: 'Find Tom\'s jars in the reeds',
                ask: ["My collecting jars floated away in the flood!", "SEARCH the reeds for them? I'll give you my lucky stone."],
                thanks: ["My jars! Here's the stone. It's a Leaf Stone, I think?"], reward: { item: 'leaf-stone', qty: 1 } }
        ],
        snow: [
            { who: 'beauty', name: 'BEAUTY ELSA', goal: { type: 'catch', types: ['ice', 'water'], count: 1 }, label: 'Catch an Ice- or Water-type',
                ask: ["I'm painting Frostpeak, but my picture needs a Pokemon that loves the cold.", "Catch an Ice- or Water-type for me to paint?"],
                thanks: ["Gorgeous! Hold still... Perfect. Please take this Water Stone."], reward: { item: 'water-stone', qty: 1 } },
            { who: 'hiker', name: 'HIKER BJORN', goal: { type: 'trainers', count: 3 }, label: 'Beat 3 trainers on the mountain',
                ask: ["A storm's coming, and the trainers up here won't go home until someone beats them.", "Help me get them off the mountain before it hits!"],
                thanks: ["Everyone's heading down. You may have saved lives today."], reward: { item: 'hyperpotions', qty: 2 } },
            { who: 'blackbelt', name: 'BLACK BELT KAZU', goal: { type: 'level', level: 28 }, label: 'Bring a Lv 28+ lead Pokemon',
                ask: ["Only the strong train on Frostpeak. Come back when your lead Pokemon is Level 28 or higher.", "Then I will know you are serious."],
                thanks: ["Your lead has trained well. This Revive will keep it standing."], reward: { item: 'revives', qty: 1 } }
        ],
        night: [
            { who: 'lass', name: 'LASS LUNA', goal: { type: 'catch', types: ['ghost', 'psychic'], count: 1 }, label: 'Catch a Ghost- or Psychic-type',
                ask: ["They say Ghost and Psychic Pokemon dance under the full moon.", "I'm too scared to go look. Could you catch one and tell me what it's like?"],
                thanks: ["It's... actually kind of cute? Here, take this Moon Stone."], reward: { item: 'moon-stone', qty: 1 } },
            { who: 'gentleman', name: 'GENTLEMAN FELIX', goal: { type: 'search', count: 3 }, label: 'Find Felix\'s lost pocket watch',
                ask: ["I dropped my pocket watch somewhere on these plains. It belonged to my father.", "Would you SEARCH for it? The pieces must have scattered."],
                thanks: ["You found every piece. Thank you, truly. Please accept this."], reward: { money: 2000 } },
            { who: 'beauty', name: 'BEAUTY ROSA', goal: { type: 'trainers', count: 4 }, label: 'Beat 4 trainers on the plains',
                ask: ["Team Eclipse grunts keep sending trainers to block the road.", "Beat four of them and I'll make it worth your while."],
                thanks: ["Road's clear. These Ultra Balls are yours, darling."], reward: { item: 'ultraballs', qty: 3 } }
        ],
        cave: [
            { who: 'hiker', name: 'HIKER GRIM', goal: { type: 'catch', types: ['rock', 'ground'], count: 2 }, label: 'Catch 2 Rock- or Ground-types',
                ask: ["The tunnels are collapsing from all that violet energy.", "Catch two Rock- or Ground-types. They'll help shore up the walls!"],
                thanks: ["That'll hold! You've got a good heart. Take these Hyper Potions."], reward: { item: 'hyperpotions', qty: 3 } },
            { who: 'blackbelt', name: 'BLACK BELT IRA', goal: { type: 'trainers', count: 4 }, label: 'Beat 4 trainers in the cavern',
                ask: ["The deep cave is the final test of a fighter.", "Defeat four of the trainers who guard it."],
                thanks: ["You are ready for whatever waits below. Take this."], reward: { item: 'revives', qty: 1 } },
            { who: 'gentleman', name: 'GENTLEMAN OSWIN', goal: { type: 'search', count: 3 }, label: 'Gather 3 crystal samples',
                ask: ["I study the cave's crystals. They've started to glow violet, like the lights.", "SEARCH for three samples and I'll give you something rare."],
                thanks: ["Fascinating... Thank you. Here, a Thunder Stone from my collection."], reward: { item: 'thunder-stone', qty: 1 } }
        ],
        hollow: [
            { who: 'pokemonranger', name: 'RANGER SKYE', goal: { type: 'catch', types: ['dark'], count: 2 }, label: 'Catch 2 Dark-types before Team Rocket does',
                ask: ["Team Rocket is trapping every Dark-type in this valley.", "Catch two yourself. They'll be safer on your team than in a Rocket cage!"],
                thanks: ["Two fewer Pokemon for Team Rocket to sell. Take these Ultra Balls and keep it up!"], reward: { item: 'ultraballs', qty: 4 } },
            { who: 'hiker', name: 'HIKER MAGNUS', goal: { type: 'trainers', count: 4 }, label: 'Beat 4 trainers in the Hollow',
                ask: ["Rocket grunts chased me off my favorite trail.", "Beat four trainers out here and show them this valley isn't theirs."],
                thanks: ["Ha! They ran like Rattata. These Hyper Potions are yours."], reward: { item: 'hyperpotions', qty: 3 } },
            { who: 'scientistf', name: 'RESEARCHER ILSE', goal: { type: 'search', count: 3 }, label: 'Find 3 broken Shadow Collars',
                ask: ["Team Rocket puts collars on Dark-types to force them to obey.", "SEARCH for broken ones. If I can study them, maybe I can undo them."],
                thanks: ["These will help so much. Here, two Revives from my field kit."], reward: { item: 'revives', qty: 2 } }
        ]
    };

    // ------------------------------------------------------------------ area guide text
    const AREA_INFO = {
        meadow: { lore: "Rolling fields around Lumen Town, where Professor Oak's lab stands.", landmark: "Oak's Lab" },
        forest: { lore: 'Trees so old and tall that noon feels like dusk. Bug Pokemon thrive here.', landmark: 'Ranger Station' },
        coast: { lore: 'Tide pools, coral reefs and an old lighthouse that guides the boats home.', landmark: 'Azure Lighthouse' },
        canyon: { lore: 'Red cliffs carved with glyphs from a forgotten age.', landmark: 'Prism Ruins' },
        marsh: { lore: 'Foggy wetlands where the reeds grow taller than a person.', landmark: 'Storm Tower' },
        snow: { lore: 'A freezing summit. Legends say something sleeps beneath its lake.', landmark: 'Frozen Lake' },
        night: { lore: 'Open plains where the moon looks close enough to touch.', landmark: 'Moonstone Circle' },
        cave: { lore: "Glittering tunnels that lead down to the Prism's heart.", landmark: 'Prism Core' },
        hollow: { lore: 'A valley past the Crystal Cavern where the sun never quite rises. Dark-type Pokemon rule the dusk here.', landmark: 'Rocket Hideout' }
    };

    // Little anime-style partner moments while exploring ({partner}, {cry})
    const BANTER = {
        meadow: ['{cry} ({partner} rolls around in the soft grass, legs kicking happily.)', '{cry} ({partner} chases a butterfly in circles until it gets dizzy.)', '{cry} ({partner} sniffs a wildflower and sneezes.)'],
        forest: ['{cry} ({partner} freezes as a twig snaps... then pretends it was never scared.)', '{cry} ({partner} finds a perfect acorn and proudly shows it to you.)', '{cry} ({partner} stares up at the canopy, listening to the birdsong.)'],
        coast: ['{cry} ({partner} draws something in the wet sand. It might be you?)', '{cry} ({partner} runs from a wave, then runs right back toward it.)', '{cry} ({partner} watches a wild {wild} in a tide pool, tilting its head.)'],
        canyon: ['{cry} ({partner} shouts into the canyon and giggles at the echo.)', '{cry} ({partner} shelters in your shadow from the blazing sun.)', '{cry} ({partner} traces an old carving with great seriousness.)'],
        marsh: ['{cry} ({partner} shakes off rainwater... all over you.)', '{cry} ({partner} hops from lily pad to lily pad.)', '{cry} ({partner} huddles under your jacket during a thunderclap.)'],
        snow: ['{cry} ({partner} tries to catch snowflakes on its tongue.)', '{cry} ({partner} makes a tiny snow Pokemon and looks very pleased.)', '{cry} ({partner} presses close to you to stay warm.)'],
        night: ['{cry} ({partner} points at a shooting star!)', '{cry} ({partner} yawns, then insists it is not sleepy.)', '{cry} ({partner} watches the fireflies with wide, shining eyes.)'],
        cave: ['{cry} ({partner} taps a crystal and it rings like a bell.)', '{cry} ({partner} stays right beside you in the dark tunnels.)', '{cry} ({partner} admires its reflection in a glittering wall.)'],
        hollow: ['{cry} ({partner} stays close to you. Eyes glint in the dark trees, then vanish.)', '{cry} ({partner} growls softly at a shadow... which turns out to be a stump.)', '{cry} ({partner} sniffs a broken collar on the path and frowns.)']
    };

    // ------------------------------------------------------------------ generate
    function poolOk(area, pool) {
        const ids = pool.filter(([, r]) => r !== 'r').map(([id]) => id);
        const has = types => ids.filter(id => typesOf(id).some(t => types.includes(t))).length;
        if (area === 'coast') return has(['water']) >= 3;
        if (area === 'night') return has(['ghost', 'psychic', 'poison', 'normal', 'fairy']) >= 3;
        if (area === 'hollow') return has(['dark']) >= 5;
        return true;
    }

    function requestOk(req, pool) {
        if (req.goal.type !== 'catch' || !req.goal.types) return true;
        return pool.filter(([id, r]) => r !== 'r' && typesOf(id).some(t => req.goal.types.includes(t))).length >= 1;
    }

    // seed -> { id, pools, bosses, requests }. bosses: chosen team variant per chapter.
    function generate(seed, story) {
        const r = rng(seed);
        const pools = {};
        for (const area of ORDER) {
            const cand = CANDIDATES[area];
            let pool, tries = 0;
            do {
                const used = new Set();
                pool = [];
                for (const rar of ['c', 'u', 'r']) {
                    pickN(cand[rar].filter(id => !used.has(id)), cand.n[rar], r).forEach(id => { used.add(id); pool.push([id, rar]); });
                }
            } while (!poolOk(area, pool) && ++tries < 50);
            pools[area] = pool;
        }
        const bosses = (story || []).map(ch => Math.floor(r() * ((ch.boss.teams || ch.boss.options || [0]).length)));
        const requests = {};
        for (const area of ORDER) {
            const ok = REQUESTS[area].map((q, i) => i).filter(i => requestOk(REQUESTS[area][i], pools[area]));
            requests[area] = ok[Math.floor(r() * ok.length)];
        }
        return { seed, id: String(10000 + Math.floor(r() * 90000)), pools, bosses, requests };
    }

    return { ORDER, CANDIDATES, TRAINERS, TRAINER_AREAS, REQUESTS, AREA_INFO, BANTER, rng, newSeed, generate, evolvedFor };
})();
