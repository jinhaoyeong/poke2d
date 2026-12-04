// Scene Kit - area (biome) definitions. Every area is generated procedurally
// from a fixed seed, so it looks the same each visit but costs no image files.
(function (SK) {
    'use strict';
    const { rng, lerp, makeCanvas, threshold, wrap, TAU } = SK;

    SK.TREES.mushroom = function (g, x, y, s, r, p) {
        g.fillStyle = p.stem || '#f2e6d0';
        g.fillRect(Math.round(x - s * 0.08), Math.round(y - s * 0.45), Math.max(2, Math.round(s * 0.16)), Math.round(s * 0.45));
        g.fillStyle = p.cap || '#d8403a';
        g.beginPath();
        g.ellipse(x, y - s * 0.45, s * 0.32, s * 0.22, 0, Math.PI, 0);
        g.fill();
        g.fillStyle = '#ffffff';
        g.fillRect(Math.round(x - s * 0.15), Math.round(y - s * 0.58), 1, 1);
        g.fillRect(Math.round(x + s * 0.1), Math.round(y - s * 0.52), 1, 1);
    };

    // A bare, twisted tree (Shadow Hollow): a leaning trunk forking into crooked branches
    SK.TREES.dead = function (g, x, y, s, r, p) {
        const lean = (r() - 0.5) * s * 0.3, tw = Math.max(2, Math.round(s * 0.09)), h = s * 0.62;
        g.fillStyle = p.trunk;
        for (let i = 0; i <= h; i++) {
            const k = i / h, w = Math.max(1, Math.round(tw * (1 - k * 0.6)));
            g.fillRect(Math.round(x + lean * k * k - w / 2), Math.round(y - i), w, 1);
        }
        g.fillRect(Math.round(x - tw), Math.round(y - 1), tw * 2, 2); // roots
        const branch = (bx, by, ang, len, depth) => {
            let cx = bx, cy = by;
            for (let i = 0; i < Math.max(2, Math.round(len)); i++) {
                cx += Math.cos(ang); cy += Math.sin(ang);
                ang += (r() - 0.5) * 0.35;
                g.fillRect(Math.round(cx), Math.round(cy), depth > 1 ? 2 : 1, 1);
            }
            if (depth > 0) {
                branch(cx, cy, ang - 0.45 - r() * 0.35, len * 0.6, depth - 1);
                branch(cx, cy, ang + 0.4 + r() * 0.35, len * 0.55, depth - 1);
            }
        };
        const tx = x + lean, ty = y - h;
        branch(tx, ty, -Math.PI / 2 - 0.55, s * 0.24, 2);
        branch(tx, ty, -Math.PI / 2 + 0.5, s * 0.22, 2);
        branch(x + lean * 0.3, y - h * 0.55, r() < 0.5 ? -2.7 : -0.45, s * 0.16, 1);
        if (p.light) {
            g.fillStyle = p.light;
            for (let i = 2; i < h * 0.85; i += 2) g.fillRect(Math.round(x + lean * (i / h) * (i / h) - tw / 2), Math.round(y - i), 1, 1);
        }
    };

    // Tall tree trunks (forest)
    function trunks(B, o) {
        const c = makeCanvas(B.LW, o.base + 2);
        const g = c.getContext('2d');
        const r = rng(o.seed);
        let x = r() * o.gap[1];
        while (x < B.LW) {
            const w = Math.round(lerp(o.w[0], o.w[1], r()));
            const seed = Math.floor(r() * 1e9);
            for (const xx of [x, x - B.LW, x + B.LW]) {
                const tr = rng(seed);
                g.fillStyle = o.color;
                g.fillRect(Math.round(xx), 0, w, o.base);
                g.beginPath();
                g.moveTo(xx - w * 0.45, o.base + 1);
                g.lineTo(xx, o.base - w);
                g.lineTo(xx + w, o.base - w);
                g.lineTo(xx + w * 1.45, o.base + 1);
                g.fill();
                g.fillStyle = o.light;
                g.fillRect(Math.round(xx) + 1, 0, 1, o.base - w);
                g.fillStyle = o.bark;
                for (let k = 0; k < w * 2.5; k++) {
                    g.fillRect(Math.round(xx + 2 + tr() * (w - 3)), Math.round(tr() * o.base), 1, 2 + Math.round(tr() * 6));
                }
                if (o.moss) {
                    g.fillStyle = o.moss;
                    for (let k = 0; k < w; k++) g.fillRect(Math.round(xx + tr() * w), Math.round(o.base - tr() * w * 2.2), 1 + Math.round(tr() * 2), 1);
                }
            }
            x += w + lerp(o.gap[0], o.gap[1], r());
        }
        threshold(c);
        return { c, p: o.p, y: 0 };
    }

    // Leafy canopy hanging from the top edge (forest, foreground)
    function canopy(B, o) {
        const h = Math.round(B.VH * o.h);
        const c = makeCanvas(B.LW, h + 24);
        const g = c.getContext('2d');
        const r = rng(o.seed);
        g.fillStyle = o.dark;
        g.fillRect(0, 0, B.LW, Math.round(h * 0.3));
        let x = 0;
        while (x < B.LW) {
            const rad = lerp(4, 11, r());
            const y = h * 0.25 + r() * h * 0.5;
            const seed = Math.floor(r() * 1e9);
            for (const xx of [x, x - B.LW, x + B.LW]) {
                const cr = rng(seed);
                g.fillStyle = o.dark;
                SK.circle(g, xx, y, rad);
                g.fillStyle = o.mid;
                SK.circle(g, xx - 1, y - 1, rad * 0.72);
                g.fillStyle = o.light;
                SK.circle(g, xx - rad * 0.3, y - rad * 0.35, rad * 0.3);
                if (cr() < 0.35) {
                    const len = 6 + cr() * 18;
                    g.fillStyle = o.mid;
                    g.fillRect(Math.round(xx), Math.round(y), 1, Math.round(len));
                    for (let k = 4; k < len; k += 4) g.fillRect(Math.round(xx + (k % 8 ? 1 : -1)), Math.round(y + k), 1, 1);
                }
            }
            x += lerp(3, 9, r());
        }
        threshold(c);
        return c;
    }

    function stalactites(B, o) {
        const c = makeCanvas(B.LW, Math.round(B.VH * o.maxLen) + 6);
        const g = c.getContext('2d');
        const r = rng(o.seed);
        g.fillStyle = o.color;
        g.fillRect(0, 0, B.LW, o.band || 3);
        let x = 0;
        while (x < B.LW) {
            const w = lerp(o.w[0], o.w[1], r());
            const len = B.VH * lerp(o.maxLen * 0.3, o.maxLen, r());
            for (const xx of [x, x - B.LW, x + B.LW]) {
                g.fillStyle = o.color;
                g.beginPath();
                g.moveTo(xx - w / 2, 0); g.lineTo(xx + w / 2, 0); g.lineTo(xx + w * 0.08, len); g.lineTo(xx - w * 0.08, len); g.closePath(); g.fill();
                if (o.light) {
                    g.fillStyle = o.light;
                    g.beginPath();
                    g.moveTo(xx - w / 2, 0); g.lineTo(xx - w * 0.2, 0); g.lineTo(xx - w * 0.04, len * 0.9); g.closePath(); g.fill();
                }
            }
            x += w * 0.6 + lerp(o.gap[0], o.gap[1], r());
        }
        threshold(c);
        return { c, p: o.p, y: 0 };
    }

    function crystalLayer(B, o, glows) {
        const base = Math.round(o.base);
        const c = makeCanvas(B.LW, base + 3);
        const g = c.getContext('2d');
        const r = rng(o.seed);
        let x = r() * o.gap[1];
        while (x < B.LW) {
            const s = lerp(o.size[0], o.size[1], r());
            const pal = o.pals[Math.floor(r() * o.pals.length)];
            const seed = Math.floor(r() * 1e9);
            const by = base - Math.round(r() * (o.jitter || 0));
            for (const xx of [x, x - B.LW, x + B.LW]) SK.TREES.crystal(g, xx, by, s, rng(seed), pal);
            glows.push({ x, y: by - s * 0.45, r: s * 1.3, color: pal.glow, p: o.p, ph: r() * TAU, layerY: o.y || 0 });
            x += lerp(o.gap[0], o.gap[1], r());
        }
        threshold(c);
        return { c, p: o.p, y: o.y || 0 };
    }

    function drift(B, o) {
        const h = Math.round(B.VH * o.h);
        const c = makeCanvas(B.LW, h + 2);
        const g = c.getContext('2d');
        const r = rng(o.seed);
        let x = 0;
        while (x < B.LW) {
            const rx = lerp(12, 34, r()), ry = lerp(h * 0.35, h * 0.8, r());
            for (const xx of [x, x - B.LW, x + B.LW]) {
                g.fillStyle = o.shade;
                SK.ellipse(g, xx, h + 2, rx, ry);
                g.fillStyle = o.color;
                SK.ellipse(g, xx - 1, h + 3, rx * 0.95, ry * 0.92);
            }
            x += lerp(30, 90, r());
        }
        threshold(c);
        return { c, h };
    }

    const cloudPal = { light: '#ffffff', mid: '#f1f7ff', shade: '#cfe0f2' };

    SK.BIOMES = {
        // ------------------------------------------------------------ MEADOW
        meadow: {
            name: 'Sunny Meadow', weather: '☀️ Clear Day', badge: ['#fff4bf', '#d8a200', '#5a4300'],
            horizon: 0.5,
            light: { tint: '#fff1c4', tintA: 0.04, vignette: 0.16 },
            ambient: [['butterfly', 3], ['pollen', 16]],
            build(B) {
                const v = B.VH, L = { data: {} };
                L.sky = SK.skyCanvas(B, [[0, '#3f8fe0'], [0.55, '#79c1f4'], [1, '#d6f1ff']]);
                const sun = { x: Math.round(B.VW * 0.3), y: Math.round(B.H * 0.4), r: Math.max(6, Math.round(v * 0.045)) };
                const far = SK.makeClouds(B, { count: 4, pal: cloudPal, y: [B.H * 0.14, B.H * 0.5], size: [v * 0.16, v * 0.28], speed: [1.5, 3], p: 0.02, seed: 4 });
                const near = SK.makeClouds(B, { count: 3, pal: cloudPal, y: [B.H * 0.08, B.H * 0.32], size: [v * 0.28, v * 0.42], speed: [4, 7], p: 0.05, seed: 9 });
                L.back = [
                    { fn: (g, S) => { SK.drawSun(g, S, sun.x, sun.y, sun.r, { core: '#fffbe6', body: '#ffe680', rim: '#ffc83a', glow: '#fff1a8', rays: true }); SK.drawClouds(g, S, far); } },
                    SK.ridge(B, { y: B.H - v * 0.1, amp: v * 0.075, sharp: true, seed: 12, color: '#93b9df', light: '#b6d2ee', snow: B.H - v * 0.15, snowColor: '#eef5ff', p: 0.05, haze: '#cfe8fa', hazeH: v * 0.12, hazeA: 0.85 }),
                    { fn: (g, S) => SK.drawClouds(g, S, near) },
                    SK.ridge(B, { y: B.H - v * 0.035, amp: v * 0.03, seed: 5, color: '#5aa552', light: '#73bd62', p: 0.16, harm: [[1, 1], [3, 0.4], [6, 0.2]], haze: '#bfe3f5', hazeH: v * 0.08, hazeA: 0.35,
                        trees: { kind: 'round', gap: [v * 0.05, v * 0.14], size: [v * 0.07, v * 0.11], sink: 2, jitter: 2, pal: { trunk: '#5a4630', dark: '#3c8a45', mid: '#4ea455', light: '#6cc06a' } } }),
                    SK.ridge(B, { y: B.H + 1, amp: v * 0.012, seed: 8, color: '#69b94f', p: 0.3,
                        trees: { kind: ['round', 'bush', 'bush'], gap: [v * 0.08, v * 0.22], size: [v * 0.08, v * 0.15], sink: 2, pal: { trunk: '#6a4f32', dark: '#3f8f3c', mid: '#57ad4a', light: '#7ccd5e', berry: '#e04848' } } })
                ];
                const cols = ['#ff6b6b', '#ffd84a', '#ffffff', '#c58aff', '#ff9ad5'];
                L.ground = SK.groundTex(B, {
                    seed: 31, stops: [[0, '#86cc62'], [0.4, '#6fbd4f'], [1, '#55a23b']], stripe: 0.05, speck: 0.08,
                    path: { color: '#d9b67c', light: '#e8cb95', dark: '#c09a60', edge: '#9c7a48', lip: '#9be07a' },
                    decals: I => {
                        I.scatter(260, (x, y, t) => SK.decal.tuft(I.g, x, y, t, '#4f9a37', '#8ad66a'), { offPath: true });
                        I.scatter(150, (x, y, t) => SK.decal.flower(I.g, x, y, t, cols[Math.floor(I.r() * cols.length)]), { offPath: true });
                        I.scatter(45, (x, y, t) => SK.decal.pebble(I.g, x, y, t, '#a8875a', '#efd9aa'), { onPath: true });
                    }
                }).c;
                L.props = [
                    SK.props(B, { gy: Math.round(B.GH * 0.12), kinds: ['round', 'bush'], size: [v * 0.1, v * 0.17], gap: [v * 0.4, v * 0.9], seed: 41, shadow: 'rgba(30,90,30,0.35)',
                        pal: { trunk: '#5e4630', dark: '#3a8a3a', mid: '#52a848', light: '#78c860', berry: '#ff5a5a' } }),
                    SK.props(B, { gy: Math.round(B.GH * 0.95), kinds: ['bush'], size: [v * 0.05, v * 0.08], gap: [v * 0.6, v * 1.3], seed: 44,
                        pal: { dark: '#3a8a34', mid: '#5aae48', berry: '#ffd84a' } })
                ];
                L.blades = SK.makeBlades(B, { colors: ['#3f8f2e', '#4fa63a', '#69bf48'], h: [v * 0.03, v * 0.065], gap: [5, 18], seed: 51 });
                return L;
            },
            front(g, S, L) { SK.drawBlades(g, S, L.blades); }
        },

        // ------------------------------------------------------------ FOREST
        forest: {
            name: 'Whispering Woods', weather: '🍃 Breezy', badge: ['#dff5c8', '#4f8a2f', '#23401a'],
            horizon: 0.56,
            light: { tint: '#d6ffb8', tintA: 0.07, vignette: 0.34 },
            ambient: [['leaf', 9], ['mote', 14]],
            build(B) {
                const v = B.VH, L = { data: {} };
                L.sky = SK.skyCanvas(B, [[0, '#a9dc9a'], [0.5, '#d2efb4'], [1, '#f4fbd8']]);
                L.back = [
                    trunks(B, { w: [3, 7], gap: [4, 16], color: '#9cc095', bark: '#8cb286', light: '#b4d4ac', p: 0.06, base: B.H + 2, seed: 3 }),
                    SK.ridge(B, { y: B.H - v * 0.03, amp: v * 0.025, seed: 6, color: '#5f9a5a', light: '#74ae6a', p: 0.12, haze: '#d8f0c0', hazeA: 0.45,
                        trees: { kind: 'bush', gap: [v * 0.04, v * 0.09], size: [v * 0.06, v * 0.1], pal: { dark: '#4f8a4c', mid: '#66a35e' } } }),
                    trunks(B, { w: [8, 15], gap: [20, 70], color: '#5a4632', bark: '#45352a', light: '#7a6046', moss: '#5f8a3a', p: 0.28, base: B.H + 3, seed: 8 }),
                    SK.ridge(B, { y: B.H + 1, amp: v * 0.015, seed: 13, color: '#3f7a3a', p: 0.36,
                        trees: { kind: ['bush', 'bush', 'round'], gap: [v * 0.06, v * 0.16], size: [v * 0.07, v * 0.13], pal: { trunk: '#4a3a2a', dark: '#2f6a32', mid: '#3f8040', light: '#58a050', berry: '#7fb0ff' } } })
                ];
                L.ground = SK.groundTex(B, {
                    seed: 33, stops: [[0, '#5f9a44'], [1, '#3f7a2e']], stripe: 0.06, speck: 0.1,
                    path: { color: '#a0805a', light: '#b8966a', dark: '#86694a', edge: '#5e4a34', lip: '#6fae4e' },
                    decals: I => {
                        I.scatter(220, (x, y, t) => SK.decal.tuft(I.g, x, y, t, '#2f6a28', '#6aa84a'), { offPath: true });
                        const leaves = ['#d88a2a', '#c8582a', '#e8c040', '#8aa83a'];
                        I.scatter(160, (x, y) => { I.g.fillStyle = leaves[Math.floor(I.r() * leaves.length)]; I.g.fillRect(x, y, 2, 1); });
                        I.scatter(16, (x, y, t) => SK.TREES.mushroom(I.g, x, y, 4 + t * 6, I.r, { cap: I.r() < 0.5 ? '#d8403a' : '#e0a030' }), { offPath: true });
                        I.scatter(30, (x, y, t) => SK.decal.pebble(I.g, x, y, t, '#5e4a34', '#c8aa7a'), { onPath: true });
                    }
                }).c;
                L.props = [
                    SK.props(B, { gy: Math.round(B.GH * 0.1), kinds: ['bush', 'mushroom', 'bush'], size: [v * 0.08, v * 0.14], gap: [v * 0.3, v * 0.7], seed: 61, shadow: 'rgba(20,50,20,0.35)',
                        pal: { dark: '#2f6a2c', mid: '#46883c', berry: '#ff7aa0', cap: '#d8403a', stem: '#efe2c8' } })
                ];
                L.data.canopy = canopy(B, { h: 0.2, seed: 71, dark: '#21462a', mid: '#2e6034', light: '#4a8a42' });
                const r = rng(5);
                L.data.shafts = Array.from({ length: 5 }, () => ({ x: r() * (B.VW + 80), w: 6 + r() * 14, slant: v * (0.15 + r() * 0.12), a: 0.05 + r() * 0.05, sp: 0.4 + r() * 0.6, ph: r() * TAU }));
                L.blades = SK.makeBlades(B, { colors: ['#24522a', '#2f6a30', '#3f803a'], h: [v * 0.04, v * 0.09], gap: [4, 14], seed: 52 });
                return L;
            },
            front(g, S, L) {
                const B = S.B;
                // god rays falling through the leaves
                g.save();
                g.globalCompositeOperation = 'lighter';
                for (const s of L.data.shafts) {
                    const x = wrap(s.x - S.camX * 0.3, S.VW + 80) - 40;
                    const a = s.a * (0.55 + 0.45 * Math.sin(S.t * s.sp + s.ph));
                    g.fillStyle = `rgba(255,240,170,${a.toFixed(3)})`;
                    g.beginPath();
                    g.moveTo(x, 0); g.lineTo(x + s.w, 0); g.lineTo(x + s.w + s.slant * 1.6, B.VH); g.lineTo(x + s.slant * 1.6, B.VH);
                    g.fill();
                }
                g.restore();
                SK.drawBlades(g, S, L.blades);
                const sway = Math.round(Math.sin(S.t * 0.7) * 1.5);
                SK.drawWrapped(g, L.data.canopy, S.camX * 0.55 - sway, -2, S.VW);
            }
        },

        // ------------------------------------------------------------ COAST
        coast: {
            name: 'Azure Coast', weather: '🌊 Sea Breeze', badge: ['#d4f1ff', '#2a8fd0', '#0d3d5c'],
            horizon: 0.42,
            light: { tint: '#fff3d6', tintA: 0.04, vignette: 0.14 },
            ambient: [['gull', 3]],
            build(B) {
                const v = B.VH, L = { data: {} };
                L.sky = SK.skyCanvas(B, [[0, '#2f8ee0'], [0.6, '#7fc8f4'], [1, '#d9f3ff']]);
                const sun = { x: Math.round(B.VW * 0.24), y: Math.round(B.H * 0.45), r: Math.max(6, Math.round(v * 0.045)) };
                const clouds = SK.makeClouds(B, { count: 4, pal: cloudPal, y: [B.H * 0.1, B.H * 0.55], size: [v * 0.2, v * 0.38], speed: [2, 5], p: 0.03, seed: 14 });
                L.back = [
                    { fn: (g, S) => { SK.drawSun(g, S, sun.x, sun.y, sun.r, { core: '#fffbe6', body: '#ffe88a', rim: '#ffcc44', glow: '#fff4c0', rays: true }); SK.drawClouds(g, S, clouds); } },
                    SK.ridge(B, { y: B.H + v * 0.02, amp: v * 0.06, island: 0.35, seed: 17, color: '#7fa6be', light: '#9cc0d6', p: 0.04, haze: '#c4e4f4', hazeA: 0.5, hazeH: 8 })
                ];
                const waterH = Math.round(B.GH * 0.3);
                const water = makeCanvas(B.VW, waterH + 8);
                SK.ditherGradient(water.getContext('2d'), 0, 0, B.VW, waterH + 8, [[0, '#2a7fc4'], [0.5, '#3aa0d8'], [1, '#68cde8']], 8);
                const r = rng(19);
                const waves = [];
                for (let i = 0; i < 70; i++) {
                    const gy = Math.floor(Math.pow(r(), 0.8) * (waterH - 2)) + 1;
                    const d = gy / waterH;
                    waves.push({ gy, x: r() * (B.VW + 40), len: Math.round(2 + d * 10 * r()), sp: (r() - 0.5) * 6, ph: r() * TAU });
                }
                L.data = { waterH, water, waves, sunX: sun.x, wet: '#c2a672' };
                L.ground = SK.groundTex(B, {
                    seed: 35, stops: [[0, '#bc9f6c'], [0.32, '#c9ad78'], [0.38, '#e6cf98'], [1, '#f2dca6']], stripe: 0.03, speck: 0.12,
                    path: { color: '#e4cb92', light: '#f0dab0', dark: '#d6bb84', edge: '#d2b680' },
                    decals: I => {
                        const shells = ['#ffffff', '#ffd0d8', '#ffe0b0'];
                        I.scatter(90, (x, y) => { if (y < waterH + 3) return; I.g.fillStyle = shells[Math.floor(I.r() * 3)]; I.g.fillRect(x, y, 2, 1); });
                        I.scatter(10, (x, y) => { if (y < waterH + 6) return; I.g.fillStyle = '#ff8a5a'; I.g.fillRect(x - 1, y, 3, 1); I.g.fillRect(x, y - 1, 1, 3); }, { offPath: true });
                        I.scatter(40, (x, y) => { if (y > waterH + 8) return; I.g.fillStyle = '#3f6a3a'; I.g.fillRect(x, y, 3, 1); I.g.fillRect(x + 1, y - 1, 1, 1); });
                    }
                }).c;
                L.props = [
                    SK.props(B, { gy: waterH + 4, kinds: ['palm'], size: [v * 0.22, v * 0.34], gap: [v * 0.7, v * 1.4], seed: 81, shadow: 'rgba(120,90,40,0.3)',
                        pal: { trunk: '#9a7448', trunkLight: '#b48a58', dark: '#2f8a3a', mid: '#4aa848', nut: '#6b4a2a' } }),
                    SK.props(B, { gy: Math.round(B.GH * 0.94), kinds: ['rock'], size: [v * 0.04, v * 0.08], gap: [v * 0.7, v * 1.4], seed: 83, pal: { dark: '#8a8478', mid: '#b2aca0' } })
                ];
                L.blades = SK.makeBlades(B, { colors: ['#8aa84a', '#a8c060', '#6f9440'], h: [v * 0.03, v * 0.07], gap: [14, 50], seed: 53 });
                return L;
            },
            groundFx(g, S, L) {
                const B = S.B, D = L.data, H = B.H;
                g.drawImage(D.water, 0, H);
                for (const w of D.waves) {
                    const x = wrap(w.x + S.t * w.sp - S.camX * B.pAt(w.gy), S.VW + 40) - 20;
                    const a = 0.25 + 0.3 * Math.sin(S.t * 1.4 + w.ph);
                    if (a <= 0.05) continue;
                    g.fillStyle = `rgba(225,250,255,${a.toFixed(2)})`;
                    g.fillRect(Math.round(x), H + w.gy, w.len, 1);
                }
                // sun glitter
                const step = Math.floor(S.t * 8);
                for (let i = 0; i < 12; i++) {
                    const h = Math.sin(i * 91.7 + step * 12.9898) * 43758.5453;
                    const f = h - Math.floor(h);
                    const gy = Math.floor(f * D.waterH * 0.8) + 1;
                    const x = D.sunX + Math.round((Math.sin(i * 7.1 + step) * 0.5) * (4 + gy * 0.6));
                    g.fillStyle = '#ffffff';
                    g.fillRect(x, H + gy, 1, 1);
                }
                // animated shoreline with foam
                const swash = Math.sin(S.t * 0.8) * 2.5 + Math.sin(S.t * 1.9) * 0.8;
                const pw = B.pAt(D.waterH);
                for (let x = 0; x < S.VW; x++) {
                    const wx = x + S.camX * pw;
                    const sy = H + D.waterH - 3 + Math.round(swash + Math.sin(wx * 0.045 + S.t * 0.6) * 2 + Math.sin(wx * 0.13) * 0.8);
                    g.fillStyle = D.wet;
                    g.fillRect(x, sy + 1, 1, H + D.waterH + 8 - sy);
                    g.fillStyle = '#ffffff';
                    g.fillRect(x, sy, 1, 1);
                    if ((Math.floor(wx) + Math.floor(S.t * 5)) % 6 < 2) g.fillRect(x, sy - 1, 1, 1);
                    g.fillStyle = 'rgba(255,255,255,0.35)';
                    g.fillRect(x, sy - 3, 1, 1);
                }
            },
            front(g, S, L) { SK.drawBlades(g, S, L.blades); }
        },

        // ------------------------------------------------------------ SNOW
        snow: {
            name: 'Frostpeak Trail', weather: '❄️ Snowfall', badge: ['#eaf3ff', '#7a9cc6', '#2a3f5c'],
            horizon: 0.5,
            light: { tint: '#cfe0ff', tintA: 0.12, vignette: 0.22 },
            ambient: [['snow', 130]],
            build(B) {
                const v = B.VH, L = { data: {} };
                L.sky = SK.skyCanvas(B, [[0, '#8aa3c8'], [0.6, '#b9cbe3'], [1, '#e9f0f9']]);
                const clouds = SK.makeClouds(B, { count: 5, pal: { light: '#f3f6fb', mid: '#e1e8f2', shade: '#c3cfdf', alpha: 0.85 }, y: [B.H * 0.02, B.H * 0.4], size: [v * 0.3, v * 0.5], speed: [2, 4], p: 0.03, seed: 23 });
                L.back = [
                    { fn: (g, S) => { SK.drawSun(g, S, Math.round(S.VW * 0.66), Math.round(B.H * 0.42), Math.max(5, Math.round(v * 0.035)), { core: '#fbfdff', rim: '#e6eef8', glow: '#ffffff', glowA: 0.35 }); SK.drawClouds(g, S, clouds); } },
                    SK.ridge(B, { y: B.H - v * 0.12, amp: v * 0.09, sharp: true, seed: 24, color: '#a9bad4', light: '#d6e2f2', snow: B.H - v * 0.13, p: 0.05, haze: '#dfe8f4', hazeH: v * 0.1, hazeA: 0.8 }),
                    SK.ridge(B, { y: B.H - v * 0.05, amp: v * 0.06, sharp: true, seed: 22, color: '#8299b8', light: '#a8bbd4', dark: '#6f86a6', snow: B.H - v * 0.07, p: 0.12, haze: '#d4e0ee', hazeH: v * 0.06, hazeA: 0.6 }),
                    SK.ridge(B, { y: B.H - v * 0.01, amp: v * 0.02, seed: 25, color: '#e6eef8', light: '#f8fbff', p: 0.25,
                        trees: { kind: 'pine', gap: [v * 0.03, v * 0.1], size: [v * 0.08, v * 0.14], sink: 2, pal: { trunk: '#4a3a2e', dark: '#24443f', mid: '#2f5a52', snow: '#f4f8ff' } } })
                ];
                L.ground = SK.groundTex(B, {
                    seed: 37, stops: [[0, '#dce6f2'], [1, '#f6f9fd']], stripe: 0.03, speck: 0.06,
                    path: { color: '#c9d6e8', light: '#dbe5f2', dark: '#b4c4da', edge: '#a8b9d0', lip: '#ffffff' },
                    decals: I => {
                        I.scatter(60, (x, y, t) => { I.g.fillStyle = '#9fb0c4'; I.g.fillRect(x, y, 2, 1); I.g.fillRect(x + 3, y + 1, 2, 1); }, { onPath: true });
                        I.scatter(40, (x, y, t) => { SK.decal.pebble(I.g, x, y, t, '#6a7688', '#ffffff'); }, { offPath: true });
                        I.scatter(80, (x, y, t) => SK.decal.tuft(I.g, x, y, t, '#8fa8b8', '#d8e6ee'), { offPath: true });
                    }
                }).c;
                L.props = [
                    SK.props(B, { gy: Math.round(B.GH * 0.08), kinds: ['pine'], size: [v * 0.16, v * 0.26], gap: [v * 0.25, v * 0.7], seed: 91, shadow: 'rgba(90,120,160,0.35)',
                        pal: { trunk: '#4a3a2e', dark: '#1f3f3a', mid: '#2b544c', snow: '#f8fbff' } }),
                    SK.props(B, { gy: Math.round(B.GH * 0.95), kinds: ['rock'], size: [v * 0.04, v * 0.07], gap: [v * 0.7, v * 1.4], seed: 93, pal: { dark: '#6a7688', mid: '#f4f8ff' } })
                ];
                L.data.drift = drift(B, { h: 0.06, seed: 95, color: '#f8fbff', shade: '#c8d6e8' });
                L.blades = SK.makeBlades(B, { colors: ['#9fb6c6', '#b9cdd9', '#7f98aa'], h: [v * 0.03, v * 0.06], gap: [10, 30], seed: 54 });
                return L;
            },
            front(g, S, L) {
                SK.drawWrapped(g, L.data.drift.c, S.camX * 1.35, S.VH - L.data.drift.h, S.VW);
                SK.drawBlades(g, S, L.blades);
            }
        },

        // ------------------------------------------------------------ CANYON
        canyon: {
            name: 'Sunset Canyon', weather: '🌵 Hot Wind', badge: ['#ffe0c2', '#d2602e', '#5c230c'],
            horizon: 0.55,
            light: { tint: '#ff9a52', tintA: 0.15, vignette: 0.32 },
            ambient: [['dust', 22]],
            build(B) {
                const v = B.VH, L = { data: {} };
                L.sky = SK.skyCanvas(B, [[0, '#2c1d58'], [0.3, '#6e3478'], [0.62, '#d85a5e'], [0.85, '#f79a62'], [1, '#ffd08a']], 12);
                const sun = { x: Math.round(B.VW * 0.62), y: Math.round(B.H - v * 0.05), r: Math.max(8, Math.round(v * 0.085)) };
                const clouds = SK.makeClouds(B, { count: 7, streak: true, pal: { light: '#ffb0a0', mid: '#d86a8a', shade: '#8a4a7a' }, y: [B.H * 0.12, B.H * 0.62], size: [v * 0.2, v * 0.5], speed: [1, 3], p: 0.02, seed: 27 });
                L.back = [
                    { fn: (g, S) => { SK.drawSun(g, S, sun.x, sun.y, sun.r, { core: '#fff6d0', body: '#ffd27a', rim: '#ffa050', glow: '#ff9a5a', glowR: 5, glowA: 0.6 }); SK.drawClouds(g, S, clouds); } },
                    SK.ridge(B, { y: B.H - v * 0.07, amp: v * 0.06, plateau: 2.5, seed: 33, color: '#7a3a5a', rim: '#b4587a', p: 0.05, haze: '#e07a6a', hazeA: 0.5, hazeH: v * 0.08 }),
                    SK.ridge(B, { y: B.H - v * 0.03, amp: v * 0.075, plateau: 3, seed: 35, color: '#9c4636', light: '#c46446', dark: '#7a3426', strata: '#b0553e', rim: '#ff9a6a', p: 0.14 })
                ];
                L.ground = SK.groundTex(B, {
                    seed: 39, stops: [[0, '#c46e44'], [1, '#e09a5c']], stripe: 0.05, speck: 0.1,
                    path: { color: '#eab47a', light: '#f4c890', dark: '#d49a62', edge: '#b67a48', lip: '#c98a50' },
                    decals: I => {
                        I.scatter(30, (x, y) => {
                            I.g.fillStyle = '#a85a34';
                            let cx = x, cy = y;
                            for (let k = 0; k < 8; k++) { I.g.fillRect(cx, cy, 1, 1); cx += I.r() < 0.5 ? 1 : -1; cy += I.r() < 0.5 ? 1 : 0; }
                        }, { offPath: true });
                        I.scatter(60, (x, y, t) => SK.decal.pebble(I.g, x, y, t, '#9a5232', '#f0b07a'));
                        I.scatter(90, (x, y, t) => SK.decal.tuft(I.g, x, y, t, '#a87830', '#d8a850'), { offPath: true });
                    }
                }).c;
                L.props = [
                    SK.props(B, { gy: Math.round(B.GH * 0.1), kinds: ['cactus', 'cactus', 'rock'], size: [v * 0.1, v * 0.18], gap: [v * 0.35, v * 0.8], seed: 101, shadow: 'rgba(90,30,20,0.35)',
                        pal: { dark: '#3f6a3a', light: '#ffa060', rock: { dark: '#8a3e2a', mid: '#c8664a' } } }),
                    SK.props(B, { gy: Math.round(B.GH * 0.95), kinds: ['rock'], size: [v * 0.05, v * 0.08], gap: [v * 0.6, v * 1.3], seed: 103, pal: { dark: '#8a3e2a', mid: '#c8664a' } })
                ];
                L.blades = SK.makeBlades(B, { colors: ['#c9963e', '#a8782e', '#d8b060'], h: [v * 0.03, v * 0.06], gap: [8, 24], seed: 55 });
                return L;
            },
            events(S, L, dt) {
                L.data.tumble = (L.data.tumble == null ? 4 : L.data.tumble) - dt;
                if (L.data.tumble <= 0) {
                    L.data.tumble = 8 + Math.random() * 8;
                    SK.FX.spawnTumbleweed(S);
                }
            },
            front(g, S, L) { SK.drawBlades(g, S, L.blades); }
        },

        // ------------------------------------------------------------ NIGHT
        night: {
            name: 'Moonlit Plains', weather: '🌙 Clear Night', badge: ['#c9d4ff', '#3a4ea0', '#0f1640'],
            horizon: 0.55,
            light: { tint: '#3c50a8', tintA: 0.3, vignette: 0.45 },
            ambient: [['firefly', 16]],
            build(B) {
                const v = B.VH, L = { data: {} };
                L.sky = SK.skyCanvas(B, [[0, '#060a22'], [0.55, '#151f52'], [1, '#33468a']], 10);
                const stars = SK.makeStars(B, Math.round(B.VW * 0.2), B.H * 0.9, 41);
                const moon = { x: Math.round(B.VW * 0.7), y: Math.round(B.H * 0.42), r: Math.max(6, Math.round(v * 0.05)) };
                const clouds = SK.makeClouds(B, { count: 4, streak: true, pal: { light: '#4a5a9a', mid: '#2e3a72', shade: '#1e2858' }, y: [B.H * 0.2, B.H * 0.7], size: [v * 0.25, v * 0.5], speed: [1, 2.5], p: 0.02, seed: 43 });
                L.data.shoot = { cd: 3 };
                L.back = [
                    { fn: (g, S) => {
                        SK.drawStars(g, S, stars);
                        const sh = L.data.shoot;
                        if (sh.life > 0) {
                            const k = 1 - sh.life / sh.max;
                            const x = sh.x + sh.vx * k, y = sh.y + sh.vy * k;
                            for (let i = 0; i < 14; i++) {
                                g.fillStyle = `rgba(255,255,230,${((1 - i / 14) * Math.min(1, sh.life * 3)).toFixed(2)})`;
                                g.fillRect(Math.round(x - sh.vx * 0.02 * i), Math.round(y - sh.vy * 0.02 * i), 1, 1);
                            }
                        }
                        SK.drawMoon(g, S, moon.x, moon.y, moon.r);
                        SK.drawClouds(g, S, clouds);
                    } },
                    SK.ridge(B, { y: B.H - v * 0.06, amp: v * 0.06, sharp: true, seed: 45, color: '#1b2452', light: '#2a376e', p: 0.05 }),
                    SK.ridge(B, { y: B.H - v * 0.01, amp: v * 0.02, seed: 47, color: '#152c38', light: '#1e3c48', p: 0.2,
                        trees: { kind: ['round', 'pine'], gap: [v * 0.05, v * 0.16], size: [v * 0.08, v * 0.13], sink: 2, pal: { trunk: '#1a1a22', dark: '#0f2026', mid: '#16303a', light: '#21434e' } } })
                ];
                L.ground = SK.groundTex(B, {
                    seed: 49, stops: [[0, '#1f3e3a'], [1, '#2a5644']], stripe: 0.06, speck: 0.08,
                    path: { color: '#4c5468', light: '#5d6680', dark: '#3c4458', edge: '#2e3446', lip: '#3a6a58' },
                    decals: I => {
                        I.scatter(200, (x, y, t) => SK.decal.tuft(I.g, x, y, t, '#173a2e', '#2f6a52'), { offPath: true });
                        const glow = ['#7ff0ff', '#ff9af0', '#fff59a'];
                        I.scatter(70, (x, y, t) => SK.decal.flower(I.g, x, y, t, glow[Math.floor(I.r() * 3)]), { offPath: true });
                        I.scatter(30, (x, y, t) => SK.decal.pebble(I.g, x, y, t, '#2e3446', '#7a84a0'), { onPath: true });
                    }
                }).c;
                L.props = [
                    SK.props(B, { gy: Math.round(B.GH * 0.08), kinds: ['round', 'bush'], size: [v * 0.1, v * 0.18], gap: [v * 0.4, v * 0.9], seed: 111, shadow: 'rgba(0,0,20,0.4)',
                        pal: { trunk: '#1a1a24', dark: '#0e2228', mid: '#163238', light: '#22464c', berry: '#7ff0ff' } })
                ];
                L.blades = SK.makeBlades(B, { colors: ['#143428', '#1c4434', '#255440'], h: [v * 0.035, v * 0.07], gap: [5, 16], seed: 56 });
                return L;
            },
            events(S, L, dt) {
                const sh = L.data.shoot;
                if (sh.life > 0) { sh.life -= dt; return; }
                sh.cd -= dt;
                if (sh.cd <= 0) {
                    sh.cd = 5 + Math.random() * 7;
                    sh.max = sh.life = 0.7;
                    sh.x = S.VW * (0.15 + Math.random() * 0.6);
                    sh.y = S.B.H * (0.05 + Math.random() * 0.25);
                    sh.vx = S.VW * (Math.random() < 0.5 ? -0.25 : 0.25);
                    sh.vy = S.B.H * 0.3;
                }
            },
            front(g, S, L) { SK.drawBlades(g, S, L.blades); }
        },

        // ------------------------------------------------------------ CAVE
        cave: {
            name: 'Crystal Cavern', weather: '💎 Underground', badge: ['#e6d6ff', '#8a5ad8', '#2a1450'],
            horizon: 0.55,
            light: { tint: '#6a58b8', tintA: 0.24, vignette: 0.5, dark: { color: '#07040f', alpha: 0.5 } },
            ambient: [['mote', 22], ['drip', 4]],
            build(B) {
                const v = B.VH, L = { data: { glows: [] } };
                L.sky = SK.skyCanvas(B, [[0, '#0e0a1a'], [0.5, '#1c1530'], [1, '#2a2244']], 8);
                const cyan = { dark: '#3fa8d0', light: '#c8f8ff', glow: '#6fe8ff' };
                const pink = { dark: '#c050c8', light: '#ffd0fa', glow: '#ff7af0' };
                L.back = [
                    SK.ridge(B, { y: B.H - v * 0.08, amp: v * 0.1, seed: 51, color: '#1e1832', light: '#2a2244', p: 0.06 }),
                    stalactites(B, { color: '#1a1430', light: '#2a2246', w: [6, 16], gap: [2, 12], maxLen: 0.2, p: 0.08, seed: 52, band: 6 }),
                    crystalLayer(B, { base: B.H - v * 0.01, size: [v * 0.04, v * 0.08], gap: [v * 0.12, v * 0.35], pals: [cyan, pink], p: 0.18, seed: 53, jitter: 4 }, L.data.glows),
                    SK.ridge(B, { y: B.H - v * 0.01, amp: v * 0.025, seed: 54, color: '#2e2648', light: '#3e3460', p: 0.22 }),
                    stalactites(B, { color: '#241c3a', light: '#3a3058', w: [8, 20], gap: [10, 40], maxLen: 0.24, p: 0.3, seed: 55, band: 4 })
                ];
                L.ground = SK.groundTex(B, {
                    seed: 57, stops: [[0, '#2e2640'], [1, '#463c5c']], stripe: 0.06, speck: 0.12,
                    path: { color: '#584e70', light: '#6a6084', dark: '#4a4060', edge: '#3a3250', lip: '#2e2644' },
                    decals: I => {
                        I.scatter(60, (x, y, t) => SK.decal.pebble(I.g, x, y, t, '#2a2238', '#7a6e96'));
                        I.scatter(40, (x, y) => { I.g.fillStyle = I.r() < 0.5 ? '#6fe8ff' : '#ff8af4'; I.g.fillRect(x, y - 1, 1, 2); I.g.fillStyle = '#ffffff'; I.g.fillRect(x, y - 1, 1, 1); }, { offPath: true });
                        I.scatter(10, (x, y, t) => SK.decal.puddle(I.g, x, y, t, '#2a3456', '#6fd8ff'), { offPath: true });
                    }
                }).c;
                // stalagmites + a crystal row standing on the ground behind the path
                const gy = Math.round(B.GH * 0.1);
                const crys = SK.props(B, { gy, kinds: ['rock'], size: [v * 0.08, v * 0.14], gap: [v * 0.6, v * 1.2], seed: 61, shadow: 'rgba(0,0,0,0.4)', pal: { dark: '#2a2240', mid: '#3e3460' } });
                const glowRow = [];
                const crys2 = crystalLayer(B, { base: crys.c.height - 3, size: [v * 0.07, v * 0.12], gap: [v * 0.45, v * 1.0], pals: [cyan, pink], p: crys.p, seed: 63, y: crys.y }, glowRow);
                crys2.gy = gy;
                L.data.glows.push(...glowRow);
                L.props = [crys, crys2];
                L.data.front = stalactites(B, { color: '#0c0816', light: '#181026', w: [14, 30], gap: [60, 160], maxLen: 0.12, p: 1.2, seed: 65, band: 2 });
                L.data.drift = drift(B, { h: 0.07, seed: 67, color: '#120c1e', shade: '#1e1630' });
                return L;
            },
            back2(g, S, L) {
                // pulsing crystal glows (drawn after back layers & props)
                g.save();
                g.globalCompositeOperation = 'lighter';
                for (const gl of L.data.glows) {
                    const x = wrap(gl.x - S.camX * gl.p, S.B.LW);
                    const pulse = 0.65 + 0.35 * Math.sin(S.t * 1.6 + gl.ph);
                    for (const xx of [x, x - S.B.LW]) {
                        if (xx < -gl.r * 2 || xx > S.VW + gl.r * 2) continue;
                        const y = gl.y + gl.layerY;
                        const gr = g.createRadialGradient(xx, y, 0, xx, y, gl.r * 2);
                        gr.addColorStop(0, SK.rgba(gl.color, 0.32 * pulse));
                        gr.addColorStop(1, SK.rgba(gl.color, 0));
                        g.fillStyle = gr;
                        g.fillRect(xx - gl.r * 2, y - gl.r * 2, gl.r * 4, gl.r * 4);
                    }
                }
                g.restore();
            },
            lights(S, L) {
                const out = [];
                for (const gl of L.data.glows) {
                    const x = wrap(gl.x - S.camX * gl.p, S.B.LW);
                    for (const xx of [x, x - S.B.LW]) if (xx > -40 && xx < S.VW + 40) out.push({ x: xx, y: gl.y + gl.layerY, r: gl.r * 3, a: 0.7 });
                }
                return out;
            },
            front(g, S, L) {
                SK.drawWrapped(g, L.data.drift.c, S.camX * 1.35, S.VH - L.data.drift.h, S.VW);
                SK.drawWrapped(g, L.data.front.c, S.camX * 1.2, 0, S.VW);
            }
        },

        // ------------------------------------------------------------ SHADOW HOLLOW
        hollow: {
            name: 'Shadow Hollow', weather: '🌑 Endless Dusk', badge: ['#ffc8dc', '#8a2a5a', '#240a1e'],
            horizon: 0.55,
            light: { tint: '#6a2a5e', tintA: 0.22, vignette: 0.5 },
            ambient: [['mote', 18]],
            build(B) {
                const v = B.VH, L = { data: { eyes: [] } };
                L.sky = SK.skyCanvas(B, [[0, '#10061c'], [0.42, '#341032'], [0.78, '#7a2438'], [1, '#c84a3e']], 10);
                const sun = { x: Math.round(B.VW * 0.3), y: Math.round(B.H * 0.9), r: Math.max(8, Math.round(v * 0.075)) };
                const clouds = SK.makeClouds(B, { count: 5, streak: true, pal: { light: '#8a3a52', mid: '#5a2040', shade: '#341430' }, y: [B.H * 0.15, B.H * 0.7], size: [v * 0.3, v * 0.6], speed: [1, 2.5], p: 0.02, seed: 151 });
                const tree = { trunk: '#120814', light: '#24142a' };
                L.back = [
                    { fn: (g, S) => {
                        SK.drawSun(g, S, sun.x, sun.y, sun.r, { glow: '#ff4a3a', glowA: 0.5, glowR: 5, rim: '#a8202e', body: '#e8443a', core: '#ff8a5a' });
                        SK.drawClouds(g, S, clouds);
                    } },
                    SK.ridge(B, { y: B.H - v * 0.08, amp: v * 0.09, sharp: true, seed: 153, color: '#2a0e2a', light: '#401838', p: 0.05 }),
                    SK.ridge(B, { y: B.H - v * 0.03, amp: v * 0.03, seed: 155, color: '#1e0a20', light: '#2c1230', p: 0.12,
                        trees: { kind: ['dead', 'dead', 'pine'], gap: [v * 0.03, v * 0.08], size: [v * 0.08, v * 0.13], sink: 2, pal: { ...tree, dark: '#1a0a1e', mid: '#221028' } } }),
                    { fn: (g, S) => {
                        // eyes glinting in the dark between the trees, blinking now and then
                        const LW = S.B.LW;
                        for (const e of L.data.eyes) {
                            const k = Math.sin(S.t * 0.35 + e.ph);
                            if (k < 0.35 || Math.sin(S.t * 2.7 + e.ph * 5) > 0.93) continue;
                            const x = Math.round(wrap(e.x - S.camX * 0.12, LW));
                            if (x > S.VW + 4) continue;
                            const a = Math.min(1, (k - 0.35) * 3);
                            g.fillStyle = SK.rgba(e.c, 0.25 * a);
                            g.fillRect(x - 1, e.y - 1, e.gap + 3, 3);
                            g.fillStyle = SK.rgba(e.c, a);
                            g.fillRect(x, e.y, 1, 1);
                            g.fillRect(x + e.gap, e.y, 1, 1);
                        }
                    } },
                    SK.ridge(B, { y: B.H + 1, amp: v * 0.012, seed: 157, color: '#170818', p: 0.2,
                        trees: { kind: ['dead', 'dead', 'bush'], gap: [v * 0.12, v * 0.34], size: [v * 0.12, v * 0.2], pal: { ...tree, dark: '#1c0c20', mid: '#28122c', berry: '#ff3a5a' } } })
                ];
                const re = rng(159);
                for (let i = 0; i < 16; i++) {
                    L.data.eyes.push({ x: re() * B.LW, y: Math.round(B.H - v * (0.015 + re() * 0.05)), gap: 2 + Math.floor(re() * 2), ph: re() * 20, c: re() < 0.7 ? '#ff3a4a' : '#ffd23a' });
                }
                L.ground = SK.groundTex(B, {
                    seed: 161, stops: [[0, '#2a1a30'], [1, '#3a2640']], stripe: 0.06, speck: 0.1,
                    path: { color: '#4a3a50', light: '#5a4862', dark: '#3a2c42', edge: '#2a1e32', lip: '#3a2440' },
                    decals: I => {
                        I.scatter(190, (x, y, t) => SK.decal.tuft(I.g, x, y, t, '#1e1024', '#4a2a50'), { offPath: true });
                        I.scatter(36, (x, y, t) => SK.decal.flower(I.g, x, y, t, I.r() < 0.6 ? '#ff3a5a' : '#b47aff'), { offPath: true });
                        I.scatter(30, (x, y, t) => SK.decal.pebble(I.g, x, y, t, '#241a2a', '#6a5a74'), { onPath: true });
                    }
                }).c;
                L.props = [
                    SK.props(B, { gy: Math.round(B.GH * 0.08), kinds: ['dead', 'dead', 'rock', 'bush'], size: [v * 0.11, v * 0.2], gap: [v * 0.4, v * 0.9], seed: 163, shadow: 'rgba(12,0,18,0.45)',
                        pal: { dead: { trunk: '#1e1026', light: '#3a2242' }, rock: { dark: '#2a2032', mid: '#3e3048' }, bush: { dark: '#24122a', mid: '#341c3c', berry: '#ff3a5a' } } })
                ];
                const r = rng(165);
                L.data.fog = Array.from({ length: 4 }, (_, i) => ({ y: B.H - v * 0.03 + i * v * 0.07, h: v * (0.04 + r() * 0.04), x: r() * 400, a: 0.09 + r() * 0.07 }));
                L.blades = SK.makeBlades(B, { colors: ['#22122a', '#2e1a36', '#3a2242'], h: [v * 0.04, v * 0.08], gap: [6, 18], seed: 167 });
                return L;
            },
            front(g, S, L) {
                for (const f of L.data.fog) {
                    const gr = g.createLinearGradient(0, f.y - f.h, 0, f.y + f.h);
                    gr.addColorStop(0, 'rgba(150,100,170,0)');
                    gr.addColorStop(0.5, `rgba(150,100,170,${(f.a * (0.8 + 0.2 * Math.sin(S.t * 0.3 + f.x))).toFixed(3)})`);
                    gr.addColorStop(1, 'rgba(150,100,170,0)');
                    g.fillStyle = gr;
                    g.fillRect(0, f.y - f.h, S.VW, f.h * 2);
                }
                SK.drawBlades(g, S, L.blades);
            }
        },

        // ------------------------------------------------------------ MARSH
        marsh: {
            name: 'Misty Marsh', weather: '🌧️ Rain', badge: ['#dfe7ee', '#5a7088', '#1e2a36'],
            horizon: 0.52,
            light: { tint: '#5a6c80', tintA: 0.18, vignette: 0.36 },
            ambient: [['rain', 170]],
            build(B) {
                const v = B.VH, L = { data: { puddles: [] } };
                L.sky = SK.skyCanvas(B, [[0, '#38424f'], [0.6, '#5f6b78'], [1, '#8e9aa6']]);
                const clouds = SK.makeClouds(B, { count: 7, pal: { light: '#6e7884', mid: '#58616d', shade: '#424a55' }, y: [-v * 0.05, B.H * 0.45], size: [v * 0.35, v * 0.6], speed: [3, 6], p: 0.03, seed: 71 });
                L.data.bolt = { cd: 5, life: 0 };
                L.back = [
                    { fn: (g, S) => {
                        const b = L.data.bolt;
                        if (b.life > 0 && b.pts) {
                            g.fillStyle = `rgba(235,240,255,${Math.min(1, b.life * 6).toFixed(2)})`;
                            for (const [x, y] of b.pts) g.fillRect(x, y, 1, 2);
                        }
                        SK.drawClouds(g, S, clouds);
                    } },
                    SK.ridge(B, { y: B.H - v * 0.02, amp: v * 0.02, seed: 73, color: '#6c7c7e', p: 0.06, haze: '#8e9aa6', hazeA: 0.6, hazeH: v * 0.08,
                        trees: { kind: 'round', gap: [v * 0.03, v * 0.08], size: [v * 0.07, v * 0.12], pal: { trunk: '#5a6466', dark: '#62706f', mid: '#6e7c7a', light: '#7a8886' } } }),
                    SK.ridge(B, { y: B.H + 1, amp: v * 0.01, seed: 75, color: '#4a5e4c', p: 0.2,
                        trees: { kind: ['willow', 'willow', 'bush'], gap: [v * 0.1, v * 0.3], size: [v * 0.12, v * 0.2], pal: { trunk: '#3a3428', dark: '#3c5240', mid: '#4a6650' } } })
                ];
                const puddles = L.data.puddles;
                L.ground = SK.groundTex(B, {
                    seed: 77, stops: [[0, '#56704e'], [1, '#3c5c34']], stripe: 0.06, speck: 0.1,
                    path: { color: '#6e5c40', light: '#7e6c4e', dark: '#5a4a32', edge: '#4a3c28', lip: '#5e8a4a' },
                    decals: I => {
                        I.scatter(220, (x, y, t) => SK.decal.tuft(I.g, x, y, t, '#3a5a30', '#6a8a50'), { offPath: true });
                        I.scatter(26, (x, y, t) => {
                            SK.decal.puddle(I.g, x, y, t, '#5a6e7a', '#9fb4c0');
                            if (x >= 0 && x < I.LW) puddles.push({ x, y, t, ph: Math.random() * 3 });
                        }, { near: 0.15 });
                    }
                }).c;
                L.props = [
                    SK.props(B, { gy: Math.round(B.GH * 0.1), kinds: ['willow', 'bush'], size: [v * 0.12, v * 0.2], gap: [v * 0.5, v * 1.1], seed: 121, shadow: 'rgba(20,30,20,0.35)',
                        pal: { trunk: '#3a3428', dark: '#34503a', mid: '#46664c' } })
                ];
                const r = rng(79);
                L.data.fog = Array.from({ length: 4 }, (_, i) => ({ y: B.H - v * 0.04 + i * v * 0.07, h: v * (0.04 + r() * 0.04), sp: 3 + r() * 5, x: r() * 400, a: 0.1 + r() * 0.08 }));
                L.blades = SK.makeBlades(B, { colors: ['#4a6a3a', '#5a7a44', '#3c5a30'], h: [v * 0.06, v * 0.13], gap: [6, 22], seed: 57, heads: 0.3, headColor: '#6a4a2a' });
                return L;
            },
            events(S, L, dt) {
                const b = L.data.bolt;
                if (b.life > 0) { b.life -= dt; return; }
                b.cd -= dt;
                if (b.cd <= 0) {
                    b.cd = 7 + Math.random() * 8;
                    b.life = 0.35;
                    const pts = [];
                    let x = S.VW * (0.1 + Math.random() * 0.8), y = 0;
                    while (y < S.B.H - 4) {
                        pts.push([Math.round(x), Math.round(y)]);
                        y += 2; x += (Math.random() - 0.5) * 3;
                    }
                    b.pts = pts;
                    S.flash = { color: '#e8f0ff', a: 0.45, decay: 2.2 };
                }
            },
            groundFx(g, S, L) {
                const B = S.B;
                g.strokeStyle = 'rgba(210,230,240,0.55)';
                for (const p of L.data.puddles) {
                    const x = wrap(p.x - S.camX * B.pAt(p.y), B.LW);
                    if (x > S.VW + 10) continue;
                    const k = ((S.t * 0.9 + p.ph) % 1);
                    const rw = (2 + p.t * 9) * k, rh = Math.max(0.5, rw * 0.3);
                    g.globalAlpha = 1 - k;
                    g.beginPath();
                    g.ellipse(Math.round(x) + 0.5, B.H + p.y + 0.5, rw, rh, 0, 0, TAU);
                    g.stroke();
                }
                g.globalAlpha = 1;
            },
            front(g, S, L) {
                for (const f of L.data.fog) {
                    const gr = g.createLinearGradient(0, f.y - f.h, 0, f.y + f.h);
                    gr.addColorStop(0, 'rgba(220,228,236,0)');
                    gr.addColorStop(0.5, `rgba(220,228,236,${(f.a * (0.8 + 0.2 * Math.sin(S.t * 0.3 + f.x))).toFixed(3)})`);
                    gr.addColorStop(1, 'rgba(220,228,236,0)');
                    g.fillStyle = gr;
                    g.fillRect(0, f.y - f.h, S.VW, f.h * 2);
                }
                SK.drawBlades(g, S, L.blades);
            }
        }
    };

    SK.BIOME_ORDER = ['meadow', 'forest', 'coast', 'canyon', 'snow', 'marsh', 'night', 'cave', 'hollow'];
})(window.SK);
