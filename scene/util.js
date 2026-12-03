// Scene Kit - shared helpers for the pixel-art scene renderer.
// Everything in the scene is drawn into a low-resolution "art" buffer and
// upscaled with nearest-neighbour filtering, so sprites and backgrounds share
// one pixel grid.
window.SK = window.SK || {};

(function (SK) {
    'use strict';

    const TAU = Math.PI * 2;
    SK.TAU = TAU;

    // Deterministic RNG so each area always generates the same layout.
    SK.rng = function (seed) {
        let a = seed >>> 0;
        return function () {
            a |= 0;
            a = (a + 0x6D2B79F5) | 0;
            let t = Math.imul(a ^ (a >>> 15), 1 | a);
            t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
    };

    SK.lerp = (a, b, t) => a + (b - a) * t;
    SK.clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
    SK.ease = {
        linear: t => t,
        inQuad: t => t * t,
        outQuad: t => 1 - (1 - t) * (1 - t),
        inOutQuad: t => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2),
        outCubic: t => 1 - Math.pow(1 - t, 3),
        inCubic: t => t * t * t,
        outBack: t => {
            const c1 = 1.70158, c3 = c1 + 1;
            return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
        }
    };
    // progress of t inside [a, b], clamped to 0..1
    SK.seg = (t, a, b) => SK.clamp((t - a) / (b - a), 0, 1);

    const hexCache = new Map();
    SK.hex = function (h) {
        let v = hexCache.get(h);
        if (v) return v;
        let s = h.replace('#', '');
        if (s.length === 3) s = s.split('').map(c => c + c).join('');
        const n = parseInt(s, 16);
        v = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
        hexCache.set(h, v);
        return v;
    };
    SK.rgba = (h, a) => {
        const [r, g, b] = SK.hex(h);
        return `rgba(${r},${g},${b},${a})`;
    };
    SK.mixRgb = (h1, h2, t) => {
        const a = SK.hex(h1), b = SK.hex(h2);
        return [
            Math.round(a[0] + (b[0] - a[0]) * t),
            Math.round(a[1] + (b[1] - a[1]) * t),
            Math.round(a[2] + (b[2] - a[2]) * t)
        ];
    };
    SK.mix = (h1, h2, t) => {
        const c = SK.mixRgb(h1, h2, t);
        return `rgb(${c[0]},${c[1]},${c[2]})`;
    };

    SK.makeCanvas = function (w, h) {
        const c = document.createElement('canvas');
        c.width = Math.max(1, Math.ceil(w));
        c.height = Math.max(1, Math.ceil(h));
        return c;
    };

    // Snap anti-aliased edges to hard pixels (keeps the pixel-art look crisp).
    SK.threshold = function (canvas, cut = 110) {
        const g = canvas.getContext('2d');
        const img = g.getImageData(0, 0, canvas.width, canvas.height);
        const d = img.data;
        for (let i = 3; i < d.length; i += 4) d[i] = d[i] >= cut ? 255 : 0;
        g.putImageData(img, 0, 0);
        return canvas;
    };

    // Sample a list of colour stops [[pos, '#hex'], ...] at t (0..1)
    function sampleStops(stops, t) {
        if (t <= stops[0][0]) return SK.hex(stops[0][1]);
        for (let i = 1; i < stops.length; i++) {
            if (t <= stops[i][0]) {
                const [p0, c0] = stops[i - 1];
                const [p1, c1] = stops[i];
                return SK.mixRgb(c0, c1, (t - p0) / (p1 - p0 || 1));
            }
        }
        return SK.hex(stops[stops.length - 1][1]);
    }
    SK.sampleStops = sampleStops;

    const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => (v + 0.5) / 16);
    SK.bayer = (x, y) => BAYER[(y & 3) * 4 + (x & 3)];

    // Vertical gradient drawn as dithered colour bands (retro sky look).
    SK.ditherGradient = function (g, x0, y0, w, h, stops, bands = 9) {
        w = Math.ceil(w); h = Math.ceil(h);
        if (w <= 0 || h <= 0) return;
        const img = g.createImageData(w, h);
        const d = img.data;
        const pal = [];
        for (let i = 0; i < bands; i++) pal.push(sampleStops(stops, i / (bands - 1)));
        for (let y = 0; y < h; y++) {
            const f = (y / Math.max(1, h - 1)) * (bands - 1);
            const i = Math.min(bands - 2, Math.floor(f));
            const frac = f - i;
            const ca = pal[i], cb = pal[i + 1];
            for (let x = 0; x < w; x++) {
                const c = frac > SK.bayer(x + x0, y + y0) ? cb : ca;
                const o = (y * w + x) * 4;
                d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2]; d[o + 3] = 255;
            }
        }
        g.putImageData(img, x0, y0);
    };

    // Smooth noise that repeats exactly every `period` pixels (tileable layers).
    SK.periodic = function (period, seed, harmonics = [[1, 1], [2, 0.5], [3, 0.3], [5, 0.15], [9, 0.07]]) {
        const r = SK.rng(seed);
        const parts = harmonics.map(([k, amp]) => ({ k, amp, ph: r() * TAU }));
        const norm = parts.reduce((s, p) => s + p.amp, 0);
        return x => {
            let v = 0;
            for (const p of parts) v += Math.sin((x / period) * TAU * p.k + p.ph) * p.amp;
            return v / norm; // -1..1
        };
    };

    SK.circle = function (g, x, y, r) {
        g.beginPath();
        g.arc(x, y, Math.max(0.5, r), 0, TAU);
        g.fill();
    };
    SK.ellipse = function (g, x, y, rx, ry) {
        g.beginPath();
        g.ellipse(x, y, Math.max(0.5, rx), Math.max(0.5, ry), 0, 0, TAU);
        g.fill();
    };
    SK.px = function (g, x, y, w = 1, h = 1) {
        g.fillRect(Math.round(x), Math.round(y), w, h);
    };

    // Pixel-style filled disc drawn with rects (crisp edges, no AA).
    SK.disc = function (g, cx, cy, r) {
        const rr = r * r;
        for (let dy = -Math.ceil(r); dy <= Math.ceil(r); dy++) {
            const span = Math.sqrt(Math.max(0, rr - dy * dy));
            if (span <= 0 && dy !== 0) continue;
            const w = Math.round(span * 2);
            g.fillRect(Math.round(cx - w / 2), Math.round(cy + dy), Math.max(1, w), 1);
        }
    };

    // Draw a canvas tiled horizontally with an offset (parallax scrolling).
    SK.drawWrapped = function (g, canvas, offX, y, viewW) {
        const w = canvas.width;
        let x = -(((Math.round(offX) % w) + w) % w);
        while (x < viewW) {
            g.drawImage(canvas, x, Math.round(y));
            x += w;
        }
    };

    SK.wrap = (v, w) => ((v % w) + w) % w;

    SK.wait = ms => new Promise(res => setTimeout(res, ms));

    SK.TYPE_COLORS = {
        normal: '#a8a878', fire: '#f08030', water: '#6890f0', electric: '#f8d030',
        grass: '#78c850', ice: '#98d8d8', fighting: '#c03028', poison: '#a040a0',
        ground: '#e0c068', flying: '#a890f0', psychic: '#f85888', bug: '#a8b820',
        rock: '#b8a038', ghost: '#705898', dragon: '#7038f8', dark: '#705848',
        steel: '#b8b8d0', fairy: '#ee99ac'
    };
})(window.SK);
