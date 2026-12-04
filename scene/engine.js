// Scene Kit - renderer + public `Scene` API used by game.js.
(function (SK) {
    'use strict';
    const { lerp, clamp, wrap, seg, ease, TAU } = SK;
    const FX = SK.FX, BF = SK.BF;

    const canvas = document.getElementById('game-canvas');
    const ctx = canvas.getContext('2d');
    const art = document.createElement('canvas');
    // `g` is where the scene draws; while the day/night cycle is grading the world it
    // points at `world` instead of the screen-sized art canvas.
    let g = art.getContext('2d');
    const artG = g;
    const world = document.createElement('canvas');
    const worldG = world.getContext('2d');
    const tmp = document.createElement('canvas');
    const tg = tmp.getContext('2d');
    const dark = document.createElement('canvas');
    const dg = dark.getContext('2d');
    // walking off the top or bottom of a street: the street you left (old) slides away while
    // the next one (now) slides in
    const slideOld = document.createElement('canvas');
    const slideNow = document.createElement('canvas');
    // night glows (litC), and a scratch canvas for whatever is drawn in front of them (near)
    const litC = document.createElement('canvas');
    const litG = litC.getContext('2d');
    const near = document.createElement('canvas');
    const nearG = near.getContext('2d');
    let vignette = null;
    let getState = () => ({ player: {}, team: [] });

    const S = {
        VW: 320, VH: 200, PIX: 2, DPR: 1, t: 0, dt: 0,
        camX: 0, camDX: 0, walkV: 0, walking: false,
        // free walking: moveDir / moveDY are what the player is holding (-1, 0 or 1 across and
        // up/down), facing is where the trainer looks, roamDist counts the distance walked by
        // hand. dy is how far the trainer stands in front of (+) or behind (-) the usual line on
        // the path, pdy the same for the partner, who follows a moment later.
        moveDir: 0, moveDY: 0, facing: 1, roamDist: 0, pSide: 1, tShift: 0,
        walkVY: 0, dy: 0, pdy: 0, stride: 0,
        // camY: how far the view has followed you down into the meadow in front of the path
        camY: 0, camSnap: true,
        // inside a building: the room, where you stand in it (ix, iy), the camera across it
        // (icam), where your partner is (ipx, ipy) and the footsteps it follows (trail)
        room: null, ix: 0, iy: 0, icam: 0, ipx: 0, ipy: 0, pface: 1, trail: [], stepIn: 0, outside: null,
        wind: 0, gust: 0, rustle: 0, shake: 0, flash: null, cover: null,
        mode: 'explore', biomeId: 'meadow', biome: null, L: null, B: null,
        particles: [], effects: [], texts: [], bubbles: [], ambient: [], glows: [],
        busy: 0, intro: false, restingBall: null, hp: { wild: null, ally: null }, actors: {}
    };

    // ---------------------------------------------------------------- sprites
    // Measured opaque bounds for sprites served without CORS headers.
    const KNOWN = {
        'https://play.pokemonshowdown.com/sprites/trainers/red.png': { x0: 22, y0: 8, x1: 58, y1: 76 }
    };
    const sprites = new Map();

    function measure(img) {
        try {
            const c = SK.makeCanvas(img.naturalWidth, img.naturalHeight);
            const cg = c.getContext('2d');
            cg.drawImage(img, 0, 0);
            const d = cg.getImageData(0, 0, c.width, c.height).data;
            let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1;
            for (let y = 0; y < c.height; y++) {
                for (let x = 0; x < c.width; x++) {
                    if (d[(y * c.width + x) * 4 + 3] > 40) {
                        if (x < x0) x0 = x; if (x > x1) x1 = x;
                        if (y < y0) y0 = y; if (y > y1) y1 = y;
                    }
                }
            }
            return x1 < 0 ? null : { x0, y0, x1, y1 };
        } catch (e) {
            return null; // tainted canvas (no CORS) - fall back to a guess
        }
    }

    function sprite(url) {
        if (!url) return null;
        let s = sprites.get(url);
        if (s) return s;
        s = { url, img: null, ready: false, bounds: null };
        sprites.set(url, s);
        const load = cors => {
            const img = new Image();
            if (cors) img.crossOrigin = 'anonymous';
            img.onload = () => {
                const w = img.naturalWidth, h = img.naturalHeight;
                const b = KNOWN[url] || measure(img) || { x0: w * 0.2, y0: h * 0.12, x1: w * 0.8, y1: h * 0.95 };
                b.fx = (b.x0 + b.x1 + 1) / 2;
                b.cy = (b.y0 + b.y1 + 1) / 2;
                s.bounds = b; s.img = img; s.ready = true;
            };
            img.onerror = () => { if (cors) load(false); else s.failed = true; };
            img.src = url;
        };
        load(!KNOWN[url]);
        return s;
    }

    function spriteReady(url, timeout = 2500) {
        const s = sprite(url);
        if (!s) return Promise.resolve();
        const t0 = performance.now();
        return new Promise(res => {
            const check = () => (s.ready || s.failed || performance.now() - t0 > timeout ? res() : setTimeout(check, 50));
            check();
        });
    }

    // ---------------------------------------------------------------- actors
    // style 'biped' = people (stepping walk cycle), 'hop' = Pokemon (bounding gait)
    function makeActor(key, style) {
        return {
            key, style, url: null, urlOverride: null, x: 0, y: 0, scale: 1, flip: false,
            ox: 0, oy: 0, lift: 0, sx: 1, sy: 1, rot: 0, walk: 0, flash: 0, alpha: 1, sink: 0, hidden: false,
            silhouette: null, silA: 0, shade: 0, glow: 0, glowColor: null, aura: null, pivot: 'feet',
            ph: Math.random() * TAU, hopT: 2, lookT: 5, lookBack: false, walkPhase: 0, lastContact: 0
        };
    }
    SK.makeActor = makeActor;
    S.actors = {
        trainer: makeActor('trainer', 'biped'), partner: makeActor('partner', 'hop'),
        npc: makeActor('npc', 'biped'), foe: makeActor('foe', 'biped'),
        wild: makeActor('wild', 'hop'), ally: makeActor('ally', 'hop')
    };
    S.npcOn = false;
    S.foeOn = false;
    S.foeParty = null;

    const bnds = A => { const s = sprite(A.url); return s && s.bounds; };
    S.height = A => { const b = bnds(A); return b ? (b.y1 - b.y0 + 1) * A.scale : 40 * A.scale; };
    S.width = A => { const b = bnds(A); return b ? (b.x1 - b.x0 + 1) * A.scale : 30 * A.scale; };
    S.center = A => ({ x: A.x + A.ox, y: A.y + A.oy - A.lift - S.height(A) * A.sy / 2 });
    S.top = A => A.y + A.oy - A.lift - S.height(A) * A.sy;
    S.groundGlow = (A, color, life) => S.glows.push({ A, color, life, max: life });

    function lead() { const st = getState(); return st.team && st.team.length ? st.team[0] : null; }

    function layout() {
        const { VW, VH, B } = S;
        const st = getState();
        const { trainer: T, partner: P, wild: W, ally: A, npc: N, foe: F } = S.actors;
        const ld = lead();
        T.url = (st.player && st.player.sprite) || null;
        T.flip = S.facing < 0;   // mirror the trainer when walking left
        if (S.mode === 'inside' && S.room) {
            // inside a building everyone stands where they are in the room
            const cam = Math.round(S.icam);
            T.x = Math.round(S.ix) - cam; T.y = Math.round(S.iy); T.scale = 1;
            P.url = ld && ld.sprites ? ld.sprites.front : null;
            P.x = Math.round(S.ipx) - cam; P.y = Math.round(S.ipy); P.scale = 1;
            P.flip = (S.pface > 0) !== P.lookBack;
            for (const a of S.room.people) { a.x = Math.round(a.rx) - cam; a.y = Math.round(a.ry); }
            for (const k in S.actors) { const a = S.actors[k]; if (a.urlOverride) a.url = a.urlOverride; }
            return;
        }
        // facing left, the camera eases ahead of you so you can see where you're going
        const roam = S.mode === 'explore';
        T.x = Math.round(VW * (0.56 - 0.12 * S.tShift)); T.y = B.footY + (roam ? Math.round(S.dy) : 0); T.scale = 1;
        P.url = ld && ld.sprites ? ld.sprites.front : null;
        // the partner walks behind you, so it swaps sides when you turn around
        P.x = Math.round(T.x - S.pSide * Math.max(38, VH * 0.2)); P.y = B.footY + 3 + (roam ? Math.round(S.pdy) : 0); P.scale = 1;
        P.flip = (S.facing > 0) !== P.lookBack;
        N.x = Math.round(VW * 0.8); N.y = T.y - 1; N.scale = 1;   // visitors come up on your row
        const wild = st.currentWildPokemon;
        W.url = wild && wild.sprites ? wild.sprites.front : W.url;
        W.x = Math.round(VW * 0.71); W.y = B.farY; W.scale = 1;
        F.x = W.x; F.y = B.farY; F.scale = 1;
        A.url = ld && ld.sprites ? (ld.sprites.back || ld.sprites.front) : null;
        A.flip = !!(ld && ld.sprites && !ld.sprites.back);
        A.scale = VH >= 170 ? 2 : 1;
        A.x = Math.round(VW * 0.26); A.y = B.nearY;
        for (const k in S.actors) {
            const a = S.actors[k];
            if (a.urlOverride) a.url = a.urlOverride;
        }
    }

    function resetTransient(A) {
        A.ox = 0; A.oy = 0; A.lift = 0; A.sx = 1; A.sy = 1; A.rot = 0; A.walk = 0;
        A.flash = 0; A.silhouette = null; A.silA = 0; A.pivot = 'feet';
    }

    // how far up (negative) and down (positive) of the usual line you can walk: from the top
    // of the path down through the meadow in front of it
    function walkBand() {
        const B = S.B;
        if (!B) return { top: 0, bottom: 0 };
        if (SK.Journey && SK.Journey.band && S.L && S.L.journey) return SK.Journey.band(B);
        return { top: -10, bottom: B.VH + B.EXT - 6 - B.footY };
    }
    // where the camera wants to be: it leaves you alone in the middle of the screen and
    // follows once you walk near the bottom (or back up)
    function camTarget() {
        const B = S.B, y = B.footY + S.dy;
        return clamp(clamp(S.camY, y - B.VH * 0.88, y - B.VH * 0.8), 0, B.EXT);
    }

    // Advance a walk cycle by the distance travelled (art pixels)
    function stepWalk(A, dist) {
        A.walk = 1;
        A.walkPhase += dist * (A.style === 'hop' ? 0.2 : 0.26);
    }
    S.stepWalk = stepWalk;

    function dust(A, dir) {
        FX.particle(S, {
            x: A.x + A.ox + (Math.random() - 0.5) * 6, y: A.y + A.oy, vx: dir * 14, vy: -6,
            life: 0.35, size: 2, shape: 'disc', shrink: true, color: 'rgba(235,225,200,0.55)'
        });
    }

    // People: a slight waddle; the legs/body stepping happens per slice in drawActor
    function bipedPose(a) {
        const s = Math.sin(a.walkPhase);
        a.rot += s * 0.03;
        const contact = Math.floor(a.walkPhase / Math.PI);
        if (contact !== a.lastContact) { a.lastContact = contact; if (S.mode !== 'inside') dust(a, -1); }
    }

    // Pokemon: bounding hops with squash on landing, stretch in the air and a forward lean
    function hopPose(a, height) {
        const air = Math.abs(Math.sin(a.walkPhase));
        const sizeK = clamp(36 / Math.max(16, S.height(a)), 0.5, 1.4);
        a.lift += air * height * sizeK;
        if (air < 0.25) { a.sy *= 0.9; a.sx *= 1.07; } else { a.sy *= 1 + air * 0.05; a.sx *= 1 - air * 0.03; }
        a.rot += (a.flip ? 1 : -1) * 0.08 * air;
        const contact = Math.floor(a.walkPhase / Math.PI);
        if (contact !== a.lastContact) { a.lastContact = contact; if (S.mode !== 'inside') dust(a, a.flip ? -1 : 1); }
    }

    function idle(dt) {
        const { trainer: T, partner: P, wild: W, ally: A, npc: N, foe: F } = S.actors;
        if (Math.hypot(S.walkV, S.walkVY) > 1) { const d = S.stride; stepWalk(T, d); stepWalk(P, d * 1.1); P.lookBack = false; }
        for (const a of [T, N, F]) {
            if (a.walk) { if (a.style === 'hop') hopPose(a, 3); else bipedPose(a); }
            else a.sy *= 1 + Math.sin(S.t * 2.2 + a.ph) * 0.012;
        }
        if (P.walk) {
            hopPose(P, 4);
        } else {
            P.sy *= 1 + Math.sin(S.t * 3 + P.ph) * 0.02;
            P.hopT -= dt;
            if (P.hopT < 0.5 && P.hopT > 0) P.lift += Math.abs(Math.sin((0.5 - P.hopT) / 0.25 * Math.PI)) * 4;
            if (P.hopT <= 0) P.hopT = 3 + Math.random() * 4;
            // now and then the partner turns to look around
            P.lookT -= dt;
            if (P.lookT <= 0) {
                P.lookBack = !P.lookBack;
                P.lookT = P.lookBack ? 1.2 + Math.random() : 4 + Math.random() * 5;
            }
        }
        if (W.walk) hopPose(W, 3); else W.sy *= 1 + Math.sin(S.t * 2.6 + W.ph) * 0.025;
        if (A.walk) hopPose(A, 3); else A.sy *= 1 + Math.sin(S.t * 2.2 + A.ph) * 0.012;
    }

    // Walk an actor between two horizontal offsets with a proper walk cycle
    function walkTo(A, from, to, dur, easing, onEnd) {
        let prev = from;
        return FX.add(S, {
            dur,
            update(S, dt, e) {
                const x = lerp(from, to, (easing || ease.inOutQuad)(seg(e.t, 0, dur)));
                A.ox += x;
                const d = Math.abs(x - prev);
                prev = x;
                if (d > 0.01) stepWalk(A, d);
                if (A.style === 'biped' || A.key === 'partner') A.flip = A.key === 'partner' ? to > from : A.flip;
            },
            end: onEnd
        });
    }

    const ROOM_LIGHT = {};
    // Composite a sprite with lighting/flash into `tmp`, then draw it grounded.
    function drawActor(A) {
        if (A.hidden || !A.url) return;
        const s = sprite(A.url);
        if (!s || !s.ready) return;
        if (A.sx < 0.03 || A.sy < 0.03) return;
        const img = s.img, b = s.bounds;
        const iw = img.naturalWidth, ih = img.naturalHeight;
        const sc = A.scale, light = S.mode === 'inside' ? ROOM_LIGHT : S.biome.def.light;
        const gx = A.x + A.ox, gy = A.y + A.oy;

        // shadow stays on the ground even when the sprite hops
        if (A.alpha > 0.05 && A.sink < 0.9) {
            const w = S.width(A) * 0.42 * A.sx * (1 - Math.min(0.5, A.lift * 0.03));
            g.fillStyle = `rgba(16,18,40,${(0.3 * A.alpha * (1 - A.sink)).toFixed(3)})`;
            SK.ellipse(g, gx, gy, Math.max(2, w), Math.max(1.2, w * 0.2));
            g.fillStyle = `rgba(16,18,40,${(0.18 * A.alpha * (1 - A.sink)).toFixed(3)})`;
            SK.ellipse(g, gx, gy, Math.max(1.5, w * 0.6), Math.max(1, w * 0.12));
        }

        // frenzied guardians glow with a pulsing aura
        if (A.aura && A.alpha > 0.1) {
            const c = S.center(A), r = S.height(A) * (0.85 + Math.sin(S.t * 4) * 0.08);
            g.save();
            g.globalCompositeOperation = 'lighter';
            const gr = g.createRadialGradient(c.x, c.y, r * 0.2, c.x, c.y, r);
            gr.addColorStop(0, SK.rgba(A.aura, 0.4));
            gr.addColorStop(1, SK.rgba(A.aura, 0));
            g.fillStyle = gr;
            g.fillRect(c.x - r, c.y - r, r * 2, r * 2);
            g.restore();
            if (Math.random() < 0.3) FX.particle(S, { x: c.x + (Math.random() - 0.5) * S.width(A), y: A.y - Math.random() * 6, vy: -18, life: 0.8, color: A.aura, size: 1 });
        }

        if (tmp.width !== iw || tmp.height !== ih) { tmp.width = iw; tmp.height = ih; }
        tg.clearRect(0, 0, iw, ih);
        tg.imageSmoothingEnabled = false;
        tg.save();
        if (A.flip) { tg.translate(iw, 0); tg.scale(-1, 1); }
        tg.drawImage(img, 0, 0);
        tg.restore();
        tg.globalCompositeOperation = 'source-atop';
        if (light.tint && light.tintA) { tg.fillStyle = SK.rgba(light.tint, light.tintA); tg.fillRect(0, 0, iw, ih); }
        if (A.glow > 0) { tg.fillStyle = SK.rgba(A.glowColor || '#c8ffe0', A.glow); tg.fillRect(0, 0, iw, ih); }
        if (A.silhouette && A.silA > 0) { tg.fillStyle = SK.rgba(A.silhouette, A.silA); tg.fillRect(0, 0, iw, ih); }
        if (A.shade > 0) { tg.fillStyle = SK.rgba('#17142a', A.shade); tg.fillRect(0, 0, iw, ih); }
        if (A.flash > 0) { tg.fillStyle = `rgba(255,255,255,${A.flash})`; tg.fillRect(0, 0, iw, ih); }
        tg.globalCompositeOperation = 'source-over';

        const fxs = A.flip ? iw - b.fx : b.fx;
        const kx = sc * A.sx, ky = sc * A.sy;
        let ax, ay, py;
        if (A.pivot === 'center') { ax = gx; ay = A.y + A.oy - S.height(A) / 2; py = b.cy; }
        else { ax = gx; ay = gy - A.lift; py = b.y1 + 1; }
        g.save();
        if (A.sink > 0) {
            g.beginPath(); g.rect(0, 0, S.VW, A.y + A.oy + 1); g.clip();
            ay += A.sink * S.height(A);
        }
        g.globalAlpha = clamp(A.alpha, 0, 1);
        g.translate(Math.round(ax), Math.round(ay));
        if (A.rot) g.rotate(A.rot);
        const blit = (x0, y0, w, h, offY) => {
            if (w <= 0 || h <= 0) return;
            g.drawImage(tmp, x0, y0, w, h, Math.round((x0 - fxs) * kx), Math.round((y0 - py) * ky + offY), Math.round(w * kx), Math.round(h * ky));
        };
        if (A.style === 'biped' && A.walk > 0) {
            // stepping walk: the body bobs while the legs lift one after the other
            const hip = Math.round(b.y0 + (b.y1 - b.y0) * 0.62);
            const mid = Math.round(fxs);
            const st = Math.sin(A.walkPhase);
            const liftL = Math.round(Math.max(0, st) * 2.4) * sc;
            const liftR = Math.round(Math.max(0, -st) * 2.4) * sc;
            const bob = -Math.round(Math.abs(st) * 1.2) * sc;
            blit(0, 0, iw, hip + 2, bob);
            blit(0, hip, mid, ih - hip, -liftL);
            blit(mid, hip, iw - mid, ih - hip, -liftR);
        } else {
            blit(0, 0, iw, ih, 0);
        }
        g.restore();
    }

    // ---------------------------------------------------------------- biome setup
    function buildVignette() {
        vignette = SK.makeCanvas(S.VW, S.VH);
        const vg = vignette.getContext('2d');
        const r = Math.hypot(S.VW, S.VH) / 2;
        const gr = vg.createRadialGradient(S.VW / 2, S.VH * 0.55, r * 0.45, S.VW / 2, S.VH * 0.55, r * 1.05);
        gr.addColorStop(0, 'rgba(0,0,0,0)');
        gr.addColorStop(1, 'rgba(0,0,0,1)');
        vg.fillStyle = gr;
        vg.fillRect(0, 0, S.VW, S.VH);
    }

    function setBiome(id, opts = {}) {
        if (!SK.BIOMES[id]) id = 'meadow';
        const def = SK.BIOMES[id];
        const VW = S.VW, VH = S.VH;
        const H = Math.round(VH * def.horizon);
        const footY = Math.round(VH * 0.8);
        // EXT: how much meadow lies below the bottom of the screen for you to walk down into
        const B = { VW, VH, H, GH: VH - H, footY, LW: Math.max(256, Math.ceil(VW / 32) * 32 + 64), EXT: Math.round(VH * 0.6) };
        const gyChar = footY - H;
        B.pAt = gy => clamp(0.3 + 0.7 * gy / gyChar, 0.3, 1.8);
        B.farY = Math.round(H + B.GH * (def.farGy || (id === 'coast' ? 0.44 : 0.3)));
        B.nearY = VH + Math.round(VH * 0.03);
        S.B = B;
        if (SK.Journey && S.L && S.biomeId !== id) SK.Journey.pos[S.biomeId] = Math.round(S.camX);
        S.biomeId = id;
        S.L = def.build(B);
        S.L.props = (S.L.props || []).sort((a, b) => a.gy - b.gy);
        S.biome = { id, def };
        buildVignette();
        dark.width = VW; dark.height = VH;
        if (!opts.keepAmbient || !S.ambient.length) {
            S.ambient = [];
            for (const [type, n] of def.ambient || []) {
                for (let i = 0; i < n; i++) {
                    const p = { type };
                    SK.AMBIENT[type].init(p, S, true);
                    S.ambient.push(p);
                }
            }
        }
        updateDom();
        if (opts.banner) showBanner();
    }

    function updateDom() {
        const def = S.biome.def;
        const w = document.getElementById('weather-display');
        if (w) {
            const i = def.weather.indexOf(' ');
            w.innerHTML = '';
            const icon = document.createElement('span');
            icon.className = 'wx-icon';
            icon.textContent = def.weather.slice(0, i);
            const label = document.createElement('span');
            label.className = 'wx-label';
            label.textContent = def.weather.slice(i + 1);
            w.append(icon, label);
            w.title = def.weather.slice(i + 1);
            w.style.background = def.badge[0];
            w.style.borderColor = def.badge[1];
            w.style.color = def.badge[2];
        }
    }

    function showBanner() {
        const el = document.getElementById('location-banner');
        if (!el) return;
        el.textContent = S.biome.def.name;
        el.classList.remove('show');
        void el.offsetWidth;
        el.classList.add('show');
    }

    // ---------------------------------------------------------------- sizing
    let resizeQueued = false;
    function resize() {
        resizeQueued = false;
        const cw = canvas.clientWidth, ch = canvas.clientHeight;
        if (!cw || !ch) return;
        const dpr = window.devicePixelRatio || 1;
        const devW = Math.round(cw * dpr), devH = Math.round(ch * dpr);
        const worldScale = Number(getComputedStyle(canvas).getPropertyValue('--world-scale')) || 1;
        const pixelScale = Math.max(1, Math.round(devH / 215)) * worldScale;
        if (devW === canvas.width && devH === canvas.height && pixelScale === S.PIX && S.L) return;
        canvas.width = devW; canvas.height = devH;
        S.DPR = dpr;
        S.PIX = pixelScale;
        S.VH = Math.ceil(devH / S.PIX);
        S.VW = Math.ceil(devW / S.PIX);
        art.width = S.VW; art.height = S.VH;
        world.width = S.VW; world.height = S.VH;
        setBiome(S.biomeId, { keepAmbient: false });
        if (S.room && SK.Interior) {
            // rooms are drawn to the screen height: rebuild, keeping your spot in it
            const fx = S.ix / S.room.w, fy = (S.iy - S.room.floorTop) / (S.room.h - S.room.floorTop);
            S.room = SK.Interior.build(S.room.kind, S.VH, S.room.opts);
            S.ix = fx * S.room.w; S.iy = S.room.floorTop + fy * (S.room.h - S.room.floorTop);
            S.ipx = S.ix; S.ipy = S.iy; S.trail = [];
        }
    }
    function queueResize() {
        if (resizeQueued) return;
        resizeQueued = true;
        requestAnimationFrame(resize);
    }

    // ---------------------------------------------------------------- transitions
    function tweenCover(type, from, to, dur, o = {}) {
        S.cover = Object.assign({ type, amount: from }, o);
        return FX.add(S, {
            dur,
            update(S, dt, e) { if (S.cover) S.cover.amount = lerp(from, to, ease.inOutQuad(seg(e.t, 0, dur))); },
            end(S) { if (to === 0) S.cover = null; else if (S.cover) S.cover.amount = to; }
        });
    }

    function drawCover() {
        const C = S.cover;
        if (!C) return;
        const a = C.amount, VW = S.VW, VH = S.VH;
        g.fillStyle = '#08080c';
        if (C.type === 'fade') {
            g.fillStyle = `rgba(8,8,12,${a.toFixed(3)})`;
            g.fillRect(0, 0, VW, VH);
        } else if (C.type === 'iris') {
            if (a >= 0.999) { g.fillRect(0, 0, VW, VH); return; }
            const r = (1 - a) * Math.hypot(VW, VH);
            g.beginPath();
            g.rect(0, 0, VW, VH);
            g.arc(C.cx, C.cy, Math.max(0, r), 0, TAU, true);
            g.fill('evenodd');
        } else if (C.type === 'bars') {
            const n = 10, h = Math.ceil(VH / n);
            for (let i = 0; i < n; i++) {
                const k = clamp(a * 1.55 - i * 0.055, 0, 1);
                const w = Math.ceil(k * VW);
                if (i % 2) g.fillRect(0, i * h, w, h); else g.fillRect(VW - w, i * h, w, h);
            }
        }
    }

    // ---------------------------------------------------------------- update
    function update(dt) {
        S.t += dt; S.dt = dt;
        if (S.slide && ((S.slide.t += dt) >= S.slide.dur || S.mode !== 'explore')) S.slide = null;
        if (S.mode === 'inside' && S.room) stepInside(dt);
        else walkOutside(dt);
        if (SK.DayCycle) SK.DayCycle.tick(S, dt);
        S.wind = Math.sin(S.t * 0.35) * 0.25 + Math.sin(S.t * 1.1) * 0.08 + S.gust;
        S.rustle = Math.max(0, S.rustle - dt * 0.9);
        S.shake = Math.max(0, S.shake - dt * 14);
        if (S.flash) { S.flash.a -= S.flash.decay * dt; if (S.flash.a <= 0) S.flash = null; }

        layout();
        for (const k in S.actors) resetTransient(S.actors[k]);
        if (S.room) for (const a of S.room.people) resetTransient(a);
        FX.update(S, dt);
        idle(dt);
        if (S.room) for (const a of S.room.people) {
            if (a.moved > 0.01) { stepWalk(a, a.moved); bipedPose(a); }
            else a.sy *= 1 + Math.sin(S.t * 2.2 + a.ph) * 0.012;
        }

        for (const p of S.ambient) {
            p.x -= S.camDX * (p.depth || 1);
            if (p.x < -12) p.x += S.VW + 20;
            else if (S.camDX < 0 && p.x > S.VW + 14) p.x -= S.VW + 20;
            SK.AMBIENT[p.type].update(p, S, dt);
        }
        afterUpdate(dt);
    }

    // walking outside: EXPLORE walks you forward on its own; otherwise you walk where you're
    // holding, across (the camera scrolls) and up or down (the camera follows near the edges)
    function walkOutside(dt) {
        const free = !S.walking && S.mode === 'explore';
        const dir = S.walking ? 1 : free ? S.moveDir : 0;
        const dirY = free ? S.moveDY : 0;
        if (dir) S.facing = dir;
        const diag = dir && dirY;
        const target = dir * S.VH * (S.walking ? 0.5 : 0.42) * (diag ? 0.8 : 1);
        const targetY = dirY * S.VH * 0.26 * (diag ? 0.85 : 1);
        S.walkV += (target - S.walkV) * Math.min(1, dt * (dir ? 6 : 8));
        S.walkVY += (targetY - S.walkVY) * Math.min(1, dt * (dirY ? 8 : 10));
        if (!dir && Math.abs(S.walkV) < 0.3) S.walkV = 0;
        if (!dirY && Math.abs(S.walkVY) < 0.3) S.walkVY = 0;
        const band = walkBand();
        const dy0 = S.dy;
        // on a route you can walk on past the top of the path or the bottom of the meadow:
        // you fade out over the last few steps and come out on the next street
        const loop = free && !S.slide && !S.npcOn && !(S.busy > 0) && !!(S.L && S.L.journey);
        const lo = band.top - (loop ? EXIT : 0), hi = band.bottom + (loop ? EXIT : 0);
        S.dy = clamp(S.dy + S.walkVY * dt, Math.min(lo, S.dy), Math.max(hi, S.dy));
        if (S.dy === dy0) S.walkVY = 0;   // at the edge of the path / meadow
        const out = S.dy > band.bottom ? 1 : S.dy < band.top ? -1 : 0;
        if (out && dirY !== out) {
            // let go (or turned back) halfway out: step back onto the street
            const edge = out > 0 ? band.bottom : band.top;
            S.dy = Math.abs(S.dy - edge) < dt * 50 ? edge : S.dy - out * dt * 50;
        }
        const over = out > 0 ? S.dy - band.bottom : out < 0 ? band.top - S.dy : 0;
        if (loop && out && over >= EXIT - 0.01) nextStreet(out);
        // the ground nearer the camera slides past faster; scroll so your feet stay planted
        // on whichever row you're walking along
        const pk = S.B ? S.B.pAt(S.B.footY + S.dy - S.B.H) : 1;
        S.camDX = S.walkV * dt / pk;
        S.camX += S.camDX;
        const mx = Math.abs(S.walkV * dt);
        S.stride = Math.hypot(mx, S.dy - dy0);
        if (S.stride > 0) {
            if (!S.walking) S.roamDist += S.stride;
            const toward = (v, to, k) => v + Math.sign(to - v) * Math.min(Math.abs(to - v), k);
            S.tShift = toward(S.tShift, S.facing < 0 ? 1 : 0, mx / 150);
            S.pSide = toward(S.pSide, S.facing, mx / 45);
        }
        S.pdy += (S.dy - S.pdy) * Math.min(1, dt * 3.5);
        // fading out as you walk off a street, and back in on the next one
        const { trainer: T, partner: P } = S.actors;
        const shown = S.mode === 'explore' ? clamp(Math.min(1 - Math.max(0, S.dy - band.bottom, band.top - S.dy) / EXIT, appear()), 0, 1) : 1;
        if (shown < 1 || S.faded) { T.alpha = P.alpha = shown; S.faded = shown < 1; }
        // the view follows you down into the meadow and back up; battles use the usual view
        if (S.mode !== 'explore') { S.camY = 0; S.camSnap = true; }
        else if (S.B) {
            const want = camTarget();
            if (S.camSnap) { S.camY = want; S.camSnap = false; }
            else S.camY += (want - S.camY) * Math.min(1, dt * 7);
        }
    }

    // how far past the edge of a street you walk (fading out) before the next one comes in
    const EXIT = 12;
    // how much you've faded back in on arriving at a new street
    function appear() {
        if (!S.slide) return 1;
        return clamp((S.slide.t / S.slide.dur - 0.35) / 0.5, 0, 1);
    }
    // Walk off the bottom of the meadow and you come out on the path of the next street down;
    // walk up past the top of the path and you come out at the bottom of the next street up.
    // The route is a loop, so going on and on in either direction brings you back around.
    function nextStreet(dir) {
        const Jn = S.L.journey, { trainer: T, partner: P } = S.actors;
        // the street you're leaving, drawn once more without you on it
        const th = T.hidden, ph = P.hidden;
        T.hidden = P.hidden = true;
        layout(); render();
        T.hidden = th; P.hidden = ph;
        if (slideOld.width !== S.VW || slideOld.height !== S.VH) { slideOld.width = S.VW; slideOld.height = S.VH; }
        const og = slideOld.getContext('2d');
        og.clearRect(0, 0, S.VW, S.VH);
        og.drawImage(art, 0, 0);
        // the next street is a couple of places along (every place comes round in turn)
        const n = Jn.places.length, k = n < 2 ? 0 : n % 2 ? Math.min(2, n - 1) : 1;
        S.camX += dir * k * Jn.PL;
        const band = walkBand();
        S.dy = S.pdy = dir > 0 ? band.top : band.bottom;
        S.camSnap = true;
        S.slide = { dir, t: 0, dur: 0.75 };
        T.alpha = P.alpha = 0; S.faded = true;
    }

    // inside a building: walk the floor, sliding along walls and furniture
    function stepInside(dt) {
        const Rm = S.room;
        S.camDX = 0;
        let dir = S.moveDir, dirY = S.moveDY;
        if (S.stepIn > 0) { S.stepIn -= dt; dir = 0; dirY = -1; }   // a step in from the doormat
        if (dir) S.facing = dir;
        const diag = dir && dirY, spd = S.VH * 0.4;
        const tx = dir * spd * (diag ? 0.8 : 1), ty = dirY * spd * 0.72 * (diag ? 0.85 : 1);
        S.walkV += (tx - S.walkV) * Math.min(1, dt * (dir ? 10 : 14));
        S.walkVY += (ty - S.walkVY) * Math.min(1, dt * (dirY ? 10 : 14));
        if (!dir && Math.abs(S.walkV) < 0.5) S.walkV = 0;
        if (!dirY && Math.abs(S.walkVY) < 0.5) S.walkVY = 0;
        const free = (x, y) => SK.Interior.free(Rm, x, y);
        let x = S.ix, y = S.iy;
        const nx = x + S.walkV * dt, ny = y + S.walkVY * dt;
        if (nx !== x) { if (free(nx, y)) x = nx; else S.walkV = 0; }
        if (ny !== y) { if (free(x, ny)) y = ny; else S.walkVY = 0; }
        S.stride = Math.hypot(x - S.ix, y - S.iy);
        S.ix = x; S.iy = y;
        // the camera keeps you in view across rooms wider than the screen
        if (Rm.w <= S.VW) S.icam = Math.round((Rm.w - S.VW) / 2);
        else S.icam += (clamp(S.ix - S.VW / 2, 0, Rm.w - S.VW) - S.icam) * Math.min(1, dt * 6);
        // your partner follows in your footsteps, a little way behind
        const tr = S.trail, last = tr[tr.length - 1];
        if (!last || Math.hypot(last.x - x, last.y - y) > 2) { tr.push({ x, y }); if (tr.length > 60) tr.shift(); }
        let need = 26, tx2 = tr.length ? tr[0].x : x, ty2 = tr.length ? tr[0].y : y;
        for (let i = tr.length - 1; i > 0; i--) {
            const d = Math.hypot(tr[i].x - tr[i - 1].x, tr[i].y - tr[i - 1].y);
            if (d >= need) { const k = need / d; tx2 = tr[i].x + (tr[i - 1].x - tr[i].x) * k; ty2 = tr[i].y + (tr[i - 1].y - tr[i].y) * k; break; }
            need -= d;
        }
        // standing still, it comes up beside you instead of hiding behind your legs
        if (Math.hypot(S.walkV, S.walkVY) < 1 && S.stepIn <= 0) {
            for (const side of [-S.facing, S.facing]) {
                const sx = x + side * 26, sy = y + 3;
                if (free(sx, sy)) { tx2 = sx; ty2 = sy - 2; break; }
            }
        }
        const pdx = tx2 - S.ipx, pdy = ty2 + 2 - S.ipy;
        if (Math.abs(pdx) > 0.6) S.pface = pdx > 0 ? 1 : -1;
        S.ipx += pdx * Math.min(1, dt * 9); S.ipy += pdy * Math.min(1, dt * 9);
        // the people in the room potter about (and stand still while you talk to them)
        SK.Interior.tick(Rm, S, dt, S.busy > 0 || (typeof Dialogue !== "undefined" && Dialogue.isOpen()));
    }

    // back out on the path, standing in front of the door you went in by
    function outdoors() {
        if (S.mode !== 'inside') return;
        const o = S.outside || {};
        S.mode = 'explore'; S.room = null;
        S.walkV = 0; S.walkVY = 0; S.moveDir = 0; S.moveDY = 0;
        Object.assign(S, { camX: o.camX ?? S.camX, dy: o.dy ?? 0, pdy: o.dy ?? 0, tShift: 0, pSide: 1, facing: 1 });
        S.camSnap = true;
    }
    // something that happens out on the path while you're indoors walks you out first
    async function stepOut() {
        if (S.mode !== 'inside') return;
        await tweenCover('fade', 0, 1, 0.3);
        outdoors();
        await tweenCover('fade', 1, 0, 0.3);
    }

    function afterUpdate(dt) {
        const def = S.biome.def;
        if (def.events) def.events(S, S.L, dt);
        S.texts = S.texts.filter(t => (t.life -= dt) > 0);
        S.bubbles = S.bubbles.filter(b => (b.life -= dt) > 0);
        S.glows = S.glows.filter(gl => (gl.life -= dt) > 0);

        // smooth HP bar drain
        const st = getState();
        const wild = st.currentWildPokemon, ld = lead();
        const drain = (key, mon) => {
            if (!mon) { S.hp[key] = null; return; }
            if (S.hp[key] == null) S.hp[key] = mon.hp;
            const d = mon.hp - S.hp[key];
            const step = Math.max(0.5, mon.maxHp * 0.9) * dt;
            S.hp[key] = Math.abs(d) <= step ? mon.hp : S.hp[key] + Math.sign(d) * step;
        };
        drain('wild', wild);
        drain('ally', ld);
    }

    // ---------------------------------------------------------------- render
    function drawGround(cy = 0) {
        const B = S.B, c = S.L.ground, GT = c.height;
        const step = 2;
        // only the rows on screen (the ground runs on below the bottom for walking down)
        const y0 = Math.max(0, cy - B.H) & ~1, y1 = Math.min(GT, cy + S.VH - B.H + 2);
        for (let y = y0; y < y1; y += step) {
            const off = Math.round(S.camX * B.pAt(y + 1));
            let x = -wrap(off, B.LW);
            const h = Math.min(step, GT - y);
            for (; x < S.VW; x += B.LW) g.drawImage(c, 0, y, B.LW, h, x, B.H + y, B.LW, h);
        }
    }

    function drawLighting(cy = 0) {
        const light = S.biome.def.light;
        if (light.dark) {
            dg.globalCompositeOperation = 'source-over';
            dg.clearRect(0, 0, S.VW, S.VH);
            dg.fillStyle = SK.rgba(light.dark.color, light.dark.alpha);
            dg.fillRect(0, 0, S.VW, S.VH);
            dg.globalCompositeOperation = 'destination-out';
            const holes = [];
            const visible = activeKeys();
            for (const k of visible) {
                const A = S.actors[k];
                if (!A.url || A.hidden) continue;
                const c = S.center(A);
                holes.push({ x: c.x, y: c.y, r: S.VH * 0.32, a: 0.9 });
            }
            if (S.biome.def.lights) holes.push(...S.biome.def.lights(S, S.L));
            for (const p of S.particles) if (p.glow) holes.push({ x: p.x, y: p.y, r: p.glow * 3, a: 0.8 });
            for (const h of holes) {
                const hy = h.y - cy;
                const gr = dg.createRadialGradient(h.x, hy, 0, h.x, hy, h.r);
                gr.addColorStop(0, `rgba(0,0,0,${h.a})`);
                gr.addColorStop(1, 'rgba(0,0,0,0)');
                dg.fillStyle = gr;
                dg.fillRect(h.x - h.r, hy - h.r, h.r * 2, h.r * 2);
            }
            dg.globalCompositeOperation = 'source-over';
            g.drawImage(dark, 0, 0);
        }
        if (light.vignette) {
            g.globalAlpha = light.vignette;
            g.drawImage(vignette, 0, 0);
            g.globalAlpha = 1;
        }
    }

    function activeKeys() {
        if (S.mode === 'battle') return S.foeOn ? ['wild', 'ally', 'foe'] : ['wild', 'ally'];
        return S.npcOn ? ['trainer', 'partner', 'npc'] : ['trainer', 'partner'];
    }

    function render() {
        if (S.mode === 'inside' && S.room) { renderInside(); return; }
        const L = S.L, def = S.biome.def, VW = S.VW;
        const DC = SK.DayCycle && SK.DayCycle.active(S) ? SK.DayCycle : null;
        // camera height: the ground and everything on it move with it, the hills and sky
        // behind a little less, so walking down the meadow feels like moving through a place
        const cy = Math.round(S.camY);
        g = artG;
        g.imageSmoothingEnabled = false;
        g.save();
        g.translate(0, -Math.round(cy * 0.5));
        g.drawImage(L.sky, 0, 0);
        if (DC) DC.sky(g, S);
        g.restore();
        if (DC) {
            g = worldG;
            g.clearRect(0, 0, VW, S.VH);
            g.imageSmoothingEnabled = false;
        }
        for (const item of L.back) {
            const oy = Math.round(cy * (item.fn && item.p == null ? 0.72 : clamp(0.7 + (item.p || 0) * 1.5, 0, 1)));
            if (oy) { g.save(); g.translate(0, -oy); }
            if (item.fn) item.fn(g, S, L);
            else SK.drawWrapped(g, item.c, S.camX * item.p, item.y, VW);
            if (oy) g.restore();
        }
        g.save();
        g.translate(0, -cy);
        drawGround(cy);
        if (def.groundFx) def.groundFx(g, S, L);

        for (const gl of S.glows) {
            if (gl.A.hidden) continue;
            const k = Math.sin((1 - gl.life / gl.max) * Math.PI);
            const w = S.width(gl.A) * 0.8;
            g.save();
            g.globalCompositeOperation = 'lighter';
            g.fillStyle = SK.rgba(gl.color, 0.35 * k);
            SK.ellipse(g, gl.A.x + gl.A.ox, gl.A.y, w, w * 0.22);
            g.restore();
        }
        if (def.back2) def.back2(g, S, L);

        // depth-sorted props and characters
        const items = [];
        for (const pr of L.props) items.push({ y: S.B.H + pr.gy, pr });
        if (def.depthItems) for (const d of def.depthItems(S, L)) items.push({ y: d.y, d });
        for (const k of activeKeys()) items.push({ y: S.actors[k].y + S.actors[k].oy, A: S.actors[k] });
        items.sort((a, b) => a.y - b.y);
        // Window and lamp glows go on their own layer, added after the night grading so
        // they stay bright. Anything drawn nearer than a glow also rubs it out of that layer,
        // so a tree or the trainer in front of a lit house still covers its windows.
        const lightK = SK.DayCycle ? SK.DayCycle.lightK(S) : 0;
        let lit = false;
        const drawItem = it => {
            if (it.pr) SK.drawWrapped(g, it.pr.c, S.camX * it.pr.p, it.pr.y, VW);
            else if (it.d) it.d.draw(g);
            else drawActor(it.A);
        };
        for (const it of items) {
            if (lit) {
                const keep = g;
                g = nearG;
                g.setTransform(1, 0, 0, 1, 0, 0);
                g.clearRect(0, 0, VW, S.VH);
                g.setTransform(1, 0, 0, 1, 0, -cy);
                drawItem(it);
                g.setTransform(1, 0, 0, 1, 0, 0);
                g = keep;
                g.save();
                g.setTransform(1, 0, 0, 1, 0, 0);
                g.drawImage(near, 0, 0);
                g.restore();
                litG.globalCompositeOperation = 'destination-out';
                litG.drawImage(near, 0, 0);
            } else drawItem(it);
            if (it.d && it.d.glow && lightK >= 0.02) {
                if (!lit) {
                    if (litC.width !== VW || litC.height !== S.VH) { litC.width = VW; litC.height = S.VH; }
                    if (near.width !== VW || near.height !== S.VH) { near.width = VW; near.height = S.VH; nearG.imageSmoothingEnabled = false; }
                    litG.setTransform(1, 0, 0, 1, 0, 0);
                    litG.clearRect(0, 0, VW, S.VH);
                    lit = true;
                }
                litG.globalCompositeOperation = 'source-over';
                litG.setTransform(1, 0, 0, 1, 0, -cy);
                it.d.glow(litG, lightK);
                litG.setTransform(1, 0, 0, 1, 0, 0);
            }
        }
        // spotlight (evolution): dim the world, redraw the star on top
        if (S.dim > 0) {
            g.fillStyle = `rgba(6,6,16,${S.dim.toFixed(3)})`;
            g.fillRect(0, cy, VW, S.VH);
            if (S.spotlight) drawActor(S.spotlight);
        }
        if (S.restingBall && S.mode === 'battle') {
            const b = S.restingBall;
            g.fillStyle = 'rgba(0,0,0,0.3)';
            SK.ellipse(g, b.x, b.y + b.R + 1, b.R, 1.2);
            BF.drawBall(g, b.x, b.y, b.R, 0, 0, 0, 1);
        }

        FX.drawParticles(g, S);
        g.restore();
        if (def.front) def.front(g, S, L);
        for (const p of S.ambient) SK.AMBIENT[p.type].draw(g, p, S);
        if (DC) {
            DC.grade(worldG, S, world);
            g = artG;
            g.drawImage(world, 0, 0);
        }
        if (lit) {
            g.save();
            g.globalCompositeOperation = 'lighter';
            g.drawImage(litC, 0, 0);
            g.restore();
        }
        if (SK.DayCycle) { g.save(); g.translate(0, -cy); SK.DayCycle.after(g, S); g.restore(); }
        drawLighting(cy);
        present();
    }

    // Inside a building: the room, then furniture and people sorted by depth, then the
    // room's lights. Everyone is already placed in screen coordinates by layout().
    function renderInside() {
        const Rm = S.room, VW = S.VW, VH = S.VH, cam = Math.round(S.icam);
        g = artG;
        g.imageSmoothingEnabled = false;
        g.fillStyle = '#0b0910';
        g.fillRect(0, 0, VW, VH);
        g.drawImage(Rm.back, -cam, 0);
        SK.Interior.drawBack(g, S, Rm, cam);
        const items = [];
        for (const it of Rm.items) if (it.x - cam + it.c.width > 0 && it.x - cam < VW) items.push({ y: it.y, it });
        const { trainer: T, partner: P } = S.actors;
        for (const A of [T, P, ...Rm.people]) if (!A.hidden && A.url) items.push({ y: A.y + A.oy, A });
        items.sort((a, b) => a.y - b.y);
        for (const e of items) {
            if (e.A) drawActor(e.A);
            else SK.Interior.drawItem(g, S, Rm, e.it, cam);
        }
        FX.drawParticles(g, S);
        SK.Interior.drawFront(g, S, Rm, cam);
        present();
    }

    function present() {
        const VW = S.VW;
        if (S.slide && S.mode === 'explore' && slideOld.width === VW && slideOld.height === S.VH) {
            // the old street slides off one way while the new one slides in behind it
            if (slideNow.width !== VW || slideNow.height !== S.VH) { slideNow.width = VW; slideNow.height = S.VH; }
            const ng = slideNow.getContext('2d');
            ng.clearRect(0, 0, VW, S.VH);
            ng.drawImage(art, 0, 0);
            const k = ease.inOutQuad(clamp(S.slide.t / S.slide.dur, 0, 1)), d = S.slide.dir;
            g = artG;
            g.fillStyle = '#08080c';
            g.fillRect(0, 0, VW, S.VH);
            g.drawImage(slideNow, 0, Math.round(d * (1 - k) * S.VH));
            g.drawImage(slideOld, 0, Math.round(-d * k * S.VH));
        }
        if (S.flash) {
            g.fillStyle = SK.rgba(S.flash.color, clamp(S.flash.a, 0, 1));
            g.fillRect(0, 0, VW, S.VH);
        }
        drawCover();

        // upscale to the screen
        ctx.imageSmoothingEnabled = false;
        const P = S.PIX;
        let sx = 0, sy = 0;
        if (S.shake > 0.3) {
            sx = Math.round((Math.random() - 0.5) * S.shake) * P;
            sy = Math.round((Math.random() - 0.5) * S.shake) * P;
        }
        ctx.fillStyle = '#08080c';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        const pad = sx || sy ? P * 3 : 0;
        ctx.drawImage(art, sx - pad, sy - pad, S.VW * P + pad * 2, S.VH * P + pad * 2);
        drawHud(sx, sy);
    }

    // ---------------------------------------------------------------- HUD (screen resolution)
    function font(px) { return `${Math.round(px * S.DPR)}px "Press Start 2P", monospace`; }

    function roundRect(x, y, w, h, r) {
        ctx.beginPath();
        ctx.moveTo(x + r, y);
        ctx.arcTo(x + w, y, x + w, y + h, r);
        ctx.arcTo(x + w, y + h, x, y + h, r);
        ctx.arcTo(x, y + h, x, y, r);
        ctx.arcTo(x, y, x + w, y, r);
        ctx.closePath();
    }

    function hpColor(p) { return p > 0.5 ? '#3ccf5a' : p > 0.2 ? '#f0c020' : '#e83a30'; }

    function statusBox(x, y, w, mon, shown, nums, party) {
        const u = S.DPR;
        const fs = w / u < 220 ? 8 : 10;
        const h = (nums ? (mon.expPct != null ? 62 : 56) : 46) * u;
        ctx.fillStyle = 'rgba(0,0,0,0.35)';
        roundRect(x + 4 * u, y + 4 * u, w, h, 6 * u); ctx.fill();
        ctx.fillStyle = '#fbfbf2';
        roundRect(x, y, w, h, 6 * u); ctx.fill();
        ctx.lineWidth = 2 * u; ctx.strokeStyle = '#202020'; ctx.stroke();
        ctx.fillStyle = SK.TYPE_COLORS[mon.type] || '#a8a878';
        ctx.fillRect(x + 4 * u, y + 5 * u, 5 * u, h - 10 * u);
        ctx.fillStyle = '#202020';
        ctx.textBaseline = 'top';
        ctx.font = font(fs);
        ctx.textAlign = 'left';
        const label = String(mon.name || '???').toUpperCase().slice(0, 10);
        ctx.fillText(label, x + 16 * u, y + 9 * u);
        let nx = x + 16 * u + ctx.measureText(label).width + 4 * u;
        if (mon.gender) {
            ctx.font = `bold ${Math.round(fs * 1.2 * S.DPR)}px sans-serif`;
            ctx.fillStyle = mon.gender === 'F' ? '#e0508a' : '#3a6fd8';
            ctx.fillText(mon.gender === 'F' ? '♀' : '♂', nx, y + 7 * u);
            nx += ctx.measureText('♂').width + 2 * u;
        }
        if (mon.shiny) {
            ctx.font = `bold ${Math.round(fs * 1.1 * S.DPR)}px sans-serif`;
            ctx.fillStyle = '#e0a000';
            ctx.fillText('★', nx, y + 7 * u);
        }
        ctx.font = font(fs);
        ctx.fillStyle = '#202020';
        ctx.textAlign = 'right';
        ctx.fillText('Lv' + mon.level, x + w - 10 * u, y + 9 * u);
        ctx.textAlign = 'left';
        ctx.font = font(7);
        let bx = x + 36 * u;
        if (mon.status) {
            const STATUS = { par: ['PAR', '#d8a820'], slp: ['SLP', '#8a8aa0'], psn: ['PSN', '#a040a0'], tox: ['PSN', '#a040a0'], brn: ['BRN', '#e05a20'], frz: ['FRZ', '#3aa0d0'] };
            const [txt, col] = STATUS[mon.status] || ['???', '#777'];
            ctx.fillStyle = col;
            roundRect(x + 14 * u, y + 25 * u, 30 * u, 12 * u, 3 * u); ctx.fill();
            ctx.fillStyle = '#ffffff';
            ctx.fillText(txt, x + 18 * u, y + 28 * u);
            bx = x + 48 * u;
        } else {
            ctx.fillStyle = '#c87800';
            ctx.fillText('HP', x + 16 * u, y + 28 * u);
        }
        const by = y + 27 * u, bw = x + w - 10 * u - bx, bh = 8 * u;
        ctx.fillStyle = '#202020';
        ctx.fillRect(bx - u, by - u, bw + 2 * u, bh + 2 * u);
        ctx.fillStyle = '#4a4a4a';
        ctx.fillRect(bx, by, bw, bh);
        const pct = clamp((shown == null ? mon.hp : shown) / (mon.maxHp || 1), 0, 1);
        ctx.fillStyle = hpColor(pct);
        ctx.fillRect(bx, by, Math.round(bw * pct), bh);
        ctx.fillStyle = 'rgba(255,255,255,0.35)';
        ctx.fillRect(bx, by, Math.round(bw * pct), 2 * u);
        if (nums) {
            ctx.font = font(8);
            ctx.fillStyle = '#202020';
            ctx.textAlign = 'right';
            ctx.fillText(`${Math.max(0, Math.ceil(shown == null ? mon.hp : shown))}/${mon.maxHp}`, x + w - 10 * u, y + 41 * u);
            ctx.textAlign = 'left';
            if (mon.expPct != null) {
                ctx.font = font(6);
                ctx.fillStyle = '#3a6fd8';
                ctx.fillText('EXP', x + 16 * u, y + 50 * u);
                const ex = x + 40 * u, ew = w - 50 * u;
                ctx.fillStyle = '#202020';
                ctx.fillRect(ex - u, y + 49 * u, ew + 2 * u, 6 * u);
                ctx.fillStyle = '#7fd0ff';
                ctx.fillRect(ex, y + 50 * u, Math.round(ew * clamp(mon.expPct, 0, 1)), 4 * u);
            }
        }
        if (party) {
            party.forEach((alive, i) => {
                const cx = x + 22 * u + i * 13 * u, cy = y + h + 9 * u;
                ctx.beginPath(); ctx.arc(cx, cy, 5 * u, 0, Math.PI * 2);
                ctx.fillStyle = alive ? '#e0352b' : '#7a7a86'; ctx.fill();
                ctx.lineWidth = 1.5 * u; ctx.strokeStyle = '#202020'; ctx.stroke();
                ctx.fillStyle = alive ? '#ffffff' : '#bdbdc6';
                ctx.fillRect(cx - 5 * u, cy, 10 * u, 1.5 * u);
            });
        }
    }

    function hudTop() {
        const stats = document.querySelector('.overlay-stats');
        if (!stats) return 50;
        const a = stats.getBoundingClientRect(), c = canvas.getBoundingClientRect();
        const scale = c.height ? canvas.clientHeight / c.height : 1; // undo CSS transforms
        return Math.max(8, (a.bottom - c.top) * scale + 8);
    }

    const camOff = () => (S.mode === 'explore' ? Math.round(S.camY) : 0);
    function drawHud(sx, sy) {
        const P = S.PIX, u = S.DPR;
        const st = getState();
        if (S.mode === 'battle' && !S.intro) {
            const cssW = canvas.width / u;
            const w = Math.min(250, cssW * 0.44) * u;
            const wild = st.currentWildPokemon, ld = lead();
            if (wild && !S.foeOn && !S.actors.wild.hidden) statusBox(12 * u, hudTop() * u, w, wild, S.hp.wild, false, S.foeParty);
            if (ld && !S.actors.ally.hidden) statusBox(canvas.width - w - 14 * u, canvas.height - 78 * u, w, ld, S.hp.ally, true);
        }
        // floating damage / info text
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        for (const t of S.texts) {
            const k = 1 - t.life / t.max;
            const pop = k < 0.12 ? ease.outBack(k / 0.12) : 1;
            ctx.globalAlpha = t.life < 0.3 ? t.life / 0.3 : 1;
            ctx.font = font((t.size || 10) * (0.6 + 0.4 * pop));
            const x = t.x * P + sx, y = (t.y - k * 14 - camOff()) * P + sy;
            ctx.lineWidth = 4 * u;
            ctx.strokeStyle = t.stroke || '#202020';
            ctx.strokeText(t.text, x, y);
            ctx.fillStyle = t.color || '#ffffff';
            ctx.fillText(t.text, x, y);
        }
        ctx.globalAlpha = 1;
        // emote bubbles above heads
        for (const b of S.bubbles) {
            const A = b.actor;
            if (A.hidden) continue;
            const k = 1 - b.life / b.max;
            const pop = k < 0.15 ? ease.outBack(k / 0.15) : 1;
            const out = b.life < 0.2 ? b.life / 0.2 : 1;
            const cx = (A.x + A.ox) * P + sx, cy = (S.top(A) - 4 - camOff()) * P + sy;
            const bw = (20 + b.text.length * 8) * u * pop, bh = 22 * u * pop;
            ctx.globalAlpha = out;
            ctx.fillStyle = '#ffffff';
            ctx.strokeStyle = '#202020';
            ctx.lineWidth = 2 * u;
            roundRect(cx - bw / 2, cy - bh - 6 * u, bw, bh, 6 * u);
            ctx.fill(); ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(cx - 4 * u, cy - 6 * u - u); ctx.lineTo(cx, cy); ctx.lineTo(cx + 4 * u, cy - 6 * u - u);
            ctx.fill(); ctx.stroke();
            ctx.fillRect(cx - 3 * u, cy - 9 * u, 6 * u, 4 * u);
            ctx.fillStyle = b.text === '!' ? '#d02020' : '#202020';
            ctx.font = font(10 * pop);
            ctx.fillText(b.text, cx, cy - bh / 2 - 5 * u);
            ctx.globalAlpha = 1;
        }
        ctx.textAlign = 'left';
        ctx.textBaseline = 'alphabetic';
    }

    // ---------------------------------------------------------------- loop
    let last = 0, running = false;
    function frame(now) {
        const dt = Math.min(0.05, last ? (now - last) / 1000 : 0.016);
        last = now;
        if (S.L) {
            try { if (!S.paused) update(dt); render(); }
            catch (e) { console.error('Scene error:', e); }
        }
        requestAnimationFrame(frame);
    }

    // ---------------------------------------------------------------- public API
    const actorOf = side => (side === 'p' ? S.actors.ally : S.actors.wild);

    const busy = fn => async (...args) => {
        S.busy++;
        try { return await fn(...args); }
        finally { S.busy--; }
    };

    window.Scene = {
        init(opts) {
            if (opts && opts.getState) getState = opts.getState;
            if (opts && opts.biome) {
                // the scene may already have been drawn (a layout change can size it before
                // the save is read): rebuild it for the saved area, don't just rename it
                if (S.L && (!S.biome || S.biome.id !== opts.biome)) setBiome(opts.biome, { keepAmbient: false });
                else S.biomeId = opts.biome;
            }
        },
        start() {
            resize();
            if (!S.L) setBiome(S.biomeId);
            if (window.ResizeObserver) new ResizeObserver(queueResize).observe(canvas);
            window.addEventListener('resize', queueResize);
            if (document.fonts && document.fonts.load) document.fonts.load('10px "Press Start 2P"');
            if (!running) { running = true; requestAnimationFrame(frame); }
        },
        resize: queueResize,
        isBusy: () => S.busy > 0,
        // the area actually on screen (the built layer), so callers can tell if it's stale
        biome: () => ({ id: S.biome ? S.biome.id : S.biomeId, name: S.biome ? S.biome.def.name : '', weather: S.biome ? S.biome.def.weather : '' }),
        setBiome(id, banner = true) { setBiome(id, { banner }); },
        randomBiome() {
            const ids = SK.BIOME_ORDER.filter(id => id !== S.biomeId);
            return ids[Math.floor(Math.random() * ids.length)];
        },
        showBanner,

        // free walking: dx -1 (left), 0 or 1 (right); dy -1 (up the path), 0 or 1 (down)
        move(dx, dy = 0) { S.moveDir = Math.sign(dx); S.moveDY = Math.sign(dy); },
        face(dir) { S.facing = dir < 0 ? -1 : 1; },
        isMoving: () => Math.hypot(S.walkV, S.walkVY) > 1,
        // distance walked by hand since the last call (art pixels)
        takeRoam() { const d = S.roamDist; S.roamDist = 0; return d; },
        // what's around the trainer while walking: tall grass underfoot, a place to use
        roamInfo() {
            const J = SK.Journey, T = S.actors.trainer;
            if (S.mode === 'inside' && S.room) return { grass: false, stop: S.busy ? null : SK.Interior.nearSpot(S.room, S.ix, S.iy, S) };
            if (!J || !S.L || S.mode !== 'explore') return { grass: false, stop: null };
            const x = T.x + T.ox, y = T.y + T.oy;
            return { grass: J.inGrass(S, x, y), stop: S.npcOn || S.busy ? null : J.nearStop(S, x, y) };
        },

        // ---- buildings: step through a door into a room, and back out again
        isInside: () => S.mode === 'inside' && !!S.room,
        roomKind: () => (S.room ? S.room.kind : null),
        enter: busy(async (kind, opts = {}) => {
            if (!SK.Interior || S.mode !== 'explore') return;
            S.moveDir = 0; S.moveDY = 0;
            const T = S.actors.trainer;
            const c = { cx: T.x, cy: T.y - S.camY - S.height(T) * 0.5 };
            await tweenCover('iris', 0, 1, 0.45, c);
            S.outside = { camX: S.camX, dy: S.dy, pdy: S.pdy, facing: S.facing, tShift: S.tShift, pSide: S.pSide };
            S.room = SK.Interior.build(kind, S.VH, opts);
            S.room.people.forEach(a => sprite(a.url));
            S.mode = 'inside';
            S.walkV = 0; S.walkVY = 0; S.camDX = 0;
            S.ix = S.room.spawn.x; S.iy = S.room.spawn.y + 12; S.facing = 1; S.stepIn = 0.32;
            S.ipx = S.ix - 18; S.ipy = S.iy + 6; S.pface = 1; S.trail = [];
            S.icam = S.room.w <= S.VW ? Math.round((S.room.w - S.VW) / 2) : clamp(S.ix - S.VW / 2, 0, S.room.w - S.VW);
            if (S.npcOn) { S.npcOn = false; S.actors.npc.hidden = true; }
            await Promise.all(S.room.people.map(a => spriteReady(a.url)));
            await tweenCover('iris', 1, 0, 0.5, { cx: S.VW / 2, cy: S.VH * 0.7 });
        }),
        leave: busy(async () => {
            if (S.mode !== 'inside') return;
            S.moveDir = 0; S.moveDY = 0;
            await tweenCover('fade', 0, 1, 0.35);
            outdoors();
            await SK.wait(80);
            await tweenCover('fade', 1, 0, 0.4);
        }),
        // a moment in the room (the healing machine running, a shop bell...)
        roomFx(name) { if (S.room && SK.Interior) SK.Interior.fx(S.room, name, S); },

        walk: busy(async sec => {
            await stepOut();
            S.moveDir = 0; S.moveDY = 0; S.facing = 1;
            S.walking = true;
            await SK.wait(sec * 1000);
            S.walking = false;
            await SK.wait(250);
        }),

        travel: busy(async id => {
            const { trainer: T, partner: P } = S.actors;
            const c = { cx: T.x, cy: T.y - S.camY - S.height(T) * 0.5 };
            if (S.npcOn) { S.npcOn = false; S.actors.npc.hidden = true; }
            S.moveDir = 0; S.moveDY = 0;
            await tweenCover('iris', 0, 1, 0.55, c);
            outdoors();
            setBiome(id);
            S.walkV = 0; S.walkVY = 0; S.facing = 1; S.tShift = 0; S.pSide = 1; S.dy = 0; S.pdy = 0; S.camY = 0; S.camSnap = true;
            S.camX = SK.Journey ? SK.Journey.startX(id) : Math.floor(Math.random() * 2000);
            await SK.wait(150);
            showBanner();
            // arrive: walk in from the left edge instead of popping into place
            const walkT = walkTo(T, -S.VW * 0.5, 0, 1.5, ease.outQuad);
            const walkP = walkTo(P, -S.VW * 0.55, 0, 1.6, ease.outQuad);
            await tweenCover('iris', 1, 0, 0.6, { cx: S.VW * 0.5, cy: c.cy });
            await Promise.all([walkT, walkP]);
        }),

        // A story character walks in from the right and stands on the path.
        // opts.mon: it is a Pokemon (bounding gait). opts.shade: drawn as a dark silhouette.
        npcEnter: busy(async (url, opts = {}) => {
            await stepOut();
            const N = S.actors.npc;
            N.url = url; N.hidden = false; N.alpha = 1;
            N.style = opts.mon ? 'hop' : 'biped';
            N.shade = opts.shade ? 1 : 0;
            S.moveDir = 0; S.moveDY = 0; S.facing = 1;   // turn to face whoever is coming
            await spriteReady(url);
            S.npcOn = true;
            await walkTo(N, S.VW * 0.35, 0, opts.mon ? 0.9 : 1.2, ease.outQuad);
            FX.emote(S, N, opts.emote || '!', 0.8);
            await SK.wait(300);
        }),
        npcLeave: busy(async () => {
            const N = S.actors.npc;
            if (!S.npcOn) return;
            await walkTo(N, 0, S.VW * 0.4, N.style === 'hop' ? 0.8 : 1.1, ease.inQuad, () => { N.hidden = true; S.npcOn = false; N.shade = 0; });
        }),
        // The silhouetted visitor steps into the light
        npcReveal: busy(async () => {
            const N = S.actors.npc;
            if (!S.npcOn) return;
            S.flash = { color: '#ffffff', a: 0.6, decay: 3 };
            await FX.add(S, { dur: 0.5, update(S, dt, e) { N.shade = 1 - seg(e.t, 0, 0.5); }, end: () => { N.shade = 0; } });
            FX.sparkle(S, N.x + N.ox, N.y - 10);
        }),
        // The visitor disappears in a sparkle (a rescued Pokemon joining you)
        npcVanish: busy(async () => {
            const N = S.actors.npc;
            if (!S.npcOn) return;
            FX.sparkle(S, N.x + N.ox, N.y - 12);
            await FX.add(S, { dur: 0.45, update(S, dt, e) { N.alpha = 1 - seg(e.t, 0, 0.45); }, end: () => { N.hidden = true; N.alpha = 1; N.shade = 0; S.npcOn = false; } });
        }),
        // A little reaction bubble: who = 'trainer' | 'partner' | 'npc'
        emote(who, text, dur) {
            const A = S.actors[who] || S.actors.trainer;
            if (A.hidden || !A.url) return;
            FX.emote(S, A, text, dur || 1);
        },

        // Encounter intro. `monPromise` resolves to the first opposing mon (or null).
        // opts.trainerUrl: an opposing trainer walks in, talks (opts.onFoeShown), then sends it out.
        // opts.aura: colour of a frenzied guardian's glow.
        startEncounter: busy(async (monPromise, opts = {}) => {
            const { wild: W, ally: A, foe: F, trainer: T } = S.actors;
            S.rustle = 1.2;
            FX.emote(S, T, '!', 0.9);
            await SK.wait(350);
            for (let i = 0; i < 3; i++) { S.flash = { color: opts.aura ? '#d8b0ff' : '#ffffff', a: 0.75, decay: 6 }; await SK.wait(150); }
            await tweenCover('bars', 0, 1, 0.5);
            outdoors();
            // someone who walked up to challenge you steps into the battle proper
            if (opts.clearNpc && S.npcOn) { S.npcOn = false; S.actors.npc.hidden = true; S.actors.npc.shade = 0; }
            const mon = await monPromise;
            if (!mon) { await tweenCover('bars', 1, 0, 0.4); return false; }
            W.url = mon.sprites && mon.sprites.front;
            W.alpha = 1; W.sink = 0; W.aura = opts.aura || null;
            A.hidden = true; A.alpha = 1; A.sink = 0;
            S.mode = 'battle';
            S.intro = true;
            S.restingBall = null;
            S.particles.length = 0;
            S.bubbles.length = 0;
            S.hp.wild = mon.hp; S.hp.ally = null;
            S.walking = false; S.walkV = 0; S.walkVY = 0; S.moveDir = 0; S.moveDY = 0;
            S.foeParty = opts.party || null;
            const allyUrl = lead() && lead().sprites && (lead().sprites.back || lead().sprites.front);
            await Promise.all([spriteReady(W.url), spriteReady(allyUrl), opts.trainerUrl ? spriteReady(opts.trainerUrl) : null]);
            layout();
            if (opts.trainerUrl) {
                // trainer battle: the opponent walks in, speaks, then throws their first ball
                W.hidden = true;
                F.url = opts.trainerUrl; F.hidden = false; F.alpha = 1;
                S.foeOn = true;
                const walkIn = walkTo(F, S.VW * 0.35, 0, 1.0, ease.outQuad);
                await tweenCover('bars', 1, 0, 0.5);
                await walkIn;
                if (opts.onFoeShown) await opts.onFoeShown();
                const walkOut = walkTo(F, 0, S.VW * 0.45, 0.9, ease.inQuad, () => { F.hidden = true; S.foeOn = false; });
                await SK.wait(200);
                W.hidden = false;
                await BF.foeRelease(S, W, { x: F.x + 14, y: F.y - 40 });
                await walkOut;
            } else {
                W.hidden = false;
                const enter = BF.enterWild(S, W);
                await tweenCover('bars', 1, 0, 0.5);
                if (opts.aura) { S.shake = 6; S.flash = { color: opts.aura, a: 0.5, decay: 2 }; }
                await enter;
            }
            if (mon.shiny) await BF.shiny(S, W);
            if (lead()) {
                A.hidden = false;
                await BF.releaseAlly(S, A);
                if (lead().shiny) await BF.shiny(S, A);
            }
            S.intro = false;
            return true;
        }),

        exitBattle: busy(async onSwitch => {
            await tweenCover('fade', 0, 1, 0.4);
            if (onSwitch) onSwitch();
            S.mode = 'explore';
            S.restingBall = null;
            S.particles.length = 0;
            S.foeOn = false;
            S.foeParty = null;
            Object.assign(S.actors.wild, { hidden: false, aura: null, urlOverride: null });
            Object.assign(S.actors.ally, { hidden: false, urlOverride: null });
            await SK.wait(120);
            await tweenCover('fade', 1, 0, 0.45);
        }),

        // side: 'player' (your lead attacks) or 'wild'. opts: { miss, eff, crit }
        attack: busy((side, type, dmg, onImpact, opts = {}) => {
            const A = side === 'player' ? S.actors.ally : S.actors.wild;
            const D = side === 'player' ? S.actors.wild : S.actors.ally;
            if (D.hidden || !D.url) { if (onImpact) onImpact(); return SK.wait(300); }
            return BF.attack(S, A, D, type, dmg, onImpact, opts);
        }),

        faint: busy(side => BF.faint(S, side === 'wild' ? S.actors.wild : S.actors.ally)),
        catchBall: busy(opts => BF.catchBall(S, S.actors.wild, opts)),
        flee: busy(() => BF.flee(S, S.actors.wild)),
        setFoeParty(list) { S.foeParty = list; },

        // Effects used by the battle engine. side: 'p' (yours) or 'f' (opponent)
        statFx(side, up) { return BF.statFx(S, actorOf(side), up); },
        healFx(side) { return FX.heal(S, actorOf(side)); },
        ailmentFx(side, kind) { return BF.ailmentFx(S, actorOf(side), kind); },
        cast: busy((side, type, targetSide) => BF.cast(S, actorOf(side), type, targetSide ? actorOf(targetSide) : null)),
        quickHit: busy((side, type, dmg, apply, crit) => BF.quickHit(S, actorOf(side), type, dmg, apply, crit)),
        residual: busy((side, kind, apply, text) => BF.residual(S, actorOf(side), kind, apply, text)),
        setHidden(side, hidden) { actorOf(side).hidden = hidden; },
        transform(side, mon) {
            const A = actorOf(side);
            A.urlOverride = mon ? (side === 'p' ? mon.sprites.back : mon.sprites.front) : null;
            if (mon) BF.ailmentFx(S, A, 'confusion');
        },

        // Opposing trainer sends out their next Pokemon
        sendNextFoe: busy(async mon => {
            const W = S.actors.wild;
            // a Pokemon still standing there (U-turn, Roar) goes back to its ball first
            if (!W.hidden && W.url) await BF.recall(S, W, { x: S.VW + 6, y: W.y - 50 });
            W.hidden = true;
            W.url = mon.sprites.front; W.alpha = 1; W.sink = 0; W.urlOverride = null;
            S.hp.wild = mon.hp;
            await spriteReady(W.url);
            W.hidden = false;
            await BF.foeRelease(S, W, { x: S.VW + 10, y: W.y - 50 });
            if (mon.shiny) await BF.shiny(S, W);
        }),

        // Your Pokemon returns to its ball (call before changing the lead)
        recallAlly: busy(async () => {
            const A = S.actors.ally;
            if (!A.hidden) await BF.recall(S, A);
        }),
        // Send out the (new) lead Pokemon
        releaseAlly: busy(async () => {
            const A = S.actors.ally;
            S.hp.ally = null;
            await spriteReady(lead() && lead().sprites && (lead().sprites.back || lead().sprites.front));
            A.hidden = false; A.alpha = 1; A.sink = 0;
            await BF.releaseAlly(S, A);
            if (lead() && lead().shiny) await BF.shiny(S, A);
        }),

        // Evolution cut-scene on the partner spot (exploration)
        evolve: busy(async (fromUrl, toUrl) => {
            const P = S.actors.partner;
            await Promise.all([spriteReady(fromUrl), spriteReady(toUrl)]);
            P.urlOverride = fromUrl;
            S.spotlight = P;
            await BF.evolve(S, P, fromUrl, toUrl);
            P.urlOverride = null;
            S.spotlight = null;
        }),

        floatText(side, text, color) {
            const D = side === 'wild' ? S.actors.wild : side === 'ally' ? S.actors.ally : S.actors.trainer;
            S.texts.push({ x: D.x + D.ox, y: S.top(D) - 6, text, life: 1.2, max: 1.2, color: color || '#ffffff', stroke: '#202020', size: 9 });
        },
        registerSprite(url, bounds) { KNOWN[url] = bounds; },
        preload: url => spriteReady(url),

        fx(name) {
            const T = S.actors.trainer, P = S.actors.partner;
            const hero = S.mode === 'battle' ? S.actors.ally : (P.url ? P : T);
            switch (name) {
                case 'heal': return FX.heal(S, hero);
                case 'levelup': return FX.levelUp(S, S.mode === 'battle' ? S.actors.ally : T);
                case 'item': {
                    if (S.mode !== 'explore') return;
                    FX.emote(S, T, '!');
                    FX.sparkle(S, T.x + (Math.random() < 0.5 ? -1 : 1) * (20 + Math.random() * 30), T.y + 2);
                    return;
                }
                case 'search': return FX.emote(S, T, '?', 1.0);
                case 'nothing': return FX.emote(S, T, '...', 1.1);
                case 'think': return FX.emote(S, P.url ? P : T, '...', 1.5);
                case 'birds': return FX.birds(S);
                case 'breeze': return FX.breeze(S);
                case 'money': {
                    FX.emote(S, T, '$');
                    FX.sparkle(S, T.x + 18, T.y, ['#ffffff', '#ffe066', '#ffc020']);
                    return;
                }
            }
        },

        _state: S
    };
})(window.SK);
