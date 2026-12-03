// Region map: a generated pixel-art island where each area is its own terrain
// region. Routes link the areas in story order and fog hides locked places.
(function (SK) {
    'use strict';

    const W = 320, H = 200;

    // Area layout on the map (logical pixels) and terrain palettes
    const AREAS = {
        meadow: { x: 118, y: 128, r: 48, pal: ['#7ccf5c', '#5aa83e', '#a8e07a'] },
        forest: { x: 78, y: 78, r: 44, pal: ['#3f8a3a', '#2c6a2c', '#5aa850'] },
        coast: { x: 50, y: 150, r: 34, pal: ['#efd9a0', '#d8bd86', '#fff0c8'] },
        canyon: { x: 152, y: 166, r: 42, pal: ['#e09a5c', '#c46e44', '#f4c890'] },
        marsh: { x: 202, y: 118, r: 40, pal: ['#6a8a5a', '#4f6e48', '#86a474'] },
        snow: { x: 176, y: 48, r: 46, pal: ['#eef4fb', '#c8d6e8', '#ffffff'] },
        night: { x: 248, y: 74, r: 42, pal: ['#2f5a48', '#1f3e3a', '#45785e'] },
        cave: { x: 280, y: 142, r: 40, pal: ['#7a6e86', '#5a506a', '#9a90a8'] }
    };
    const ORDER = ['meadow', 'forest', 'coast', 'canyon', 'marsh', 'snow', 'night', 'cave'];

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

    // ---------------------------------------------------------------- terrain (built once)
    let built = null;

    function build() {
        const base = SK.makeCanvas(W, H);
        const g = base.getContext('2d');
        const img = g.createImageData(W, H);
        const d = img.data;
        const area = new Int8Array(W * H).fill(-1);
        const keys = ORDER;

        // land mask + nearest-area regions with organic borders
        for (let y = 0; y < H; y++) {
            for (let x = 0; x < W; x++) {
                let land = -1, best = 1e9, bestK = 0;
                for (let k = 0; k < keys.length; k++) {
                    const a = AREAS[keys[k]];
                    const dist = Math.hypot(x - a.x, y - a.y);
                    land = Math.max(land, 1 - dist / a.r);
                    const score = dist / a.r + (fbm(x, y, 31 + k) - 0.5) * 0.45;
                    if (score < best) { best = score; bestK = k; }
                }
                land += (fbm(x, y, 3) - 0.5) * 0.55;
                if (land > 0) area[y * W + x] = bestK;
            }
        }
        const isLand = (x, y) => x >= 0 && y >= 0 && x < W && y < H && area[y * W + x] >= 0;
        const seaDist = new Uint8Array(W * H).fill(255);
        // distance to coast (for shallow water and beaches), small radius search
        for (let y = 0; y < H; y++) {
            for (let x = 0; x < W; x++) {
                const landHere = isLand(x, y);
                let m = 255;
                for (let r = 1; r <= 7 && m === 255; r++) {
                    for (let oy = -r; oy <= r && m === 255; oy++) {
                        for (let ox = -r; ox <= r; ox++) {
                            if (Math.max(Math.abs(ox), Math.abs(oy)) !== r) continue;
                            if (isLand(x + ox, y + oy) !== landHere) { m = r; break; }
                        }
                    }
                }
                seaDist[y * W + x] = m;
            }
        }

        const put = (i, hex) => {
            const c = SK.hex(hex);
            d[i * 4] = c[0]; d[i * 4 + 1] = c[1]; d[i * 4 + 2] = c[2]; d[i * 4 + 3] = 255;
        };
        for (let y = 0; y < H; y++) {
            for (let x = 0; x < W; x++) {
                const i = y * W + x;
                const k = area[i];
                const bay = SK.bayer(x, y);
                if (k < 0) {
                    const sd = seaDist[i];
                    const n = fbm(x, y, 91);
                    let col = sd <= 2 ? '#78d2ec' : sd <= 5 ? '#4aa8dc' : '#2f86c8';
                    if (sd > 5 && n + (bay - 0.5) * 0.15 > 0.62) col = '#3a94d4';
                    if (sd === 1 && (x + y) % 3 === 0) col = '#d8f4ff';
                    put(i, col);
                    continue;
                }
                const key = keys[k];
                const pal = AREAS[key].pal;
                const t = fbm(x, y, 57 + k * 5) + (bay - 0.5) * 0.18;
                let col = t < 0.38 ? pal[1] : t > 0.66 ? pal[2] : pal[0];
                // beaches / rocky shores
                if (seaDist[i] <= 2) col = key === 'snow' ? '#dce8f4' : key === 'cave' || key === 'night' ? '#8a8096' : '#f2dca2';
                // region borders: a darker dotted edge where two areas meet
                const nb = [area[i - 1], area[i + 1], area[i - W], area[i + W]];
                if (nb.some(v => v >= 0 && v !== k) && (x + y) % 2 === 0) col = '#3a3428';
                put(i, col);
            }
        }
        g.putImageData(img, 0, 0);

        // decorations, seeded per area
        const r = SK.rng(1234);
        const inArea = (x, y, key) => isLand(x, y) && keys[area[y * W + x]] === key && seaDist[y * W + x] > 3;
        const scatter = (key, n, fn) => {
            const a = AREAS[key];
            let placed = 0, tries = 0;
            while (placed < n && tries < n * 30) {
                tries++;
                const x = Math.round(a.x + (r() - 0.5) * a.r * 1.8), y = Math.round(a.y + (r() - 0.5) * a.r * 1.6);
                if (!inArea(x, y, key) || Math.hypot(x - a.x, y - a.y) < 11) continue;
                fn(x, y);
                placed++;
            }
        };
        const px = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
        const tree = (x, y, dark, mid) => { px(x, y + 3, 1, 2, '#5a4030'); px(x - 2, y + 1, 5, 2, dark); px(x - 1, y - 1, 3, 2, dark); px(x - 1, y, 2, 1, mid); };
        const pine = (x, y, dark, snow) => { px(x, y + 4, 1, 1, '#5a4030'); px(x - 2, y + 2, 5, 2, dark); px(x - 1, y, 3, 2, dark); px(x, y - 1, 1, 1, dark); if (snow) px(x, y - 1, 1, 1, snow); };
        const mountain = (x, y, s, body, shade, cap) => {
            for (let i = 0; i < s; i++) {
                px(x - i, y - s + i, i * 2 + 1, 1, body);
                px(x, y - s + i, i + 1, 1, shade);
            }
            if (cap) { px(x - 1, y - s + 1, 3, 1, cap); px(x, y - s, 1, 1, cap); }
        };
        scatter('forest', 34, (x, y) => tree(x, y, '#1f4e24', '#3a7a38'));
        scatter('meadow', 9, (x, y) => tree(x, y, '#3a8a3a', '#5aae48'));
        scatter('meadow', 40, (x, y) => px(x, y, 1, 1, ['#ff6b6b', '#ffd84a', '#ffffff', '#ff9ad5'][Math.floor(r() * 4)]));
        scatter('snow', 9, (x, y) => mountain(x, y, 7 + Math.floor(r() * 4), '#9fb2cc', '#7f94b2', '#ffffff'));
        scatter('snow', 10, (x, y) => pine(x, y, '#2a4a46', '#ffffff'));
        scatter('cave', 8, (x, y) => mountain(x, y, 7 + Math.floor(r() * 5), '#5a506a', '#463e56', null));
        scatter('cave', 10, (x, y) => px(x, y, 1, 2, r() < 0.5 ? '#6fe8ff' : '#ff8af4'));
        scatter('canyon', 7, (x, y) => { const w = 5 + Math.floor(r() * 5); px(x - w / 2, y - 3, w, 3, '#a85a3a'); px(x - w / 2, y - 4, w, 1, '#f0b07a'); });
        scatter('canyon', 8, (x, y) => { px(x, y - 3, 1, 4, '#3f7a3a'); px(x - 1, y - 2, 1, 1, '#3f7a3a'); px(x + 1, y - 1, 1, 1, '#3f7a3a'); });
        scatter('marsh', 18, (x, y) => { px(x, y - 3, 1, 3, '#3f5a30'); px(x, y - 4, 1, 1, '#6a4a2a'); });
        scatter('marsh', 7, (x, y) => { px(x - 2, y, 5, 1, '#5a7e96'); px(x - 1, y + 1, 3, 1, '#5a7e96'); px(x - 1, y, 1, 1, '#a8d0e8'); });
        scatter('night', 14, (x, y) => tree(x, y, '#12282a', '#1e3c40'));
        scatter('night', 12, (x, y) => px(x, y, 1, 1, '#e8ff9a'));
        scatter('coast', 5, (x, y) => { px(x, y - 4, 1, 5, '#9a7448'); px(x - 2, y - 5, 5, 1, '#2f8a3a'); px(x - 3, y - 4, 1, 1, '#2f8a3a'); px(x + 3, y - 4, 1, 1, '#2f8a3a'); });

        // compass rose (top-right sea) and region title plate (bottom-left sea)
        const cx = 300, cy = 20;
        px(cx, cy - 9, 1, 19, '#fff6d8'); px(cx - 9, cy, 19, 1, '#fff6d8');
        px(cx - 1, cy - 6, 3, 13, '#fff6d8'); px(cx - 6, cy - 1, 13, 3, '#fff6d8');
        px(cx - 1, cy - 1, 3, 3, '#e0352b');
        g.fillStyle = '#fff6d8';
        g.font = '8px "Press Start 2P", monospace';
        g.fillText('N', cx - 3, cy - 11);

        // per-area masks for fog and highlight
        const masks = {};
        keys.forEach((key, k) => {
            const m = SK.makeCanvas(W, H);
            const mg = m.getContext('2d');
            const mi = mg.createImageData(W, H);
            for (let i = 0; i < W * H; i++) if (area[i] === k) { mi.data[i * 4] = mi.data[i * 4 + 1] = mi.data[i * 4 + 2] = 255; mi.data[i * 4 + 3] = 255; }
            mg.putImageData(mi, 0, 0);
            masks[key] = m;
        });
        // fog clouds, cut to each area's shape
        const fogTex = SK.makeCanvas(W, H);
        const fg = fogTex.getContext('2d');
        const fi = fg.createImageData(W, H);
        for (let y = 0; y < H; y++) {
            for (let x = 0; x < W; x++) {
                const n = fbm(x, y, 777) + (SK.bayer(x, y) - 0.5) * 0.2;
                const c = n > 0.55 ? [236, 240, 246] : n > 0.42 ? [205, 212, 224] : [170, 178, 194];
                const o = (y * W + x) * 4;
                fi.data[o] = c[0]; fi.data[o + 1] = c[1]; fi.data[o + 2] = c[2]; fi.data[o + 3] = n > 0.42 ? 235 : 210;
            }
        }
        fg.putImageData(fi, 0, 0);
        const fog = {};
        keys.forEach(key => {
            const f = SK.makeCanvas(W, H);
            const ff = f.getContext('2d');
            ff.drawImage(fogTex, 0, 0);
            ff.globalCompositeOperation = 'destination-in';
            ff.drawImage(masks[key], 0, 0);
            fog[key] = f;
        });
        const glints = [];
        for (let i = 0; i < 70; i++) {
            const x = Math.floor(r() * W), y = Math.floor(r() * H);
            if (!isLand(x, y) && seaDist[y * W + x] > 4) glints.push({ x, y, ph: r() * Math.PI * 2 });
        }
        built = { base, masks, fog, glints };
    }

    // ---------------------------------------------------------------- routes
    function curve(a, b, i) {
        const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
        const nx = -(b.y - a.y), ny = b.x - a.x;
        const len = Math.hypot(nx, ny) || 1;
        const bend = (i % 2 ? 1 : -1) * 10;
        return { cx: mx + (nx / len) * bend, cy: my + (ny / len) * bend };
    }
    function routePoints(a, b, i) {
        const c = curve(a, b, i);
        const pts = [];
        const steps = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 1.2);
        for (let s = 0; s <= steps; s++) {
            const t = s / steps, u = 1 - t;
            pts.push({ x: u * u * a.x + 2 * u * t * c.cx + t * t * b.x, y: u * u * a.y + 2 * u * t * c.cy + t * t * b.y });
        }
        return pts;
    }

    // ---------------------------------------------------------------- render
    let canvas = null, ctx = null, raf = 0, view = null, t0 = 0;

    function frame(now) {
        if (!canvas || !view) return;
        if (!canvas.isConnected || canvas.offsetParent === null) { raf = 0; return; } // modal closed
        const t = (now - t0) / 1000;
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(built.base, 0, 0);

        // sea glints
        for (const gl of built.glints) {
            const a = Math.sin(t * 2.2 + gl.ph);
            if (a > 0.55) { ctx.fillStyle = `rgba(230,250,255,${((a - 0.55) * 2).toFixed(2)})`; ctx.fillRect(gl.x, gl.y, 2, 1); }
        }

        // selected area glow
        if (view.selected && view.unlocked.includes(view.selected)) {
            ctx.save();
            ctx.globalCompositeOperation = 'lighter';
            ctx.globalAlpha = 0.16 + Math.sin(t * 3) * 0.06;
            ctx.drawImage(built.masks[view.selected], 0, 0);
            ctx.restore();
        }

        // fog over places you haven't reached
        for (const key of ORDER) if (!view.unlocked.includes(key)) ctx.drawImage(built.fog[key], 0, 0);

        // routes between areas, in story order
        ORDER.forEach((key, i) => {
            if (i === 0) return;
            const a = AREAS[ORDER[i - 1]], b = AREAS[key];
            const open = view.unlocked.includes(key);
            const next = key === view.target && view.unlocked.includes(key);
            const pts = routePoints(a, b, i);
            const gap = open ? 5 : 7;
            const shift = next ? Math.floor(t * 8) % gap : 0;
            pts.forEach((p, j) => {
                if ((j + shift) % gap !== 0) return;
                if (Math.hypot(p.x - a.x, p.y - a.y) < 9 || Math.hypot(p.x - b.x, p.y - b.y) < 9) return;
                const x = Math.round(p.x), y = Math.round(p.y);
                if (open) {
                    ctx.fillStyle = 'rgba(40,30,20,0.55)'; ctx.fillRect(x, y + 1, 2, 2);
                    ctx.fillStyle = next ? '#ffe066' : '#fff4d0'; ctx.fillRect(x, y, 2, 2);
                } else {
                    ctx.fillStyle = 'rgba(90,96,112,0.8)'; ctx.fillRect(x, y, 1, 1);
                }
            });
        });
        raf = requestAnimationFrame(frame);
    }

    SK.RegionMap = {
        AREAS, ORDER, W, H,
        // state: { unlocked: [], current, target, selected }
        open(canvasEl, state) {
            if (!built) build();
            canvas = canvasEl;
            canvas.width = W; canvas.height = H;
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
