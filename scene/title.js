// Title screen backdrop: a slowly panning pixel landscape that cross-fades
// between several areas. Reuses the biome art from the in-game scene.
(function (SK) {
    'use strict';
    const { clamp, wrap } = SK;

    const canvas = document.getElementById('title-canvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const art = document.createElement('canvas');
    const g = art.getContext('2d');

    const CYCLE = ['meadow', 'coast', 'canyon', 'night', 'forest', 'snow'];
    const HOLD = 7; // seconds per area

    const S = {
        VW: 320, VH: 180, PIX: 4, t: 0, camX: 0, camDX: 0, wind: 0, gust: 0, rustle: 0,
        mode: 'title', particles: [], effects: [], texts: [], bubbles: [], ambient: [],
        flash: null, actors: {}, B: null, L: null, biomeId: 'meadow'
    };
    let def = null, vignette = null, idx = 0, areaT = 0, fade = 1, running = false, raf = 0, last = 0;

    function build(id) {
        def = SK.BIOMES[id];
        const VW = S.VW, VH = S.VH;
        const H = Math.round(VH * def.horizon);
        const footY = Math.round(VH * 0.8);
        const B = { VW, VH, H, GH: VH - H, footY, LW: Math.max(256, Math.ceil(VW / 32) * 32 + 64) };
        const gyChar = footY - H;
        B.pAt = gy => clamp(0.3 + 0.7 * gy / gyChar, 0.3, 1.8);
        B.farY = Math.round(H + B.GH * 0.3);
        B.nearY = VH;
        S.B = B;
        S.biomeId = id;
        S.L = def.build(B);
        S.L.props = (S.L.props || []).sort((a, b) => a.gy - b.gy);
        S.particles.length = 0;
        S.effects.length = 0;
        S.ambient = [];
        for (const [type, n] of def.ambient || []) {
            for (let i = 0; i < n; i++) {
                const p = { type };
                SK.AMBIENT[type].init(p, S, true);
                S.ambient.push(p);
            }
        }
        vignette = SK.makeCanvas(VW, VH);
        const vg = vignette.getContext('2d');
        const r = Math.hypot(VW, VH) / 2;
        const gr = vg.createRadialGradient(VW / 2, VH * 0.5, r * 0.35, VW / 2, VH * 0.5, r * 1.05);
        gr.addColorStop(0, 'rgba(0,0,0,0)');
        gr.addColorStop(1, 'rgba(0,0,0,0.75)');
        vg.fillStyle = gr;
        vg.fillRect(0, 0, VW, VH);
    }

    function resize() {
        const w = canvas.clientWidth || window.innerWidth;
        const h = canvas.clientHeight || window.innerHeight;
        const dpr = window.devicePixelRatio || 1;
        const devW = Math.round(w * dpr), devH = Math.round(h * dpr);
        if (devW === canvas.width && devH === canvas.height && S.L) return;
        canvas.width = devW; canvas.height = devH;
        S.PIX = Math.max(2, Math.round(devH / 190));
        S.VH = Math.ceil(devH / S.PIX);
        S.VW = Math.ceil(devW / S.PIX);
        art.width = S.VW; art.height = S.VH;
        build(CYCLE[idx]);
    }

    function drawGround() {
        const B = S.B, c = S.L.ground;
        for (let y = 0; y < B.GH; y += 2) {
            const off = Math.round(S.camX * B.pAt(y + 1));
            const h = Math.min(2, B.GH - y);
            for (let x = -wrap(off, B.LW); x < S.VW; x += B.LW) g.drawImage(c, 0, y, B.LW, h, x, B.H + y, B.LW, h);
        }
    }

    function frame(now) {
        if (!running) return;
        const dt = Math.min(0.05, last ? (now - last) / 1000 : 0.016);
        last = now;
        try {
            // advance: gentle pan + area cycling with a fade through black
            S.t += dt;
            S.camDX = 16 * dt;
            S.camX += S.camDX;
            S.wind = Math.sin(S.t * 0.35) * 0.25 + Math.sin(S.t * 1.1) * 0.08;
            areaT += dt;
            if (areaT > HOLD) {
                fade = Math.max(0, fade - dt * 2);
                if (fade === 0) {
                    idx = (idx + 1) % CYCLE.length;
                    areaT = 0;
                    build(CYCLE[idx]);
                }
            } else {
                fade = Math.min(1, fade + dt * 1.5);
            }
            for (const p of S.ambient) {
                p.x -= S.camDX * (p.depth || 1);
                if (p.x < -12) p.x += S.VW + 20;
                SK.AMBIENT[p.type].update(p, S, dt);
            }
            if (def.events) def.events(S, S.L, dt);
            SK.FX.update(S, dt);
            if (S.flash) { S.flash.a -= S.flash.decay * dt; if (S.flash.a <= 0) S.flash = null; }

            // draw
            const L = S.L;
            g.imageSmoothingEnabled = false;
            g.drawImage(L.sky, 0, 0);
            for (const item of L.back) {
                if (item.fn) item.fn(g, S, L);
                else SK.drawWrapped(g, item.c, S.camX * item.p, item.y, S.VW);
            }
            drawGround();
            if (def.groundFx) def.groundFx(g, S, L);
            if (def.back2) def.back2(g, S, L);
            for (const pr of L.props) SK.drawWrapped(g, pr.c, S.camX * pr.p, pr.y, S.VW);
            SK.FX.drawParticles(g, S);
            if (def.front) def.front(g, S, L);
            for (const p of S.ambient) SK.AMBIENT[p.type].draw(g, p, S);
            g.drawImage(vignette, 0, 0);
            if (S.flash) { g.fillStyle = SK.rgba(S.flash.color, clamp(S.flash.a, 0, 1)); g.fillRect(0, 0, S.VW, S.VH); }
            if (fade < 1) { g.fillStyle = `rgba(8,8,14,${(1 - fade).toFixed(3)})`; g.fillRect(0, 0, S.VW, S.VH); }

            ctx.imageSmoothingEnabled = false;
            ctx.drawImage(art, 0, 0, S.VW * S.PIX, S.VH * S.PIX);
        } catch (e) {
            console.error('Title scene error:', e);
        }
        raf = requestAnimationFrame(frame);
    }

    SK.Title = {
        start() {
            if (running) return;
            running = true;
            resize();
            window.addEventListener('resize', resize);
            raf = requestAnimationFrame(frame);
        },
        stop() {
            running = false;
            cancelAnimationFrame(raf);
            window.removeEventListener('resize', resize);
        }
    };

    SK.Title.start();
})(window.SK);
