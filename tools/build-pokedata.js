// Usage: node tools/build-pokedata.js   (needs Node 18+ and internet; responses are cached in the OS temp folder)
// Builds game/pokedata.js from PokeAPI: Gen 1 species with Let's Go Pikachu/Eevee
// level-up learnsets, real stats, EV yields, catch rates, growth rates,
// evolutions and full move data.
const fs = require('fs');
const path = require('path');

const OUT = process.argv[2] || path.join(__dirname, '..', 'game', 'pokedata.js');
const CACHE = path.join(require('os').tmpdir(), 'poke2d-api-cache');
fs.mkdirSync(CACHE, { recursive: true });
const VG = 'lets-go-pikachu-lets-go-eevee';
const FALLBACK_VG = ['firered-leafgreen', 'yellow'];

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
        while (i < items.length) {
            const idx = i++;
            out[idx] = await fn(items[idx], idx);
        }
    }));
    return out;
}

const en = list => (list.find(x => x.language.name === 'en') || {});
const idFromUrl = url => +url.replace(/\/$/, '').split('/').pop();

(async () => {
    const ids = Array.from({ length: 151 }, (_, i) => i + 1);
    const pokemon = await pool(ids, 8, id => get(`https://pokeapi.co/api/v2/pokemon/${id}`));
    const species = await pool(ids, 8, id => get(`https://pokeapi.co/api/v2/pokemon-species/${id}`));
    const chainUrls = [...new Set(species.map(s => s.evolution_chain.url))];
    const chains = await pool(chainUrls, 8, u => get(u));

    // evolutions: from -> [{to, trigger, level, item}]
    const evo = {};
    const walk = node => {
        const from = idFromUrl(node.species.url);
        for (const next of node.evolves_to) {
            const to = idFromUrl(next.species.url);
            if (from <= 151 && to <= 151) {
                const d = next.evolution_details[0] || {};
                const e = { to, trigger: d.trigger ? d.trigger.name : 'level-up' };
                if (d.min_level) e.level = d.min_level;
                if (d.item) e.item = d.item.name;
                if (d.min_happiness) e.happiness = d.min_happiness;
                (evo[from] = evo[from] || []).push(e);
            }
            walk(next);
        }
    };
    chains.forEach(c => walk(c.chain));

    const moveNames = new Set();
    const out = { version: VG, species: {}, moves: {} };
    pokemon.forEach((p, i) => {
        const s = species[i];
        let learn = [];
        for (const vg of [VG, ...FALLBACK_VG]) {
            learn = [];
            for (const m of p.moves) {
                for (const v of m.version_group_details) {
                    if (v.version_group.name === vg && v.move_learn_method.name === 'level-up') learn.push([v.level_learned_at, m.move.name]);
                }
            }
            if (learn.length) break;
        }
        learn.sort((a, b) => a[0] - b[0] || a[1].localeCompare(b[1]));
        learn.forEach(([, m]) => moveNames.add(m));
        const stat = n => p.stats.find(x => x.stat.name === n);
        const order = ['hp', 'attack', 'defense', 'special-attack', 'special-defense', 'speed'];
        out.species[p.id] = {
            id: p.id,
            name: en(s.names).name || p.name,
            types: p.types.slice().sort((a, b) => a.slot - b.slot).map(t => t.type.name),
            base: order.map(n => stat(n).base_stat),
            ev: order.map(n => stat(n).effort),
            exp: p.base_experience,
            rate: s.capture_rate,
            growth: s.growth_rate.name,
            genus: en(s.genera).genus || '',
            h: p.height,
            w: p.weight,
            gender: s.gender_rate,
            happy: s.base_happiness,
            legend: s.is_legendary || s.is_mythical,
            evo: evo[p.id] || [],
            learn
        };
    });

    const moves = await pool([...moveNames], 8, n => get(`https://pokeapi.co/api/v2/move/${n}`));
    for (const m of moves) {
        const meta = m.meta || {};
        out.moves[m.name] = {
            name: en(m.names).name || m.name,
            type: m.type.name,
            power: m.power,
            acc: m.accuracy,
            pp: m.pp,
            pri: m.priority,
            cls: m.damage_class.name,
            cat: meta.category ? meta.category.name : 'unique',
            ail: meta.ailment ? meta.ailment.name : 'none',
            ailCh: meta.ailment_chance || 0,
            crit: meta.crit_rate || 0,
            drain: meta.drain || 0,
            heal: meta.healing || 0,
            flinch: meta.flinch_chance || 0,
            minH: meta.min_hits || null,
            maxH: meta.max_hits || null,
            minT: meta.min_turns || null,
            maxT: meta.max_turns || null,
            statCh: meta.stat_chance || 0,
            stats: (m.stat_changes || []).map(c => [c.stat.name, c.change]),
            target: m.target.name,
            effCh: m.effect_chance || 0
        };
    }

    const js = '// Generated from PokeAPI (pokeapi.co). Gen 1 species, Let\'s Go Pikachu/Eevee level-up learnsets.\n' +
        '// Do not edit by hand: regenerate with the data builder.\nwindow.PokeData = ' + JSON.stringify(out) + ';\n';
    fs.writeFileSync(OUT, js);
    const cats = {};
    for (const [k, m] of Object.entries(out.moves)) (cats[m.cat] = cats[m.cat] || []).push(k);
    console.log('species', Object.keys(out.species).length, 'moves', Object.keys(out.moves).length, 'bytes', js.length);
    for (const [c, list] of Object.entries(cats)) console.log(c, list.length, list.join(' '));
})().catch(e => { console.error(e); process.exit(1); });
