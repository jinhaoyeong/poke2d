// Scene Kit - building blocks used by the biome definitions.
(function (SK) {
    'use strict';
    const { rng, lerp, clamp, makeCanvas, threshold, ditherGradient, periodic, circle, disc, wrap, sampleStops, TAU } = SK;

    // ---------------------------------------------------------------- sky
    SK.skyCanvas = function (B, stops, bands = 10, height) {
        const h = height || B.H + 2;
        const c = makeCanvas(B.VW, h);
        ditherGradient(c.getContext('2d'), 0, 0, B.VW, h, stops, bands);
        return c;
    };

    // ---------------------------------------------------------------- trees & props
    const TREES = {
        round(g, x, y, s, r, p) {
            const tw = Math.max(2, Math.round(s * 0.12));
            const th = Math.round(s * 0.42);
            g.fillStyle = p.trunk;
            g.fillRect(Math.round(x - tw / 2), Math.round(y - th), tw, th + 1);
            const cr = s * 0.31, cy = y - th - cr * 0.5;
            g.fillStyle = p.dark;
            circle(g, x, cy, cr);
            circle(g, x - cr * 0.7, cy + cr * 0.35, cr * 0.7);
            circle(g, x + cr * 0.7, cy + cr * 0.35, cr * 0.7);
            g.fillStyle = p.mid;
            circle(g, x - cr * 0.15, cy - cr * 0.12, cr * 0.75);
            circle(g, x - cr * 0.72, cy + cr * 0.2, cr * 0.45);
            g.fillStyle = p.light;
            circle(g, x - cr * 0.35, cy - cr * 0.38, cr * 0.36);
        },
        pine(g, x, y, s, r, p) {
            const tw = Math.max(2, Math.round(s * 0.1));
            g.fillStyle = p.trunk;
            g.fillRect(Math.round(x - tw / 2), Math.round(y - s * 0.18), tw, Math.round(s * 0.18) + 1);
            const tiers = 3;
            for (let i = 0; i < tiers; i++) {
                const base = y - s * 0.12 - i * s * 0.25;
                const half = s * 0.3 * (1 - i * 0.24);
                const h = s * 0.42;
                g.fillStyle = p.dark;
                g.beginPath();
                g.moveTo(x - half, base); g.lineTo(x, base - h); g.lineTo(x + half, base); g.closePath(); g.fill();
                g.fillStyle = p.mid;
                g.beginPath();
                g.moveTo(x - half, base); g.lineTo(x, base - h); g.lineTo(x - half * 0.1, base); g.closePath(); g.fill();
                if (p.snow) {
                    g.fillStyle = p.snow;
                    g.beginPath();
                    g.moveTo(x - half * 0.55, base - h * 0.42); g.lineTo(x, base - h); g.lineTo(x + half * 0.5, base - h * 0.45);
                    g.lineTo(x + half * 0.1, base - h * 0.55); g.lineTo(x - half * 0.2, base - h * 0.48); g.closePath(); g.fill();
                    g.fillRect(Math.round(x - half), Math.round(base - 1), Math.round(half * 0.7), 1);
                }
            }
        },
        palm(g, x, y, s, r, p) {
            const lean = (r() < 0.5 ? -1 : 1) * s * 0.18;
            const segs = 9;
            let tx = x, ty = y;
            for (let i = 0; i <= segs; i++) {
                const k = i / segs;
                tx = x + lean * k * k;
                ty = y - s * 0.72 * k;
                g.fillStyle = i % 2 ? p.trunk : p.trunkLight;
                g.fillRect(Math.round(tx - 1.5), Math.round(ty), 3, Math.ceil(s * 0.72 / segs) + 1);
            }
            g.lineCap = 'round';
            for (let k = 0; k < 7; k++) {
                const ang = -Math.PI / 2 + (k - 3) * 0.55 + (r() - 0.5) * 0.2;
                const len = s * (0.38 + r() * 0.12);
                const ex = tx + Math.cos(ang) * len;
                const ey = ty + Math.sin(ang) * len * 0.5 + len * 0.45;
                g.strokeStyle = k % 2 ? p.dark : p.mid;
                g.lineWidth = Math.max(2, s * 0.06);
                g.beginPath();
                g.moveTo(tx, ty);
                g.quadraticCurveTo(tx + Math.cos(ang) * len * 0.6, ty + Math.sin(ang) * len * 0.7 - 2, ex, ey);
                g.stroke();
            }
            g.fillStyle = p.nut || '#6b4a2a';
            circle(g, tx - 1, ty + 2, 1.5);
            circle(g, tx + 2, ty + 2, 1.5);
        },
        cactus(g, x, y, s, r, p) {
            const w = Math.max(3, Math.round(s * 0.16));
            g.fillStyle = p.dark;
            g.fillRect(Math.round(x - w / 2), Math.round(y - s), w, Math.round(s));
            circle(g, x, y - s, w / 2);
            const arm = (dir, hy, ah) => {
                const ax = x + dir * (w / 2 + w * 0.6);
                g.fillRect(Math.round(Math.min(x, ax)), Math.round(y - hy), Math.round(w * 1.1), Math.max(2, Math.round(w * 0.6)));
                g.fillRect(Math.round(ax - w * 0.35), Math.round(y - hy - ah), Math.max(2, Math.round(w * 0.7)), Math.round(ah) + 1);
                circle(g, ax, y - hy - ah, w * 0.35);
            };
            arm(-1, s * 0.45, s * 0.25);
            if (r() < 0.8) arm(1, s * 0.6, s * 0.22);
            g.fillStyle = p.light;
            g.fillRect(Math.round(x + w / 2 - 1), Math.round(y - s), 1, Math.round(s));
        },
        willow(g, x, y, s, r, p) {
            g.fillStyle = p.trunk;
            g.fillRect(Math.round(x - 1.5), Math.round(y - s * 0.55), 3, Math.round(s * 0.55) + 1);
            const cy = y - s * 0.62;
            g.fillStyle = p.dark;
            circle(g, x, cy, s * 0.3);
            circle(g, x - s * 0.22, cy + s * 0.06, s * 0.22);
            circle(g, x + s * 0.22, cy + s * 0.06, s * 0.22);
            for (let i = -5; i <= 5; i++) {
                const sx = x + i * s * 0.055;
                const len = s * (0.25 + r() * 0.25);
                g.fillStyle = i % 2 ? p.dark : p.mid;
                g.fillRect(Math.round(sx), Math.round(cy), 1, Math.round(len));
            }
            g.fillStyle = p.mid;
            circle(g, x - s * 0.08, cy - s * 0.08, s * 0.16);
        },
        bush(g, x, y, s, r, p) {
            g.fillStyle = p.dark;
            circle(g, x - s * 0.3, y - s * 0.28, s * 0.3);
            circle(g, x + s * 0.3, y - s * 0.26, s * 0.28);
            circle(g, x, y - s * 0.4, s * 0.36);
            g.fillRect(Math.round(x - s * 0.55), Math.round(y - s * 0.3), Math.round(s * 1.1), Math.round(s * 0.3));
            g.fillStyle = p.mid;
            circle(g, x - s * 0.1, y - s * 0.48, s * 0.22);
            circle(g, x - s * 0.38, y - s * 0.34, s * 0.15);
            if (p.berry && r() < 0.6) {
                g.fillStyle = p.berry;
                for (let i = 0; i < 3; i++) g.fillRect(Math.round(x + (r() - 0.5) * s * 0.8), Math.round(y - s * (0.2 + r() * 0.35)), 1, 1);
            }
        },
        rock(g, x, y, s, r, p) {
            g.fillStyle = p.dark;
            g.beginPath();
            g.moveTo(x - s * 0.5, y);
            g.lineTo(x - s * 0.4, y - s * 0.45);
            g.lineTo(x - s * 0.05, y - s * 0.62);
            g.lineTo(x + s * 0.35, y - s * 0.4);
            g.lineTo(x + s * 0.5, y);
            g.closePath(); g.fill();
            g.fillStyle = p.mid;
            g.beginPath();
            g.moveTo(x - s * 0.4, y - s * 0.45);
            g.lineTo(x - s * 0.05, y - s * 0.62);
            g.lineTo(x + s * 0.1, y - s * 0.3);
            g.lineTo(x - s * 0.3, y - s * 0.18);
            g.closePath(); g.fill();
        },
        crystal(g, x, y, s, r, p) {
            const n = 3 + Math.floor(r() * 3);
            for (let i = 0; i < n; i++) {
                const ang = (i - (n - 1) / 2) * 0.35 + (r() - 0.5) * 0.2;
                const len = s * (0.5 + r() * 0.5) * (i === Math.floor(n / 2) ? 1.25 : 1);
                const w = s * 0.13;
                const tx = x + Math.sin(ang) * len, ty = y - Math.cos(ang) * len;
                const px = Math.cos(ang) * w, py = Math.sin(ang) * w;
                g.fillStyle = p.dark;
                g.beginPath();
                g.moveTo(x - px, y - py); g.lineTo(tx - px * 0.6, ty - py * 0.6 + 2); g.lineTo(tx, ty);
                g.lineTo(tx + px * 0.6, ty + py * 0.6 + 2); g.lineTo(x + px, y + py); g.closePath(); g.fill();
                g.fillStyle = p.light;
                g.beginPath();
                g.moveTo(x - px * 0.2, y - py * 0.2); g.lineTo(tx - px * 0.3, ty - py * 0.3 + 2); g.lineTo(tx, ty); g.lineTo(x, y); g.closePath(); g.fill();
            }
        }
    };
    SK.TREES = TREES;

    // ---------------------------------------------------------------- ridge layers
    // A horizontally tiling silhouette (mountains, hills, mesas) with optional trees.
    SK.ridge = function (B, o) {
        const bottom = Math.round(o.bottom != null ? o.bottom : B.H + 3);
        const c = makeCanvas(B.LW, bottom + 1);
        const g = c.getContext('2d');
        const n = periodic(B.LW, o.seed || 1, o.harm);
        const shape = x => {
            let v = n(x);
            if (o.sharp) v = 1 - 2 * Math.abs(v);
            if (o.plateau) v = clamp(v * o.plateau, -1, 1);
            return v;
        };
        const top = x => o.y - shape(x) * o.amp;
        for (let x = 0; x < B.LW; x++) {
            if (o.island && shape(x) < o.island) continue;
            const y = Math.round(top(x));
            const slope = top(x + 1) - top(x - 1);
            g.fillStyle = o.color;
            g.fillRect(x, y, 1, bottom - y + 1);
            if (o.light && slope < -0.2) {
                g.fillStyle = o.light;
                g.fillRect(x, y, 1, Math.min(o.lightDepth || 8, Math.round(-slope * 2.5) + 2));
            }
            if (o.dark && slope > 0.3) {
                g.fillStyle = o.dark;
                g.fillRect(x, y + 1, 1, Math.min(10, Math.round(slope * 3) + 1));
            }
            if (o.snow != null && y < o.snow) {
                g.fillStyle = o.snowColor || '#f4f8ff';
                g.fillRect(x, y, 1, Math.max(1, Math.round((o.snow - y) * 0.6)));
            }
            if (o.rim) {
                g.fillStyle = o.rim;
                g.fillRect(x, y, 1, 1);
            }
            if (o.strata) {
                g.fillStyle = o.strata;
                for (let sy = y + 4; sy < bottom; sy += o.strataGap || 7) {
                    if ((sy + Math.floor(x / 9)) % 3) g.fillRect(x, sy, 1, 1);
                }
            }
        }
        if (o.trees) {
            const T = o.trees;
            const r = rng((o.seed || 1) * 31 + 7);
            let x = r() * T.gap[0];
            while (x < B.LW) {
                const s = lerp(T.size[0], T.size[1], r());
                const by = top(x) + (T.sink || 0) + r() * (T.jitter || 0);
                const kind = Array.isArray(T.kind) ? T.kind[Math.floor(r() * T.kind.length)] : T.kind;
                // each tree gets its own seed so its wrapped twin at the seam is identical
                const seed = Math.floor(r() * 1e9);
                for (const xx of [x, x + B.LW, x - B.LW]) {
                    if (xx < -s || xx > B.LW + s) continue;
                    TREES[kind](g, xx, by, s, rng(seed), T.pal);
                }
                x += lerp(T.gap[0], T.gap[1], r());
            }
        }
        if (o.crisp !== false) threshold(c);
        if (o.haze) {
            g.globalCompositeOperation = 'source-atop';
            const gr = g.createLinearGradient(0, bottom - (o.hazeH || 16), 0, bottom);
            gr.addColorStop(0, SK.rgba(o.haze, 0));
            gr.addColorStop(1, SK.rgba(o.haze, o.hazeA || 0.7));
            g.fillStyle = gr;
            g.fillRect(0, 0, B.LW, bottom + 1);
            g.globalCompositeOperation = 'source-over';
        }
        // top(x): the ridge's surface row at x (scenery.js stands buildings on it)
        return { c, p: o.p || 0, y: 0, top, solid: x => !o.island || shape(x) >= o.island };
    };

    // Objects standing on the ground at one depth (drawn after the ground).
    SK.props = function (B, o) {
        // o: { gy (ground row of the bases), kinds, pal, size:[a,b], gap:[a,b], seed, avoid:[x0,x1] screen-relative }
        const maxS = o.size[1];
        const baseY = Math.round(maxS * 1.4);
        const c = makeCanvas(B.LW, baseY + 3);
        const g = c.getContext('2d');
        const r = rng(o.seed || 5);
        let x = r() * o.gap[1];
        while (x < B.LW) {
            const s = lerp(o.size[0], o.size[1], r());
            const kind = Array.isArray(o.kinds) ? o.kinds[Math.floor(r() * o.kinds.length)] : o.kinds;
            const seed = Math.floor(r() * 1e9);
            const pal = (o.pal && o.pal[kind]) || o.pal;
            const by = baseY + Math.round(r() * 2);
            for (const xx of [x, x - B.LW, x + B.LW]) {
                if (xx < -maxS * 1.5 || xx > B.LW + maxS * 1.5) continue;
                if (o.shadow) {
                    g.fillStyle = o.shadow;
                    SK.ellipse(g, xx, by, s * 0.4, Math.max(1, s * 0.07));
                }
                TREES[kind](g, xx, by, s, rng(seed), pal);
            }
            x += lerp(o.gap[0], o.gap[1], r());
        }
        threshold(c);
        const gy = o.gy;
        return { c, p: B.pAt(gy), y: B.H + gy - baseY, gy };
    };

    // ---------------------------------------------------------------- ground
    // Tileable ground texture with perspective stripes, a walking path and decals.
    // The texture runs on B.EXT rows below the screen for walking down into; those rows use
    // their own random stream so the part you always see stays exactly the same.
    SK.groundTex = function (B, o) {
        const LW = B.LW, GH = B.GH, GT = GH + (B.EXT || 0);
        const c = makeCanvas(LW, GT);
        const g = c.getContext('2d');
        const img = g.createImageData(LW, GT);
        const d = img.data;
        const r0 = rng(o.seed || 11), r2 = rng((o.seed || 11) + 7001);
        let r = r0;
        const P = o.path;
        const top = new Int16Array(LW), bot = new Int16Array(LW);
        if (P) {
            const cy = B.footY - B.H + (P.shift || 0);
            const hT = Math.round(B.VH * (P.top || 0.055));
            const hB = Math.round(B.VH * (P.bottom || 0.05));
            const nt = periodic(LW, (o.seed || 11) + 1, [[3, 1], [7, 0.5], [13, 0.35], [23, 0.2]]);
            const nb = periodic(LW, (o.seed || 11) + 2, [[2, 1], [5, 0.5], [11, 0.35], [19, 0.2]]);
            for (let x = 0; x < LW; x++) {
                top[x] = cy - hT + Math.round(nt(x) * 2.4);
                bot[x] = cy + hB + Math.round(nb(x) * 2.4);
            }
        }
        const stripeN = o.stripes || 9;
        const stripeAmt = o.stripe != null ? o.stripe : 0.05;
        for (let y = 0; y < GT; y++) {
            if (y === GH) r = r2;
            const t = y / Math.max(1, GH - 1);
            const base = sampleStops(o.stops, Math.min(1, t));
            const k = Math.floor(Math.sqrt(t) * stripeN);
            const sm = k % 2 ? 1 - stripeAmt : 1;
            for (let x = 0; x < LW; x++) {
                let col = base, m = sm;
                if (P && y >= top[x] && y <= bot[x]) {
                    const pt = (y - top[x]) / Math.max(1, bot[x] - top[x]);
                    col = SK.hex(pt < 0.18 ? P.dark : P.color);
                    m = 1;
                    const rv = r();
                    if (rv < 0.07) col = SK.hex(P.light);
                    else if (rv < 0.12) col = SK.hex(P.dark);
                    if (y === top[x] || y === bot[x]) col = SK.hex(P.edge);
                } else if (P && y === top[x] - 1 && P.lip) {
                    col = SK.hex(P.lip);
                } else {
                    const rv = r();
                    const dens = (o.speck || 0.06) * (0.4 + t);
                    if (rv < dens * 0.5) m *= 1.08;
                    else if (rv < dens) m *= 0.9;
                }
                const off = (y * LW + x) * 4;
                d[off] = clamp(col[0] * m, 0, 255);
                d[off + 1] = clamp(col[1] * m, 0, 255);
                d[off + 2] = clamp(col[2] * m, 0, 255);
                d[off + 3] = 255;
            }
        }
        g.putImageData(img, 0, 0);
        r = r0;
        const info = {
            g, r, LW, GH, top, bot, B,
            onPath: (x, y) => P && y >= top[wrap(Math.round(x), LW)] - 1 && y <= bot[wrap(Math.round(x), LW)] + 1,
            // draw fn at x and at its wrapped twin near the seam
            at: (x, fn, margin = 10) => {
                fn(x);
                if (x < margin) fn(x + LW);
                if (x > LW - margin) fn(x - LW);
            },
            scatter: (count, fn, opt = {}) => {
                for (let i = 0; i < count; i++) {
                    const x = r() * LW;
                    const t = opt.near != null ? lerp(opt.near, 1, Math.sqrt(r())) : Math.sqrt(r());
                    const y = Math.floor(t * (GH - 2)) + 1;
                    if (opt.offPath && info.onPath(x, y)) continue;
                    if (opt.onPath && !info.onPath(x, y)) continue;
                    info.at(Math.round(x), xx => fn(xx, y, t));
                }
                // and the meadow below the screen, as thick as the nearest part you can see
                if (GT > GH && !opt.onPath) {
                    const n = Math.round(count * (GT - GH) / GH * 0.75);
                    for (let i = 0; i < n; i++) {
                        const x = r2() * LW, y = GH + Math.floor(r2() * (GT - GH - 2));
                        info.at(Math.round(x), xx => fn(xx, y, 1));
                    }
                }
            }
        };
        if (o.decals) o.decals(info);
        // the path's rows per column, so the streets further down can copy it
        if (P) c.path = { top, bot };
        return { c, info };
    };

    // Common ground decals
    SK.decal = {
        flower(g, x, y, t, color) {
            const s = t > 0.6 ? 2 : 1;
            g.fillStyle = '#3f8a2c';
            g.fillRect(x, y, 1, s + 1);
            g.fillStyle = color;
            g.fillRect(x - (s > 1 ? 1 : 0), y - s, s > 1 ? 3 : 1, s);
            if (s > 1) { g.fillStyle = '#fff6a0'; g.fillRect(x, y - 1, 1, 1); }
        },
        tuft(g, x, y, t, dark, light) {
            const h = t > 0.6 ? 3 : 2;
            g.fillStyle = dark;
            g.fillRect(x - 1, y - h + 1, 1, h - 1);
            g.fillRect(x, y - h, 1, h);
            g.fillRect(x + 1, y - h + 1, 1, h - 1);
            if (light) { g.fillStyle = light; g.fillRect(x, y - h, 1, 1); }
        },
        pebble(g, x, y, t, dark, light) {
            const w = t > 0.5 ? 3 : 2;
            g.fillStyle = dark;
            g.fillRect(x, y, w, 1);
            g.fillStyle = light;
            g.fillRect(x, y - 1, w - 1, 1);
        },
        puddle(g, x, y, t, col, shine) {
            const w = Math.round(6 + t * 14), h = Math.max(2, Math.round(1 + t * 3));
            g.fillStyle = col;
            SK.ellipse(g, x, y, w / 2, h / 2);
            g.fillStyle = shine;
            g.fillRect(Math.round(x - w * 0.25), Math.round(y - h * 0.15), Math.max(2, Math.round(w * 0.3)), 1);
        }
    };

    // ---------------------------------------------------------------- foreground grass
    SK.makeBlades = function (B, o) {
        const r = rng(o.seed || 99);
        const list = [];
        const span = B.LW;
        let x = 0;
        while (x < span) {
            const n = 2 + Math.floor(r() * 3);
            const hBase = lerp(o.h[0], o.h[1], r());
            for (let j = 0; j < n; j++) {
                list.push({
                    x: x + j * 2 - n,
                    h: Math.max(3, Math.round(hBase * (0.7 + r() * 0.4))),
                    c: o.colors[Math.floor(r() * o.colors.length)],
                    ph: r() * TAU,
                    lean: (j - (n - 1) / 2) * 0.35 + (r() - 0.5) * 0.3,
                    flex: 0.6 + r() * 0.6,
                    w: r() < 0.5 ? 2 : 1,
                    head: o.heads && r() < o.heads
                });
            }
            x += lerp(o.gap[0], o.gap[1], r());
        }
        return { list, span, p: o.p || 1.35, y: o.y != null ? o.y : B.VH + 1, kind: o.kind || 'grass', headColor: o.headColor };
    };

    SK.drawBlades = function (g, S, BL, extraSway = 0) {
        const off = S.camX * BL.p;
        const gust = S.wind + extraSway;
        for (const b of BL.list) {
            let x = wrap(b.x - off, BL.span);
            if (x > S.VW + 8) x -= BL.span;
            if (x < -8) continue;
            const jitter = S.rustle ? Math.sin(S.t * 40 + b.ph * 3) * S.rustle * 1.6 : 0;
            const sway = (Math.sin(S.t * 1.6 + b.ph + x * 0.035) * 0.55 + gust) * b.flex + jitter;
            g.fillStyle = b.c;
            const bx = Math.round(x);
            for (let j = 0; j < b.h; j++) {
                const k = j / b.h;
                const ox = Math.round((b.lean + sway * 0.9) * k * k * b.h * 0.32);
                g.fillRect(bx + ox, BL.y - j, j < b.h * 0.35 ? b.w : 1, 1);
            }
            if (b.head && BL.headColor) {
                const ox = Math.round((b.lean + sway * 0.9) * b.h * 0.32);
                g.fillStyle = BL.headColor;
                g.fillRect(bx + ox - 1, BL.y - b.h - 4, 2, 5);
            }
        }
    };

    // ---------------------------------------------------------------- clouds
    SK.cloudSprite = function (r, w, h, pal) {
        const c = makeCanvas(w + 6, h + 6);
        const g = c.getContext('2d');
        const n = 4 + Math.floor(r() * 3);
        const puffs = [];
        for (let i = 0; i < n; i++) {
            const k = (i + 0.5) / n;
            const rad = h * (0.22 + 0.24 * Math.sin(k * Math.PI)) * (0.85 + r() * 0.3);
            puffs.push({ x: 3 + w * (0.12 + k * 0.76), y: 3 + h * 0.72 - rad * 0.55, rad });
        }
        g.fillStyle = pal.shade;
        puffs.forEach(p => circle(g, p.x, p.y + 1.5, p.rad));
        g.fillStyle = pal.mid;
        puffs.forEach(p => circle(g, p.x, p.y, p.rad));
        g.fillStyle = pal.light;
        puffs.forEach(p => circle(g, p.x - p.rad * 0.25, p.y - p.rad * 0.3, p.rad * 0.58));
        g.clearRect(0, Math.round(3 + h * 0.8), c.width, c.height);
        g.fillStyle = pal.shade;
        g.fillRect(Math.round(3 + w * 0.15), Math.round(2 + h * 0.8), Math.round(w * 0.7), 1);
        threshold(c);
        if (pal.alpha) {
            g.globalCompositeOperation = 'destination-in';
            g.fillStyle = `rgba(0,0,0,${pal.alpha})`;
            g.fillRect(0, 0, c.width, c.height);
            g.globalCompositeOperation = 'source-over';
        }
        return c;
    };

    SK.makeClouds = function (B, o) {
        // o: { count, pal, y:[a,b] (screen y), size:[w0,w1], speed:[a,b], p, seed, streak }
        const r = rng(o.seed || 3);
        const list = [];
        for (let i = 0; i < o.count; i++) {
            const w = Math.round(lerp(o.size[0], o.size[1], r()));
            const h = Math.round(w * (o.streak ? 0.16 : 0.42 + r() * 0.12));
            const c = o.streak ? streakSprite(r, w, h, o.pal) : SK.cloudSprite(r, w, h, o.pal);
            list.push({ c, x: r() * (B.VW + w * 2), y: Math.round(lerp(o.y[0], o.y[1], r())), speed: lerp(o.speed[0], o.speed[1], r()), p: o.p || 0.03 });
        }
        return list;
    };

    function streakSprite(r, w, h, pal) {
        const c = makeCanvas(w, h + 2);
        const g = c.getContext('2d');
        g.fillStyle = pal.shade;
        SK.ellipse(g, w / 2, h / 2 + 1.5, w / 2 - 1, h / 2);
        g.fillStyle = pal.mid;
        SK.ellipse(g, w / 2, h / 2, w / 2 - 1, h / 2);
        g.fillStyle = pal.light;
        SK.ellipse(g, w * 0.42, h / 2 - 0.5, w * 0.3, Math.max(0.5, h / 4));
        threshold(c);
        return c;
    }

    SK.drawClouds = function (g, S, list) {
        for (const cl of list) {
            const span = S.VW + cl.c.width * 2;
            const x = wrap(cl.x - S.t * cl.speed - S.camX * cl.p, span) - cl.c.width;
            g.drawImage(cl.c, Math.round(x), cl.y);
        }
    };

    // ---------------------------------------------------------------- celestial
    SK.drawSun = function (g, S, x, y, r, o) {
        const gl = g.createRadialGradient(x, y, r * 0.5, x, y, r * (o.glowR || 4));
        gl.addColorStop(0, SK.rgba(o.glow, o.glowA || 0.55));
        gl.addColorStop(1, SK.rgba(o.glow, 0));
        g.fillStyle = gl;
        g.fillRect(x - r * 5, y - r * 5, r * 10, r * 10);
        if (o.rays) {
            g.save();
            g.translate(x, y);
            g.rotate(S.t * 0.04);
            g.fillStyle = SK.rgba(o.glow, 0.16 + Math.sin(S.t * 1.3) * 0.04);
            for (let i = 0; i < 12; i++) {
                const a = (i / 12) * TAU;
                g.beginPath();
                g.moveTo(Math.cos(a - 0.05) * r * 1.3, Math.sin(a - 0.05) * r * 1.3);
                g.lineTo(Math.cos(a) * r * (i % 2 ? 2.4 : 3.1), Math.sin(a) * r * (i % 2 ? 2.4 : 3.1));
                g.lineTo(Math.cos(a + 0.05) * r * 1.3, Math.sin(a + 0.05) * r * 1.3);
                g.fill();
            }
            g.restore();
        }
        // concentric discs: warm rim -> bright body -> hot white centre
        g.fillStyle = o.rim;
        disc(g, x, y, r);
        g.fillStyle = o.body || o.core;
        disc(g, x, y, r - Math.max(1, Math.round(r * 0.15)));
        g.fillStyle = o.core;
        disc(g, x, y, r * 0.55);
        if (o.shine) {
            g.fillStyle = o.shine;
            disc(g, x - r * 0.3, y - r * 0.3, r * 0.3);
        }
    };

    SK.drawMoon = function (g, S, x, y, r) {
        const gl = g.createRadialGradient(x, y, r, x, y, r * 4.5);
        gl.addColorStop(0, 'rgba(200,215,255,0.35)');
        gl.addColorStop(1, 'rgba(200,215,255,0)');
        g.fillStyle = gl;
        g.fillRect(x - r * 5, y - r * 5, r * 10, r * 10);
        g.fillStyle = '#d9d4b4';
        disc(g, x, y, r);
        g.fillStyle = '#f6f2da';
        disc(g, x - r * 0.12, y - r * 0.12, r * 0.86);
        g.fillStyle = '#dcd6b6';
        disc(g, x + r * 0.25, y - r * 0.2, r * 0.18);
        disc(g, x - r * 0.3, y + r * 0.25, r * 0.22);
        disc(g, x + r * 0.15, y + r * 0.45, r * 0.12);
    };

    SK.makeStars = function (B, count, maxY, seed) {
        const r = rng(seed || 21);
        const stars = [];
        for (let i = 0; i < count; i++) {
            stars.push({ x: Math.floor(r() * B.VW), y: Math.floor(Math.pow(r(), 1.4) * maxY), ph: r() * TAU, sp: 0.8 + r() * 2.5, big: r() < 0.12 });
        }
        return stars;
    };

    SK.drawStars = function (g, S, stars) {
        for (const s of stars) {
            const b = 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(S.t * s.sp + s.ph));
            g.fillStyle = `rgba(255,252,230,${b.toFixed(2)})`;
            g.fillRect(s.x, s.y, 1, 1);
            if (s.big && b > 0.75) {
                g.fillStyle = `rgba(200,220,255,${(b - 0.5).toFixed(2)})`;
                g.fillRect(s.x - 1, s.y, 1, 1); g.fillRect(s.x + 1, s.y, 1, 1);
                g.fillRect(s.x, s.y - 1, 1, 1); g.fillRect(s.x, s.y + 1, 1, 1);
            }
        }
    };
})(window.SK);
