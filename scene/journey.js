// Scene Kit - the places you walk past in each area.
// Every area is a loop of a few distinct places (a lab, a town, fields, a farm, a
// pond...). They stand just behind the path and scroll past as you explore, so
// walking feels like going somewhere instead of a treadmill. Each piece is drawn
// once per build; window and lamp glows are handed to the day/night cycle.
(function (SK) {
    'use strict';
    const { rng, lerp, clamp, makeCanvas, threshold, wrap, circle, TAU } = SK;
    const T = SK.TREES, LM = SK.LANDMARKS;
    const { box, poly, pline, glow, flame } = SK.draw;
    const R = Math.round;
    const ell = (g, x, y, rx, ry, c) => { g.fillStyle = c; SK.ellipse(g, x, y, rx, ry); };

    // ---------------------------------------------------------------- new pieces (g, x, baseY, size, rng, palette)
    const JD = {
        mailbox(g, x, y, s) {
            box(g, x - 0.5, y - s * 0.6, 1.5, s * 0.6 + 2, '#6a4a2a');
            box(g, x - s * 0.22, y - s * 0.85, s * 0.44, s * 0.26, '#3a6ad0');
            box(g, x - s * 0.22, y - s * 0.85, s * 0.44, 1, '#6a9af0');
            box(g, x + s * 0.18, y - s * 0.95, 1, s * 0.2, '#e8483a');
        },
        flowerbed(g, x, y, s, r) {
            const cols = ['#ff6b6b', '#ffd84a', '#ffffff', '#c58aff', '#ff9ad5'];
            ell(g, x, y - 1, s * 0.75, s * 0.12, '#4f9a37');
            for (let i = 0; i < s * 1.6; i++) {
                const fx = x - s * 0.7 + r() * s * 1.4, fy = y - 1 - r() * s * 0.22;
                box(g, fx, fy, 1, 2, '#3f8a2e');
                box(g, fx - 0.5, fy - 1, 2, 2, cols[Math.floor(r() * cols.length)]);
            }
        },
        pond(g, x, y, s, r, p) {
            const rx = s * 0.95, ry = s * 0.17, cy = y - ry - 1;
            ell(g, x, cy, rx + 2, ry + 1.5, p.rim || '#4a8a3a');
            ell(g, x, cy, rx, ry, p.deep || '#3a8ac8');
            ell(g, x, cy + ry * 0.25, rx * 0.8, ry * 0.6, p.shallow || '#5ab0e0');
            for (let i = 0; i < 6; i++) box(g, x - rx * 0.6 + r() * rx * 1.2, cy - ry * 0.5 + r() * ry, 3 + r() * 4, 1, p.shine || '#bfe8ff');
            if (p.pads !== false) for (let i = 0; i < 5; i++) {
                const lx = x - rx * 0.7 + r() * rx * 1.4, ly = cy - ry * 0.3 + r() * ry * 0.7;
                ell(g, lx, ly, 2.5, 1, '#4aa040');
                if (r() < 0.4) box(g, lx, ly - 1, 1, 1, '#ff9ad5');
            }
        },
        bridge(g, x, y, s) {
            const w = s * 0.5;
            poly(g, [[x - w * 0.25, y - s * 0.55], [x + w * 0.25, y - s * 0.55], [x + w * 0.85, y + 1], [x - w * 0.85, y + 1]], '#3a7ab0');
            poly(g, [[x - w * 0.12, y - s * 0.55], [x + w * 0.08, y - s * 0.55], [x + w * 0.3, y + 1], [x - w * 0.42, y + 1]], '#5aa0d0');
            for (let k = 0; k < 6; k++) box(g, x - w * 0.3 + ((k * 7) % 11) * w * 0.06, y - s * 0.5 + k * s * 0.09, 3, 1, '#bfe8ff');
            const by = y - s * 0.2, bw = w * 2.1;
            for (let i = 0; i <= bw; i += 2) {
                const k = i / bw, yy = by - Math.sin(k * Math.PI) * s * 0.12;
                box(g, x - bw / 2 + i, yy, 2, 2, (i / 2) % 2 ? '#9a6a3a' : '#b07a48');
                if (i % 8 === 0) box(g, x - bw / 2 + i, yy - 5, 1, 5, '#6a4a2a');
                box(g, x - bw / 2 + i, yy - 5, 2, 1, '#7a5432');
            }
        },
        lantern(g, x, y, s) {
            box(g, x - s * 0.18, y - s * 0.12, s * 0.36, s * 0.12 + 2, '#8a8a80');
            box(g, x - s * 0.06, y - s * 0.5, s * 0.12, s * 0.4, '#a8a89c');
            box(g, x - s * 0.16, y - s * 0.68, s * 0.32, s * 0.18, '#b4b4a8');
            box(g, x - s * 0.08, y - s * 0.64, s * 0.16, s * 0.1, '#ffd86a');
            poly(g, [[x - s * 0.26, y - s * 0.67], [x, y - s * 0.86], [x + s * 0.26, y - s * 0.67]], '#7a7a70');
        },
        beehive(g, x, y, s, r) {
            T.round(g, x, y, s, r, { trunk: '#5e4630', dark: '#3a8a3a', mid: '#52a848', light: '#78c860' });
            const hx = x + s * 0.18, hy = y - s * 0.5;
            ell(g, hx, hy, s * 0.07, s * 0.1, '#e0a830');
            for (let k = -1; k <= 1; k++) box(g, hx - s * 0.06, hy + k * s * 0.05, s * 0.12, 1, '#a87418');
        },
        pier(g, x, y, s) {
            // starts at the sand (y) and runs out to sea, up the screen
            const len = R(s * 0.6), w0 = s * 0.36, w1 = s * 0.18;
            for (let i = 0; i < len; i += 2) {
                const k = i / len, half = lerp(w0, w1, k) / 2, cx = x - k * s * 0.3;
                box(g, cx - half, y - i - 2, half * 2, 2, (i / 2) % 2 ? '#a87a4a' : '#8a5e34');
                if (i % 8 === 0) { box(g, cx - half, y - i, 1, 3, '#5a3a22'); box(g, cx + half - 1, y - i, 1, 3, '#5a3a22'); }
            }
            const ex = x - s * 0.3, ey = y - len;
            box(g, ex - w1 / 2, ey - 4, 1, 4, '#5a3a22');
            box(g, ex + w1 / 2 - 1, ey - 4, 1, 4, '#5a3a22');
            poly(g, [[ex + w1, ey + 2], [ex + w1 + s * 0.28, ey + 2], [ex + w1 + s * 0.22, ey + 5], [ex + w1 + s * 0.06, ey + 5]], '#e8483a');
            box(g, ex + w1, ey + 2, s * 0.28, 1, '#ffffff');
        },
        tidepool(g, x, y, s, r) {
            const rk = { dark: '#5a6a74', mid: '#8a9aa4' };
            ell(g, x, y - s * 0.08, s * 0.55, s * 0.1, '#4a6a7a');
            ell(g, x, y - s * 0.08, s * 0.48, s * 0.07, '#5ab8d8');
            box(g, x - s * 0.2, y - s * 0.1, 4, 1, '#c8f0ff');
            T.rock(g, x - s * 0.55, y + 1, s * 0.5, r, rk);
            T.rock(g, x + s * 0.5, y + 1, s * 0.38, r, rk);
            const star = (sx, sy, c) => { box(g, sx - 2, sy, 5, 1, c); box(g, sx, sy - 2, 1, 5, c); };
            star(x + s * 0.12, y - s * 0.06, '#ff8a5a');
            star(x - s * 0.62, y - s * 0.32, '#ffd23a');
        },
        tablet(g, x, y, s, r) {
            const w = s * 0.55, h = s;
            poly(g, [[x - w / 2, y + 2], [x - w / 2 + 1, y - h], [x + w / 2 - 1, y - h - 2], [x + w / 2, y + 2]], '#b86a4a');
            box(g, x + w * 0.22, y - h, w * 0.28, h + 2, '#9a5038');
            box(g, x - w / 2 + 1, y - h, w * 0.7, 1, '#d88a64');
            for (let row = 0; row < 5; row++) {
                for (let k = 0; k < 3; k++) {
                    const gx = x - w * 0.34 + k * w * 0.24, gy = y - h * 0.85 + row * h * 0.15;
                    if (row === 2 && k === 1) continue;
                    box(g, gx, gy, 2 + R(r() * 2), 1, '#7a3a2a');
                    if (r() < 0.6) box(g, gx + R(r() * 2), gy + 1, 1, 2, '#7a3a2a');
                }
            }
            box(g, x - 2, y - h * 0.55, 4, 4, '#c58aff');
            box(g, x - 1, y - h * 0.55 - 1, 2, 6, '#c58aff');
        },
        hoodoo(g, x, y, s) {
            poly(g, [[x - s * 0.22, y + 2], [x - s * 0.12, y - s * 0.8], [x + s * 0.12, y - s * 0.8], [x + s * 0.22, y + 2]], '#b0553e');
            poly(g, [[x + s * 0.02, y + 2], [x + s * 0.06, y - s * 0.8], [x + s * 0.12, y - s * 0.8], [x + s * 0.22, y + 2]], '#8a3e2a');
            for (let k = 0.2; k < 0.8; k += 0.2) box(g, x - s * 0.18 + k * s * 0.05, y - s * k, s * 0.34, 1, '#c46446');
            ell(g, x, y - s * 0.86, s * 0.26, s * 0.1, '#7a3426');
            ell(g, x - s * 0.04, y - s * 0.89, s * 0.2, s * 0.06, '#9c4636');
        },
        bones(g, x, y, s) {
            ell(g, x, y - s * 0.2, s * 0.2, s * 0.16, '#efe6d2');
            box(g, x - s * 0.1, y - s * 0.24, s * 0.06, s * 0.06, '#5a3a2a');
            box(g, x + s * 0.04, y - s * 0.24, s * 0.06, s * 0.06, '#5a3a2a');
            pline(g, x - s * 0.18, y - s * 0.3, x - s * 0.42, y - s * 0.42, '#efe6d2', 2);
            pline(g, x + s * 0.18, y - s * 0.3, x + s * 0.42, y - s * 0.42, '#efe6d2', 2);
        },
        boardwalk(g, x, y, s) {
            const w = s * 1.4;
            ell(g, x, y - 1, w * 0.55, s * 0.08, '#4a5a4a');
            for (let i = 0; i < w; i += 2) box(g, x - w / 2 + i, y - s * 0.16, 2, 2, (i / 2) % 2 ? '#7a6a48' : '#8a7a56');
            for (let i = 0; i <= w; i += w / 4) box(g, x - w / 2 + i, y - s * 0.16, 1, s * 0.16 + 2, '#3a3020');
            box(g, x - w / 2, y - s * 0.3, w, 1, '#6a5a3a');
            for (let i = 0; i <= w; i += w / 6) box(g, x - w / 2 + i, y - s * 0.3, 1, s * 0.14, '#5a4a30');
        },
        lake(g, x, y, s, r) {
            const rx = s * 1.25, ry = s * 0.2, cy = y - ry - 1;
            ell(g, x, cy, rx + 2, ry + 1.5, '#9fb4cc');
            ell(g, x, cy, rx, ry, '#bfe0f4');
            ell(g, x - rx * 0.2, cy - ry * 0.2, rx * 0.6, ry * 0.45, '#dff2ff');
            for (let i = 0; i < 4; i++) {
                const cx = x - rx * 0.6 + r() * rx * 1.2, cy2 = cy - ry * 0.4 + r() * ry * 0.8;
                pline(g, cx, cy2, cx + 6 + r() * 8, cy2 + (r() - 0.5) * 4, '#9ec4e0');
            }
            ell(g, x + rx * 0.35, cy + ry * 0.2, 3, 1.2, '#2a5a8a');
            box(g, x + rx * 0.35 + 4, cy + ry * 0.2 - 6, 1, 6, '#6a4a2a');
            box(g, x + rx * 0.35 + 2, cy + ry * 0.2 - 8, 5, 3, '#c89a5a');
        },
        flags(g, x, y, s) {
            const cols = ['#e8483a', '#ffd23a', '#3aa0e8', '#4ac060', '#ffffff'];
            box(g, x - s * 0.6, y - s * 0.7, 1, s * 0.7 + 2, '#6a4a2a');
            box(g, x + s * 0.6, y - s * 0.5, 1, s * 0.5 + 2, '#6a4a2a');
            for (let k = 0; k < 9; k++) {
                const t = k / 8, fx = x - s * 0.6 + t * s * 1.2, fy = y - s * 0.7 + t * s * 0.2 + Math.sin(t * Math.PI) * s * 0.12;
                box(g, fx - 1, fy, 3, 3, cols[k % cols.length]);
            }
            box(g, x - s * 0.18, y - s * 0.36, s * 0.36, s * 0.36 + 2, '#9a9a90');
            poly(g, [[x - s * 0.26, y - s * 0.35], [x, y - s * 0.52], [x + s * 0.26, y - s * 0.35]], '#7a6a5a');
            box(g, x - s * 0.06, y - s * 0.22, s * 0.12, s * 0.12, '#5a5a50');
        },
        stones(g, x, y, s) {
            const stone = (sx, sy, h, w) => {
                poly(g, [[sx - w / 2, sy + 1], [sx - w * 0.4, sy - h], [sx + w * 0.4, sy - h - 1], [sx + w / 2, sy + 1]], '#5a6a8a');
                box(g, sx + w * 0.1, sy - h, w * 0.3, h + 1, '#4a5878');
                box(g, sx - w * 0.4, sy - h, w * 0.5, 1, '#8a9aba');
            };
            for (let k = 0; k < 5; k++) stone(x - s * 0.7 + k * s * 0.35, y - s * 0.12, s * 0.32, s * 0.13);
            ell(g, x, y - s * 0.06, s * 0.6, s * 0.09, '#2a3a5a');
            poly(g, [[x - s * 0.08, y - s * 0.06], [x - s * 0.05, y - s * 0.3], [x, y - s * 0.36], [x + s * 0.05, y - s * 0.3], [x + s * 0.08, y - s * 0.06]], '#bfe8ff');
            box(g, x - s * 0.03, y - s * 0.3, s * 0.03, s * 0.2, '#ffffff');
            stone(x - s * 0.85, y + 1, s * 0.42, s * 0.16);
            stone(x + s * 0.85, y + 1, s * 0.42, s * 0.16);
        },
        rails(g, x, y, s) {
            const w = s * 1.6;
            for (let i = 0; i < w; i += 4) box(g, x - w / 2 + i, y - 3, 2, 4, '#5a3e26');
            box(g, x - w / 2, y - 3, w, 1, '#9aa0a8');
            box(g, x - w / 2, y, w, 1, '#9aa0a8');
        },
        fossil(g, x, y, s) {
            const w = s * 0.9, h = s * 0.7;
            poly(g, [[x - w / 2, y + 2], [x - w * 0.42, y - h], [x + w * 0.38, y - h - 3], [x + w / 2, y + 2]], '#4a405e');
            box(g, x - w * 0.42, y - h, w * 0.8, 1, '#6a6084');
            const sx = x - w * 0.15, sy = y - h * 0.55;
            for (let a = 0; a < TAU * 2.2; a += 0.25) {
                const rr = 1 + a * s * 0.022;
                box(g, sx + Math.cos(a) * rr, sy + Math.sin(a) * rr, 1, 1, '#d8c8a0');
            }
            const kx = x + w * 0.2, ky = y - h * 0.35;
            ell(g, kx, ky, s * 0.12, s * 0.08, '#c8b88a');
            for (let k = -1; k <= 1; k++) box(g, kx + k * s * 0.07, ky + s * 0.06, 1, 3, '#c8b88a');
        },
        prism(g, x, y, s) {
            poly(g, [[x - s * 0.3, y + 2], [x - s * 0.18, y - s * 0.7], [x, y - s * 1.05], [x + s * 0.18, y - s * 0.7], [x + s * 0.3, y + 2]], '#8a4ad0');
            poly(g, [[x, y - s * 1.05], [x + s * 0.18, y - s * 0.7], [x + s * 0.3, y + 2], [x, y + 2]], '#6a2ab0');
            poly(g, [[x - s * 0.1, y - s * 0.65], [x, y - s * 0.95], [x + s * 0.02, y - s * 0.4]], '#e8c8ff');
            T.crystal(g, x - s * 0.45, y + 2, s * 0.4, rng(5), { dark: '#6a3ab0', light: '#d8b0ff' });
            T.crystal(g, x + s * 0.48, y + 2, s * 0.34, rng(9), { dark: '#3fa8d0', light: '#c8f8ff' });
        }
    };
    const BLD = SK.BUILDINGS, BANIM = SK.BUILDING_ANIMS;
    const draw = kind => BLD[kind] || JD[kind] || LM[kind] || T[kind];

    // glows that light up after dark: [dx, dy, radius, color] in units of the piece size
    const WARM = '#ffcf70';
    const LIGHTS = {
        lamp: [[0, -1.05, 0.7, '#ffd890']],
        campfire: [[0, -0.2, 1.4, '#ffb060']],
        lantern: [[0, -0.6, 0.6, '#ffd070']],
        stones: [[0, -0.22, 0.9, '#bfe8ff']],
        minebeam: [[0, -0.82, 0.8, '#ffc870']],
        glowshroom: [[0, -0.3, 0.7, '#7ff0ff']],
        crystal: [[0, -0.5, 0.9, null]],
        prism: [[0, -0.6, 1.3, '#d08aff']],
        tablet: [[0, -0.53, 0.35, '#c58aff']]
    };
    // moving parts: (g, x, baseY, size, S, piece)
    const ANIMS = {
        campfire: (g, x, y, s, S) => flame(g, x, y, s * 0.5, S),
        stones: (g, x, y, s, S) => glow(g, x, y - s * 0.22, s * 0.7, '#bfe8ff', 0.18 + 0.1 * Math.sin(S.t * 1.4)),
        prism: (g, x, y, s, S) => glow(g, x, y - s * 0.6, s * 1.1, '#c890ff', 0.22 + 0.1 * Math.sin(S.t * 1.8)),
        pond: (g, x, y, s, S, pc) => {
            if (!pc.extra.fireflies) return;
            const n = SK.DayCycle ? SK.DayCycle.lightK(S) : 1;
            if (n < 0.1) return;
            for (let k = 0; k < 6; k++) {
                const fx = x + Math.sin(S.t * 0.5 + k * 1.7) * s * 0.9, fy = y - s * 0.3 - Math.abs(Math.sin(S.t * 0.7 + k)) * s * 0.4;
                const a = n * (0.5 + 0.5 * Math.sin(S.t * 3 + k * 2));
                glow(g, fx, fy, 5, '#d8ff7a', a * 0.6);
                box(g, fx, fy, 1, 1, SK.rgba('#f4ffb0', a));
            }
        }
    };

    // ---------------------------------------------------------------- the places
    // item: [kind, x (screen widths from the place centre), depth (0 horizon .. 1 path edge), size (x screen height), palette, extras]
    const TREE_G = { trunk: '#5e4630', dark: '#3a8a3a', mid: '#52a848', light: '#78c860', berry: '#ff5a5a' };
    const BUSH_B = { dark: '#3a8a34', mid: '#5aae48', berry: '#ff5a8a' };
    const FOREST_T = { trunk: '#4a3a2a', dark: '#2f6a32', mid: '#3f8040', light: '#58a050', berry: '#7fb0ff' };
    const ROCK_C = { dark: '#8a3e2a', mid: '#c8664a' };
    const PINE_S = { trunk: '#5a4632', dark: '#2f5a4a', mid: '#3f7060', snow: '#f4f8ff' };
    const DEAD = { trunk: '#1e1026', light: '#3a2242' }, DARK_BUSH = { dark: '#24122a', mid: '#341c3c', berry: '#ff3a5a' };
    const NIGHT_HOUSE = { wall: '#4a5280', wallDark: '#323a62', roof: '#5a3460', chimney: '#3a3a58', door: '#2a2440', window: '#ffd86a', trim: '#8a90b8', stone: '#3a3e58', bush: { dark: '#14302e', mid: '#1e4440' } };
    const PLACES = {
        meadow: [
            { name: "Oak's Lab", items: [['round', -0.44, 0.14, 0.3, TREE_G], ['round', 0.5, 0.1, 0.28, TREE_G], ['lab', 0.02, 0.24, 0.36], ['flowerbed', -0.18, 0.7, 0.12], ['flowerbed', 0.3, 0.72, 0.12], ['mailbox', 0.2, 0.86, 0.08], ['sign', -0.34, 0.9, 0.08, { board: '#e0c080' }], ['fence', -0.46, 0.8, 0.07], ['fence', 0.45, 0.82, 0.07]] },
            { name: 'Lumen Town', items: [['house', -0.14, 0.05, 0.26, { roof: '#e08a2a', wall: '#f2e2c6', shutter: '#8a5a34' }, { smoke: true, noPath: true }], ['house', -0.4, 0.3, 0.3, { shutter: '#3a7a5a' }, { smoke: true }], ['center', 0.06, 0.4, 0.32], ['mart', 0.44, 0.24, 0.3], ['lamp', -0.18, 0.88, 0.12], ['lamp', 0.26, 0.88, 0.12], ['flowerbed', 0.3, 0.74, 0.1], ['mailbox', -0.48, 0.84, 0.08]] },
            { name: 'Wildflower Fields', items: [['sunflowers', -0.36, 0.7, 0.1], ['flowerbed', -0.12, 0.4, 0.2], ['round', 0.12, 0.2, 0.3, TREE_G], ['sunflowers', 0.3, 0.55, 0.11], ['flowerbed', 0.38, 0.82, 0.14], ['sign', -0.02, 0.9, 0.08], ['bush', -0.45, 0.35, 0.12, BUSH_B]] },
            { name: 'Windmill Farm', items: [['windmill', -0.26, 0.18, 0.44], ['barn', 0.18, 0.3, 0.36], ['hay', -0.04, 0.72, 0.08], ['hay', 0.44, 0.8, 0.09], ['fence', -0.42, 0.82, 0.07], ['fence', -0.32, 0.82, 0.07], ['fence', 0.36, 0.9, 0.07], ['sunflowers', 0.5, 0.55, 0.08]] },
            { name: 'Lumen Pond', items: [['pond', 0.0, 0.55, 0.3], ['cattails', -0.28, 0.6, 0.1], ['cattails', 0.28, 0.66, 0.09], ['log', 0.2, 0.85, 0.08], ['round', -0.38, 0.2, 0.26, TREE_G], ['beehive', 0.42, 0.25, 0.24], ['sign', -0.1, 0.92, 0.08]] }
        ],
        forest: [
            { name: 'Old Woods', items: [['stump', -0.3, 0.7, 0.1], ['log', 0.05, 0.8, 0.1], ['mushroom', -0.12, 0.6, 0.08, { cap: '#d8403a' }], ['mushroom', -0.08, 0.62, 0.06, { cap: '#e0a030' }], ['round', 0.3, 0.3, 0.32, FOREST_T], ['bush', -0.45, 0.4, 0.14, FOREST_T], ['sign', 0.4, 0.9, 0.08]] },
            { name: 'Ranger Station', items: [['lookout', -0.22, 0.2, 0.5], ['cabin', 0.2, 0.32, 0.32], ['crate', 0.42, 0.8, 0.07], ['barrel', 0.48, 0.78, 0.07], ['sign', -0.42, 0.9, 0.08, { board: '#d0a060' }], ['stump', 0.0, 0.86, 0.08]] },
            { name: 'Shrine Gate', items: [['round', -0.45, 0.2, 0.32, FOREST_T], ['round', 0.45, 0.2, 0.32, FOREST_T], ['shrine', 0.02, 0.1, 0.36], ['gate', 0.0, 0.56, 0.36, { red: '#c8402a', dark: '#8a2a1c' }, { noPath: true }], ['lantern', -0.24, 0.72, 0.12], ['lantern', 0.24, 0.72, 0.12]] },
            { name: 'Mossy Creek', items: [['bridge', 0.0, 0.62, 0.28], ['rock', -0.3, 0.7, 0.1, { dark: '#5a6a5a', mid: '#7a8a76' }], ['rock', 0.28, 0.78, 0.08, { dark: '#5a6a5a', mid: '#7a8a76' }], ['bush', -0.42, 0.35, 0.14, FOREST_T], ['log', 0.4, 0.85, 0.08]] },
            { name: 'Berry Grove', items: [['bush', -0.34, 0.5, 0.16, { dark: '#2f6a2c', mid: '#46883c', berry: '#ff5a8a' }], ['bush', -0.1, 0.35, 0.18, { dark: '#2f6a2c', mid: '#46883c', berry: '#7fb0ff' }], ['beehive', 0.18, 0.25, 0.3], ['bush', 0.38, 0.55, 0.15, { dark: '#2f6a2c', mid: '#46883c', berry: '#ffd84a' }], ['mushroom', 0.05, 0.8, 0.07, { cap: '#d8403a' }]] }
        ],
        coast: [
            { name: 'Sunny Beach', items: [['umbrella', -0.3, 0.5, 0.11, { a: '#e8483a', b: '#ffffff', towel: '#4ab0e8' }], ['sandcastle', -0.05, 0.75, 0.09], ['umbrella', 0.22, 0.4, 0.1, { a: '#3a7ad0', b: '#ffffff', towel: '#ffd23a' }], ['palm', 0.42, 0.3, 0.3, { trunk: '#8a6a42', trunkLight: '#a8865a', dark: '#2f8a4a', mid: '#4aa860', nut: '#6a4a2a' }]] },
            { name: 'Fishing Pier', items: [['pier', 0.05, 0.0, 0.3], ['barrel', -0.3, 0.6, 0.08], ['crate', -0.22, 0.7, 0.08], ['sign', 0.32, 0.85, 0.08], ['barrel', 0.38, 0.55, 0.07]] },
            { name: 'Azure Lighthouse', items: [['rock', -0.02, 0.15, 0.22, { dark: '#5a6a74', mid: '#8a9aa4' }], ['lighthouse', 0.04, 0.2, 0.5, {}, { noPath: true }], ['rock', -0.32, 0.6, 0.1, { dark: '#5a6a74', mid: '#8a9aa4' }], ['sign', 0.3, 0.88, 0.08]] },
            { name: 'Tide Pools', items: [['tidepool', -0.2, 0.45, 0.22], ['tidepool', 0.25, 0.7, 0.18], ['rock', 0.45, 0.3, 0.12, { dark: '#5a6a74', mid: '#8a9aa4' }]] },
            { name: 'Surf Shack', items: [['hut', -0.05, 0.4, 0.32], ['palm', -0.38, 0.3, 0.3, { trunk: '#8a6a42', trunkLight: '#a8865a', dark: '#2f8a4a', mid: '#4aa860', nut: '#6a4a2a' }], ['umbrella', 0.3, 0.6, 0.1, { a: '#ffd23a', b: '#ffffff', towel: '#e8483a' }], ['lamp', 0.16, 0.85, 0.11]] }
        ],
        canyon: [
            { name: 'Dusty Trail', items: [['cactus', -0.32, 0.55, 0.16, { dark: '#3f6a3a', light: '#5a8a4a' }], ['bones', -0.05, 0.85, 0.08], ['rock', 0.18, 0.45, 0.14, ROCK_C], ['cactus', 0.38, 0.3, 0.2, { dark: '#3f6a3a', light: '#5a8a4a' }], ['sign', 0.05, 0.92, 0.08, { board: '#e0a868', post: '#6a3a22' }]] },
            { name: 'Glyph Cliffs', items: [['tablet', -0.12, 0.4, 0.26], ['tablet', 0.16, 0.5, 0.18], ['hoodoo', 0.42, 0.25, 0.3], ['rock', -0.4, 0.7, 0.1, ROCK_C]] },
            { name: 'Prism Ruins', items: [['ruins', 0.0, 0.4, 0.28], ['pillar', -0.38, 0.75, 0.14, { stone: '#d8a878', hi: '#f0c898', dark: '#a07650' }], ['pillar', 0.36, 0.8, 0.1, { stone: '#d8a878', hi: '#f0c898', dark: '#a07650' }], ['tablet', 0.24, 0.3, 0.16]] },
            { name: 'Hoodoo Pass', items: [['hoodoo', -0.3, 0.3, 0.34], ['hoodoo', 0.05, 0.45, 0.26], ['hoodoo', 0.34, 0.2, 0.4], ['cactus', 0.18, 0.8, 0.12, { dark: '#3f6a3a', light: '#5a8a4a' }]] },
            { name: 'Canyon Camp', items: [['tent', -0.2, 0.42, 0.22], ['campfire', 0.04, 0.7, 0.1], ['barrel', 0.2, 0.6, 0.08], ['crate', 0.27, 0.62, 0.08], ['minecart', 0.42, 0.4, 0.12], ['sign', -0.42, 0.88, 0.08, { board: '#e0a868', post: '#6a3a22' }]] }
        ],
        marsh: [
            { name: 'Reed Beds', items: [['cattails', -0.35, 0.6, 0.12], ['lilypads', -0.12, 0.45, 0.14], ['cattails', 0.05, 0.75, 0.1], ['willow', 0.3, 0.25, 0.32, { trunk: '#4a4030', dark: '#4a6a4a', mid: '#5a7a58' }], ['stump', 0.42, 0.8, 0.08, { bark: '#4a4030', top: '#8a7a5a', ring: '#6a5a40' }]] },
            { name: 'Stilt Village', items: [['stilthut', 0.2, 0.18, 0.26], ['stilthut', -0.24, 0.36, 0.32], ['boardwalk', -0.04, 0.72, 0.16], ['lamp', 0.36, 0.85, 0.11, { post: '#2a2a30' }], ['cattails', 0.44, 0.6, 0.1]] },
            { name: 'Storm Tower', items: [['stormtower', -0.08, 0.22, 0.42], ['sign', 0.34, 0.88, 0.08], ['cattails', 0.44, 0.55, 0.1], ['cattails', -0.42, 0.6, 0.1]] },
            { name: 'Old Boardwalk', items: [['boardwalk', -0.15, 0.55, 0.22], ['willow', -0.42, 0.25, 0.3, { trunk: '#4a4030', dark: '#4a6a4a', mid: '#5a7a58' }], ['lilypads', 0.2, 0.45, 0.14], ['lamp', 0.1, 0.88, 0.11, { post: '#2a2a30' }]] },
            { name: 'Humming Machine', items: [['machine', 0.0, 0.4, 0.34], ['crate', -0.3, 0.75, 0.08], ['barrel', 0.3, 0.7, 0.08], ['cattails', 0.42, 0.55, 0.1], ['cattails', -0.42, 0.6, 0.1]] }
        ],
        snow: [
            { name: 'Snowfields', items: [['snowman', -0.2, 0.7, 0.12], ['pine', -0.42, 0.3, 0.3, PINE_S], ['pine', 0.3, 0.2, 0.34, PINE_S], ['sign', 0.1, 0.9, 0.08, { board: '#c89a5a' }]] },
            { name: 'Ski Lodge', items: [['pine', 0.48, 0.16, 0.3, PINE_S], ['lodge', -0.14, 0.26, 0.44], ['cabin', 0.27, 0.2, 0.3, { snow: true }], ['fence', -0.44, 0.85, 0.07, { post: '#6a4a2a', rail: '#8a6a42', hi: '#f8fbff' }], ['lamp', 0.06, 0.88, 0.11]] },
            { name: 'Frozen Lake', items: [['lake', 0.0, 0.5, 0.3], ['pine', -0.42, 0.25, 0.3, PINE_S], ['snowman', 0.38, 0.8, 0.1]] },
            { name: 'Ice Spires', items: [['crystal', -0.25, 0.4, 0.22, { dark: '#7ab8e0', light: '#e8f8ff', glow: '#bfe8ff' }], ['crystal', 0.05, 0.25, 0.3, { dark: '#6aa8d8', light: '#e0f4ff', glow: '#bfe8ff' }], ['crystal', 0.32, 0.6, 0.16, { dark: '#7ab8e0', light: '#e8f8ff', glow: '#bfe8ff' }]] },
            { name: 'Summit Shrine', items: [['pine', -0.42, 0.24, 0.32, PINE_S], ['shrine', -0.08, 0.16, 0.32, { wood: '#8e5a4a', roof: '#4a5a6a', stone: '#a8b0ba', snow: true }], ['flags', 0.16, 0.42, 0.2], ['igloo', 0.38, 0.5, 0.24], ['lantern', 0.1, 0.8, 0.11]] }
        ],
        night: [
            { name: 'Moonlit Path', items: [['lamp', -0.3, 0.85, 0.12, { post: '#2a2a36' }], ['lamp', 0.22, 0.85, 0.12, { post: '#2a2a36' }], ['fence', -0.05, 0.75, 0.07, { post: '#2a2a30', rail: '#3a3a44', hi: '#5a5a6a' }], ['round', 0.4, 0.25, 0.28, { trunk: '#1a1a24', dark: '#0e2228', mid: '#163238', light: '#22464c' }]] },
            { name: 'Starlight Camp', items: [['tent', -0.22, 0.42, 0.22, { tent: '#3a5aa0', dark: '#2a4080' }], ['campfire', 0.02, 0.72, 0.1], ['tent', 0.24, 0.3, 0.19], ['log', 0.12, 0.85, 0.08]] },
            { name: 'Moonstone Circle', items: [['stones', 0.0, 0.45, 0.3]] },
            { name: 'Bell Village', items: [['house', 0.08, 0.08, 0.26, NIGHT_HOUSE], ['house', -0.32, 0.34, 0.3, NIGHT_HOUSE, { smoke: true }], ['house', 0.42, 0.3, 0.28, { ...NIGHT_HOUSE, roof: '#2c4a5a' }, { smoke: true }], ['lamp', -0.08, 0.86, 0.12], ['lamp', 0.24, 0.86, 0.12]] },
            { name: 'Firefly Pond', items: [['pond', 0.0, 0.55, 0.3, { rim: '#1e3a3a', deep: '#14284a', shallow: '#1e3a64', shine: '#6a88c0' }, { fireflies: true }], ['cattails', -0.3, 0.62, 0.1, { stem: '#1a3a2a' }], ['round', 0.38, 0.22, 0.26, { trunk: '#1a1a24', dark: '#0e2228', mid: '#163238', light: '#22464c' }]] }
        ],
        cave: [
            { name: 'Mine Tunnel', items: [['minebeam', -0.3, 0.4, 0.26], ['rails', 0.0, 0.8, 0.16], ['minecart', 0.05, 0.78, 0.12], ['minebeam', 0.3, 0.4, 0.26], ['barrel', -0.45, 0.7, 0.08, { wood: '#6a4a2a', hi: '#8a6a42' }]] },
            { name: 'Crystal Hall', items: [['crystal', -0.3, 0.45, 0.24, { dark: '#3fa8d0', light: '#c8f8ff', glow: '#6fe8ff' }], ['crystal', 0.0, 0.25, 0.34, { dark: '#c050c8', light: '#ffd0fa', glow: '#ff7af0' }], ['crystal', 0.32, 0.55, 0.2, { dark: '#3fa8d0', light: '#c8f8ff', glow: '#6fe8ff' }], ['glowshroom', 0.16, 0.85, 0.09]] },
            { name: 'Underground Lake', items: [['pond', 0.0, 0.5, 0.34, { rim: '#2e2648', deep: '#1a2a5a', shallow: '#2a4a8a', shine: '#7ab0ff', pads: false }, { fireflies: true }], ['glowshroom', -0.36, 0.7, 0.1], ['glowshroom', 0.34, 0.75, 0.09]] },
            { name: 'Fossil Wall', items: [['fossil', -0.05, 0.4, 0.28], ['rock', 0.3, 0.7, 0.12, { dark: '#2e2648', mid: '#4a4068' }], ['glowshroom', -0.36, 0.82, 0.09]] },
            { name: 'Prism Core', items: [['prism', 0.0, 0.35, 0.36], ['glowshroom', -0.3, 0.8, 0.09], ['glowshroom', 0.32, 0.82, 0.09]] }
        ],
        hollow: [
            { name: 'Twilight Gate', items: [['dead', -0.42, 0.25, 0.3, DEAD], ['gate', 0.0, 0.56, 0.36, { red: '#5a2a4a', dark: '#2a1424' }, { noPath: true }], ['lantern', -0.24, 0.72, 0.12], ['lantern', 0.24, 0.72, 0.12], ['dead', 0.44, 0.3, 0.28, DEAD]] },
            { name: 'Whispering Thicket', items: [['dead', -0.3, 0.3, 0.32, DEAD], ['bush', -0.05, 0.55, 0.16, DARK_BUSH], ['glowshroom', 0.12, 0.82, 0.09], ['dead', 0.32, 0.22, 0.34, DEAD], ['rock', 0.44, 0.75, 0.1, { dark: '#2a2032', mid: '#3e3048' }]] },
            { name: 'Rocket Camp', items: [['tent', -0.26, 0.4, 0.22, { tent: '#2a2a32', dark: '#1a1a22' }], ['campfire', 0.0, 0.72, 0.1], ['crate', 0.18, 0.62, 0.08], ['crate', 0.25, 0.64, 0.08], ['barrel', 0.32, 0.58, 0.08], ['lamp', 0.44, 0.86, 0.12, { post: '#2a2830' }], ['sign', -0.44, 0.9, 0.08, { board: '#8a2a2a', post: '#3a2a2a' }]] },
            { name: 'Howling Ridge', items: [['rock', -0.32, 0.4, 0.2, { dark: '#2a2032', mid: '#3e3048' }], ['bones', -0.05, 0.85, 0.08], ['dead', 0.12, 0.25, 0.32, DEAD], ['stones', 0.38, 0.5, 0.22]] },
            { name: 'Rocket Hideout', items: [['hideout', -0.02, 0.28, 0.42, {}, { noPath: false }], ['crate', -0.4, 0.78, 0.08], ['barrel', -0.34, 0.74, 0.08], ['lamp', 0.36, 0.86, 0.12, { post: '#2a2830' }], ['dead', 0.46, 0.2, 0.3, DEAD]] }
        ]
    };
    const HAZE = { meadow: '#cfe8fa', forest: '#d8f0c0', coast: '#c4e4f4', canyon: '#e07a6a', snow: '#dfe8f4', marsh: '#8e9aa6', night: '#1e2858', cave: '#1c1530', hollow: '#3a1238' };

    const MOOD = { marsh: ['#2a3638', 0.32], forest: ['#1e3a24', 0.1] };
    const SHADOW = { meadow: 'rgba(30,70,20,0.34)', forest: 'rgba(10,40,16,0.36)', coast: 'rgba(120,90,40,0.3)', canyon: 'rgba(110,40,20,0.3)', snow: 'rgba(60,90,140,0.26)', marsh: 'rgba(20,30,24,0.36)', night: 'rgba(0,0,10,0.4)', cave: 'rgba(0,0,0,0.4)', hollow: 'rgba(10,0,16,0.42)' };

    // ---------------------------------------------------------------- build
    const J = SK.Journey = { pos: {}, onPlace: null };
    // pieces you can walk up to and use (the game decides what each one does)
    const STOPS = {
        lab: 1, center: 1, mart: 1, house: 1, cabin: 1, lodge: 1, hut: 1, stilthut: 1, barn: 1, igloo: 1, tent: 1, hideout: 1,
        lighthouse: 1, windmill: 1, lookout: 1, shrine: 1, machine: 1, stormtower: 1,
        pond: 1, lake: 1, pier: 1, tidepool: 1, bush: 1, sign: 1, campfire: 1,
        fossil: 1, tablet: 1, stones: 1, ruins: 1, prism: 1, minecart: 1
    };
    const pathTop = B => B.footY - B.H - Math.round(B.VH * 0.055) - 3;
    // a place's centre sits right of the trainer (who stands at 0.56) so it isn't hidden behind you
    const FOCUS = 0.7;
    // where you can walk, relative to the usual line: from the top of the path (where the
    // walkways meet it) down to just above the bottom of the scene
    J.band = B => ({ top: B.H + pathTop(B) + 3 - B.footY, bottom: B.VH + (B.EXT || 0) - 6 - B.footY });
    // camera distance between place centres
    const placeLen = B => Math.round(B.VW * 1.7);

    function buildPiece(B, L, area, it, i, pi) {
        const [kind, x, d, size, pal, extra] = it;
        const fn = draw(kind);
        if (!fn) return null;
        const wh = (L.data && L.data.waterH) || 0;
        const lo = wh ? (kind === 'pier' ? wh + 2 : wh + 4) : 3;
        const hi = Math.max(lo + 2, pathTop(B));
        const s = Math.max(4, size * B.VH * (0.72 + 0.28 * d));
        const W = Math.ceil(s * 3.2) + 16, H = Math.ceil(s * 2.2) + 16;
        const c = makeCanvas(W, H);
        const g = c.getContext('2d');
        const ox = R(W / 2), oy = H - 6;
        const meta = fn(g, ox, oy, s, rng(1000 + pi * 37 + i * 7), pal || {}, extra || {}) || null;
        // Keep the far edge of the foundation on land, including along the coast.
        const foundation = meta && meta.foundation;
        const backClearance = foundation ? foundation.dy + 2 : 0;
        const gy = R(lerp(Math.min(lo + backClearance, hi), hi, d));
        threshold(c);
        if (meta && meta.foot) {
            g.globalCompositeOperation = 'destination-over';
            const shade = SHADOW[area] || 'rgba(20,30,20,0.3)';
            if (foundation) {
                const { width, dx, dy } = foundation;
                const left = R(ox - (width + dx) / 2), right = left + width;
                const spread = Math.max(2, R(s * 0.04));
                poly(g, [[left - 1, oy + spread], [right + 1, oy + spread],
                    [right + dx + spread, oy - dy + 1], [right + dx, oy - dy - 1],
                    [left + dx, oy - dy - 1], [left - 1, oy]], shade);
            } else {
                g.fillStyle = shade;
                SK.ellipse(g, ox + 2, oy + 1, meta.foot + 2, Math.max(2, s * 0.045));
            }
            g.globalCompositeOperation = 'source-over';
        }
        // match the area's light (rainy marsh, shady forest...)
        const mood = MOOD[area];
        if (mood) {
            g.globalCompositeOperation = 'source-atop';
            g.fillStyle = SK.rgba(mood[0], mood[1]);
            g.fillRect(0, 0, W, H);
            g.globalCompositeOperation = 'source-over';
        }
        const hz = HAZE[area];
        if (hz && d < 0.5) {
            g.globalCompositeOperation = 'source-atop';
            g.fillStyle = SK.rgba(hz, (0.5 - d) * 0.3);
            g.fillRect(0, 0, W, H);
            g.globalCompositeOperation = 'source-over';
        }
        const lights = meta && meta.lights
            ? meta.lights.map(([dx, dy, r, col]) => ({ dx, dy, r: Math.max(5, r), color: col || WARM }))
            : (LIGHTS[kind] || []).map(([dx, dy, r, col]) => ({ dx: dx * s, dy: dy * s, r: Math.max(5, r * s), color: col || (pal && pal.glow) || WARM }));
        const flat = ['pond', 'lake', 'rails', 'tidepool', 'pier', 'flowerbed'].includes(kind);
        return {
            kind, c, ox, oy, x, gy, s, p: B.pAt(gy), lights, meta, extra: extra || {}, flat, top: STOPS[kind] ? topRow(c) : 0,
            anim: meta && BANIM[kind] ? BANIM[kind] : ANIMS[kind],
            foot: meta && meta.foot ? meta.foot : (flat ? s * 1.3 : s * 0.75),
            door: meta && meta.door != null && !(extra && extra.noPath) ? meta.door : null,
            doorW: meta && meta.doorW ? meta.doorW : 6
        };
    }

    // first row of a piece's picture with anything in it
    function topRow(c) {
        const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
        for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) if (d[(y * c.width + x) * 4 + 3] > 0) return y;
        return 0;
    }

    // ---------------------------------------------------------------- tall grass
    // A patch of tall grass on the path between each pair of places. It stands just in
    // front of your feet, so you wade through it; wild Pokemon hide in it.
    const GRASS = {
        meadow: ['#2a6a26', '#3f9a34', '#6cc44c', '#9ae070'],
        forest: ['#1a4a22', '#2a6a30', '#46904a', '#6ab45e'],
        coast: ['#6a7a34', '#93a646', '#c2d06a', '#e4ec9a'],
        canyon: ['#7a5a26', '#a8843a', '#d2b05a', '#f0d888'],
        snow: ['#3e6a70', '#5e9098', '#a8ccd4', '#f4fbff'],
        marsh: ['#2e4a30', '#46683e', '#6a8a50', '#9ab070'],
        night: ['#0e2a30', '#16404a', '#24606a', '#3a8a8a'],
        hollow: ['#22142a', '#36203e', '#52345a', '#7a5a7e']
    };
    const RUBBLE = ['#1e1828', '#3a3048', '#5a4e6c', '#7e72a0'];
    J.grassColor = area => (GRASS[area] || RUBBLE)[2];
    // One row of a tall-grass field. The field is drawn as several rows, each sorted by
    // depth on its own, so you can wade into it and the rows in front hide your legs.
    // `back` (0..1) darkens the rows further from the camera.
    function grassRow(area, w, h, r, back) {
        const c = makeCanvas(w, h), g = c.getContext('2d');
        const px = (x, y, col) => { g.fillStyle = col; g.fillRect(x, y, 1, 1); };
        const P = GRASS[area];
        // the trampled ground under this row, a shade darker than the meadow
        g.fillStyle = SK.rgba((P || RUBBLE)[0], 0.4);
        g.fillRect(2, h - 6, w - 4, 6);
        g.fillRect(1, h - 5, 1, 4); g.fillRect(w - 2, h - 5, 1, 4);
        if (!P) {
            // the cavern: loose rubble where Pokemon burrow
            for (let i = 0; i < w / 6; i++) {
                const x = 4 + r() * (w - 8), rad = 1.2 + r() * 2.2, y = h - 2 - rad * 0.6 - r() * 2;
                g.fillStyle = RUBBLE[0]; SK.ellipse(g, x, y + 0.5, rad + 0.8, rad * 0.75 + 0.8);
                g.fillStyle = RUBBLE[1 + Math.floor(r() * 2)]; SK.ellipse(g, x, y, rad, rad * 0.72);
                px(R(x - rad * 0.4), R(y - rad * 0.4), RUBBLE[3]);
            }
            threshold(c);
            return c;
        }
        // clumps of blades fanning out, shorter towards the ends of the row
        const cols = back > 0.5 ? [P[0], P[1], P[2]] : [P[1], P[2], P[3]];
        const base = h - 2;
        for (let x = 3 + Math.floor(r() * 2); x < w - 3; x += 3 + Math.floor(r() * 2)) {
            const env = Math.min(1, Math.min(x, w - x) / (w * 0.14));
            const tall = (6 + r() * 6) * (0.45 + 0.55 * env);
            for (let b = -2; b <= 2; b++) {
                const bh = Math.max(3, R(tall * (1 - Math.abs(b) * 0.16)));
                const lean = b * 0.55 + (r() - 0.5) * 0.6;
                for (let k = 0; k < bh; k++) {
                    const f = k / bh;
                    px(R(x + b * 0.6 + lean * f * 3), base - k, f < 0.35 ? cols[0] : f < 0.8 ? cols[1] : cols[2]);
                }
            }
        }
        threshold(c);
        return c;
    }
    // A patch of tall grass between two places, deep enough to walk into from the path or
    // to walk around along the meadow in front. Rows from the back of the path forward.
    const FIELD = { top: -10, step: 5, rows: 7 };
    // x: across, in screen widths from the place centre; top: rows start this far below the
    // usual walking line; wide: width in screen widths
    function grassField(area, B, i, x = 0.85, top = FIELD.top, wide = 0.36, n = FIELD.rows) {
        const W = R(B.VW * wide), h = 18, mid = (n - 1) / 2;
        // rows line up when the field is in the middle of the screen
        const anchor = B.VW * (FOCUS + x - 0.5);
        const out = [];
        for (let k = 0; k < n; k++) {
            const t = (k - mid) / (mid + 0.7);
            const w = Math.max(20, R(W * Math.sqrt(1 - t * t)));
            const gy = B.footY - B.H + top + k * FIELD.step;
            out.push({
                kind: 'tallgrass', grass: true, c: grassRow(area, w, h, rng(4200 + i * 31 + k * 7), 1 - k / (n - 1)), ox: R(w / 2), oy: h - 1,
                x, anchor, gy, s: 10, p: B.pAt(gy), lights: [], meta: null, extra: {}, flat: true, anim: null,
                foot: w / 2, door: null, doorW: 6, top: 0
            });
        }
        return out;
    }

    function buildJourney(area, B, L) {
        const list = PLACES[area];
        if (!list) return null;
        const PL = placeLen(B);
        // tall grass on the path between places, and a bigger patch out in the meadow below
        const deep = B.EXT ? R(B.VH - B.footY + B.EXT * 0.3) : 0;
        const places = list.map((pl, pi) => ({
            name: pl.name, cam: pi * PL,
            pieces: [...pl.items.map((it, i) => buildPiece(B, L, area, it, i, pi)).filter(Boolean), ...grassField(area, B, pi),
                ...(deep ? grassField(area, B, pi + 50, pi % 2 ? 0.1 : 0.45, deep, 0.5, 9) : [])]
        }));
        return { places, PL, len: PL * places.length, cur: -1 };
    }

    // signed camera distance from a place, taking the shortest way round the loop
    const rel = (S, cam) => { const len = S.L.journey.len; return wrap(S.camX - cam + len / 2, len) - len / 2; };
    // a piece's screen x; anchored pieces (the grass rows) line up at their anchor instead of
    // at the place's centre, so a field reads as one patch while you walk through it
    const screenX = (S, pl, pc) => {
        const r = rel(S, pl.cam);
        return pc.anchor != null ? S.VW * (FOCUS + pc.x) - pc.anchor - (r - pc.anchor) * pc.p : S.VW * (FOCUS + pc.x) - r * pc.p;
    };
    // in battle, drop pieces standing near the front or right behind the opponent, so a
    // lit house never reads as a box around the wild Pokemon
    const inBattleView = (S, pc, sx) => {
        if (S.mode !== 'battle' || pc.meta) return true; // buildings fade out instead
        if (pc.gy >= S.B.farY - S.B.H - 4) return false;
        return pc.flat || Math.abs(sx - S.VW * 0.71) > pc.foot + S.VH * 0.14;
    };

    function visible(S, fn) {
        const Jn = S.L && S.L.journey;
        if (!Jn) return;
        for (const pl of Jn.places) {
            const r = rel(S, pl.cam);
            if (Math.abs(r) > Jn.PL * 1.6) continue;
            for (const pc of pl.pieces) {
                const sx = screenX(S, pl, pc);
                if (sx < -pc.ox - 40 || sx > S.VW + pc.ox + 40 || !inBattleView(S, pc, sx)) continue;
                fn(pc, sx, S.B.H + pc.gy, pl);
            }
        }
    }

    // Buildings are drawn to the scale of the path you walk, so when a Pokemon or a trainer
    // steps up close they would look like toys behind it. Fade every building (and its
    // glows and walkway) out while something is facing you, and bring them back after.
    J.fade = 1;
    const closeUp = S => S.mode === 'battle' || S.npcOn || !!(SK.Wildlife && SK.Wildlife.list.some(w => w.held));
    function fadeStep(S, dt) {
        const to = closeUp(S) ? 0 : 1;
        J.fade = to < J.fade ? Math.max(to, J.fade - dt * 2.2) : Math.min(to, J.fade + dt * 1.2);
    }
    const alphaOf = pc => (pc.meta ? J.fade : 1);

    // a little bouncing arrow over the thing you can use
    function marker(g, S, x, y) {
        const b = R(Math.abs(Math.sin(S.t * 5)) * -2);
        y += b;
        g.fillStyle = '#1e1a26';
        for (let i = 0; i < 5; i++) g.fillRect(R(x - 5 + i), R(y + i - 1), 11 - i * 2, 1);
        g.fillRect(R(x - 4), R(y - 2), 9, 1);
        g.fillStyle = '#ffffff';
        for (let i = 0; i < 4; i++) g.fillRect(R(x - 3 + i), R(y + i - 1), 7 - i * 2, 1);
        g.fillStyle = '#ffe066';
        g.fillRect(R(x - 3), R(y - 1), 7, 1);
    }
    const focusOn = S => J.focus && S.mode === 'explore' && !S.npcOn && performance.now() - J.focusAt < 400;
    J.depthItems = function (S) {
        const out = [];
        visible(S, (pc, sx, base, pl) => {
            const a = alphaOf(pc);
            if (a < 0.02) return;
            out.push({ y: base, glow: pc.lights.length && SK.DayCycle ? (lg, k) => SK.DayCycle.pieceLights(lg, pc.lights, R(sx), base, k * a) : null, draw: g => {
                if (a < 1) g.globalAlpha = a;
                g.drawImage(pc.c, R(sx - pc.ox), R(base - pc.oy));
                if (pc.anim) pc.anim(g, R(sx), base, pc.s, S, pc);
                g.globalAlpha = 1;
                if (pc === J.focus && focusOn(S)) {
                    const mx = pc.door != null ? S.VW * (FOCUS + pc.x) + pc.door - rel(S, pl.cam) * pc.p : sx;
                    marker(g, S, mx, base - pc.oy + pc.top - 9);
                }
            } });
        });
        return out;
    };
    // are feet at (x, y) on screen inside a patch of tall grass? Each row covers the ground
    // from its own base back to the row behind it.
    J.inGrass = function (S, x, y = S.B.footY) {
        let hit = false;
        visible(S, (pc, sx, base) => {
            if (pc.grass && y > base - FIELD.step - 1 && y <= base + 1 && Math.abs(sx - x) < pc.foot - 4) hit = true;
        });
        return hit;
    };
    // the usable piece you're standing in front of: { kind, place, key } or null
    J.focus = null; J.focusAt = 0;
    J.nearStop = function (S, x, y = S.B.footY) {
        let best = null, bd = 1e9;
        // everything you can use stands behind the path, so you need to be on it
        if (J.fade > 0.6 && y <= S.B.footY + 8) {
            const B = S.B, end = pathTop(B) + 5;
            visible(S, (pc, sx, base, pl) => {
                if (!STOPS[pc.kind]) return;
                let cx = sx, reach;
                if (pc.door != null && pc.gy < end) { cx = S.VW * (FOCUS + pc.x) + pc.door - rel(S, pl.cam) * B.pAt(end); reach = Math.max(7, pc.doorW / 2 + 6); }
                else reach = Math.max(9, Math.min(pc.foot * 0.75, S.VW * 0.12));
                const d = Math.abs(cx - x);
                if (d < reach && d < bd) { bd = d; best = { pc, pl }; }
            });
        }
        J.focus = best ? best.pc : null;
        J.focusAt = performance.now();
        if (!best) return null;
        const Jn = S.L.journey;
        return { kind: best.pc.kind, place: best.pl.name, key: `${S.biomeId}:${Jn.places.indexOf(best.pl)}:${best.pl.pieces.indexOf(best.pc)}` };
    };
    // A dirt walkway from each door down to the main path. It is drawn on the ground row
    // by row with the ground's own parallax, so it stays attached at both ends.
    J.groundFx = function (g, S) {
        const Jn = S.L && S.L.journey;
        if (!Jn || !Jn.walk) return;
        const B = S.B, end = pathTop(B) + 5, { col, edge, light, dark } = Jn.walk;
        if (J.fade < 0.02) return;
        if (J.fade < 1) g.globalAlpha = J.fade;
        visible(S, (pc, sx, base, pl) => {
            if (pc.door == null || pc.gy >= end) return;
            const r0 = rel(S, pl.cam), cx0 = S.VW * (FOCUS + pc.x) + pc.door;
            const w0 = pc.doorW + 2, w1 = Math.max(w0 + 6, pc.doorW * 2.1);
            const span = Math.max(1, end - pc.gy);
            for (let gy = pc.gy; gy <= end; gy++) {
                const k = (gy - pc.gy) / span;
                const cx = cx0 - r0 * B.pAt(gy), hw = lerp(w0, w1, k) / 2;
                const xl = R(cx - hw), xr = R(cx + hw), y = B.H + gy;
                g.fillStyle = col; g.fillRect(xl, y, xr - xl, 1);
                g.fillStyle = edge; g.fillRect(xl - 1, y, 1, 1); g.fillRect(xr, y, 1, 1);
                const h = (gy * 37 + R(pc.x * 1000)) % 11;
                if (h < 3) { g.fillStyle = h ? light : dark; g.fillRect(R(cx - hw + ((gy * 13) % Math.max(1, xr - xl))), y, 1, 1); }
            }
        });
        g.globalAlpha = 1;
    };
    function sampleWalk(B, L) {
        const c = L.ground;
        if (!c || !c.getContext) return null;
        const row = Math.max(0, Math.min(c.height - 1, B.footY - B.H));
        const d = c.getContext('2d').getImageData(0, row, Math.min(c.width, 96), 1).data;
        const count = new Map();
        for (let i = 0; i < d.length; i += 4) { const k = (d[i] << 16) | (d[i + 1] << 8) | d[i + 2]; count.set(k, (count.get(k) || 0) + 1); }
        let best = 0, n = 0;
        for (const [k, v] of count) if (v > n) { n = v; best = k; }
        const col = '#' + best.toString(16).padStart(6, '0');
        const mixh = (a, b, t) => '#' + SK.mixRgb(a, b, t).map(v => v.toString(16).padStart(2, '0')).join('');
        return { col, edge: mixh(col, '#2a1e14', 0.35), light: mixh(col, '#ffffff', 0.22), dark: mixh(col, '#2a1e14', 0.18) };
    }
    // window and lamp glows on screen: [{ x, y, r, color }]
    J.glows = function (S) {
        const out = [];
        visible(S, (pc, sx, base) => {
            const a = alphaOf(pc);
            if (a < 0.02) return;
            for (const l of pc.lights) out.push({ x: sx + l.dx, y: base + l.dy, r: l.r, color: l.color, a });
        });
        return out;
    };
    // is a spot on the ground taken by a piece (so wild Pokemon don't pop out of a pond)?
    J.blocked = function (S, x, gy) {
        let hit = false;
        visible(S, (pc, sx) => {
            if (hit) return;
            const half = pc.foot;
            const deep = pc.flat ? pc.s * 0.5 : (pc.meta ? Math.max(8, pc.s * 0.5) : 8);
            if (Math.abs(x - sx) < half && gy <= pc.gy + 4 && gy >= pc.gy - deep) hit = true;
        });
        return hit;
    };
    J.placeName = function (S) {
        const Jn = S && S.L && S.L.journey;
        if (!Jn) return '';
        const i = ((Math.round(S.camX / Jn.PL) % Jn.places.length) + Jn.places.length) % Jn.places.length;
        return Jn.places[i].name;
    };
    // where to stand on arriving in an area: where you left off, or the first place
    J.startX = function (id) { return J.pos[id] != null ? J.pos[id] : 0; };
    J.snapshot = function (S) {
        const out = { ...J.pos };
        if (S && S.biomeId) out[S.biomeId] = Math.round(S.camX);
        return out;
    };
    J.restore = function (pos) { J.pos = pos && typeof pos === 'object' ? { ...pos } : {}; };

    function track(S) {
        const Jn = S.L.journey;
        if (!Jn) return;
        const i = ((Math.round(S.camX / Jn.PL) % Jn.places.length) + Jn.places.length) % Jn.places.length;
        if (i === Jn.cur) return;
        const first = Jn.cur < 0;
        Jn.cur = i;
        if (first || S.mode !== 'explore') return;
        const el = document.getElementById('location-banner');
        if (el) {
            el.textContent = Jn.places[i].name;
            el.classList.remove('show');
            void el.offsetWidth;
            el.classList.add('show');
        }
        if (J.onPlace) J.onPlace(S.biomeId, Jn.places[i].name);
    }

    // ---------------------------------------------------------------- hook in
    for (const id of Object.keys(SK.BIOMES)) {
        const def = SK.BIOMES[id];
        const build = def.build, events = def.events, depth = def.depthItems, lights = def.lights, groundFx = def.groundFx;
        def.build = B => {
            const specs = [], props = SK.props;
            SK.props = (BB, o) => { specs.push(o); return props(BB, o); };
            let L;
            try { L = build(B); } finally { SK.props = props; }
            const near = specs.reduce((a, o) => (!a || o.gy > a.gy ? o : a), null);
            if (near && B.EXT) {
                const v = B.VH, cap = v * 0.11;
                const sz = [Math.min(near.size[0], cap * 0.6), Math.min(near.size[1], cap)];
                for (const [k, f] of [[1, 0.22], [2, 0.62], [3, 0.95]]) {
                    L.props.push(props(B, Object.assign({}, near, {
                        gy: R(B.GH + B.EXT * f), seed: (near.seed || 1) + 97 * k,
                        size: [sz[0] * (1 + f * 0.25), sz[1] * (1 + f * 0.25)], gap: [near.gap[0] * 1.3, near.gap[1] * 1.6]
                    })));
                }
                L.props.sort((a, b) => a.gy - b.gy);
            }
            L.journey = buildJourney(id, B, L);
            if (L.journey) L.journey.walk = sampleWalk(B, L);
            return L;
        };
        def.events = (S, L, dt) => {
            if (events) events(S, L, dt);
            if (!L.journey) return;
            track(S); fadeStep(S, dt);
            const T = S.actors.trainer;
            if (S.mode === 'explore' && Math.hypot(S.walkV, S.walkVY) > 1 && Math.random() < dt * 16 && J.inGrass(S, T.x + T.ox, T.y)) {
                SK.FX.particle(S, { x: T.x + (Math.random() - 0.5) * 12, y: T.y - 3 - Math.random() * 6, vx: (Math.random() - 0.5) * 30, vy: -18 - Math.random() * 14, ay: 70, life: 0.45, size: 1, color: J.grassColor(id) });
            }
        };
        def.depthItems = (S, L) => [...(depth ? depth(S, L) : []), ...J.depthItems(S)];
        def.groundFx = (g, S, L) => { if (groundFx) groundFx(g, S, L); if (L.journey) J.groundFx(g, S); };
        // dark areas (the cave) cut light holes for lamps and crystals
        if (lights) def.lights = (S, L) => [...lights(S, L), ...J.glows(S).map(gl => ({ x: gl.x, y: gl.y, r: gl.r * 1.6, a: 0.75 * gl.a }))];
    }
})(window.SK);
