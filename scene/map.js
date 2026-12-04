// Region map: a generated pixel-art island. Every area is its own biome with a
// hand-drawn landmark, dirt roads (plus a sea route and a bridge) link the areas
// in story order, and drifting clouds hide the places you haven't reached yet.
(function (SK) {
    'use strict';

    const W = 480, H = 300;          // map size in map pixels
    const NS = 320 / W;              // noise scale (keeps the island's shape)

    // Area centres (where the markers sit) and how far each area's land reaches
    const AREAS = {
        meadow: { x: 178, y: 188, r: 70 },
        forest: { x: 116, y: 116, r: 64 },
        coast: { x: 76, y: 222, r: 50 },
        canyon: { x: 228, y: 232, r: 56 },
        marsh: { x: 304, y: 176, r: 58 },
        snow: { x: 262, y: 82, r: 62 },
        night: { x: 370, y: 110, r: 60 },
        cave: { x: 410, y: 210, r: 56 },
        hollow: { x: 352, y: 256, r: 46 }
    };
    const ORDER = ['meadow', 'forest', 'coast', 'canyon', 'marsh', 'snow', 'night', 'cave', 'hollow'];

    // Ground colours: [base, shade, light]; cliff: [face, rim]
    const BIOME = {
        meadow: { tones: ['#7fcf5a', '#62b246', '#a2e077'], beach: 'sand' },
        forest: { tones: ['#4c9c46', '#377e36', '#64b257'], beach: 'sand' },
        coast: { tones: ['#ead79c', '#d6bd84', '#f7e8b8'], beach: 'sand' },
        canyon: { tones: ['#e3a466', '#cb7f4c', '#f2c58e'], beach: 'sand', cliff: ['#9a5434', '#f8d6a4'] },
        marsh: { tones: ['#7b9c62', '#5f8050', '#95b67b'], beach: 'mud' },
        snow: { tones: ['#e9f1fa', '#c9d9eb', '#ffffff'], beach: 'snow', cliff: ['#93a8c4', '#ffffff'] },
        night: { tones: ['#3c6c5a', '#2b5249', '#4f8669'], beach: 'rock' },
        cave: { tones: ['#8c809a', '#6c627a', '#aa9eb8'], beach: 'rock', cliff: ['#4a4258', '#c4bad0'] },
        hollow: { tones: ['#4e3e5e', '#3c2e4c', '#62507a'], beach: 'rock' }
    };
    const BEACH = { sand: ['#f2dca2', '#d9b97a'], mud: ['#b8b07a', '#8f8a5c'], snow: ['#dde9f5', '#b4c6da'], rock: ['#8a8096', '#655c72'] };
    const SEA = { foam: '#e4f7ff', shallow: '#7cccf0', mid: '#55b0e6', deep: '#3a90d8', deeper: '#3286cf', wave: '#9ad8f6' };
    const INK = '#2a2420';

    // Story landmarks, placed beside each area's marker
    const LANDMARKS = {
        meadow: { dx: -32, dy: -20, name: "Oak's Lab" },
        forest: { dx: -30, dy: -22, name: 'Ranger Station' },
        coast: { dx: -26, dy: -12, name: 'Azure Lighthouse' },
        canyon: { dx: 32, dy: -6, name: 'Prism Ruins' },
        marsh: { dx: 30, dy: -18, name: 'Storm Tower' },
        snow: { dx: 32, dy: 22, name: 'Frozen Lake' },
        night: { dx: 28, dy: -22, name: 'Moonstone Circle' },
        cave: { dx: 26, dy: 24, name: 'Prism Core' },
        hollow: { dx: -24, dy: -6, name: 'Rocket Hideout' }
    };
    for (const k in LANDMARKS) {
        LANDMARKS[k].x = AREAS[k].x + LANDMARKS[k].dx;
        LANDMARKS[k].y = AREAS[k].y + LANDMARKS[k].dy;
    }
    const POND = { x: AREAS.marsh.x - 20, y: AREAS.marsh.y + 16 };

    // ---------------------------------------------------------------- noise
    function hash(x, y, s) {
        let h = (x * 374761393 + y * 668265263 + s * 1442695041) | 0;
        h = Math.imul(h ^ (h >>> 13), 1274126177);
        return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
    }
    function vnoise(x, y, scale, seed) {
        const gx = x / scale, gy = y / scale;
        const x0 = Math.floor(gx), y0 = Math.floor(gy);
        const fx = gx - x0, fy = gy - y0;
        const sm = t => t * t * (3 - 2 * t);
        const a = hash(x0, y0, seed), b = hash(x0 + 1, y0, seed), c = hash(x0, y0 + 1, seed), d = hash(x0 + 1, y0 + 1, seed);
        const u = sm(fx), v = sm(fy);
        return (a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v;
    }
    const fbm = (x, y, seed) => (vnoise(x, y, 28, seed) + 0.5 * vnoise(x, y, 13, seed + 7) + 0.25 * vnoise(x, y, 6, seed + 13)) / 1.75;
    const f = (x, y, s) => fbm(x * NS, y * NS, s);

    // ---------------------------------------------------------------- routes
    function curve(a, b, i) {
        const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
        const nx = -(b.y - a.y), ny = b.x - a.x;
        const len = Math.hypot(nx, ny) || 1;
        const bend = (i % 2 ? 1 : -1) * 15;
        return { x: mx + (nx / len) * bend, y: my + (ny / len) * bend };
    }
    function bezier(a, c, b, step = 1) {
        const pts = [];
        const steps = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / step);
        for (let s = 0; s <= steps; s++) {
            const t = s / steps, u = 1 - t;
            pts.push({ x: u * u * a.x + 2 * u * t * c.x + t * t * b.x, y: u * u * a.y + 2 * u * t * c.y + t * t * b.y });
        }
        return pts;
    }
    const routePoints = (a, b, i) => bezier(a, curve(a, b, i), b);

    // ---------------------------------------------------------------- build (once)
    let built = null;

    function build() {
        const N = W * H, keys = ORDER;
        const area = new Int8Array(N).fill(-1);   // which area owns each land pixel
        const alt = new Int8Array(N);             // the runner-up (for soft biome edges)
        const gap = new Float32Array(N);          // how clearly the owner won
        const hgt = new Float32Array(N);          // height (for cliffs)

        for (let y = 0; y < H; y++) {
            for (let x = 0; x < W; x++) {
                let land = -1, best = 1e9, second = 1e9, bk = 0, sk = 0;
                for (let k = 0; k < keys.length; k++) {
                    const a = AREAS[keys[k]];
                    const dist = Math.hypot(x - a.x, y - a.y);
                    land = Math.max(land, 1 - dist / a.r);
                    const score = dist / a.r + (f(x, y, 31 + k) - 0.5) * 0.45;
                    if (score < best) { second = best; sk = bk; best = score; bk = k; }
                    else if (score < second) { second = score; sk = k; }
                }
                land += (f(x, y, 3) - 0.5) * 0.55;
                const e = Math.min(x, y, W - 1 - x, H - 1 - y);
                if (e < 26) land -= ((26 - e) / 26) * 0.7; // keep a ring of sea around the island
                const i = y * W + x;
                hgt[i] = land;
                if (land > 0) { area[i] = bk; alt[i] = sk; gap[i] = second - best; }
            }
        }
        const isLand = i => area[i] >= 0;

        // distance to the shoreline, measured on both sides (flood fill)
        const sd = new Uint8Array(N);
        const q = new Int32Array(N);
        let qh = 0, qt = 0;
        for (let y = 0; y < H; y++) {
            for (let x = 0; x < W; x++) {
                const i = y * W + x, l = isLand(i);
                if ((x > 0 && isLand(i - 1) !== l) || (x < W - 1 && isLand(i + 1) !== l) || (y > 0 && isLand(i - W) !== l) || (y < H - 1 && isLand(i + W) !== l)) {
                    sd[i] = 1; q[qt++] = i;
                }
            }
        }
        while (qh < qt) {
            const i = q[qh++], x = i % W, d = sd[i], l = isLand(i);
            if (d >= 40) continue;
            const nb = [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i - W, i + W];
            for (const j of nb) {
                if (j < 0 || j >= N || sd[j] || isLand(j) !== l) continue;
                sd[j] = d + 1; q[qt++] = j;
            }
        }
        for (let i = 0; i < N; i++) if (!sd[i]) sd[i] = 41;

        // ---- ground and sea
        const base = SK.makeCanvas(W, H);
        const g = base.getContext('2d');
        const img = g.createImageData(W, H);
        const d = img.data;
        const put = (i, hex) => { const c = SK.hex(hex); d[i * 4] = c[0]; d[i * 4 + 1] = c[1]; d[i * 4 + 2] = c[2]; d[i * 4 + 3] = 255; };
        const lv = i => Math.floor(hgt[i] * 4.2);
        for (let y = 0; y < H; y++) {
            for (let x = 0; x < W; x++) {
                const i = y * W + x, bay = SK.bayer(x, y), s = sd[i];
                if (!isLand(i)) {
                    let c;
                    if (s === 1) c = bay > 0.3 ? SEA.foam : SEA.shallow;
                    else if (s <= 3) c = SEA.shallow;
                    else if (s === 4) c = bay > 0.5 ? SEA.shallow : SEA.mid;
                    else if (s <= 9) c = SEA.mid;
                    else if (s <= 11) c = bay > (s - 9) / 3 ? SEA.mid : SEA.deep;
                    else c = f(x, y, 91) + (bay - 0.5) * 0.14 > 0.6 ? SEA.deeper : SEA.deep;
                    put(i, c);
                    continue;
                }
                const k = area[i];
                const kk = gap[i] < 0.1 * bay ? alt[i] : k;    // dithered blend between biomes
                const B = BIOME[keys[kk]];
                const t = f(x, y, 57 + kk * 5) + (bay - 0.5) * 0.2;
                let c = t < 0.38 ? B.tones[1] : t > 0.64 ? B.tones[2] : B.tones[0];
                // terraced cliffs in the mountains and the canyon
                if (B.cliff && s > 3 && y > 1 && y < H - 1) {
                    const L0 = lv(i);
                    if (lv(i - W) > L0 || lv(i - 2 * W) > L0) c = B.cliff[0];
                    else if (lv(i + W) < L0) c = B.cliff[1];
                }
                // beaches and rocky shores
                if (s <= 3) {
                    const bc = BEACH[BIOME[keys[k]].beach];
                    if (s === 1) c = bc[1];
                    else if (s === 2 || bay > 0.5) c = bc[0];
                }
                put(i, c);
            }
        }
        g.putImageData(img, 0, 0);

        const px = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
        const blocked = new Uint8Array(N);
        const mark = (arr, cx, cy, r) => {
            for (let y = Math.max(0, Math.floor(cy - r)); y <= Math.min(H - 1, Math.ceil(cy + r)); y++)
                for (let x = Math.max(0, Math.floor(cx - r)); x <= Math.min(W - 1, Math.ceil(cx + r)); x++)
                    if ((x - cx) ** 2 + (y - cy) ** 2 <= r * r) arr[y * W + x] = 1;
        };
        const disc = (cx, cy, r, c, arr) => {
            for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++)
                for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++)
                    if ((x - cx) ** 2 + (y - cy) ** 2 <= r * r && x >= 0 && y >= 0 && x < W && y < H) { px(x, y, 1, 1, c); if (arr) arr[y * W + x] = 1; }
        };
        const ellipse = (cx, cy, rx, ry, fn) => {
            for (let y = Math.floor(cy - ry - 1); y <= Math.ceil(cy + ry + 1); y++)
                for (let x = Math.floor(cx - rx - 1); x <= Math.ceil(cx + rx + 1); x++) {
                    const v = ((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2;
                    if (v <= 1.35) fn(x, y, v);
                }
        };
        const r = SK.rng(1234);
        const L = LANDMARKS;

        // ---- river from the Frozen Lake down to the marsh pond
        const river = new Uint8Array(N);
        const riverPts = bezier(L.snow, { x: L.snow.x + 24, y: (L.snow.y + POND.y) / 2 + 6 }, POND, 0.7);
        riverPts.forEach(p => disc(p.x, p.y, 2.3, '#3f7fb4', river));
        riverPts.forEach(p => disc(p.x, p.y, 1.2, '#62b6ea'));
        riverPts.forEach((p, j) => { if (j % 9 === 0) px(Math.round(p.x), Math.round(p.y), 1, 1, '#bfe8fb'); });
        ellipse(POND.x, POND.y, 11, 6, (x, y, v) => px(x, y, 1, 1, v > 0.8 ? '#3a5a48' : v < 0.3 && y < POND.y ? '#8ccbe8' : '#4f8fb4'));
        [[-5, 1], [3, -2], [6, 2]].forEach(([dx, dy]) => { px(POND.x + dx, POND.y + dy, 2, 1, '#5aa04a'); px(POND.x + dx, POND.y + dy + 1, 1, 1, '#3f7a34'); });
        mark(blocked, POND.x, POND.y, 13);
        riverPts.forEach(p => mark(blocked, p.x, p.y, 4));

        // ---- roads between the areas (sea route over water, bridge over the river)
        const routes = [];
        ORDER.forEach((key, i) => { if (i) routes[i] = routePoints(AREAS[ORDER[i - 1]], AREAS[key], i); });
        routes.forEach(pts => pts && pts.forEach(p => {
            const x = Math.round(p.x), y = Math.round(p.y), i = y * W + x;
            if (isLand(i)) px(x - 2, y - 2, 4, 4, river[i] ? '#4a2e18' : '#ad8858');
        }));
        routes.forEach(pts => pts && pts.forEach((p, j) => {
            const x = Math.round(p.x), y = Math.round(p.y), i = y * W + x;
            if (isLand(i)) px(x - 1, y - 1, 2, 2, river[i] ? '#b07a44' : '#ead4a2');
            else if (j % 7 < 3) px(x, y, 1, 1, '#f4fcff');
            mark(blocked, x, y, 4);
        }));
        // little clearings where every road meets an area
        ORDER.forEach(key => {
            const a = AREAS[key];
            disc(a.x, a.y, 7.5, '#ad8858');
            disc(a.x, a.y, 6.5, '#ead4a2');
            mark(blocked, a.x, a.y, 14);
        });
        for (const k in L) mark(blocked, L[k].x, L[k].y - 4, k === 'meadow' ? 26 : 17);

        // ---- scenery, drawn back to front
        const deco = [];
        const occ = new Uint8Array(N);
        function scatter(key, n, space, fn, minSd = 4) {
            const a = AREAS[key], k = keys.indexOf(key);
            let placed = 0, tries = 0;
            while (placed < n && tries < n * 50) {
                tries++;
                const x = Math.round(a.x + (r() - 0.5) * a.r * 2.2), y = Math.round(a.y + (r() - 0.5) * a.r * 2);
                if (x < 4 || y < 12 || x >= W - 4 || y >= H - 3) continue;
                const i = y * W + x;
                if (area[i] !== k || sd[i] < minSd || blocked[i] || occ[i]) continue;
                deco.push({ y, x, fn });
                mark(occ, x, y, space);
                placed++;
            }
        }
        const shadow = (x, y, w) => px(x - (w >> 1), y + 1, w, 1, 'rgba(20,30,20,0.22)');
        function tree(x, y, P) {
            shadow(x, y, 8);
            px(x, y - 1, 1, 2, P[4]);
            for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
                const dd = Math.hypot(dx, dy * 1.12);
                if (dd > 4.3) continue;
                px(x + dx, y - 6 + dy, 1, 1, dd > 3.4 ? P[0] : dx + dy < -2 ? P[3] : dx + dy > 2 ? P[1] : P[2]);
            }
        }
        const PINE = [0, 1, 1, 2, 1, 2, 3, 2, 3, 4];
        function pine(x, y, P, snowy) {
            shadow(x, y, 8);
            const top = y - 1 - PINE.length;
            px(x, top - 1, 1, 1, P[0]);
            PINE.forEach((hw, i) => {
                const yy = top + i;
                px(x - hw - 1, yy, 1, 1, P[0]); px(x + hw + 1, yy, 1, 1, P[0]);
                for (let dx = -hw; dx <= hw; dx++) px(x + dx, yy, 1, 1, dx < 0 ? P[2] : P[1]);
                if (snowy && (i === 1 || i === 4 || i === 7)) px(x - hw, yy, hw + 1, 1, '#ffffff');
            });
            px(x - 4, y - 1, 9, 1, P[0]);
            px(x, y - 1, 1, 2, P[3]);
        }
        // rounded hills: snow-capped on Frostpeak, bare rock around the cavern
        function hill(x, y, w, h, P, snow) {
            const inside = (xx, yy) => yy <= y && ((xx + 0.5 - x) / w) ** 2 + ((yy + 0.5 - y - 0.5) / h) ** 2 <= 1;
            px(x - w, y + 1, 2 * w + 1, 1, 'rgba(20,20,40,0.22)');
            ellipse(x, y + 0.5, w, h, (xx, yy) => {
                if (!inside(xx, yy)) return;
                // a 1-pixel outline all the way round, whatever the hill's size
                if (yy === y || !inside(xx - 1, yy) || !inside(xx + 1, yy) || !inside(xx, yy - 1)) { px(xx, yy, 1, 1, P[0]); return; }
                const dx = (xx + 0.5 - x) / w, dy = (yy + 0.5 - y) / h;
                const lit = -(dx * 0.65 + dy * 0.75);
                let c = lit > 0.62 ? P[3] : lit < 0.12 ? P[2] : P[1];
                if (snow && dy < -0.42 + ((xx & 1) ? 0.08 : 0) - Math.abs(dx) * 0.2) c = dx < 0.15 ? '#ffffff' : '#d4e0ee';
                else if (!snow && (xx * 7 + yy * 13) % 17 === 0) c = P[2];
                px(xx, yy, 1, 1, c);
            });
        }
        // a flat-topped butte with striped rock layers
        function mesa(x, y, w, h) {
            const top = y - h, half = i => Math.round(w / 2 - 2 + (i / Math.max(1, h - 1)) * 2);
            px(x - half(h - 1) - 1, y + 1, 2 * half(h - 1) + 3, 1, 'rgba(60,20,10,0.25)');
            px(x - half(0), top - 1, 2 * half(0) + 1, 1, '#5a2e1e');
            for (let i = 0; i < h; i++) {
                const yy = top + i, hw = half(i);
                px(x - hw - 1, yy, 2 * hw + 3, 1, '#5a2e1e');
                px(x - hw, yy, 2 * hw + 1, 1, i === 0 ? '#f8d6a4' : i === 1 ? '#eab07a' : i % 3 === 0 ? '#b8673e' : '#cf8050');
                if (i > 1) px(x + hw - 1, yy, 2, 1, '#a95a36');
            }
            px(x - half(h - 1), y, 2 * half(h - 1) + 1, 1, '#5a2e1e');
        }
        function cactus(x, y) {
            shadow(x, y, 5);
            px(x - 1, y - 6, 4, 7, '#1f4a22'); px(x - 3, y - 4, 2, 3, '#1f4a22'); px(x + 3, y - 3, 2, 3, '#1f4a22');
            px(x, y - 5, 2, 6, '#3f8a3a'); px(x, y - 5, 1, 6, '#5fae4e');
            px(x - 2, y - 3, 2, 1, '#3f8a3a'); px(x - 2, y - 4, 1, 1, '#3f8a3a'); px(x + 2, y - 2, 2, 1, '#3f8a3a'); px(x + 3, y - 3, 1, 1, '#3f8a3a');
        }
        function rock(x, y, P) {
            px(x - 2, y - 2, 5, 3, P[0]); px(x - 1, y - 3, 3, 1, P[0]);
            px(x - 1, y - 2, 3, 2, P[2]); px(x - 1, y - 2, 2, 1, P[1]);
        }
        function flowers(x, y) {
            const cols = ['#ff6b6b', '#ffd84a', '#ffffff', '#ff9ad5', '#b48aff'];
            const c = cols[Math.floor(r() * cols.length)];
            px(x, y, 1, 1, c); px(x + 2, y + 1, 1, 1, c); px(x - 1, y + 2, 1, 1, c);
            px(x + 1, y + 2, 1, 1, '#3f8a3a');
        }
        const tuft = (x, y, c) => { px(x, y - 1, 1, 2, c); px(x + 2, y - 1, 1, 2, c); px(x + 1, y - 2, 1, 3, c); };
        function reeds(x, y) {
            px(x, y - 4, 1, 4, '#3f5f2c'); px(x, y - 6, 1, 2, '#7a4e2a');
            px(x + 2, y - 3, 1, 3, '#4f7238'); px(x - 1, y - 2, 1, 2, '#4f7238'); px(x + 2, y - 5, 1, 2, '#7a4e2a');
        }
        function puddle(x, y) {
            ellipse(x, y, 5, 2.4, (xx, yy, v) => px(xx, yy, 1, 1, v > 0.75 ? '#4f6e48' : yy < y ? '#8ab8c8' : '#5a8ea6'));
        }
        function palm(x, y) {
            shadow(x + 1, y, 8);
            [[0, -1], [0, -2], [1, -3], [1, -4], [1, -5], [2, -6], [2, -7]].forEach(([dx, dy]) => px(x + dx, y + dy, 1, 1, '#8a6238'));
            px(x - 2, y - 9, 9, 1, '#2f8a3a'); px(x - 3, y - 8, 2, 1, '#2f8a3a'); px(x + 6, y - 8, 2, 1, '#2f8a3a');
            px(x - 1, y - 10, 7, 1, '#4fae4a'); px(x - 4, y - 7, 1, 1, '#2f8a3a'); px(x + 8, y - 7, 1, 1, '#2f8a3a');
            px(x + 1, y - 8, 1, 1, '#6a4a2a'); px(x + 3, y - 8, 1, 1, '#6a4a2a');
        }
        function icePatch(x, y) {
            ellipse(x, y, 6, 2.5, (xx, yy, v) => px(xx, yy, 1, 1, v > 0.8 ? '#9cc6e2' : v < 0.25 ? '#ffffff' : '#c6e6f8'));
        }
        function deadTree(x, y) {
            shadow(x, y, 6);
            px(x, y - 6, 1, 7, '#2a1a30'); px(x - 1, y, 3, 1, '#2a1a30');
            px(x - 2, y - 7, 2, 1, '#2a1a30'); px(x - 3, y - 8, 1, 1, '#2a1a30'); px(x + 1, y - 5, 2, 1, '#2a1a30');
            px(x + 3, y - 6, 1, 1, '#2a1a30'); px(x, y - 8, 1, 2, '#2a1a30'); px(x + 1, y - 9, 1, 1, '#2a1a30');
        }
        function mushroom(x, y) {
            px(x, y - 1, 1, 2, '#e8e0d0'); px(x - 1, y - 3, 3, 2, '#d84a5a'); px(x, y - 3, 1, 1, '#ffd8e0');
        }
        const TREE = {
            forest: ['#173d1c', '#2a6a2c', '#3f8a3a', '#62ae4e', '#5a3a22'],
            meadow: ['#24562a', '#3f8a3a', '#57a846', '#8ad062', '#6a4a2a'],
            night: ['#0a1c20', '#143236', '#1f4648', '#2e6260', '#2a2020']
        };
        const PINES = { snow: ['#1c3434', '#2a4a46', '#3f6a5e', '#4a3020'], forest: ['#0f2e16', '#1f5226', '#2f7234', '#4a3020'] };

        // big shapes first so the small ones settle around them
        scatter('snow', 9, 11, (x, y) => hill(x, y, 6 + Math.floor(r() * 3), 9 + Math.floor(r() * 3), ['#3e4c68', '#7e92b0', '#5e7294', '#a4b6d0'], true));
        scatter('cave', 8, 11, (x, y) => hill(x, y, 5 + Math.floor(r() * 3), 7 + Math.floor(r() * 2), ['#2a2036', '#8a7e9a', '#5e5470', '#aa9eb8'], false));
        scatter('canyon', 6, 12, (x, y) => mesa(x, y, 9 + Math.floor(r() * 8), 6 + Math.floor(r() * 4)));
        scatter('marsh', 5, 10, puddle);
        scatter('snow', 4, 9, icePatch);
        scatter('forest', 85, 3, (x, y) => (r() < 0.2 ? pine(x, y, PINES.forest) : tree(x, y, TREE.forest)));
        scatter('meadow', 14, 7, (x, y) => tree(x, y, TREE.meadow));
        scatter('meadow', 60, 2, flowers);
        scatter('meadow', 26, 3, (x, y) => tuft(x, y, '#3f8a3a'));
        scatter('coast', 9, 7, palm);
        scatter('coast', 7, 5, (x, y) => rock(x, y, ['#4a4258', '#c4bad0', '#8a8096']));
        scatter('coast', 14, 3, (x, y) => tuft(x, y, '#9ab060'));
        scatter('canyon', 12, 5, cactus);
        scatter('canyon', 8, 4, (x, y) => rock(x, y, ['#5a2e1e', '#f0b07a', '#b8673e']));
        scatter('canyon', 12, 3, (x, y) => tuft(x, y, '#b88a3a'));
        scatter('marsh', 36, 2, reeds);
        scatter('marsh', 10, 3, (x, y) => tree(x, y, ['#1f3a24', '#3a5a34', '#4f7442', '#6a8e54', '#4a3020']));
        scatter('snow', 22, 4, (x, y) => pine(x, y, PINES.snow, true));
        scatter('night', 46, 3, (x, y) => tree(x, y, TREE.night));
        scatter('night', 10, 3, mushroom);
        scatter('cave', 16, 4, (x, y) => rock(x, y, ['#2a2036', '#aa9eb8', '#6c627a']));
        scatter('hollow', 34, 3, (x, y) => (r() < 0.6 ? deadTree(x, y) : tree(x, y, ['#140a1c', '#24142e', '#33203f', '#4a3058', '#2a1a20'])));
        scatter('hollow', 8, 4, (x, y) => rock(x, y, ['#1e1626', '#6a5a7a', '#3e3250']));
        scatter('hollow', 8, 3, mushroom);
        deco.sort((a, b) => a.y - b.y || a.x - b.x).forEach(o => o.fn(o.x, o.y));

        // ---- small islands and waves out at sea
        const isle = new Uint8Array(N);
        [[40, 40], [442, 36], [452, 280], [26, 120], [196, 26], [348, 282], [130, 284], [462, 132]].forEach(([x, y], n) => {
            let ok = true;
            for (let yy = y - 6; yy <= y + 6 && ok; yy++) for (let xx = x - 10; xx <= x + 10; xx++) {
                const i = yy * W + xx;
                if (xx < 0 || yy < 0 || xx >= W || yy >= H || isLand(i) || sd[i] < 5) { ok = false; break; }
            }
            if (!ok) return;
            ellipse(x, y, 8, 4, (xx, yy, v) => {
                if (v > 1) { if (SK.bayer(xx, yy) > 0.35) px(xx, yy, 1, 1, SEA.foam); }
                else px(xx, yy, 1, 1, v > 0.7 ? '#d9b97a' : '#f2dca2');
            });
            ellipse(x, y - 1, 4.5, 2, (xx, yy, v) => { if (v <= 1) px(xx, yy, 1, 1, v > 0.6 ? '#5fae4e' : '#7fcf5a'); });
            if (n % 2) palm(x - 1, y);
            else rock(x + 1, y, ['#4a4258', '#c4bad0', '#8a8096']);
            mark(occ, x, y, 12);
            mark(isle, x, y, 12);
        });
        for (let n = 0, tries = 0; n < 46 && tries < 900; tries++) {
            const x = Math.floor(r() * (W - 8)) + 4, y = Math.floor(r() * (H - 8)) + 4, i = y * W + x;
            if (isLand(i) || sd[i] < 8 || occ[i]) continue;
            px(x, y, 1, 1, SEA.wave); px(x + 1, y - 1, 2, 1, SEA.wave); px(x + 3, y, 1, 1, SEA.wave);
            mark(occ, x, y, 5);
            n++;
        }

        // ---- landmarks (outlined so they read on any ground)
        const box = (x, y, w, h, c) => { px(x - 1, y - 1, w + 2, h + 2, INK); px(x, y, w, h, c); };
        function house(l, top, w, h, body, roof, roofHi, windows = true) {
            px(l, top + h + 1, w + 2, 1, 'rgba(20,20,20,0.25)');
            px(l - 1, top - 4, w + 2, h + 5, INK);
            px(l, top - 3, w, 3, roof); px(l, top - 3, w, 1, roofHi);
            px(l, top, w, h, body);
            px(l, top + h - 1, w, 1, 'rgba(0,0,0,0.12)');
            px(l + (w >> 1) - 1, top + h - 3, 2, 3, '#6a4a30');
            if (windows && w >= 8) { px(l + 1, top + 1, 2, 2, '#7ac8f0'); px(l + w - 3, top + 1, 2, 2, '#7ac8f0'); }
        }
        // a hip roof: each row a little wider, overhanging the walls by a pixel
        function roof(l, w, top, rh, P) {
            for (let i = 0; i < rh; i++) {
                const yy = top - rh + i, inset = rh - 1 - i, x0 = l - 1 + inset, x1 = l + w - inset;
                px(x0 - 1, yy, x1 - x0 + 3, 1, INK);
                px(x0, yy, x1 - x0 + 1, 1, i === 0 ? P.roofHi : i === rh - 1 ? P.roofDk : P.roof);
            }
            px(l + rh - 2, top - rh - 1, w + 4 - 2 * rh, 1, INK);
        }
        function walls(l, w, top, wh, P) {
            px(l - 1, top, w + 2, wh + 1, INK);
            px(l, top, w, wh, P.wall);
            px(l, top, w, 1, P.wallDk);
            px(l + w - 1, top + 1, 1, wh - 1, P.wallDk);
        }
        const win = (x, y, c = '#6ab8e8') => { px(x, y, 2, 2, c); px(x, y, 1, 1, c === '#6ab8e8' ? '#d8f4ff' : '#fff6c0'); };
        // a little town house: coloured hip roof, two windows, a door (and maybe a chimney)
        function townHouse(cx, by, w, P, chimney) {
            const wh = 5, l = cx - (w >> 1), top = by - wh, rh = 4;
            px(l, by + 1, w + 2, 1, 'rgba(20,30,20,0.25)');
            roof(l, w, top, rh, P);
            if (chimney) { px(l + w - 4, top - rh - 3, 3, 4, INK); px(l + w - 3, top - rh - 2, 1, 3, '#a8563e'); }
            walls(l, w, top, wh, P);
            win(l + 1, top + 2); win(l + w - 3, top + 2);
            px(cx - 1, by - 3, 2, 3, '#8a5232');
        }
        // Oak's Lab: a long white lab with a slate roof, glass doors, a dish and a greenhouse,
        // between two houses, with a picket fence and a little square in front
        ((x, y) => {
            px(x - 30, y + 16, 61, 1, '#c8a070');
            for (let i = -30; i <= 30; i += 3) if (i < 0 || i > 5) px(x + i, y + 14, 1, 3, '#f4efe4');
            for (const [a, b] of [[-30, 0], [6, 31]]) px(x + a, y + 15, b - a, 1, '#f4efe4');
            ellipse(x + 2, y + 6, 11, 3, (xx, yy, v) => { if (v <= 1) px(xx, yy, 1, 1, v > 0.8 ? '#ad8858' : '#ead4a2'); });
            px(x + 1, y + 4, 4, 16, '#ad8858'); px(x + 2, y + 4, 2, 16, '#ead4a2');
            [-21, 22].forEach(dx => { px(x + dx - 1, y + 11, 2, 2, '#ead4a2'); px(x + Math.min(dx, 2), y + 12, Math.abs(dx - 2), 1, '#ead4a2'); });
            [[-9, 6], [13, 6]].forEach(([dx, dy]) => { px(x + dx - 2, y + dy, 5, 2, '#4f9a3c'); px(x + dx - 1, y + dy, 1, 1, '#ff7aa0'); px(x + dx + 1, y + dy + 1, 1, 1, '#ffe066'); });

            const cx = x + 2, by = y + 4, w = 20, wh = 6, l = cx - (w >> 1), top = by - wh;
            const P = { wall: '#f6f4ee', wallDk: '#cfd4dc', roof: '#5b7391', roofHi: '#8aa2c0', roofDk: '#3f546e' };
            px(l - 7, by + 1, w + 9, 1, 'rgba(20,30,20,0.25)');
            // greenhouse
            const gl = l - 7;
            px(gl - 1, by - 5, 8, 6, INK);
            px(gl, by - 4, 7, 4, '#bfeee8'); px(gl, by - 4, 7, 1, '#eafffb');
            [1, 3, 5].forEach(d => px(gl + d, by - 3, 1, 3, '#ffffff'));
            px(gl + 2, by - 1, 1, 1, '#4f9a3c'); px(gl + 4, by - 1, 1, 1, '#ff7aa0');
            roof(l, w, top, 3, P);
            walls(l, w, top, wh, P);
            [1, 4, 14, 17].forEach(d => win(l + d, top + 2));
            px(cx - 3, top + 1, 6, 1, '#2f4f8f'); px(cx - 2, top + 1, 4, 1, '#e8f0ff');   // the LAB sign
            px(cx - 2, by - 3, 4, 3, '#9fd8f4'); px(cx, by - 3, 1, 3, '#5a6a80');            // glass doors
            px(cx + 6, top - 6, 1, 3, INK); px(cx + 4, top - 7, 5, 1, INK); px(cx + 5, top - 7, 3, 1, '#e0e4ee');  // dish
            townHouse(x - 21, y + 11, 10, { wall: '#f4e8c8', wallDk: '#d6c6a0', roof: '#3a9a5a', roofHi: '#6aca7a', roofDk: '#27723f' });
            townHouse(x + 22, y + 11, 10, { wall: '#f4e8c8', wallDk: '#d6c6a0', roof: '#3a6ac8', roofHi: '#6a9ae8', roofDk: '#284e9a' }, true);
        })(L.meadow.x, L.meadow.y);
        // Ranger Station: a wooden lookout tower and a log cabin with a lit window
        ((x, y) => {
            ellipse(x - 1, y + 4, 15, 3.5, (xx, yy, v) => { if (v <= 1) px(xx, yy, 1, 1, v > 0.75 ? '#3f7a34' : '#8a7a48'); });
            const P = { wall: '#a06e3c', wallDk: '#7a4e2a', roof: '#3f8a3a', roofHi: '#62ae4e', roofDk: '#2a6a2c' };
            // lookout tower
            const tx = x - 8, tb = y + 3;
            [[-3, 0], [3, 0]].forEach(([dx]) => { px(tx + dx - 1, tb - 8, 3, 9, INK); px(tx + dx, tb - 8, 1, 8, '#8a5a34'); });
            for (let i = 0; i < 5; i++) { px(tx - 2 + i, tb - 2 - i, 1, 1, '#6a4428'); px(tx + 2 - i, tb - 2 - i, 1, 1, '#6a4428'); }
            px(tx - 4, tb - 12, 9, 5, INK); px(tx - 3, tb - 11, 7, 3, '#a8744a'); px(tx - 2, tb - 11, 5, 1, '#bfe8ff');
            px(tx - 4, tb - 8, 9, 1, '#6a4428');
            roof(tx - 3, 7, tb - 11, 2, P);
            px(tx, tb - 18, 1, 5, INK);                       // flag pole (the flag waves in the render loop)
            // log cabin
            const cx = x + 7, by = y + 4, w = 11, wh = 5, l = cx - (w >> 1), top = by - wh;
            px(l, by + 1, w + 2, 1, 'rgba(20,30,20,0.25)');
            roof(l, w, top, 3, P);
            px(l + 1, top - 6, 3, 4, INK); px(l + 2, top - 5, 1, 3, '#8e8a86');
            walls(l, w, top, wh, P);
            for (let yy = top + 2; yy < by; yy += 2) px(l, yy, w - 1, 1, '#8a5a30');
            win(l + 1, top + 2, '#f4d070'); win(l + w - 3, top + 2, '#f4d070');
            px(cx - 1, by - 3, 2, 3, '#4a3020');
        })(L.forest.x, L.forest.y);
        // Azure Lighthouse: a striped tower on the rocks
        ((x, y) => {
            px(x - 7, y, 15, 4, INK); px(x - 6, y, 13, 3, '#8a8096'); px(x - 5, y, 11, 1, '#b8b0c4');
            px(x - 3, y - 15, 7, 16, INK); px(x - 2, y - 14, 5, 15, '#f6f6f6');
            for (let i = 0; i < 15; i += 5) px(x - 2, y - 12 + i, 5, 2, '#e0352b');
            px(x + 1, y - 14, 1, 15, 'rgba(0,0,0,0.12)');
            px(x - 5, y - 16, 11, 2, INK);
            px(x - 3, y - 20, 7, 5, INK); px(x - 2, y - 19, 5, 3, '#ffe066'); px(x - 1, y - 19, 1, 3, '#fff6c0');
            px(x - 3, y - 23, 7, 3, INK); px(x - 2, y - 22, 5, 2, '#c02a20'); px(x, y - 24, 1, 1, INK);
        })(L.coast.x, L.coast.y);
        // Prism Ruins: broken pillars, a fallen lintel and a violet shard
        ((x, y) => {
            px(x - 13, y + 1, 27, 3, '#a86a44'); px(x - 12, y + 1, 25, 1, '#c88a5a');
            [[-10, 10], [-5, 14], [1, 14], [6, 7], [11, 11]].forEach(([dx, h]) => {
                px(x + dx - 2, y + 1 - h - 1, 4, h + 1, INK);
                px(x + dx - 1, y + 1 - h, 2, h, '#efe2bf'); px(x + dx, y + 1 - h, 1, h, '#cbb68c');
                px(x + dx - 1, y + 1 - h + 3, 2, 1, '#d8c69c');
            });
            px(x - 8, y - 16, 12, 3, INK); px(x - 7, y - 15, 10, 1, '#efe2bf');
            px(x + 4, y - 1, 6, 3, INK); px(x + 5, y, 4, 1, '#efe2bf');
        })(L.canyon.x, L.canyon.y);
        // Storm Tower: a dark mast under its own rain cloud
        ((x, y) => {
            px(x - 5, y + 1, 11, 3, INK); px(x - 4, y + 1, 9, 2, '#4a4a5a');
            px(x - 3, y - 17, 7, 19, INK); px(x - 2, y - 16, 5, 17, '#6a6a80'); px(x - 2, y - 16, 2, 17, '#8a8aa2');
            px(x - 1, y - 13, 2, 2, '#ffe066'); px(x, y - 7, 2, 2, '#ffe066');
            px(x, y - 23, 1, 6, INK); px(x - 2, y - 20, 5, 1, INK);
            [[-6, -30, 4], [-1, -32, 5], [5, -30, 4], [0, -28, 4]].forEach(([dx, dy, rr]) => disc(x + dx, y + dy, rr + 1, '#3a3e4c'));
            [[-6, -30, 4], [-1, -32, 5], [5, -30, 4], [0, -28, 4]].forEach(([dx, dy, rr]) => disc(x + dx, y + dy, rr, '#6a7080'));
            [[-6, -31, 2], [-1, -34, 3]].forEach(([dx, dy, rr]) => disc(x + dx, y + dy, rr, '#848a9a'));
        })(L.marsh.x, L.marsh.y);
        // Frozen Lake: an icy oval with a violet crack
        ((x, y) => {
            ellipse(x, y, 13, 6, (xx, yy, v) => {
                if (v > 1.2) return;
                px(xx, yy, 1, 1, v > 0.92 ? '#5a7a9a' : v < 0.35 ? '#e6f6ff' : '#a6d6f2');
            });
            px(x - 6, y - 2, 4, 1, '#ffffff'); px(x - 4, y - 3, 2, 1, '#ffffff');
            [[1, -1], [2, 0], [3, 0], [4, 1], [2, 1], [1, 2]].forEach(([dx, dy]) => px(x + dx, y + dy, 1, 1, '#6a8eb0'));
        })(L.snow.x, L.snow.y);
        // Moonstone Circle: standing stones around a glowing stone
        ((x, y) => {
            ellipse(x, y, 11, 6, (xx, yy, v) => { if (v <= 1) px(xx, yy, 1, 1, v > 0.8 ? '#2b5249' : '#4a7e6a'); });
            for (let i = 0; i < 8; i++) {
                const a = (i / 8) * Math.PI * 2 + 0.3;
                const sx = Math.round(x + Math.cos(a) * 10), sy = Math.round(y + Math.sin(a) * 5);
                px(sx - 1, sy - 5, 3, 6, INK); px(sx, sy - 4, 1, 4, '#c8c8d8');
            }
            px(x - 2, y - 3, 4, 4, INK); px(x - 1, y - 2, 2, 2, '#e8e0ff');
        })(L.night.x, L.night.y);
        // Prism Core: a mine entrance dug into a rocky hill
        ((x, y) => {
            hill(x, y + 5, 14, 12, ['#241c30', '#665a7c', '#4a405e', '#8a7e9e'], false);
            ellipse(x, y + 2, 5, 6, (xx, yy, v) => { if (yy <= y + 5 && v <= 1.15) px(xx, yy, 1, 1, v > 0.95 ? INK : '#140e1c'); });
            px(x - 6, y - 4, 1, 10, '#7a5a3a'); px(x + 5, y - 4, 1, 10, '#7a5a3a'); px(x - 6, y - 5, 12, 1, '#9a7448');
            for (let i = 0; i < 4; i++) px(x - 2, y + 6 + i * 2, 5, 1, '#6a4a30');
            px(x - 2, y + 5, 1, 9, '#a8a0b4'); px(x + 2, y + 5, 1, 9, '#a8a0b4');
        })(L.cave.x, L.cave.y);

        // Rocket Hideout: a dark bunker with a red stripe, a radio mast and a wire fence
        ((x, y) => {
            px(x - 15, y + 3, 31, 1, 'rgba(10,0,20,0.35)');
            house(x - 10, y - 5, 20, 7, '#56525f', '#2a2632', '#4a4656', false);
            px(x - 10, y - 3, 20, 1, '#c8202a');
            px(x - 1, y - 1, 3, 3, '#140e1c');
            px(x - 7, y - 1, 2, 1, '#ff5a4a'); px(x + 5, y - 1, 2, 1, '#ff5a4a');
            px(x - 6, y - 5, 3, 1, '#f4f4f4');
            px(x + 8, y - 17, 1, 13, INK); px(x + 6, y - 15, 5, 1, INK); px(x + 7, y - 12, 3, 1, INK);
            for (let i = -15; i <= 15; i += 3) px(x + i, y + 4, 1, 3, '#6a6070');
            px(x - 15, y + 4, 31, 1, '#8a8096');
        })(L.hollow.x, L.hollow.y);

        // ---- compass rose in the north-east sea
        ((cx, cy) => {
            const arm = (dx, dy, len, col, shade) => {
                for (let j = 1; j <= len; j++) {
                    const hw = Math.floor((len - j) / 3);
                    for (let o = -hw; o <= hw; o++) {
                        const x = cx + dx * j + (dy ? o : 0), y = cy + dy * j + (dx ? o : 0);
                        px(x, y, 1, 1, o > 0 ? shade : col);
                    }
                }
            };
            [[0, -1], [0, 1], [-1, 0], [1, 0]].forEach(([dx, dy]) => arm(dx, dy, 11, INK, INK));
            [[1, 1], [-1, 1], [1, -1], [-1, -1]].forEach(([dx, dy]) => { for (let j = 1; j <= 5; j++) px(cx + dx * j, cy + dy * j, 1, 1, '#fff6d8'); });
            arm(0, -1, 10, '#ff5a4a', '#b8241c');
            arm(0, 1, 10, '#fff6d8', '#c8bca0');
            arm(-1, 0, 10, '#fff6d8', '#c8bca0');
            arm(1, 0, 10, '#fff6d8', '#c8bca0');
            px(cx - 1, cy - 1, 3, 3, INK); px(cx, cy, 1, 1, '#ffd23f');
            ['1..1', '11.1', '1.11', '1..1', '1..1'].forEach((row, yy) => row.split('').forEach((ch, xx) => {
                if (ch === '1') { px(cx - 1 + xx, cy - 19 + yy, 1, 1, INK); px(cx - 2 + xx, cy - 20 + yy, 1, 1, '#fff6d8'); }
            }));
        })(W - 28, 34);

        // ---- per-area masks, outlines, fog and clouds
        const masks = {}, fog = {}, edges = {}, clouds = {};
        const baseData = g.getImageData(0, 0, W, H).data;
        keys.forEach((key, k) => {
            const m = SK.makeCanvas(W, H), mg = m.getContext('2d'), mi = mg.createImageData(W, H);
            const fc = SK.makeCanvas(W, H), fg = fc.getContext('2d'), fi = fg.createImageData(W, H);
            const edge = [];
            for (let i = 0; i < N; i++) {
                if (area[i] !== k) continue;
                const o = i * 4;
                mi.data[o] = mi.data[o + 1] = mi.data[o + 2] = mi.data[o + 3] = 255;
                const x = i % W, y = (i / W) | 0;
                // fog: the land shows through as cold grey shapes under the clouds
                const lum = baseData[o] * 0.3 + baseData[o + 1] * 0.59 + baseData[o + 2] * 0.11;
                const n = f(x, y, 777) + (SK.bayer(x, y) - 0.5) * 0.22;
                const c = n > 0.6 ? [236, 240, 247] : lum < 95 ? [104, 114, 138] : lum < 150 ? [134, 145, 168] : lum < 205 ? [166, 177, 198] : [196, 205, 222];
                fi.data[o] = c[0]; fi.data[o + 1] = c[1]; fi.data[o + 2] = c[2]; fi.data[o + 3] = 255;
                if (x === 0 || y === 0 || x === W - 1 || y === H - 1 || area[i - 1] !== k || area[i + 1] !== k || area[i - W] !== k || area[i + W] !== k) edge.push(i);
            }
            mg.putImageData(mi, 0, 0);
            fg.putImageData(fi, 0, 0);
            masks[key] = m; fog[key] = fc; edges[key] = Int32Array.from(edge);
            const a = AREAS[key];
            clouds[key] = [[-0.5, -0.32, 46, 20], [0.28, -0.08, 38, 17], [-0.12, 0.36, 32, 15]].map(([ox, oy, w, h], j) => ({
                img: cloudSprite(w, h, 90 + k * 7 + j), x: Math.round(a.x + ox * a.r - w / 2), y: Math.round(a.y + oy * a.r - h / 2), ph: k * 1.7 + j * 2.1
            }));
        });

        const glints = [];
        for (let n = 0; n < 110; n++) {
            const x = Math.floor(r() * W), y = Math.floor(r() * H);
            if (!isLand(y * W + x) && sd[y * W + x] > 4) glints.push({ x, y, ph: r() * Math.PI * 2 });
        }
        const flies = [];
        for (let n = 0, tries = 0; n < 18 && tries < 500; tries++) {
            const a = AREAS.night, x = Math.round(a.x + (r() - 0.5) * a.r * 1.8), y = Math.round(a.y + (r() - 0.5) * a.r * 1.6);
            const i = y * W + x;
            if (area[i] === keys.indexOf('night') && sd[i] > 3) { flies.push({ x, y, ph: r() * 6.28 }); n++; }
        }
        // the longest open stretch of water along the south coast, for the ferry
        let lane = null;
        const ly = H - 12;
        for (let x = 0, run = 0; x < W; x++) {
            let wet = true;
            for (let yy = ly - 8; yy <= ly + 3 && wet; yy++) wet = !isLand(yy * W + x) && sd[yy * W + x] >= 3 && !isle[yy * W + x];
            run = wet ? run + 1 : 0;
            if (wet && (!lane || run > lane.x1 - lane.x0)) lane = { y: ly, x0: x - run + 1, x1: x };
        }
        built = { base, masks, fog, edges, clouds, glints, flies, routes, lane };
    }

    // A puffy pixel cloud (white top, grey belly, dark outline)
    function cloudSprite(w, h, seed) {
        const c = SK.makeCanvas(w, h), cg = c.getContext('2d');
        const rr = SK.rng(seed);
        const n = 4 + Math.floor(rr() * 2), blobs = [];
        for (let i = 0; i < n; i++) blobs.push({ x: w * (0.22 + (0.56 * i) / (n - 1)) + (rr() - 0.5) * 3, y: h * 0.56 - rr() * h * 0.18, r: h * (0.26 + rr() * 0.12) });
        const inside = (x, y, grow) => y <= h * 0.8 + grow && blobs.some(b => Math.hypot(x - b.x, (y - b.y) * 1.15) <= b.r + grow);
        for (let y = 0; y < h; y++) {
            for (let x = 0; x < w; x++) {
                let col = null;
                if (inside(x + 0.5, y + 0.5, 0)) col = y > h * 0.64 ? '#c3ccdc' : y > h * 0.5 && SK.bayer(x, y) > 0.5 ? '#e4e9f2' : '#ffffff';
                else if (inside(x + 0.5, y + 0.5, 1.2)) col = '#7d879c';
                if (col) { cg.fillStyle = col; cg.fillRect(x, y, 1, 1); }
            }
        }
        return c;
    }

    // ---------------------------------------------------------------- render
    let canvas = null, ctx = null, raf = 0, view = null, t0 = 0, S = 2;

    function frame(now) {
        if (!canvas || !view) return;
        if (!canvas.isConnected || canvas.offsetParent === null) { raf = 0; return; } // modal closed
        const t = (now - t0) / 1000, B = built, L = LANDMARKS;
        const opened = key => view.unlocked.includes(key);
        const px = (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); };
        ctx.setTransform(S, 0, 0, S, 0, 0);
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(B.base, 0, 0);

        // sea glints
        for (const gl of B.glints) {
            const a = Math.sin(t * 2 + gl.ph);
            if (a > 0.6) px(gl.x, gl.y, 2, 1, `rgba(235,250,255,${((a - 0.6) * 2.4).toFixed(2)})`);
        }

        // a ferry sails along the south coast
        if (B.lane && B.lane.x1 - B.lane.x0 > 60) {
            const span = B.lane.x1 - B.lane.x0 - 24, u = (t * 5) % (span * 2), dir = u < span ? 1 : -1;
            const x = Math.round(B.lane.x0 + 12 + (u < span ? u : span * 2 - u)), y = B.lane.y + Math.round(Math.sin(t * 2.2) * 0.6);
            for (let i = 1; i <= 3; i++) px(x - dir * (6 + i * 3), y + 1, 2, 1, `rgba(240,252,255,${(0.75 - i * 0.2).toFixed(2)})`);
            px(x - 7, y - 1, 15, 4, INK); px(x - 6, y - 1, 13, 2, '#f6f6f6'); px(x - 5, y + 1, 11, 1, '#e0352b');
            px(x - 3, y - 4, 7, 3, INK); px(x - 2, y - 4, 5, 2, '#f6f6f6'); px(x - 1, y - 3, 1, 1, '#7ac8f0'); px(x + 1, y - 3, 1, 1, '#7ac8f0');
            px(x - dir * 2 - 1, y - 7, 3, 3, INK); px(x - dir * 2, y - 7, 1, 1, '#e0352b');
            const p = (t * 0.8) % 1;
            px(x - dir * 2 - dir * Math.round(p * 4), y - 9 - Math.round(p * 5), 2, 2, `rgba(240,240,240,${(0.7 * (1 - p)).toFixed(2)})`);
        }

        // landmarks come alive once you can reach them
        if (opened('meadow')) {
            for (let i = 0; i < 3; i++) {
                const p = (t * 0.45 + i / 3) % 1;
                px(L.meadow.x + 24 + Math.round(Math.sin(p * 6) * 1.5), L.meadow.y - 3 - Math.round(p * 10), 2, 2, `rgba(245,245,245,${(0.85 * (1 - p)).toFixed(2)})`);
            }
            if (Math.sin(t * 4) > 0.2) px(L.meadow.x + 8, L.meadow.y - 10, 1, 1, '#ff4a3a');
        }
        if (opened('forest')) {
            const fx = L.forest.x - 7, fy = L.forest.y - 15;
            if (Math.floor(t * 3) % 2) { px(fx, fy, 6, 4, '#e0352b'); px(fx, fy, 6, 1, '#ff7a6a'); }
            else { px(fx, fy, 5, 4, '#e0352b'); px(fx + 5, fy + 1, 1, 3, '#e0352b'); px(fx, fy, 5, 1, '#ff7a6a'); }
        }
        if (opened('coast')) {
            const lx = L.coast.x, ly = L.coast.y - 18, a = t * 1.4;
            for (const s of [1, -1]) {
                for (let dd = 4; dd < 30; dd += 1) {
                    const w = 1 + dd * 0.16;
                    ctx.fillStyle = `rgba(255,240,150,${(0.42 * (1 - dd / 30) * (0.6 + 0.4 * Math.cos(a))).toFixed(3)})`;
                    ctx.fillRect(lx + Math.cos(a) * dd * s - w / 2, ly + Math.sin(a) * dd * 0.45 * s - w / 2, w, w);
                }
            }
        }
        if (opened('marsh')) {
            for (let i = 0; i < 12; i++) {
                const rx = L.marsh.x - 11 + i * 2, ry = L.marsh.y - 27 + ((t * 26 + i * 7) % 18);
                px(rx, ry, 1, 2, 'rgba(170,210,245,0.75)');
            }
            const ph = t % 5;
            if (ph < 0.12 || (ph > 0.22 && ph < 0.3)) {
                ctx.fillStyle = '#fff6a0';
                [[0, -26], [-2, -24], [-1, -23], [1, -22], [0, -21], [-1, -20]].forEach(([dx, dy]) => ctx.fillRect(L.marsh.x + dx, L.marsh.y + dy, 2, 1));
                px(L.marsh.x - 14, L.marsh.y - 36, 30, 14, 'rgba(255,255,220,0.18)');
            }
        }
        if (opened('snow')) {
            const p = (t * 0.6) % 1;
            if (p < 0.5) px(L.snow.x - 8 + Math.round(p * 28), L.snow.y - 1, 1, 1, '#ffffff');
        }
        if (opened('night')) {
            for (const fl of B.flies) {
                const a = Math.sin(t * 2.1 + fl.ph);
                if (a < 0.1) continue;
                const x = fl.x + Math.round(Math.sin(t * 0.7 + fl.ph) * 2), y = fl.y + Math.round(Math.cos(t * 0.9 + fl.ph) * 1.5);
                px(x - 1, y - 1, 3, 3, `rgba(232,255,154,${(a * 0.25).toFixed(2)})`);
                px(x, y, 1, 1, `rgba(240,255,170,${a.toFixed(2)})`);
            }
            px(L.night.x - 3, L.night.y - 4, 6, 6, `rgba(232,224,255,${(0.25 + Math.sin(t * 1.5) * 0.2).toFixed(2)})`);
        }
        if (opened('hollow')) {
            if (Math.sin(t * 4) > 0) { px(L.hollow.x + 7, L.hollow.y - 19, 3, 3, 'rgba(255,60,60,0.35)'); px(L.hollow.x + 8, L.hollow.y - 18, 1, 1, '#ff4a4a'); }
            const eye = Math.sin(t * 0.8) > 0.2 && Math.sin(t * 5.3) < 0.9;
            if (eye) { px(AREAS.hollow.x + 14, AREAS.hollow.y + 6, 1, 1, '#ff3a4a'); px(AREAS.hollow.x + 16, AREAS.hollow.y + 6, 1, 1, '#ff3a4a'); }
        }

        // selected area: a soft glow
        const sel = view.selected;
        if (sel && B.masks[sel] && opened(sel)) {
            ctx.save();
            ctx.globalCompositeOperation = 'lighter';
            ctx.globalAlpha = 0.1 + Math.sin(t * 3) * 0.05;
            ctx.drawImage(B.masks[sel], 0, 0);
            ctx.restore();
        }

        // fog and drifting clouds over the places you haven't reached
        for (const key of ORDER) if (!opened(key)) ctx.drawImage(B.fog[key], 0, 0);
        for (const key of ORDER) {
            if (opened(key)) continue;
            for (const c of B.clouds[key]) ctx.drawImage(c.img, Math.round(c.x + Math.sin(t * 0.3 + c.ph) * 5), c.y + Math.round(Math.sin(t * 0.5 + c.ph)));
        }

        // selected area: marching outline (on top of the fog too)
        if (sel && B.edges[sel]) {
            const e = B.edges[sel], ph = Math.floor(t * 10), on = opened(sel);
            for (const pass of [0, 1]) {
                ctx.fillStyle = pass ? (on ? '#f0a020' : '#5a6480') : (on ? '#fff8c8' : '#eef2f8');
                for (let n = 0; n < e.length; n++) {
                    const i = e[n], x = i % W, y = (i / W) | 0;
                    if (((x + y + ph) % 6 < 3) === !pass) ctx.fillRect(x, y, 1, 1);
                }
            }
        }

        // the road to the story's next area: golden steps marching along it
        const ti = ORDER.indexOf(view.target);
        if (ti > 0 && opened(view.target) && B.routes[ti]) {
            const pts = B.routes[ti], a = AREAS[ORDER[ti - 1]], b = AREAS[view.target], shift = Math.floor(t * 12);
            for (let j = 0; j < pts.length; j++) {
                if ((j + pts.length * 8 - shift) % 8) continue;
                const p = pts[j];
                if (Math.hypot(p.x - a.x, p.y - a.y) < 12 || Math.hypot(p.x - b.x, p.y - b.y) < 12) continue;
                const x = Math.round(p.x), y = Math.round(p.y);
                px(x - 1, y, 3, 2, 'rgba(60,40,10,0.45)');
                px(x - 1, y - 1, 2, 2, '#ffd23f');
            }
        }

        // mass outbreak: a pulsing ring around that area
        if (view.outbreak && AREAS[view.outbreak] && opened(view.outbreak)) {
            const a = AREAS[view.outbreak], p = (t * 0.9) % 1;
            ctx.strokeStyle = `rgba(255,80,80,${(1 - p).toFixed(2)})`;
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.ellipse(a.x + 0.5, a.y + 0.5, 16 + p * 14, (16 + p * 14) * 0.65, 0, 0, Math.PI * 2);
            ctx.stroke();
        }

        // a few Wingull gliding over the island
        const bx = ((t * 13) % (W + 90)) - 45, by = 52 + Math.sin(t * 0.6) * 6;
        [[0, 0], [-8, 5], [-15, 1]].forEach(([dx, dy], n) => {
            const x = Math.round(bx + dx), y = Math.round(by + dy), up = Math.floor(t * 4 + n) % 2;
            px(x - 1, y + 14, 3, 1, 'rgba(10,30,60,0.2)');
            const pts = up ? [[-3, -2], [-2, -1], [-1, 0], [0, 0], [1, 0], [2, -1], [3, -2]] : [[-3, 1], [-2, 0], [-1, 0], [0, 0], [1, 0], [2, 0], [3, 1]];
            ctx.fillStyle = INK; pts.forEach(([ox, oy]) => ctx.fillRect(x + ox, y + oy + 1, 1, 1));
            ctx.fillStyle = '#ffffff'; pts.forEach(([ox, oy]) => ctx.fillRect(x + ox, y + oy, 1, 1));
            px(x + 1, y, 1, 1, '#ffd23f');
        });

        raf = requestAnimationFrame(frame);
    }

    SK.RegionMap = {
        AREAS, ORDER, LANDMARKS, W, H,
        // marker colours for an area: [light, base, shade]
        tint: id => { const b = BIOME[id]; return b ? [b.tones[2], b.tones[0], b.tones[1]] : ['#ffffff', '#dddddd', '#bbbbbb']; },
        // state: { unlocked: [], current, target, selected, outbreak }
        open(canvasEl, state) {
            if (!built) build();
            canvas = canvasEl;
            const cssW = canvas.clientWidth || (canvas.parentElement && canvas.parentElement.clientWidth) || W;
            S = Math.max(2, Math.min(4, Math.ceil((cssW * (window.devicePixelRatio || 1)) / W)));
            canvas.width = W * S; canvas.height = H * S;
            ctx = canvas.getContext('2d');
            view = state;
            cancelAnimationFrame(raf);
            t0 = performance.now();
            raf = requestAnimationFrame(frame);
        },
        update(state) { view = Object.assign(view || {}, state); },
        close() { cancelAnimationFrame(raf); canvas = null; view = null; }
    };
})(window.SK);
