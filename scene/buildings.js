// Scene Kit - buildings. Detailed pixel-art buildings for the places you walk past
// (scene/journey.js). Each one is seen a little from above and from the front-right:
// a lit front, a shaded side wall going back, a roof you can see the top of, real
// shingles, siding, framed windows with sills, a door with a step and a stone footing.
// Every drawer is (g, x, baseY, size, rng, palette, extras) and returns where its
// lights, door and moving parts are, so the day/night cycle and the walkways line up.
(function (SK) {
    'use strict';
    const { lerp, circle, TAU } = SK;
    const R = Math.round;
    const { box, poly, pline } = SK.draw;
    const T = SK.TREES;
    const hexOf = c => '#' + c.map(v => v.toString(16).padStart(2, '0')).join('');
    const mixh = (a, b, t) => hexOf(SK.mixRgb(a, b, t));
    const dk = (c, k = 0.2) => mixh(c, '#1a1626', k);
    const lt = (c, k = 0.2) => mixh(c, '#ffffff', k);
    const WARM = '#ffcf70', COOL = '#e8f4ff';
    const GREEN_BUSH = { dark: '#3a8a34', mid: '#5aae48', berry: '#ff6a8a' };

    // ---------------------------------------------------------------- tiny pixel font for signs
    const FONT = {
        A: ['.X.', 'X.X', 'XXX', 'X.X', 'X.X'], B: ['XX.', 'X.X', 'XX.', 'X.X', 'XX.'],
        F: ['XXX', 'X..', 'XX.', 'X..', 'X..'], L: ['X..', 'X..', 'X..', 'X..', 'XXX'],
        M: ['X...X', 'XX.XX', 'X.X.X', 'X...X', 'X...X'], R: ['XX.', 'X.X', 'XX.', 'X.X', 'X.X'],
        S: ['.XX', 'X..', '.X.', '..X', 'XX.'], T: ['XXX', '.X.', '.X.', '.X.', '.X.'],
        U: ['X.X', 'X.X', 'X.X', 'X.X', 'XXX']
    };
    const textW = str => [...str].reduce((w, ch) => w + (FONT[ch] ? FONT[ch][0].length + 1 : 2), -1);
    function text(g, str, x, y, col) {
        let cx = R(x);
        for (const ch of str) {
            const gl = FONT[ch];
            if (!gl) { cx += 2; continue; }
            gl.forEach((row, j) => { for (let i = 0; i < row.length; i++) if (row[i] === 'X') box(g, cx + i, R(y) + j, 1, 1, col); });
            cx += gl[0].length + 1;
        }
    }
    // a signboard with lettering, centred on cx
    function signboard(g, cx, y, str, bg, fg) {
        const w = textW(str) + 4;
        const x0 = R(cx - w / 2);
        box(g, x0 - 1, y - 1, w + 2, 9, dk(bg, 0.45));
        box(g, x0, y, w, 7, bg);
        box(g, x0, y, w, 1, lt(bg, 0.25));
        text(g, str, x0 + 2, y + 1, fg);
    }

    // ---------------------------------------------------------------- walls
    // A block seen from the front-right: the front face runs x0..x1 from the ground (yb)
    // up to `top`; the right side goes back by (dx, -dy).
    function sideWall(g, x1, yb, top, dx, dy, col, siding) {
        poly(g, [[x1, top], [x1 + dx, top - dy], [x1 + dx, yb - dy + 1], [x1, yb + 1]], col);
        const line = dk(col, 0.12);
        if (siding === 'h') for (let yy = top + 3; yy < yb - 1; yy += 3) pline(g, x1, yy, x1 + dx, yy - dy, line);
        else if (siding === 'v') for (let k = 2; k < dx - 1; k += 3) box(g, x1 + k, top - k * dy / dx + 1, 1, yb - top - 1, line);
        pline(g, x1, top + 1, x1 + dx, top + 1 - dy, dk(col, 0.25));
        pline(g, x1, top + 2, x1 + dx, top + 2 - dy, dk(col, 0.12));
    }
    function frontWall(g, x0, x1, yb, top, col, siding) {
        const w = x1 - x0, line = dk(col, 0.09);
        box(g, x0, top, w, yb - top + 1, col);
        if (siding === 'h') for (let yy = top + 3; yy < yb - 1; yy += 3) box(g, x0, yy, w, 1, line);
        else if (siding === 'v') for (let xx = x0 + 2; xx < x1 - 1; xx += 3) box(g, xx, top, 1, yb - top, line);
        else if (siding === 'brick') {
            for (let yy = top + 2, i = 0; yy < yb - 1; yy += 2, i++) {
                box(g, x0, yy, w, 1, line);
                for (let xx = x0 + (i % 2 ? 1 : 3); xx < x1; xx += 4) box(g, xx, yy - 1, 1, 1, line);
            }
        }
        box(g, x0, top, 1, yb - top + 1, lt(col, 0.35));
        box(g, x1 - 1, top, 1, yb - top + 1, dk(col, 0.14));
        box(g, x0, top, w, 2, dk(col, 0.2));
        box(g, x0, top + 2, w, 1, dk(col, 0.08));
    }
    // stone footing along the bottom of the front and side
    function footing(g, x0, x1, yb, dx, dy, col, h = 3) {
        const w = x1 - x0;
        box(g, x0 - 1, yb - h + 1, w + 1, h, col);
        box(g, x0 - 1, yb - h + 1, w + 1, 1, lt(col, 0.3));
        for (let xx = x0 + 1, i = 0; xx < x1 - 1; xx += 4, i++) box(g, xx, yb - h + 2 + (i % 2), 1, 1, dk(col, 0.3));
        if (dx > 0) poly(g, [[x1, yb - h + 1], [x1 + dx, yb - h + 1 - dy], [x1 + dx, yb + 1 - dy], [x1, yb + 1]], dk(col, 0.22));
    }

    // ---------------------------------------------------------------- roofs
    // A pitched roof with its eaves toward you. The right end is a wall gable, or (hip)
    // a sloped roof face. Returns at(u, f): a point on the front slope (u along the eave,
    // f from the eave up to the ridge).
    function roof(g, o) {
        const { x0, x1, top, dx, dy, rh, ov, col } = o;
        const rdx = dx / 2, rdy = dy / 2;
        const ey = top + 1, ry = R(top - rh - rdy);
        const hi = o.hip ? Math.min(o.hip, (x1 - x0) / 2 - 2) : 0;
        const A = [x0 - ov, ey + 1], Bp = [x1 + ov, ey + 1];
        const D = [x0 - ov + rdx + hi, ry], C = [x1 + ov + rdx - hi, ry];
        const E = [x1 + ov + dx, ey + 1 - dy];
        const edge = dk(col, 0.42);
        if (o.hip) {
            poly(g, [Bp, E, C], dk(col, 0.22));
            const n = Math.floor((Bp[1] - C[1]) / 3);
            if (!o.glass) for (let i = 1; i < n; i++) {
                const f = i / n;
                pline(g, lerp(Bp[0], C[0], f), lerp(Bp[1], C[1], f), lerp(E[0], C[0], f), lerp(E[1], C[1], f), dk(col, 0.34));
            }
            pline(g, E[0], E[1], E[0] - 1, E[1] + 1, edge);
        } else {
            poly(g, [[x1, ey], [x1 + dx, ey - dy], [x1 + rdx, ry + 2]], o.gable || '#c8bca8');
            if (o.vent) { g.fillStyle = dk(o.gable || '#c8bca8', 0.4); circle(g, x1 + rdx, R(lerp(ey - rdy, ry, 0.45)), Math.max(1, dx * 0.1)); }
            pline(g, C[0], C[1], E[0], E[1], dk(col, 0.3), 2);
            pline(g, C[0], C[1] + 2, E[0], E[1] + 1, edge);
        }
        poly(g, [A, Bp, C, D], col);
        const H = A[1] - D[1];
        const at = (u, f) => [lerp(lerp(A[0], Bp[0], u), lerp(D[0], C[0], u), f), lerp(A[1], D[1], f)];
        // the upper part catches the sun
        const m0 = at(0, 0.55), m1 = at(1, 0.55);
        poly(g, [m0, m1, C, D], lt(col, o.snow ? 0.4 : 0.08));
        const line = o.snow ? '#c8d8ec' : dk(col, 0.22);
        if (o.glass) {
            for (let u = 0; u <= 1.001; u += 0.18) { const p0 = at(u, 0), p1 = at(u, 1); pline(g, p0[0], p0[1], p1[0], p1[1], '#ffffff'); }
            const p0 = at(0, 0.5), p1 = at(1, 0.5);
            pline(g, p0[0], p0[1], p1[0], p1[1], '#ffffff');
        } else if (o.thatch) {
            const r = SK.rng(R(x0 * 7 + top));
            for (let yy = R(A[1]) - 2; yy > D[1] + 1; yy -= 2) {
                const f = (A[1] - yy) / H, lx = lerp(A[0], D[0], f), rx = lerp(Bp[0], C[0], f);
                for (let xx = lx + 1 + r() * 2; xx < rx - 1; xx += 2 + r() * 2) box(g, xx, yy, 1, 2, r() < 0.5 ? dk(col, 0.18) : lt(col, 0.14));
            }
        } else {
            const step = o.snow ? 4 : 3;
            const n = Math.floor(H / step);
            for (let i = 1; i <= n; i++) {
                const yy = R(A[1] - i * step);
                if (yy <= D[1] + 1) break;
                const f = (A[1] - yy) / H, lx = lerp(A[0], D[0], f), rx = lerp(Bp[0], C[0], f);
                box(g, lx + 1, yy, rx - lx - 1, 1, line);
                if (!o.snow && !o.smooth) for (let xx = lx + 2 + (i % 2) * 2; xx < rx - 2; xx += 5) box(g, xx, yy + 1, 1, step - 1, line);
            }
        }
        // ridge cap, eave edge and the left rake
        box(g, D[0], ry - 1, C[0] - D[0] + 1, 2, o.snow ? '#ffffff' : dk(col, 0.28));
        box(g, D[0], ry - 1, C[0] - D[0] + 1, 1, lt(col, o.snow ? 0.6 : 0.3));
        box(g, A[0], A[1], Bp[0] - A[0] + 1, 1, edge);
        pline(g, A[0], A[1], D[0], D[1], dk(col, 0.3));
        if (!o.hip) pline(g, Bp[0], Bp[1], C[0], C[1], dk(col, 0.26));
        else pline(g, Bp[0], Bp[1], C[0], C[1], lt(col, 0.12));
        if (o.thatch) {
            // a shaggy fringe hanging below the eave
            const r = SK.rng(R(x1 * 3 + top));
            for (let xx = A[0]; xx <= Bp[0]; xx++) { const l = 1 + Math.floor(r() * 3); box(g, xx, A[1] + 1, 1, l, xx % 2 ? dk(col, 0.25) : dk(col, 0.12)); }
        }
        if (o.snow) {
            box(g, A[0], A[1] - 1, Bp[0] - A[0] + 1, 2, '#ffffff');
            const r = SK.rng(R(x0 * 5 + top));
            for (let xx = A[0] + 1; xx < Bp[0]; xx += 2 + Math.floor(r() * 3)) box(g, xx, A[1] + 1, 1, 1 + Math.floor(r() * 3), '#d8ecff');
        }
        return { at, A, B: Bp, C, D, E, ry };
    }
    // brick chimney standing on the roof; yb is where it meets the roof
    function chimney(g, x, yb, w, h, col, cap) {
        x = R(x); yb = R(yb);
        const top = yb - h;
        box(g, x, top, w, h + 1, col);
        for (let yy = top + 2, i = 0; yy < yb; yy += 2, i++) {
            box(g, x, yy, w, 1, dk(col, 0.2));
            box(g, x + (i % 2 ? 1 : Math.max(1, R(w / 2))), yy - 1, 1, 1, dk(col, 0.2));
        }
        box(g, x, top, 1, h, lt(col, 0.2));
        box(g, x + w - 1, top, 1, h, dk(col, 0.28));
        box(g, x - 1, top - 2, w + 2, 2, cap || '#5a5650');
        box(g, x - 1, top - 2, w + 2, 1, lt(cap || '#5a5650', 0.25));
        box(g, x, yb, w, 1, dk(col, 0.4));
        return [x + w / 2, top - 2];
    }

    // ---------------------------------------------------------------- windows and doors
    function win(g, x, y, w, h, o = {}) {
        x = R(x); y = R(y); w = R(w); h = R(h);
        const frame = o.frame || '#ffffff', glass = o.glass || '#8fd0f0';
        if (o.shutter) {
            const sw = Math.max(2, R(w * 0.38));
            for (const sx of [x - 1 - sw, x + w + 1]) {
                box(g, sx, y - 1, sw, h + 2, o.shutter);
                for (let yy = y; yy < y + h + 1; yy += 2) box(g, sx, yy, sw, 1, dk(o.shutter, 0.22));
                box(g, sx, y - 1, 1, h + 2, lt(o.shutter, 0.2));
            }
        }
        box(g, x - 1, y - 1, w + 2, h + 2, frame);
        box(g, x, y, w, h, glass);
        box(g, x, y, w, Math.max(1, R(h * 0.35)), lt(glass, 0.25));
        if (o.blinds) for (let yy = y + 1; yy < y + h; yy += 2) box(g, x, yy, w, 1, lt(glass, 0.45));
        if (o.shelves) {
            const cols = ['#e8483a', '#ffd23a', '#4ab0e8', '#58c060', '#c58aff'];
            for (let yy = y + 2, j = 0; yy < y + h; yy += 3, j++) {
                box(g, x, yy + 1, w, 1, '#8a6a4a');
                for (let xx = x + 1; xx < x + w - 1; xx += 2) box(g, xx, yy, 1, 1, cols[(xx + j) % cols.length]);
            }
        }
        if (o.curtain) { const cw = Math.max(1, R(w * 0.28)); box(g, x, y, cw, h, o.curtain); box(g, x + w - cw, y, cw, h, o.curtain); }
        if (o.cross !== false && w >= 6) box(g, x + Math.floor(w / 2), y, 1, h, frame);
        if (o.cross !== false && h >= 6) box(g, x, y + Math.floor(h / 2), w, 1, frame);
        if (!o.curtain && !o.shelves) { box(g, x + 1, y + 2, 1, 1, '#ffffff'); box(g, x + 2, y + 1, 1, 1, '#ffffff'); }
        box(g, x - 2, y + h + 1, w + 4, 1, o.sill || frame);
        box(g, x - 1, y + h + 2, w + 2, 1, 'rgba(0,0,0,0.16)');
        if (o.flowers) {
            box(g, x - 1, y + h + 2, w + 2, 2, '#8a5a34');
            box(g, x - 1, y + h + 2, w + 2, 1, '#a8744a');
            const fc = ['#ff5a6a', '#ffd84a', '#ff9ad5', '#ffffff'];
            for (let xx = x - 1; xx < x + w + 1; xx++) {
                box(g, xx, y + h + 1, 1, 1, xx % 2 ? '#3f8a2e' : '#58a83e');
                if ((xx + y) % 3 === 0) box(g, xx, y + h, 1, 1, fc[(xx >> 1) % fc.length]);
            }
        }
        return [x + w / 2, y + h / 2];
    }
    function door(g, x, yb, w, h, o = {}) {
        x = R(x); w = R(w); h = R(h); yb = R(yb);
        const col = o.col || '#8a5232', frame = o.frame || '#ffffff';
        box(g, x - 1, yb - h - 1, w + 2, h + 1, frame);
        box(g, x, yb - h, w, h, col);
        if (o.glass) {
            box(g, x + 1, yb - h + 1, w - 2, R(h * 0.32), o.glass);
            box(g, x + 1, yb - h + 1, 1, 1, '#ffffff');
        } else if (w >= 5 && h >= 9) {
            box(g, x + 1, yb - h + 2, w - 2, R(h * 0.3), dk(col, 0.18));
            box(g, x + 1, yb - R(h * 0.52), w - 2, R(h * 0.34), dk(col, 0.18));
        }
        box(g, x, yb - h, 1, h, lt(col, 0.18));
        box(g, x + w - 2, yb - R(h * 0.48), 1, 1, '#ffd23a');
        const step = o.step || '#aaa69c';
        box(g, x - 2, yb - 1, w + 4, 2, step);
        box(g, x - 2, yb - 1, w + 4, 1, lt(step, 0.3));
    }
    // automatic glass doors (Pokemon Center, Mart, lab)
    function glassDoors(g, x, yb, w, h, frame, glass) {
        x = R(x); w = R(w); h = R(h);
        box(g, x - 1, yb - h - 1, w + 2, h + 1, frame);
        box(g, x, yb - h, w, h, glass);
        box(g, x, yb - h, w, R(h * 0.3), lt(glass, 0.3));
        box(g, x + Math.floor(w / 2), yb - h, 1, h, frame);
        for (const px of [x + 1, x + Math.floor(w / 2) + 2]) { pline(g, px, yb - 3, px + 3, yb - h + 2, lt(glass, 0.55)); }
        box(g, x - 3, yb - 1, w + 6, 2, '#b8b4ac');
        box(g, x - 3, yb - 1, w + 6, 1, '#d8d4cc');
    }
    function dormer(g, cx, yb, w, h, P) {
        const x0 = R(cx - w / 2);
        yb = R(yb);
        box(g, x0, yb - h, w, h + 1, P.wall);
        box(g, x0 + w - 1, yb - h, 1, h + 1, dk(P.wall, 0.15));
        win(g, x0 + 2, yb - h + 2, w - 4, h - 3, { frame: P.trim, glass: P.glass, cross: w >= 8 });
        const peak = R(w * 0.5);
        poly(g, [[x0 - 2, yb - h + 1], [x0 + w / 2, yb - h - peak], [x0 + w + 2, yb - h + 1]], P.roof);
        pline(g, x0 - 2, yb - h + 1, x0 + w / 2, yb - h - peak, dk(P.roof, 0.35));
        pline(g, x0 + w / 2, yb - h - peak, x0 + w + 2, yb - h + 1, dk(P.roof, 0.35));
        box(g, x0 - 1, yb + 1, w + 2, 1, dk(P.roof, 0.4));
    }
    function pokeball(g, cx, cy, r) {
        g.fillStyle = '#2a2a34'; circle(g, cx, cy, r + 1);
        g.fillStyle = '#ffffff'; circle(g, cx, cy, r);
        g.save();
        g.beginPath(); g.rect(cx - r - 2, cy - r - 2, r * 2 + 4, r + 2); g.clip();
        g.fillStyle = '#e8403a'; circle(g, cx, cy, r);
        g.restore();
        box(g, cx - r, cy - 0.5, r * 2, Math.max(1, r * 0.22), '#2a2a34');
        g.fillStyle = '#2a2a34'; circle(g, cx, cy, Math.max(1.5, r * 0.36));
        g.fillStyle = '#ffffff'; circle(g, cx, cy, Math.max(1, r * 0.22));
        box(g, cx - r * 0.55, cy - r * 0.62, 1, 1, '#ffb4a8');
    }
    function lamp(g, x, y, h, post) {
        box(g, x, y - h, 1, h + 1, post || '#3a3a44');
        box(g, x - 1, y - h - 3, 3, 3, '#ffe08a');
        box(g, x - 2, y - h - 4, 5, 1, post || '#3a3a44');
        return [x, y - h - 2];
    }
    function bushRow(g, xs, yb, s, r, pal) {
        for (const bx of xs) T.bush(g, bx, yb + 1, s, r, pal || GREEN_BUSH);
    }

    // ================================================================ the buildings
    const BLD = SK.BUILDINGS = {
        // a family house: siding, shingle roof with a dormer and a brick chimney,
        // shuttered windows with flower boxes and a little porch roof over the door
        house(g, x, y, s, r, p = {}, ex = {}) {
            const P = Object.assign({ wall: '#f4ead2', roof: '#d24a3c', trim: '#ffffff', door: '#8a5232', stone: '#a29c90', glass: '#8fd0f0', chimney: '#a8563e', shutter: null }, p);
            if (p.window) P.glass = p.window;
            if (p.wallDark) P.side = p.wallDark;
            const w = R(s), hw = R(s * 0.42), dx = R(s * 0.3), dy = R(s * 0.2), rh = R(s * 0.3), ov = Math.max(2, R(s * 0.05));
            const x0 = R(x - (w + dx) / 2), x1 = x0 + w, yb = R(y), top = yb - hw;
            sideWall(g, x1, yb, top, dx, dy, P.side || dk(P.wall, 0.22), 'h');
            frontWall(g, x0, x1, yb, top, P.wall, 'h');
            footing(g, x0, x1, yb, dx, dy, P.stone);
            const rf = roof(g, { x0, x1, top, dx, dy, rh, ov, col: P.roof, gable: dk(P.wall, 0.26), vent: true });
            const lights = [];
            const [cx, cy] = rf.at(0.78, 0.7);
            const cw = Math.max(3, R(s * 0.09));
            const smoke = chimney(g, cx - cw / 2, cy + 1, cw, R(s * 0.22), P.chimney);
            if (s >= 34) {
                const [mx, my] = rf.at(0.3, 0.2);
                const dw = Math.max(7, R(s * 0.17));
                dormer(g, mx, my, dw, Math.max(6, R(s * 0.13)), P);
                lights.push([mx - x, my - R(s * 0.07) - y, s * 0.18, WARM]);
            }
            // side window
            const sw = Math.max(3, R(dx * 0.34)), sx = R(x1 + dx * 0.36), swy = R(top + hw * 0.3 - dy * 0.4);
            win(g, sx, swy, sw, Math.max(4, R(hw * 0.32)), { frame: lt(P.trim, 0), glass: dk(P.glass, 0.15), cross: false });
            const dw = Math.max(4, R(s * 0.14)), dh = Math.max(7, R(hw * 0.66));
            const doorX = R(x0 + w * 0.5 - dw / 2);
            door(g, doorX, yb, dw, dh, { col: P.door, frame: P.trim });
            // porch roof over the door
            const pt = yb - dh - 3;
            poly(g, [[doorX - 3, pt + 1], [doorX + dw / 2, pt - R(dw * 0.45)], [doorX + dw + 3, pt + 1]], P.roof);
            box(g, doorX - 3, pt + 1, dw + 7, 1, dk(P.roof, 0.42));
            box(g, doorX - 2, pt + 2, 1, 2, P.trim); box(g, doorX + dw + 1, pt + 2, 1, 2, P.trim);
            lights.push([doorX + dw / 2 - x, pt + 3 - y, s * 0.16, WARM]);
            const ww = Math.max(4, R(s * 0.15)), wh = Math.max(4, R(hw * 0.38)), wy = top + R(hw * 0.27);
            for (const u of [0.2, 0.8]) {
                const c = win(g, x0 + w * u - ww / 2, wy, ww, wh, { frame: P.trim, glass: P.glass, shutter: P.shutter, flowers: ex.flowers !== false });
                lights.push([c[0] - x, c[1] - y, Math.max(7, ww * 1.4), WARM]);
            }
            if (ex.bushes !== false) bushRow(g, [x0 + 2, x1 - 2], yb, Math.max(4, s * 0.12), r, P.bush);
            return { lights, smoke: [smoke[0] - x, smoke[1] - y], door: doorX + dw / 2 - x, doorW: dw, foundation: { width: w, dx, dy }, foot: (w + dx) / 2 + 2 };
        },

        // Professor's lab: a long white building with a blue band, slate hip roof with
        // solar panels, a satellite dish and antenna, glass entrance with a LAB sign and
        // a greenhouse wing full of plants
        lab(g, x, y, s, r, p = {}) {
            const P = Object.assign({ wall: '#f4f2ec', roof: '#5b7391', trim: '#e8ecf0', accent: '#3f78b8', stone: '#8e96a0', glass: '#9fd8f4', frame: '#5a6a80' }, p);
            const gw = R(s * 0.46), w = R(s * 1.4), hw = R(s * 0.44), dx = R(s * 0.32), dy = R(s * 0.22), rh = R(s * 0.2);
            const total = gw + w + dx;
            const gx0 = R(x - total / 2), x0 = gx0 + gw, x1 = x0 + w, yb = R(y), top = yb - hw;
            // greenhouse wing (drawn first; the lab covers its back end)
            const gh = R(hw * 0.74), gtop = yb - gh;
            box(g, gx0, gtop, gw + 2, gh + 1, '#d8f0ec');
            const rr = SK.rng(77);
            for (let i = 0; i < 7; i++) {
                const px = gx0 + 3 + rr() * (gw - 4), py = yb - 3 - rr() * gh * 0.45, pr = 2 + rr() * Math.max(2, s * 0.05);
                g.fillStyle = i % 2 ? '#4f9a3c' : '#68b84c'; circle(g, px, py, pr);
                if (i % 3 === 0) box(g, px, py - pr + 1, 1, 1, '#ff7aa0');
            }
            box(g, gx0, gtop, gw + 2, R(gh * 0.3), 'rgba(255,255,255,0.35)');
            for (let xx = gx0; xx <= gx0 + gw; xx += Math.max(4, R(gw / 5))) box(g, xx, gtop, 1, gh + 1, '#ffffff');
            box(g, gx0, gtop + R(gh * 0.45), gw + 2, 1, '#ffffff');
            box(g, gx0, gtop, gw + 2, 1, '#ffffff');
            box(g, gx0 - 1, yb - 1, gw + 3, 2, P.stone);
            roof(g, { x0: gx0, x1: x0 + 2, top: gtop, dx: R(dx * 0.8), dy: R(dy * 0.8), rh: R(s * 0.12), ov: 1, col: '#c8ecee', gable: '#b8e2e6', glass: true });
            // main block
            sideWall(g, x1, yb, top, dx, dy, dk(P.wall, 0.2), 'none');
            frontWall(g, x0, x1, yb, top, P.wall, 'none');
            box(g, x0, top + R(hw * 0.14), w, 2, P.accent);
            pline(g, x1, top + R(hw * 0.14), x1 + dx, top + R(hw * 0.14) - dy, dk(P.accent, 0.2), 2);
            footing(g, x0, x1, yb, dx, dy, P.stone);
            const rf = roof(g, { x0, x1, top, dx, dy, rh, ov: 2, col: P.roof, hip: R(s * 0.22), smooth: true });
            // solar panels
            for (const [u0, u1] of [[0.12, 0.34], [0.38, 0.6]]) {
                const a = rf.at(u0, 0.18), b = rf.at(u1, 0.18), c = rf.at(u1, 0.78), d = rf.at(u0, 0.78);
                poly(g, [a, b, c, d], '#c8ccd4');
                const i0 = rf.at(u0 + 0.01, 0.24), i1 = rf.at(u1 - 0.01, 0.24), i2 = rf.at(u1 - 0.01, 0.72), i3 = rf.at(u0 + 0.01, 0.72);
                poly(g, [i0, i1, i2, i3], '#2a3c6e');
                for (let k = 1; k < 4; k++) { const q0 = rf.at(lerp(u0, u1, k / 4), 0.24), q1 = rf.at(lerp(u0, u1, k / 4), 0.72); pline(g, q0[0], q0[1], q1[0], q1[1], '#5a74b0'); }
                const m0 = rf.at(u0, 0.48), m1 = rf.at(u1, 0.48);
                pline(g, m0[0], m0[1], m1[0], m1[1], '#5a74b0');
            }
            // satellite dish
            const [sx, sy] = rf.at(0.8, 0.62);
            box(g, sx, sy - 4, 1, 5, '#6a7080');
            g.fillStyle = '#5a6070';
            g.beginPath(); g.ellipse(sx, sy - 6, Math.max(3, s * 0.07), Math.max(2, s * 0.04), -0.6, 0, TAU); g.fill();
            g.fillStyle = '#eef2f6';
            g.beginPath(); g.ellipse(sx - 0.5, sy - 6.5, Math.max(2.5, s * 0.065), Math.max(1.5, s * 0.033), -0.6, 0, TAU); g.fill();
            pline(g, sx, sy - 6, sx + 3, sy - 9, '#6a7080');
            // antenna mast
            const [ax, ay] = rf.at(0.66, 0.9);
            const ah = R(s * 0.2);
            box(g, ax, ay - ah, 1, ah, '#7a8090');
            box(g, ax - 2, ay - ah + 3, 5, 1, '#7a8090');
            box(g, ax - 1, ay - ah + 6, 3, 1, '#7a8090');
            // entrance: glass doors under a canopy with the sign
            const dw = Math.max(8, R(s * 0.24)), dh = Math.max(8, R(hw * 0.66));
            const dX = R(x0 + w * 0.6 - dw / 2);
            glassDoors(g, dX, yb, dw, dh, P.frame, P.glass);
            const ct = yb - dh - 4;
            box(g, dX - 4, ct, dw + 8, 3, '#dfe4ea');
            box(g, dX - 4, ct, dw + 8, 1, '#ffffff');
            box(g, dX - 4, ct + 3, dw + 8, 1, '#9aa4b0');
            box(g, dX - 3, ct + 4, 1, dh + 3, '#b8c0ca'); box(g, dX + dw + 2, ct + 4, 1, dh + 3, '#b8c0ca');
            signboard(g, dX + dw / 2, ct - 9, 'LAB', '#2e4a78', '#ffffff');
            // windows with blinds
            const lights = [[dX + dw / 2 - x, yb - dh / 2 - y, s * 0.22, COOL]];
            const ww = Math.max(6, R(s * 0.2)), wh = Math.max(5, R(hw * 0.36)), wy = top + R(hw * 0.32);
            for (const u of [0.13, 0.36, 0.88]) {
                const c = win(g, x0 + w * u - ww / 2, wy, ww, wh, { frame: P.trim, glass: P.glass, blinds: true, sill: '#c8ccd4' });
                lights.push([c[0] - x, c[1] - y, ww, COOL]);
            }
            const sw = Math.max(3, R(dx * 0.34));
            win(g, x1 + dx * 0.36, wy - dy * 0.42, sw, wh, { frame: P.trim, glass: dk(P.glass, 0.15), cross: false, blinds: true });
            lights.push([gx0 + gw / 2 - x, gtop + gh / 2 - y, gw * 0.6, '#c8ffb0']);
            bushRow(g, [x0 + 3, x0 + w * 0.36, x1 - 3], yb, Math.max(4, s * 0.11), r, P.bush);
            return { lights, door: dX + dw / 2 - x, doorW: dw, blink: [ax - x, ay - ah - 1 - y], foundation: { width: gw + w, dx, dy }, foot: total / 2 + 2 };
        },

        // Pokemon Center: red hip roof with a big Poke Ball, white walls with a red band,
        // automatic glass doors under a canopy
        center(g, x, y, s, r, p = {}) {
            const P = Object.assign({ wall: '#f8f4ec', roof: '#e2483a', trim: '#ffffff', stone: '#b4aca0', glass: '#a8e8ff', frame: '#5a6272' }, p);
            const w = R(s * 1.36), hw = R(s * 0.46), dx = R(s * 0.3), dy = R(s * 0.2), rh = R(s * 0.24);
            const x0 = R(x - (w + dx) / 2), x1 = x0 + w, yb = R(y), top = yb - hw;
            sideWall(g, x1, yb, top, dx, dy, dk(P.wall, 0.2), 'none');
            frontWall(g, x0, x1, yb, top, P.wall, 'none');
            const band = top + R(hw * 0.58);
            box(g, x0, band, w, 3, '#e2483a'); box(g, x0, band, w, 1, '#ff7a6a');
            pline(g, x1, band + 1, x1 + dx, band + 1 - dy, '#b8382c', 3);
            footing(g, x0, x1, yb, dx, dy, P.stone);
            const rf = roof(g, { x0, x1, top, dx, dy, rh, ov: 2, col: P.roof, hip: R(s * 0.2), smooth: true });
            const [bx, by] = rf.at(0.5, 0.5);
            pokeball(g, bx, by, Math.max(3, R(s * 0.1)));
            const dw = Math.max(8, R(s * 0.3)), dh = Math.max(8, R(hw * 0.68));
            const dX = R(x0 + w / 2 - dw / 2);
            glassDoors(g, dX, yb, dw, dh, P.frame, P.glass);
            const ct = yb - dh - 4;
            box(g, dX - 5, ct, dw + 10, 3, '#e2483a');
            box(g, dX - 5, ct, dw + 10, 1, '#ff8a7a');
            box(g, dX - 5, ct + 3, dw + 10, 1, '#a8301e');
            const lights = [[dX + dw / 2 - x, yb - dh / 2 - y, s * 0.3, '#fff2c8']];
            const ww = Math.max(5, R(s * 0.16)), wh = Math.max(5, R(hw * 0.3)), wy = top + R(hw * 0.2);
            for (const u of [0.13, 0.3, 0.7, 0.87]) {
                const c = win(g, x0 + w * u - ww / 2, wy, ww, wh, { frame: P.trim, glass: P.glass });
                lights.push([c[0] - x, c[1] - y, ww * 1.2, WARM]);
            }
            win(g, x1 + dx * 0.36, wy - dy * 0.42, Math.max(3, R(dx * 0.34)), wh, { frame: P.trim, glass: dk(P.glass, 0.15), cross: false });
            bushRow(g, [x0 + 3, dX - 6, dX + dw + 6, x1 - 3], yb, Math.max(4, s * 0.1), r, P.bush);
            return { lights, door: dX + dw / 2 - x, doorW: dw, foundation: { width: w, dx, dy }, foot: (w + dx) / 2 + 2 };
        },

        // Poke Mart: blue roof, MART sign, shop windows with stocked shelves
        mart(g, x, y, s, r, p = {}) {
            const P = Object.assign({ wall: '#f4f0e6', roof: '#3a78d0', trim: '#ffffff', stone: '#a8a294', glass: '#b8ecff', frame: '#4a5466' }, p);
            const w = R(s * 1.12), hw = R(s * 0.44), dx = R(s * 0.28), dy = R(s * 0.19), rh = R(s * 0.22);
            const x0 = R(x - (w + dx) / 2), x1 = x0 + w, yb = R(y), top = yb - hw;
            sideWall(g, x1, yb, top, dx, dy, dk(P.wall, 0.2), 'h');
            frontWall(g, x0, x1, yb, top, P.wall, 'h');
            footing(g, x0, x1, yb, dx, dy, P.stone);
            roof(g, { x0, x1, top, dx, dy, rh, ov: 2, col: P.roof, hip: R(s * 0.18) });
            const dw = Math.max(7, R(s * 0.24)), dh = Math.max(8, R(hw * 0.64));
            const dX = R(x0 + w * 0.5 - dw / 2);
            glassDoors(g, dX, yb, dw, dh, P.frame, P.glass);
            signboard(g, x0 + w / 2, top + 3, 'MART', '#2a64c0', '#ffffff');
            const lights = [[dX + dw / 2 - x, yb - dh / 2 - y, s * 0.24, '#fff2c8']];
            const ww = Math.max(6, R(s * 0.22)), wh = Math.max(6, R(hw * 0.36)), wy = yb - R(hw * 0.62);
            for (const u of [0.18, 0.82]) {
                const c = win(g, x0 + w * u - ww / 2, wy, ww, wh, { frame: P.trim, glass: P.glass, shelves: true, cross: false });
                lights.push([c[0] - x, c[1] - y, ww, WARM]);
            }
            // striped awnings over the shop windows
            for (const u of [0.18, 0.82]) {
                const ax = R(x0 + w * u - ww / 2 - 2), aw = ww + 4, ay = wy - 5;
                for (let i = 0; i < aw; i++) box(g, ax + i, ay, 1, 3, (i >> 1) % 2 ? '#ffffff' : '#3a78d0');
                box(g, ax, ay + 3, aw, 1, '#2a5aa0');
            }
            bushRow(g, [x0 + 2, x1 - 2], yb, Math.max(4, s * 0.1), r, P.bush);
            return { lights, door: dX + dw / 2 - x, doorW: dw, foundation: { width: w, dx, dy }, foot: (w + dx) / 2 + 2 };
        },

        // a red gambrel barn with white trim, X-braced doors, a hayloft and a silo
        barn(g, x, y, s, r, p = {}, ex = {}) {
            const P = Object.assign({ wall: '#c23b2c', trim: '#f4efe2', roof: '#5e4b4b', stone: '#9a948a' }, p);
            const w = R(s * 0.9), hw = R(s * 0.4), dx = R(s * 0.46), dy = R(s * 0.3);
            const h1 = R(s * 0.2), h2 = R(s * 0.13), a = R(w * 0.16);
            const x0 = R(x - (w + dx) / 2), x1 = x0 + w, xc = x0 + w / 2, yb = R(y), top = yb - hw;
            if (ex.silo !== false) silo(g, x1 + R(dx * 0.62), yb - R(dy * 0.72), s, P);
            sideWall(g, x1, yb, top, dx, dy, dk(P.wall, 0.24), 'v');
            for (const k of [0.3, 0.72]) {
                const wx = R(x1 + dx * k - 2), wy = R(top + hw * 0.28 - dy * k);
                box(g, wx - 1, wy - 1, 6, 6, P.trim); box(g, wx, wy, 4, 4, '#3a2418');
                pline(g, wx, wy, wx + 3, wy + 3, P.trim); pline(g, wx + 3, wy, wx, wy + 3, P.trim);
            }
            const ov = 2;
            const q0 = [x1 + ov, top + 1], q1 = [x1 - a + 1, top - h1], q2 = [xc, top - h1 - h2];
            const back = q => [q[0] + dx, q[1] - dy];
            poly(g, [q0, q1, back(q1), back(q0)], dk(P.roof, 0.06));
            poly(g, [q1, q2, back(q2), back(q1)], lt(P.roof, 0.14));
            for (const [pa, pb, n] of [[q0, q1, 4], [q1, q2, 3]]) {
                for (let i = 1; i < n; i++) {
                    const qa = [lerp(pa[0], pb[0], i / n), lerp(pa[1], pb[1], i / n)], qb = back(qa);
                    pline(g, qa[0], qa[1], qb[0], qb[1], dk(P.roof, 0.24));
                }
            }
            pline(g, q2[0], q2[1], back(q2)[0], back(q2)[1], lt(P.roof, 0.35));
            pline(g, q1[0], q1[1], back(q1)[0], back(q1)[1], dk(P.roof, 0.3));
            pline(g, q0[0], q0[1], back(q0)[0], back(q0)[1], dk(P.roof, 0.45));
            // gable front
            const prof = [[x0, yb + 1], [x0, top], [x0 + a, top - h1], [xc, top - h1 - h2], [x1 - a, top - h1], [x1, top], [x1, yb + 1]];
            poly(g, prof, P.wall);
            const topAt = xx => {
                for (let i = 1; i < 6; i++) {
                    const [ax, ay] = prof[i], [bx, by] = prof[i + 1];
                    if (xx >= ax && xx <= bx && bx > ax) return lerp(ay, by, (xx - ax) / (bx - ax));
                }
                return top;
            };
            for (let xx = x0 + 2; xx < x1 - 1; xx += 3) { const t0 = R(topAt(xx)) + 2; box(g, xx, t0, 1, yb - t0, dk(P.wall, 0.14)); }
            const edge = [[x0 - ov, top + 2], [x0 + a, top - h1 - 1], [xc, top - h1 - h2 - 1], [x1 - a, top - h1 - 1], [x1 + ov, top + 2]];
            for (let i = 0; i < 4; i++) {
                pline(g, edge[i][0], edge[i][1], edge[i + 1][0], edge[i + 1][1], dk(P.roof, 0.3), 2);
                pline(g, edge[i][0], edge[i][1] + 2, edge[i + 1][0], edge[i + 1][1] + 2, P.trim);
            }
            box(g, x0, top, 1, hw + 1, P.trim); box(g, x1 - 1, top, 1, hw + 1, dk(P.trim, 0.2));
            box(g, x0, top, w, 1, P.trim);
            // big doors
            const dw = R(w * 0.5), dh = R(hw * 0.82), d0 = R(xc - dw / 2), dTop = yb - dh;
            box(g, d0 - 1, dTop - 1, dw + 2, dh + 1, P.trim);
            const leaf = Math.floor(dw / 2);
            for (const lx of [d0, d0 + dw - leaf]) {
                box(g, lx, dTop, leaf, dh, dk(P.wall, 0.12));
                box(g, lx, dTop, leaf, 1, P.trim); box(g, lx, yb - 1, leaf, 1, P.trim);
                box(g, lx, dTop, 1, dh, P.trim); box(g, lx + leaf - 1, dTop, 1, dh, P.trim);
                pline(g, lx + 1, dTop + 1, lx + leaf - 2, yb - 2, P.trim);
                pline(g, lx + leaf - 2, dTop + 1, lx + 1, yb - 2, P.trim);
            }
            box(g, d0 - 3, dTop - 3, dw + 6, 1, '#4a4a50');
            // hayloft
            const lw = Math.max(5, R(w * 0.22)), lh = Math.max(5, R(h1 * 0.75)), lx = R(xc - lw / 2), ly = R(top - h1 * 0.85);
            box(g, lx - 1, ly - 1, lw + 2, lh + 2, P.trim);
            box(g, lx, ly, lw, lh, '#3a2418');
            for (let xx = lx; xx < lx + lw; xx++) box(g, xx, ly + lh - 1 - ((xx * 7) % 3 === 0 ? 1 : 0), 1, 2, xx % 2 ? '#e8c050' : '#d8a838');
            box(g, xc - 1, ly - 5, 2, 3, '#4a3a2a');
            box(g, xc, ly - 2, 1, 1, '#9aa0a8');
            footing(g, x0, x1, yb, dx, dy, P.stone, 2);
            return { lights: [[xc - x, ly + lh / 2 - y, s * 0.16, WARM], [xc - x, dTop + dh * 0.4 - y, s * 0.2, WARM]], door: xc - x, doorW: dw * 0.8, foundation: { width: w, dx, dy }, foot: (w + dx) / 2 + 2 };
        },

        // Dutch windmill: brick base with a gallery, shingled wooden tower, boat cap.
        // The sails turn in the animation (meta.hub).
        windmill(g, x, y, s, r, p = {}) {
            const P = Object.assign({ stone: '#b8a48e', wood: '#efe4cc', cap: '#5a3e2e', trim: '#ffffff', door: '#6a4428', glass: '#9fd8ff' }, p);
            const yb = R(y), bh = R(s * 0.22), bw = R(s * 0.5);
            const th = R(s * 0.48), tb = R(s * 0.38), tt = R(s * 0.24);
            facets(g, x, yb, bh, bw, R(bw * 0.92), P.stone, 2);
            const sy = yb - bh;
            facets(g, x, sy, th, tb, tt, P.wood, 3);
            // windows on the tower
            for (const k of [0.25, 0.62]) {
                const wy = R(sy - th * k), ww = Math.max(3, R(s * 0.06));
                box(g, x - ww / 2 - 1, wy - 1, ww + 2, ww + 3, P.trim);
                box(g, x - ww / 2, wy, ww, ww + 1, P.glass);
                box(g, x - ww / 2, wy, ww, 1, '#ffffff');
            }
            // gallery
            const gw = bw + R(s * 0.12);
            box(g, x - gw / 2, sy - 1, gw, 2, '#6a4a2a');
            box(g, x - gw / 2, sy - 1, gw, 1, '#8a6a42');
            for (let xx = R(x - gw / 2); xx <= x + gw / 2; xx += 3) box(g, xx, sy - 5, 1, 4, '#5a3a22');
            box(g, x - gw / 2, sy - 5, gw, 1, '#7a5432');
            pline(g, x - gw / 2 + 1, sy + 1, x - bw / 2 + 2, sy + bh * 0.5, '#5a3a22');
            pline(g, x + gw / 2 - 1, sy + 1, x + bw / 2 - 2, sy + bh * 0.5, '#5a3a22');
            // cap
            const ty = sy - th;
            const cw = tt + R(s * 0.08);
            poly(g, [[x - cw / 2, ty + 1], [x - cw * 0.42, ty - s * 0.08], [x - cw * 0.15, ty - s * 0.15], [x + cw * 0.2, ty - s * 0.15], [x + cw * 0.46, ty - s * 0.07], [x + cw / 2, ty + 1]], P.cap);
            poly(g, [[x + cw * 0.05, ty - s * 0.15], [x + cw * 0.2, ty - s * 0.15], [x + cw * 0.46, ty - s * 0.07], [x + cw / 2, ty + 1], [x + cw * 0.1, ty + 1]], dk(P.cap, 0.25));
            for (let k = 1; k < 4; k++) box(g, x - cw * 0.4, R(ty - k * s * 0.035), cw * 0.8, 1, dk(P.cap, 0.18));
            box(g, x - cw / 2, ty, cw, 1, dk(P.cap, 0.4));
            box(g, x - cw * 0.3, R(ty - s * 0.13), cw * 0.3, 1, lt(P.cap, 0.3));
            // door
            const dw = Math.max(4, R(s * 0.1)), dh = Math.max(6, R(bh * 0.8));
            door(g, R(x - dw / 2), yb, dw, dh, { col: P.door, frame: '#8a7a68' });
            const hubY = R(ty - s * 0.08);
            return { hub: [0, hubY - y, R(s * 0.6)], lights: [[0, R(sy - th * 0.25) - y, s * 0.14, WARM], [0, yb - dh / 2 - y, s * 0.14, WARM]], door: 0, doorW: dw, foot: gw / 2 + 2 };
        },

        // log cabin: stacked logs with round ends, a stone chimney, warm lit windows with
        // curtains, a firewood stack; snowy roof and icicles when p.snow
        cabin(g, x, y, s, r, p = {}) {
            const P = Object.assign({ log: '#9a6438', roof: p.snow ? '#eef4fc' : '#4e6a3a', stone: '#8e8a86', door: '#5a3420', glass: '#ffd86a', curtain: '#c8503a' }, p);
            const w = R(s * 0.92), hw = R(s * 0.4), dx = R(s * 0.3), dy = R(s * 0.2), rh = R(s * 0.32), ov = Math.max(2, R(s * 0.06));
            const x0 = R(x - (w + dx) / 2), x1 = x0 + w, yb = R(y), top = yb - hw;
            // side logs
            const side = dk(P.log, 0.24);
            poly(g, [[x1, top], [x1 + dx, top - dy], [x1 + dx, yb - dy + 1], [x1, yb + 1]], side);
            for (let yy = top + 2; yy < yb; yy += 3) { pline(g, x1, yy, x1 + dx, yy - dy, dk(side, 0.3)); pline(g, x1, yy - 2, x1 + dx, yy - 2 - dy, lt(side, 0.12)); }
            // front logs
            for (let yy = top; yy <= yb; yy += 3) {
                box(g, x0, yy, w, 3, P.log);
                box(g, x0, yy, w, 1, lt(P.log, 0.2));
                box(g, x0, yy + 2, w, 1, dk(P.log, 0.3));
            }
            box(g, x0, top, w, 2, dk(P.log, 0.35));
            const rf = roof(g, { x0, x1, top, dx, dy, rh, ov, col: P.roof, gable: dk(P.log, 0.3), snow: !!p.snow });
            // log ends at the corners
            for (let yy = top + 2; yy < yb; yy += 3) for (const cx of [x0, x1]) {
                g.fillStyle = '#c8945a'; circle(g, cx, yy + 0.5, 1.5);
                box(g, cx, yy, 1, 1, '#7a4a2a');
            }
            // stone chimney on the right
            const [cx, cy] = rf.at(0.82, 0.6);
            const smoke = chimney(g, cx - 2, cy + 1, Math.max(4, R(s * 0.1)), R(s * 0.26), P.stone, '#4a4644');
            if (p.snow) box(g, smoke[0] - 3, smoke[1], 6, 1, '#ffffff');
            // door and lantern
            const dw = Math.max(4, R(s * 0.15)), dh = Math.max(7, R(hw * 0.7));
            const dX = R(x0 + w * 0.62 - dw / 2);
            door(g, dX, yb, dw, dh, { col: P.door, frame: '#4a2a18', step: '#7a6a5a' });
            for (let yy = yb - dh + 1; yy < yb - 1; yy += 2) box(g, dX + 1, yy, dw - 2, 1, dk(P.door, 0.2));
            const [lx, ly] = [dX + dw + 3, yb - dh + 2];
            box(g, lx, ly - 1, 1, 2, '#2a2a30'); box(g, lx - 1, ly + 1, 3, 3, '#ffe08a'); box(g, lx - 1, ly + 4, 3, 1, '#2a2a30');
            const lights = [[lx - x, ly + 2 - y, s * 0.18, WARM]];
            const ww = Math.max(5, R(s * 0.17)), wh = Math.max(5, R(hw * 0.4));
            const c = win(g, x0 + w * 0.24 - ww / 2, top + R(hw * 0.28), ww, wh, { frame: '#5a3a22', glass: P.glass, curtain: P.curtain, sill: '#7a5432' });
            lights.push([c[0] - x, c[1] - y, ww * 1.5, WARM]);
            if (p.snow) box(g, c[0] - ww / 2 - 2, c[1] + wh / 2 + 1, ww + 4, 1, '#ffffff');
            // firewood stack
            const fx = x0 - R(s * 0.16), fw = R(s * 0.14), fh = R(hw * 0.45);
            box(g, fx - 1, yb - fh - 2, fw + 2, 2, p.snow ? '#ffffff' : '#5a3a22');
            for (let yy = yb - fh; yy < yb; yy += 2) for (let xx = fx + ((yy >> 1) % 2); xx < fx + fw; xx += 2) {
                box(g, xx, yy, 2, 2, '#b07a48'); box(g, xx, yy, 1, 1, '#d8a870');
            }
            if (p.snow) {
                for (let xx = x0 - 2; xx < x1 + dx; xx += 3) { g.fillStyle = '#f4f8ff'; circle(g, xx, yb + 1 - (xx > x1 ? (xx - x1) * dy / dx : 0), 2); }
            } else bushRow(g, [x1 - 3], yb, Math.max(4, s * 0.11), r, P.bush || { dark: '#2f6a2c', mid: '#46883c' });
            return { lights, smoke: [smoke[0] - x, smoke[1] - y], door: dX + dw / 2 - x, doorW: dw, foundation: { width: w, dx, dy }, foot: (w + dx) / 2 + R(s * 0.16) };
        },

        // A-frame ski lodge: steep snowy roof down to the ground, a tall glass gable
        // and a balcony
        lodge(g, x, y, s, r, p = {}) {
            const P = Object.assign({ wood: '#8a5432', roof: '#d6e2f0', glass: '#ffd86a', frame: '#4a2a18' }, p);
            const w = R(s * 1.0), dx = R(s * 0.26), dy = R(s * 0.17), H = R(s * 0.92), knee = R(s * 0.08);
            const x0 = R(x - (w + dx) / 2), x1 = x0 + w, xc = x0 + w / 2, yb = R(y);
            const apex = [xc, yb - H];
            const back = q => [q[0] + dx, q[1] - dy];
            // right roof plane, snowy
            const e0 = [x1 + 3, yb - knee + 1], e1 = [apex[0] + 1, apex[1] - 2];
            poly(g, [e0, e1, back(e1), back(e0)], P.roof);
            for (let i = 1; i < 7; i++) {
                const q = [lerp(e0[0], e1[0], i / 7), lerp(e0[1], e1[1], i / 7)], qb = back(q);
                pline(g, q[0], q[1], qb[0], qb[1], i % 2 ? '#c8d8ec' : '#dce8f6');
            }
            // the lower half of the slope sits in shade
            poly(g, [e0, [lerp(e0[0], e1[0], 0.35), lerp(e0[1], e1[1], 0.35)], back([lerp(e0[0], e1[0], 0.35), lerp(e0[1], e1[1], 0.35)]), back(e0)], 'rgba(120,150,190,0.25)');
            poly(g, [[x1 + 3, yb - knee + 1], [x1 + 3 + dx, yb - knee + 1 - dy], [x1 + 3 + dx, yb - knee + 3 - dy], [x1 + 3, yb - knee + 3]], '#9ab0c8');
            pline(g, e1[0], e1[1], back(e1)[0], back(e1)[1], '#ffffff', 2);
            // front gable
            const front = [[x0, yb + 1], [x0, yb - knee], apex, [x1, yb - knee], [x1, yb + 1]];
            poly(g, front, P.wood);
            for (let xx = x0 + 2; xx < x1 - 1; xx += 3) {
                const t0 = R(yb - knee - (H - knee) * (1 - Math.abs(xx - xc) / (w / 2))) + 2;
                box(g, xx, t0, 1, yb - t0, dk(P.wood, 0.15));
            }
            // tall glass gable
            const gi = R(s * 0.12), gy0 = R(yb - H + s * 0.2), gy1 = R(yb - H * 0.42);
            const gl = q => R(xc - (w / 2) * ((q - (yb - H)) / (H - knee)) + gi);
            const gr = q => R(xc + (w / 2) * ((q - (yb - H)) / (H - knee)) - gi);
            for (let yy = gy0; yy < gy1; yy++) {
                const l = gl(yy), rr = gr(yy);
                if (rr - l < 1) continue;
                box(g, l, yy, rr - l, 1, (yy - gy0) < (gy1 - gy0) * 0.3 ? lt(P.glass, 0.25) : P.glass);
            }
            for (let xx = R(xc - w * 0.3); xx <= xc + w * 0.3; xx += Math.max(4, R(w * 0.12))) box(g, xx, gy0, 1, gy1 - gy0, P.frame);
            box(g, gl(gy1), gy1 - 1, gr(gy1) - gl(gy1), 1, P.frame);
            box(g, gl(R((gy0 + gy1) / 2)), R((gy0 + gy1) / 2), gr(R((gy0 + gy1) / 2)) - gl(R((gy0 + gy1) / 2)), 1, P.frame);
            // balcony
            const by = gy1 + 1, bw = R(w * 0.86);
            box(g, xc - bw / 2, by, bw, 2, '#6a4024');
            box(g, xc - bw / 2, by - 4, bw, 1, '#5a3420');
            for (let xx = R(xc - bw / 2); xx <= xc + bw / 2; xx += 2) box(g, xx, by - 4, 1, 4, '#5a3420');
            box(g, xc - bw / 2, by - 5, bw, 1, '#ffffff');
            // roof edges
            pline(g, x0 - 3, yb - knee + 2, apex[0], apex[1] - 2, '#5a3a24', 2);
            pline(g, apex[0], apex[1] - 2, x1 + 3, yb - knee + 2, '#5a3a24', 2);
            pline(g, x0 - 3, yb - knee, apex[0], apex[1] - 4, '#ffffff', 2);
            pline(g, apex[0], apex[1] - 4, x1 + 3, yb - knee, '#ffffff', 2);
            // door + windows below the balcony
            const dw = Math.max(5, R(s * 0.14)), dh = Math.max(7, R((yb - by) * 0.7));
            door(g, R(xc - dw / 2), yb, dw, dh, { col: '#5a3420', frame: P.frame, glass: P.glass, step: '#9aa8b8' });
            const ww = Math.max(4, R(s * 0.11)), wy = R(by + (yb - by) * 0.25);
            const lights = [[0, (gy0 + gy1) / 2 - y, s * 0.35, WARM], [0, yb - dh / 2 - y, s * 0.16, WARM]];
            for (const u of [-0.3, 0.3]) {
                const c = win(g, xc + w * u - ww / 2, wy, ww, Math.max(4, R((yb - by) * 0.4)), { frame: P.frame, glass: P.glass, curtain: '#c8503a', sill: '#ffffff' });
                lights.push([c[0] - x, c[1] - y, ww * 1.5, WARM]);
            }
            for (let xx = x0 - 3; xx < x1 + dx; xx += 3) { g.fillStyle = '#f4f8ff'; circle(g, xx, yb + 1 - (xx > x1 ? (xx - x1) * dy / dx : 0), 2); }
            return { lights, door: xc - x, doorW: dw, foundation: { width: w, dx, dy }, foot: (w + dx) / 2 + 2 };
        },

        // marsh house on stilts: plank walls, thatched roof with a shaggy fringe, a deck,
        // ladder, hanging lantern and a fishing net
        stilthut(g, x, y, s, r, p = {}) {
            const P = Object.assign({ wood: '#8a7450', thatch: '#a89858', post: '#4a3a26', deck: '#7a6444' }, p);
            const lift = R(s * 0.3), w = R(s * 0.8), hw = R(s * 0.34), dx = R(s * 0.24), dy = R(s * 0.16), rh = R(s * 0.32), ov = R(s * 0.08);
            const x0 = R(x - (w + dx) / 2), x1 = x0 + w, y0 = R(y), yb = y0 - lift, top = yb - hw;
            for (const k of [0.15, 0.85]) box(g, R(x0 + dx + w * k - 1), yb - dy, 2, lift + dy + 1, dk(P.post, 0.3));
            for (const k of [0.04, 0.5, 0.96]) {
                const px = R(x0 + w * k - 1);
                box(g, px, yb, 2, lift + 1, P.post); box(g, px, yb, 1, lift + 1, lt(P.post, 0.22));
                box(g, px - 1, y0 - 1, 4, 2, '#3a4a3a');
            }
            pline(g, x0 + 1, yb + 2, x0 + w * 0.5, y0 - 2, dk(P.post, 0.1));
            pline(g, x1 - 1, yb + 2, x0 + w * 0.5, y0 - 2, dk(P.post, 0.1));
            // deck
            poly(g, [[x1 + 3, yb], [x1 + 3 + dx, yb - dy], [x1 + 3 + dx, yb - dy + 2], [x1 + 3, yb + 2]], dk(P.deck, 0.2));
            box(g, x0 - 4, yb, w + 7, 2, P.deck); box(g, x0 - 4, yb, w + 7, 1, lt(P.deck, 0.2));
            for (let xx = x0 - 4; xx < x1 + 3; xx += 3) box(g, xx, yb + 1, 1, 1, dk(P.deck, 0.3));
            sideWall(g, x1, yb - 1, top, dx, dy, dk(P.wood, 0.24), 'v');
            frontWall(g, x0, x1, yb - 1, top, P.wood, 'v');
            roof(g, { x0, x1, top, dx, dy, rh, ov, col: P.thatch, gable: dk(P.wood, 0.32), thatch: true });
            // round window + door
            const wr = Math.max(2, R(s * 0.05)), wx = R(x0 + w * 0.26), wy = R(top + hw * 0.45);
            g.fillStyle = '#5a4a30'; circle(g, wx, wy, wr + 1);
            g.fillStyle = '#ffd86a'; circle(g, wx, wy, wr);
            box(g, wx - wr, wy, wr * 2, 1, '#5a4a30'); box(g, wx, wy - wr, 1, wr * 2, '#5a4a30');
            const dw = Math.max(4, R(s * 0.13)), dh = Math.max(6, R(hw * 0.72)), dX = R(x0 + w * 0.64 - dw / 2);
            box(g, dX - 1, yb - dh - 2, dw + 2, dh + 1, '#4a3a22');
            box(g, dX, yb - dh - 1, dw, dh, '#2a2014');
            box(g, dX, yb - dh - 1, dw, R(dh * 0.4), '#8a3a2a');
            for (let xx = dX; xx < dX + dw; xx += 2) box(g, xx, yb - dh - 1 + R(dh * 0.4), 1, 1, '#8a3a2a');
            // ladder
            const lx = x1 + 1;
            box(g, lx, yb + 1, 1, lift, '#6a5434'); box(g, lx + 3, yb + 1, 1, lift, '#6a5434');
            for (let yy = yb + 3; yy < y0; yy += 3) box(g, lx, yy, 4, 1, '#8a7048');
            // lantern hanging from the eave
            const hx = x0 - 2, hy = top + 3;
            box(g, hx, top + 1, 1, 3, '#2a2a30'); box(g, hx - 1, hy + 1, 3, 3, '#ffd06a'); box(g, hx - 1, hy + 4, 3, 1, '#2a2a30');
            // net
            const nx = R(x1 + dx * 0.2), ny = R(top + hw * 0.25 - dy * 0.2), nw = R(dx * 0.6), nh = R(hw * 0.5);
            for (let i = 0; i <= nw; i += 3) { pline(g, nx + i, ny - i * dy / dx, nx + i + 2, ny + nh - i * dy / dx, '#c8c0a0'); pline(g, nx + i + 2, ny - i * dy / dx, nx + i, ny + nh - i * dy / dx, '#c8c0a0'); }
            return { lights: [[hx - x, hy + 2 - y, s * 0.25, WARM], [wx - x, wy - y, s * 0.14, WARM], [dX + dw / 2 - x, yb - dh / 2 - y, s * 0.12, WARM]], foot: (w + dx) / 2 + 4 };
        },

        // beach surf shack: bamboo walls, thatched roof with a SURF sign, a counter
        // under a striped awning, surfboards and a tiki torch
        hut(g, x, y, s, r, p = {}) {
            const P = Object.assign({ bamboo: '#d8b878', thatch: '#d8b860', awning: '#e8483a' }, p);
            const w = R(s * 0.95), hw = R(s * 0.4), dx = R(s * 0.26), dy = R(s * 0.18), rh = R(s * 0.28), ov = R(s * 0.08);
            const x0 = R(x - (w + dx) / 2), x1 = x0 + w, yb = R(y), top = yb - hw;
            const side = dk(P.bamboo, 0.24);
            poly(g, [[x1, top], [x1 + dx, top - dy], [x1 + dx, yb - dy + 1], [x1, yb + 1]], side);
            for (let k = 0; k < dx; k += 2) box(g, x1 + k, top - k * dy / dx + 1, 1, hw - 1, k % 4 ? dk(side, 0.1) : lt(side, 0.08));
            for (let xx = x0; xx < x1; xx += 2) {
                const c = (xx >> 1) % 2 ? P.bamboo : dk(P.bamboo, 0.1);
                box(g, xx, top, 2, hw + 1, c);
                box(g, xx, top, 1, hw + 1, lt(c, 0.15));
                for (let yy = top + 3 + ((xx >> 1) % 3); yy < yb; yy += 6) box(g, xx, yy, 2, 1, dk(P.bamboo, 0.35));
            }
            const rf = roof(g, { x0, x1, top, dx, dy, rh, ov, col: P.thatch, gable: dk(P.bamboo, 0.3), thatch: true });
            const [sx, sy] = rf.at(0.5, 0.42);
            signboard(g, sx, R(sy) - 3, 'SURF', '#2a7ac0', '#ffe680');
            // counter window
            const cw = R(w * 0.55), ch = R(hw * 0.42), cx0 = R(x0 + w * 0.08), cy0 = top + R(hw * 0.22);
            box(g, cx0 - 1, cy0 - 1, cw + 2, ch + 2, '#8a5a34');
            box(g, cx0, cy0, cw, ch, '#3a2818');
            const cols = ['#ff7a5a', '#ffd23a', '#7ad0ff', '#7ae07a'];
            for (let xx = cx0 + 2; xx < cx0 + cw - 1; xx += 3) { box(g, xx, cy0 + ch - 4, 1, 3, cols[(xx >> 1) % 4]); box(g, xx, cy0 + 2, 2, 1, '#6a4a2a'); }
            box(g, cx0 - 2, cy0 + ch, cw + 4, 2, '#a8744a'); box(g, cx0 - 2, cy0 + ch, cw + 4, 1, '#c89060');
            // awning
            for (let i = -2; i < cw + 2; i++) {
                const c = (i >> 1) % 2 ? '#ffffff' : P.awning;
                box(g, cx0 + i, cy0 - 4, 1, 4, c);
            }
            box(g, cx0 - 2, cy0, cw + 4, 1, dk(P.awning, 0.4));
            // door
            const dw = Math.max(4, R(s * 0.12)), dh = Math.max(6, R(hw * 0.7)), dX = R(x0 + w * 0.78 - dw / 2);
            box(g, dX - 1, yb - dh - 1, dw + 2, dh + 1, '#6a4428'); box(g, dX, yb - dh, dw, dh, '#3a2818');
            // surfboards
            const boards = ['#ff6a4a', '#3ab0e8', '#ffd23a'];
            boards.forEach((c, i) => {
                const bx = x1 + R(dx * 0.2) + i * Math.max(3, R(s * 0.07)), bh = R(hw * (1.05 - i * 0.08));
                g.fillStyle = dk(c, 0.3); SK.ellipse(g, bx + 0.5, yb - bh / 2, Math.max(1.5, s * 0.035) + 0.6, bh / 2 + 0.6);
                g.fillStyle = c; SK.ellipse(g, bx, yb - bh / 2, Math.max(1.5, s * 0.035), bh / 2);
                box(g, bx, yb - bh + 2, 1, bh - 4, '#ffffff');
            });
            // tiki torch
            const tx = x0 - R(s * 0.12);
            box(g, tx, yb - R(hw * 0.9), 1, R(hw * 0.9) + 1, '#6a4428');
            box(g, tx - 1, yb - R(hw * 0.9) - 2, 3, 3, '#8a5a34');
            box(g, tx, yb - R(hw * 0.9) - 4, 1, 2, '#ffb03a');
            return { lights: [[cx0 + cw / 2 - x, cy0 + ch / 2 - y, s * 0.3, WARM], [tx - x, yb - R(hw * 0.9) - 4 - y, s * 0.22, '#ffb060']], foundation: { width: w, dx, dy }, foot: (w + dx) / 2 + R(s * 0.12) };
        },

        // ranger lookout tower: braced timber legs, a ladder, a glassed-in cabin with a
        // railing and a green pyramid roof, and a flag
        lookout(g, x, y, s, r, p = {}) {
            const P = Object.assign({ wood: '#8a5a34', roof: '#3f7a3a', wall: '#a8744a', glass: '#bfe8ff' }, p);
            const yb = R(y), H = R(s * 0.66), lw = R(s * 0.48), tw = R(s * 0.36), dx = R(s * 0.18), dy = R(s * 0.12);
            const deckY = yb - H;
            const dark = dk(P.wood, 0.3);
            for (const sgn of [-1, 1]) pline(g, x + sgn * lw / 2 + dx, yb - dy, x + sgn * tw / 2 + dx, deckY - dy, dark, 2);
            for (let k = 0; k < 2; k++) {
                const ya = lerp(yb, deckY, k * 0.5) - dy, yb2 = lerp(yb, deckY, k * 0.5 + 0.5) - dy;
                const ha = lerp(lw, tw, k * 0.5) / 2, hb = lerp(lw, tw, k * 0.5 + 0.5) / 2;
                pline(g, x - ha + dx, ya, x + hb + dx, yb2, dark); pline(g, x + ha + dx, ya, x - hb + dx, yb2, dark);
            }
            for (const sgn of [-1, 1]) pline(g, x + sgn * lw / 2, yb, x + sgn * tw / 2, deckY, P.wood, 2);
            for (let k = 0; k < 2; k++) {
                const ya = lerp(yb, deckY, k * 0.5), yb2 = lerp(yb, deckY, k * 0.5 + 0.5);
                const ha = lerp(lw, tw, k * 0.5) / 2, hb = lerp(lw, tw, k * 0.5 + 0.5) / 2;
                pline(g, x - ha, ya, x + hb, yb2, lt(P.wood, 0.1)); pline(g, x + ha, ya, x - hb, yb2, lt(P.wood, 0.1));
                box(g, x - hb, R(yb2), hb * 2, 1, dk(P.wood, 0.15));
            }
            box(g, x - 3, deckY, 1, H, '#6a4a2a'); box(g, x + 1, deckY, 1, H, '#6a4a2a');
            for (let yy = deckY + 2; yy < yb; yy += 3) box(g, x - 3, yy, 5, 1, '#9a6a3a');
            // deck + cabin
            const cw = tw + 6, ch = R(s * 0.2), cx0 = R(x - cw / 2), cx1 = cx0 + cw, ctop = deckY - ch;
            poly(g, [[cx1 + 3, deckY], [cx1 + 3 + dx, deckY - dy], [cx1 + 3 + dx, deckY - dy + 2], [cx1 + 3, deckY + 2]], dk(P.wood, 0.3));
            sideWall(g, cx1, deckY, ctop, dx, dy, dk(P.wall, 0.24), 'v');
            frontWall(g, cx0, cx1, deckY, ctop, P.wall, 'v');
            box(g, cx0 + 1, ctop + 3, cw - 2, R(ch * 0.42), P.glass);
            box(g, cx0 + 1, ctop + 3, cw - 2, 1, '#ffffff');
            for (let xx = cx0 + 4; xx < cx1 - 1; xx += 4) box(g, xx, ctop + 3, 1, R(ch * 0.42), P.wall);
            pline(g, cx1 + 1, ctop + 3, cx1 + dx - 1, ctop + 3 - dy, lt(P.glass, 0), 3);
            box(g, cx0 - 3, deckY, cw + 6, 2, P.wood); box(g, cx0 - 3, deckY, cw + 6, 1, lt(P.wood, 0.2));
            box(g, cx0 - 3, deckY - 4, cw + 6, 1, '#6a4a2a');
            for (let xx = cx0 - 3; xx <= cx1 + 3; xx += 3) box(g, xx, deckY - 4, 1, 4, '#6a4a2a');
            const rf = roof(g, { x0: cx0, x1: cx1, top: ctop, dx, dy, rh: R(s * 0.16), ov: 3, col: P.roof, hip: R(cw * 0.42) });
            const [fx, fy] = rf.at(0.5, 1);
            box(g, fx, fy - R(s * 0.18), 1, R(s * 0.18), '#5a3a22');
            poly(g, [[fx + 1, fy - R(s * 0.18)], [fx + 1 + R(s * 0.12), fy - R(s * 0.15)], [fx + 1, fy - R(s * 0.12)]], '#e8483a');
            return { lights: [[x - x, ctop + 3 + ch * 0.2 - y, s * 0.22, WARM]], foot: lw / 2 + dx / 2 + 2 };
        },

        // striped lighthouse with a gallery and glass lantern room, plus the keeper's cottage
        lighthouse(g, x, y, s, r, p = {}) {
            const yb = R(y), H = R(s * 0.98), bw = R(s * 0.26), tw = R(s * 0.17);
            const cottage = BLD.house(g, x - R(s * 0.3), yb, R(s * 0.34), r, { wall: '#f6f2ea', roof: '#3a6ab0', trim: '#ffffff', glass: '#9fd8ff' }, { flowers: false, bushes: false });
            box(g, x - bw / 2 - 2, yb - 2, bw + 4, 3, '#8a8e96');
            for (let yy = 0; yy < H; yy++) {
                const k = yy / H, half = lerp(bw / 2, tw / 2, k), band = Math.floor(k * 6) % 2 === 1;
                const base = band ? '#d8403a' : '#f6f2ea';
                const xl = x - half, ww = half * 2;
                box(g, xl, yb - yy - 1, ww, 1, base);
                box(g, xl, yb - yy - 1, Math.max(1, ww * 0.18), 1, lt(base, 0.3));
                box(g, xl + ww * 0.6, yb - yy - 1, ww * 0.4, 1, dk(base, 0.14));
                box(g, xl + ww * 0.84, yb - yy - 1, ww * 0.16, 1, dk(base, 0.3));
            }
            for (const k of [0.3, 0.55, 0.78]) box(g, x - 1, R(yb - H * k), 2, 3, '#2a3240');
            const dw = Math.max(4, R(s * 0.08)), dh = Math.max(6, R(s * 0.12));
            door(g, R(x - dw / 2), yb, dw, dh, { col: '#3a4a6a', frame: '#c8c4bc', step: '#8a8e96' });
            const gy = yb - H;
            box(g, x - tw / 2 - 3, gy - 2, tw + 6, 3, '#3a3a44');
            box(g, x - tw / 2 - 3, gy - 2, tw + 6, 1, '#5a5a66');
            for (let xx = R(x - tw / 2 - 3); xx <= x + tw / 2 + 3; xx += 2) box(g, xx, gy - 6, 1, 4, '#3a3a44');
            box(g, x - tw / 2 - 3, gy - 6, tw + 6, 1, '#3a3a44');
            const lh = R(s * 0.12), lw = tw - 2, ly = gy - 2 - lh;
            box(g, x - lw / 2, ly, lw, lh, '#fff2a8');
            box(g, x - lw / 2, ly, lw, R(lh * 0.4), '#fffad8');
            for (let xx = R(x - lw / 2); xx <= x + lw / 2; xx += 3) box(g, xx, ly, 1, lh, '#3a3a44');
            g.fillStyle = '#c8302a';
            g.beginPath(); g.ellipse(x, ly + 1, lw / 2 + 2, R(s * 0.08), 0, Math.PI, 0); g.fill();
            box(g, x - lw / 2 - 2, ly, lw + 4, 1, '#8a2018');
            box(g, x - lw * 0.25, ly - R(s * 0.06), 2, 1, '#ff7a6a');
            box(g, x, ly - R(s * 0.08) - 4, 1, 4, '#3a3a44');
            g.fillStyle = '#3a3a44'; circle(g, x + 0.5, ly - R(s * 0.08) - 1, 1.5);
            const lights = [[0, ly + lh / 2 - y, s * 0.38, '#fff2a8'], ...cottage.lights.map(l => [l[0] - R(s * 0.3), l[1], l[2], l[3]])];
            return { beam: [0, ly + lh / 2 - y], lights, door: 0, doorW: dw, foot: R(s * 0.32) };
        },

        // steel lattice storm tower with platforms, a control hut and a red beacon
        stormtower(g, x, y, s, r, p = {}) {
            const yb = R(y), H = R(s * 1.25), w = R(s * 0.38), c = '#4a5058', c2 = '#6a7078';
            for (const sgn of [-1, 1]) pline(g, x + sgn * w / 2 + 3, yb - 2, x + sgn * w * 0.12 + 3, yb - H - 2, '#3a4048', 2);
            for (const sgn of [-1, 1]) pline(g, x + sgn * w / 2, yb + 1, x + sgn * w * 0.12, yb - H, c, 2);
            for (let k = 0.04; k < 0.92; k += 0.11) {
                const y0 = yb - H * k, y1 = yb - H * (k + 0.11);
                const h0 = lerp(w / 2, w * 0.12, k), h1 = lerp(w / 2, w * 0.12, k + 0.11);
                pline(g, x - h0, y0, x + h1, y1, c2); pline(g, x + h0, y0, x - h1, y1, c2);
                box(g, x - h0, R(y0), h0 * 2, 1, c);
            }
            for (const k of [0.38, 0.7]) {
                const py = R(yb - H * k), ph = lerp(w / 2, w * 0.12, k) + 3;
                box(g, x - ph, py, ph * 2 + 1, 2, '#5a6068'); box(g, x - ph, py - 3, ph * 2 + 1, 1, '#7a8088');
                for (let xx = R(x - ph); xx <= x + ph; xx += 3) box(g, xx, py - 3, 1, 3, '#7a8088');
            }
            box(g, x - w * 0.3, yb - H - s * 0.1, w * 0.6, s * 0.1, '#6a7078');
            box(g, x - w * 0.3, yb - H - s * 0.1, w * 0.6, 1, '#8a9098');
            box(g, x - 0.5, yb - H - s * 0.36, 1, s * 0.26, '#9aa0a8');
            for (let k = 1; k < 4; k++) box(g, x - 2, R(yb - H - s * 0.1 - k * s * 0.06), 4, 1, '#9aa0a8');
            // control hut at the foot
            const hw2 = R(s * 0.5), hx0 = R(x + w * 0.4), hh = R(s * 0.24), hd = R(s * 0.16), hdy = R(s * 0.1);
            sideWall(g, hx0 + hw2, yb, yb - hh, hd, hdy, '#4a5048', 'none');
            frontWall(g, hx0, hx0 + hw2, yb, yb - hh, '#6a7068', 'none');
            poly(g, [[hx0 - 1, yb - hh], [hx0 + hw2 + 1, yb - hh], [hx0 + hw2 + 1 + hd, yb - hh - hdy], [hx0 - 1 + hd, yb - hh - hdy]], '#3a403a');
            box(g, hx0 - 1, yb - hh - 1, hw2 + 2, 2, '#8a9088');
            for (let i = 0; i < hw2; i++) box(g, hx0 + i, yb - 4, 1, 2, (i >> 1) % 2 ? '#2a2a2a' : '#ffd23a');
            box(g, hx0 + 3, yb - hh + 4, R(hw2 * 0.3), R(hh * 0.3), '#7aff9a');
            box(g, hx0 + R(hw2 * 0.6), yb - R(hh * 0.7), R(hw2 * 0.22), R(hh * 0.7), '#3a4048');
            return { beacon: [0, R(yb - H - s * 0.36) - y], lights: [[hx0 + 3 + hw2 * 0.15 - x, yb - hh + 6 - y, s * 0.16, '#7aff9a']], foot: w / 2 + hw2 + 4 };
        },

        // the humming generator: a concrete plant with vents, pipes, warning stripes,
        // a roof fan and a crackling coil
        // Rocket hideout: a squat concrete bunker with a red band, a big R badge, red-lit
        // slit windows, a steel door, a radar mast with a beacon and a wire fence
        hideout(g, x, y, s, r, p = {}) {
            const P = Object.assign({ wall: '#5c5a68', roof: '#34323e', mark: '#d8282e' }, p);
            const w = R(s * 1.05), hw = R(s * 0.42), dx = R(s * 0.28), dy = R(s * 0.18);
            const x0 = R(x - (w + dx) / 2), x1 = x0 + w, yb = R(y), top = yb - hw;
            sideWall(g, x1, yb, top, dx, dy, dk(P.wall, 0.32), 'none');
            frontWall(g, x0, x1, yb, top, P.wall, 'none');
            for (let xx = x0 + R(w / 4); xx < x1 - 2; xx += R(w / 4)) box(g, xx, top + 3, 1, hw - 3, dk(P.wall, 0.14));
            poly(g, [[x0 - 1, top], [x1 + 1, top], [x1 + 1 + dx, top - dy], [x0 - 1 + dx, top - dy]], P.roof);
            box(g, x0 - 1, top - 1, w + 2, 2, lt(P.roof, 0.22));
            pline(g, x1 + 1, top - 1, x1 + 1 + dx, top - 1 - dy, lt(P.roof, 0.22), 2);
            // red band along the front
            const by = top + R(hw * 0.16);
            box(g, x0, by, w, 2, P.mark); box(g, x0, by, w, 1, lt(P.mark, 0.25));
            // the R badge
            const k = Math.max(1, R(s * 0.045)), gw = 3 * k, gh = 5 * k;
            const bx = R(x0 + w * 0.2), bcy = R(top + hw * 0.55), rad = Math.max(gh * 0.7, 4);
            g.fillStyle = '#1e1c24'; circle(g, bx, bcy, rad + 1);
            g.fillStyle = '#f2f2f2'; circle(g, bx, bcy, rad);
            FONT.R.forEach((row, j) => { for (let i = 0; i < 3; i++) if (row[i] === 'X') box(g, bx - R(gw / 2) + i * k, bcy - R(gh / 2) + j * k, k, k, P.mark); });
            // slit windows glowing red
            const lights = [];
            const ww = Math.max(4, R(w * 0.16)), wy = top + R(hw * 0.36);
            for (const u of [0.48, 0.8]) {
                const wx = R(x0 + w * u - ww / 2);
                box(g, wx - 1, wy - 1, ww + 2, 4, '#1e1c24'); box(g, wx, wy, ww, 2, '#ff4a3a'); box(g, wx, wy, ww, 1, '#ffa08a');
                lights.push([wx + ww / 2 - x, wy + 1 - y, Math.max(7, ww * 1.3), '#ff5a4a']);
            }
            // steel door with a lamp
            const dw = Math.max(5, R(s * 0.15)), dh = Math.max(8, R(hw * 0.56)), dX = R(x0 + w * 0.64 - dw / 2);
            box(g, dX - 1, yb - dh - 1, dw + 2, dh + 1, '#1e1c24'); box(g, dX, yb - dh, dw, dh, '#6e6e7c');
            box(g, dX, yb - dh, dw, 1, '#9090a0'); box(g, dX + R(dw / 2), yb - dh, 1, dh, '#4e4e5c');
            for (let yy = yb - dh + 2; yy < yb - 1; yy += 3) box(g, dX + 1, yy, dw - 2, 1, '#5e5e6c');
            box(g, dX - 3, yb - 1, dw + 6, 2, '#4a4852'); box(g, dX - 3, yb - 1, dw + 6, 1, '#6a6872');
            lights.push([dX + dw / 2 - x, yb - dh - 3 - y, s * 0.14, '#ffcf70']);
            box(g, dX + R(dw / 2) - 1, yb - dh - 3, 3, 2, '#ffe08a');
            // radar mast on the roof
            const mx = R(x1 - w * 0.12 + dx / 2), my = R(top - dy / 2), mh = R(s * 0.55);
            box(g, mx, my - mh, 1, mh, '#2a2830');
            for (let yy = my - mh + 3; yy < my; yy += 4) pline(g, mx - 2, yy, mx + 2, yy + 3, '#3a3840');
            g.fillStyle = '#8a8896'; SK.ellipse(g, mx - R(s * 0.08), my - R(mh * 0.6), s * 0.07, s * 0.035);
            // wire fence on the left
            const fx0 = x0 - R(s * 0.32);
            for (let xx = fx0; xx < x0 - 1; xx += 3) box(g, xx, yb - R(s * 0.2), 1, R(s * 0.2) + 1, '#4a4852');
            for (const fy of [0.18, 0.1]) pline(g, fx0, yb - R(s * fy), x0 - 1, yb - R(s * fy), '#7a7888');
            for (let xx = fx0 + 1; xx < x0 - 1; xx += 2) box(g, xx, yb - R(s * 0.2) - 1, 1, 1, '#9a98a8');
            return { lights, beacon: [mx - x, my - mh - 1 - y], door: dX + dw / 2 - x, doorW: dw, foot: (w + dx) / 2 + R(s * 0.32) };
        },

        machine(g, x, y, s, r, p = {}) {
            const P = Object.assign({ wall: '#8a8a7e', roof: '#5a5a50' }, p);
            const w = R(s * 0.95), hw = R(s * 0.42), dx = R(s * 0.26), dy = R(s * 0.17);
            const x0 = R(x - (w + dx) / 2), x1 = x0 + w, yb = R(y), top = yb - hw;
            // pipes on the left
            box(g, x0 - R(s * 0.18), yb - R(hw * 0.7), R(s * 0.18), 3, '#9a9488');
            box(g, x0 - R(s * 0.18), yb - R(hw * 0.7), 3, R(hw * 0.7), '#9a9488');
            box(g, x0 - R(s * 0.18), yb - R(hw * 0.7), R(s * 0.18), 1, '#bab4a8');
            sideWall(g, x1, yb, top, dx, dy, dk(P.wall, 0.24), 'none');
            frontWall(g, x0, x1, yb, top, P.wall, 'none');
            for (let xx = x0 + R(w / 3); xx < x1 - 2; xx += R(w / 3)) box(g, xx, top + 3, 1, hw - 3, dk(P.wall, 0.15));
            poly(g, [[x0 - 1, top], [x1 + 1, top], [x1 + 1 + dx, top - dy], [x0 - 1 + dx, top - dy]], P.roof);
            box(g, x0 - 1, top - 1, w + 2, 2, '#a8a89c');
            pline(g, x1 + 1, top - 1, x1 + 1 + dx, top - 1 - dy, '#a8a89c', 2);
            // roof fan
            const fx = R(x0 + w * 0.35 + dx / 2), fy = R(top - dy / 2);
            g.fillStyle = '#3a3a34'; SK.ellipse(g, fx, fy, s * 0.12, s * 0.06);
            g.fillStyle = '#6a6a60'; SK.ellipse(g, fx, fy, s * 0.1, s * 0.045);
            pline(g, fx - s * 0.08, fy, fx + s * 0.08, fy, '#3a3a34'); pline(g, fx, fy - s * 0.035, fx, fy + s * 0.035, '#3a3a34');
            // vents
            for (const u of [0.12, 0.56]) {
                const vx = R(x0 + w * u), vw = R(w * 0.3), vh = R(hw * 0.36), vy = top + R(hw * 0.2);
                box(g, vx - 1, vy - 1, vw + 2, vh + 2, '#5a5a50'); box(g, vx, vy, vw, vh, '#2a2a26');
                for (let yy = vy + 1; yy < vy + vh; yy += 2) box(g, vx, yy, vw, 1, '#6a6a60');
            }
            // warning stripes and screen
            for (let i = 0; i < w; i++) box(g, x0 + i, yb - 4, 1, 3, ((i + 2) >> 1) % 2 ? '#2a2a26' : '#ffd23a');
            box(g, x0 + R(w * 0.14), yb - R(hw * 0.4), R(w * 0.22), R(hw * 0.2), '#1e2a1e');
            box(g, x0 + R(w * 0.14) + 1, yb - R(hw * 0.4) + 1, R(w * 0.22) - 2, 1, '#7aff9a');
            // coil on the roof
            const cx = R(x1 - w * 0.12 + dx / 2), cy = R(top - dy / 2), chh = R(s * 0.28);
            box(g, cx - 1, cy - chh, 3, chh, '#7a6a5a');
            for (let yy = cy - chh + 2; yy < cy - 1; yy += 2) box(g, cx - 2, yy, 5, 1, '#c8803a');
            g.fillStyle = '#c8ccd4'; circle(g, cx + 0.5, cy - chh - 2, Math.max(2, s * 0.05));
            g.fillStyle = '#ffffff'; circle(g, cx - 0.5, cy - chh - 3, 1);
            // cable to a pole
            const px = x1 + dx + R(s * 0.2);
            box(g, px, yb - R(s * 0.5), 1, R(s * 0.5) + 1, '#5a4a3a');
            box(g, px - 3, yb - R(s * 0.48), 7, 1, '#5a4a3a');
            pline(g, cx, cy - chh * 0.6, px, yb - R(s * 0.48), '#2a2a26');
            return { coil: [cx - x, cy - chh - 2 - y], screen: [x0 + R(w * 0.14) - x, yb - R(hw * 0.4) - y], lights: [[x0 + R(w * 0.25) - x, yb - R(hw * 0.3) - y, s * 0.2, '#7aff9a']], foot: (w + dx) / 2 + R(s * 0.2) };
        },

        // igloo built from snow blocks, with an entrance tunnel and warm light inside
        igloo(g, x, y, s, r, p = {}) {
            const yb = R(y), rx = R(s * 0.55), ry = R(s * 0.45);
            const cols = ['#ffffff', '#eaf2fc', '#d2e0f0', '#b8cce4'];
            for (let yy = 0; yy < ry; yy++) {
                const half = rx * Math.sqrt(1 - (yy / ry) ** 2);
                const xl = x - half, w = half * 2;
                box(g, xl, yb - yy, w, 1, cols[1]);
                box(g, xl, yb - yy, w * 0.22, 1, cols[0]);
                box(g, xl + w * 0.62, yb - yy, w * 0.38, 1, cols[2]);
                box(g, xl + w * 0.86, yb - yy, w * 0.14, 1, cols[3]);
            }
            for (let yy = 3, i = 0; yy < ry - 1; yy += 4, i++) {
                const half = rx * Math.sqrt(1 - (yy / ry) ** 2);
                box(g, x - half + 1, yb - yy, half * 2 - 2, 1, '#a8bcd4');
                const n = Math.max(2, Math.floor(half / 4));
                for (let k = 0; k < n; k++) {
                    const bx = x - half + (k + (i % 2) * 0.5) * (half * 2 / n);
                    box(g, bx, yb - yy - 3, 1, 3, '#b8cce0');
                }
            }
            // entrance tunnel
            const ex = R(x - s * 0.08), tr = R(s * 0.2), th = R(s * 0.24);
            for (let yy = 0; yy < th; yy++) {
                const half = tr * Math.sqrt(1 - (yy / th) ** 2);
                box(g, ex - half, yb - yy + 1, half * 2, 1, yy % 3 === 0 ? '#c8d8ea' : '#f0f6fe');
                box(g, ex + half * 0.5, yb - yy + 1, half * 0.5, 1, '#c8d8ea');
            }
            g.fillStyle = '#2a3a5a';
            g.beginPath(); g.ellipse(ex, yb + 1, tr * 0.55, th * 0.62, 0, Math.PI, 0); g.fill();
            g.fillStyle = '#ffb860';
            g.beginPath(); g.ellipse(ex, yb + 1, tr * 0.3, th * 0.3, 0, Math.PI, 0); g.fill();
            return { lights: [[ex - x, yb - th * 0.2 - y, s * 0.3, WARM]], foot: rx + 2 };
        },

        // camping tent seen at an angle: a ridge running back, an open flap, guy lines
        tent(g, x, y, s, r, p = {}) {
            const col = p.tent || '#e0702a', dark = p.dark || dk(col, 0.25);
            const w = R(s * 1.0), h = R(s * 0.62), dx = R(s * 0.42), dy = R(s * 0.24);
            const x0 = R(x - (w + dx) / 2), xc = x0 + w / 2, x1 = x0 + w, yb = R(y);
            const apex = [xc, yb - h], back = q => [q[0] + dx, q[1] - dy];
            poly(g, [[x1 + 1, yb + 1], apex, back(apex), back([x1 + 1, yb + 1])], dark);
            for (let i = 1; i < 4; i++) {
                const q = [lerp(x1 + 1, apex[0], i / 4), lerp(yb + 1, apex[1], i / 4)], qb = back(q);
                pline(g, q[0], q[1], qb[0], qb[1], dk(dark, 0.18));
            }
            poly(g, [[x0, yb + 1], apex, [x1, yb + 1]], col);
            poly(g, [[x0, yb + 1], apex, [xc - w * 0.12, yb + 1]], lt(col, 0.14));
            pline(g, x0, yb + 1, apex[0], apex[1], dk(col, 0.3));
            pline(g, apex[0], apex[1], x1, yb + 1, dk(col, 0.3));
            pline(g, apex[0], apex[1], back(apex)[0], back(apex)[1], lt(col, 0.3));
            // open flap
            poly(g, [[xc - w * 0.16, yb + 1], [xc, yb - h * 0.62], [xc + w * 0.16, yb + 1]], '#24160e');
            poly(g, [[xc - w * 0.16, yb + 1], [xc, yb - h * 0.62], [xc - w * 0.3, yb - h * 0.1]], lt(col, 0.25));
            box(g, xc - w * 0.1, yb - 2, w * 0.18, 2, '#4a6ab0');
            box(g, apex[0], apex[1] - 3, 1, 3, '#5a3a24');
            pline(g, apex[0], apex[1], x0 - R(s * 0.2), yb + 1, '#d8d0c0');
            pline(g, back(apex)[0], back(apex)[1], x1 + dx + R(s * 0.12), yb + 1 - dy * 0.4, '#d8d0c0');
            box(g, x0 - R(s * 0.2) - 1, yb, 2, 2, '#6a6a6a');
            return { lights: [[xc - x, yb - h * 0.25 - y, s * 0.3, WARM]], foot: (w + dx) / 2 + 2 };
        },

        // small shrine: stone base and steps, wooden hall with lattice doors, a curved roof,
        // a bell rope and a sacred rope with paper streamers
        shrine(g, x, y, s, r, p = {}) {
            const P = Object.assign({ wood: '#a8402a', roof: '#3e4a46', stone: '#9a968c', paper: '#ffffff' }, p);
            const w = R(s * 0.72), hw = R(s * 0.32), dx = R(s * 0.24), dy = R(s * 0.16), base = R(s * 0.1);
            const x0 = R(x - (w + dx) / 2), x1 = x0 + w, y0 = R(y), yb = y0 - base, top = yb - hw;
            // stone platform
            poly(g, [[x1 + 3, yb], [x1 + 3 + dx, yb - dy], [x1 + 3 + dx, y0 - dy + 1], [x1 + 3, y0 + 1]], dk(P.stone, 0.25));
            box(g, x0 - 3, yb, w + 6, base + 1, P.stone); box(g, x0 - 3, yb, w + 6, 1, lt(P.stone, 0.3));
            for (let xx = x0 - 1; xx < x1 + 3; xx += 4) box(g, xx, yb + 2, 1, base - 2, dk(P.stone, 0.2));
            const sw = R(w * 0.4), sx = R(x0 + w / 2 - sw / 2);
            for (let k = 0; k < base; k += 2) box(g, sx - k / 2, yb + k + 1, sw + k, 2, k % 4 ? lt(P.stone, 0.12) : P.stone);
            sideWall(g, x1, yb, top, dx, dy, dk(P.wood, 0.3), 'none');
            frontWall(g, x0, x1, yb, top, P.wood, 'none');
            // lattice doors
            const lx0 = x0 + 3, lw = w - 6, ly0 = top + 4, lh = hw - 5;
            box(g, lx0, ly0, lw, lh, '#3a2418');
            for (let xx = lx0 + 1; xx < lx0 + lw; xx += 2) box(g, xx, ly0, 1, lh, '#c88a5a');
            for (let yy = ly0 + 1; yy < ly0 + lh; yy += 2) box(g, lx0, yy, lw, 1, '#c88a5a');
            box(g, x0 + R(w / 2), ly0, 1, lh, P.wood);
            // pillars
            box(g, x0, top, 2, hw + 1, dk(P.wood, 0.1)); box(g, x1 - 2, top, 2, hw + 1, dk(P.wood, 0.25));
            const rf = roof(g, { x0, x1, top, dx, dy, rh: R(s * 0.22), ov: R(s * 0.1), col: p.snow ? '#e8f0fa' : P.roof, hip: R(w * 0.15), snow: !!p.snow });
            // upturned eave tips
            const { A, B } = rf;
            const tip = p.snow ? '#ffffff' : P.roof;
            poly(g, [[A[0] - 2, A[1] - 3], [A[0] + 4, A[1]], [A[0], A[1] + 1]], tip);
            poly(g, [[B[0] + 2, B[1] - 3], [B[0] - 4, B[1]], [B[0], B[1] + 1]], tip);
            box(g, rf.D[0] - 1, rf.ry - 3, rf.C[0] - rf.D[0] + 3, 2, dk(P.roof, 0.3));
            // sacred rope + paper + bell
            const ry0 = top + 2;
            for (let xx = x0 + 1; xx < x1 - 1; xx++) box(g, xx, ry0 + R(Math.sin((xx - x0) / (w - 2) * Math.PI) * 2), 1, 2, '#e8d8a8');
            for (const u of [0.25, 0.5, 0.75]) { const px = R(x0 + w * u); box(g, px, ry0 + 3, 1, 3, P.paper); box(g, px + 1, ry0 + 5, 1, 2, P.paper); }
            box(g, x0 + R(w / 2), ry0 + 2, 1, R(hw * 0.5), '#e8483a');
            g.fillStyle = '#d8a830'; circle(g, x0 + R(w / 2) + 0.5, ry0 + 2, 1.6);
            box(g, sx + 1, yb - 3, sw - 2, 3, '#6a3a22'); box(g, sx + 1, yb - 3, sw - 2, 1, '#8a5a34');
            return { lights: [[x0 + w / 2 - x, ly0 + lh / 2 - y, s * 0.2, WARM]], door: x0 + w / 2 - x, doorW: sw, foot: (w + dx) / 2 + 4 };
        },

        // torii gate: black-capped pillars, upturned top beam, tie beam and name plaque
        gate(g, x, y, s, r, p = {}) {
            const red = p.red || '#d0402a', dark = p.dark || '#8a2a1c';
            const yb = R(y), w = R(s * 0.92), h = R(s * 0.86), pw = Math.max(3, R(s * 0.065));
            for (const sgn of [-1, 1]) {
                const px = R(x + sgn * w * 0.34 - pw / 2);
                box(g, px, yb - h, pw, h + 1, red);
                box(g, px, yb - h, 1, h + 1, lt(red, 0.2));
                box(g, px + pw - 1, yb - h, 1, h + 1, dark);
                box(g, px - 1, yb - 3, pw + 2, 4, '#2a2420');
                box(g, px - 1, yb - 3, pw + 2, 1, '#4a403a');
            }
            const ny = R(yb - h * 0.74), nh = Math.max(2, R(s * 0.045));
            box(g, x - w * 0.46, ny, w * 0.92, nh, red);
            box(g, x - w * 0.46, ny + nh, w * 0.92, 1, dark);
            const half = R(w * 0.62), ky = yb - h - 1;
            for (let i = -half; i <= half; i++) {
                const up = R(Math.pow(Math.abs(i) / half, 3) * s * 0.07);
                box(g, x + i, ky - up - 2, 1, 3, red);
                box(g, x + i, ky - up - 5, 1, 3, '#2a2420');
                box(g, x + i, ky - up - 5, 1, 1, '#4a403a');
            }
            box(g, x - w * 0.5, ky + 1, w, 1, dark);
            const pq = Math.max(4, R(s * 0.1));
            box(g, x - pq / 2 - 1, ny - R(h * 0.2) - 1, pq + 2, R(h * 0.2) + 1, '#2a2420');
            box(g, x - pq / 2, ny - R(h * 0.2), pq, R(h * 0.2) - 1, '#3a3028');
            box(g, x - 1, ny - R(h * 0.17), 2, R(h * 0.12), '#d8a830');
            return { foot: w * 0.38, door: 0, doorW: R(w * 0.5) };
        }
    };

    // ---------------------------------------------------------------- shared parts
    // three faces of an octagonal tower: lit left, front, shaded right
    function facets(g, x, yb, h, wb, wt, col, course) {
        const cols = [lt(col, 0.22), col, dk(col, 0.24)];
        const cuts = [-0.5, -0.2, 0.24, 0.5];
        for (let i = 0; i < 3; i++) poly(g, [[x + wb * cuts[i], yb + 1], [x + wt * cuts[i], yb - h], [x + wt * cuts[i + 1], yb - h], [x + wb * cuts[i + 1], yb + 1]], cols[i]);
        for (let yy = yb - course, j = 0; yy > yb - h + 1; yy -= course, j++) {
            const k = (yb - yy) / h, half = lerp(wb, wt, k) / 2;
            box(g, x - half + 1, yy, half * 2 - 1, 1, 'rgba(40,24,16,0.16)');
            if (course === 2) for (let xx = x - half + 2 + (j % 2) * 2; xx < x + half - 1; xx += 4) box(g, xx, yy + 1, 1, 1, 'rgba(40,24,16,0.14)');
        }
        for (const c of [cuts[1], cuts[2]]) pline(g, x + wb * c, yb, x + wt * c, yb - h, 'rgba(40,24,16,0.18)');
    }
    function silo(g, cx, yb, s, P) {
        const sw = R(s * 0.3), sh = R(s * 0.92), x0 = R(cx - sw / 2), top = yb - sh;
        const base = '#b8c2cc';
        for (let i = 0; i < sw; i++) {
            const k = i / Math.max(1, sw - 1);
            const c = k < 0.22 ? lt(base, 0.3) : k < 0.55 ? base : k < 0.82 ? dk(base, 0.16) : dk(base, 0.3);
            box(g, x0 + i, top, 1, sh + 1, c);
        }
        for (let yy = top + 4; yy < yb; yy += 5) box(g, x0, yy, sw, 1, 'rgba(40,40,60,0.2)');
        g.fillStyle = '#8a96a4';
        g.beginPath(); g.ellipse(cx, top + 1, sw / 2 + 1, sw * 0.42, 0, Math.PI, 0); g.fill();
        g.fillStyle = '#a8b4c2';
        g.beginPath(); g.ellipse(cx - sw * 0.15, top, sw * 0.25, sw * 0.28, 0, Math.PI, 0); g.fill();
        box(g, cx, top - sw * 0.42 - 3, 1, 3, '#5a6270');
        const lx = R(x0 + sw * 0.68);
        box(g, lx, top + 2, 1, sh - 2, '#6a7280'); box(g, lx + 2, top + 2, 1, sh - 2, '#6a7280');
        for (let yy = top + 3; yy < yb; yy += 2) box(g, lx, yy, 3, 1, '#7a8290');
    }

    // ---------------------------------------------------------------- moving parts
    // (g, x, baseY, size, S, piece) with piece.meta from the drawer
    function sails(g, hx, hy, len, a0) {
        for (let k = 0; k < 4; k++) {
            const a = a0 + k * TAU / 4, ca = Math.cos(a), sa = Math.sin(a);
            const nx = -sa, ny = ca, w = Math.max(3, len * 0.2);
            const p0 = [hx + ca * len * 0.2, hy + sa * len * 0.2], p1 = [hx + ca * len, hy + sa * len];
            poly(g, [p0, p1, [p1[0] + nx * w, p1[1] + ny * w], [p0[0] + nx * w, p0[1] + ny * w]], '#efe6d2');
            for (let f = 0.2; f <= 1.001; f += 0.16) {
                const q = [hx + ca * len * f, hy + sa * len * f];
                pline(g, q[0], q[1], q[0] + nx * w, q[1] + ny * w, '#9a7a5a');
            }
            pline(g, p0[0] + nx * w, p0[1] + ny * w, p1[0] + nx * w, p1[1] + ny * w, '#9a7a5a');
            pline(g, hx, hy, p1[0], p1[1], '#5a3a24');
        }
        box(g, hx - 1.5, hy - 1.5, 3, 3, '#3a2a1e');
    }
    function beam(g, lx, ly, S) {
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
        SK.draw.glow(g, lx, ly, 6 + Math.abs(c) * 4, '#fff2a8', 0.35 + 0.3 * Math.abs(c));
    }
    SK.BUILDING_ANIMS = {
        windmill: (g, x, y, s, S, pc) => { const [hx, hy, len] = pc.meta.hub; sails(g, x + hx, y + hy, len, S.t * 0.7); },
        lighthouse: (g, x, y, s, S, pc) => beam(g, x + pc.meta.beam[0], y + pc.meta.beam[1], S),
        house: (g, x, y, s, S, pc) => { if (pc.extra.smoke) SK.draw.chimneySmoke(g, x + pc.meta.smoke[0], y + pc.meta.smoke[1], S, '#eef2f8'); },
        cabin: (g, x, y, s, S, pc) => SK.draw.chimneySmoke(g, x + pc.meta.smoke[0], y + pc.meta.smoke[1], S),
        lab: (g, x, y, s, S, pc) => { if (Math.sin(S.t * 2.4) > 0.3) { const [bx, by] = pc.meta.blink; box(g, x + bx - 1, y + by - 1, 3, 2, '#ff5a4a'); SK.draw.glow(g, x + bx, y + by, 5, '#ff5a4a', 0.4); } },
        stormtower: (g, x, y, s, S, pc) => {
            const on = Math.sin(S.t * 3.2) > 0.2, [bx, by] = pc.meta.beacon;
            box(g, x + bx - 1, y + by - 1, 3, 3, on ? '#ff5a4a' : '#7a2a24');
            if (on) SK.draw.glow(g, x + bx, y + by, 9, '#ff5a4a', 0.5);
        },
        hideout: (g, x, y, s, S, pc) => {
            const on = Math.sin(S.t * 3.6) > 0.1, [bx, by] = pc.meta.beacon;
            box(g, x + bx - 1, y + by - 1, 3, 2, on ? '#ff3a3a' : '#6a1a1a');
            if (on) SK.draw.glow(g, x + bx, y + by, 8, '#ff3a3a', 0.5);
        },
        machine: (g, x, y, s, S, pc) => {
            const [cx, cy] = pc.meta.coil;
            if (Math.sin(S.t * 7) + Math.sin(S.t * 3.1) > 1.2) {
                const ax = x + cx, ay = y + cy;
                let px = ax, py = ay;
                for (let k = 0; k < 4; k++) { const nx = px + (Math.random() - 0.5) * 6, ny = py - 2 - Math.random() * 3; pline(g, px, py, nx, ny, '#cfe8ff'); px = nx; py = ny; }
                SK.draw.glow(g, ax, ay, 8, '#9ad0ff', 0.5);
            }
            if (Math.floor(S.t * 2) % 2) box(g, x + pc.meta.screen[0] + 2, y + pc.meta.screen[1] + 2, 2, 1, '#7aff9a');
        }
    };
})(window.SK);
