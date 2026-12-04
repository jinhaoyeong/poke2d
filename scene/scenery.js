// Scene Kit - extra scenery for every area: landmarks standing on the hills,
// little things beside the path, moving details (windmill, lighthouse, boats,
// chimney smoke, campfire...) and wild Pokemon living in the background.
// Loaded after biomes.js: it extends each biome's build and hooks.
(function (SK) {
    'use strict';
    const { rng, lerp, clamp, makeCanvas, threshold, wrap, circle, TAU } = SK;
    const T = SK.TREES;
    const R = Math.round;
    const rnd = (a, b) => a + Math.random() * (b - a);

    // ---------------------------------------------------------------- drawing helpers
    function box(g, x, y, w, h, c) {
        if (c) g.fillStyle = c;
        g.fillRect(R(x), R(y), Math.max(1, R(w)), Math.max(1, R(h)));
    }
    function poly(g, pts, c) {
        g.fillStyle = c;
        g.beginPath();
        g.moveTo(pts[0][0], pts[0][1]);
        for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
        g.closePath();
        g.fill();
    }
    // pixel line (stays on the grid)
    function pline(g, x0, y0, x1, y1, c, w = 1) {
        g.fillStyle = c;
        const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0)));
        const o = (w - 1) / 2;
        for (let i = 0; i <= n; i++) {
            const k = i / n;
            g.fillRect(R(x0 + (x1 - x0) * k - o), R(y0 + (y1 - y0) * k - o), w, w);
        }
    }
    function glow(g, x, y, r, color, a) {
        if (a <= 0.01) return;
        g.save();
        g.globalCompositeOperation = 'lighter';
        const gr = g.createRadialGradient(x, y, 0, x, y, r);
        gr.addColorStop(0, SK.rgba(color, a));
        gr.addColorStop(1, SK.rgba(color, 0));
        g.fillStyle = gr;
        g.fillRect(x - r, y - r, r * 2, r * 2);
        g.restore();
    }

    // ---------------------------------------------------------------- props beside the path
    // Same signature as the tree kinds: (g, x, baseY, size, rng, palette)
    Object.assign(T, {
        fence(g, x, y, s, r, p) {
            const w = s * 1.6, n = 3;
            const post = p.post || '#8a5a32', rail = p.rail || '#c08a52', hi = p.hi || '#e6b67e';
            box(g, x - w / 2, y - s * 0.44, w, Math.max(1, s * 0.09), rail);
            box(g, x - w / 2, y - s * 0.22, w, Math.max(1, s * 0.09), rail);
            box(g, x - w / 2, y - s * 0.44, w, 1, hi);
            for (let i = 0; i < n; i++) {
                const px = x - w / 2 + (i * w) / (n - 1);
                box(g, px - 1, y - s * 0.58, 2, s * 0.58 + 1, post);
                box(g, px - 1, y - s * 0.58, 1, 1, hi);
            }
        },
        sign(g, x, y, s, r, p) {
            const post = p.post || '#6a4a2a', board = p.board || '#d0a060', ink = p.ink || '#5a3a1a';
            box(g, x - 1, y - s * 0.7, 2, s * 0.7 + 1, post);
            const bw = Math.max(9, s * 0.85), bh = Math.max(5, s * 0.36), bx = x - bw / 2, by = y - s * 0.9;
            box(g, bx, by, bw, bh, board);
            box(g, bx, by, bw, 1, p.hi || '#ecc283');
            box(g, bx, by + bh - 1, bw, 1, post);
            const dir = r() < 0.5 ? 1 : -1, cx = bx + bw / 2, cy = by + bh / 2;
            box(g, cx - bw * 0.25, cy - 0.5, bw * 0.4, 1, ink);
            poly(g, [[cx + dir * bw * 0.1, cy - bh * 0.28], [cx + dir * bw * 0.3, cy], [cx + dir * bw * 0.1, cy + bh * 0.28]], ink);
        },
        hay(g, x, y, s, r, p) {
            const rr = s * 0.3;
            box(g, x - rr * 1.4, y - rr * 1.9, rr * 2.2, rr * 1.9 + 1, p.hay || '#e2bc52');
            box(g, x - rr * 1.4, y - rr * 1.9, rr * 2.2, 1, p.hi || '#f4d880');
            g.fillStyle = p.dark || '#c0922e';
            circle(g, x + rr * 0.8, y - rr * 0.95, rr * 0.95);
            g.fillStyle = p.hay || '#e2bc52';
            circle(g, x + rr * 0.8, y - rr * 0.95, rr * 0.62);
            g.fillStyle = p.dark || '#c0922e';
            circle(g, x + rr * 0.8, y - rr * 0.95, rr * 0.28);
        },
        sunflowers(g, x, y, s, r, p) {
            for (let i = 0; i < 3; i++) {
                const fx = x + (i - 1) * s * 0.3, h = s * (0.75 + r() * 0.35);
                box(g, fx, y - h, 1, h + 1, '#3f8a2c');
                box(g, fx + 1, y - h * 0.55, 2, 1, '#55ab3e');
                box(g, fx - 2, y - h * 0.38, 2, 1, '#55ab3e');
                const rr = Math.max(2, s * 0.15);
                g.fillStyle = '#ffd23a';
                circle(g, fx, y - h, rr + 1);
                g.fillStyle = '#7a4a1a';
                circle(g, fx, y - h, rr * 0.55);
            }
        },
        stump(g, x, y, s, r, p) {
            const w = s * 0.5, h = s * 0.34, bark = p.bark || '#6a4a2e';
            box(g, x - w / 2, y - h, w, h + 1, bark);
            box(g, x - w / 2 + 1, y - h, 1, h, p.hi || '#8a6a42');
            box(g, x - w / 2 - 1, y - 1, 2, 2, bark);
            box(g, x + w / 2 - 1, y - 1, 2, 2, bark);
            g.fillStyle = p.top || '#d0a874';
            SK.ellipse(g, x, y - h, w / 2, Math.max(1, w * 0.2));
            g.fillStyle = p.ring || '#a87e4c';
            SK.ellipse(g, x, y - h, w * 0.22, Math.max(0.6, w * 0.08));
            if (r() < 0.6) { g.fillStyle = '#d8403a'; box(g, x + w / 2, y - 3, 2, 1); box(g, x + w / 2, y - 2, 1, 2, '#efe2c8'); }
        },
        log(g, x, y, s, r, p) {
            const w = s * 1.2, h = Math.max(3, s * 0.24), bark = p.bark || '#6a4a2e';
            box(g, x - w / 2, y - h, w, h + 1, bark);
            box(g, x - w / 2, y - h, w, 1, p.hi || '#8a6a42');
            g.fillStyle = p.top || '#d0a874';
            SK.ellipse(g, x + w / 2, y - h / 2, Math.max(1, h * 0.35), h / 2);
            g.fillStyle = p.moss || '#5f9a3a';
            for (let i = 0; i < 5; i++) box(g, x - w / 2 + r() * w * 0.8, y - h - 1, 2, 1);
        },
        lamp(g, x, y, s, r, p) {
            const post = p.post || '#2a2a36', h = s;
            box(g, x - 1, y - h, 2, h + 1, post);
            box(g, x - 2, y - 1, 4, 2, post);
            const ly = y - h;
            box(g, x - 3, ly - 6, 6, 6, post);
            box(g, x - 2, ly - 5, 4, 4, p.light || '#ffe08a');
            box(g, x - 3, ly - 8, 6, 2, post);
            box(g, x - 1, ly - 9, 2, 1, post);
        },
        snowman(g, x, y, s, r, p) {
            const r1 = s * 0.24, r2 = s * 0.17, r3 = s * 0.12, white = '#f8fbff', shade = '#c4d2e6';
            const y1 = y - r1, y2 = y1 - r1 - r2 * 0.6, y3 = y2 - r2 - r3 * 0.6;
            for (const [cy, rr] of [[y1, r1], [y2, r2], [y3, r3]]) {
                g.fillStyle = shade; circle(g, x + 1, cy, rr);
                g.fillStyle = white; circle(g, x, cy, rr);
            }
            pline(g, x - r2, y2, x - r2 - s * 0.22, y2 - s * 0.14, '#6a4a2a');
            pline(g, x + r2, y2, x + r2 + s * 0.22, y2 - s * 0.12, '#6a4a2a');
            box(g, x - r3, y3 + r3 * 0.6, r3 * 2, 2, '#e04848');
            box(g, x - 2, y3 - 1, 1, 1, '#202020');
            box(g, x + 1, y3 - 1, 1, 1, '#202020');
            box(g, x, y3 + 1, 3, 1, '#ff8a2a');
            box(g, x, y2 - 1, 1, 1, '#202020');
            box(g, x, y2 + 2, 1, 1, '#202020');
        },
        cattails(g, x, y, s, r, p) {
            for (let i = 0; i < 6; i++) {
                const xx = x + (i - 2.5) * 2 + (r() - 0.5) * 2, h = s * (0.55 + r() * 0.45);
                box(g, xx, y - h, 1, h + 1, p.stem || '#5a7a3a');
                if (r() < 0.8) box(g, xx - 0.5, y - h, 2, Math.max(2, s * 0.16), p.head || '#7a4a24');
                else box(g, xx + 1, y - h * 0.7, 2, 1, p.stem || '#5a7a3a');
            }
        },
        umbrella(g, x, y, s, r, p) {
            const cy = y - s * 0.9, rr = s * 0.48;
            box(g, x, cy, 1, y - cy + 1, '#ececec');
            const cols = [p.a || '#e8483a', p.b || '#ffffff'];
            for (let k = 0; k < 6; k++) {
                const a0 = Math.PI + (k / 6) * Math.PI, a1 = Math.PI + ((k + 1) / 6) * Math.PI;
                poly(g, [[x, cy - rr * 0.5], [x + Math.cos(a0) * rr, cy + Math.sin(a0) * rr * 0.5 + rr * 0.1], [x + Math.cos(a1) * rr, cy + Math.sin(a1) * rr * 0.5 + rr * 0.1]], cols[k % 2]);
            }
            g.fillStyle = 'rgba(120,90,40,0.35)';
            SK.ellipse(g, x + 2, y, rr * 0.8, 1.5);
            box(g, x - rr * 0.7, y - 2, rr * 0.9, 2, p.towel || '#4ab0e8');
        },
        sandcastle(g, x, y, s, r, p) {
            const w = s * 0.8, h = s * 0.32, sand = '#e6c88a', dark = '#c8a868';
            box(g, x - w / 2, y - h, w, h + 1, sand);
            const tw = w * 0.26;
            for (const tx of [x - w / 2 - 1, x + w / 2 - tw + 1]) {
                box(g, tx, y - h * 1.8, tw, h * 1.8, sand);
                box(g, tx, y - h * 1.8 - 1, 1, 1, sand);
                box(g, tx + tw - 1, y - h * 1.8 - 1, 1, 1, sand);
                box(g, tx + tw - 1, y - h * 1.8, 1, h * 1.8, dark);
            }
            box(g, x - 1, y - h * 0.6, 2, h * 0.6 + 1, dark);
            const fx = x + w / 2 - tw / 2 + 1;
            box(g, fx, y - h * 1.8 - 5, 1, 5, '#ffffff');
            poly(g, [[fx + 1, y - h * 1.8 - 5], [fx + 4, y - h * 1.8 - 4], [fx + 1, y - h * 1.8 - 3]], '#e8483a');
        },
        tent(g, x, y, s, r, p) {
            const w = s * 1.1, h = s * 0.7;
            poly(g, [[x - w / 2, y + 1], [x, y - h], [x + w / 2, y + 1]], p.tent || '#e0702a');
            poly(g, [[x, y - h], [x + w / 2, y + 1], [x + w * 0.1, y + 1]], p.dark || '#b04a1a');
            poly(g, [[x - w * 0.13, y + 1], [x, y - h * 0.55], [x + w * 0.13, y + 1]], '#2a160c');
            box(g, x, y - h - 2, 1, 3, '#5a3a24');
        },
        campfire(g, x, y, s, r, p) {
            for (let i = 0; i < 6; i++) {
                const a = (i / 6) * TAU;
                box(g, x + Math.cos(a) * s * 0.32 - 1, y - 1 + Math.sin(a) * s * 0.1, 3, 2, i % 2 ? '#7a7a86' : '#9a9aa6');
            }
            pline(g, x - s * 0.25, y - 1, x + s * 0.25, y - 3, '#6a4a2a', 2);
            pline(g, x - s * 0.25, y - 3, x + s * 0.25, y - 1, '#8a5a34', 2);
        },
        barrel(g, x, y, s, r, p) {
            const w = s * 0.42, h = s * 0.55;
            box(g, x - w / 2, y - h, w, h + 1, p.wood || '#9a6a3a');
            box(g, x - w / 2 + 1, y - h, 1, h, p.hi || '#b8844e');
            box(g, x - w / 2, y - h * 0.8, w, 1, p.band || '#4a3a2a');
            box(g, x - w / 2, y - h * 0.25, w, 1, p.band || '#4a3a2a');
            box(g, x - w / 2, y - h, w, 1, p.band || '#4a3a2a');
        },
        crate(g, x, y, s, r, p) {
            const w = s * 0.5;
            box(g, x - w / 2, y - w, w, w + 1, p.wood || '#b08050');
            box(g, x - w / 2, y - w, w, 1, p.hi || '#d0a070');
            pline(g, x - w / 2, y - w, x + w / 2 - 1, y, p.dark || '#7a5432');
            pline(g, x + w / 2 - 1, y - w, x - w / 2, y, p.dark || '#7a5432');
            box(g, x + w / 2 - 1, y - w, 1, w + 1, p.dark || '#7a5432');
        },
        minecart(g, x, y, s, r, p) {
            box(g, x - s * 0.9, y, s * 1.8, 1, '#7a7a88');
            for (let i = -4; i <= 4; i++) box(g, x + i * s * 0.2 - 1, y + 1, 3, 1, '#4a3020');
            const w = s * 0.8, h = s * 0.42, top = y - h - 3;
            poly(g, [[x - w / 2, top], [x + w / 2, top], [x + w * 0.4, y - 3], [x - w * 0.4, y - 3]], '#6a7080');
            box(g, x - w / 2, top, w, 1, '#a0a6b4');
            box(g, x - w / 2 + 2, top + 2, w - 4, 1, '#565c6a');
            g.fillStyle = '#22222a';
            circle(g, x - w * 0.25, y - 2, 2);
            circle(g, x + w * 0.25, y - 2, 2);
            const ore = ['#6fe8ff', '#ff8af4', '#c8f8ff'];
            for (let i = 0; i < 5; i++) box(g, x - w * 0.35 + r() * w * 0.7, top - 1 - r() * 2, 2, 2, ore[i % 3]);
        },
        minebeam(g, x, y, s, r, p) {
            const w = s * 0.9, wood = '#6a4a2a', hi = '#8a6a42';
            box(g, x - w / 2, y - s, 3, s + 1, wood);
            box(g, x + w / 2 - 3, y - s, 3, s + 1, wood);
            box(g, x - w / 2 - 2, y - s - 3, w + 4, 3, wood);
            box(g, x - w / 2 - 2, y - s - 3, w + 4, 1, hi);
            box(g, x - w / 2, y - s, 1, s, hi);
            // hanging lantern
            box(g, x, y - s, 1, 4, '#3a3a44');
            box(g, x - 2, y - s + 4, 5, 5, '#3a3a44');
            box(g, x - 1, y - s + 5, 3, 3, '#ffd06a');
        },
        glowshroom(g, x, y, s, r, p) {
            const cols = [p.cap || '#6fe8ff', p.cap2 || '#b48aff'];
            for (let i = 0; i < 3; i++) {
                const mx = x + (i - 1) * s * 0.28 + (r() - 0.5) * 2, h = s * (0.25 + r() * 0.3), cr = s * (0.12 + r() * 0.08);
                box(g, mx - 0.5, y - h, 1.5, h + 1, '#e8e0f0');
                g.fillStyle = cols[i % 2];
                g.beginPath();
                g.ellipse(mx, y - h, cr * 1.3, cr, 0, Math.PI, 0);
                g.fill();
                box(g, mx - 1, y - h - cr * 0.6, 1, 1, '#ffffff');
            }
        },
        pillar(g, x, y, s, r, p) {
            const w = Math.max(4, s * 0.24), h = s * (0.55 + r() * 0.45);
            const stone = p.stone || '#dcb48a', hi = p.hi || '#f4d6b0', dark = p.dark || '#a8845a';
            box(g, x - w / 2 - 1, y - 2, w + 2, 3, dark);
            box(g, x - w / 2, y - h, w, h, stone);
            box(g, x - w / 2 + 1, y - h, 1, h, hi);
            box(g, x + w / 2 - 1, y - h, 1, h, dark);
            box(g, x - 0.5, y - h, 1, h, dark);
            poly(g, [[x - w / 2, y - h], [x - w * 0.1, y - h - 2], [x + w * 0.2, y - h + 1], [x + w / 2, y - h - 1], [x + w / 2, y - h + 1], [x - w / 2, y - h + 1]], stone);
            if (r() < 0.6) box(g, x + w / 2 + 2, y - 2, w * 0.6, 2, stone);
        },
        lilypads(g, x, y, s, r, p) {
            for (let i = 0; i < 4; i++) {
                const lx = x + (i - 1.5) * s * 0.35 + (r() - 0.5) * 3, ly = y - r() * 3;
                g.fillStyle = '#3f7a3a';
                SK.ellipse(g, lx, ly, s * 0.16, Math.max(1, s * 0.06));
                g.fillStyle = '#5a9a4a';
                SK.ellipse(g, lx - 1, ly - 0.5, s * 0.1, Math.max(0.6, s * 0.04));
                if (r() < 0.4) box(g, lx, ly - 2, 2, 2, '#ff9ad5');
            }
        }
    });

    // ---------------------------------------------------------------- landmarks on the hills
    // (g, x, baseY, size, rng, palette); `size` is roughly the landmark's height
    const LM = SK.LANDMARKS = {
        house(g, x, y, s, r, p) {
            const w = s, h = s * 0.55, x0 = x - w / 2, top = y - h;
            box(g, x0, top, w, h + 3, p.wall || '#f2e8d4');
            box(g, x0 + w - Math.max(2, w * 0.18), top, Math.max(2, w * 0.18), h + 3, p.wallDark || '#d0c0a0');
            box(g, x0 + w * 0.68, top - s * 0.42, Math.max(2, s * 0.11), s * 0.24, p.chimney || '#8a5a4a');
            poly(g, [[x0 - 2, top + 1], [x, top - s * 0.42], [x0 + w + 2, top + 1]], p.roof || '#c8483a');
            poly(g, [[x, top - s * 0.42], [x0 + w + 2, top + 1], [x + 1, top + 1]], p.roofDark || '#a0362c');
            box(g, x - s * 0.07, y - s * 0.26, Math.max(2, s * 0.14), s * 0.26 + 3, p.door || '#7a4a2a');
            const ww = Math.max(2, s * 0.14);
            box(g, x0 + w * 0.12, top + h * 0.28, ww, ww * 0.85, p.window || '#9fd8ff');
            box(g, x0 + w * 0.88 - ww, top + h * 0.28, ww, ww * 0.85, p.window || '#9fd8ff');
        },
        windmill(g, x, y, s, r, p) {
            const h = s, bw = s * 0.4, tw = s * 0.24;
            poly(g, [[x - bw / 2, y + 3], [x - tw / 2, y - h], [x + tw / 2, y - h], [x + bw / 2, y + 3]], p.wall || '#f2ead8');
            poly(g, [[x + 1, y + 3], [x + 1, y - h], [x + tw / 2, y - h], [x + bw / 2, y + 3]], p.wallDark || '#d4c8ae');
            poly(g, [[x - tw / 2 - 2, y - h + 1], [x, y - h - s * 0.22], [x + tw / 2 + 2, y - h + 1]], p.roof || '#b0483a');
            box(g, x - 1.5, y - s * 0.2, 3, s * 0.2 + 3, '#7a4a2a');
            box(g, x - 1, y - h * 0.62, 2, 2, '#9fd8ff');
        },
        lighthouse(g, x, y, s, r, p) {
            const h = s, bw = s * 0.3, tw = s * 0.2;
            box(g, x + bw / 2 - 2, y - s * 0.17, s * 0.32, s * 0.17 + 3, '#f6f2ea');
            poly(g, [[x + bw / 2 - 3, y - s * 0.16], [x + bw / 2 + s * 0.14, y - s * 0.3], [x + bw / 2 + s * 0.32, y - s * 0.16]], '#c8402a');
            for (let yy = -2; yy < h; yy++) {
                const k = Math.max(0, yy) / h, half = lerp(bw / 2, tw / 2, k);
                const red = Math.floor(k * 5) % 2 === 1;
                g.fillStyle = red ? '#d8403a' : '#f6f2ea';
                g.fillRect(R(x - half), R(y - yy), Math.max(2, R(half * 2)), 1);
                g.fillStyle = red ? '#a83028' : '#d2cabe';
                g.fillRect(R(x + half * 0.3), R(y - yy), Math.max(1, R(half * 0.7)), 1);
            }
            const lr = s * 0.14;
            box(g, x - tw / 2 - 2, y - h - 1, tw + 4, 2, '#3a3a44');
            box(g, x - tw / 2 + 1, y - h - 1 - lr, tw - 2, lr, '#ffe680');
            box(g, x - 0.5, y - h - 1 - lr, 1, lr, '#c8a040');
            poly(g, [[x - tw / 2, y - h - 1 - lr], [x, y - h - lr - s * 0.16], [x + tw / 2, y - h - 1 - lr]], '#3a3a44');
        },
        cabin(g, x, y, s, r, p) {
            const w = s, h = s * 0.48, x0 = x - w / 2, top = y - h;
            for (let yy = 0; yy < h + 3; yy += 2) box(g, x0, top + yy, w, 2, yy % 4 ? '#8a5a34' : '#744826');
            box(g, x0 - 1, top, 1, h + 3, '#a87850');
            box(g, x0 + w, top, 1, h + 3, '#a87850');
            box(g, x0 + w * 0.68, top - s * 0.4, Math.max(2, s * 0.11), s * 0.26, '#7a7a86');
            box(g, x0 + w * 0.68, top - s * 0.42, Math.max(2, s * 0.11), 2, '#f8fbff');
            poly(g, [[x0 - 3, top + 1], [x, top - s * 0.4], [x0 + w + 3, top + 1]], '#f4f8ff');
            poly(g, [[x, top - s * 0.4], [x0 + w + 3, top + 1], [x + 1, top + 1]], '#d4e0f0');
            box(g, x0 - 3, top + 1, w + 6, 1, '#5a3a2a');
            const ww = Math.max(3, s * 0.17);
            box(g, x0 + w * 0.16, top + h * 0.3, ww, ww * 0.85, '#ffd86a');
            box(g, x0 + w * 0.16 + ww / 2 - 0.5, top + h * 0.3, 1, ww * 0.85, '#7a4a2a');
            box(g, x + w * 0.1, y - s * 0.27, Math.max(2, s * 0.15), s * 0.27 + 3, '#4a2e1a');
        },
        stilthut(g, x, y, s, r, p) {
            const w = s, h = s * 0.42, base = y - s * 0.3, x0 = x - w / 2;
            for (let i = 0; i < 3; i++) box(g, x0 + 1 + (i * (w - 3)) / 2, base, 1, y - base + 4, '#3a3020');
            box(g, x0 - 3, base, w + 6, 2, '#5a4a30');
            box(g, x0, base - h, w, h, '#7a6a48');
            box(g, x0 + w * 0.8, base - h, w * 0.2, h, '#64563a');
            poly(g, [[x0 - 4, base - h + 1], [x, base - h - s * 0.36], [x0 + w + 4, base - h + 1]], '#8a8a4a');
            poly(g, [[x, base - h - s * 0.36], [x0 + w + 4, base - h + 1], [x + 1, base - h + 1]], '#6a6a38');
            for (let i = 0; i < w + 8; i += 2) box(g, x0 - 4 + i, base - h + 1, 1, 2, '#6a6a38');
            box(g, x0 + w * 0.22, base - h * 0.65, 2, 2, '#ffd86a');
            box(g, x + w * 0.1, base - h * 0.55, Math.max(2, w * 0.14), h * 0.55, '#3a2e1e');
            pline(g, x0 + w + 2, base + 1, x0 + w + 5, y + 3, '#5a4a30');
        },
        belltower(g, x, y, s, r, p) {
            const w = s * 0.3, h = s;
            box(g, x - w / 2, y - h, w, h + 3, p.stone || '#283058');
            box(g, x - w / 2, y - h, 1, h + 3, p.light || '#3a4478');
            box(g, x - w * 0.28, y - h + s * 0.08, w * 0.56, s * 0.14, '#0c1030');
            box(g, x - 1, y - h + s * 0.12, 2, s * 0.06, '#c8a040');
            poly(g, [[x - w / 2 - 2, y - h], [x, y - h - s * 0.36], [x + w / 2 + 2, y - h]], p.roof || '#1a2040');
            box(g, x, y - h - s * 0.36 - 3, 1, 3, '#c8a040');
            box(g, x - 1, y - h * 0.5, 2, 3, '#ffd86a');
            box(g, x - 1, y - h * 0.25, 2, 3, '#ffd86a');
        },
        village(g, x, y, s, r, p, groundY = () => y) {
            const pal = { wall: '#2c365c', wallDark: '#222a4a', roof: '#3e2846', roofDark: '#2c1c34', chimney: '#222a4a', door: '#141a30', window: '#ffd86a' };
            let xx = x - s * 0.9;
            for (let i = 0; i < 3; i++) {
                const w = s * (0.5 + r() * 0.25);
                const center = xx + w / 2;
                LM.house(g, center, groundY(center, w) + R(r() * 2), w, r, pal);
                xx += w + 3;
            }
        },
        arch(g, x, y, s, r, p) {
            const w = s * 1.5, h = s * 0.75, leg = s * 0.3, x0 = x - w / 2;
            const col = p.col || '#9c4636', light = p.light || '#c46446', rim = p.rim || '#ff9a6a';
            poly(g, [[x0 - 2, y + 4], [x0 + leg * 0.15, y - h], [x0 + leg, y - h], [x0 + leg * 1.2, y + 4]], col);
            poly(g, [[x0 + w - leg * 1.2, y + 4], [x0 + w - leg, y - h], [x0 + w - leg * 0.15, y - h], [x0 + w + 2, y + 4]], col);
            const ra = w / 2 - leg / 2, rb = s * 0.32;
            for (let k = 0; k <= 48; k++) {
                const a = Math.PI + (k / 48) * Math.PI;
                g.fillStyle = col;
                circle(g, x + Math.cos(a) * ra, y - h + Math.sin(a) * rb, s * 0.15);
            }
            for (let k = 0; k <= 48; k++) {
                const a = Math.PI + (k / 48) * Math.PI;
                box(g, x + Math.cos(a) * ra, y - h + Math.sin(a) * rb - s * 0.15, 1, 1, rim);
            }
            box(g, x0 + leg * 0.15, y - h, 1, h, light);
        },
        ruins(g, x, y, s, r, p) {
            const pal = { stone: '#d8a878', hi: '#f0c898', dark: '#a07650' };
            const xs = [-0.55, -0.15, 0.25, 0.6];
            xs.forEach((k, i) => T.pillar(g, x + k * s, y + 2, s * (i === 2 ? 0.6 : 1), rng(31 + i * 7), pal));
            box(g, x - 0.62 * s, y - s * 0.95, s * 0.55, 3, pal.stone);
            box(g, x - 0.62 * s, y - s * 0.95, s * 0.55, 1, pal.hi);
        },
        gate(g, x, y, s, r, p) {
            const w = s * 0.75, red = p.red || '#c8402a', dark = p.dark || '#8a2a1c';
            box(g, x - w * 0.8, y, w * 1.6, 3, '#8a8a80');
            box(g, x - w * 0.6, y - 1, w * 1.2, 2, '#a0a094');
            box(g, x - w * 0.45, y - s * 0.78, 2, s * 0.78, red);
            box(g, x + w * 0.45 - 2, y - s * 0.78, 2, s * 0.78, red);
            box(g, x - w * 0.45 + 1, y - s * 0.78, 1, s * 0.78, dark);
            box(g, x - w * 0.62, y - s * 0.62, w * 1.24, 2, red);
            box(g, x - w * 0.72, y - s * 0.8, w * 1.44, 2, red);
            box(g, x - w * 0.8, y - s * 0.86, w * 1.6, 2, '#2a1e1e');
            box(g, x - 1, y - s * 0.8, 2, s * 0.18, red);
        }
    };

    // Stand landmarks on a ridge layer (drawn into the ridge itself, so they scroll
    // with it). items: { kind, at: [a, b] (search the highest spot in that span of the
    // loop) or x: 0..1, s, pal, sink, tint: [color, alpha], anim: fn }
    function onRidge(B, layer, items, seed) {
        const tmp = makeCanvas(layer.c.width, layer.c.height);
        const tg = tmp.getContext('2d');
        const anims = [];
        items.forEach((it, i) => {
            let x;
            if (it.at) {
                let best = Infinity;
                for (let xx = Math.floor(it.at[0] * B.LW); xx < it.at[1] * B.LW; xx++) {
                    if (layer.solid && !layer.solid(xx)) continue;
                    const t = layer.top(xx);
                    if (t < best) { best = t; x = xx; }
                }
                if (x == null) x = Math.floor(it.at[0] * B.LW);
            } else x = Math.floor((it.x || 0) * B.LW);
            // The downhill corner can be lower than the middle of the hilltop.
            const groundY = (center, width) => {
                let surface = layer.top(center);
                for (let px = Math.floor(center - width / 2); px <= Math.ceil(center + width / 2); px++) {
                    surface = Math.max(surface, layer.top(wrap(px, B.LW)));
                }
                return R(surface) + (it.sink != null ? it.sink : 2);
            };
            const y = groundY(x, it.baseWidth || 0);
            const one = makeCanvas(layer.c.width, layer.c.height);
            const og = one.getContext('2d');
            for (const xx of [x, x - B.LW, x + B.LW]) LM[it.kind](og, xx, y, it.s, rng((seed || 1) * 131 + i), it.pal || {}, groundY);
            threshold(one);
            if (it.tint) {
                og.globalCompositeOperation = 'source-atop';
                og.fillStyle = SK.rgba(it.tint[0], it.tint[1]);
                og.fillRect(0, 0, one.width, one.height);
            }
            tg.drawImage(one, 0, 0);
            if (it.anim) anims.push({ x, y, s: it.s, fn: it.anim, st: {} });
        });
        // behind the ridge's own trees would look wrong, so landmarks go on top
        layer.c.getContext('2d').drawImage(tmp, 0, 0);
        return anims;
    }

    // A layer item that draws moving parts that belong to a scrolling layer
    function animLayer(anims, p) {
        return {
            p,
            fn: (g, S) => {
                const LW = S.B.LW;
                for (const a of anims) {
                    const sx = wrap(a.x - S.camX * p, LW);
                    for (const xx of [sx, sx - LW]) if (xx > -S.VW * 0.6 && xx < S.VW * 1.6) a.fn(g, xx, a.y, a.s, S, a.st);
                }
            }
        };
    }

    // Props beside the path, remembering where each one stands (for glows and flames)
    function propRow(B, o) {
        const maxS = o.size[1];
        const baseY = R(maxS * 1.5);
        const c = makeCanvas(B.LW, baseY + 3);
        const g = c.getContext('2d');
        const r = rng(o.seed || 5);
        const spots = [];
        let x = r() * o.gap[1];
        while (x < B.LW) {
            const s = lerp(o.size[0], o.size[1], r());
            const kind = Array.isArray(o.kinds) ? o.kinds[Math.floor(r() * o.kinds.length)] : o.kinds;
            const seed = Math.floor(r() * 1e9);
            const pal = (o.pal && o.pal[kind]) || {};
            const by = baseY + R(r() * 2);
            for (const xx of [x, x - B.LW, x + B.LW]) {
                if (xx < -maxS * 2 || xx > B.LW + maxS * 2) continue;
                if (o.shadow) { g.fillStyle = o.shadow; SK.ellipse(g, xx, by, s * 0.45, Math.max(1, s * 0.07)); }
                T[kind](g, xx, by, s, rng(seed), pal);
            }
            spots.push({ x, by, s, kind });
            x += lerp(o.gap[0], o.gap[1], r());
        }
        threshold(c);
        return { c, p: B.pAt(o.gy), y: B.H + o.gy - baseY, gy: o.gy, spots };
    }
    // screen positions of a prop row's spots of some kinds
    function spotsOnScreen(S, row, kinds, fn) {
        const LW = S.B.LW;
        for (const sp of row.spots) {
            if (kinds && !kinds.includes(sp.kind)) continue;
            const sx = wrap(sp.x - S.camX * row.p, LW);
            for (const xx of [sx, sx - LW]) if (xx > -30 && xx < S.VW + 30) fn(xx, row.y + sp.by, sp);
        }
    }

    // ---------------------------------------------------------------- moving details
    function windmillBlades(g, x, y, s, S) {
        const hx = x, hy = y - s - 1, len = s * 0.62, a0 = S.t * 0.9;
        for (let k = 0; k < 4; k++) {
            const a = a0 + (k * TAU) / 4, ca = Math.cos(a), sa = Math.sin(a);
            pline(g, hx, hy, hx + ca * len, hy + sa * len, '#6a4a2a');
            const nx = -sa * 2.5, ny = ca * 2.5;
            poly(g, [[hx + ca * len * 0.28, hy + sa * len * 0.28], [hx + ca * len, hy + sa * len], [hx + ca * len + nx, hy + sa * len + ny], [hx + ca * len * 0.28 + nx, hy + sa * len * 0.28 + ny]], '#f4efe2');
        }
        box(g, hx - 1, hy - 1, 2, 2, '#4a3a2a');
    }
    function lighthouseBeam(g, x, y, s, S) {
        const lx = x, ly = y - s - 1 - s * 0.07;
        const c = Math.cos(S.t * 0.8);
        const len = S.VW * 0.55 * Math.abs(c) + 8, dir = c > 0 ? 1 : -1;
        g.save();
        g.globalCompositeOperation = 'lighter';
        const gr = g.createLinearGradient(lx, ly, lx + dir * len, ly);
        gr.addColorStop(0, `rgba(255,246,196,${(0.32 * Math.abs(c)).toFixed(3)})`);
        gr.addColorStop(1, 'rgba(255,246,196,0)');
        g.fillStyle = gr;
        g.beginPath();
        g.moveTo(lx, ly - 1); g.lineTo(lx + dir * len, ly - len * 0.07); g.lineTo(lx + dir * len, ly + len * 0.07); g.lineTo(lx, ly + 1);
        g.fill();
        g.restore();
        glow(g, lx, ly, 6 + Math.abs(c) * 4, '#fff2a8', 0.35 + 0.3 * Math.abs(c));
    }
    function chimneySmoke(g, cx, cy, S, color) {
        for (let k = 0; k < 6; k++) {
            const ph = (S.t * 0.22 + k / 6) % 1;
            const px = cx + ph * 9 + Math.sin(ph * 7 + k) * 1.5, py = cy - ph * 24, rr = 1 + ph * 3;
            g.fillStyle = SK.rgba(color || '#e8eef6', (1 - ph) * 0.55);
            circle(g, px, py, rr);
        }
    }
    function flame(g, x, y, s, S) {
        const t = S.t * 9;
        for (let i = 0; i < 5; i++) {
            const h = s * (0.35 + 0.25 * Math.abs(Math.sin(t + i * 1.7)));
            const fx = x + (i - 2) * s * 0.09;
            box(g, fx, y - 2 - h, 2, h, i % 2 ? '#ff8a2a' : '#ffb03a');
            box(g, fx, y - 2 - h * 0.5, 2, h * 0.5, '#ffe07a');
        }
        glow(g, x, y - s * 0.3, s * 1.6, '#ffb060', 0.35 + 0.08 * Math.sin(t * 0.7));
        if (Math.random() < 0.08) SK.FX.particle(S, { x: x + rnd(-2, 2), y: y - s * 0.5, vy: -rnd(10, 20), vx: rnd(-3, 3), life: rnd(0.6, 1.1), size: 1, color: '#ffc060' });
    }
    function sailboat(g, x, y, sz, S, col) {
        const bob = Math.sin(S.t * 1.6 + x * 0.05) * 0.6;
        const yy = y + bob;
        poly(g, [[x - sz, yy - 1], [x + sz, yy - 1], [x + sz * 0.7, yy + sz * 0.35], [x - sz * 0.7, yy + sz * 0.35]], '#8a5a34');
        box(g, x - sz, yy - 1, sz * 2, 1, '#b07a48');
        box(g, x, yy - sz * 1.9, 1, sz * 1.9, '#5a3a24');
        poly(g, [[x + 1, yy - sz * 1.8], [x + 1 + sz * 0.95, yy - 2], [x + 1, yy - 2]], '#ffffff');
        poly(g, [[x - 1, yy - sz * 1.5], [x - 1, yy - 2], [x - 1 - sz * 0.6, yy - 2]], col || '#ffe0a0');
        box(g, x + 1, yy - sz * 1.0, sz * 0.55, 1, col || '#e8483a');
        g.fillStyle = 'rgba(230,250,255,0.5)';
        g.fillRect(R(x - sz * 1.3), R(yy + sz * 0.4), R(sz * 2.6), 1);
    }

    // shared with scene/journey.js
    SK.draw = { box, poly, pline, glow, windmillBlades, lighthouseBeam, chimneySmoke, flame, sailboat };

    // ---------------------------------------------------------------- per-area additions
    const ridges = L => L.back.filter(it => it.top);
    // Distant landmarks only: the places you walk past up close come from scene/journey.js
    const AUG = {
        meadow(B, L, v) {
            const hill = ridges(L)[1];
            if (hill) {
                const anims = onRidge(B, hill, [
                    { kind: 'house', at: [0.05, 0.3], s: v * 0.07, baseWidth: v * 0.07, tint: ['#bfe3f5', 0.18] },
                    { kind: 'windmill', at: [0.55, 0.8], s: v * 0.1, baseWidth: v * 0.04, tint: ['#bfe3f5', 0.18], anim: windmillBlades }
                ], 3);
                L.back.splice(L.back.indexOf(hill) + 1, 0, animLayer(anims, hill.p));
            }
        },
        coast(B, L) {
            const r = rng(331);
            L.data.boats = Array.from({ length: 3 }, (_, i) => ({ x: r() * (B.VW + 60), gy: R(2 + i * (L.data.waterH * 0.18)), sp: (r() < 0.5 ? -1 : 1) * (1.5 + r() * 2.5), sz: 2 + i * 1.3, col: ['#e8483a', '#3a7ad0', '#ffd23a'][i] }));
        },
        canyon(B, L, v) {
            const rd = ridges(L);
            if (rd[0]) onRidge(B, rd[0], [{ kind: 'arch', at: [0.1, 0.4], s: v * 0.16, sink: 4, pal: { col: '#7a3a5a', light: '#9a4a6a', rim: '#d47a8a' }, tint: ['#e07a6a', 0.15] }], 9);
        },
        snow(B, L) {
            const r = rng(351);
            L.data.glints = Array.from({ length: 46 }, () => ({ x: r() * B.LW, gy: 2 + r() * (B.GH - 4), ph: r() * TAU, sp: 0.8 + r() * 1.6 }));
        },
        marsh(B, L) {
            const r = rng(361);
            L.data.wisps = Array.from({ length: 5 }, () => ({ x: r() * B.LW, y: B.H + r() * B.GH * 0.12 - 6, ph: r() * TAU, p: 0.25 + r() * 0.15 }));
        },
        night(B, L, v) {
            const rd = ridges(L);
            if (rd[0]) onRidge(B, rd[0], [{ kind: 'belltower', at: [0.6, 0.85], s: v * 0.15, sink: 3 }], 17);
            if (rd[1]) {
                const anims = onRidge(B, rd[1], [{ kind: 'village', at: [0.1, 0.35], s: v * 0.08, sink: 2, anim: (g, x, y, s, S) => glow(g, x - s * 0.2, y - s * 0.3, s * 1.6, '#ffc870', 0.12 + 0.03 * Math.sin(S.t * 2)) }], 19);
                L.back.splice(L.back.indexOf(rd[1]) + 1, 0, animLayer(anims, rd[1].p));
            }
        },
        cave(B, L, v) {
            const rd = ridges(L);
            if (rd[0]) {
                const fall = rd[0];
                let x = 0, best = Infinity;
                for (let xx = R(B.LW * 0.55); xx < B.LW * 0.8; xx++) { const t = fall.top(xx); if (t < best) { best = t; x = xx; } }
                L.back.splice(L.back.indexOf(fall) + 1, 0, animLayer([{ x, y: R(best), s: v * 0.04, st: {}, fn: (g, sx, y, w, S) => {
                    const top = R(B.H * 0.38);
                    box(g, sx - w - 2, top - 2, w * 2 + 4, 3, '#2a2244');
                    for (let i = 0; i < w * 2; i++) {
                        g.fillStyle = (i % 3) ? '#4a8ad0' : '#8ad0ff';
                        g.fillRect(R(sx - w + i), top, 1, y - top);
                    }
                    for (let k = 0; k < 10; k++) {
                        const ph = (S.t * 1.6 + k * 0.37) % 1;
                        box(g, sx - w + ((k * 7) % (w * 2)), top + ph * (y - top), 1, 3, '#d8f4ff');
                    }
                    for (let k = 0; k < 6; k++) {
                        const ph = (S.t * 0.7 + k / 6) % 1;
                        g.fillStyle = `rgba(200,236,255,${((1 - ph) * 0.5).toFixed(2)})`;
                        circle(g, sx + (k - 2.5) * w * 0.5 + Math.sin(k + S.t) * 2, y - ph * 6, 1.5 + ph * 2);
                    }
                    glow(g, sx, y - 4, w * 4, '#6fe8ff', 0.18);
                } }], fall.p));
            }
        }
    };

    // Per-frame extras that need a hook (glows, flames, boats, glints, wisps)
    const EXTRA = {
        coast: {
            groundFx(g, S, L) {
                const B = S.B;
                for (const b of L.data.boats || []) {
                    const x = wrap(b.x + S.t * b.sp - S.camX * B.pAt(b.gy), S.VW + 60) - 30;
                    sailboat(g, R(x), B.H + b.gy, b.sz, S, b.col);
                }
            }
        },
        snow: {
            groundFx(g, S, L) {
                const B = S.B;
                for (const p of L.data.glints || []) {
                    const k = Math.pow(Math.max(0, Math.sin(S.t * p.sp + p.ph)), 12);
                    if (k < 0.05) continue;
                    const x = R(wrap(p.x - S.camX * B.pAt(p.gy), B.LW)), y = R(B.H + p.gy);
                    if (x > S.VW) continue;
                    g.fillStyle = `rgba(255,255,255,${k.toFixed(2)})`;
                    g.fillRect(x, y, 1, 1);
                    if (k > 0.6) { g.fillRect(x - 1, y, 3, 1); g.fillRect(x, y - 1, 1, 3); }
                }
            }
        },
        marsh: {
            back2(g, S, L) {
                for (const w of L.data.wisps || []) {
                    const x = wrap(w.x - S.camX * w.p + Math.sin(S.t * 0.4 + w.ph) * 8, S.B.LW);
                    if (x > S.VW + 10) continue;
                    const y = w.y + Math.sin(S.t * 0.9 + w.ph) * 3;
                    const a = 0.35 + 0.25 * Math.sin(S.t * 1.7 + w.ph);
                    glow(g, x, y, 7, '#9affd8', a * 0.7);
                    g.fillStyle = SK.rgba('#e8fff4', a + 0.2);
                    g.fillRect(R(x), R(y), 1, 1);
                }
            }
        }
    };

    // ---------------------------------------------------------------- wild Pokemon in the scenery
    // The game sets Wildlife.source = areaId => [{ id, url, kind }] listing only Pokemon
    // that belong in that spot at this time of day:
    //   'swim'  surfaces in open water (Magikarp leap and splash), then dives
    //   'float' ghosts fade in, bob, and fade away
    //   'drift' Koffing and Magnemite float slowly across from one side to the other
    // Nothing rises out of or sinks into the ground, and nothing hangs frozen in the sky.
    // A Pokemon you spot while exploring (Wildlife.spot) can also be 'walk' (hops in from
    // the side and hops away), 'hover' (floats in from the side) or 'fly' (swoops down to
    // land, then flies off).
    const HAZE = {
        meadow: ['#cfe8fa', 0.12], forest: ['#d8f0c0', 0.14], coast: ['#c4e4f4', 0.1], canyon: ['#e07a6a', 0.14],
        snow: ['#dfe8f4', 0.16], marsh: ['#8e9aa6', 0.22], night: ['#1e2858', 0.2], cave: ['#1c1530', 0.12], hollow: ['#3a1238', 0.16]
    };
    const DEBRIS = {
        meadow: ['#7ccd5e', '#4fa63a'], forest: ['#6aa84a', '#2f6a28'], coast: ['#efd9aa', '#d6bb84'], canyon: ['#eab47a', '#c98a50'],
        snow: ['#ffffff', '#dfe8f4'], marsh: ['#5e8a4a', '#4a5a3a'], night: ['#3a6a58', '#2a4a40'], cave: ['#6a6084', '#4a4060'], hollow: ['#4a3a50', '#2e2234']
    };
    const MAX_ROAMING = { coast: 2, default: 1 };
    const imgs = new Map();
    function measure(img) {
        try {
            const c = makeCanvas(img.naturalWidth, img.naturalHeight);
            const cg = c.getContext('2d');
            cg.drawImage(img, 0, 0);
            const d = cg.getImageData(0, 0, c.width, c.height).data;
            let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1;
            for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) {
                if (d[(y * c.width + x) * 4 + 3] > 40) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
            }
            return x1 < 0 ? null : { x0, y0, x1, y1 };
        } catch (e) { return null; }
    }
    function sprite(url) {
        let s = imgs.get(url);
        if (s) return s;
        s = { ready: false };
        imgs.set(url, s);
        const im = new Image();
        im.crossOrigin = 'anonymous';
        im.onload = () => {
            const w = im.naturalWidth, h = im.naturalHeight;
            s.b = measure(im) || { x0: w * 0.2, y0: h * 0.12, x1: w * 0.8, y1: h * 0.95 };
            s.img = im; s.ready = true;
        };
        im.onerror = () => { s.failed = true; };
        im.src = url;
        return s;
    }
    const tmp = makeCanvas(96, 96), tg = tmp.getContext('2d');

    const WL = SK.Wildlife = { source: null, list: [], cd: 2 };
    const waterH = S => (S.L.data && S.L.data.waterH) || 0;
    const screenX = (S, w) => w.wx - S.camX * w.p;
    const debris = (S, x, y, n) => SK.FX.burst(S, x, y, { count: n, speed: [6, 16], angle: -Math.PI / 2, spread: 1.6, life: [0.3, 0.5], colors: DEBRIS[S.biomeId] || DEBRIS.meadow, size: [1, 1], drag: 3 });
    const splash = (S, x, y, n = 6) => SK.FX.burst(S, x, y, { count: n, speed: [12, 28], angle: -Math.PI / 2, spread: 1.4, life: [0.3, 0.55], gravity: 60, colors: ['#ffffff', '#cdefff', '#8ad0ff'], size: [1, 1], drag: 1 });

    function base(pick) {
        return { ...pick, t: 0, state: 'in', sink: 1, alpha: 1, lift: 0, hopT: 0, hopDur: 0.3, hopH: 3, hopDX: 0, hopLift: 0,
            ph: Math.random() * TAU, alert: 0, ox: 0, oy: 0, vx: 0, vy: 0, tilt: 0, nextLook: 0.8 + Math.random() };
    }
    function pickWild(S) {
        const pool = ((WL.source && WL.source(S.biomeId)) || []).filter(p => p.kind === 'float' || p.kind === 'drift' || (p.kind === 'swim' && waterH(S)));
        if (!pool.length) return null;
        // the sea is mostly about the sea
        const weighted = pool.flatMap(p => (p.kind === 'swim' ? [p, p, p] : [p]));
        return weighted[Math.floor(Math.random() * weighted.length)];
    }
    // background Pokemon: a free spot that suits it (never inside a pond, a house or another Pokemon)
    function spawnBg(S, pick) {
        const B = S.B, wh = waterH(S);
        const w = base(pick);
        w.layer = 'far';
        w.dir = Math.random() < 0.5 ? -1 : 1;
        sprite(w.url);
        if (w.kind === 'swim') {
            w.gy = R(rnd(wh * 0.3, wh * 0.82));
            w.scale = 0.42 + 0.3 * (w.gy / Math.max(1, wh));
        } else {
            const [a, b] = wh ? [wh + 5, wh + 12] : [R(B.GH * 0.04), R(B.GH * 0.22)];
            w.gy = R(rnd(a, b));
            w.scale = clamp(0.42 + 0.9 * (w.gy / B.GH), 0.42, 0.66);
        }
        if (w.kind === 'float') { w.alpha = 0; w.sink = 0; w.hover = 6 + Math.random() * 6; }
        w.p = B.pAt(w.gy);
        w.dur = rnd(3, 6);
        if (w.kind === 'drift') {
            // enters from one edge of the screen and floats slowly to the other
            w.kind = 'float'; w.cross = true; w.alpha = 0.92; w.sink = 0; w.hover = 10 + Math.random() * 8;
            w.speed = rnd(7, 12);
            w.wx = (w.dir > 0 ? -30 : S.VW + 30) + S.camX * w.p;
            w.state = 'idle';
            return w;
        }
        for (let tries = 0; tries < 10; tries++) {
            const sx = rnd(S.VW * 0.06, S.VW * 0.94);
            if (WL.list.some(o => Math.abs(screenX(S, o) - sx) < 44)) continue;
            w.wx = sx + S.camX * w.p;
            return w;
        }
        return null;
    }
    // the Pokemon you spot while exploring, standing near the path on the right
    function spawnNear(S, pick) {
        const B = S.B, wh = waterH(S);
        const w = base(pick);
        w.layer = 'near'; w.dir = -1; w.held = true;
        sprite(w.url);
        if (w.kind === 'swim' && !wh) w.kind = 'walk';
        if (w.kind !== 'swim' && w.kind !== 'float' && w.kind !== 'fly' && w.kind !== 'hover') w.kind = 'walk';
        w.gy = w.kind === 'swim' ? R(wh * 0.84) : wh ? wh + 15 : R(B.GH * 0.29);
        w.p = B.pAt(w.gy);
        w.scale = w.kind === 'swim' ? 0.72 : 0.75;
        const sx = S.VW * (0.8 + Math.random() * 0.06);
        w.wx = sx + S.camX * w.p;
        if (w.kind === 'float') { w.alpha = 0; w.sink = 0; w.hover = 10; }
        // land Pokemon hop in from the edge of the screen; Koffing and Magnemite float in
        if (w.kind === 'walk' || w.kind === 'hover') { w.sink = 0; w.ox = S.VW + 36 - sx; w.hover = 9; }
        if (w.kind === 'fly') { w.sink = 0; w.flyT = 0; w.ox = 70; w.oy = -(B.H + w.gy + 30); }
        return w;
    }

    function startHop(w, dur, h, dx) { w.hopDur = dur; w.hopT = dur; w.hopH = h; w.hopDX = dx || 0; }

    function step(w, S, dt) {
        w.t += dt;
        w.alert = Math.max(0, w.alert - dt);
        const sx = screenX(S, w), by = S.B.H + w.gy;
        const swim = w.kind === 'swim', float = w.kind === 'float', hover = w.kind === 'hover';
        if (w.cross) {
            // a slow drift across the far side of the path, bobbing as it goes
            w.wx += w.dir * w.speed * dt;
            w.lift = w.hover + Math.sin(S.t * 1.3 + w.ph) * 2.5;
            if ((w.dir > 0 && sx > S.VW + 40) || (w.dir < 0 && sx < -40)) w.dead = true;
            return;
        }
        switch (w.state) {
            case 'in':
                if (w.kind === 'walk' || hover) {
                    // come in from the side: little hops for walkers, a smooth glide for floaters
                    w.ox = Math.max(0, w.ox - (hover ? 52 : 74) * dt);
                    if (!hover && w.hopT <= 0 && w.ox > 0) startHop(w, 0.24, 3.5, 0);
                    if (w.ox <= 0 && w.hopT <= 0) {
                        w.ox = 0; w.state = 'idle'; w.t = 0;
                        if (!hover) debris(S, sx, by, 4);
                        if (w.onIn) { w.onIn(); w.onIn = null; }
                    }
                } else if (w.kind === 'fly') {
                    // swoop down in a curve and land
                    w.flyT = Math.min(1, w.flyT + dt / 0.95);
                    const k = SK.ease.outQuad(w.flyT);
                    w.ox = 70 * (1 - k);
                    w.oy = -(by + 30) * (1 - k) * (1 - k);
                    w.tilt = 0.3 * (1 - w.flyT);
                    if (w.flyT >= 1) { w.ox = 0; w.oy = 0; w.tilt = 0; w.state = 'idle'; w.t = 0; debris(S, sx, by, 5); if (w.onIn) { w.onIn(); w.onIn = null; } }
                } else if (float) {
                    w.alpha = Math.min(0.9, w.alpha + dt * 1.4);
                    if (w.alpha >= 0.9) { w.state = 'idle'; w.t = 0; if (w.onIn) { w.onIn(); w.onIn = null; } }
                } else {
                    w.sink = Math.max(0, w.sink - dt * 2.2);
                    if (w.sink <= 0) {
                        w.state = 'idle'; w.t = 0;
                        if (swim) splash(S, sx, by, 5); else debris(S, sx, by, 5);
                        if (w.onIn) { w.onIn(); w.onIn = null; }
                    }
                }
                break;
            case 'idle':
                // look around now and then; a little hop, or a big leap out of the water
                if (w.t > w.nextLook) { w.nextLook = w.t + rnd(1, 2.4); if (Math.random() < 0.65) w.dir *= -1; }
                if (w.hopT <= 0 && !float && !hover && Math.random() < dt * (swim ? 0.3 : 0.35)) {
                    if (swim) { startHop(w, 0.8, 11 + Math.random() * 6, 0); splash(S, sx, by, 4); }
                    else startHop(w, 0.3, 3, 0);
                }
                if (!w.held && w.t > w.dur && w.hopT <= 0) { w.state = 'out'; w.t = 0; }
                break;
            case 'out':
                if (float) { w.alpha = Math.max(0, w.alpha - dt * 1.4); if (w.alpha <= 0) w.dead = true; break; }
                if (!swim) { w.state = 'hopaway'; w.hopT = 0; break; } // land Pokemon never sink into the ground
                if (swim && !w.splashed) { splash(S, sx, by, 5); w.splashed = true; }
                if (!swim && !w.dusted) { debris(S, sx, by, 3); w.dusted = true; }
                w.sink = Math.min(1, w.sink + dt * 2);
                if (w.sink >= 1) w.dead = true;
                break;
            case 'glide':
                w.ox += 46 * dt; w.dir = 1;
                if (sx + w.ox > S.VW + 40) w.dead = true;
                break;
            case 'hopaway':
                if (w.hopT <= 0) {
                    if (sx > S.VW + 30) { w.dead = true; break; }
                    w.dir = 1;
                    startHop(w, w.fast ? 0.2 : 0.3, w.fast ? 5 : 3.5, w.fast ? 17 : 11);
                }
                break;
            case 'flyaway':
                w.vx += 70 * dt; w.vy -= 110 * dt;
                w.ox += w.vx * dt; w.oy += w.vy * dt;
                w.tilt = -0.3; w.dir = 1;
                if (by + w.oy < -50 || sx + w.ox > S.VW + 50) w.dead = true;
                break;
            case 'drift':
                w.oy -= 8 * dt; w.ox += 12 * dt;
                w.alpha = Math.max(0, w.alpha - dt * 1.1);
                if (w.alpha <= 0) w.dead = true;
                break;
            case 'dive':
                if (!w.splashed) { splash(S, sx, by, 7); w.splashed = true; }
                w.sink = Math.min(1, w.sink + dt * 1.8);
                if (w.sink >= 1) w.dead = true;
                break;
        }
        if (w.hopT > 0) {
            const k = 1 - w.hopT / w.hopDur;
            w.hopLift = Math.sin(k * Math.PI) * w.hopH;
            w.wx += (w.hopDX / w.hopDur) * dt;
            w.hopT -= dt;
            if (w.hopT <= 0) {
                w.hopLift = 0;
                if (swim) splash(S, screenX(S, w), by, 4);
                else if (w.state === 'hopaway') debris(S, screenX(S, w), by, 2);
            }
        }
        if (swim) w.lift = Math.sin(S.t * 2 + w.ph) * 0.8 + w.hopLift;
        else if (float || hover) w.lift = w.hover + Math.sin(S.t * 1.5 + w.ph) * 2.5;
        else if (w.kind === 'fly' && w.state !== 'idle') w.lift = Math.sin(S.t * 26) * 1.2; // wing beats
        else w.lift = w.hopLift;
    }

    function drawOne(g, S, w) {
        const s = sprite(w.url);
        if (!s.ready) return;
        const B = S.B, b = s.b, img = s.img;
        const gx = screenX(S, w), sx = gx + w.ox;
        if (sx < -50 || sx > S.VW + 50) return;
        const sc = w.scale;
        const bw = b.x1 - b.x0 + 1, bh = b.y1 - b.y0 + 1;
        const dw = Math.max(2, R(bw * sc)), dh = Math.max(2, R(bh * sc));
        const ground = B.H + w.gy, foot = ground + w.oy;
        const swim = w.kind === 'swim';
        const flip = w.dir > 0;
        if (tmp.width !== img.naturalWidth || tmp.height !== img.naturalHeight) { tmp.width = img.naturalWidth; tmp.height = img.naturalHeight; }
        tg.clearRect(0, 0, tmp.width, tmp.height);
        tg.save();
        if (flip) { tg.translate(tmp.width, 0); tg.scale(-1, 1); }
        tg.drawImage(img, 0, 0);
        tg.restore();
        tg.globalCompositeOperation = 'source-atop';
        const light = S.biome.def.light;
        if (light.tint && light.tintA) { tg.fillStyle = SK.rgba(light.tint, light.tintA); tg.fillRect(0, 0, tmp.width, tmp.height); }
        const hz = HAZE[S.biomeId];
        if (hz && w.layer === 'far') { tg.fillStyle = SK.rgba(hz[0], hz[1]); tg.fillRect(0, 0, tmp.width, tmp.height); }
        if (w.alert > 0 && Math.floor(w.alert * 10) % 2) { tg.fillStyle = 'rgba(255,255,255,0.45)'; tg.fillRect(0, 0, tmp.width, tmp.height); }
        tg.globalCompositeOperation = 'source-over';
        const srcX = flip ? tmp.width - b.x1 - 1 : b.x0;
        // swimmers sit partly under the surface
        const sunk = swim ? 0.4 + w.sink * 0.6 : w.sink;
        const top = R(foot - dh - w.lift + sunk * dh);
        // shadow on the ground (fainter the higher it is)
        if (!swim) {
            const airy = w.kind === 'float' || w.kind === 'hover';
            const up = Math.max(0, -w.oy) + (airy ? w.lift : 0);
            const a = 0.22 * (1 - w.sink) * clamp(1 - up / 60, 0, 1) * (airy ? 0.6 : 1) * Math.min(1, w.alpha * 1.2);
            if (a > 0.02) { g.fillStyle = `rgba(16,18,40,${a.toFixed(2)})`; SK.ellipse(g, gx + (w.kind === 'fly' ? w.ox * 0.3 : w.ox), ground, Math.max(2, dw * 0.35), 1); }
        }
        g.save();
        const clipIt = swim;
        if (clipIt && w.oy === 0) { g.beginPath(); g.rect(0, 0, S.VW, ground + (swim ? 0 : 1)); g.clip(); }
        g.globalAlpha = clamp(w.alpha, 0, 1);
        if (w.tilt) {
            g.translate(R(sx), R(top + dh / 2));
            g.rotate(w.tilt * (flip ? 1 : -1));
            g.drawImage(tmp, srcX, b.y0, bw, bh, -R(dw / 2), -R(dh / 2), dw, dh);
        } else g.drawImage(tmp, srcX, b.y0, bw, bh, R(sx - dw / 2), top, dw, dh);
        g.restore();
        if (swim && w.sink < 1) {
            g.strokeStyle = 'rgba(230,250,255,0.65)';
            g.beginPath();
            g.ellipse(R(sx) + 0.5, ground + 0.5, dw * 0.5 + Math.sin(S.t * 2 + w.ph), 1.2, 0, 0, TAU);
            g.stroke();
        }
        // "!" when it notices you
        if (w.alert > 0 || w.notice) {
            const ny = top - 9;
            box(g, sx - 3, ny, 7, 8, '#ffffff');
            box(g, sx - 3, ny, 7, 1, '#d0d0d8');
            box(g, sx, ny + 2, 1, 3, '#e83a30');
            box(g, sx, ny + 6, 1, 1, '#e83a30');
        }
    }

    WL.update = function (S, dt) {
        if (S.mode !== 'explore' || !S.L) {
            if (WL.list.length) WL.list.length = 0;
            WL.cd = 3;
            return;
        }
        WL.cd -= dt;
        const roaming = WL.list.filter(w => !w.held && w.layer === 'far').length;
        if (WL.cd <= 0) {
            WL.cd = rnd(6, 13);
            if (roaming < (MAX_ROAMING[S.biomeId] || MAX_ROAMING.default) && !S.walking) {
                const pick = pickWild(S);
                const w = pick && spawnBg(S, pick);
                if (w) WL.list.push(w);
            }
        }
        // walking off: background Pokemon you leave behind duck out of sight
        for (const w of WL.list) {
            if (w.layer === 'far' && !w.cross && S.walking && (w.state === 'idle' || w.state === 'in')) { w.state = 'out'; w.t = 0; }
            step(w, S, dt);
        }
        for (let i = WL.list.length - 1; i >= 0; i--) if (WL.list[i].dead) WL.list.splice(i, 1);
    };
    WL.depthItems = function (S) {
        if (S.mode !== 'explore') return [];
        return WL.list.map(w => ({ y: S.B.H + w.gy, draw: g => drawOne(g, S, w) }));
    };
    WL.lights = function (S) {
        return WL.list.filter(w => w.layer === 'near').map(w => ({ x: screenX(S, w), y: S.B.H + w.gy - 10, r: 30, a: 0.8 }));
    };
    // EXPLORE sightings: a Pokemon shows up in plain view and waits for your choice.
    // pick: { id, url, kind: 'walk'|'fly'|'float'|'swim', flyer } (flyer: leaves by flying)
    WL.spot = function (S, pick) {
        WL.list = WL.list.filter(w => !w.held);
        const w = spawnNear(S, pick);
        WL.list.push(w);
        return new Promise(res => {
            w.onIn = res;
            setTimeout(() => { if (w.onIn) { w.onIn = null; res(); } }, 2500);
        });
    };
    WL.notice = function (on = true) { const w = WL.list.find(x => x.held); if (w) { w.notice = on; w.alert = on ? 0.8 : 0; } };
    // how: 'flee' (dashes away), 'leave' (wanders off), 'gone' (removed at once, e.g. a battle starts)
    WL.release = function (how = 'leave') {
        const w = WL.list.find(x => x.held);
        if (!w) return;
        w.held = false; w.notice = false; w.t = 0;
        if (how === 'gone') { WL.list.splice(WL.list.indexOf(w), 1); return; }
        if (w.kind === 'swim') { w.state = 'dive'; return; }
        if (w.kind === 'float') { w.state = 'drift'; return; }
        if (w.kind === 'hover') { w.state = 'glide'; return; }
        if (w.kind === 'fly' || w.flyer) { w.kind = 'fly'; w.state = 'flyaway'; w.vx = how === 'flee' ? 40 : 20; w.vy = how === 'flee' ? -50 : -30; return; }
        w.state = 'hopaway'; w.fast = how === 'flee'; w.hopT = 0;
    };

    // ---------------------------------------------------------------- hook everything in
    for (const id of Object.keys(SK.BIOMES)) {
        const def = SK.BIOMES[id];
        const ex = EXTRA[id] || {};
        const build = def.build;
        def.build = B => {
            const L = build(B);
            L.data = L.data || {};
            WL.list.length = 0; // a new area has its own Pokemon
            WL.cd = 2;
            if (AUG[id]) AUG[id](B, L, B.VH);
            return L;
        };
        const events = def.events, back2 = def.back2, front = def.front, groundFx = def.groundFx, lights = def.lights;
        def.events = (S, L, dt) => { if (events) events(S, L, dt); WL.update(S, dt); };
        def.groundFx = (g, S, L) => { if (groundFx) groundFx(g, S, L); if (ex.groundFx) ex.groundFx(g, S, L); };
        def.back2 = (g, S, L) => { if (back2) back2(g, S, L); if (ex.back2) ex.back2(g, S, L); };
        def.depthItems = S => WL.depthItems(S);
        def.front = (g, S, L) => { if (ex.front) ex.front(g, S, L); if (front) front(g, S, L); };
        if (lights) def.lights = (S, L) => [...lights(S, L), ...WL.lights(S)];
    }
})(window.SK);
