// Scene Kit - building interiors.
// Walk up to a door and step inside: the Poke Mart, the Pokemon Center, the lab, or
// somebody's home. A room is a little stage seen from the front and a bit above: a back
// wall with everything that hangs on it or stands against it, two side walls going
// back, and a tiled or planked floor in perspective.
//   room.back    walls, floor and fixtures, drawn once
//   room.items   furniture you can walk in front of and behind (depth sorted with the
//                people by the engine); each is { x, y (front edge on the floor), c, oy }
//   room.people  the shopkeeper, the nurse, the professor, whoever lives there
//   room.spots   things to use: walk up to one and press E
// Screens, fires, clocks, the healing machine and the sky through the windows move
// every frame (drawBack / drawItem / drawFront).
(function (SK) {
    'use strict';
    const R = Math.round;
    const { lerp, clamp, circle, ellipse, TAU } = SK;
    const { box, poly, pline, glow } = SK.draw;
    const hexOf = c => '#' + c.map(v => v.toString(16).padStart(2, '0')).join('');
    const mixh = (a, b, t) => hexOf(SK.mixRgb(a, b, clamp(t, 0, 1)));
    const dk = (c, k = 0.2) => mixh(c, '#1a1626', k);
    const lt = (c, k = 0.2) => mixh(c, '#ffffff', k);
    const SPR = n => `https://play.pokemonshowdown.com/sprites/trainers/${n}.png`;
    const hash = s => { let h = 2166136261; for (const ch of String(s)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
    const nz = (x, y) => (((x * 73856093) ^ (y * 19349663)) >>> 0) % 997;   // fixed per-pixel noise
    const pick = (r, a) => a[Math.floor(r() * a.length)];

    // ---------------------------------------------------------------- tiny pixel font
    const GL = {
        A: ['.X.', 'X.X', 'XXX', 'X.X', 'X.X'], B: ['XX.', 'X.X', 'XX.', 'X.X', 'XX.'], C: ['.XX', 'X..', 'X..', 'X..', '.XX'],
        D: ['XX.', 'X.X', 'X.X', 'X.X', 'XX.'], E: ['XXX', 'X..', 'XX.', 'X..', 'XXX'], F: ['XXX', 'X..', 'XX.', 'X..', 'X..'],
        G: ['.XX', 'X..', 'X.X', 'X.X', '.XX'], H: ['X.X', 'X.X', 'XXX', 'X.X', 'X.X'], I: ['XXX', '.X.', '.X.', '.X.', 'XXX'],
        K: ['X.X', 'X.X', 'XX.', 'X.X', 'X.X'], L: ['X..', 'X..', 'X..', 'X..', 'XXX'], M: ['X...X', 'XX.XX', 'X.X.X', 'X...X', 'X...X'],
        N: ['X..X', 'XX.X', 'X.XX', 'X..X', 'X..X'], O: ['.X.', 'X.X', 'X.X', 'X.X', '.X.'], P: ['XX.', 'X.X', 'XX.', 'X..', 'X..'],
        R: ['XX.', 'X.X', 'XX.', 'X.X', 'X.X'], S: ['.XX', 'X..', '.X.', '..X', 'XX.'], T: ['XXX', '.X.', '.X.', '.X.', '.X.'],
        U: ['X.X', 'X.X', 'X.X', 'X.X', 'XXX'], V: ['X.X', 'X.X', 'X.X', 'X.X', '.X.'], W: ['X...X', 'X...X', 'X.X.X', 'XX.XX', 'X...X'],
        Y: ['X.X', 'X.X', '.X.', '.X.', '.X.'], 0: ['XXX', 'X.X', 'X.X', 'X.X', 'XXX'], 1: ['.X.', 'XX.', '.X.', '.X.', 'XXX'],
        2: ['XX.', '..X', '.X.', 'X..', 'XXX'], 3: ['XX.', '..X', '.X.', '..X', 'XX.'], 4: ['X.X', 'X.X', 'XXX', '..X', '..X'],
        5: ['XXX', 'X..', 'XX.', '..X', 'XX.'], 6: ['.XX', 'X..', 'XXX', 'X.X', 'XXX'], 7: ['XXX', '..X', '.X.', '.X.', '.X.'],
        8: ['XXX', 'X.X', 'XXX', 'X.X', 'XXX'], 9: ['XXX', 'X.X', 'XXX', '..X', 'XX.'], '!': ['X', 'X', 'X', '.', 'X'],
        '-': ['...', '...', 'XXX', '...', '...'], '%': ['X..', '..X', '.X.', 'X..', '..X']
    };
    const textW = s => [...s].reduce((w, ch) => w + (GL[ch] ? GL[ch][0].length + 1 : 2), -1);
    function text(g, s, x, y, col) {
        let cx = R(x);
        g.fillStyle = col;
        for (const ch of s) {
            const gl = GL[ch];
            if (!gl) { cx += 2; continue; }
            gl.forEach((row, j) => { for (let i = 0; i < row.length; i++) if (row[i] === 'X') g.fillRect(cx + i, R(y) + j, 1, 1); });
            cx += gl[0].length + 1;
        }
    }
    const textC = (g, s, cx, y, col) => text(g, s, R(cx - textW(s) / 2), y, col);

    // ---------------------------------------------------------------- the room box
    function makeRoom(kind, w, H, opts) {
        const FT = Math.max(R(H * 0.44), H - 132);
        const Rm = {
            kind, opts, w, h: H, floorTop: FT, SW: 22, CB: 9,
            items: [], blocks: [], spots: [], people: [], anims: [], windows: [], lamps: [], hang: [], fx: {},
            spawn: { x: R(w / 2), y: H - 26 }
        };
        Rm.back = SK.makeCanvas(w, H);
        Rm.g = Rm.back.getContext('2d');
        Rm.r = SK.rng(hash(`${opts.key || opts.seed || ''}:${kind}`));
        return Rm;
    }
    // how far in the side walls come at row y (the room narrows toward the back)
    const edge = (Rm, y) => Rm.SW * (1 - clamp((y - Rm.floorTop) / (Rm.h - Rm.floorTop), 0, 1));

    // P: { wall, wallArt, wain, wainH, wainArt, rail, base, trim, ceil, ceilArt, sideArt, floor, front, mat }
    function shell(Rm, P) {
        const g = Rm.g, { w, h: H, floorTop: FT, SW, CB } = Rm;
        box(g, 0, 0, w, H, '#0b0910');
        box(g, SW, CB, w - 2 * SW, FT - CB, P.wall);
        if (P.wallArt) P.wallArt(g, SW, CB, w - SW, FT, Rm);
        if (P.wainH) {
            const y0 = FT - P.wainH;
            box(g, SW, y0, w - 2 * SW, P.wainH, P.wain);
            if (P.wainArt) P.wainArt(g, SW, y0, w - SW, FT, Rm);
            const rail = P.rail || dk(P.wain, 0.1);
            box(g, SW, y0 - 2, w - 2 * SW, 3, rail);
            box(g, SW, y0 - 2, w - 2 * SW, 1, lt(rail, 0.35));
            box(g, SW, y0 + 1, w - 2 * SW, 1, dk(P.wain, 0.3));
        }
        box(g, SW, FT - 4, w - 2 * SW, 4, P.base);
        box(g, SW, FT - 4, w - 2 * SW, 1, lt(P.base, 0.3));
        box(g, SW, FT - 1, w - 2 * SW, 1, dk(P.base, 0.3));
        poly(g, [[0, 0], [w, 0], [w - SW, CB], [SW, CB]], P.ceil);
        if (P.ceilArt) P.ceilArt(g, Rm);
        box(g, SW, CB, w - 2 * SW, 2, P.trim);
        box(g, SW, CB, w - 2 * SW, 1, lt(P.trim, 0.3));
        box(g, SW, CB + 2, w - 2 * SW, 1, dk(P.wall, 0.3));
        box(g, SW, CB + 3, w - 2 * SW, 2, dk(P.wall, 0.1));
        sideWalls(g, Rm, P);
        paintFloor(g, Rm, P.floor);
        floorShade(g, Rm, P);
        // the bare room, to tell apart what's put on the walls and floor afterwards
        Rm.shellSnap = g.getImageData(0, 0, w, H);
    }
    function sideWalls(g, Rm, P) {
        const { w, h: H, floorTop: FT, SW, CB } = Rm;
        const yb = f => lerp(FT, CB, f), yf = f => lerp(H, 0, f), fr = px => px / (FT - CB);
        for (const s of [0, 1]) {
            const xb = s ? w - SW : SW, xf = s ? w : 0, k = s ? 0.3 : 0.2;
            const quad = (f0, f1, col) => poly(g, [[xb, yb(f1)], [xb, yb(f0)], [xf, yf(f0)], [xf, yf(f1)]], col);
            const wall = dk(P.wall, k);
            quad(0, 1, wall);
            if (P.sideArt) P.sideArt(g, xb, xf, yb, yf, wall, s, Rm);
            if (P.wainH) {
                quad(0, fr(P.wainH), dk(P.wain, k));
                quad(fr(P.wainH - 1), fr(P.wainH + 2), dk(P.rail || P.wain, k));
            }
            quad(0, fr(4), dk(P.base, k));
            quad(0.97, 1, dk(P.trim, k + 0.1));
            box(g, s ? xb : xb - 1, CB, 1, FT - CB, dk(P.wall, 0.45));
        }
    }
    // Paint the floor a row of pixels at a time, so the tiles meet the walls in
    // perspective: rows get taller toward you and the columns meet at the back.
    // o.cell(row, col, lx, ly, cw, ch, x, y) gives the colour of one pixel of a tile.
    function paintFloor(g, Rm, o) {
        const { w, h: H, floorTop: FT } = Rm;
        const rows = [];
        for (let y = FT, k = 0; y < H; k++) { rows.push(y); y += Math.max(2, R(o.rowH * (1 + k * (o.grow ?? 0.07)))); }
        rows.push(H);
        let ri = 0;
        for (let y = FT; y < H; y++) {
            while (rows[ri + 1] <= y) ri++;
            const y0 = rows[ri], ch = rows[ri + 1] - y0, ly = y - y0;
            const e = edge(Rm, y), x0 = R(e), x1 = R(w - e), cw = (w - 2 * e) / o.cols;
            const off = o.stagger ? (ri * o.stagger) % 1 : 0;
            let runX = x0, runC = null;
            for (let x = x0; x < x1; x++) {
                const u = (x + 0.5 - e) / cw + off, c = Math.floor(u);
                const col = o.cell(ri, c, (u - c) * cw, ly, cw, ch, x, y);
                if (col !== runC) { if (runC) box(g, runX, y, x - runX, 1, runC); runX = x; runC = col; }
            }
            if (runC) box(g, runX, y, x1 - runX, 1, runC);
        }
    }
    function floorShade(g, Rm, P) {
        const { w, h: H, floorTop: FT } = Rm;
        for (let i = 0; i < 9; i++) {
            const y = FT + i, e = edge(Rm, y);
            box(g, e, y, w - 2 * e, 1, `rgba(24,16,34,${(0.26 * (1 - i / 9)).toFixed(3)})`);
        }
        for (let y = FT; y < H; y++) {
            const e = edge(Rm, y);
            box(g, e, y, 4, 1, 'rgba(24,16,34,0.12)');
            box(g, w - e - 4, y, 4, 1, 'rgba(24,16,34,0.18)');
        }
        // a polished floor picks up the ceiling lights
        if (P.shine) {
            g.save();
            g.globalCompositeOperation = 'lighter';
            for (const fx of P.shine) {
                const x = fx * w;
                for (let y = FT + 10; y < H - 6; y++) {
                    const a = 0.05 * Math.sin(Math.PI * (y - FT - 10) / (H - FT - 16));
                    g.fillStyle = `rgba(255,255,255,${a.toFixed(3)})`;
                    g.fillRect(R(x - 6 + (y - FT) * 0.08), y, 12, 1);
                }
            }
            g.restore();
        }
        // the front wall is cut away; its top edge runs along the bottom, open at the door
        const dw = 24, cx = R(w / 2);
        for (const [x0, x1] of [[0, cx - dw], [cx + dw, w]]) {
            box(g, x0, H - 4, x1 - x0, 4, P.front);
            box(g, x0, H - 4, x1 - x0, 1, lt(P.front, 0.3));
        }
        box(g, cx - dw - 2, H - 7, 2, 7, dk(P.front, 0.2));
        box(g, cx + dw, H - 7, 2, 7, dk(P.front, 0.2));
        // the doormat
        const mw = 38, mx = cx - mw / 2, my = H - 13;
        const m = P.mat || '#a83a3a';
        box(g, mx, my, mw, 12, dk(m, 0.3));
        box(g, mx + 1, my + 1, mw - 2, 10, m);
        for (let xx = mx + 3; xx < mx + mw - 3; xx += 3) box(g, xx, my + 3, 1, 6, dk(m, 0.18));
        box(g, mx + 1, my + 1, mw - 2, 1, lt(m, 0.25));
        // a little arrow: out this way
        g.fillStyle = lt(m, 0.45);
        for (let i = 0; i < 3; i++) g.fillRect(cx - 2 + i, my + 6 + i, 5 - i * 2, 1);
    }

    // ---------------------------------------------------------------- windows
    // The frame, mullions, sill and curtains are an overlay drawn over a live view of
    // the sky (it follows the time of day) and whatever is outside.
    function windowAt(Rm, x, y, w, h, o = {}) {
        const PX = 10, PY = 8;
        const ov = SK.makeCanvas(w + PX * 2, h + PY + 9), g = ov.getContext('2d');
        const frame = o.frame || '#f4f0e8', fx = PX, fy = PY;
        box(g, fx - 3, fy - 3, w + 6, h + 6, dk(frame, 0.4));
        box(g, fx - 2, fy - 2, w + 4, h + 4, frame);
        box(g, fx - 2, fy - 2, w + 4, 1, lt(frame, 0.4));
        g.clearRect(fx, fy, w, h);
        box(g, fx + R(w / 2) - 1, fy, 2, h, frame);
        box(g, fx, fy + R(h * 0.42), w, 2, frame);
        box(g, fx + R(w / 2), fy, 1, h, dk(frame, 0.2));
        box(g, fx, fy, w, 1, 'rgba(0,0,0,0.28)');
        box(g, fx, fy, 1, h, 'rgba(0,0,0,0.2)');
        g.fillStyle = 'rgba(255,255,255,0.22)';
        for (let i = 0; i < 6; i++) g.fillRect(fx + 3 + i, fy + h - 4 - i, 2, 1);
        for (let i = 0; i < 4; i++) g.fillRect(fx + R(w / 2) + 4 + i, fy + 6 - i, 1, 1);
        // sill
        box(g, fx - 5, fy + h + 2, w + 10, 3, lt(frame, 0.1));
        box(g, fx - 5, fy + h + 2, w + 10, 1, '#ffffff');
        box(g, fx - 4, fy + h + 5, w + 8, 1, 'rgba(0,0,0,0.2)');
        if (o.curtain) {
            const c = o.curtain;
            for (const s of [0, 1]) {
                const cx0 = s ? fx + w - 4 : fx - 7;
                for (let yy = 0; yy < h + 6; yy++) {
                    const tie = yy > h * 0.55 ? 0 : 1, bulge = R(Math.sin(Math.PI * yy / (h + 6)) * 2);
                    const ww = 11 - (tie ? 0 : 3) + (tie ? 0 : bulge);
                    const x0 = s ? cx0 + 11 - ww : cx0;
                    box(g, x0, fy - 3 + yy, ww, 1, c);
                    for (let k = 2; k < ww - 1; k += 3) box(g, x0 + k, fy - 3 + yy, 1, 1, dk(c, 0.18));
                    box(g, s ? x0 : x0 + ww - 1, fy - 3 + yy, 1, 1, lt(c, 0.25));
                }
                box(g, s ? fx + w - 1 : fx - 6, fy + R(h * 0.55), 6, 2, o.tie || lt(c, 0.35));
            }
            // valance
            box(g, fx - 8, fy - 7, w + 16, 5, dk(c, 0.1));
            for (let xx = fx - 8; xx < fx + w + 8; xx += 4) box(g, xx, fy - 2, 3, 1, dk(c, 0.1));
            box(g, fx - 8, fy - 7, w + 16, 1, lt(c, 0.3));
        }
        if (o.plant) {
            const px = fx + R(w * 0.7), py = fy + h + 2;
            poly(g, [[px - 4, py - 5], [px + 4, py - 5], [px + 3, py], [px - 3, py]], '#c8643a');
            box(g, px - 4, py - 6, 8, 2, '#e07a4a');
            for (const [dx, dy, c] of [[-3, -9, '#3f9a48'], [0, -11, '#5cb85a'], [3, -9, '#2e7a3a'], [-1, -8, '#5cb85a'], [2, -12, '#ff7a9a'], [-2, -12, '#ffd04a']]) box(g, px + dx, py + dy, 2, 3, c);
        }
        const r = SK.rng(hash(`${x},${y},${o.view}`));
        const stars = [];
        for (let i = 0; i < 10; i++) stars.push([R(r() * w), R(r() * h * 0.5), r() * 3]);
        const hills = [], bumps = [];
        for (let i = 0; i < w; i++) hills.push(Math.sin(i * 0.09 + r() * 0.05 + 1) * 2.5 + Math.sin(i * 0.23) * 1.2);
        for (let i = 0; i < w; i += 3 + R(r() * 3)) bumps.push([i, 3 + R(r() * 4)]);
        Rm.windows.push({ x, y, w, h, ov, ox: x - fx, oy: y - fy, view: o.view || 'town', stars, hills, bumps, seed: r() * 100 });
        Rm.g.drawImage(ov, x - fx, y - fy);   // so the back canvas already looks right
    }
    function skyNow(S) {
        const DC = SK.DayCycle, hr = DC ? DC.h : 12;
        const n = DC && DC.nightK ? DC.nightK(S) : 0;
        const warm = Math.max(0, 1 - Math.abs(hr - 18.9) / 1.9, 1 - Math.abs(hr - 6.2) / 1.6) * (1 - n * 0.6);
        return {
            n, warm,
            top: mixh(mixh('#5aa6ea', '#e47e6a', warm * 0.8), '#0c1230', n),
            bot: mixh(mixh('#cdeaff', '#ffd08a', warm * 0.9), '#2a3260', n)
        };
    }
    function paintView(g, W, x, y, S, sk) {
        const { w, h } = W;
        for (let i = 0; i < h; i++) box(g, x, y + i, w, 1, mixh(sk.top, sk.bot, i / Math.max(1, h - 1)));
        if (sk.n > 0.35) for (const st of W.stars) if ((S.t * 0.6 + st[2]) % 3 > 0.25) box(g, x + st[0], y + st[1], 1, 1, `rgba(255,252,230,${(sk.n * 0.9).toFixed(2)})`);
        if (sk.n > 0.5) { g.fillStyle = `rgba(255,248,220,${(sk.n * 0.8).toFixed(2)})`; circle(g, x + w * 0.78, y + h * 0.2, 2.5); }
        else if (sk.n < 0.4) { g.fillStyle = `rgba(255,250,220,${(0.9 - sk.n * 2).toFixed(2)})`; circle(g, x + w * 0.22, y + h * 0.18 + sk.warm * h * 0.3, 2.5); }
        const night = (c, k = 0.75) => mixh(c, '#0a0c1c', sk.n * k);
        const v = W.view;
        const hor = R(h * (v === 'sea' ? 0.5 : 0.58));
        // far hills
        if (v !== 'sea') for (let i = 0; i < w; i++) box(g, x + i, y + hor - 4 + W.hills[i], 1, h, night(v === 'snow' ? '#c8d8ea' : '#8cbaa6'));
        if (v === 'town') {
            for (let i = 0; i < w; i++) box(g, x + i, y + hor + 4, 1, h, night('#7aac5a'));
            const hx = x + R(w * 0.3);
            box(g, hx, y + hor - 2, 12, 8, night('#f0e4d0'));
            poly(g, [[hx - 2, y + hor - 1], [hx + 6, y + hor - 7], [hx + 14, y + hor - 1]], night('#c8483a'));
            box(g, hx + 3, y + hor + 1, 2, 2, sk.n > 0.4 ? '#ffd870' : night('#6a8ab0'));
            box(g, hx + 8, y + hor + 1, 2, 2, sk.n > 0.4 ? '#ffd870' : night('#6a8ab0'));
            const tx = x + R(w * 0.75);
            g.fillStyle = night('#3f8a3a'); circle(g, tx, y + hor - 2, 5); circle(g, tx + 4, y + hor, 4);
            box(g, tx, y + hor + 2, 1, 4, night('#6a4a2a'));
        } else if (v === 'trees' || v === 'snow') {
            for (const [bx, bh] of W.bumps) {
                const tx = x + bx, top = y + hor - bh;
                g.fillStyle = night(v === 'snow' ? '#2e5a4a' : '#2e6a34');
                poly(g, [[tx - 3, y + hor + 3], [tx, top - 3], [tx + 3, y + hor + 3]], g.fillStyle);
                if (v === 'snow') box(g, tx - 1, top - 2, 2, 2, night('#ffffff', 0.5));
            }
            for (let i = 0; i < w; i++) box(g, x + i, y + hor + 3, 1, h, night(v === 'snow' ? '#eef4fb' : '#4a8a3a'));
            if (v === 'snow') {
                g.fillStyle = 'rgba(255,255,255,0.85)';
                for (let k = 0; k < 12; k++) {
                    const fx = (k * 13.7 + Math.sin(S.t * 0.8 + k) * 3 + S.t * 3) % w, fy = (k * 7.3 + S.t * (8 + k % 3 * 3)) % h;
                    g.fillRect(R(x + (fx + w) % w), R(y + fy), 1, 1);
                }
            }
        } else if (v === 'sea') {
            for (let i = hor; i < h; i++) box(g, x, y + i, w, 1, night(mixh('#3a9ad8', '#2a6aa8', (i - hor) / (h - hor))));
            g.fillStyle = `rgba(255,255,255,${(0.6 - sk.n * 0.4).toFixed(2)})`;
            for (let k = 0; k < 6; k++) {
                const sx = (k * 9 + S.t * (3 + k % 2 * 2) + W.seed) % w, sy = hor + 2 + (k * 5) % (h - hor - 6);
                g.fillRect(R(x + sx), R(y + sy), 3, 1);
            }
            box(g, x, y + h - 5, w, 5, night('#f0d8a0'));
            box(g, x, y + h - 5, w, 1, night('#fff0c8'));
        } else if (v === 'marsh') {
            for (let i = 0; i < w; i++) box(g, x + i, y + hor + 2, 1, h, night('#5a8a78'));
            for (let i = hor + 6; i < h; i += 3) box(g, x, y + i, w, 1, night('#7aa898'));
            for (const [bx, bh] of W.bumps) box(g, x + bx, y + hor - bh + 4, 1, bh + 2, night('#3e6a3a'));
            g.fillStyle = `rgba(230,240,235,${(0.18 + 0.06 * Math.sin(S.t * 0.4)).toFixed(3)})`;
            g.fillRect(x, y + hor - 2, w, 5);
        }
    }

    // ---------------------------------------------------------------- small things
    function ball(g, cx, cy, r, top = '#e8383a', band = '#1e1a24') {
        cx = R(cx); cy = R(cy);
        for (let dy = -r; dy <= r; dy++) {
            const hw = R(Math.sqrt(Math.max(0, r * r - dy * dy)) + 0.3);
            if (hw <= 0) continue;
            box(g, cx - hw, cy + dy, hw * 2, 1, dy < 0 ? top : dy === 0 ? band : '#f2f2f4');
        }
        if (r >= 3) { box(g, cx - 1, cy - 1, 2, 2, band); box(g, cx - 1, cy - 1, 1, 1, '#ffffff'); }
        box(g, cx - r + 1, cy - r + 1, 1, 1, lt(top, 0.6));
    }
    function potion(g, x, yb, col, tall = 7) {
        box(g, x, yb - tall + 2, 4, tall - 2, col);
        box(g, x, yb - tall + 2, 1, tall - 2, lt(col, 0.35));
        box(g, x + 3, yb - tall + 2, 1, tall - 2, dk(col, 0.25));
        box(g, x, yb - 4, 4, 2, '#f4f0f8');
        box(g, x + 1, yb - tall, 2, 2, '#e8e8ee');
        box(g, x + 2, yb - tall - 1, 2, 1, '#8a8a98');
    }
    function carton(g, x, yb, w, h, col, stripe) {
        box(g, x, yb - h, w, h, col);
        box(g, x, yb - h, w, 1, lt(col, 0.3));
        box(g, x + w - 1, yb - h, 1, h, dk(col, 0.25));
        if (stripe) box(g, x, yb - R(h * 0.6), w, 2, stripe);
        box(g, x + 1, yb - h + 2, 1, 1, lt(col, 0.5));
    }
    function can(g, x, yb, col) {
        box(g, x, yb - 5, 3, 5, col);
        box(g, x, yb - 5, 3, 1, '#d8dce4');
        box(g, x, yb - 3, 3, 1, lt(col, 0.4));
        box(g, x + 2, yb - 4, 1, 4, dk(col, 0.25));
    }
    function jar(g, x, yb, col) {
        box(g, x, yb - 6, 4, 6, '#d8eef4');
        box(g, x, yb - 4, 4, 4, col);
        box(g, x, yb - 7, 4, 1, '#c8a040');
        box(g, x, yb - 6, 1, 5, 'rgba(255,255,255,0.5)');
    }
    function drink(g, x, yb, col) {
        box(g, x, yb - 6, 2, 5, col);
        box(g, x, yb - 7, 2, 1, dk(col, 0.4));
        box(g, x, yb - 4, 2, 1, '#ffffff');
    }
    function leaf(g, x, y, a, len, col, wid = 2, droop = 0.3) {
        for (let i = 0; i <= len; i++) {
            const t = i / len, ww = Math.max(1, R(wid * Math.sin(Math.PI * Math.min(1, 0.15 + t * 0.95))));
            box(g, x + Math.cos(a) * i - ww / 2, y + Math.sin(a) * i + t * t * len * droop, ww, 1, col);
        }
    }
    function plant(g, cx, base, s, r, pot = '#c8643a', bloom) {
        const pw = R(s * 0.55), ph = R(s * 0.36), py = base - ph;
        g.fillStyle = 'rgba(24,16,34,0.25)'; ellipse(g, cx, base, pw * 0.7, 1.5);
        poly(g, [[cx - pw / 2, py], [cx + pw / 2, py], [cx + pw / 2 - 2, base], [cx - pw / 2 + 2, base]], pot);
        box(g, cx - pw / 2 - 1, py - 2, pw + 2, 3, lt(pot, 0.15));
        box(g, cx - pw / 2 - 1, py - 2, pw + 2, 1, lt(pot, 0.4));
        box(g, cx + pw / 2 - 3, py + 1, 2, ph - 2, dk(pot, 0.2));
        box(g, cx - pw / 2 + 1, py - 1, pw - 2, 1, '#4a3424');
        const greens = ['#2a6a34', '#3a8a40', '#4fa64a', '#68c060'];
        const n = 7 + R(s / 4);
        for (let i = 0; i < n; i++) {
            const a = -Math.PI / 2 + (r() - 0.5) * 2.4, len = R(s * (0.45 + r() * 0.45));
            leaf(g, cx + (r() - 0.5) * 3, py - 1, a, len, greens[i % 4], 3, 0.35);
        }
        if (bloom) for (let i = 0; i < 4; i++) box(g, cx - s * 0.3 + r() * s * 0.6, py - s * 0.4 - r() * s * 0.4, 2, 2, bloom);
    }
    // a bookcase full of books, with a few things on the shelves
    function bookcase(g, x, top, w, h, r, wood = '#8a5a34', o = {}) {
        const base = top + h;
        box(g, x - 1, top - 1, w + 2, h + 1, dk(wood, 0.4));
        box(g, x, top, w, h, wood);
        box(g, x, top, w, 2, lt(wood, 0.25));
        box(g, x + 2, top + 3, w - 4, h - 8, dk(wood, 0.45));
        const n = o.shelves || 4, sh = (h - 8) / n;
        const BK = o.books || ['#c8443a', '#3a6ab8', '#e8b83a', '#3a9a5a', '#8a4ab0', '#e8e0d0', '#2a3a5a', '#d86a2a'];
        for (let i = 0; i < n; i++) {
            const yb = R(top + 3 + (i + 1) * sh);
            let bx = x + 3;
            while (bx < x + w - 4) {
                const roll = r();
                if (roll < 0.08 && o.things !== false) {   // a little something instead of a book
                    const t = pick(r, ['ball', 'jar', 'globe', 'frame']);
                    if (t === 'ball') ball(g, bx + 3, yb - 4, 3);
                    else if (t === 'jar') jar(g, bx, yb - 1, pick(r, ['#e86a6a', '#6ac86a', '#e8c84a']));
                    else if (t === 'globe') { g.fillStyle = '#3a8ad8'; circle(g, bx + 3, yb - 6, 3); box(g, bx + 1, yb - 7, 3, 2, '#5ab85a'); box(g, bx + 2, yb - 2, 3, 1, '#c8a040'); }
                    else { box(g, bx, yb - 8, 6, 7, '#e8d8b0'); box(g, bx + 1, yb - 7, 4, 5, '#8ac0e8'); }
                    bx += 8;
                    continue;
                }
                if (roll < 0.14) { bx += 2 + R(r() * 3); continue; }
                const bw = 2 + R(r() * 2), bh = R(sh - 3 - r() * 4), col = pick(r, BK);
                if (roll > 0.94 && bh > 5) {   // one leaning over
                    for (let k = 0; k < bh; k++) box(g, bx + R(k * 0.45), yb - 1 - k, bw, 1, col);
                    bx += bw + R(bh * 0.45) + 1;
                    continue;
                }
                box(g, bx, yb - bh, bw, bh - 1, col);
                box(g, bx, yb - bh, 1, bh - 1, lt(col, 0.25));
                if (bh > 6) box(g, bx, yb - bh + 2, bw, 1, '#e8c860');
                if (bh > 8) box(g, bx, yb - 4, bw, 1, dk(col, 0.3));
                bx += bw;
            }
            box(g, x + 2, yb - 1, w - 4, 2, wood);
            box(g, x + 2, yb - 1, w - 4, 1, lt(wood, 0.2));
        }
        box(g, x, base - 4, w, 4, dk(wood, 0.15));
        box(g, x, top, 2, h, lt(wood, 0.12));
        box(g, x + w - 2, top, 2, h, dk(wood, 0.2));
    }
    // something standing on the floor, seen from the front and a little above
    function slab(g, x, y, w, h, d, top, front) {
        box(g, x, y, w, d, top);
        const grain = dk(top, 0.07);
        for (let yy = 1; yy < d; yy++) for (let xx = 1; xx < w - 2; xx++) if (nz(R(x) + xx, R(y) * 7 + yy * 13) % 13 === 0) box(g, x + xx, y + yy, 2, 1, grain);
        box(g, x, y, w, 1, lt(top, 0.3));
        box(g, x, y + d, w, h, front);
        if (h > 4) { box(g, x + 1, y + d + h - 1, w - 2, 1, 'rgba(24,16,34,0.14)'); box(g, x + 1, y + d + h - 2, w - 2, 1, 'rgba(24,16,34,0.07)'); }
        box(g, x, y + d, w, 1, dk(front, 0.3));
        box(g, x, y + d + 1, w, 1, lt(front, 0.15));
        box(g, x, y, 1, d + h, lt(front, 0.12));
        box(g, x + w - 1, y, 1, d + h, dk(front, 0.25));
    }
    function clock(g, cx, cy, r, rim) {
        g.fillStyle = dk(rim, 0.4); circle(g, cx, cy + 1, r + 1);
        g.fillStyle = rim; circle(g, cx, cy, r + 1);
        g.fillStyle = '#fbf6ea'; circle(g, cx, cy, r - 1);
        for (let i = 0; i < 12; i += 3) { const a = i / 12 * TAU; box(g, cx + Math.cos(a) * (r - 2) - 0.5, cy + Math.sin(a) * (r - 2) - 0.5, 1, 1, '#5a5060'); }
    }
    function clockHands(g, cx, cy, r) {
        const DC = SK.DayCycle, hr = DC ? DC.h : 12;
        const ha = ((hr % 12) / 12) * TAU - Math.PI / 2, ma = (hr % 1) * TAU - Math.PI / 2;
        pline(g, cx, cy, cx + Math.cos(ha) * (r * 0.5), cy + Math.sin(ha) * (r * 0.5), '#2a2430');
        pline(g, cx, cy, cx + Math.cos(ma) * (r * 0.8), cy + Math.sin(ma) * (r * 0.8), '#4a4250');
        box(g, cx, cy, 1, 1, '#c83a3a');
    }
    function frame(g, x, y, w, h, col, art) {
        box(g, x - 2, y - 2, w + 4, h + 4, col);
        box(g, x - 2, y - 2, w + 4, 1, lt(col, 0.35));
        box(g, x - 1, y + h + 2, w + 4, 1, 'rgba(0,0,0,0.25)');
        box(g, x, y, w, h, '#fbf4e4');
        if (art) art(g, x, y, w, h);
    }
    // little paintings for frames
    const ART = {
        hills(g, x, y, w, h) {
            for (let i = 0; i < h; i++) box(g, x, y + i, w, 1, mixh('#8cc8f0', '#e8f4fb', i / h));
            for (let i = 0; i < w; i++) box(g, x + i, y + R(h * 0.55 + Math.sin(i * 0.4) * 2), 1, h, '#6aaa4a');
            for (let i = 0; i < w; i++) box(g, x + i, y + R(h * 0.75 + Math.sin(i * 0.25 + 2) * 1.5), 1, h, '#4a8a3a');
            g.fillStyle = '#fff4b0'; circle(g, x + w * 0.75, y + h * 0.25, 2);
        },
        sea(g, x, y, w, h) {
            for (let i = 0; i < h; i++) box(g, x, y + i, w, 1, i < h * 0.5 ? mixh('#f8b880', '#ffe0b0', i / h * 2) : mixh('#3a8ac8', '#2a5a98', (i - h / 2) / h * 2));
            g.fillStyle = '#ffe070'; circle(g, x + w / 2, y + h * 0.5, 3);
            box(g, x, y + R(h * 0.5), w, 1, '#ffd890');
        },
        mon(g, x, y, w, h) {    // a sketch of a round little Pokemon
            box(g, x, y, w, h, '#f8f0dc');
            g.fillStyle = '#f0c048'; circle(g, x + w / 2, y + h * 0.6, Math.min(w, h) * 0.3);
            box(g, x + w / 2 - 3, y + h * 0.25, 2, 4, '#f0c048'); box(g, x + w / 2 + 2, y + h * 0.25, 2, 4, '#f0c048');
            box(g, x + w / 2 - 2, y + h * 0.55, 1, 1, '#2a2430'); box(g, x + w / 2 + 2, y + h * 0.55, 1, 1, '#2a2430');
            box(g, x + w / 2 - 4, y + h * 0.65, 2, 1, '#e86a5a'); box(g, x + w / 2 + 3, y + h * 0.65, 2, 1, '#e86a5a');
        },
        family(g, x, y, w, h) {
            for (let i = 0; i < h; i++) box(g, x, y + i, w, 1, mixh('#c8e0f0', '#f0e8d8', i / h));
            const fig = (fx, fh, col) => { box(g, fx, y + h - fh, 3, fh, col); g.fillStyle = '#f0c8a0'; circle(g, fx + 1.5, y + h - fh - 2, 1.6); };
            fig(x + w * 0.25, h * 0.55, '#3a6ab8'); fig(x + w * 0.45, h * 0.5, '#c8443a'); fig(x + w * 0.65, h * 0.32, '#e8b83a');
        }
    };
    // An upholstered sofa: rolled arms, buttoned back cushions, plump seat cushions with
    // piping, a skirt on wooden feet and a couple of throw pillows. Floor at y = h.
    // o: { n cushions, pillows: [[x, colour, 'stripe' | 'dots']], blanket: colour, feet }
    function sofa(g, w, h, c, o = {}) {
        const d = dk(c, 0.22), dd = dk(c, 0.42), l = lt(c, 0.16), ll = lt(c, 0.32), mid = mixh(c, d, 0.45);
        const top = h - R(h * 0.86), seat = h - R(h * 0.42), skirt = h - 7, aw = Math.max(6, R(w * 0.09));
        const n = o.n || (w > 70 ? 3 : 2);
        box(g, aw - 2, top + 2, w - 2 * aw + 4, seat - top, d);
        box(g, aw, top, w - 2 * aw, 2, d);
        const cw = (w - 2 * aw - 4) / n;
        for (let k = 0; k < n; k++) {
            const x0 = R(aw + 2 + k * cw), x1 = R(aw + 2 + (k + 1) * cw) - 1, y0 = top + 2, y1 = seat - 1;
            for (let y = y0; y < y1; y++) {
                const t = (y - y0) / (y1 - y0), ins = y === y0 ? 2 : y === y0 + 1 ? 1 : 0;
                box(g, x0 + ins, y, x1 - x0 - ins * 2, 1, t < 0.14 ? l : t < 0.55 ? c : t < 0.8 ? mid : d);
            }
            box(g, x0 + 2, y0, x1 - x0 - 4, 1, ll);
            for (const bx of [x0 + R((x1 - x0) * 0.3), x0 + R((x1 - x0) * 0.7)]) {   // buttons
                const by = y0 + R((y1 - y0) * 0.42);
                box(g, bx - 1, by - 1, 3, 1, mid); box(g, bx, by, 1, 1, dd); box(g, bx, by + 1, 1, 1, l);
            }
            box(g, x1, y0 + 1, 1, y1 - y0 - 1, dd);
        }
        box(g, aw - 1, seat - 1, w - 2 * aw + 2, 2, mid);
        for (let k = 0; k < n; k++) {
            const x0 = R(aw + k * (w - 2 * aw) / n), x1 = R(aw + (k + 1) * (w - 2 * aw) / n);
            for (let y = seat + 1; y < skirt; y++) {
                const t = (y - seat) / (skirt - seat);
                box(g, x0, y, x1 - x0, 1, t < 0.25 ? l : t < 0.7 ? c : d);
            }
            box(g, x0, seat + 1, x1 - x0, 1, ll);
            box(g, x0, skirt - 1, x1 - x0, 1, dd);
            if (k) box(g, x0, seat + 1, 1, skirt - seat - 1, dd);
        }
        for (const sd of [0, 1]) {   // rolled arms
            const ax = sd ? w - aw : 0, at = seat - R(h * 0.2);
            for (let y = at; y < skirt; y++) {
                const roll = y - at < 3 ? [2, 1, 0][y - at] : 0, t = (y - at) / (skirt - at);
                box(g, ax + roll, y, aw - roll * 2, 1, y - at < 2 ? ll : t < 0.3 ? l : t < 0.75 ? c : d);
            }
            box(g, ax + 1, at + 3, aw - 2, 1, d);
            box(g, ax + (sd ? 0 : aw - 1), at + 2, 1, skirt - at - 2, dd);
        }
        box(g, 0, skirt, w, 3, dd); box(g, 0, skirt, w, 1, d);
        const wood = o.feet || '#5a3a22';
        for (const fx of [2, w - 5]) { box(g, fx, h - 4, 3, 4, wood); box(g, fx, h - 4, 1, 4, lt(wood, 0.3)); }
        (o.pillows || []).forEach(([px, pc, pat], i) => {
            const pw = Math.max(9, R(w * 0.14)), ph = R(pw * 0.78), py = seat - ph + 3;
            const pl = lt(pc, 0.25), pd = dk(pc, 0.2), pp = pat === 'dots' ? lt(pc, 0.55) : dk(pc, 0.18);
            for (let y = 0; y < ph; y++) {
                const lean = R((i % 2 ? -1 : 1) * (y / ph) * 2), ins = y === 0 || y === ph - 1 ? 1 : 0;
                box(g, px + lean + ins, py + y, pw - ins * 2, 1, y < 2 ? pl : y > ph - 3 ? pd : pc);
                if (pat === 'stripe' && y % 3 === 1 && y < ph - 2) box(g, px + lean + 1, py + y, pw - 2, 1, pp);
                if (pat === 'dots' && y % 3 === 1 && y < ph - 2) for (let xx = 2 + (y % 2) * 2; xx < pw - 2; xx += 4) box(g, px + lean + xx, py + y, 1, 1, pp);
            }
            box(g, px + R(pw / 2), py + R(ph / 2), 1, 1, dk(pc, 0.35));
        });
        if (o.blanket) {   // a knitted blanket folded over one arm
            const b1 = o.blanket, b2 = lt(o.blanket, 0.22), bx = w - aw - 5;
            for (let y = seat - R(h * 0.24); y < skirt + 1; y++) for (let x = bx; x < Math.min(w, bx + aw + 6); x++) box(g, x, y, 1, 1, ((x >> 1) + (y >> 1)) % 2 ? b1 : b2);
            for (let x = bx; x < Math.min(w, bx + aw + 6); x += 2) box(g, x, skirt + 1, 1, 2, b2);
        }
    }
    // A rug lying on the floor (the far edge a little narrower): a border, a band of the
    // pattern colour, a diamond lattice and a medallion in the middle, with a woven grain
    function rug(g, Rm, x0, x1, y0, y1, col, border, o = {}) {
        if (!o.oval) {
            const inner = o.pattern || lt(border, 0.1), hh = y1 - y0;
            const cache = new Map(), weave = c => { if (!cache.has(c)) cache.set(c, dk(c, 0.07)); return cache.get(c); };
            const C = { b: border, b2: dk(col, 0.28), i: inner, i2: dk(col, 0.2), m: dk(col, 0.12), lat: mixh(col, inner, 0.35) };
            for (let y = y0; y < y1; y++) {
                const t = (y - y0) / hh, ins = (1 - t) * 3, xa = x0 + ins, xb = x1 - ins, yy = y - y0;
                const cx = (xa + xb) / 2, cy = (y0 + y1) / 2;
                for (let x = R(xa); x < R(xb); x++) {
                    const e = Math.min(x - xa, xb - 1 - x, yy, hh - 1 - yy);
                    let c;
                    if (e < 2) c = C.b;
                    else if (e < 3) c = C.b2;
                    else if (e < 5) c = C.i;
                    else if (e < 6) c = C.i2;
                    else {
                        const md = Math.abs(x - cx) / ((xb - xa) * 0.2) + Math.abs(y - cy) / (hh * 0.3);
                        const a = (((x + yy * 2) % 8) + 8) % 8, b = (((x - yy * 2) % 8) + 8) % 8;
                        c = md < 0.4 ? C.b : md < 0.66 ? C.i : md < 0.92 ? C.m : (a === 0 || b === 0) ? C.lat : col;
                    }
                    box(g, x, y, 1, 1, nz(x, y) % 5 === 0 ? weave(c) : c);
                }
            }
            if (o.fringe) for (let x = x0 + 1; x < x1 - 1; x += 2) { box(g, x, y1, 1, 2, o.fringe); box(g, x + 2, y0 - 2, 1, 2, o.fringe); }
            return;
        }
        // a rug lying on the floor (the far edge is a little narrower)
        for (let y = y0; y < y1; y++) {
            const t = (y - y0) / (y1 - y0), ins = R((1 - t) * 3);
            let xa = x0 + ins, xb = x1 - ins;
            if (o.oval) { const k = Math.sqrt(Math.max(0, 1 - ((t - 0.5) * 2) ** 2)); const cx = (x0 + x1) / 2, hw = (x1 - x0) / 2 * k; xa = cx - hw; xb = cx + hw; }
            box(g, xa, y, xb - xa, 1, col);
            const yy = y - y0;
            if (o.oval) {
                if (yy % 3 === 0) box(g, xa, y, xb - xa, 1, border);
            } else {
                box(g, xa, y, 2, 1, border); box(g, xb - 2, y, 2, 1, border);
                if (yy === 2 || yy === y1 - y0 - 3) box(g, xa, y, xb - xa, 1, border);
                if (o.pattern && yy > 4 && yy < y1 - y0 - 5 && (yy % 6 === 0)) for (let xx = xa + 6; xx < xb - 6; xx += 6) box(g, xx, y, 2, 1, o.pattern);
            }
        }
        if (o.fringe) for (let x = x0 + 1; x < x1 - 1; x += 2) { box(g, x, y1, 1, 2, o.fringe); box(g, x + 2, y0 - 2, 1, 2, o.fringe); }
    }

    // ---------------------------------------------------------------- finishing
    // Every piece of furniture, and everything put on the walls, gets the same hand-finished
    // look: a dark selective outline, light along the top edges and shade along the bottom
    // and right ones (the light comes from the ceiling, front left), a little shade low down,
    // and a faint grain so big flat areas read as wood, paint or plastic.
    const INK = [26, 20, 38], SHEEN = [255, 250, 238];
    function shadePx(d, i, k) {
        if (!k) return;
        const to = k > 0 ? SHEEN : INK, a = Math.min(1, Math.abs(k));
        d[i] += (to[0] - d[i]) * a; d[i + 1] += (to[1] - d[i + 1]) * a; d[i + 2] += (to[2] - d[i + 2]) * a;
    }
    // a piece's canvas comes back 1px bigger on the left, right and top for its outline
    function finish(src) {
        const w = src.width + 2, h = src.height + 1;
        const c = SK.makeCanvas(w, h), g = c.getContext('2d');
        g.drawImage(src, 1, 1);
        const im = g.getImageData(0, 0, w, h), d = im.data, o = new Uint8ClampedArray(d);
        const solid = (x, y) => x >= 0 && y >= 0 && x < w && y < h && d[(y * w + x) * 4 + 3] >= 160;
        for (let y = 0; y < h; y++) {
            for (let x = 0; x < w; x++) {
                const i = (y * w + x) * 4;
                if (!solid(x, y)) {
                    if (d[i + 3] >= 90) continue;   // glass and glows stay see-through
                    const n = solid(x, y - 1) ? i - w * 4 : solid(x - 1, y) ? i - 4 : solid(x + 1, y) ? i + 4 : solid(x, y + 1) ? i + w * 4 : -1;
                    if (n < 0) continue;
                    for (let k = 0; k < 3; k++) o[i + k] = d[n + k] + (INK[k] - d[n + k]) * 0.68;
                    o[i + 3] = 255;
                    continue;
                }
                let k = (solid(x, y - 1) ? 0 : 0.16) - (solid(x, y + 1) ? 0 : 0.12) + (solid(x - 1, y) ? 0 : 0.05) - (solid(x + 1, y) ? 0 : 0.09);
                const t = (y - h * 0.5) / (h * 0.5);
                if (t > 0) k -= 0.1 * t * t;
                k += ((nz(x, y) % 9) - 4) * 0.005;
                shadePx(o, i, k);
            }
        }
        g.putImageData(new ImageData(o, w, h), 0, 0);
        return c;
    }
    // the same for what's painted on the walls and floor (shelves, posters, rugs): found by
    // comparing the finished backdrop with the bare room
    function finishBack(Rm) {
        const snap = Rm.shellSnap;
        if (!snap) return;
        const { w, h: H } = Rm, g = Rm.back.getContext('2d');
        const im = g.getImageData(0, 0, w, H), d = im.data, s = snap.data, o = new Uint8ClampedArray(d);
        const fix = new Uint8Array(w * H);
        for (let p = 0; p < w * H; p++) {
            const i = p * 4;
            fix[p] = Math.abs(d[i] - s[i]) + Math.abs(d[i + 1] - s[i + 1]) + Math.abs(d[i + 2] - s[i + 2]) > 14 ? 1 : 0;
        }
        const F = (x, y) => x >= 0 && y >= 0 && x < w && y < H && fix[y * w + x] === 1;
        for (let y = 0; y < H; y++) {
            for (let x = 0; x < w; x++) {
                const p = y * w + x;
                let k = ((nz(x, y) % 7) - 3) * 0.004;
                if (fix[p]) {
                    k += (F(x, y - 1) ? 0 : 0.12) - (F(x, y + 1) ? 0 : 0.1) + (F(x - 1, y) ? 0 : 0.04) - (F(x + 1, y) ? 0 : 0.07);
                } else if (F(x, y - 1) || F(x - 1, y) || F(x + 1, y) || F(x, y + 1)) {
                    k -= 0.4;          // a fine dark line hugging it
                } else if (F(x - 1, y - 2) || F(x - 2, y - 3) || F(x, y - 2) || F(x - 1, y - 3)) {
                    k -= 0.15;         // and its shadow, cast down and to the right
                }
                shadePx(o, p * 4, k);
            }
        }
        g.putImageData(new ImageData(o, w, H), 0, 0);
        Rm.shellSnap = null;
    }
    // soft shadows on the floor under the furniture
    function floorShadows(Rm) {
        const g = Rm.back.getContext('2d');
        for (const sh of Rm.shadows || []) {
            g.save();
            g.translate(sh.x, sh.y);
            g.scale(1, sh.ry / sh.rx);
            const gr = g.createRadialGradient(0, 0, sh.rx * 0.35, 0, 0, sh.rx);
            gr.addColorStop(0, 'rgba(24,16,34,0.22)');
            gr.addColorStop(1, 'rgba(24,16,34,0)');
            g.fillStyle = gr;
            g.fillRect(-sh.rx, -sh.rx, sh.rx * 2, sh.rx * 2);
            g.restore();
        }
    }

    // ---------------------------------------------------------------- furniture you walk around
    // paint(g, w, h) draws with the floor line at y = h; a contact shadow goes under it
    function piece(Rm, x, base, w, h, paint, o = {}) {
        const below = 3;
        const c = SK.makeCanvas(w, h + below), g = c.getContext('2d');
        g.fillStyle = 'rgba(24,16,34,0.24)';
        g.fillRect(1, h - 1, w - 2, 3);
        paint(g, w, h);
        // a soft shadow on the floor around its feet (painted once the room is finished)
        (Rm.shadows || (Rm.shadows = [])).push({ x: x + w / 2, y: base, rx: w * 0.5 + 4, ry: clamp(w * 0.06, 2.5, 6) });
        const it = { x: R(x), y: R(base), c: finish(c), px: 1, oy: below, h, anim: o.anim || null };
        Rm.items.push(it);
        if (o.depth !== 0) Rm.blocks.push({ x0: x + (o.pad ?? 2), x1: x + w - (o.pad ?? 2), y0: base - (o.depth || 10), y1: base });
        return it;
    }
    // something against the back wall that sticks out `depth` px into the room
    const wallBlock = (Rm, x0, x1, depth) => Rm.blocks.push({ x0, x1, y0: Rm.floorTop, y1: Rm.floorTop + depth });
    // o.roam: [across, up/down] how far from where they start they potter about
    function person(Rm, name, x, y, o = {}) {
        const a = SK.makeActor('room', 'biped');
        a.url = SPR(name); a.rx = x; a.ry = y; a.x = x; a.y = y; a.flip = !!o.flip;
        a.blk = { x0: x - 15, x1: x + 15, y0: y - 8, y1: y + 8, person: true };
        if (o.roam) a.wander = { x, y, rx: o.roam[0], ry: o.roam[1], speed: o.speed || 20, look: !!o.flip };
        a.wait = 1 + Rm.r() * 3; a.goal = null; a.moved = 0;
        Rm.people.push(a);
        Rm.blocks.push(a.blk);
        return a;
    }
    function spot(Rm, act, label, x, y, rx = 22, ry = 14, extra = {}) {
        // people take up room, so you can talk to them from a step away
        if (extra.person) { rx = Math.max(rx, 32); ry = Math.max(ry, 20); }
        Rm.spots.push(Object.assign({ act, label, x, y, rx, ry }, extra));
    }
    const lamp = (Rm, x, y, r, col = '#ffd890', always = 0) => Rm.lamps.push({ x, y, r, col, always });

    // ================================================================ POKE MART
    function gondola(g, x, top, w, h, r, kind, title, hc) {
        const base = top + h;
        box(g, x, top, w, h, '#cdd5de');
        for (let yy = top + 13; yy < base - 7; yy += 4) for (let xx = x + 4; xx < x + w - 3; xx += 4) box(g, xx, yy, 1, 1, '#b2bcc8');
        box(g, x - 2, top - 2, w + 4, 12, dk(hc, 0.35));
        box(g, x - 1, top - 1, w + 2, 10, hc);
        box(g, x - 1, top - 1, w + 2, 1, lt(hc, 0.35));
        textC(g, title, x + w / 2, top + 1, '#ffffff');
        const n = 4, y0 = top + 11, sh = (base - 7 - y0) / n;
        for (let i = 1; i <= n; i++) {
            const yb = R(y0 + i * sh);
            stock(g, x + 3, x + w - 3, yb - 1, r, kind, i);
            box(g, x + 1, yb - 1, w - 2, 1, '#f0f4f8');
            box(g, x + 1, yb, w - 2, 2, '#98a4b2');
            box(g, x + 1, yb + 2, w - 2, 1, '#f4d23a');
            for (let xx = x + 4 + R(r() * 4); xx < x + w - 6; xx += 10 + R(r() * 5)) { box(g, xx, yb + 2, 4, 2, '#ffffff'); box(g, xx + 1, yb + 3, 2, 1, '#e83a3a'); }
        }
        box(g, x - 2, top + 9, 3, h - 9, '#7a8492');
        box(g, x - 2, top + 9, 1, h - 9, '#a6b0be');
        box(g, x + w - 1, top + 9, 3, h - 9, '#66707e');
        box(g, x - 2, base - 6, w + 4, 6, '#566070');
        box(g, x - 2, base - 6, w + 4, 1, '#8a94a2');
    }
    function stock(g, x0, x1, yb, r, kind, row) {
        let x = x0;
        while (x < x1 - 3) {
            const facings = 2 + R(r() * 3);
            let draw, step;
            if (kind === 'meds') {
                const c = pick(r, ['#9a5ad8', '#9a5ad8', '#f09a30', '#e04a8a', '#3ab868', '#f4d23a', 'box']);
                if (c === 'box') { const bc = pick(r, ['#f4f4f8', '#e8f0ff', '#fff0e0']); draw = xx => carton(g, xx, yb, 6, 6 + (row % 2), bc, '#e8484a'); step = 7; }
                else if (c === '#3ab868' || c === '#f4d23a') { draw = xx => potion(g, xx, yb, c, 5); step = 5; }
                else { draw = xx => potion(g, xx, yb, c, 7); step = 5; }
            } else if (kind === 'balls') {
                const t = row === 4 ? 'case' : pick(r, ['poke', 'poke', 'great', 'ultra', 'case']);
                if (t === 'case') { draw = xx => { carton(g, xx, yb, 9, 7, '#f4f4f8'); ball(g, xx + 4, yb - 4, 2, pick(r, ['#e8383a', '#3a7ae8'])); }; step = 10; }
                else if (t === 'great') draw = xx => { ball(g, xx + 3, yb - 3, 3, '#3a7ae8'); box(g, xx + 1, yb - 5, 1, 1, '#e8383a'); box(g, xx + 4, yb - 5, 1, 1, '#e8383a'); };
                else if (t === 'ultra') draw = xx => { ball(g, xx + 3, yb - 3, 3, '#2e2e38'); box(g, xx + 1, yb - 5, 4, 1, '#f4d23a'); };
                else draw = xx => ball(g, xx + 3, yb - 3, 3);
                step = step || 7;
            } else if (kind === 'food') {
                const t = row === 4 ? 'sack' : pick(r, ['box', 'box', 'can', 'jar']);
                if (t === 'sack') { const c = pick(r, ['#c89a5a', '#e8c87a', '#a87a4a']); draw = xx => { box(g, xx, yb - 9, 11, 9, c); box(g, xx + 1, yb - 10, 9, 1, dk(c, 0.2)); box(g, xx + 2, yb - 6, 7, 3, '#ffffff'); box(g, xx + 3, yb - 5, 5, 1, '#e8484a'); }; step = 12; }
                else if (t === 'box') { const c = pick(r, ['#e8484a', '#3a8ae8', '#f4c23a', '#5ab85a', '#f08a3a']); const hh = 8 + R(r() * 3); draw = xx => carton(g, xx, yb, 6, hh, c, '#ffffff'); step = 7; }
                else if (t === 'can') { const c = pick(r, ['#e8484a', '#5ab85a', '#3a6ab8']); draw = xx => can(g, xx, yb, c); step = 4; }
                else { const c = pick(r, ['#c83a6a', '#e86a3a', '#8a3ab8']); draw = xx => jar(g, xx, yb, c); step = 5; }
            } else {   // discs and small boxes behind the counter
                const c = pick(r, ['#e8484a', '#3a8ae8', '#f4c23a', '#5ab85a', '#a85ad8', '#888898']);
                draw = xx => { box(g, xx, yb - 7, 5, 7, c); box(g, xx, yb - 7, 5, 1, lt(c, 0.3)); g.fillStyle = '#e8eef4'; circle(g, xx + 2.5, yb - 3.5, 1.6); };
                step = 6;
            }
            for (let k = 0; k < facings && x < x1 - step + 1; k++) { draw(x); x += step; }
            x += 1;
        }
    }
    function cooler(g, x, top, w, h) {
        const base = top + h;
        box(g, x - 3, top - 3, w + 6, h + 3, '#46505e');
        box(g, x - 3, top - 3, w + 6, 1, '#7a8594');
        box(g, x - 1, top - 1, w + 2, 11, '#2a62b8');
        box(g, x - 1, top - 1, w + 2, 1, '#5a92e8');
        textC(g, 'COLD DRINKS', x + w / 2, top + 2, '#ffffff');
        const nd = 3, dw = w / nd, dy = top + 12, dh = h - 19;
        const cols = ['#4ab0f0', '#e84848', '#f4e04a', '#ff9a3a', '#7ad870', '#f0f0f4'];
        for (let i = 0; i < nd; i++) {
            const dx = R(x + i * dw) + 1, dW = R(dw) - 2;
            for (let yy = 0; yy < dh; yy++) box(g, dx, dy + yy, dW, 1, mixh('#f4fbff', '#b8d8ee', yy / dh));
            for (let s = 1; s <= 4; s++) {
                const sy = R(dy + s * dh / 4) - 1;
                const c1 = cols[(i * 2 + s) % cols.length], c2 = cols[(i * 2 + s + 2) % cols.length];
                for (let bx = dx + 2, k = 0; bx < dx + dW - 2; bx += 3, k++) drink(g, bx, sy, k < 3 ? c1 : c2);
                box(g, dx, sy, dW, 1, '#8aa0b4');
            }
            box(g, dx - 1, dy - 1, dW + 2, 1, '#3a4250'); box(g, dx - 1, dy + dh, dW + 2, 1, '#3a4250');
            box(g, dx - 1, dy - 1, 1, dh + 2, '#3a4250'); box(g, dx + dW, dy - 1, 1, dh + 2, '#3a4250');
            box(g, i === 0 ? dx + dW - 3 : dx + 2, dy + R(dh * 0.35), 1, 10, '#e8eef4');
            g.fillStyle = 'rgba(255,255,255,0.35)';
            for (let k = 0; k < 10; k++) g.fillRect(dx + 3 + k, dy + dh - 6 - k * 2, 1, 2);
        }
        box(g, x - 3, base - 6, w + 6, 6, '#353d4a');
        for (let xx = x; xx < x + w; xx += 3) box(g, xx, base - 4, 2, 1, '#22282f');
    }
    function buildMart(H, opts) {
        const Rm = makeRoom('mart', 460, H, opts), g = Rm.g, r = Rm.r, { w, floorTop: FT, SW, CB } = Rm;
        Rm.lit = true;
        shell(Rm, {
            wall: '#eef3f8', trim: '#ffffff', ceil: '#d4dde8', base: '#3a5a8a', front: '#c8d2de', mat: '#2a5aa8',
            wain: '#3a78c8', wainH: 18, rail: '#ffffff',
            wallArt(g, x0, y0, x1, y1) {
                for (let x = x0 + 12; x < x1; x += 24) box(g, x, y0 + 5, 1, y1 - y0, '#dfe7f0');
                box(g, x0, y0 + 30, x1 - x0, 1, '#dfe7f0');
            },
            wainArt(g, x0, y0, x1, y1) {
                box(g, x0, y0 + 5, x1 - x0, 3, '#ffffff');
                box(g, x0, y0 + 8, x1 - x0, 1, '#2a62b0');
            },
            ceilArt(g, Rm) {
                for (let x = 50; x < Rm.w - 50; x += 76) { box(g, x, 2, 40, 4, '#ffffff'); box(g, x, 5, 40, 1, '#c8d0dc'); glow(g, x + 20, 5, 30, '#f4f8ff', 0.25); }
            },
            floor: {
                rowH: 9, cols: 14, cell(rr, c, lx, ly) {
                    if (lx < 1 || ly === 0) return '#b8c4d2';
                    return (rr + c) % 2 ? '#e8eef4' : '#c4d4e6';
                }
            },
            shine: [0.2, 0.45, 0.7]
        });
        // the shop sign
        const sx = 250, sy = CB + 8;
        box(g, sx - 36, sy - 1, 72, 15, '#1e4a94');
        box(g, sx - 35, sy, 70, 13, '#2a62c0');
        box(g, sx - 35, sy, 70, 1, '#5a92e8');
        textC(g, 'POKE MART', sx + 3, sy + 4, '#ffffff');
        ball(g, sx - 28, sy + 6, 4);
        g.fillStyle = 'rgba(255,255,255,0.12)'; g.fillRect(sx - 35, sy + 1, 70, 5);
        // behind the counter: a wall rack of discs and boxes, a sale poster and a clock
        const rackX = 40, rackY = FT - 66;
        box(g, rackX - 2, rackY - 2, 84, 40, '#7a5a3a');
        box(g, rackX, rackY, 80, 36, '#e8dcc8');
        for (let i = 1; i <= 3; i++) {
            const yb = rackY + i * 12;
            stock(g, rackX + 2, rackX + 78, yb - 1, r, 'disc', i);
            box(g, rackX, yb - 1, 80, 2, '#8a6a4a');
        }
        box(g, 126, FT - 64, 22, 28, '#f4d23a');
        box(g, 127, FT - 63, 20, 26, '#e8484a');
        textC(g, 'SALE', 137, FT - 60, '#ffffff');
        textC(g, '20%', 137, FT - 52, '#ffe070');
        ball(g, 137, FT - 42, 3);
        clock(g, 137, CB + 17, 6, '#3a5a8a');
        Rm.anims.push((g, S, cam) => clockHands(g, 137 - cam, CB + 17, 6));
        // three aisles of shelves along the back wall, and the drinks cooler
        gondola(g, 160, FT - 70, 58, 82, r, 'meds', 'MEDICINE', '#e8484a');
        gondola(g, 224, FT - 70, 58, 82, r, 'balls', 'BALLS', '#e8484a');
        gondola(g, 288, FT - 70, 58, 82, r, 'food', 'FOOD', '#e8484a');
        cooler(g, 356, FT - 68, 70, 80);
        wallBlock(Rm, 156, 430, 16);
        Rm.anims.push((g, S, cam) => {
            const k = 0.05 + 0.03 * Math.sin(S.t * 1.7) + (Math.sin(S.t * 13) > 0.97 ? 0.05 : 0);
            g.save(); g.globalCompositeOperation = 'lighter';
            g.fillStyle = `rgba(200,235,255,${k.toFixed(3)})`;
            g.fillRect(356 - cam, FT - 56, 70, 61);
            g.restore();
        });
        // checkout counter with the clerk behind it
        person(Rm, 'clerk-boss', 86, FT + 34, { roam: [18, 0], speed: 14 });
        piece(Rm, 34, FT + 64, 104, 60, (g, w, h) => {
            const ft = h - 30, tt = ft - 11;
            box(g, 0, tt, w, 11, '#e2e6ec'); box(g, 0, tt, w, 1, '#ffffff');
            box(g, 4, tt + 2, 50, 6, '#2a2e36'); box(g, 4, tt + 2, 50, 1, '#4a525e');
            for (let k = 4; k < 54; k += 4) box(g, k, tt + 3, 1, 5, '#3c424c');
            carton(g, 10, tt + 7, 6, 5, '#f4b23a', '#ffffff'); potion(g, 22, tt + 7, '#9a5ad8'); ball(g, 36, tt + 5, 2); can(g, 44, tt + 7, '#e84848');
            box(g, 0, ft - 1, w, 2, '#b4bcc8');
            box(g, 0, ft + 1, w, 29, '#3a78c8'); box(g, 0, ft + 1, w, 1, '#6aa0e0');
            box(g, 0, ft + 9, w, 3, '#ffffff'); box(g, 0, ft + 12, w, 1, '#2a62b0');
            for (let xx = 26; xx < w; xx += 26) box(g, xx, ft + 13, 1, 14, '#2e66b0');
            ball(g, w - 14, ft + 20, 5);
            textC(g, 'OPEN', 13, ft + 17, '#ffffff');
            box(g, 0, h - 3, w, 3, '#24457a');
            // the register
            const rx = w - 34;
            box(g, rx, tt - 12, 26, 16, '#cfd4dc'); box(g, rx, tt - 12, 26, 1, '#ffffff'); box(g, rx + 25, tt - 12, 1, 16, '#9aa0aa');
            box(g, rx + 2, tt - 10, 22, 6, '#1a2a22');
            for (let ky = 0; ky < 2; ky++) for (let kx = 0; kx < 5; kx++) box(g, rx + 3 + kx * 4, tt - 2 + ky * 2, 3, 1, kx === 4 ? '#e8484a' : '#7a808a');
            box(g, rx - 1, tt + 4, 28, 4, '#b8bec8');
            // a candy rack at the front
            box(g, 58, ft - 8, 10, 8, '#c8cdd4');
            for (let k = 0; k < 3; k++) box(g, 59 + k * 3, ft - 7, 2, 6, ['#ff6a9a', '#ffd04a', '#6ad0ff'][k]);
        }, {
            depth: 24, anim(g, S, x, y, Rm) {
                const ft = 30, tt = ft - 11, rx = x + 104 - 34;
                const shop = S.t - (Rm.fx.shop ?? -99);
                const blink = Math.sin(S.t * 3) > 0;
                g.fillStyle = '#7af0a0';
                if (shop < 2.5) { text(g, 'THANKS', rx + 3, y + tt - 9, '#7af0a0'); box(g, rx - 1, y + tt + 4, 28, 6, '#a8aeb8'); box(g, rx + 3, y + tt + 8, 20, 2, '#6a8a5a'); }
                else text(g, blink ? 'HELLO' : 'HELLO', rx + 3, y + tt - 9, blink ? '#7af0a0' : '#4ac078');
            }
        });
        // an island of shelves in the middle, and a bin of Poke Balls on sale
        piece(Rm, 250, FT + 86, 132, 48, (g, w, h) => {
            const top = h - 34;
            box(g, 0, top, 104, 6, '#d8dee6'); box(g, 0, top, 104, 1, '#ffffff');
            for (let xx = 4; xx < 100; xx += 12) carton(g, xx, top + 4, 9, 9 + (xx % 3), pick(r, ['#e8484a', '#3a8ae8', '#f4c23a', '#5ab85a']), '#ffffff');
            box(g, 0, top + 6, 104, 28, '#cdd5de');
            for (let s = 0; s < 2; s++) {
                const yb = top + 6 + 12 * (s + 1);
                stock(g, 3, 100, yb - 1, r, s ? 'food' : 'meds', s + 2);
                box(g, 1, yb - 1, 102, 2, '#98a4b2'); box(g, 1, yb + 1, 102, 1, '#f4d23a');
            }
            box(g, 0, h - 4, 104, 4, '#566070');
            box(g, 0, top + 6, 2, 28, '#7a8492'); box(g, 102, top + 6, 2, 28, '#66707e');
            // wire bin
            const bx = 108, bt = h - 20;
            box(g, bx, bt, 22, 18, '#8a94a2');
            for (let k = 0; k < 4; k++) for (let j = 0; j < 5; j++) ball(g, bx + 3 + j * 4 + (k % 2) * 2, bt + 2 - k * 1.5 + (j % 2), 2, k % 2 ? '#3a7ae8' : '#e8383a');
            for (let xx = bx; xx < bx + 22; xx += 3) box(g, xx, bt + 4, 1, 14, '#b4bcc8');
            box(g, bx, bt + 4, 22, 1, '#c8d0da'); box(g, bx, bt + 11, 22, 1, '#b4bcc8');
            box(g, bx + 10, bt - 22, 1, 20, '#5a6472');
            box(g, bx + 2, bt - 30, 18, 10, '#f4d23a'); textC(g, 'SALE', bx + 11, bt - 28, '#c8282a');
        }, { depth: 18 });
        piece(Rm, 178, H - 14, 20, 16, (g, w, h) => {
            for (let k = 0; k < 4; k++) {
                const y = h - 6 - k * 3;
                box(g, 1, y, 18, 6, k % 2 ? '#e8484a' : '#d83a3a'); box(g, 1, y, 18, 1, '#ff7a7a');
                for (let xx = 3; xx < 18; xx += 3) box(g, xx, y + 2, 1, 3, '#b02a2a');
            }
            box(g, 4, h - 18, 1, 4, '#5a5a6a'); box(g, 15, h - 18, 1, 4, '#5a5a6a'); box(g, 4, h - 18, 12, 1, '#5a5a6a');
        }, { depth: 8 });
        piece(Rm, 420, FT + 26, 18, 34, (g, w, h) => plant(g, 9, h, 28, r));
        piece(Rm, 22, H - 30, 18, 34, (g, w, h) => plant(g, 9, h, 26, r, '#3a78c8'));
        // a shopper browsing the shelves
        const shopper = person(Rm, opts.shopper || pick(r, ['lass', 'youngster', 'pokefanf', 'picnicker']), 300, FT + 40, { flip: true, roam: [34, 6] });
        // bunting strung across the ceiling over the aisles
        Rm.hang.push((g, S, cam) => {
            const cols = ['#e8484a', '#f4d23a', '#3a8ae8', '#5ab85a'], x0 = 296, x1 = w - SW - 4;
            for (let x = x0; x < x1; x += 8) {
                const sag = Math.sin(Math.PI * ((x - x0) % 92) / 92) * 5;
                const sx = R(x - cam), y = R(CB + 4 + sag);
                if (sx < -8 || sx > S.VW + 8) continue;
                box(g, sx, y, 8, 1, '#5a5a6a');
                const c = cols[(x / 8 | 0) % 4];
                for (let k = 0; k < 4; k++) box(g, sx + 1 + k, y + 1 + k, 6 - k * 2, 1, c);
            }
        });
        for (let x = 70; x < w - 50; x += 76) lamp(Rm, x, FT + 40, 60, '#f4f8ff', 1);
        spot(Rm, 'shop', 'SHOP', 86, FT + 76, 46, 14);
        spot(Rm, 'shelf', 'BROWSE SHELVES', 252, FT + 22, 92, 10);
        spot(Rm, 'cooler', 'OPEN COOLER', 391, FT + 22, 34, 10);
        spot(Rm, 'chat', 'TALK', 300, FT + 40, 22, 14, { who: '@Shopper', person: shopper });
        return Rm;
    }

    // ================================================================ POKEMON CENTER
    function buildCenter(H, opts) {
        const Rm = makeRoom('center', 480, H, opts), g = Rm.g, r = Rm.r, { w, floorTop: FT, SW, CB } = Rm;
        const cx = R(w / 2);
        Rm.lit = true;
        shell(Rm, {
            wall: '#fbf1e2', trim: '#ffffff', ceil: '#efe2d0', base: '#c84a5a', front: '#e8d4c4', mat: '#d84a5a',
            wain: '#ef8a8a', wainH: 26, rail: '#ffffff',
            wallArt(g, x0, y0, x1, y1) {
                for (let y = y0 + 8; y < y1 - 26; y += 10) for (let x = x0 + ((y / 10) % 2 ? 5 : 10); x < x1; x += 10) box(g, x, y, 1, 1, '#f0dcc4');
            },
            wainArt(g, x0, y0, x1, y1) {
                for (let x = x0 + 8; x < x1 - 8; x += 22) { box(g, x, y0 + 5, 16, y1 - y0 - 11, '#f49c9c'); box(g, x, y0 + 5, 16, 1, '#d87070'); box(g, x, y1 - 7, 16, 1, '#ffb8b8'); }
            },
            ceilArt(g, Rm) {
                for (let x = 60; x < Rm.w - 50; x += 90) { g.fillStyle = '#ffffff'; ellipse(g, x, 4, 14, 3); glow(g, x, 5, 26, '#fff4e0', 0.25); }
            },
            floor: {
                rowH: 12, cols: 12, cell(rr, c, lx, ly, cw) {
                    if (c === 5 || c === 6) {   // a pink runner from the door to the counter
                        if (lx < 1 || ly === 0) return '#d0707a';
                        return (rr + c) % 2 ? '#f0a0a4' : '#e8908e';
                    }
                    if (lx < 1 || ly === 0) return '#dcc8b2';
                    return (rr + c) % 2 ? '#f6ebdc' : '#efdfcc';
                }
            },
            shine: [0.25, 0.5, 0.75]
        });
        // the emblem and the name over the counter
        g.fillStyle = '#c84a5a'; circle(g, cx, CB + 20, 13);
        g.fillStyle = '#ffffff'; circle(g, cx, CB + 20, 11);
        g.fillStyle = '#e8485a'; circle(g, cx - 3, CB + 18, 4); circle(g, cx + 3, CB + 18, 4);
        poly(g, [[cx - 7, CB + 19], [cx + 7, CB + 19], [cx, CB + 27]], '#e8485a');
        box(g, cx - 4, CB + 16, 2, 2, '#ff9aa4');
        box(g, cx - 34, CB + 36, 68, 11, '#c84a5a');
        box(g, cx - 33, CB + 37, 66, 9, '#e8606e');
        textC(g, 'POKEMON CENTER', cx, CB + 39, '#ffffff');
        // the healing machine on the wall beside the nurse
        const MX = cx + 30, MY = FT - 62;
        box(g, MX - 1, MY - 1, 46, 52, '#a8a0b0');
        box(g, MX, MY, 44, 50, '#f2eef6');
        box(g, MX, MY, 44, 1, '#ffffff');
        box(g, MX + 43, MY, 1, 50, '#c8c0d0');
        box(g, MX + 4, MY + 4, 36, 12, '#1a2830');
        box(g, MX + 4, MY + 20, 36, 22, '#d8d0e0');
        for (let i = 0; i < 6; i++) {
            const sx2 = MX + 10 + (i % 3) * 12, sy2 = MY + 26 + Math.floor(i / 3) * 10;
            g.fillStyle = '#8a8296'; circle(g, sx2, sy2, 4);
            g.fillStyle = '#5a5266'; circle(g, sx2, sy2 + 0.5, 3);
        }
        box(g, MX + 4, MY + 44, 36, 3, '#e8606e');
        box(g, MX + 44, MY + 10, 6, 3, '#c8c0d0'); box(g, MX + 48, MY + 12, 2, 30, '#c8c0d0');
        Rm.heal = { x: MX, y: MY };
        Rm.anims.push((g, S, cam) => {
            const x = MX - cam, y = MY;
            // heartbeat line across the screen
            const ht = S.t - (Rm.fx.heal ?? -99), healing = ht < 3.2;
            const col = healing ? '#ff8aa0' : '#5af0a0';
            for (let i = 0; i < 34; i++) {
                const ph = (i / 34 + S.t * (healing ? 0.9 : 0.45)) % 1;
                const blip = ph > 0.45 && ph < 0.55 ? Math.sin((ph - 0.45) * 10 * TAU) * 4 : 0;
                box(g, x + 5 + i, y + 10 - R(blip), 1, 1, col);
            }
            if (!healing) { if (Math.sin(S.t * 2) > 0) box(g, x + 36, y + 6, 2, 2, '#5af0a0'); return; }
            const n = Math.max(1, Math.min(6, Rm.fx.team || 1));
            for (let i = 0; i < n; i++) {
                if (ht < 0.3 + i * 0.28) break;
                const sx2 = x + 10 + (i % 3) * 12, sy2 = y + 26 + Math.floor(i / 3) * 10;
                ball(g, sx2, sy2, 3);
                if (ht > 0.3 + n * 0.28 + 0.2) {
                    const p = (Math.sin((ht - 0.3 - n * 0.28) * 14 + i) + 1) / 2;
                    glow(g, sx2, sy2, 8, '#ffe8f0', 0.3 + p * 0.5);
                }
            }
            if (ht > 2.6) glow(g, x + 22, y + 30, 40, '#fff0f4', (3.2 - ht) * 0.9);
        });
        // reception counter with the nurse
        person(Rm, 'nurse', cx, FT + 36, { roam: [22, 0], speed: 14 });
        piece(Rm, cx - 76, FT + 62, 152, 54, (g, w, h) => {
            const ft = h - 28, tt = ft - 12;
            box(g, 2, tt, w - 4, 12, '#fbf6f0'); box(g, 2, tt, w - 4, 1, '#ffffff');
            box(g, 0, tt + 2, 2, 10, '#efe4da'); box(g, w - 2, tt + 2, 2, 10, '#e4d8ce');
            box(g, 0, ft - 1, w, 2, '#e8a0a8');
            box(g, 0, ft + 1, w, 27, '#ffffff');
            box(g, 0, ft + 8, w, 20, '#ef7a82'); box(g, 0, ft + 8, w, 1, '#c84a5a');
            for (let xx = 12; xx < w - 8; xx += 24) { box(g, xx, ft + 12, 18, 12, '#f4949a'); box(g, xx, ft + 12, 18, 1, '#d86a72'); }
            g.fillStyle = '#ffffff'; circle(g, w / 2, ft + 18, 7);
            g.fillStyle = '#e8485a'; circle(g, w / 2 - 2, ft + 17, 2.5); circle(g, w / 2 + 2, ft + 17, 2.5);
            poly(g, [[w / 2 - 4.5, ft + 18], [w / 2 + 4.5, ft + 18], [w / 2, ft + 23]], '#e8485a');
            box(g, 0, h - 3, w, 3, '#b8404c');
            box(g, 0, ft + 1, 1, 27, '#f0e4e4'); box(g, w - 1, ft + 1, 1, 27, '#d8c0c0');
            // a bell, flowers and a monitor (from the back)
            g.fillStyle = '#c8ccd4'; ellipse(g, 30, tt + 5, 4, 3); box(g, 26, tt + 6, 9, 2, '#9aa0aa'); box(g, 30, tt + 1, 1, 1, '#ffffff');
            box(g, 46, tt - 2, 5, 8, '#a8d8f0'); box(g, 46, tt - 2, 1, 8, '#e0f4ff');
            for (const [dx, dy, c] of [[-1, -6, '#ff7a9a'], [2, -8, '#ffd04a'], [5, -6, '#ff7a9a'], [1, -4, '#5ab85a'], [4, -4, '#5ab85a']]) box(g, 46 + dx, tt + dy, 2, 2, c);
            box(g, w - 44, tt - 10, 22, 15, '#3a3e48'); box(g, w - 44, tt - 10, 22, 1, '#5a5e68'); box(g, w - 36, tt + 5, 6, 3, '#3a3e48');
            box(g, w - 18, tt + 3, 10, 7, '#f4f4f8'); box(g, w - 17, tt + 4, 8, 1, '#c8c8d0'); box(g, w - 17, tt + 6, 6, 1, '#c8c8d0');
        }, { depth: 26 });
        // the waiting area: a sofa, a low table and the notice board
        piece(Rm, 34, FT + 24, 74, 40, (g, w, h) => {
            sofa(g, w, h, '#3a9a9a', { n: 3, pillows: [[12, '#f4d23a', 'stripe']], feet: '#5a4a3a' });
        }, { depth: 16 });
        piece(Rm, 50, FT + 56, 44, 18, (g, w, h) => {
            slab(g, 0, h - 14, w, 5, 6, '#c8946a', '#a87450');
            box(g, 2, h - 3, 2, 3, '#7a5236'); box(g, w - 4, h - 3, 2, 3, '#7a5236');
            box(g, 6, h - 13, 10, 4, '#3a8ae8'); box(g, 9, h - 14, 9, 4, '#e8484a'); box(g, 24, h - 13, 8, 4, '#f4f4f8'); box(g, 25, h - 12, 6, 1, '#888898');
            box(g, 34, h - 16, 4, 5, '#ffffff'); box(g, 38, h - 15, 1, 2, '#ffffff'); box(g, 35, h - 15, 2, 1, '#8a5a3a');
        }, { depth: 8 });
        const BX = 116, BY = FT - 70;
        box(g, BX - 2, BY - 2, 50, 38, '#8a5a34'); box(g, BX, BY, 46, 34, '#c89a62');
        for (let k = 0; k < 40; k++) box(g, BX + R(r() * 45), BY + R(r() * 33), 1, 1, '#b48650');
        for (const [px, py, pw, ph, c] of [[3, 3, 12, 14, '#ffffff'], [17, 2, 12, 9, '#fff4a0'], [31, 4, 12, 12, '#a8e0ff'], [17, 14, 11, 16, '#ffffff'], [3, 20, 12, 10, '#ffc8d8'], [31, 19, 12, 11, '#ffffff']]) {
            box(g, BX + px + 1, BY + py + 1, pw, ph, 'rgba(0,0,0,0.2)');
            box(g, BX + px, BY + py, pw, ph, c);
            for (let ly = 3; ly < ph - 1; ly += 2) box(g, BX + px + 2, BY + py + ly, pw - 4 - (ly % 4), 1, '#9a9aa8');
            box(g, BX + px + R(pw / 2), BY + py, 1, 1, pick(r, ['#e8484a', '#3a8ae8', '#5ab85a']));
        }
        ball(g, BX + 23, BY + 22, 3);
        // the PC in the corner, and a vending machine
        piece(Rm, 360, FT + 26, 64, 50, (g, w, h) => {
            slab(g, 0, h - 30, w, 24, 6, '#e8e4ec', '#c8c0d0');
            box(g, 4, h - 19, 24, 5, '#b8b0c0'); box(g, 4, h - 12, 24, 5, '#b8b0c0'); box(g, 14, h - 17, 4, 1, '#888098'); box(g, 14, h - 10, 4, 1, '#888098');
            box(g, w - 4, h - 6, 2, 6, '#9a92a8'); box(g, 2, h - 6, 2, 6, '#9a92a8');
            box(g, 10, h - 50, 30, 20, '#d8d4dc'); box(g, 12, h - 48, 26, 15, '#102030');
            box(g, 22, h - 30, 6, 2, '#a8a0b0'); box(g, 16, h - 29, 18, 1, '#a8a0b0');
            box(g, 12, h - 27, 24, 3, '#f4f4f8'); for (let k = 0; k < 6; k++) box(g, 13 + k * 4, h - 26, 2, 1, '#a8a8b0');
            box(g, 46, h - 46, 12, 18, '#d8d4dc'); box(g, 48, h - 43, 8, 1, '#888098'); box(g, 48, h - 40, 8, 1, '#888098'); box(g, 52, h - 34, 2, 2, '#5af0a0');
        }, {
            depth: 16, anim(g, S, x, y, Rm) {
                const sx = x + 12, sy = y + 50 - 48;
                const boot = S.t - (Rm.fx.pc ?? -99);
                if (boot < 1.2) { box(g, sx, sy, 26, 15, `rgba(180,230,255,${(1.2 - boot).toFixed(2)})`); }
                for (let i = 0; i < 5; i++) {
                    const ln = (Math.floor(S.t * 1.5) + i) % 7;
                    box(g, sx + 2, sy + 2 + i * 3, 6 + (ln * 5) % 16, 1, i === 0 ? '#ffffff' : '#5ac8f0');
                }
                if (Math.sin(S.t * 5) > 0) box(g, sx + 22, sy + 12, 2, 1, '#ffffff');
                glow(g, sx + 13, sy + 8, 16, '#5ac8f0', 0.12);
            }
        });
        const VX = 430;
        box(g, VX - 1, FT - 64, 28, 76, '#7a1a22');
        box(g, VX, FT - 63, 26, 74, '#d83a3a');
        box(g, VX, FT - 63, 26, 1, '#ff7a7a');
        box(g, VX + 2, FT - 59, 16, 46, '#e8f4ff');
        for (let s = 0; s < 4; s++) for (let k = 0; k < 4; k++) drink(g, VX + 3 + k * 4, FT - 50 + s * 11, ['#4ab0f0', '#e84848', '#f4e04a', '#7ad870'][(s + k) % 4]);
        for (let s = 1; s < 4; s++) box(g, VX + 2, FT - 59 + s * 11 + 1, 16, 1, '#9ab0c4');
        for (let k = 0; k < 6; k++) box(g, VX + 20, FT - 56 + k * 5, 4, 3, k % 2 ? '#f4f4f8' : '#ffd04a');
        box(g, VX + 4, FT - 8, 18, 6, '#2a1a1e');
        box(g, VX + 20, FT - 26, 3, 6, '#2a2a30');
        wallBlock(Rm, VX - 2, VX + 28, 16);
        Rm.anims.push((g, S, cam) => glow(g, VX + 10 - cam, FT - 36, 22, '#d8f0ff', 0.12 + 0.03 * Math.sin(S.t * 2.1)));
        piece(Rm, cx - 96, FT + 22, 18, 36, (g, w, h) => plant(g, 9, h, 30, r, '#e8e4ec'));
        piece(Rm, cx + 80, FT + 22, 18, 36, (g, w, h) => plant(g, 9, h, 30, r, '#e8e4ec'));
        const visitor = person(Rm, opts.visitor || pick(r, ['acetrainerf', 'youngster', 'picnicker', 'lass']), 128, FT + 66, { roam: [38, 10] });
        for (let x = 60; x < w - 50; x += 90) lamp(Rm, x, FT + 40, 64, '#fff4e0', 1);
        spot(Rm, 'heal', 'TALK TO NURSE', cx, FT + 76, 52, 14);
        spot(Rm, 'pc', 'USE PC', 392, FT + 38, 30, 12);
        spot(Rm, 'board', 'READ NOTICES', 139, FT + 22, 28, 10);
        spot(Rm, 'vend', 'VENDING MACHINE', 443, FT + 24, 18, 10);
        spot(Rm, 'chat', 'TALK', 128, FT + 66, 22, 14, { who: '@Trainer', person: visitor });
        return Rm;
    }

    // ================================================================ THE LAB
    function buildLab(H, opts) {
        const Rm = makeRoom('lab', 480, H, opts), g = Rm.g, r = Rm.r, { w, floorTop: FT, SW, CB } = Rm;
        Rm.lit = true;
        shell(Rm, {
            wall: '#edf1f3', trim: '#ffffff', ceil: '#dfe5ea', base: '#7a8a98', front: '#c8d0d8', mat: '#4a6a8a',
            wain: '#c6d0d8', wainH: 22, rail: '#e8eef2',
            wallArt(g, x0, y0, x1, y1) {
                for (let x = x0 + 26; x < x1; x += 32) box(g, x, y0 + 5, 1, y1 - y0, '#dce2e6');
                box(g, x0, y0 + 34, x1 - x0, 1, '#dce2e6');
            },
            wainArt(g, x0, y0, x1, y1) { for (let x = x0 + 16; x < x1; x += 32) box(g, x, y0 + 2, 1, y1 - y0 - 6, '#b4c0ca'); },
            ceilArt(g, Rm) { for (let x = 40; x < Rm.w - 40; x += 70) { box(g, x, 2, 46, 3, '#ffffff'); glow(g, x + 23, 4, 30, '#eef8ff', 0.25); } },
            floor: {
                rowH: 8, cols: 18, cell(rr, c, lx, ly) {
                    if (lx < 1 || ly === 0) return '#b4c0c8';
                    return (rr * 3 + c) % 5 === 0 ? '#d4dee4' : '#e4eaee';
                }
            },
            shine: [0.3, 0.6]
        });
        // bookshelves, a window and the whiteboard
        bookcase(g, 30, FT - 82, 44, 92, r, '#8a6a4a');
        bookcase(g, 76, FT - 82, 44, 92, r, '#8a6a4a');
        wallBlock(Rm, 28, 122, 14);
        g.fillStyle = '#3a8ad8'; circle(g, 52, FT - 89, 5); box(g, 49, FT - 91, 4, 3, '#5ab85a'); box(g, 50, FT - 84, 5, 2, '#c8a040');
        plant(g, 98, FT - 82, 14, r, '#e8e4ec');
        windowAt(Rm, 136, FT - 74, 44, 34, { view: 'town', frame: '#ffffff' });
        const WB = 196;
        box(g, WB - 2, FT - 76, 84, 50, '#9aa4ae'); box(g, WB, FT - 74, 80, 46, '#fbfdff');
        box(g, WB, FT - 28, 80, 3, '#b8c0c8');
        for (const [mx, c] of [[6, '#e8484a'], [11, '#3a6ab8'], [16, '#2a2a32']]) box(g, WB + mx, FT - 30, 4, 2, c);
        // drawings: a ball, an arrow, a little creature and notes
        g.fillStyle = '#e8484a';
        for (let a = 0; a < TAU; a += 0.15) box(g, WB + 16 + Math.cos(a) * 8, FT - 58 + Math.sin(a) * 8, 1, 1, '#e8484a');
        box(g, WB + 8, FT - 58, 16, 1, '#2a2a32'); box(g, WB + 15, FT - 59, 3, 3, '#2a2a32');
        pline(g, WB + 28, FT - 58, WB + 42, FT - 58, '#3a6ab8'); pline(g, WB + 39, FT - 61, WB + 42, FT - 58, '#3a6ab8'); pline(g, WB + 39, FT - 55, WB + 42, FT - 58, '#3a6ab8');
        for (let a = 0; a < TAU; a += 0.2) box(g, WB + 56 + Math.cos(a) * 9, FT - 56 + Math.sin(a) * 7, 1, 1, '#2a2a32');
        box(g, WB + 52, FT - 58, 1, 1, '#2a2a32'); box(g, WB + 59, FT - 58, 1, 1, '#2a2a32'); box(g, WB + 54, FT - 53, 4, 1, '#2a2a32');
        for (let k = 0; k < 4; k++) box(g, WB + 6, FT - 44 + k * 4, 22 + (k * 13) % 30, 1, '#7a8a9a');
        text(g, 'HP', WB + 60, FT - 42, '#e8484a');
        // the big research machine
        const MX = 288, MT = CB + 12, MB = FT + 12;
        box(g, MX - 2, MT - 2, 110, MB - MT + 2, '#3a4250');
        box(g, MX, MT, 106, MB - MT, '#8a96a6');
        box(g, MX, MT, 106, 2, '#b4c0d0');
        for (const sx of [MX + 6, MX + 56]) {
            box(g, sx - 1, MT + 5, 46, 30, '#2a303a');
            box(g, sx, MT + 6, 44, 28, '#0e1a1e');
        }
        const ledY = MT + 40;
        box(g, MX + 6, ledY, 58, 16, '#5a6676');
        for (let k = 0; k < 3; k++) { g.fillStyle = '#d8dee6'; circle(g, MX + 76 + k * 9, ledY + 8, 3.5); box(g, MX + 76 + k * 9, ledY + 5, 1, 3, '#2a2a32'); }
        const reelY = ledY + 22;
        for (const rx of [MX + 20, MX + 50]) { g.fillStyle = '#2a303a'; circle(g, rx, reelY + 9, 10); }
        box(g, MX + 66, reelY, 34, 22, '#6a7686');
        for (let k = 0; k < 4; k++) box(g, MX + 70, reelY + 4 + k * 4, 26, 1, '#4a5464');
        for (let xx = MX + 4; xx < MX + 102; xx += 4) box(g, xx, MB - 10, 2, 6, '#6a7686');
        box(g, MX, MB - 3, 106, 3, '#3a4250');
        wallBlock(Rm, MX - 4, MX + 108, 18);
        Rm.anims.push((g, S, cam) => {
            const x = MX - cam;
            // a wave on one screen, readouts on the other
            for (let i = 0; i < 42; i++) {
                const v = Math.sin(i * 0.35 + S.t * 4) * 6 + Math.sin(i * 0.9 - S.t * 7) * 3;
                box(g, x + 7 + i, MT + 20 + R(v), 1, 1, '#5af0a0');
            }
            box(g, x + 7, MT + 20, 42, 1, 'rgba(90,240,160,0.25)');
            for (let i = 0; i < 9; i++) {
                const hh = 4 + R((Math.sin(S.t * 3 + i * 1.7) + 1) * 8 + (Math.sin(S.t * 7.3 + i) + 1) * 2);
                box(g, x + 59 + i * 4.6, MT + 32 - hh, 3, hh, i % 3 === 2 ? '#f4c23a' : '#5ac8f0');
            }
            for (let k = 0; k < 18; k++) {
                const on = Math.sin(S.t * (1.3 + (k % 5) * 0.7) + k * 2.1) > 0.2;
                box(g, x + 9 + (k % 9) * 6, ledY + 3 + Math.floor(k / 9) * 6, 3, 3, on ? ['#ff5a4a', '#5af0a0', '#f4c23a'][k % 3] : '#3a4250');
            }
            for (const [i, rx] of [[0, x + 20], [1, x + 50]]) {
                const a = S.t * (i ? 2.2 : 2.6);
                g.fillStyle = '#c8ccd4'; circle(g, rx, reelY + 9, 7);
                g.fillStyle = '#2a303a'; circle(g, rx, reelY + 9, 2);
                for (let k = 0; k < 3; k++) { const aa = a + k * TAU / 3; box(g, rx + Math.cos(aa) * 4.5 - 1, reelY + 9 + Math.sin(aa) * 4.5 - 1, 2, 2, '#6a7080'); }
            }
            glow(g, x + 52, MT + 20, 50, '#5af0c0', 0.08 + 0.03 * Math.sin(S.t * 3));
        });
        // cables across the floor to the desk
        for (let x = MX + 106; x < 420; x++) box(g, x, FT + 14 + R(Math.sin(x * 0.08) * 1.5), 1, 1, '#2a303a');
        // the professor's desk with a computer
        piece(Rm, 404, FT + 30, 58, 50, (g, w, h) => {
            slab(g, 0, h - 28, w, 22, 6, '#c8a070', '#9a7048');
            box(g, w - 22, h - 20, 18, 6, '#86603a'); box(g, w - 22, h - 12, 18, 6, '#86603a'); box(g, w - 14, h - 18, 3, 1, '#e8c860'); box(g, w - 14, h - 10, 3, 1, '#e8c860');
            box(g, 2, h - 6, 3, 6, '#6a4a2a');
            box(g, 6, h - 50, 30, 22, '#d8d4dc'); box(g, 8, h - 48, 26, 17, '#0e1a1e');
            box(g, 18, h - 28, 6, 2, '#a8a0b0'); box(g, 8, h - 25, 26, 3, '#f4f4f8');
            box(g, 40, h - 34, 10, 7, '#f8f4ea'); box(g, 42, h - 33, 6, 1, '#9a9aa8'); box(g, 42, h - 31, 5, 1, '#9a9aa8');
            box(g, 51, h - 33, 4, 5, '#e8484a'); box(g, 55, h - 32, 1, 2, '#e8484a');
        }, {
            depth: 16, anim(g, S, x, y, Rm) {
                const sx = x + 8, sy = y + 2;
                const t = Math.floor(S.t * 2);
                for (let i = 0; i < 5; i++) box(g, sx + 2, sy + 2 + i * 3, 4 + ((t + i * 7) % 18), 1, i === 0 ? '#f4c23a' : '#5af0a0');
                if (Math.sin(S.t * 5) > 0) box(g, sx + 22, sy + 14, 2, 1, '#ffffff');
                glow(g, sx + 13, sy + 8, 14, '#5af0a0', 0.1);
            }
        });
        // the table with the Poke Balls
        piece(Rm, 196, FT + 74, 84, 40, (g, w, h) => {
            slab(g, 0, h - 26, w, 14, 12, '#f2f4f6', '#9aa6b2');
            box(g, 3, h - 12, 3, 12, '#6a7682'); box(g, w - 6, h - 12, 3, 12, '#6a7682');
            box(g, 6, h - 4, w - 12, 2, '#6a7682');
            box(g, 14, h - 25, 56, 9, '#c8d0d8'); box(g, 14, h - 25, 56, 1, '#e8eef2');
            for (let k = 0; k < 3; k++) { g.fillStyle = '#8a94a0'; ellipse(g, 26 + k * 16, h - 20, 5, 2.5); ball(g, 26 + k * 16, h - 23, 4); }
            box(g, w - 12, h - 38, 2, 14, '#5a6472'); box(g, w - 18, h - 40, 10, 4, '#3a4250'); box(g, w - 17, h - 37, 8, 1, '#fff4c0');
        }, { depth: 18, anim(g, S, x, y) { glow(g, x + 84 - 13, y + 7, 18, '#fff4c0', 0.15); } });
        // a bench with a microscope and bubbling flasks
        piece(Rm, 44, FT + 78, 90, 44, (g, w, h) => {
            slab(g, 0, h - 24, w, 18, 6, '#e8eaee', '#5a6878');
            box(g, 4, h - 16, 26, 7, '#6a7888'); box(g, 32, h - 16, 26, 7, '#6a7888'); box(g, 15, h - 13, 4, 1, '#b8c4d0'); box(g, 43, h - 13, 4, 1, '#b8c4d0');
            box(g, 2, h - 6, 3, 6, '#3a4452'); box(g, w - 5, h - 6, 3, 6, '#3a4452');
            // microscope
            box(g, 10, h - 26, 12, 3, '#2a303a'); box(g, 18, h - 40, 3, 14, '#2a303a'); box(g, 11, h - 42, 4, 12, '#3a4250'); box(g, 11, h - 44, 4, 2, '#8a94a0'); box(g, 12, h - 30, 8, 2, '#8a94a0');
            // flasks and a rack of tubes
            for (const [fx, c] of [[34, '#e84848'], [48, '#3a8ae8'], [62, '#5ac878']]) {
                box(g, fx + 2, h - 36, 3, 6, '#d8eef4');
                poly(g, [[fx + 2, h - 30], [fx + 5, h - 30], [fx + 8, h - 24], [fx - 1, h - 24]], '#d8eef4');
                poly(g, [[fx + 1, h - 28], [fx + 6, h - 28], [fx + 8, h - 24], [fx - 1, h - 24]], c);
                box(g, fx + 2, h - 35, 1, 5, 'rgba(255,255,255,0.7)');
            }
            box(g, 74, h - 30, 12, 2, '#8a6a4a'); box(g, 74, h - 26, 12, 1, '#8a6a4a');
            for (let k = 0; k < 4; k++) { box(g, 75 + k * 3, h - 34, 2, 8, '#d8eef4'); box(g, 75 + k * 3, h - 30, 2, 4, ['#f4c23a', '#a85ad8', '#e84848', '#5ac878'][k]); }
        }, {
            depth: 18, anim(g, S, x, y) {
                for (const [k, fx] of [[0, 34], [1, 48], [2, 62]]) for (let b = 0; b < 2; b++) {
                    const ph = (S.t * (0.7 + k * 0.2) + b * 0.5 + k * 0.3) % 1;
                    box(g, x + fx + 2 + ((b + k) % 3), y + 44 - 26 - ph * 14, 1, 1, 'rgba(255,255,255,0.9)');
                }
            }
        });
        piece(Rm, 182, FT + 24, 12, 16, (g, w, h) => {
            box(g, 1, h - 12, 10, 12, '#7a8a98'); box(g, 0, h - 13, 12, 2, '#9aa8b6');
            for (let k = 2; k < 10; k += 3) box(g, k, h - 10, 1, 9, '#6a7888');
            box(g, 3, h - 15, 4, 3, '#f8f4ea'); box(g, 6, h - 14, 3, 2, '#ffffff');
        }, { depth: 8 });
        piece(Rm, 446, FT + 64, 18, 36, (g, w, h) => plant(g, 9, h, 30, r));
        // papers on the floor
        for (const [px, py] of [[150, FT + 96], [330, FT + 70], [166, FT + 104]]) { box(g, px, py, 7, 4, '#f8f4ea'); box(g, px + 1, py + 1, 4, 1, '#9a9aa8'); }
        const oak = person(Rm, 'oak', 320, FT + 50, { roam: [28, 8], speed: 16 });
        const aide = person(Rm, 'scientist', 370, FT + 34, { flip: true, roam: [20, 2], speed: 16 });
        for (let x = 63; x < w - 40; x += 70) lamp(Rm, x, FT + 40, 56, '#eef8ff', 1);
        spot(Rm, 'oak', 'TALK TO PROF', 320, FT + 50, 26, 16, { who: 'OAK', person: oak });
        spot(Rm, 'aide', 'TALK', 370, FT + 34, 22, 12, { who: '@Lab Aide', person: aide });
        spot(Rm, 'balls', 'LOOK AT TABLE', 238, FT + 86, 44, 12);
        spot(Rm, 'books', 'READ BOOKS', 75, FT + 22, 48, 10);
        spot(Rm, 'machine', 'EXAMINE MACHINE', 300, FT + 26, 20, 10);
        spot(Rm, 'computer', 'USE COMPUTER', 433, FT + 42, 30, 12);
        spot(Rm, 'bench', 'LOOK', 89, FT + 90, 46, 12);
        return Rm;
    }

    // ================================================================ HOMES
    // Five kinds of home, one look each; the details shift a little from house to house.
    const THEMES = {
        house: {
            w: 420, view: 'town', residents: [['madame', '@Old Lady'], ['gentleman', '@Gentleman'], ['lady', '@Neighbor'], ['teacher', '@Teacher'], ['pokefanf', '@Pokemon Fan']],
            P: r => {
                const paper = pick(r, [['#f3e6cc', '#e6d2ac'], ['#e8eedc', '#d4dec2'], ['#f2e0e0', '#e4c8c8'], ['#e2ecf2', '#cad8e4']]);
                return {
                    wall: paper[0], trim: '#ffffff', ceil: '#e8dcc6', base: '#7a5232', front: '#a88a6a', mat: '#5a7a3a',
                    wain: '#a8744a', wainH: 24, rail: '#c8945e',
                    wallArt(g, x0, y0, x1, y1) {
                        for (let x = x0 + 3; x < x1; x += 10) box(g, x, y0 + 5, 3, y1 - y0, paper[1]);
                        for (let y = y0 + 12; y < y1 - 26; y += 14) for (let x = x0 + 8 + (y % 28 ? 5 : 0); x < x1; x += 10) { box(g, x, y, 1, 1, '#d8a0a0'); box(g, x - 1, y + 1, 3, 1, '#c8b890'); }
                    },
                    wainArt(g, x0, y0, x1, y1) { for (let x = x0 + 4; x < x1 - 8; x += 18) { box(g, x, y0 + 5, 14, y1 - y0 - 12, '#b4825a'); box(g, x, y0 + 5, 14, 1, '#8a5a34'); box(g, x, y1 - 8, 14, 1, '#c8986a'); } },
                    floor: woodFloor('#c98e52'),
                };
            }
        },
        cabin: {
            w: 400, view: 'trees', residents: [['hiker', '@Hiker'], ['pokemonranger', '@Ranger'], ['birdkeeper', '@Bird Keeper']],
            P: () => logRoom('#9a6a3e', '#7a5230')
        },
        lodge: {
            w: 440, view: 'snow', residents: [['skier', '@Skier'], ['hiker', '@Hiker'], ['acetrainerf', '@Climber']],
            P: () => logRoom('#a8784a', '#8a5a34')
        },
        hut: {
            w: 400, view: 'sea', residents: [['sailor', '@Sailor'], ['beauty', '@Swimmer'], ['fisherman', '@Fisherman']],
            P: () => ({
                wall: '#d8b46a', trim: '#a8843a', ceil: '#b89858', base: '#8a6a3a', front: '#a8885a', mat: '#3a9ab8',
                wallArt(g, x0, y0, x1, y1) {
                    for (let x = x0, i = 0; x < x1; x += 6, i++) {
                        const c = i % 3 === 0 ? '#e0bc72' : i % 3 === 1 ? '#d0aa60' : '#dab468';
                        box(g, x, y0, 5, y1 - y0, c); box(g, x, y0, 1, y1 - y0, lt(c, 0.25)); box(g, x + 4, y0, 1, y1 - y0, dk(c, 0.25)); box(g, x + 5, y0, 1, y1 - y0, '#8a6a32');
                        for (let y = y0 + 6 + (i % 4) * 4; y < y1; y += 16) { box(g, x, y, 5, 1, dk(c, 0.3)); box(g, x, y + 1, 5, 1, lt(c, 0.2)); }
                    }
                    for (const yy of [y0 + 14, R((y0 + y1) / 2)]) { box(g, x0, yy, x1 - x0, 2, '#8a6a3a'); for (let x = x0 + 2; x < x1; x += 6) box(g, x, yy, 2, 2, '#c8a060'); }
                },
                sideArt(g, xb, xf, yb, yf, col) { for (let f = 0.05; f < 1; f += 0.08) pline(g, xb, yb(f), xf, yf(f), dk(col, 0.12)); },
                ceilArt(g, Rm) { for (let x = 0; x < Rm.w; x += 3) box(g, x, 0, 2, Rm.CB, (x / 3) % 2 ? '#a88848' : '#c8a868'); },
                floor: {
                    rowH: 8, cols: 20, cell(rr, c, lx, ly) {
                        const across = (rr + c) % 2;
                        const stripe = across ? ly % 3 === 0 : Math.floor(lx) % 3 === 0;
                        return stripe ? '#b89a5e' : across ? '#dcc488' : '#d2b87a';
                    }
                }
            })
        },
        stilthut: {
            w: 400, view: 'marsh', residents: [['fisherman', '@Fisherman'], ['sailor', '@Old Sailor'], ['hiker', '@Marsh Walker']],
            P: () => ({
                wall: '#8a7a5e', trim: '#6a5a40', ceil: '#6a5a44', base: '#4a3e2c', front: '#6a5a44', mat: '#5a6a3a',
                wallArt(g, x0, y0, x1, y1, Rm) {
                    const r = SK.rng(7);
                    for (let x = x0, i = 0; x < x1; x += 9, i++) {
                        const c = pick(r, ['#8a7a5e', '#7e6e54', '#968668', '#847458']);
                        box(g, x, y0, 8, y1 - y0, c); box(g, x, y0, 1, y1 - y0, lt(c, 0.15)); box(g, x + 8, y0, 1, y1 - y0, '#3a3224');
                        for (let y = y0 + 4; y < y1; y += 3 + R(r() * 8)) box(g, x + 2 + R(r() * 4), y, 1, 2 + R(r() * 4), dk(c, 0.15));
                        box(g, x + 4, y0 + 8, 1, 1, '#3a3a40'); box(g, x + 4, y1 - 10, 1, 1, '#3a3a40');
                    }
                },
                sideArt(g, xb, xf, yb, yf, col) { for (let f = 0.06; f < 1; f += 0.1) pline(g, xb, yb(f), xf, yf(f), dk(col, 0.2)); },
                ceilArt(g, Rm) { for (let x = 30; x < Rm.w; x += 60) pline(g, x, 0, x + (Rm.w / 2 - x) * 0.1, Rm.CB, '#4a3e2c', 3); },
                floor: {
                    rowH: 40, grow: 0.3, cols: 16, stagger: 0.5, cell(rr, c, lx, ly) {
                        if (lx < 1.2) return '#2a2218';
                        if (ly === 0) return '#3a3024';
                        return ['#7a6a4a', '#86765a', '#6e5e42'][(c + rr * 2) % 3];
                    }
                }
            })
        }
    };
    function woodFloor(base) {
        const tones = [base, dk(base, 0.08), lt(base, 0.08), dk(base, 0.14)];
        return {
            rowH: 6, cols: 5, stagger: 0.37, grow: 0.06, cell(rr, c, lx, ly, cw, ch, x, y) {
                if (ly === 0) return dk(base, 0.4);
                if (lx < 1) return dk(base, 0.32);
                const t = tones[(rr * 7 + c * 3) % 4];
                const n = nz(x, rr);
                return n % 41 === 0 ? dk(t, 0.18) : ly === 1 ? lt(t, 0.12) : t;
            }
        };
    }
    function logRoom(log, floor) {
        return {
            wall: log, trim: dk(log, 0.3), ceil: dk(log, 0.35), base: dk(log, 0.45), front: dk(log, 0.2), mat: '#8a3a2a',
            wallArt(g, x0, y0, x1, y1) {
                const r = SK.rng(11);
                for (let y = y0, i = 0; y < y1; y += 9, i++) {
                    const c = i % 2 ? log : mixh(log, '#c8945a', 0.12);
                    box(g, x0, y, x1 - x0, 9, c);
                    box(g, x0, y + 1, x1 - x0, 2, lt(c, 0.18));
                    box(g, x0, y + 7, x1 - x0, 2, dk(c, 0.3));
                    box(g, x0, y + 8, x1 - x0, 1, '#d8c8a0');   // chinking
                    for (let k = 0; k < (x1 - x0) / 30; k++) { const kx = x0 + R(r() * (x1 - x0)); box(g, kx, y + 4, 3, 1, dk(c, 0.25)); box(g, kx + 4, y + 3, 6, 1, dk(c, 0.12)); }
                    // log ends at the corners
                    for (const ex of [x0, x1 - 6]) { box(g, ex, y + 1, 6, 7, lt(c, 0.3)); box(g, ex + 2, y + 3, 2, 3, dk(c, 0.1)); box(g, ex, y + 7, 6, 1, dk(c, 0.3)); }
                }
            },
            sideArt(g, xb, xf, yb, yf, col) { for (let f = 0.06; f < 1; f += 0.075) { pline(g, xb, yb(f), xf, yf(f), dk(col, 0.25)); pline(g, xb, yb(f + 0.012), xf, yf(f + 0.012), lt(col, 0.1)); } },
            ceilArt(g, Rm) {
                for (let u = 0.1; u < 1; u += 0.2) {
                    const xb = lerp(Rm.SW, Rm.w - Rm.SW, u), xf = lerp(0, Rm.w, u);
                    poly(g, [[xf - 4, 0], [xf + 4, 0], [xb + 3, Rm.CB], [xb - 3, Rm.CB]], dk(log, 0.5));
                }
            },
            floor: {
                rowH: 7, cols: 4, stagger: 0.43, grow: 0.06, cell(rr, c, lx, ly, cw, ch, x) {
                    if (ly === 0) return dk(floor, 0.45);
                    if (lx < 1) return dk(floor, 0.35);
                    const t = [floor, dk(floor, 0.1), lt(floor, 0.06)][(rr * 5 + c) % 3];
                    return nz(x, rr) % 37 === 0 ? dk(t, 0.2) : ly === 1 ? lt(t, 0.1) : t;
                }
            }
        };
    }
    // --- pieces for homes
    function fireplace(Rm, x, w, h, stone = '#8a8478', o = {}) {
        const g = Rm.g, FT = Rm.floorTop, top = FT - h + 6, r = Rm.r;
        // chimney breast up to the ceiling
        box(g, x + 8, Rm.CB + 4, w - 16, top - Rm.CB, dk(stone, 0.1));
        for (let y = Rm.CB + 6; y < top; y += 5) for (let xx = x + 9 + ((y / 5) % 2 ? 3 : 0); xx < x + w - 9; xx += 7) box(g, xx, y, 6, 4, mixh(stone, pick(r, ['#9a9488', '#7a7468', '#a49e90']), 0.5));
        // stones
        box(g, x, top, w, h - 2, dk(stone, 0.3));
        for (let y = top + 1; y < FT + 2; y += 5) for (let xx = x + 1 + ((y - top) / 5 % 2 ? 4 : 0); xx < x + w - 1; xx += 8) {
            const c = mixh(stone, pick(r, ['#a49e90', '#7a7468', '#948e80', '#b0a898']), 0.6);
            box(g, xx, y, Math.min(7, x + w - 1 - xx), 4, c); box(g, xx, y, Math.min(7, x + w - 1 - xx), 1, lt(c, 0.2));
        }
        // mantel
        box(g, x - 4, top - 4, w + 8, 5, '#6a4a2a'); box(g, x - 4, top - 4, w + 8, 1, '#9a7048'); box(g, x - 3, top + 1, w + 6, 1, 'rgba(0,0,0,0.3)');
        // the opening
        const ox = x + 10, ow = w - 20, oh = R(h * 0.48), oy = FT + 2 - oh;
        box(g, ox, oy, ow, oh, '#1a1010');
        box(g, ox, oy, ow, 3, '#2a1a14');
        for (let k = 0; k < 3; k++) box(g, ox + 4 + k * 3, FT - 3 - k, ow - 8 - k * 6, 2, ['#5a3a22', '#6a4a2a', '#4a2e1a'][k]);
        box(g, ox - 3, FT, ow + 6, 3, dk(stone, 0.2));
        if (o.trophy) { box(g, x + w / 2 - 6, top - 18, 12, 12, '#c8a040'); box(g, x + w / 2 - 4, top - 16, 8, 8, '#8a3a2a'); ball(g, x + w / 2, top - 12, 3); }
        for (const cx of [x + 2, x + w - 6]) { box(g, cx, top - 9, 3, 5, '#f4ecd8'); }
        Rm.anims.push((g, S, cam) => {
            SK.draw.flame(g, R(ox + ow / 2 - cam), FT - 2, Math.min(16, ow * 0.6), S);
            for (const cx of [x + 3, x + w - 5]) { box(g, cx - cam, top - 12 + (Math.sin(S.t * 9 + cx) > 0 ? 0 : 1), 1, 2, '#ffd060'); glow(g, cx - cam, top - 11, 5, '#ffd060', 0.3); }
        });
        lamp(Rm, ox + ow / 2, FT + 10, 70, '#ffa850', 0.35);
        wallBlock(Rm, x - 2, x + w + 2, 18);
        return { x: ox + ow / 2 };
    }
    function bed(g, x, y, w, h, quilt, wood = '#8a5a34', bunk) {
        // a bed against the wall: headboard, pillow, quilt hanging over the side
        box(g, x, y - h, 5, h, wood); box(g, x, y - h, 5, 1, lt(wood, 0.3));
        box(g, x + w - 4, y - R(h * 0.6), 4, R(h * 0.6), wood);
        box(g, x + 4, y - 14, w - 8, 8, '#f4f0e8');
        box(g, x + 6, y - 19, 14, 6, '#ffffff'); box(g, x + 6, y - 19, 14, 1, '#e8e4dc'); box(g, x + 7, y - 14, 12, 1, '#d8d4cc');
        // a patchwork quilt, stitched, with the sheet folded over at the top
        const QC = [quilt, lt(quilt, 0.2), dk(quilt, 0.1), mixh(quilt, '#f4e8d0', 0.45)], stitch = dk(quilt, 0.25);
        for (let yy = 0; yy < 12; yy++) for (let xx = 0; xx < w - 26; xx++) {
            const cell = (Math.floor(xx / 6) * 3 + Math.floor(yy / 6) * 5 + Math.floor(xx / 12)) % 4;
            const c = xx % 6 === 0 || yy % 6 === 0 ? stitch : (yy === 11 ? dk(QC[cell], 0.15) : QC[cell]);
            box(g, x + 20 + xx, y - 16 + yy, 1, 1, c);
        }
        box(g, x + 20, y - 16, w - 26, 2, '#f4f0e8'); box(g, x + 20, y - 16, w - 26, 1, '#ffffff'); box(g, x + 20, y - 14, w - 26, 1, dk(quilt, 0.2));
        box(g, x + 6, y - 18, 1, 4, '#d8d4cc');
        box(g, x + 4, y - 6, w - 8, 3, dk(wood, 0.2));
        box(g, x + 2, y - 3, 3, 3, dk(wood, 0.3)); box(g, x + w - 5, y - 3, 3, 3, dk(wood, 0.3));
        if (bunk) {
            const uy = y - h + 18;
            box(g, x + 4, uy - 6, w - 8, 4, dk(wood, 0.15));
            box(g, x + 4, uy - 13, w - 8, 7, '#f4f0e8'); box(g, x + 20, uy - 15, w - 26, 9, dk(quilt, 0.15)); box(g, x + 6, uy - 17, 12, 5, '#ffffff');
            for (let k = 0; k < 4; k++) box(g, x + w - 8, uy + k * 8, 4, 1, wood);
            box(g, x + w - 4, y - h, 4, h, wood);
        }
    }
    function buildHome(kind, H, opts) {
        const T = THEMES[kind];
        const Rm = makeRoom(kind, T.w, H, opts), g = Rm.g, r = Rm.r, { w, floorTop: FT, SW, CB } = Rm;
        const P = T.P(r);
        shell(Rm, P);
        const [sprite, who] = opts.resident ? opts.resident : pick(r, T.residents);
        let rx = 0, ry = FT + 56;
        if (kind === 'house') {
            // kitchen: cabinets, sink, stove and the fridge
            const KX = 28;
            box(g, KX, FT - 82, 48, 22, '#e8dcc4'); box(g, KX, FT - 82, 48, 1, '#ffffff');
            for (let k = 0; k < 3; k++) { box(g, KX + 2 + k * 16, FT - 80, 14, 18, '#f4ecd8'); box(g, KX + 2 + k * 16, FT - 80, 14, 1, '#ffffff'); box(g, KX + 8 + k * 16, FT - 66, 3, 1, '#a88a5a'); }
            box(g, KX, FT - 56, 48, 12, '#d8e4ec');
            for (let yy = FT - 56; yy < FT - 44; yy += 4) for (let xx = KX + ((yy / 4) % 2 ? 2 : 0); xx < KX + 48; xx += 4) box(g, xx, yy, 1, 1, '#c0ccd8');
            box(g, KX - 2, FT - 44, 52, 4, '#8a8478'); box(g, KX - 2, FT - 44, 52, 1, '#b8b0a4');
            box(g, KX, FT - 40, 48, 38, '#f4ecd8');
            for (let k = 0; k < 3; k++) { box(g, KX + 2 + k * 16, FT - 37, 14, 32, '#ece0c8'); box(g, KX + 2 + k * 16, FT - 37, 14, 1, '#ffffff'); box(g, KX + (k % 2 ? 4 : 13) + k * 16, FT - 24, 1, 4, '#a88a5a'); }
            box(g, KX + 4, FT - 47, 16, 3, '#c8d0d8'); box(g, KX + 10, FT - 53, 2, 6, '#a8b0b8'); box(g, KX + 10, FT - 53, 5, 2, '#a8b0b8');
            box(g, KX + 28, FT - 46, 18, 2, '#2a2a32'); g.fillStyle = '#3a3a42'; ellipse(g, KX + 32, FT - 46, 3, 1); ellipse(g, KX + 42, FT - 46, 3, 1);
            box(g, KX + 29, FT - 52, 9, 6, '#c8484a'); box(g, KX + 28, FT - 53, 11, 1, '#e8686a'); box(g, KX + 38, FT - 50, 3, 1, '#2a2a32');
            box(g, KX + 2, FT - 58, 24, 1, '#9a9aa4'); box(g, KX + 2, FT - 58, 24, 1, '#b8b8c4');
            box(g, KX + 5, FT - 57, 1, 6, '#8a8a94'); g.fillStyle = '#9a9aa4'; ellipse(g, KX + 5, FT - 50, 2, 1.2);         // ladle
            box(g, KX + 11, FT - 57, 1, 5, '#6a4a2a'); box(g, KX + 10, FT - 52, 3, 3, '#3a3a42');                          // spatula
            box(g, KX + 18, FT - 57, 1, 3, '#6a6a74'); g.fillStyle = '#4a4a52'; circle(g, KX + 18, FT - 51, 3.2); g.fillStyle = '#6a6a74'; circle(g, KX + 18, FT - 51, 2); // pan
            box(g, KX + 23, FT - 57, 1, 4, '#8a8a94'); box(g, KX + 22, FT - 53, 3, 4, '#c8c8d0');                          // whisk
            Rm.anims.push((g, S, cam) => SK.draw.chimneySmoke(g, KX + 33 - cam, FT - 55, S, '#ffffff'));
            box(g, 78, FT - 66, 26, 68, '#e8eef4'); box(g, 78, FT - 66, 26, 1, '#ffffff'); box(g, 103, FT - 66, 1, 68, '#b8c0cc');
            box(g, 78, FT - 40, 26, 1, '#b8c0cc'); box(g, 99, FT - 60, 2, 14, '#a8b0bc'); box(g, 99, FT - 34, 2, 18, '#a8b0bc');
            box(g, 82, FT - 62, 5, 4, '#f4d23a'); box(g, 89, FT - 61, 4, 5, '#e8484a'); box(g, 84, FT - 56, 6, 3, '#5ab8e8');
            wallBlock(Rm, 26, 106, 16);
            bookcase(g, 110, FT - 66, 36, 72, r, '#8a5a34');
            wallBlock(Rm, 108, 148, 14);
            windowAt(Rm, 162, FT - 74, 42, 36, { view: T.view, curtain: pick(r, ['#c85a5a', '#5a8ac8', '#6aa86a', '#d8a04a']), plant: true });
            // TV on a low cabinet, a clock above
            slab(g, 214, FT - 18, 50, 18, 4, '#8a5a34', '#6a4426');
            box(g, 218, FT - 10, 20, 7, '#5a3a20'); box(g, 240, FT - 10, 20, 7, '#5a3a20'); box(g, 228, FT - 7, 2, 1, '#c8a040'); box(g, 249, FT - 7, 2, 1, '#c8a040');
            box(g, 222, FT - 44, 34, 26, '#2a2a32'); box(g, 222, FT - 44, 34, 1, '#4a4a52'); box(g, 236, FT - 18, 6, 2, '#2a2a32');
            box(g, 225, FT - 41, 28, 20, '#101418');
            clock(g, 239, FT - 62, 7, '#8a5a34');
            Rm.anims.push((g, S, cam) => {
                clockHands(g, 239 - cam, FT - 62, 7);
                const x = 225 - cam, y = FT - 41, show = Math.floor(S.t / 7) % 3, t = S.t;
                if (show === 0) {   // a cartoon: a ball bouncing over hills
                    for (let i = 0; i < 20; i++) box(g, x, y + i, 28, 1, mixh('#7ac8f8', '#d8f0ff', i / 20));
                    box(g, x, y + 15, 28, 5, '#5ab85a');
                    ball(g, x + 4 + ((t * 9) % 20), y + 12 - Math.abs(Math.sin(t * 4)) * 8, 3);
                } else if (show === 1) {   // the news
                    box(g, x, y, 28, 20, '#2a4a8a'); box(g, x, y + 14, 28, 6, '#e8484a');
                    box(g, x + 10, y + 4, 8, 10, '#f0c8a0'); box(g, x + 9, y + 9, 10, 6, '#3a3a4a');
                    box(g, x + ((-t * 12) % 40) + 28, y + 16, 12, 1, '#ffffff');
                } else {   // a battle
                    box(g, x, y, 28, 20, '#a8d878'); box(g, x, y, 28, 8, '#f8f0c8');
                    g.fillStyle = '#f0c048'; circle(g, x + 7, y + 13, 4); g.fillStyle = '#5a9ae8'; circle(g, x + 21, y + 8, 4);
                    if (Math.sin(t * 6) > 0.5) box(g, x + 10, y + 10, 8, 1, '#ffffff');
                }
                for (let i = 0; i < 20; i += 2) box(g, x, y + i, 28, 1, 'rgba(0,0,0,0.12)');
                glow(g, x + 14, y + 12, 30, show === 1 ? '#8ab0ff' : '#b8e8ff', 0.1 + 0.04 * Math.sin(t * 9));
            });
            wallBlock(Rm, 212, 266, 14);
            frame(g, 290, FT - 66, 40, 26, '#8a5a34', ART[pick(r, ['hills', 'sea', 'family'])]);
            frame(g, 340, FT - 60, 14, 18, '#c8a040', ART.mon);
            piece(Rm, 274, FT + 26, 82, 42, (g, w, h) => {
                const c = pick(r, ['#8a5ab0', '#c85a5a', '#4a8a6a', '#5a6ab0']);
                sofa(g, w, h, c, { n: 3, pillows: [[10, '#f4d23a', 'stripe'], [w - 22, '#f4f0e8', 'dots']], blanket: pick(r, ['#e8a040', '#5a8ac8', '#e8e0c8']), feet: '#4a3020' });
            }, { depth: 16 });
            // a floor lamp and a side table
            piece(Rm, 360, FT + 22, 34, 66, (g, w, h) => {
                for (let k = 0; k < 11; k++) {   // a pleated shade, wider at the bottom
                    const ww = 10 + R(k * 0.55), sx0 = 13 - R(ww / 2);
                    box(g, sx0, h - 65 + k, ww, 1, k < 2 ? '#fff6d8' : k > 8 ? '#e8d4a4' : '#f4e4b8');
                    for (let pp = sx0 + 2; pp < sx0 + ww - 1; pp += 3) box(g, pp, h - 65 + k, 1, 1, '#e2cc98');
                }
                box(g, 6, h - 54, 15, 1, '#c8a870');
                box(g, 12, h - 54, 2, 52, '#4a4a52'); box(g, 12, h - 54, 1, 52, '#6a6a74'); box(g, 11, h - 30, 4, 2, '#5a5a62');
                box(g, 7, h - 4, 12, 4, '#3a3a42'); box(g, 8, h - 4, 10, 1, '#5a5a62');
                slab(g, 18, h - 22, 16, 18, 4, '#9a6a3e', '#7a5230');
                box(g, 22, h - 28, 6, 6, '#e8eef4'); box(g, 23, h - 33, 2, 5, '#5ab85a'); box(g, 25, h - 34, 2, 2, '#ff7a9a');
            }, { depth: 12, anim(g, S, x, y) { glow(g, x + 13, y + 7, 30, '#ffd890', 0.12 + (SK.DayCycle ? SK.DayCycle.lightK(S) * 0.3 : 0)); } });
            lamp(Rm, 373, FT + 20, 70, '#ffd890');
            rug(g, Rm, 196, 330, FT + 40, FT + 96, pick(r, ['#b84a4a', '#4a6ab8', '#5a8a5a']), '#f4e4c0', { pattern: '#e8c880', fringe: '#f4e4c0' });
            // dining table with two chairs
            piece(Rm, 36, FT + 80, 74, 40, (g, w, h) => {
                const wd = '#a8744a';
                const chair = cx => { box(g, cx, h - 26, 2, 26, dk(wd, 0.3)); box(g, cx + 10, h - 26, 2, 26, dk(wd, 0.3)); box(g, cx, h - 26, 12, 2, wd); box(g, cx, h - 20, 12, 1, wd); box(g, cx - 1, h - 12, 14, 3, wd); box(g, cx, h - 9, 1, 9, dk(wd, 0.4)); box(g, cx + 11, h - 9, 1, 9, dk(wd, 0.4)); };
                chair(2); chair(w - 14);
                slab(g, 8, h - 22, w - 16, 5, 8, '#c8945e', '#9a6a3e');
                box(g, 12, h - 9, 3, 9, '#7a5230'); box(g, w - 15, h - 9, 3, 9, '#7a5230');
                box(g, 10, h - 21, w - 20, 1, '#f4f0e8');
                g.fillStyle = '#e8eef4'; ellipse(g, w / 2, h - 18, 7, 2.5);
                for (const [dx, c] of [[-4, '#e8484a'], [0, '#f4d23a'], [4, '#7ad850'], [-2, '#f0a030'], [2, '#e8484a']]) { g.fillStyle = c; circle(g, w / 2 + dx, h - 20 - Math.abs(dx) * 0.2, 2); }
                box(g, 16, h - 20, 6, 2, '#ffffff'); box(g, w - 22, h - 20, 6, 2, '#ffffff');
            }, { depth: 14 });
            piece(Rm, 22, FT + 24, 16, 30, (g, w, h) => plant(g, 8, h, 24, r));
            rx = 170;
            spot(Rm, 'fridge', 'OPEN FRIDGE', 91, FT + 20, 18, 10);
            spot(Rm, 'books', 'READ BOOKS', 128, FT + 20, 20, 10);
            spot(Rm, 'window', 'LOOK OUTSIDE', 183, FT + 20, 22, 10);
            spot(Rm, 'tv', 'WATCH TV', 239, FT + 20, 24, 10);
            spot(Rm, 'rest', 'SIT DOWN', 315, FT + 34, 36, 10);
            spot(Rm, 'kitchen', 'LOOK IN THE POT', 54, FT + 20, 24, 10);
        } else if (kind === 'cabin' || kind === 'lodge') {
            const lodge = kind === 'lodge';
            const fpX = lodge ? 190 : 140, fpW = lodge ? 64 : 56;
            fireplace(Rm, fpX, fpW, lodge ? 64 : 54, '#8a8478', { trophy: lodge });
            // firewood stacked by the fire
            for (let k = 0; k < 4; k++) for (let j = 0; j < 4 - (k % 2); j++) { const lx = fpX + fpW + 6 + j * 5 + (k % 2) * 2, ly = FT - 4 - k * 4; g.fillStyle = '#7a5230'; circle(g, lx, ly, 2.4); g.fillStyle = '#c8a070'; circle(g, lx, ly, 1.4); }
            windowAt(Rm, lodge ? 92 : 228, FT - 72, 40, 34, { view: T.view, frame: '#7a5230', curtain: lodge ? null : '#c84a3a' });
            if (lodge) windowAt(Rm, 372, FT - 72, 40, 34, { view: T.view, frame: '#7a5230' });
            // a map pinned to the wall
            const MPX = lodge ? 288 : 284;
            box(g, MPX - 1, FT - 72, 40, 30, '#6a4a2a'); box(g, MPX, FT - 71, 38, 28, '#efe2bc');
            for (let i = 0; i < 38; i++) box(g, MPX + i, FT - 58 + R(Math.sin(i * 0.3) * 4), 1, 2, '#7ab0d8');
            for (const [mx, my] of [[6, 6], [14, 10], [26, 18], [31, 5]]) { box(g, MPX + mx, FT - 71 + my, 3, 3, '#5a9a4a'); box(g, MPX + mx + 1, FT - 72 + my, 1, 1, '#3a7a3a'); }
            box(g, MPX + 22, FT - 64, 2, 2, '#e8484a'); for (let k = 0; k < 8; k++) box(g, MPX + 8 + k * 2, FT - 60 + (k % 2), 1, 1, '#e8484a');
            box(g, MPX + 1, FT - 71, 2, 2, '#c8c8d0'); box(g, MPX + 35, FT - 71, 2, 2, '#c8c8d0');
            // a bunk bed (cabin) or a bookshelf and skis (lodge)
            if (!lodge) {
                bed(g, 330, FT + 8, 52, 70, '#4a7ac8', '#7a5230', true);
                wallBlock(Rm, 328, 384, 18);
                // pegs with a hat and a coil of rope
                box(g, 46, FT - 64, 40, 3, '#6a4a2a');
                for (let k = 0; k < 3; k++) box(g, 52 + k * 13, FT - 62, 2, 4, '#4a3020');
                box(g, 48, FT - 60, 10, 4, '#c84a3a'); box(g, 46, FT - 57, 14, 2, '#a83a2a');
                g.fillStyle = '#c8a870'; circle(g, 66, FT - 54, 5); g.fillStyle = '#9a7848'; circle(g, 66, FT - 54, 3); g.fillStyle = '#c8a870'; circle(g, 66, FT - 54, 1.5);
                box(g, 76, FT - 60, 3, 22, '#8a6a4a'); box(g, 76, FT - 62, 6, 3, '#3a3a42');   // a fishing rod
                // a shelf of jars
                box(g, 30, FT - 40, 40, 3, '#6a4a2a'); for (let k = 0; k < 6; k++) jar(g, 32 + k * 6, FT - 40, ['#c83a6a', '#e8a03a', '#7a3ab8', '#5ac86a'][k % 4]);
                spot(Rm, 'rest', 'TAKE A NAP', 356, FT + 24, 28, 10);
            } else {
                bookcase(g, 330, FT - 66, 36, 72, r, '#7a5230');
                wallBlock(Rm, 328, 368, 14);
                for (let k = 0; k < 3; k++) {
                    const sx = 30 + k * 9, c = ['#e8484a', '#3a8ae8', '#f4d23a'][k];
                    for (let yy = 0; yy < 72; yy++) box(g, sx + R(yy * 0.08), FT - 2 - yy, 3, 1, c);
                    box(g, sx + 4, FT - 76, 2, 4, dk(c, 0.3));
                }
                for (let k = 0; k < 2; k++) box(g, 58 + k * 4, FT - 56, 1, 54, '#5a5a62');
                // a coat rack with scarves
                box(g, 74, FT - 70, 2, 68, '#5a3a20'); box(g, 70, FT - 3, 10, 3, '#5a3a20'); box(g, 70, FT - 70, 10, 2, '#5a3a20');
                box(g, 68, FT - 66, 5, 20, '#c84a3a'); box(g, 77, FT - 66, 5, 14, '#3a6ab8'); box(g, 68, FT - 66, 5, 1, '#e86a5a');
                wallBlock(Rm, 26, 84, 14);
                spot(Rm, 'books', 'READ BOOKS', 348, FT + 20, 20, 10);
                // two couches facing the fire
                for (const [cxp, c] of [[110, '#8a3a2a'], [272, '#3a5a8a']]) piece(Rm, cxp, FT + 64, 62, 34, (g, w, h) => {
                    sofa(g, w, h, c, { n: 2, pillows: [[9, '#efe2bc', 'stripe']], blanket: c === '#8a3a2a' ? '#e8d8b0' : null, feet: '#3a2a1a' });
                }, { depth: 14 });
                piece(Rm, 196, FT + 64, 52, 18, (g, w, h) => {
                    slab(g, 0, h - 14, w, 5, 6, '#9a6a3e', '#7a5230'); box(g, 2, h - 4, 2, 4, '#5a3a20'); box(g, w - 4, h - 4, 2, 4, '#5a3a20');
                    for (const mx of [12, 26, 38]) { box(g, mx, h - 17, 6, 6, '#f4f0e8'); box(g, mx + 6, h - 15, 2, 3, '#f4f0e8'); box(g, mx + 1, h - 16, 4, 1, '#7a4a2a'); }
                }, {
                    depth: 8, anim(g, S, x, y) { for (const mx of [14, 28, 40]) for (let k = 0; k < 2; k++) { const ph = (S.t * 0.5 + k * 0.5 + mx * 0.1) % 1; box(g, x + mx + Math.sin(ph * 6 + mx) * 1.5, y + 18 - 18 - ph * 10, 1, 1, `rgba(255,255,255,${(0.6 * (1 - ph)).toFixed(2)})`); } }
                });
                spot(Rm, 'rest', 'SIT BY THE FIRE', 141, FT + 74, 34, 10);
            }
            rug(g, Rm, fpX - 26, fpX + fpW + 26, FT + 26, FT + 66, lodge ? '#8a3a2a' : '#7a6a4a', lodge ? '#e8c880' : '#c8a870', { oval: true });
            if (!lodge) {
                piece(Rm, 160, FT + 54, 24, 36, (g, w, h) => {
                    const wd = '#7a5230';
                    box(g, 3, h - 34, 2, 24, wd); box(g, w - 5, h - 34, 2, 24, wd); for (let k = 0; k < 4; k++) box(g, 3, h - 32 + k * 5, w - 6, 1, wd);
                    box(g, 1, h - 14, w - 2, 3, wd); box(g, 2, h - 11, 2, 7, wd); box(g, w - 4, h - 11, 2, 7, wd);
                    for (let i = 0; i < w; i++) box(g, i, h - 3 + R(Math.abs(i - w / 2) * 0.18), 1, 1, dk(wd, 0.3));
                    box(g, 4, h - 18, w - 8, 4, '#c84a3a');
                }, { depth: 8 });
                piece(Rm, 36, FT + 84, 58, 40, (g, w, h) => {
                    slab(g, 0, h - 22, w, 16, 6, '#9a6a3e', '#7a5230');
                    box(g, 3, h - 6, 3, 6, '#5a3a20'); box(g, w - 6, h - 6, 3, 6, '#5a3a20');
                    box(g, 24, h - 34, 8, 12, '#3a3a42'); box(g, 25, h - 32, 6, 8, '#fff0b0'); box(g, 26, h - 37, 4, 3, '#3a3a42');
                    box(g, 8, h - 22, 10, 3, '#efe2bc'); box(g, 38, h - 25, 6, 5, '#f4f0e8');
                }, { depth: 12, anim(g, S, x, y) { glow(g, x + 28, y + 12, 26, '#ffc860', 0.18 + 0.04 * Math.sin(S.t * 6)); } });
                lamp(Rm, 64, FT + 60, 60, '#ffc860');
            }
            rx = lodge ? 352 : 112; ry = lodge ? FT + 48 : FT + 56;
            spot(Rm, 'fire', 'WARM UP', fpX + fpW / 2, FT + 22, fpW / 2 + 6, 10);
            spot(Rm, 'map', 'READ MAP', MPX + 19, FT + 20, 22, 10);
            spot(Rm, 'window', 'LOOK OUTSIDE', lodge ? 112 : 248, FT + 20, 22, 10);
        } else if (kind === 'hut') {
            windowAt(Rm, 168, FT - 72, 46, 34, { view: 'sea', frame: '#a8843a' });
            // surfboards leaning on the wall
            for (let k = 0; k < 3; k++) {
                const bx = 32 + k * 14, c = ['#f4d23a', '#3ab8e8', '#e8484a'][k], hh = 74 - k * 6;
                for (let yy = 0; yy < hh; yy++) {
                    const t = yy / hh, ww = R(10 * Math.sin(Math.PI * clamp(t * 1.1, 0.06, 1)));
                    box(g, bx + R(yy * 0.1) + (10 - ww) / 2, FT - 2 - yy, ww, 1, c);
                }
                box(g, bx + 4, FT - hh + 6, 2, hh - 10, '#ffffff');
            }
            wallBlock(Rm, 28, 76, 14);
            // a fishing net full of shells and a starfish
            const NX = 84;
            for (let k = 0; k < 9; k++) { pline(g, NX + k * 6, FT - 76, NX + k * 6 + 12, FT - 30, '#7a5a32'); pline(g, NX + k * 6 + 12, FT - 76, NX + k * 6, FT - 30, '#7a5a32'); }
            for (let k = 0; k < 9; k++) box(g, NX + k * 6 + 6, FT - 76 + (k % 2) * 3, 1, 46, 'rgba(122,90,50,0.35)');
            box(g, NX - 2, FT - 78, 64, 3, '#8a6a3a');
            g.fillStyle = '#f08a5a'; for (let a = 0; a < 5; a++) leaf(g, NX + 22, FT - 52, a / 5 * TAU - Math.PI / 2, 6, '#f08a5a', 3, 0);
            for (const [sx, sy, c] of [[8, 14, '#f4e0d0'], [40, 20, '#ffc8d8'], [50, 34, '#f4e0d0'], [12, 36, '#e8d0a0']]) { g.fillStyle = c; ellipse(g, NX + sx, FT - 76 + sy, 3, 2.5); box(g, NX + sx - 2, FT - 76 + sy, 4, 1, dk(c, 0.2)); }
            g.fillStyle = '#e8c048'; for (let k = 0; k < 3; k++) circle(g, NX + 30 + k * 6, FT - 42 + (k % 2) * 3, 2);
            // a shelf of shells and a coconut
            box(g, 228, FT - 52, 40, 3, '#8a6a3a');
            for (const [sx, c] of [[232, '#ffc8d8'], [240, '#f4e0d0'], [250, '#e8d0a0']]) { g.fillStyle = c; ellipse(g, sx, FT - 55, 3, 2.5); }
            g.fillStyle = '#7a5a3a'; circle(g, 261, FT - 56, 4); box(g, 259, FT - 59, 2, 1, '#4a3a2a');
            // a tiki lamp
            const TK = 376;
            box(g, TK, FT - 60, 3, 60, '#8a6a3a'); box(g, TK - 3, FT - 66, 9, 7, '#c8a060'); box(g, TK - 3, FT - 66, 9, 1, '#e0c080');
            Rm.anims.push((g, S, cam) => SK.draw.flame(g, TK + 1 - cam, FT - 66, 7, S));
            lamp(Rm, TK, FT + 10, 60, '#ffb060', 0.25);
            wallBlock(Rm, TK - 4, TK + 8, 14);
            // a hammock to rest in
            piece(Rm, 268, FT + 46, 100, 46, (g, w, h) => {
                box(g, 2, h - 44, 4, 44, '#8a6a3a'); box(g, w - 6, h - 44, 4, 44, '#8a6a3a');
                for (let i = 6; i < w - 6; i++) {
                    const t = (i - 6) / (w - 12), sag = Math.sin(Math.PI * t) * 14;
                    box(g, i, h - 38 + R(sag), 1, 6, (i % 4 < 2) ? '#e8484a' : '#f4e0a0');
                    if (i % 4 === 0) box(g, i, h - 38 + R(sag) - R((1 - Math.sin(Math.PI * t)) * 4) - 2, 1, 2, '#d8c8a0');
                }
                pline(g, 6, h - 40, 14, h - 37, '#d8c8a0'); pline(g, w - 6, h - 40, w - 14, h - 37, '#d8c8a0');
            }, { depth: 10, pad: 6 });
            piece(Rm, 54, FT + 84, 54, 34, (g, w, h) => {
                slab(g, 0, h - 18, w, 12, 6, '#c8a060', '#a8843a');
                for (let k = 3; k < w - 3; k += 5) box(g, k, h - 12, 1, 12, '#8a6a3a');
                g.fillStyle = '#8a6a3a'; ellipse(g, w / 2, h - 16, 9, 3);
                for (const [dx, c] of [[-5, '#f4d23a'], [-1, '#e8484a'], [3, '#7ad850'], [6, '#f0a030']]) { g.fillStyle = c; circle(g, w / 2 + dx, h - 18, 2.4); }
                box(g, w / 2 - 6, h - 24, 4, 5, '#f4d23a'); box(g, w / 2 - 5, h - 27, 2, 3, '#5ab85a');
            }, { depth: 12 });
            piece(Rm, 356, FT + 96, 30, 46, (g, w, h) => {
                plant(g, 15, h, 20, r, '#8a6a3a');
                for (let k = 0; k < 6; k++) leaf(g, 15, h - 18, -Math.PI / 2 + (k - 2.5) * 0.55, 18, k % 2 ? '#3a8a40' : '#4fa64a', 4, 0.55);
                box(g, 14, h - 20, 2, 10, '#8a6a3a');
            }, { depth: 10 });
            piece(Rm, 290, FT + 100, 58, 18, (g, w, h) => {
                box(g, 0, h - 12, w, 4, '#c8a060'); box(g, 0, h - 12, w, 1, '#e0c080');
                for (let k = 2; k < w - 2; k += 4) box(g, k, h - 12, 1, 4, '#a8843a');
                box(g, 3, h - 8, 3, 8, '#8a6a3a'); box(g, w - 6, h - 8, 3, 8, '#8a6a3a');
                box(g, 8, h - 16, 10, 4, '#3ab8c8'); box(g, 8, h - 16, 10, 1, '#7ad8e8');
            }, { depth: 8 });
            Rm.hang.push((g, S, cam) => {
                const x0 = 234 - cam, a = Math.sin(S.t * 1.6) * 0.12;
                box(g, x0 - 8, CB + 2, 17, 2, '#8a6a3a');
                for (let k = 0; k < 4; k++) {
                    const sx = x0 - 6 + k * 4, len = 10 + (k % 2) * 4, ex = sx + Math.sin(a + k * 0.3) * len * 0.4, ey = CB + 4 + len;
                    pline(g, sx, CB + 4, ex, ey, '#d8c8a0');
                    box(g, ex - 1, ey, 3, 3, ['#ffc8d8', '#f4e0d0', '#e8d0a0', '#a8e0f0'][k]);
                }
            });
            rug(g, Rm, 150, 250, FT + 40, FT + 86, '#3ab8c8', '#f4e0a0', { oval: true });
            rx = 150; ry = FT + 50;
            spot(Rm, 'rest', 'LIE IN HAMMOCK', 318, FT + 52, 44, 12);
            spot(Rm, 'net', 'LOOK AT NET', 116, FT + 20, 34, 10);
            spot(Rm, 'window', 'LOOK OUTSIDE', 191, FT + 20, 24, 10);
            spot(Rm, 'boards', 'LOOK AT SURFBOARDS', 52, FT + 20, 26, 10);
        } else {
            // stilt hut
            windowAt(Rm, 156, FT - 70, 42, 32, { view: 'marsh', frame: '#6a5a40' });
            // nets with floats hanging on the wall
            for (let k = 0; k < 8; k++) { pline(g, 30 + k * 7, FT - 74, 40 + k * 7, FT - 20, '#c8c0a0'); pline(g, 40 + k * 7, FT - 74, 30 + k * 7, FT - 20, '#c8c0a0'); }
            box(g, 28, FT - 76, 66, 3, '#4a3e2c');
            for (const [fx, fy] of [[38, -40], [58, -30], [76, -44]]) { g.fillStyle = '#e8484a'; circle(g, fx, FT + fy, 3); box(g, fx - 3, FT + fy, 6, 1, '#f4f0e8'); }
            // a stove with a steaming pot
            const SX = 222;
            box(g, SX, FT - 30, 30, 32, '#3a3a40'); box(g, SX, FT - 30, 30, 2, '#5a5a62'); box(g, SX + 5, FT - 20, 20, 12, '#1a1418');
            box(g, SX + 12, FT - 98, 6, 68, '#3a3a40'); box(g, SX + 12, FT - 98, 1, 68, '#5a5a62');
            box(g, SX + 6, FT - 40, 16, 10, '#6a6a72'); box(g, SX + 5, FT - 41, 18, 2, '#8a8a92');
            Rm.anims.push((g, S, cam) => {
                SK.draw.chimneySmoke(g, SX + 14 - cam, FT - 44, S, '#ffffff');
                const k = 0.5 + 0.5 * Math.sin(S.t * 7);
                box(g, SX + 7 - cam, FT - 14, 16, 4, `rgba(255,${R(120 + k * 60)},40,0.85)`);
                glow(g, SX + 15 - cam, FT - 12, 14, '#ff9040', 0.25 + k * 0.1);
            });
            lamp(Rm, SX + 15, FT + 8, 46, '#ff9040', 0.2);
            wallBlock(Rm, SX - 2, SX + 32, 14);
            // barrels and crates
            for (const bx of [100, 122]) {
                box(g, bx, FT - 24, 18, 26, '#7a5a34'); for (const yy of [FT - 20, FT - 6]) box(g, bx, yy, 18, 2, '#4a4a52');
                for (let k = 3; k < 18; k += 4) box(g, bx + k, FT - 24, 1, 26, '#5a4024'); box(g, bx, FT - 24, 18, 2, '#9a7448');
            }
            box(g, 268, FT - 22, 22, 24, '#9a7a4a'); pline(g, 268, FT - 22, 290, FT + 2, '#6a5030'); pline(g, 290, FT - 22, 268, FT + 2, '#6a5030'); box(g, 268, FT - 22, 22, 2, '#b8945a');
            wallBlock(Rm, 98, 142, 14);
            // a cot
            bed(g, 304, FT + 8, 62, 34, '#6a8a5a', '#5a4a30');
            wallBlock(Rm, 302, 368, 18);
            // lanterns swinging from the beams
            for (const [lx, ph] of [[120, 0], [300, 1.7]]) {
                Rm.hang.push((g, S, cam) => {
                    const a = Math.sin(S.t * 1.3 + ph) * 0.14, len = 22;
                    const x0 = lx - cam, ex = x0 + Math.sin(a) * len, ey = CB + Math.cos(a) * len;
                    pline(g, x0, CB, ex, ey, '#3a3224');
                    box(g, ex - 3, ey, 6, 8, '#3a3a40'); box(g, ex - 2, ey + 1, 4, 6, '#ffe0a0'); box(g, ex - 3, ey + 8, 6, 1, '#3a3a40');
                    glow(g, ex, ey + 4, 14, '#ffc860', 0.25 + (SK.DayCycle ? SK.DayCycle.lightK(S) * 0.35 : 0));
                });
                lamp(Rm, lx, FT + 30, 52, '#ffc860');
            }
            rug(g, Rm, 170, 280, FT + 46, FT + 90, '#7a6a3a', '#a89a5a', { oval: true });
            rx = 150; ry = FT + 50;
            spot(Rm, 'rest', 'LIE DOWN', 335, FT + 24, 34, 10);
            spot(Rm, 'stove', 'LOOK IN THE POT', SX + 15, FT + 20, 22, 10);
            spot(Rm, 'net', 'LOOK AT NETS', 62, FT + 20, 34, 10);
            spot(Rm, 'window', 'LOOK OUTSIDE', 177, FT + 20, 22, 10);
        }
        const res = person(Rm, sprite, rx, ry, { roam: [30, 8], speed: 16 });
        Rm.resident = who;
        spot(Rm, 'resident', 'TALK', rx, ry, 24, 16, { who, person: res });
        if (kind === 'house') lamp(Rm, w / 2, FT + 50, 90, '#ffe0a0');
        return Rm;
    }

    // ================================================================ the API the engine uses
    const KINDS = ['mart', 'center', 'lab', 'house', 'cabin', 'lodge', 'hut', 'stilthut'];
    function build(kind, H, opts = {}) {
        const Rm = kind === 'mart' ? buildMart(H, opts) : kind === 'center' ? buildCenter(H, opts) : kind === 'lab' ? buildLab(H, opts) : buildHome(THEMES[kind] ? kind : 'house', H, opts);
        Rm.kind = kind;
        finishBack(Rm);
        floorShadows(Rm);
        delete Rm.g;
        Rm.spots.push({ act: 'exit', label: 'LEAVE', x: R(Rm.w / 2), y: Rm.h - 7, rx: 20, ry: 7 });
        return Rm;
    }
    function free(Rm, x, y) {
        const FT = Rm.floorTop, H = Rm.h, door = Math.abs(x - Rm.w / 2) < 17;
        if (y < FT + 14 || y > (door ? H - 1 : H - 8)) return false;
        const e = edge(Rm, y);
        if (x < e + 8 || x > Rm.w - e - 8) return false;
        for (const b of Rm.blocks) if (x > b.x0 - 5 && x < b.x1 + 5 && y > b.y0 - 2 && y < b.y1 + 2) return false;
        return true;
    }
    // can someone stand here? (walls, furniture, other people, and a polite gap from you)
    function roomFor(Rm, a, x, y, S) {
        if (y < Rm.floorTop + 14 || y > Rm.h - 24) return false;
        const e = edge(Rm, y);
        if (x < e + 14 || x > Rm.w - e - 14) return false;
        for (const b of Rm.blocks) {
            if (b === a.blk) continue;
            const mx = b.person ? 18 : 12, my = b.person ? 12 : 5;   // people keep a bit more apart
            if (x > b.x0 - mx && x < b.x1 + mx && y > b.y0 - my && y < b.y1 + my) return false;
        }
        if (S && Math.abs(x - S.ix) < 30 && Math.abs(y - S.iy) < 16) return false;
        if (S && Math.abs(x - S.ipx) < 20 && Math.abs(y - S.ipy) < 10) return false;
        return true;
    }
    // People potter about near where they belong, pause to look around, and stop and turn
    // to face you when you come up to them (and while you're talking).
    function tick(Rm, S, dt, talking) {
        const px = S.ix, py = S.iy;
        for (const a of Rm.people) {
            a.moved = 0;
            const w = a.wander;
            const near = Math.abs(px - a.rx) < 44 && Math.abs(py - a.ry) < 28;
            if (near || (talking && Math.abs(px - a.rx) < 70)) {
                if (Math.abs(px - a.rx) > 3) a.flip = px < a.rx;
                a.goal = null; a.wait = Math.max(a.wait, 1.5);
                continue;
            }
            if (!w) continue;
            if (a.wait > 0) {
                a.wait -= dt;
                // now and then glance the other way
                if (a.wait > 0 && Math.random() < dt * 0.25) a.flip = !a.flip;
                continue;
            }
            if (!a.goal) {
                for (let i = 0; i < 8 && !a.goal; i++) {
                    const tx = w.x + (Math.random() * 2 - 1) * w.rx, ty = w.y + (Math.random() * 2 - 1) * w.ry;
                    if (Math.hypot(tx - a.rx, ty - a.ry) > 8 && roomFor(Rm, a, tx, ty, S)) a.goal = { x: tx, y: ty };
                }
                if (!a.goal) { a.wait = 0.8 + Math.random() * 1.5; continue; }
            }
            const dx = a.goal.x - a.rx, dy = a.goal.y - a.ry, d = Math.hypot(dx, dy);
            if (d < 0.8) {
                a.goal = null; a.wait = 1.8 + Math.random() * 4;
                // settle facing the way they like to face (toward the shelves, the room)
                if (Math.random() < 0.6) a.flip = w.look;
                continue;
            }
            const step = Math.min(d, w.speed * dt), nx = a.rx + dx / d * step, ny = a.ry + dy / d * step;
            // free to step there, or already squeezed in somewhere and stepping out of it
            if (!roomFor(Rm, a, nx, ny, S) && roomFor(Rm, a, a.rx, a.ry, S)) { a.goal = null; a.wait = 0.5 + Math.random(); continue; }
            if (Math.abs(dx) > 0.5) a.flip = dx < 0;
            a.rx = nx; a.ry = ny; a.moved = step;
            const b = a.blk;
            b.x0 = nx - 15; b.x1 = nx + 15; b.y0 = ny - 8; b.y1 = ny + 8;
        }
    }
    function nearSpot(Rm, x, y) {
        let best = null, bd = 1;
        for (const s of Rm.spots) {
            const a = s.person && s.person.rx != null ? s.person : null;
            const sx = a ? a.rx : s.x, sy = a ? a.ry : s.y;
            const d = Math.max(Math.abs(x - sx) / s.rx, Math.abs(y - sy) / s.ry);
            if (d <= bd) { bd = d; best = s; }
        }
        if (!best) return null;
        const a = best.person && best.person.rx != null ? best.person : null;
        return Object.assign({}, best, { person: !!a, url: a ? a.url : null, x: a ? a.rx : best.x, y: a ? a.ry : best.y, kind: best.act, room: Rm.kind, key: `${Rm.opts.key || Rm.kind}:${best.act}`, place: Rm.opts.place });
    }
    function drawBack(g, S, Rm, cam) {
        if (Rm.windows.length) {
            const sk = skyNow(S);
            for (const W of Rm.windows) {
                const x = W.x - cam;
                if (x + W.w + 20 < 0 || x - 20 > S.VW) continue;
                g.save();
                g.beginPath(); g.rect(x, W.y, W.w, W.h); g.clip();
                paintView(g, W, x, W.y, S, sk);
                g.restore();
                g.drawImage(W.ov, W.ox - cam, W.oy);
            }
        }
        for (const a of Rm.anims) a(g, S, cam);
    }
    function drawItem(g, S, Rm, it, cam) {
        const x = it.x - cam;
        g.drawImage(it.c, x - (it.px || 0), it.y - it.c.height + it.oy);
        if (it.anim) it.anim(g, S, x, it.y - it.h, Rm);
    }
    function drawFront(g, S, Rm, cam) {
        const DC = SK.DayCycle, sk = skyNow(S), lk = DC && DC.lightK ? DC.lightK(S) : 0;
        g.save();
        g.globalCompositeOperation = 'lighter';
        // sunlight falling in through the windows
        const sun = (1 - sk.n) * 0.075;
        if (sun > 0.004) for (const W of Rm.windows) {
            const x = W.x - cam, y = W.y, y2 = Rm.floorTop + 64, dx = 30;
            const col = mixh('#fff4d8', '#ffb070', sk.warm);
            const gr = g.createLinearGradient(0, y, 0, y2);
            gr.addColorStop(0, SK.rgba(col, sun));
            gr.addColorStop(1, SK.rgba(col, 0));
            g.fillStyle = gr;
            g.beginPath(); g.moveTo(x, y); g.lineTo(x + W.w, y); g.lineTo(x + W.w + dx, y2); g.lineTo(x + dx, y2); g.closePath(); g.fill();
        }
        g.restore();
        // evening comes in: the room goes dim and blue, except where a lamp is on (and a
        // little moonlight by the windows); lit corners glow warm
        if (sk.n > 0.01) {
            const dc = nightCanvas(S.VW, S.VH), ng = dc.getContext('2d');
            ng.globalCompositeOperation = 'source-over';
            ng.clearRect(0, 0, S.VW, S.VH);
            ng.fillStyle = `rgba(10,12,40,${(0.5 * sk.n).toFixed(3)})`;
            ng.fillRect(0, 0, S.VW, S.VH);
            ng.globalCompositeOperation = 'destination-out';
            const hole = (x, y, r, a) => {
                const gr = ng.createRadialGradient(x, y, 0, x, y, r);
                gr.addColorStop(0, `rgba(0,0,0,${clamp(a, 0, 1).toFixed(3)})`);
                gr.addColorStop(0.55, `rgba(0,0,0,${clamp(a * 0.6, 0, 1).toFixed(3)})`);
                gr.addColorStop(1, 'rgba(0,0,0,0)');
                ng.fillStyle = gr;
                ng.fillRect(x - r, y - r, r * 2, r * 2);
            };
            for (const L of Rm.lamps) hole(L.x - cam, L.y + 10, L.r * 1.5, L.always ? 0.8 : 0.9 * lk);
            for (const W of Rm.windows) hole(W.x - cam + W.w / 2, W.y + W.h, W.w * 1.1, 0.25);
            g.drawImage(dc, 0, 0);
        }
        for (const L of Rm.lamps) {
            const a = L.always ? 0.06 + L.always * 0.25 * Math.max(0.3, lk) : 0.36 * lk;
            if (a > 0.01) glow(g, L.x - cam, L.y, L.r, L.col, a);
        }
        for (const h of Rm.hang) h(g, S, cam);
        // soft corners
        const vg = g.createRadialGradient(S.VW / 2, S.VH * 0.55, S.VH * 0.45, S.VW / 2, S.VH * 0.55, S.VW * 0.75);
        vg.addColorStop(0, 'rgba(10,8,20,0)');
        vg.addColorStop(1, 'rgba(10,8,20,0.32)');
        g.fillStyle = vg;
        g.fillRect(0, 0, S.VW, S.VH);
    }
    let night = null;
    function nightCanvas(w, h) {
        if (!night) night = SK.makeCanvas(w, h);
        if (night.width !== w || night.height !== h) { night.width = w; night.height = h; }
        return night;
    }
    const GREET = { mart: 'Welcome!', center: 'Hello!', lab: 'Ah!' };
    function fx(Rm, name, S) {
        Rm.fx[name] = S.t;
        if (name === 'greet') {
            const a = Rm.people[0];
            if (a) setTimeout(() => { if (S.room === Rm) SK.FX.emote(S, a, GREET[Rm.kind] || 'Oh, hi!', 1.6); }, 350);
            return;
        }
        if (name === 'heal') {
            Rm.fx.team = (typeof gameState !== 'undefined' && gameState.team) ? gameState.team.length : 3;
            const h = Rm.heal, cam = Math.round(S.icam || 0);
            if (h) setTimeout(() => {
                if (S.room !== Rm) return;
                SK.FX.burst(S, h.x + 22 - cam, h.y + 30, { count: 22, speed: [20, 60], life: [0.6, 1.2], shape: 'star', colors: ['#ffffff', '#ffc8d8', '#ff8aa8'], gravity: -10, drag: 2 });
            }, 2400);
        }
    }

    SK.Interior = { KINDS, build, free, nearSpot, tick, drawBack, drawItem, drawFront, fx };
})(window.SK);
