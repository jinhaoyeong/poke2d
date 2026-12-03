// Scene Kit - the places you walk past in each area.
// Every area is a loop of a few distinct places (a lab, a town, fields, a farm, a
// pond...). They stand just behind the path and scroll past as you explore, so
// walking feels like going somewhere instead of a treadmill. Each piece is drawn
// once per build; window and lamp glows are handed to the day/night cycle.
(function (SK) {
    'use strict';
    const { rng, lerp, clamp, makeCanvas, threshold, wrap, circle, TAU } = SK;
    const T = SK.TREES, LM = SK.LANDMARKS;
    const { box, poly, pline, glow, windmillBlades, lighthouseBeam, chimneySmoke, flame } = SK.draw;
    const R = Math.round;
    const ell = (g, x, y, rx, ry, c) => { g.fillStyle = c; SK.ellipse(g, x, y, rx, ry); };

    // ---------------------------------------------------------------- new pieces (g, x, baseY, size, rng, palette)
    const JD = {
        barn(g, x, y, s) {
            const w = s * 1.1, h = s * 0.55, x0 = x - w / 2, top = y - h;
            box(g, x0, top, w, h + 2, '#c8402a');
            box(g, x0 + w * 0.82, top, w * 0.18, h + 2, '#a0301e');
            poly(g, [[x0 - 2, top + 1], [x0 + w * 0.12, top - s * 0.22], [x, top - s * 0.36], [x0 + w * 0.88, top - s * 0.22], [x0 + w + 2, top + 1]], '#5a3a3a');
            poly(g, [[x, top - s * 0.36], [x0 + w * 0.88, top - s * 0.22], [x0 + w + 2, top + 1], [x, top + 1]], '#462a2a');
            box(g, x0, top, w, 1, '#f4efe2');
            const dw = w * 0.32, dh = h * 0.72;
            box(g, x - dw / 2, y - dh, dw, dh + 2, '#f4efe2');
            box(g, x - dw / 2 + 1, y - dh + 1, dw - 2, dh + 1, '#a0301e');
            pline(g, x - dw / 2 + 1, y - dh + 1, x + dw / 2 - 2, y + 1, '#f4efe2');
            pline(g, x + dw / 2 - 2, y - dh + 1, x - dw / 2 + 1, y + 1, '#f4efe2');
            box(g, x - s * 0.08, top - s * 0.19, s * 0.16, s * 0.12, '#f4efe2');
            box(g, x - s * 0.06, top - s * 0.17, s * 0.12, s * 0.08, '#3a2418');
        },
        lab(g, x, y, s) {
            const w = s * 1.5, h = s * 0.5, x0 = x - w / 2, top = y - h;
            box(g, x0, top, w, h + 2, '#f4f2ec');
            box(g, x0 + w * 0.86, top, w * 0.14, h + 2, '#d8d4cc');
            const w2 = w * 0.45, h2 = s * 0.22;
            box(g, x0 + w * 0.1, top - 3 - h2, w2, h2, '#ecebe4');
            box(g, x0 + w * 0.1 - 1, top - 5 - h2, w2 + 2, 2, '#5a7a9a');
            box(g, x0 + w * 0.14, top - h2, w2 * 0.9, s * 0.07, '#3a5a8a');
            box(g, x0 - 2, top - 3, w + 4, 3, '#5a7a9a');
            box(g, x0 - 2, top - 3, w + 4, 1, '#7a9aba');
            for (let i = 0; i < 4; i++) {
                const wx = x0 + w * 0.06 + i * w * 0.22;
                if (i === 2) continue;
                box(g, wx, top + h * 0.22, w * 0.15, h * 0.32, '#9fd8ff');
                box(g, wx, top + h * 0.22, w * 0.15, 1, '#ffffff');
            }
            box(g, x0 + w * 0.5, y - h * 0.62, w * 0.16, h * 0.62 + 2, '#7a9aba');
            box(g, x0 + w * 0.58 - 0.5, y - h * 0.62, 1, h * 0.62 + 2, '#4a6a8a');
            const dx = x0 + w * 0.78, dy = top - 3;
            pline(g, dx, dy, dx, dy - s * 0.12, '#8a8a94');
            g.fillStyle = '#d8dce4';
            g.beginPath(); g.ellipse(dx - 1, dy - s * 0.17, s * 0.1, s * 0.05, -0.6, 0, TAU); g.fill();
            box(g, dx - 1, dy - s * 0.18, 2, 2, '#8a8a94');
        },
        center(g, x, y, s) {
            const w = s * 1.3, h = s * 0.55, x0 = x - w / 2, top = y - h;
            box(g, x0, top, w, h + 2, '#f6f2ea');
            box(g, x0 + w * 0.86, top, w * 0.14, h + 2, '#dcd6ca');
            box(g, x0 - 2, top - s * 0.17, w + 4, s * 0.17, '#e0483a');
            box(g, x0 - 2, top - s * 0.17, w + 4, 1, '#ff7a6a');
            box(g, x0 - 2, top - 1, w + 4, 1, '#a8301e');
            const br = Math.max(2, s * 0.06), bx = x, by = top - s * 0.085;
            g.fillStyle = '#3a3a44'; circle(g, bx, by, br + 1);
            g.fillStyle = '#ffffff'; circle(g, bx, by, br);
            g.fillStyle = '#e0483a'; g.beginPath(); g.arc(bx, by, br, Math.PI, 0); g.fill();
            box(g, bx - br, by - 0.5, br * 2, 1, '#3a3a44');
            g.fillStyle = '#ffffff'; circle(g, bx, by, 1.2);
            box(g, x - w * 0.13, y - h * 0.6, w * 0.26, h * 0.6 + 2, '#7ac8f0');
            box(g, x - 0.5, y - h * 0.6, 1, h * 0.6 + 2, '#4a8ab0');
            box(g, x0 + w * 0.07, top + h * 0.25, w * 0.18, h * 0.3, '#9fd8ff');
            box(g, x0 + w * 0.75, top + h * 0.25, w * 0.18, h * 0.3, '#9fd8ff');
        },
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
        lookout(g, x, y, s) {
            const h = s, w = s * 0.42;
            pline(g, x - w * 0.5, y + 1, x - w * 0.32, y - h * 0.62, '#6a4a2a', 2);
            pline(g, x + w * 0.5, y + 1, x + w * 0.32, y - h * 0.62, '#6a4a2a', 2);
            pline(g, x - w * 0.45, y - h * 0.1, x + w * 0.38, y - h * 0.5, '#5a3a22');
            pline(g, x + w * 0.45, y - h * 0.1, x - w * 0.38, y - h * 0.5, '#5a3a22');
            const cw = w * 1.3, ch = h * 0.24, ct = y - h * 0.62 - ch;
            box(g, x - cw / 2, ct, cw, ch, '#8a5a34');
            box(g, x - cw / 2 + 2, ct + 2, cw - 4, ch * 0.42, '#3a4a5a');
            box(g, x - cw / 2 - 2, y - h * 0.62, cw + 4, 2, '#5a3a22');
            poly(g, [[x - cw / 2 - 3, ct + 1], [x, ct - s * 0.18], [x + cw / 2 + 3, ct + 1]], '#3f7a3a');
            box(g, x + cw / 2 - 1, ct - s * 0.32, 1, s * 0.2, '#5a3a22');
            poly(g, [[x + cw / 2, ct - s * 0.32], [x + cw / 2 + s * 0.14, ct - s * 0.28], [x + cw / 2, ct - s * 0.24]], '#e8483a');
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
        hut(g, x, y, s) {
            const w = s * 0.8, h = s * 0.45, x0 = x - w / 2, top = y - h;
            for (let i = 0; i < w; i += 2) box(g, x0 + i, top, 2, h + 2, (i / 2) % 2 ? '#c89a5a' : '#b0844a');
            box(g, x0 + w * 0.28, top + h * 0.28, w * 0.44, h * 0.3, '#3a2a1a');
            box(g, x0 + w * 0.24, top + h * 0.58, w * 0.52, 2, '#8a5a34');
            poly(g, [[x0 - 4, top + 2], [x, top - s * 0.3], [x0 + w + 4, top + 2]], '#d8b860');
            for (let i = 0; i < w + 8; i += 2) box(g, x0 - 4 + i, top + 1, 1, 3, '#b8983e');
            ell(g, x0 + w + 3, y - s * 0.22, 1.6, s * 0.22, '#ff7a5a');
            ell(g, x0 + w + 7, y - s * 0.2, 1.6, s * 0.2, '#3ab0e8');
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
        stormtower(g, x, y, s) {
            const h = s * 1.3, w = s * 0.36, c = '#4a5058', c2 = '#5e646c';
            pline(g, x - w / 2, y + 1, x - w * 0.12, y - h, c, 2);
            pline(g, x + w / 2, y + 1, x + w * 0.12, y - h, c, 2);
            for (let k = 0.06; k < 0.9; k += 0.12) {
                const y0 = y - h * k, y1 = y - h * (k + 0.12);
                const h0 = lerp(w / 2, w * 0.12, k), h1 = lerp(w / 2, w * 0.12, k + 0.12);
                pline(g, x - h0, y0, x + h1, y1, c2);
                pline(g, x + h0, y0, x - h1, y1, c2);
                box(g, x - h0, y0, h0 * 2, 1, c);
            }
            box(g, x - w * 0.3, y - h - s * 0.1, w * 0.6, s * 0.1, '#6a7078');
            box(g, x - w * 0.3, y - h - s * 0.1, w * 0.6, 1, '#8a9098');
            box(g, x - 0.5, y - h - s * 0.34, 1, s * 0.24, '#9aa0a8');
            box(g, x - 3, y - h - s * 0.06, 6, 2, '#2a3038');
        },
        boardwalk(g, x, y, s) {
            const w = s * 1.4;
            ell(g, x, y - 1, w * 0.55, s * 0.08, '#4a5a4a');
            for (let i = 0; i < w; i += 2) box(g, x - w / 2 + i, y - s * 0.16, 2, 2, (i / 2) % 2 ? '#7a6a48' : '#8a7a56');
            for (let i = 0; i <= w; i += w / 4) box(g, x - w / 2 + i, y - s * 0.16, 1, s * 0.16 + 2, '#3a3020');
            box(g, x - w / 2, y - s * 0.3, w, 1, '#6a5a3a');
            for (let i = 0; i <= w; i += w / 6) box(g, x - w / 2 + i, y - s * 0.3, 1, s * 0.14, '#5a4a30');
        },
        machine(g, x, y, s) {
            box(g, x - s * 0.5, y - s * 0.38, s, s * 0.38 + 2, '#6a6a5a');
            box(g, x - s * 0.5, y - s * 0.38, s, 1, '#8a8a78');
            box(g, x + s * 0.3, y - s * 0.38, s * 0.2, s * 0.38 + 2, '#55554a');
            for (let k = 0; k < 4; k++) box(g, x - s * 0.44 + k * s * 0.24, y - s * 0.34, 1, 1, '#4a4a3e');
            box(g, x - s * 0.36, y - s * 0.28, s * 0.26, s * 0.14, '#1e2a1e');
            box(g, x + s * 0.02, y - s * 0.62, s * 0.08, s * 0.24, '#5a5a4e');
            g.fillStyle = '#7a6a4a'; circle(g, x - s * 0.62, y - s * 0.2, s * 0.18);
            g.fillStyle = '#5a4a30'; circle(g, x - s * 0.62, y - s * 0.2, s * 0.07);
            for (let k = 0; k < 8; k++) {
                const a = (k / 8) * TAU;
                box(g, x - s * 0.62 + Math.cos(a) * s * 0.2 - 1, y - s * 0.2 + Math.sin(a) * s * 0.2 - 1, 2, 2, '#7a6a4a');
            }
            ell(g, x, y + 1, s * 0.8, s * 0.07, '#4a4030');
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
        igloo(g, x, y, s) {
            g.fillStyle = '#e6eef8';
            g.beginPath(); g.ellipse(x, y + 1, s * 0.55, s * 0.45, 0, Math.PI, 0); g.fill();
            g.fillStyle = '#c8d6e8';
            g.beginPath(); g.ellipse(x + s * 0.1, y + 1, s * 0.45, s * 0.38, 0, Math.PI * 1.5, 0); g.fill();
            for (let k = 1; k < 4; k++) box(g, x - s * 0.5 + k * 1.5, y - k * s * 0.11, s - k * 3, 1, '#b4c4d8');
            g.fillStyle = '#3a4a6a';
            g.beginPath(); g.ellipse(x - s * 0.1, y + 1, s * 0.13, s * 0.17, 0, Math.PI, 0); g.fill();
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
    const draw = kind => JD[kind] || LM[kind] || T[kind];

    // glows that light up after dark: [dx, dy, radius, color] in units of the piece size
    const WARM = '#ffcf70';
    const LIGHTS = {
        house: [[-0.31, -0.34, 0.3, WARM], [0.31, -0.34, 0.3, WARM]],
        cabin: [[-0.25, -0.27, 0.35, WARM]],
        center: [[0, -0.18, 0.45, '#fff2c8'], [-0.43, -0.33, 0.3, WARM], [0.43, -0.33, 0.3, WARM]],
        lab: [[-0.52, -0.31, 0.3, '#e8f4ff'], [-0.19, -0.31, 0.3, '#e8f4ff'], [0.47, -0.31, 0.3, '#e8f4ff']],
        barn: [[0, -0.66, 0.25, WARM]],
        windmill: [[0, -0.62, 0.2, WARM]],
        lamp: [[0, -1.05, 0.7, '#ffd890']],
        campfire: [[0, -0.2, 1.4, '#ffb060']],
        lantern: [[0, -0.6, 0.6, '#ffd070']],
        lookout: [[0, -0.74, 0.4, WARM]],
        hut: [[0, -0.28, 0.4, WARM]],
        stilthut: [[-0.28, -0.57, 0.35, WARM]],
        lighthouse: [[0, -1.14, 0.5, '#fff2a8']],
        stormtower: [],
        machine: [[-0.23, -0.21, 0.4, '#7aff9a']],
        stones: [[0, -0.22, 0.9, '#bfe8ff']],
        igloo: [[-0.1, -0.08, 0.4, WARM]],
        village: [[-0.6, -0.25, 0.3, WARM], [0, -0.25, 0.3, WARM], [0.6, -0.25, 0.3, WARM]],
        minebeam: [[0, -0.82, 0.8, '#ffc870']],
        glowshroom: [[0, -0.3, 0.7, '#7ff0ff']],
        crystal: [[0, -0.5, 0.9, null]],
        prism: [[0, -0.6, 1.3, '#d08aff']],
        tablet: [[0, -0.53, 0.35, '#c58aff']]
    };
    // moving parts: (g, x, baseY, size, S, piece)
    const ANIMS = {
        windmill: (g, x, y, s, S) => windmillBlades(g, x, y, s, S),
        lighthouse: (g, x, y, s, S) => lighthouseBeam(g, x, y, s, S),
        campfire: (g, x, y, s, S) => flame(g, x, y, s * 0.5, S),
        house: (g, x, y, s, S, pc) => { if (pc.smoke) chimneySmoke(g, x + s * 0.235, y - s * 0.97, S, '#eef2f8'); },
        cabin: (g, x, y, s, S) => chimneySmoke(g, x + s * 0.235, y - s * 0.9, S),
        stormtower: (g, x, y, s, S) => {
            const on = Math.sin(S.t * 3.2) > 0.2;
            const bx = x, by = y - s * 1.3 - s * 0.34;
            box(g, bx - 1, by - 1, 2, 2, on ? '#ff5a4a' : '#7a2a24');
            if (on) glow(g, bx, by, 8, '#ff5a4a', 0.5);
        },
        stones: (g, x, y, s, S) => glow(g, x, y - s * 0.22, s * 0.7, '#bfe8ff', 0.18 + 0.1 * Math.sin(S.t * 1.4)),
        prism: (g, x, y, s, S) => glow(g, x, y - s * 0.6, s * 1.1, '#c890ff', 0.22 + 0.1 * Math.sin(S.t * 1.8)),
        machine: (g, x, y, s, S) => { if (Math.floor(S.t * 2) % 2) box(g, x - s * 0.32, y - s * 0.24, 2, 2, '#7aff9a'); },
        pond: (g, x, y, s, S, pc) => {
            if (!pc.fireflies) return;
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
    const NIGHT_HOUSE = { wall: '#3a4470', wallDark: '#2a3258', roof: '#4e2c56', roofDark: '#3a1e42', chimney: '#2a3258', door: '#1a2040', window: '#ffd86a' };
    const PLACES = {
        meadow: [
            { name: "Oak's Lab", items: [['lab', 0.02, 0.45, 0.26], ['sign', -0.3, 0.9, 0.08, { board: '#e0c080' }], ['flowerbed', -0.24, 0.62, 0.14], ['round', 0.34, 0.22, 0.24, TREE_G], ['mailbox', 0.27, 0.82, 0.08], ['fence', -0.42, 0.75, 0.07], ['fence', 0.43, 0.8, 0.07]] },
            { name: 'Lumen Town', items: [['house', -0.3, 0.4, 0.2, {}, { smoke: true }], ['center', 0.04, 0.5, 0.21], ['house', 0.36, 0.3, 0.18, { roof: '#3a7ad0', roofDark: '#2a5aa0' }, { smoke: true }], ['lamp', -0.12, 0.88, 0.12], ['lamp', 0.22, 0.88, 0.12], ['flowerbed', 0.2, 0.62, 0.1], ['mailbox', -0.42, 0.8, 0.08]] },
            { name: 'Wildflower Fields', items: [['sunflowers', -0.36, 0.7, 0.1], ['flowerbed', -0.12, 0.4, 0.2], ['round', 0.12, 0.2, 0.3, TREE_G], ['sunflowers', 0.3, 0.55, 0.11], ['flowerbed', 0.38, 0.82, 0.14], ['sign', -0.02, 0.9, 0.08], ['bush', -0.45, 0.35, 0.12, BUSH_B]] },
            { name: 'Windmill Farm', items: [['windmill', -0.22, 0.32, 0.3], ['barn', 0.18, 0.42, 0.24], ['hay', -0.02, 0.75, 0.08], ['hay', 0.4, 0.8, 0.09], ['fence', -0.4, 0.82, 0.07], ['fence', -0.3, 0.82, 0.07], ['fence', 0.3, 0.9, 0.07], ['sunflowers', 0.45, 0.55, 0.08]] },
            { name: 'Lumen Pond', items: [['pond', 0.0, 0.55, 0.3], ['cattails', -0.28, 0.6, 0.1], ['cattails', 0.28, 0.66, 0.09], ['log', 0.2, 0.85, 0.08], ['round', -0.38, 0.2, 0.26, TREE_G], ['beehive', 0.42, 0.25, 0.24], ['sign', -0.1, 0.92, 0.08]] }
        ],
        forest: [
            { name: 'Old Woods', items: [['stump', -0.3, 0.7, 0.1], ['log', 0.05, 0.8, 0.1], ['mushroom', -0.12, 0.6, 0.08, { cap: '#d8403a' }], ['mushroom', -0.08, 0.62, 0.06, { cap: '#e0a030' }], ['round', 0.3, 0.3, 0.32, FOREST_T], ['bush', -0.45, 0.4, 0.14, FOREST_T], ['sign', 0.4, 0.9, 0.08]] },
            { name: 'Ranger Station', items: [['lookout', -0.18, 0.35, 0.34], ['cabin', 0.18, 0.45, 0.2, {}, {}], ['crate', 0.38, 0.8, 0.07], ['barrel', 0.44, 0.78, 0.07], ['sign', -0.4, 0.9, 0.08, { board: '#d0a060' }], ['stump', 0.02, 0.85, 0.08]] },
            { name: 'Shrine Gate', items: [['gate', 0.0, 0.4, 0.3, { red: '#c8402a', dark: '#8a2a1c' }], ['lantern', -0.26, 0.7, 0.12], ['lantern', 0.26, 0.7, 0.12], ['round', -0.45, 0.25, 0.3, FOREST_T], ['round', 0.45, 0.25, 0.3, FOREST_T]] },
            { name: 'Mossy Creek', items: [['bridge', 0.0, 0.62, 0.28], ['rock', -0.3, 0.7, 0.1, { dark: '#5a6a5a', mid: '#7a8a76' }], ['rock', 0.28, 0.78, 0.08, { dark: '#5a6a5a', mid: '#7a8a76' }], ['bush', -0.42, 0.35, 0.14, FOREST_T], ['log', 0.4, 0.85, 0.08]] },
            { name: 'Berry Grove', items: [['bush', -0.34, 0.5, 0.16, { dark: '#2f6a2c', mid: '#46883c', berry: '#ff5a8a' }], ['bush', -0.1, 0.35, 0.18, { dark: '#2f6a2c', mid: '#46883c', berry: '#7fb0ff' }], ['beehive', 0.18, 0.25, 0.3], ['bush', 0.38, 0.55, 0.15, { dark: '#2f6a2c', mid: '#46883c', berry: '#ffd84a' }], ['mushroom', 0.05, 0.8, 0.07, { cap: '#d8403a' }]] }
        ],
        coast: [
            { name: 'Sunny Beach', items: [['umbrella', -0.3, 0.5, 0.11, { a: '#e8483a', b: '#ffffff', towel: '#4ab0e8' }], ['sandcastle', -0.05, 0.75, 0.09], ['umbrella', 0.22, 0.4, 0.1, { a: '#3a7ad0', b: '#ffffff', towel: '#ffd23a' }], ['palm', 0.42, 0.3, 0.3, { trunk: '#8a6a42', trunkLight: '#a8865a', dark: '#2f8a4a', mid: '#4aa860', nut: '#6a4a2a' }]] },
            { name: 'Fishing Pier', items: [['pier', 0.05, 0.0, 0.3], ['barrel', -0.3, 0.6, 0.08], ['crate', -0.22, 0.7, 0.08], ['sign', 0.32, 0.85, 0.08], ['barrel', 0.38, 0.55, 0.07]] },
            { name: 'Azure Lighthouse', items: [['rock', -0.02, 0.15, 0.22, { dark: '#5a6a74', mid: '#8a9aa4' }], ['lighthouse', 0.0, 0.2, 0.42], ['rock', -0.32, 0.6, 0.1, { dark: '#5a6a74', mid: '#8a9aa4' }], ['sign', 0.3, 0.88, 0.08]] },
            { name: 'Tide Pools', items: [['tidepool', -0.2, 0.45, 0.22], ['tidepool', 0.25, 0.7, 0.18], ['rock', 0.45, 0.3, 0.12, { dark: '#5a6a74', mid: '#8a9aa4' }]] },
            { name: 'Surf Shack', items: [['hut', -0.05, 0.4, 0.24], ['palm', -0.38, 0.3, 0.3, { trunk: '#8a6a42', trunkLight: '#a8865a', dark: '#2f8a4a', mid: '#4aa860', nut: '#6a4a2a' }], ['umbrella', 0.3, 0.6, 0.1, { a: '#ffd23a', b: '#ffffff', towel: '#e8483a' }], ['lamp', 0.16, 0.85, 0.11]] }
        ],
        canyon: [
            { name: 'Dusty Trail', items: [['cactus', -0.32, 0.55, 0.16, { dark: '#3f6a3a', light: '#5a8a4a' }], ['bones', -0.05, 0.85, 0.08], ['rock', 0.18, 0.45, 0.14, ROCK_C], ['cactus', 0.38, 0.3, 0.2, { dark: '#3f6a3a', light: '#5a8a4a' }], ['sign', 0.05, 0.92, 0.08, { board: '#e0a868', post: '#6a3a22' }]] },
            { name: 'Glyph Cliffs', items: [['tablet', -0.12, 0.4, 0.26], ['tablet', 0.16, 0.5, 0.18], ['hoodoo', 0.42, 0.25, 0.3], ['rock', -0.4, 0.7, 0.1, ROCK_C]] },
            { name: 'Prism Ruins', items: [['ruins', 0.0, 0.4, 0.28], ['pillar', -0.38, 0.75, 0.14, { stone: '#d8a878', hi: '#f0c898', dark: '#a07650' }], ['pillar', 0.36, 0.8, 0.1, { stone: '#d8a878', hi: '#f0c898', dark: '#a07650' }], ['tablet', 0.24, 0.3, 0.16]] },
            { name: 'Hoodoo Pass', items: [['hoodoo', -0.3, 0.3, 0.34], ['hoodoo', 0.05, 0.45, 0.26], ['hoodoo', 0.34, 0.2, 0.4], ['cactus', 0.18, 0.8, 0.12, { dark: '#3f6a3a', light: '#5a8a4a' }]] },
            { name: 'Canyon Camp', items: [['tent', -0.2, 0.45, 0.16], ['campfire', 0.02, 0.7, 0.1], ['barrel', 0.2, 0.6, 0.08], ['crate', 0.27, 0.62, 0.08], ['minecart', 0.42, 0.4, 0.12], ['sign', -0.42, 0.88, 0.08, { board: '#e0a868', post: '#6a3a22' }]] }
        ],
        marsh: [
            { name: 'Reed Beds', items: [['cattails', -0.35, 0.6, 0.12], ['lilypads', -0.12, 0.45, 0.14], ['cattails', 0.05, 0.75, 0.1], ['willow', 0.3, 0.25, 0.32, { trunk: '#4a4030', dark: '#4a6a4a', mid: '#5a7a58' }], ['stump', 0.42, 0.8, 0.08, { bark: '#4a4030', top: '#8a7a5a', ring: '#6a5a40' }]] },
            { name: 'Stilt Village', items: [['stilthut', -0.25, 0.4, 0.22], ['stilthut', 0.15, 0.3, 0.18], ['boardwalk', -0.04, 0.72, 0.16], ['lamp', 0.36, 0.85, 0.11, { post: '#2a2a30' }], ['cattails', 0.44, 0.6, 0.1]] },
            { name: 'Storm Tower', items: [['stormtower', 0.02, 0.3, 0.36], ['machine', -0.32, 0.65, 0.12], ['sign', 0.3, 0.88, 0.08], ['cattails', 0.4, 0.55, 0.1]] },
            { name: 'Old Boardwalk', items: [['boardwalk', -0.15, 0.55, 0.22], ['willow', -0.42, 0.25, 0.3, { trunk: '#4a4030', dark: '#4a6a4a', mid: '#5a7a58' }], ['lilypads', 0.2, 0.45, 0.14], ['lamp', 0.1, 0.88, 0.11, { post: '#2a2a30' }]] },
            { name: 'Humming Machine', items: [['machine', 0.0, 0.5, 0.24], ['crate', -0.3, 0.75, 0.08], ['barrel', 0.3, 0.7, 0.08], ['cattails', 0.42, 0.55, 0.1], ['cattails', -0.42, 0.6, 0.1]] }
        ],
        snow: [
            { name: 'Snowfields', items: [['snowman', -0.2, 0.7, 0.12], ['pine', -0.42, 0.3, 0.3, PINE_S], ['pine', 0.3, 0.2, 0.34, PINE_S], ['sign', 0.1, 0.9, 0.08, { board: '#c89a5a' }]] },
            { name: 'Ski Lodge', items: [['cabin', -0.18, 0.4, 0.22], ['cabin', 0.2, 0.3, 0.17], ['fence', -0.4, 0.85, 0.07, { post: '#6a4a2a', rail: '#8a6a42', hi: '#f8fbff' }], ['lamp', 0.02, 0.88, 0.11], ['pine', 0.44, 0.25, 0.28, PINE_S]] },
            { name: 'Frozen Lake', items: [['lake', 0.0, 0.5, 0.3], ['pine', -0.42, 0.25, 0.3, PINE_S], ['snowman', 0.38, 0.8, 0.1]] },
            { name: 'Ice Spires', items: [['crystal', -0.25, 0.4, 0.22, { dark: '#7ab8e0', light: '#e8f8ff', glow: '#bfe8ff' }], ['crystal', 0.05, 0.25, 0.3, { dark: '#6aa8d8', light: '#e0f4ff', glow: '#bfe8ff' }], ['crystal', 0.32, 0.6, 0.16, { dark: '#7ab8e0', light: '#e8f8ff', glow: '#bfe8ff' }]] },
            { name: 'Summit Shrine', items: [['flags', -0.05, 0.4, 0.24], ['igloo', 0.32, 0.55, 0.18], ['pine', -0.4, 0.3, 0.3, PINE_S], ['lantern', 0.12, 0.8, 0.11]] }
        ],
        night: [
            { name: 'Moonlit Path', items: [['lamp', -0.3, 0.85, 0.12, { post: '#2a2a36' }], ['lamp', 0.22, 0.85, 0.12, { post: '#2a2a36' }], ['fence', -0.05, 0.75, 0.07, { post: '#2a2a30', rail: '#3a3a44', hi: '#5a5a6a' }], ['round', 0.4, 0.25, 0.28, { trunk: '#1a1a24', dark: '#0e2228', mid: '#163238', light: '#22464c' }]] },
            { name: 'Starlight Camp', items: [['tent', -0.22, 0.45, 0.16, { tent: '#3a5aa0', dark: '#2a4080' }], ['campfire', 0.0, 0.72, 0.1], ['tent', 0.22, 0.35, 0.14], ['log', 0.12, 0.85, 0.08]] },
            { name: 'Moonstone Circle', items: [['stones', 0.0, 0.45, 0.3]] },
            { name: 'Bell Village', items: [['house', -0.28, 0.4, 0.2, NIGHT_HOUSE, { smoke: true }], ['house', 0.1, 0.3, 0.17, NIGHT_HOUSE], ['lamp', -0.05, 0.86, 0.12], ['lamp', 0.36, 0.86, 0.12], ['house', 0.42, 0.45, 0.16, NIGHT_HOUSE]] },
            { name: 'Firefly Pond', items: [['pond', 0.0, 0.55, 0.3, { rim: '#1e3a3a', deep: '#14284a', shallow: '#1e3a64', shine: '#6a88c0' }, { fireflies: true }], ['cattails', -0.3, 0.62, 0.1, { stem: '#1a3a2a' }], ['round', 0.38, 0.22, 0.26, { trunk: '#1a1a24', dark: '#0e2228', mid: '#163238', light: '#22464c' }]] }
        ],
        cave: [
            { name: 'Mine Tunnel', items: [['minebeam', -0.3, 0.4, 0.26], ['rails', 0.0, 0.8, 0.16], ['minecart', 0.05, 0.78, 0.12], ['minebeam', 0.3, 0.4, 0.26], ['barrel', -0.45, 0.7, 0.08, { wood: '#6a4a2a', hi: '#8a6a42' }]] },
            { name: 'Crystal Hall', items: [['crystal', -0.3, 0.45, 0.24, { dark: '#3fa8d0', light: '#c8f8ff', glow: '#6fe8ff' }], ['crystal', 0.0, 0.25, 0.34, { dark: '#c050c8', light: '#ffd0fa', glow: '#ff7af0' }], ['crystal', 0.32, 0.55, 0.2, { dark: '#3fa8d0', light: '#c8f8ff', glow: '#6fe8ff' }], ['glowshroom', 0.16, 0.85, 0.09]] },
            { name: 'Underground Lake', items: [['pond', 0.0, 0.5, 0.34, { rim: '#2e2648', deep: '#1a2a5a', shallow: '#2a4a8a', shine: '#7ab0ff', pads: false }, { fireflies: true }], ['glowshroom', -0.36, 0.7, 0.1], ['glowshroom', 0.34, 0.75, 0.09]] },
            { name: 'Fossil Wall', items: [['fossil', -0.05, 0.4, 0.28], ['rock', 0.3, 0.7, 0.12, { dark: '#2e2648', mid: '#4a4068' }], ['glowshroom', -0.36, 0.82, 0.09]] },
            { name: 'Prism Core', items: [['prism', 0.0, 0.35, 0.36], ['glowshroom', -0.3, 0.8, 0.09], ['glowshroom', 0.32, 0.82, 0.09]] }
        ]
    };
    const HAZE = { meadow: '#cfe8fa', forest: '#d8f0c0', coast: '#c4e4f4', canyon: '#e07a6a', snow: '#dfe8f4', marsh: '#8e9aa6', night: '#1e2858', cave: '#1c1530' };

    // ---------------------------------------------------------------- build
    const J = SK.Journey = { pos: {}, onPlace: null };
    const pathTop = B => B.footY - B.H - Math.round(B.VH * 0.055) - 3;
    // camera distance between place centres
    const placeLen = B => Math.round(B.VW * 1.7);

    function buildPiece(B, L, area, it, i, pi) {
        const [kind, x, d, size, pal, extra] = it;
        const fn = draw(kind);
        if (!fn) return null;
        const wh = (L.data && L.data.waterH) || 0;
        const lo = wh ? (kind === 'pier' ? wh + 2 : wh + 4) : 3;
        const hi = Math.max(lo + 2, pathTop(B));
        const gy = R(lerp(lo, hi, d));
        const s = Math.max(4, size * B.VH * (0.72 + 0.28 * d));
        const W = Math.ceil(s * 3.2) + 16, H = Math.ceil(s * 2.2) + 16;
        const c = makeCanvas(W, H);
        const g = c.getContext('2d');
        const ox = R(W / 2), oy = H - 6;
        fn(g, ox, oy, s, rng(1000 + pi * 37 + i * 7), pal || {});
        threshold(c);
        const hz = HAZE[area];
        if (hz && d < 0.5) {
            g.globalCompositeOperation = 'source-atop';
            g.fillStyle = SK.rgba(hz, (0.5 - d) * 0.3);
            g.fillRect(0, 0, W, H);
            g.globalCompositeOperation = 'source-over';
        }
        const lights = (LIGHTS[kind] || []).map(([dx, dy, r, col]) => ({ dx: dx * s, dy: dy * s, r: Math.max(5, r * s), color: col || (pal && pal.glow) || WARM }));
        return { kind, c, ox, oy, x, gy, s, p: B.pAt(gy), lights, anim: ANIMS[kind], extra: extra || {}, flat: ['pond', 'lake', 'rails', 'tidepool', 'pier', 'flowerbed'].includes(kind) };
    }

    function buildJourney(area, B, L) {
        const list = PLACES[area];
        if (!list) return null;
        const PL = placeLen(B);
        const places = list.map((pl, pi) => ({ name: pl.name, cam: pi * PL, pieces: pl.items.map((it, i) => buildPiece(B, L, area, it, i, pi)).filter(Boolean) }));
        return { places, PL, len: PL * places.length, cur: -1 };
    }

    // signed camera distance from a place, taking the shortest way round the loop
    const rel = (S, cam) => { const len = S.L.journey.len; return wrap(S.camX - cam + len / 2, len) - len / 2; };
    // a place's centre sits right of the trainer (who stands at 0.56) so it isn't hidden behind you
    const FOCUS = 0.7;
    const screenX = (S, pl, pc) => S.VW * (FOCUS + pc.x) - rel(S, pl.cam) * pc.p;
    // in battle, drop pieces standing near the front or right behind the opponent, so a
    // lit house never reads as a box around the wild Pokemon
    const inBattleView = (S, pc, sx) => {
        if (S.mode !== 'battle') return true;
        if (pc.gy >= S.B.farY - S.B.H - 4) return false;
        return pc.flat || Math.abs(sx - S.VW * 0.71) > pc.s * 1.1 + S.VH * 0.14;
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

    J.depthItems = function (S) {
        const out = [];
        visible(S, (pc, sx, base) => out.push({ y: base, draw: g => {
            g.drawImage(pc.c, R(sx - pc.ox), R(base - pc.oy));
            if (pc.anim) pc.anim(g, R(sx), base, pc.s, S, pc.extra);
        } }));
        return out;
    };
    // window and lamp glows on screen: [{ x, y, r, color }]
    J.glows = function (S) {
        const out = [];
        visible(S, (pc, sx, base) => { for (const l of pc.lights) out.push({ x: sx + l.dx, y: base + l.dy, r: l.r, color: l.color }); });
        return out;
    };
    // is a spot on the ground taken by a piece (so wild Pokemon don't pop out of a pond)?
    J.blocked = function (S, x, gy) {
        let hit = false;
        visible(S, (pc, sx) => {
            if (hit) return;
            const half = pc.flat ? pc.s * 1.3 : pc.s * 0.75;
            const deep = pc.flat ? pc.s * 0.5 : 8;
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
        const build = def.build, events = def.events, depth = def.depthItems, lights = def.lights;
        def.build = B => {
            const L = build(B);
            L.journey = buildJourney(id, B, L);
            return L;
        };
        def.events = (S, L, dt) => { if (events) events(S, L, dt); if (L.journey) track(S); };
        def.depthItems = (S, L) => [...(depth ? depth(S, L) : []), ...J.depthItems(S)];
        // dark areas (the cave) cut light holes for lamps and crystals
        if (lights) def.lights = (S, L) => [...lights(S, L), ...J.glows(S).map(gl => ({ x: gl.x, y: gl.y, r: gl.r * 1.6, a: 0.75 }))];
    }
})(window.SK);
