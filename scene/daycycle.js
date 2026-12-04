// Scene Kit - time of day. A game clock runs while you play (one in-game hour is
// 40 real seconds, and exploring moves it on a little). Outdoor areas go through
// dawn, day, dusk and night: the sun rises and sets, the sky changes colour, stars
// and the moon come out, and windows and lamps light up. The Moonlit Plains are
// always night and the cave never sees the sky, so they keep their own look.
(function (SK) {
    'use strict';
    const { lerp, clamp, makeCanvas } = SK;
    const R = Math.round;
    const NO_CYCLE = ['night', 'cave', 'hollow'];
    const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

    const DC = SK.DayCycle = {
        h: 9, rate: 1 / 40, running: false,
        // 'morning' 5-10, 'day' 10-17, 'evening' 17-20, 'night' 20-5
        phase(h = DC.h) { return h >= 5 && h < 10 ? 'morning' : h >= 10 && h < 17 ? 'day' : h >= 17 && h < 20 ? 'evening' : 'night'; },
        // phase for an area: the Moonlit Plains are always night, the cave has no time of day
        phaseAt(area, h = DC.h) { return area === 'night' || area === 'hollow' ? 'night' : area === 'cave' ? 'cave' : DC.phase(h); },
        advance(hours) { DC.h = (((DC.h + hours) % 24) + 24) % 24; },
        label(h = DC.h) {
            const hh = Math.floor(h), mm = Math.floor((h - hh) * 60 / 10) * 10;
            return `${hh % 12 || 12}:${String(mm).padStart(2, '0')} ${hh < 12 ? 'AM' : 'PM'}`;
        }
    };

    // 1 = full night, 0 = day
    function nightK(h) {
        if (h >= 6.6 && h <= 18.4) return 0;
        if (h > 4.6 && h < 6.6) return 1 - smooth(4.6, 6.6, h);
        if (h > 18.4 && h < 20.4) return smooth(18.4, 20.4, h);
        return 1;
    }
    // golden light around sunrise and sunset
    function warmK(h) {
        const bump = (c, w) => Math.max(0, 1 - Math.abs(h - c) / w);
        const k = Math.max(bump(6.2, 1.6), bump(18.9, 1.9));
        return k * k * (3 - 2 * k);
    }
    const sunElev = h => (h < 5.4 || h > 19.6 ? -1 : Math.sin(Math.PI * (h - 5.4) / 14.2));

    DC.nightK = S => (S && NO_CYCLE.includes(S.biomeId) ? (S.biomeId === 'night' || S.biomeId === 'hollow' ? 1 : 0) : nightK(DC.h));
    // how strongly lamps and windows glow (the cave's lights are always on)
    DC.lightK = S => (S && NO_CYCLE.includes(S.biomeId) ? 1 : clamp(nightK(DC.h) * 1.1 + warmK(DC.h) * 0.35, 0, 1));
    DC.active = S => !!S.L && !NO_CYCLE.includes(S.biomeId) && (nightK(DC.h) > 0.01 || warmK(DC.h) > 0.01);

    // ---------------------------------------------------------------- clock + HUD
    let hudT = 0;
    DC.tick = function (S, dt) {
        if (DC.running && !S.paused) DC.advance(dt * DC.rate);
        hudT -= dt;
        if (hudT <= 0) { hudT = 0.5; updateHud(S); }
    };
    function updateHud(S) {
        const w = document.getElementById('weather-display');
        if (!w || !S.biome) return;
        if (!DC.running) { const old = w.querySelector('.wx-time'); if (old) old.remove(); return; }
        const def = S.biome.def, i = def.weather.indexOf(' ');
        let icon = def.weather.slice(0, i), label = def.weather.slice(i + 1);
        if (!NO_CYCLE.includes(S.biomeId)) {
            const ph = DC.phase();
            if (ph === 'night') { icon = '🌙'; label = label.replace(/Day|Sunny|Sunset/i, 'Night'); }
            else if (ph === 'evening' && DC.h >= 18) { icon = '🌇'; label = label.replace(/Day/i, 'Evening'); }
            else if (ph === 'morning' && DC.h < 7.5) { icon = '🌅'; label = label.replace(/Day/i, 'Dawn'); }
        }
        const ic = w.querySelector('.wx-icon'), lb = w.querySelector('.wx-label');
        if (ic && ic.textContent !== icon) ic.textContent = icon;
        if (lb && lb.textContent !== label) lb.textContent = label;
        let t = w.querySelector('.wx-time');
        if (!t) { t = document.createElement('span'); t.className = 'wx-time'; w.appendChild(t); }
        const txt = DC.label();
        if (t.textContent !== txt) t.textContent = txt;
        w.title = `${label} - ${txt}`;
    }

    // ---------------------------------------------------------------- sky
    const skies = new WeakMap();
    function skyFor(S) {
        let k = skies.get(S.L);
        if (k) return k;
        const B = S.B, h = S.L.sky.height;
        k = {
            night: SK.skyCanvas(B, [[0, '#050920'], [0.55, '#111a44'], [1, '#2a3470']], 10, h),
            dawn: SK.skyCanvas(B, [[0, '#4a64b0'], [0.5, '#e8a0b0'], [1, '#ffd8a0']], 10, h),
            dusk: SK.skyCanvas(B, [[0, '#2a2a70'], [0.45, '#b05a8a'], [1, '#ff9a5a']], 10, h),
            stars: SK.makeStars(B, R(B.VW * 0.22), B.H * 0.95, 77)
        };
        skies.set(S.L, k);
        return k;
    }
    DC.sky = function (g, S) {
        const n = nightK(DC.h), w = warmK(DC.h), k = skyFor(S);
        if (w > 0.01) { g.globalAlpha = w * 0.85; g.drawImage(DC.h < 12 ? k.dawn : k.dusk, 0, 0); }
        if (n > 0.01) { g.globalAlpha = n * 0.96; g.drawImage(k.night, 0, 0); }
        g.globalAlpha = 1;
        if (n > 0.15) {
            g.globalAlpha = smooth(0.15, 0.8, n);
            SK.drawStars(g, S, k.stars);
            // the moon crosses the sky through the night
            const m = (((DC.h - 18.5) % 24) + 24) % 24 / 12;
            if (m >= 0 && m <= 1) {
                const mx = R(S.VW * lerp(0.86, 0.14, m)), my = R(S.B.H * (0.62 - 0.45 * Math.sin(Math.PI * m)));
                SK.drawMoon(g, S, mx, my, Math.max(4, R(S.VH * 0.03)));
            }
            g.globalAlpha = 1;
        }
    };

    // The sun follows the clock: it rises from behind the hills, turns orange low in the sky
    const drawSun = SK.drawSun;
    SK.drawSun = function (g, S, x, y, r, o) {
        if (!DC.running || NO_CYCLE.includes(S.biomeId)) return drawSun(g, S, x, y, r, o);
        const e = sunElev(DC.h);
        if (e <= 0) return;
        const yy = R(lerp(S.B.H + r * 2, y, Math.pow(e, 0.6)));
        const low = 1 - clamp(e * 2.2, 0, 1);
        const o2 = low > 0.02 ? Object.assign({}, o, {
            core: hexMix(o.core, '#ffd890', low * 0.6), body: hexMix(o.body || o.core, '#ff9a4a', low * 0.75),
            rim: hexMix(o.rim, '#ff6a3a', low * 0.8), glow: hexMix(o.glow, '#ff8a4a', low * 0.8), glowA: (o.glowA || 0.55) * (1 + low * 0.4)
        }) : o;
        drawSun(g, S, x, yy, r, o2);
    };
    function hexMix(a, b, t) {
        const c = SK.mixRgb(a, b, t);
        return '#' + c.map(v => v.toString(16).padStart(2, '0')).join('');
    }

    // ---------------------------------------------------------------- grading
    // The world (everything but the sky) is drawn to its own canvas, then darkened and
    // tinted here so the sky, stars and moon keep their own colours.
    const mask = makeCanvas(4, 4), mg = mask.getContext('2d');
    DC.grade = function (g, S, world) {
        const n = nightK(DC.h), w = warmK(DC.h);
        const fight = S.mode === 'battle' ? 0.65 : 1;
        if (mask.width !== world.width || mask.height !== world.height) { mask.width = world.width; mask.height = world.height; }
        mg.clearRect(0, 0, mask.width, mask.height);
        mg.drawImage(world, 0, 0);
        let col = [255, 255, 255];
        const mixIn = (hex, t) => { const c = SK.hex(hex); col = col.map((v, i) => R(v + (c[i] - v) * t)); };
        if (w > 0.01) mixIn(DC.h < 12 ? '#ffc4b4' : '#ffae80', w * 0.55 * fight);
        if (n > 0.01) mixIn('#3c4a92', n * 0.82 * fight);
        g.save();
        g.globalCompositeOperation = 'multiply';
        g.fillStyle = `rgb(${col[0]},${col[1]},${col[2]})`;
        g.fillRect(0, 0, world.width, world.height);
        g.globalCompositeOperation = 'destination-in';
        g.drawImage(mask, 0, 0);
        if (n > 0.01) {
            g.globalCompositeOperation = 'source-atop';
            g.fillStyle = `rgba(10,16,48,${(n * 0.14 * fight).toFixed(3)})`;
            g.fillRect(0, 0, world.width, world.height);
        }
        g.restore();
    };

    // ---------------------------------------------------------------- lights after dark
    function glowAt(g, x, y, r, color, a) {
        if (a <= 0.01) return;
        const gr = g.createRadialGradient(x, y, 0, x, y, r);
        gr.addColorStop(0, SK.rgba(color, a));
        gr.addColorStop(1, SK.rgba(color, 0));
        g.fillStyle = gr;
        g.fillRect(x - r, y - r, r * 2, r * 2);
    }
    // One piece's window and lamp glows, onto the renderer's glow layer (which keeps them
    // bright after the night grading and lets nearer roofs and trees cover them).
    DC.pieceLights = function (g, lights, x, y, k) {
        g.save();
        g.globalCompositeOperation = 'lighter';
        for (const l of lights) {
            glowAt(g, x + l.dx, y + l.dy, l.r, l.color, 0.42 * k);
            glowAt(g, x + l.dx, y + l.dy, Math.max(2, l.r * 0.25), '#ffffff', 0.3 * k);
        }
        g.restore();
    };
    const FIREFLY_AREAS = ['meadow', 'forest', 'marsh', 'night'];
    DC.after = function (g, S) {
        if (!S.L) return;
        const k = DC.lightK(S);
        if (k < 0.02) return;
        g.save();
        g.globalCompositeOperation = 'lighter';
        const n = DC.nightK(S);
        if (n > 0.3 && S.mode === 'explore' && !NO_CYCLE.includes(S.biomeId)) {
            // your own little circle of light on the path
            const T = S.actors.trainer;
            if (T && !T.hidden) glowAt(g, T.x - S.VH * 0.08, T.y - S.VH * 0.06, S.VH * 0.32, '#ffe2b0', 0.1 * n);
        }
        if (n > 0.4 && FIREFLY_AREAS.includes(S.biomeId) && S.biomeId !== 'night') {
            for (let i = 0; i < 9; i++) {
                const x = ((i * 97.3 + S.t * (6 + (i % 3) * 3) - S.camX * 0.6) % (S.VW + 40) + S.VW + 40) % (S.VW + 40) - 20;
                const y = S.B.H + S.B.GH * (0.05 + (i % 4) * 0.08) - 6 + Math.sin(S.t * 0.9 + i * 2.1) * 6;
                const a = n * (0.35 + 0.35 * Math.sin(S.t * 2.6 + i * 1.3));
                glowAt(g, x, y, 5, '#d8ff7a', a * 0.7);
                g.fillStyle = SK.rgba('#f4ffb0', Math.min(1, a + 0.3));
                g.fillRect(R(x), R(y), 1, 1);
            }
        }
        g.restore();
    };
})(window.SK);
