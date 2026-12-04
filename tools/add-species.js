// Usage: node tools/add-species.js   (needs Node 18+ and internet; responses are cached in the OS temp folder)
// Adds the post-Kanto species the game uses (mostly Dark types for the Shadow
// Hollow region and Team Rocket) to game/pokedata.js, which tools/build-pokedata.js
// generates with the 151 Kanto species. Run it again after rebuilding that file.
// Learnsets come from the newest game that has the species, and keep only moves
// the battle engine can carry out.
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const FILE = path.join(__dirname, '..', 'game', 'pokedata.js');
const CACHE = path.join(require('os').tmpdir(), 'poke2d-api-cache');
fs.mkdirSync(CACHE, { recursive: true });

const EXTRA = [
    197,            // Umbreon (Eevee at night, with high friendship)
    198, 215,       // Murkrow, Sneasel
    228, 229,       // Houndour, Houndoom
    246, 247, 248,  // Larvitar line
    261, 262,       // Poochyena, Mightyena
    302, 359,       // Sableye, Absol
    434, 435, 442,  // Stunky, Skuntank, Spiritomb
    509, 510,       // Purrloin, Liepard
    551, 552, 553,  // Sandile line
    559, 560,       // Scraggy, Scrafty
    570, 571,       // Zorua, Zoroark
    624, 625,       // Pawniard, Bisharp
    633, 634, 635   // Deino line
];
const VGS = ['ultra-sun-ultra-moon', 'sun-moon', 'omega-ruby-alpha-sapphire', 'x-y', 'black-2-white-2',
    'black-white', 'heartgold-soulsilver', 'platinum'];

// what the battle engine (game/battle.js) knows how to run
const AILMENTS = ['none', 'paralysis', 'sleep', 'poison', 'burn', 'freeze', 'confusion', 'trap', 'leech-seed', 'yawn'];
const DAMAGE_CATS = ['damage', 'damage-ailment', 'damage-lower', 'damage-raise', 'damage-heal', 'ohko'];
const BY_KEY = ['protect', 'focus-energy', 'encore', 'disable', 'taunt', 'rest', 'substitute', 'haze', 'light-screen',
    'reflect', 'mist', 'roar', 'whirlwind', 'splash', 'metronome', 'mimic', 'transform', 'conversion', 'teleport'];
// moves with power whose real effect the engine lacks, so they would play wrong
const SKIP = ['fake-out', 'feint', 'focus-punch', 'sky-drop', 'belch', 'last-resort', 'synchronoise', 'uproar',
    'future-sight', 'doom-desire', 'giga-impact', 'roar-of-time', 'blast-burn', 'hydro-cannon', 'frenzy-plant',
    'rock-wrecker', 'shadow-force', 'phantom-force', 'bounce', 'dive', 'solar-blade', 'sucker-punch', 'snore'];

async function get(url) {
    const key = path.join(CACHE, url.replace(/[^a-z0-9]+/gi, '_') + '.json');
    if (fs.existsSync(key)) return JSON.parse(fs.readFileSync(key, 'utf8'));
    for (let attempt = 0; attempt < 5; attempt++) {
        try {
            const res = await fetch(url, { headers: { 'User-Agent': 'poke2d-data-builder' } });
            if (!res.ok) throw new Error(res.status + ' ' + url);
            const json = await res.json();
            fs.writeFileSync(key, JSON.stringify(json));
            return json;
        } catch (e) {
            if (attempt === 4) throw e;
            await new Promise(r => setTimeout(r, 800 * (attempt + 1)));
        }
    }
}
async function pool(items, n, fn) {
    const out = new Array(items.length);
    let i = 0;
    await Promise.all(Array.from({ length: n }, async () => {
        while (i < items.length) { const idx = i++; out[idx] = await fn(items[idx], idx); }
    }));
    return out;
}
const en = list => (list.find(x => x.language.name === 'en') || {});
const idFromUrl = url => +url.replace(/\/$/, '').split('/').pop();

function moveData(m) {
    const meta = m.meta || {};
    return {
        name: en(m.names).name || m.name, type: m.type.name, power: m.power, acc: m.accuracy, pp: m.pp,
        pri: m.priority, cls: m.damage_class.name, cat: meta.category ? meta.category.name : 'unique',
        ail: meta.ailment ? meta.ailment.name : 'none', ailCh: meta.ailment_chance || 0, crit: meta.crit_rate || 0,
        drain: meta.drain || 0, heal: meta.healing || 0, flinch: meta.flinch_chance || 0,
        minH: meta.min_hits || null, maxH: meta.max_hits || null, minT: meta.min_turns || null, maxT: meta.max_turns || null,
        statCh: meta.stat_chance || 0, stats: (m.stat_changes || []).map(c => [c.stat.name, c.change]),
        target: m.target.name, effCh: m.effect_chance || 0
    };
}
function usable(key, d) {
    if (BY_KEY.includes(key)) return true;
    if (SKIP.includes(key) || !AILMENTS.includes(d.ail)) return false;
    if (DAMAGE_CATS.includes(d.cat)) return d.power != null || d.cat === 'ohko';
    if (d.cat === 'net-good-stats') return d.stats.length > 0;
    if (d.cat === 'heal') return d.heal > 0;
    if (d.cat === 'ailment') return d.ail !== 'none';
    return false;
}

(async () => {
    const src = fs.readFileSync(FILE, 'utf8');
    const ctx = { window: {} };
    vm.runInNewContext(src, ctx);
    const PD = ctx.window.PokeData;
    for (const id of Object.keys(PD.species)) if (+id > 151) delete PD.species[id];

    const pokemon = await pool(EXTRA, 6, id => get(`https://pokeapi.co/api/v2/pokemon/${id}`));
    const species = await pool(EXTRA, 6, id => get(`https://pokeapi.co/api/v2/pokemon-species/${id}`));
    const chains = await pool([...new Set(species.map(s => s.evolution_chain.url))], 6, u => get(u));
    const known = new Set([...Object.keys(PD.species).map(Number), ...EXTRA]);

    const evo = {};
    const walk = node => {
        const from = idFromUrl(node.species.url);
        for (const next of node.evolves_to) {
            const to = idFromUrl(next.species.url);
            if (EXTRA.includes(to) && known.has(from)) {
                const d = next.evolution_details.find(x => x.trigger && x.trigger.name === 'level-up') || next.evolution_details[0] || {};
                const e = { to, trigger: d.trigger ? d.trigger.name : 'level-up' };
                if (d.min_level) e.level = d.min_level;
                if (d.item) e.item = d.item.name;
                if (d.min_happiness) e.happiness = d.min_happiness;
                if (d.time_of_day) e.time = d.time_of_day;
                (evo[from] = evo[from] || []).push(e);
            }
            walk(next);
        }
    };
    chains.forEach(c => walk(c.chain));

    // learnsets: newest game that has the species, level-up only
    const learnRaw = pokemon.map(p => {
        for (const vg of VGS) {
            const out = [];
            for (const m of p.moves) for (const v of m.version_group_details) {
                if (v.version_group.name === vg && v.move_learn_method.name === 'level-up') out.push([v.level_learned_at, m.move.name]);
            }
            if (out.length) return out;
        }
        return [];
    });
    const fresh = [...new Set(learnRaw.flat().map(([, k]) => k))].filter(k => !PD.moves[k]);
    const fetched = await pool(fresh, 8, k => get(`https://pokeapi.co/api/v2/move/${k}`));
    const dropped = new Set();
    fetched.forEach(m => { const d = moveData(m); if (usable(m.name, d)) PD.moves[m.name] = d; else dropped.add(m.name); });

    pokemon.forEach((p, i) => {
        const s = species[i];
        const seen = new Set();
        const learn = learnRaw[i].filter(([lv, k]) => PD.moves[k] && !seen.has(lv + k) && seen.add(lv + k))
            .sort((a, b) => a[0] - b[0] || a[1].localeCompare(b[1]));
        const stat = n => p.stats.find(x => x.stat.name === n);
        const order = ['hp', 'attack', 'defense', 'special-attack', 'special-defense', 'speed'];
        PD.species[p.id] = {
            id: p.id, name: en(s.names).name || p.name,
            types: p.types.slice().sort((a, b) => a.slot - b.slot).map(t => t.type.name),
            base: order.map(n => stat(n).base_stat), ev: order.map(n => stat(n).effort),
            exp: p.base_experience, rate: s.capture_rate, growth: s.growth_rate.name,
            genus: en(s.genera).genus || '', h: p.height, w: p.weight, gender: s.gender_rate,
            happy: s.base_happiness, legend: s.is_legendary || s.is_mythical,
            evo: (evo[p.id] || []).filter(e => known.has(e.to)), learn
        };
    });
    // Kanto species that evolve into an added one (Eevee -> Umbreon)
    for (const [from, list] of Object.entries(evo)) {
        if (+from > 151) continue;
        const sp = PD.species[from];
        sp.evo = sp.evo.filter(e => !EXTRA.includes(e.to)).concat(list);
    }

    const js = '// Generated from PokeAPI (pokeapi.co). Gen 1 species with Let\'s Go Pikachu/Eevee level-up learnsets,\n' +
        '// plus the later species added by tools/add-species.js.\n' +
        '// Do not edit by hand: regenerate with the data builders.\nwindow.PokeData = ' + JSON.stringify(PD) + ';\n';
    fs.writeFileSync(FILE, js);
    console.log('species', Object.keys(PD.species).length, 'moves', Object.keys(PD.moves).length, 'bytes', js.length);
    console.log('added moves', fresh.filter(k => PD.moves[k]).join(' '));
    console.log('dropped', [...dropped].join(' '));
    for (const id of EXTRA) {
        const sp = PD.species[id];
        console.log(id, sp.name, sp.types.join('/'), 'evo', JSON.stringify(sp.evo), 'moves', sp.learn.length);
    }
    console.log('Eevee evo', JSON.stringify(PD.species[133].evo));
})().catch(e => { console.error(e); process.exit(1); });
