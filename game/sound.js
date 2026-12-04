// =====================================================================
// Sound: everything you hear is made on the fly with the Web Audio API,
// so there are no audio files to download.
//   - every Pokemon has its own cry, built from its species: the shape of the
//     cry is shared by its evolution line, and bigger, heavier Pokemon sound
//     lower and longer (so Charizard sounds like a grown-up Charmander)
//   - moves sound like their type (crackling fire, splashing water, buzzing
//     electricity...), hits land with a thump, Poke Balls click and wobble
//   - footsteps match the ground (grass, sand, gravel, snow, stone, mud) and
//     the grass rustles as you push through it
//   - a quiet bed of sound for each place (waves, wind, rain, crickets, birds)
//   - short original chiptune loops for exploring, night time, caves and battles
// Loaded last. Hooks into the scene's battle effects without changing them.
// =====================================================================
const Sound = (() => {
    const AC = window.AudioContext || window.webkitAudioContext;
    let ctx = null, out = null, noiseBuf = null, echoIn = null;
    const bus = {};
    const waves = {};
    const want = key => typeof settings === 'undefined' || settings[key] !== false;
    const ready = () => !!ctx && ctx.state === 'running';
    const sfxOn = () => ready() && want('sfx');

    // The browser only lets sound start after the player touches the page
    function setup() {
        if (!AC) return;
        if (ctx) { if (ctx.state === 'suspended' && !document.hidden) ctx.resume().catch(() => {}); return; }
        try { ctx = new AC(); } catch (e) { ctx = null; return; }
        const comp = ctx.createDynamicsCompressor();
        comp.threshold.value = -16; comp.knee.value = 12; comp.ratio.value = 5; comp.attack.value = 0.004; comp.release.value = 0.2;
        out = ctx.createGain();
        out.gain.value = 0.8;
        out.connect(comp);
        comp.connect(ctx.destination);
        for (const k of ['music', 'sfx', 'amb']) { bus[k] = ctx.createGain(); bus[k].gain.value = 0; bus[k].connect(out); }
        noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
        const d = noiseBuf.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
        // a soft echo for caves, ghosts and the slower tunes
        echoIn = ctx.createGain();
        const dl = ctx.createDelay(1), fb = ctx.createGain(), lp = ctx.createBiquadFilter(), wet = ctx.createGain();
        dl.delayTime.value = 0.26; fb.gain.value = 0.32; lp.type = 'lowpass'; lp.frequency.value = 2200; wet.gain.value = 0.45;
        echoIn.connect(dl); dl.connect(lp); lp.connect(fb); fb.connect(dl); lp.connect(wet); wet.connect(out);
        setInterval(schedule, 40);
        requestAnimationFrame(frame);
        if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    }
    for (const ev of ['pointerdown', 'keydown', 'touchstart']) window.addEventListener(ev, setup, { passive: true, capture: true });
    document.addEventListener('visibilitychange', () => {
        if (!ctx) return;
        if (document.hidden) ctx.suspend().catch(() => {}); else ctx.resume().catch(() => {});
    });

    // ------------------------------------------------------------ building blocks
    function pulse(duty) {
        if (waves[duty]) return waves[duty];
        const n = 48, re = new Float32Array(n), im = new Float32Array(n);
        for (let k = 1; k < n; k++) {
            re[k] = Math.sin(2 * Math.PI * k * duty) / (k * Math.PI);
            im[k] = (1 - Math.cos(2 * Math.PI * k * duty)) / (k * Math.PI);
        }
        return (waves[duty] = ctx.createPeriodicWave(re, im));
    }
    const SOFT = { sine: 1.7, triangle: 1.5 };
    // A shaped volume envelope on a new gain node
    function envelope(t, dur, o) {
        const g = ctx.createGain();
        const v = Math.max(0.0002, o.vol == null ? 0.2 : o.vol);
        const atk = Math.min(dur * 0.5, o.atk == null ? 0.005 : o.atk);
        const rel = Math.min(dur - atk, o.rel == null ? Math.min(0.08, dur * 0.5) : o.rel);
        const sus = o.sus == null ? 1 : o.sus;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(v, t + atk);
        const tR = t + dur - rel;
        if (sus !== 1) g.gain.linearRampToValueAtTime(v * sus, Math.min(tR, t + atk + (o.dec || 0.06)));
        g.gain.setValueAtTime(v * sus, tR);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        return g;
    }
    function lfo(rate, depth, target, t, end) {
        const l = ctx.createOscillator(), lg = ctx.createGain();
        l.frequency.value = rate; lg.gain.value = depth;
        l.connect(lg); lg.connect(target);
        l.start(t); l.stop(end);
    }
    function route(node, o, t) {
        node.connect(o.dest || bus[o.bus || 'sfx']);
        if (o.echo && echoIn) { const e = ctx.createGain(); e.gain.value = o.echo; node.connect(e); e.connect(echoIn); }
    }
    // A single tone. o: { type (wave name or pulse duty), f, to | path: [[fraction, multiplier]],
    //   at (from now) | t (absolute), dur, vol, atk, dec, sus, rel, vib: [rate, depth], trem: [rate, depth], echo, bus, dest }
    function tone(o) {
        const t = o.t != null ? o.t : ctx.currentTime + (o.at || 0), dur = Math.max(0.02, o.dur || 0.1);
        const osc = ctx.createOscillator();
        if (typeof o.type === 'number') osc.setPeriodicWave(pulse(o.type)); else osc.type = o.type || 'square';
        osc.frequency.setValueAtTime(o.f, t);
        if (o.path) for (const [k, m] of o.path) osc.frequency.linearRampToValueAtTime(Math.max(20, o.f * m), t + dur * k);
        else if (o.to) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.to), t + dur);
        const g = envelope(t, dur, { ...o, vol: (o.vol == null ? 0.2 : o.vol) * (SOFT[o.type] || 1) });
        let src = osc;
        if (o.vib) lfo(o.vib[0], o.f * o.vib[1], osc.frequency, t, t + dur + 0.05);
        if (o.trem) {
            const tg = ctx.createGain();
            tg.gain.value = 1 - o.trem[1] / 2;
            lfo(o.trem[0], o.trem[1] / 2, tg.gain, t, t + dur + 0.05);
            osc.connect(tg); src = tg;
        }
        src.connect(g);
        route(g, o, t);
        osc.start(t); osc.stop(t + dur + 0.05);
    }
    // Filtered noise. o: { type: 'bandpass'|'lowpass'|'highpass', f, to, q, at | t, dur, vol, atk, rel, trem, echo, bus, dest }
    function hiss(o) {
        const t = o.t != null ? o.t : ctx.currentTime + (o.at || 0), dur = Math.max(0.02, o.dur || 0.1);
        const src = ctx.createBufferSource();
        src.buffer = noiseBuf; src.loop = true;
        const f = ctx.createBiquadFilter();
        f.type = o.type || 'bandpass';
        f.frequency.setValueAtTime(o.f || 1000, t);
        if (o.to) f.frequency.exponentialRampToValueAtTime(Math.max(20, o.to), t + dur);
        f.Q.value = o.q == null ? 1 : o.q;
        const g = envelope(t, dur, o);
        src.connect(f);
        let n = f;
        if (o.trem) {
            const tg = ctx.createGain();
            tg.gain.value = 1 - o.trem[1] / 2;
            lfo(o.trem[0], o.trem[1] / 2, tg.gain, t, t + dur + 0.05);
            f.connect(tg); n = tg;
        }
        n.connect(g);
        route(g, o, t);
        src.start(t, Math.random() * 1.5); src.stop(t + dur + 0.05);
    }
    const rand = (a, b) => a + Math.random() * (b - a);

    // ------------------------------------------------------------ Pokemon cries
    let pre = null;
    const dex = () => (window.PokeData && window.PokeData.species) || {};
    function lineOf(id) {
        if (!pre) {
            pre = {};
            const sp = dex();
            for (const k in sp) for (const e of sp[k].evo || []) if (!pre[e.to]) pre[e.to] = +k;
        }
        let root = id, stage = 0;
        while (pre[root] && stage < 3) { root = pre[root]; stage++; }
        return { root, stage };
    }
    function seeded(seed) {
        let s = seed >>> 0;
        return () => {
            s = (s + 0x6D2B79F5) >>> 0;
            let t = s;
            t = Math.imul(t ^ (t >>> 15), t | 1);
            t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
    }
    const SHAPES = [[1, 1.25, 0.9], [1.3, 1.05, 0.7], [0.8, 1.15, 1.35], [1, 1.4, 1.1, 0.75], [1.2, 0.9, 1.15, 0.8], [1, 1.02, 0.6], [0.7, 1.2, 1.2, 0.9]];
    const voices = {};
    function voice(id) {
        if (voices[id]) return voices[id];
        const sp = dex()[id];
        if (!sp) return null;
        const { root, stage } = lineOf(id);
        const r = seeded(root * 7919 + 17);
        const has = t => sp.types.includes(t);
        const kg = (sp.w || 100) / 10;
        const syl = [];
        const n = 1 + Math.floor(r() * 3);
        for (let i = 0; i < n; i++) syl.push({ d: 0.09 + r() * 0.17, p: 0.85 + r() * 0.35, shape: SHAPES[Math.floor(r() * SHAPES.length)], gap: 0.02 + r() * 0.06 });
        syl[n - 1].d *= 1.35;
        let wave = [0.25, 0.5, 'sawtooth', 'triangle', 0.125][Math.floor(r() * 5)];
        let vib = [5 + r() * 6, 0.012 + r() * 0.025], trem = null, grit = 0, echo = 0;
        const sub = r() < 0.5 ? 0.5 : 0.75;
        if (has('electric')) { vib = [36 + r() * 20, 0.045]; wave = 0.25; }
        if (has('water')) vib = [8 + r() * 5, 0.04];
        if (has('ice')) { wave = 'triangle'; vib = [10, 0.02]; }
        if (has('psychic') || has('ghost') || has('fairy')) { wave = r() < 0.5 ? 'sine' : 'triangle'; vib = [4 + r() * 3, 0.05]; echo = has('ghost') || has('psychic') ? 0.35 : 0; }
        if (has('bug')) trem = [24 + r() * 10, 0.7];
        if (has('poison') && !trem) trem = [11 + r() * 6, 0.5];
        if (has('rock') || has('ground') || has('steel')) grit = 0.5;
        if (has('fire') || has('dragon') || has('dark')) { grit = Math.max(grit, 0.32); if (r() < 0.6) wave = 'sawtooth'; }
        // size sets the pitch and length: heavier Pokemon sound lower and longer
        const f0 = 1150 / (1 + 0.62 * Math.log2(1 + kg / 3));
        const stretch = 1 + stage * 0.16 + Math.min(0.45, kg / 500);
        return (voices[id] = { f0, syl, wave, vib, trem, grit, sub, stretch, echo });
    }
    // o: { at, pitch, slow, vol }
    function cry(id, o = {}) {
        if (!sfxOn() || !id) return;
        const v = voice(+id);
        if (!v) return;
        let at = o.at || 0;
        const pitch = o.pitch || 1, slow = (o.slow || 1) * v.stretch, vol = o.vol == null ? 0.13 : o.vol;
        for (const s of v.syl) {
            const dur = s.d * slow, f = v.f0 * s.p * pitch * s.shape[0];
            const path = s.shape.slice(1).map((m, i, a) => [(i + 1) / a.length, m / s.shape[0]]);
            tone({ type: v.wave, f, path, at, dur, vol, atk: 0.012, rel: dur * 0.35, vib: v.vib, trem: v.trem, echo: v.echo });
            tone({ type: 'triangle', f: f * v.sub, path, at, dur, vol: vol * 0.4, atk: 0.012, rel: dur * 0.35 });
            if (v.grit) hiss({ type: 'bandpass', f: Math.min(6000, f * 2.2), q: 1.2, at, dur, vol: vol * v.grit * 1.3, atk: 0.01, rel: dur * 0.4 });
            at += dur + s.gap * slow;
        }
    }
    const idOf = url => { const m = /\/(\d+)\.png/.exec(url || ''); return m ? +m[1] : 0; };

    // ------------------------------------------------------------ moves and hits
    const MOVE = {
        normal: () => hiss({ type: 'bandpass', f: 800, to: 2600, q: 0.8, dur: 0.22, vol: 0.12, atk: 0.06 }),
        fighting: () => hiss({ type: 'bandpass', f: 500, to: 1900, q: 1, dur: 0.18, vol: 0.15, atk: 0.05 }),
        fire: () => {
            hiss({ type: 'lowpass', f: 300, to: 3600, q: 1, dur: 0.55, vol: 0.2, atk: 0.06, rel: 0.2 });
            for (let i = 0; i < 9; i++) hiss({ type: 'highpass', f: 3000, at: rand(0.05, 0.5), dur: 0.02, vol: 0.09 });
        },
        water: () => {
            hiss({ type: 'bandpass', f: 700, to: 1700, q: 1.4, dur: 0.45, vol: 0.14, atk: 0.05 });
            for (let i = 0; i < 7; i++) { const f = rand(500, 1400); tone({ type: 'sine', f, to: f * 1.8, at: 0.04 + i * 0.055, dur: 0.05, vol: 0.09 }); }
        },
        grass: () => { for (let i = 0; i < 3; i++) hiss({ type: 'bandpass', f: 2800 + i * 500, to: 5200, q: 2, at: i * 0.1, dur: 0.12, vol: 0.12 }); },
        electric: () => {
            tone({ type: 'sawtooth', f: 110, path: [[0.3, 1.6], [0.5, 0.9], [0.8, 1.4], [1, 1]], dur: 0.45, vol: 0.08, trem: [44, 0.8] });
            hiss({ type: 'highpass', f: 2500, dur: 0.45, vol: 0.07, trem: [31, 0.9] });
            tone({ type: 0.25, f: 2400, to: 180, at: 0.26, dur: 0.18, vol: 0.07 });
        },
        ice: () => {
            [2093, 2637, 3136, 2794, 3520].forEach((f, i) => tone({ type: 'triangle', f, at: i * 0.06, dur: 0.26, vol: 0.05, rel: 0.22 }));
            hiss({ type: 'highpass', f: 6000, dur: 0.4, vol: 0.05, atk: 0.1 });
        },
        poison: () => { for (let i = 0; i < 6; i++) { const f = rand(170, 360); tone({ type: 'sine', f, to: f * 1.6, at: i * 0.07, dur: 0.07, vol: 0.12 }); } },
        ground: () => {
            hiss({ type: 'lowpass', f: 170, q: 0.7, dur: 0.6, vol: 0.32, atk: 0.06, rel: 0.3 });
            tone({ type: 'sine', f: 62, to: 40, dur: 0.6, vol: 0.18, rel: 0.3 });
        },
        flying: () => hiss({ type: 'bandpass', f: 450, to: 2300, q: 1.2, dur: 0.42, vol: 0.15, atk: 0.12, rel: 0.2 }),
        psychic: () => {
            tone({ type: 'sine', f: 440, to: 1320, dur: 0.6, vol: 0.08, vib: [12, 0.08], echo: 0.5, atk: 0.08 });
            tone({ type: 'sine', f: 660, to: 990, dur: 0.6, vol: 0.05, vib: [7, 0.06], atk: 0.08 });
        },
        bug: () => tone({ type: 0.25, f: 190, to: 250, dur: 0.42, vol: 0.07, trem: [32, 0.9], atk: 0.04 }),
        rock: () => { for (let i = 0; i < 4; i++) hiss({ type: 'lowpass', f: rand(450, 800), q: 1, at: i * 0.09 + rand(0, 0.03), dur: 0.08, vol: 0.24 }); },
        ghost: () => tone({ type: 'sine', f: 760, to: 300, dur: 0.7, vol: 0.08, vib: [6, 0.06], echo: 0.6, atk: 0.12, rel: 0.3 }),
        dragon: () => {
            tone({ type: 'sawtooth', f: 96, to: 62, dur: 0.6, vol: 0.11, vib: [9, 0.05], atk: 0.05 });
            hiss({ type: 'lowpass', f: 900, to: 380, dur: 0.6, vol: 0.15, atk: 0.05 });
        },
        dark: () => {
            hiss({ type: 'bandpass', f: 400, to: 1300, q: 1, dur: 0.25, vol: 0.14, atk: 0.06 });
            tone({ type: 'sawtooth', f: 80, to: 55, at: 0.1, dur: 0.25, vol: 0.07 });
        },
        steel: () => { [1000, 1410, 2290, 3100].forEach((f, i) => tone({ type: 'sine', f, dur: 0.6, vol: 0.045 / (1 + i * 0.4), atk: 0.002, rel: 0.55 })); },
        fairy: () => { [1568, 1976, 2349, 3136, 3951].forEach((f, i) => tone({ type: 'sine', f, at: i * 0.05, dur: 0.22, vol: 0.045, rel: 0.18 })); }
    };
    // a little of the move's type in the hit itself
    const HIT = {
        fire: () => { for (let i = 0; i < 5; i++) hiss({ type: 'highpass', f: 2600, at: rand(0, 0.2), dur: 0.02, vol: 0.08 }); },
        water: () => hiss({ type: 'bandpass', f: 1200, to: 500, q: 1, dur: 0.25, vol: 0.13 }),
        electric: () => tone({ type: 'sawtooth', f: 900, to: 120, dur: 0.16, vol: 0.06, trem: [50, 0.9] }),
        ice: () => { tone({ type: 'triangle', f: 3200, dur: 0.2, vol: 0.05, rel: 0.18 }); hiss({ type: 'highpass', f: 4500, dur: 0.1, vol: 0.08 }); },
        grass: () => hiss({ type: 'bandpass', f: 3800, q: 2, dur: 0.12, vol: 0.09 }),
        steel: () => tone({ type: 'sine', f: 1900, dur: 0.3, vol: 0.05, rel: 0.28 }),
        ghost: () => tone({ type: 'sine', f: 500, to: 250, dur: 0.3, vol: 0.05, echo: 0.5 })
    };
    function launch(type) { if (sfxOn()) (MOVE[type] || MOVE.normal)(); }
    function impact(type, o = {}) {
        if (!sfxOn()) return;
        if (o.miss) { hiss({ type: 'bandpass', f: 1800, to: 700, q: 1, dur: 0.18, vol: 0.08 }); return; }
        if (o.eff === 0) { tone({ type: 'triangle', f: 220, to: 180, dur: 0.12, vol: 0.07 }); return; }
        const k = o.eff > 1 ? 1.35 : o.eff > 0 && o.eff < 1 ? 0.6 : 1;
        tone({ type: 'sine', f: k < 1 ? 140 : 175, to: 45, dur: 0.18, vol: 0.3 * k, atk: 0.002 });
        hiss({ type: 'lowpass', f: k > 1 ? 3200 : k < 1 ? 900 : 1900, q: 0.7, dur: 0.12, vol: 0.22 * k, atk: 0.002 });
        if (k > 1) hiss({ type: 'bandpass', f: 2500, q: 2, at: 0.05, dur: 0.1, vol: 0.12 });
        if (o.crit) tone({ type: 0.5, f: 1800, to: 900, dur: 0.08, vol: 0.06 });
        if (HIT[type]) HIT[type]();
    }
    const AIL = {
        psn: () => MOVE.poison(), tox: () => MOVE.poison(),
        brn: () => { for (let i = 0; i < 8; i++) hiss({ type: 'highpass', f: 3000, at: rand(0, 0.4), dur: 0.025, vol: 0.08 }); hiss({ type: 'lowpass', f: 600, dur: 0.4, vol: 0.08 }); },
        par: () => HIT.electric(),
        slp: () => { [523, 440, 349].forEach((f, i) => tone({ type: 'triangle', f, at: i * 0.18, dur: 0.22, vol: 0.06 })); },
        frz: () => MOVE.ice(),
        confusion: () => tone({ type: 'sine', f: 500, path: [[0.25, 1.5], [0.5, 0.8], [0.75, 1.4], [1, 0.9]], dur: 0.5, vol: 0.07 }),
        attract: () => [880, 1109].forEach((f, i) => tone({ type: 'sine', f, at: i * 0.12, dur: 0.15, vol: 0.06 }))
    };
    function stat(up) {
        if (!sfxOn()) return;
        const notes = up ? [523, 659, 784, 1047] : [784, 622, 523, 392];
        notes.forEach((f, i) => tone({ type: 0.25, f, at: i * 0.07, dur: 0.09, vol: 0.06 }));
    }

    // ------------------------------------------------------------ Poke Balls and small things
    const ball = {
        throwIt: (at = 0) => hiss({ type: 'bandpass', f: 600, to: 2400, q: 1.5, at, dur: 0.3, vol: 0.1, atk: 0.08 }),
        pop: (at = 0) => { hiss({ type: 'highpass', f: 1200, at, dur: 0.12, vol: 0.13 }); tone({ type: 0.5, f: 600, to: 1600, at, dur: 0.1, vol: 0.06 }); },
        absorb: at => tone({ type: 'sine', f: 400, to: 2000, at, dur: 0.45, vol: 0.08, vib: [30, 0.04] }),
        click: (at, f = 1400, v = 1) => { tone({ type: 0.5, f, at, dur: 0.03, vol: 0.07 * v }); tone({ type: 'sine', f: 180, at, dur: 0.05, vol: 0.1 * v }); },
        recall: (at = 0) => tone({ type: 'sine', f: 1400, to: 300, at, dur: 0.35, vol: 0.08, vib: [25, 0.05] })
    };
    function catchSeq(o) {
        if (!sfxOn()) return;
        ball.throwIt(0);
        ball.pop(0.7); ball.absorb(0.75);
        ball.click(1.63, 1300); ball.click(1.78, 1150, 0.6); ball.click(1.9, 1050, 0.35);
        let t = 1.9;
        for (let i = 0; i < o.shakes; i++) { ball.click(t + 0.42, 900); ball.click(t + 0.62, 760); t += 0.95; }
        t += 0.45;
        if (o.caught) { ball.click(t, 1800); jingle('caught', t + 0.3); }
        else { ball.pop(t); hiss({ type: 'bandpass', f: 2000, to: 600, at: t, dur: 0.3, vol: 0.1 }); }
    }
    function sparkle(at = 0, n = 5) {
        for (let i = 0; i < n; i++) tone({ type: 'sine', f: [2637, 3136, 3951, 3520, 4186][i % 5], at: at + i * 0.07, dur: 0.18, vol: 0.05, rel: 0.15 });
    }
    function ui(kind) {
        if (!sfxOn()) return;
        if (kind === 'click') tone({ type: 0.5, f: 1320, dur: 0.035, vol: 0.035 });
        else if (kind === 'line') tone({ type: 0.25, f: 990, dur: 0.03, vol: 0.025 });
        else if (kind === 'alert') { tone({ type: 0.25, f: 1568, dur: 0.06, vol: 0.06 }); tone({ type: 0.25, f: 2093, at: 0.07, dur: 0.09, vol: 0.06 }); }
        else if (kind === 'question') tone({ type: 0.25, f: 880, to: 1320, dur: 0.12, vol: 0.05 });
        else if (kind === 'coin') { tone({ type: 0.5, f: 1976, dur: 0.06, vol: 0.05 }); tone({ type: 0.5, f: 2637, at: 0.06, dur: 0.18, vol: 0.05 }); }
        else if (kind === 'flee') { for (let i = 0; i < 4; i++) hiss({ type: 'bandpass', f: 1600, q: 1, at: i * 0.07, dur: 0.05, vol: 0.06 }); hiss({ type: 'bandpass', f: 900, to: 2400, at: 0.25, dur: 0.25, vol: 0.08 }); }
        else if (kind === 'encounter') {
            [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => tone({ type: 0.25, f, at: i * 0.055, dur: 0.07, vol: 0.06 }));
            hiss({ type: 'bandpass', f: 3000, q: 0.8, dur: 0.6, vol: 0.06, trem: [20, 0.8] });
        }
    }

    // ------------------------------------------------------------ footsteps, grass and places
    const GROUND = { meadow: 'grass', forest: 'grass', night: 'grass', coast: 'sand', canyon: 'gravel', snow: 'snow', cave: 'stone', marsh: 'mud', hollow: 'grass' };
    const GRASSY = ['meadow', 'forest', 'night', 'marsh', 'hollow'];
    function footstep(kind, alt) {
        const p = alt ? 1.08 : 0.94;
        switch (kind) {
            case 'grass':
                hiss({ type: 'bandpass', f: 1700 * p, q: 0.8, dur: 0.07, vol: 0.06 });
                tone({ type: 'sine', f: 95 * p, to: 60, dur: 0.06, vol: 0.05 });
                break;
            case 'sand':
                hiss({ type: 'highpass', f: 2200 * p, dur: 0.1, vol: 0.045, atk: 0.015 });
                hiss({ type: 'bandpass', f: 700 * p, q: 1, dur: 0.06, vol: 0.045 });
                break;
            case 'gravel':
                for (let i = 0; i < 3; i++) hiss({ type: 'bandpass', f: rand(1400, 3000) * p, q: 3, at: i * 0.016, dur: 0.03, vol: 0.06 });
                tone({ type: 'sine', f: 100 * p, to: 60, dur: 0.05, vol: 0.05 });
                break;
            case 'snow':
                hiss({ type: 'bandpass', f: 2600 * p, q: 2.5, dur: 0.12, vol: 0.055, atk: 0.03 });
                hiss({ type: 'lowpass', f: 500, dur: 0.08, vol: 0.06 });
                break;
            case 'stone':
                tone({ type: 'triangle', f: 320 * p, to: 200, dur: 0.04, vol: 0.05, echo: 0.6 });
                hiss({ type: 'bandpass', f: 1200 * p, q: 2, dur: 0.03, vol: 0.05, echo: 0.5 });
                break;
            case 'mud':
                hiss({ type: 'lowpass', f: 700 * p, to: 280, q: 2, dur: 0.11, vol: 0.11 });
                tone({ type: 'sine', f: 240 * p, to: 120, dur: 0.08, vol: 0.04 });
                break;
        }
    }
    function rustle(vol = 0.07, dur = 0.45) {
        if (!sfxOn()) return;
        hiss({ type: 'bandpass', f: rand(2800, 3600), q: 0.9, dur, vol, atk: 0.05, trem: [rand(16, 26), 0.8] });
        hiss({ type: 'highpass', f: 5000, dur: dur * 0.8, vol: vol * 0.45, trem: [23, 0.9] });
    }
    // Long, quiet beds of sound: waves, wind, rain
    function bed(kind) {
        const t = ctx.currentTime;
        const src = ctx.createBufferSource();
        src.buffer = noiseBuf; src.loop = true;
        const f = ctx.createBiquadFilter(), g = ctx.createGain(), fade = ctx.createGain();
        const stops = [src];
        const mod = (rate, depth, target) => { const l = ctx.createOscillator(), lg = ctx.createGain(); l.frequency.value = rate; lg.gain.value = depth; l.connect(lg); lg.connect(target); l.start(t); stops.push(l); };
        if (kind === 'waves') { f.type = 'lowpass'; f.frequency.value = 520; g.gain.value = 0.16; mod(0.11, 0.13, g.gain); mod(0.07, 180, f.frequency); }
        else if (kind === 'wind') { f.type = 'bandpass'; f.frequency.value = 650; f.Q.value = 0.9; g.gain.value = 0.11; mod(0.09, 260, f.frequency); mod(0.13, 0.07, g.gain); }
        else if (kind === 'rain') { f.type = 'highpass'; f.frequency.value = 1800; g.gain.value = 0.07; mod(0.2, 0.012, g.gain); }
        else if (kind === 'cave') { f.type = 'lowpass'; f.frequency.value = 140; g.gain.value = 0.12; mod(0.05, 0.05, g.gain); }
        fade.gain.setValueAtTime(0, t);
        fade.gain.linearRampToValueAtTime(1, t + 2);
        src.connect(f); f.connect(g); g.connect(fade); fade.connect(bus.amb);
        src.start(t);
        return {
            kind,
            stop() {
                const n = ctx.currentTime;
                fade.gain.cancelScheduledValues(n);
                fade.gain.setValueAtTime(fade.gain.value, n);
                fade.gain.linearRampToValueAtTime(0, n + 1.5);
                for (const s of stops) s.stop(n + 1.6);
            }
        };
    }
    const BEDS = { coast: 'waves', snow: 'wind', canyon: 'wind', marsh: 'rain', cave: 'cave', hollow: 'wind' };
    // a far-off howl in Shadow Hollow (rises, wavers, falls away)
    function howl(at) { const f = rand(330, 420); tone({ type: 'sine', f, path: [[0.35, 1.5], [0.75, 1.42], [1, 0.9]], at, dur: 1.4, vol: 0.026, vib: [5, 0.012], atk: 0.25, rel: 0.5, echo: 0.8, bus: 'amb' }); }
    function cricket(at) { for (let i = 0; i < 3; i++) tone({ type: 'sine', f: 4300, at: at + i * 0.06, dur: 0.04, vol: 0.02, trem: [60, 0.9], bus: 'amb' }); }
    function bird(at) {
        const base = rand(2200, 3400);
        const n = 2 + Math.floor(Math.random() * 3);
        for (let i = 0; i < n; i++) tone({ type: 'sine', f: base * rand(0.9, 1.15), to: base * rand(1.2, 1.6), at: at + i * rand(0.09, 0.14), dur: 0.07, vol: 0.028, bus: 'amb' });
    }
    function drip(at) { const f = rand(1100, 1900); tone({ type: 'sine', f, to: f * 1.7, at, dur: 0.06, vol: 0.05, echo: 0.8, bus: 'amb' }); }

    // ------------------------------------------------------------ music
    // Original tunes. Each bar is 8 steps (eighth notes): a note, '-' to hold it, '.' for rest.
    // chords: one per bar ("F:G" splits a bar). bass/arp/drums are patterns repeated every bar.
    const TRACKS = {
        field: {
            bpm: 116, lead: { type: 0.25, vol: 0.075, vib: [5.5, 0.006] }, arpVol: 0.022, bassVol: 0.11, drumVol: 0.5,
            chords: 'C G Am F C Em F:G C F G Em Am Dm G Em:Am Dm:G',
            mel: `E5 - - G5 E5 - C5 - | D5 - - B4 G4 - - - | A4 - C5 - E5 - A5 - | G5 - F5 E5 F5 - - - |
                  E5 - - G5 C6 - B5 A5 | G5 - - E5 B4 - - - | A4 - C5 - B4 - D5 - | C5 - - - . . . . |
                  A5 - - G5 F5 - A5 - | G5 - - D5 B4 - D5 - | G5 - - E5 B4 - G5 - | A5 - - - E5 - - - |
                  F5 - E5 - D5 - A4 - | B4 - C5 - D5 - G5 - | E5 - - G5 A5 - C6 - | B5 - A5 - G5 - - - |`,
            bass: 'r . 5 . o . 5 .', arp: '1 3 5 3 8 5 3 5', drums: 'k . h . s . h h'
        },
        night: {
            bpm: 80, lead: { type: 'triangle', vol: 0.09, vib: [5, 0.008] }, echo: 0.3, arpVol: 0.016, bassVol: 0.1, drumVol: 0.25,
            chords: 'Am F C G Am F Dm:E Am',
            mel: `E5 - - - C5 - D5 E5 | F5 - - - E5 - C5 - | G5 - - - E5 - - C5 | D5 - - - B4 - - - |
                  C5 - - D5 E5 - A5 - | G5 - F5 - E5 - C5 - | D5 - F5 - E5 - G#5 - | A5 - - - - - . . |`,
            bass: 'r - - - 5 - - -', arp: '1 5 8 5 3 5 8 5', drums: 'h . . . h . . .'
        },
        cave: {
            bpm: 88, lead: { type: 'triangle', vol: 0.085, vib: [4.5, 0.01] }, echo: 0.45, arpVol: 0.018, bassVol: 0.1, drumVol: 0.3,
            chords: 'Dm Dm Bb A Dm Gm Bb:A Dm',
            mel: `D5 - . A4 . . F5 - | E5 - . D5 . . A4 - | F5 - . D5 . . Bb4 - | C#5 - - - E5 - - - |
                  D5 - . F5 . . A5 - | G5 - . F5 . . D5 - | F5 - E5 - D5 - C#5 - | D5 - - - . . . . |`,
            bass: 'r - - - - - - -', arp: '1 . 5 . 8 . 5 .', drums: 'k . . . . . h .'
        },
        trek: {
            bpm: 104, lead: { type: 0.5, vol: 0.06, vib: [5, 0.006] }, arpVol: 0.02, bassVol: 0.11, drumVol: 0.45,
            chords: 'G F C G Em C D G',
            mel: `D5 - G5 - - A5 B5 - | A5 - F5 - - E5 D5 - | E5 - G5 - C6 - B5 A5 | B5 - - - G5 - . . |
                  B4 - E5 - G5 - F#5 E5 | E5 - C5 - - D5 E5 - | F#5 - A5 - D6 - C6 A5 | G5 - - - . . . . |`,
            bass: 'r . r 5 r . 5 .', arp: '1 5 3 5 1 5 3 5', drums: 'k . h k s . h .'
        },
        wild: {
            bpm: 150, lead: { type: 0.25, vol: 0.07, vib: [6, 0.005] }, arpVol: 0.02, bassVol: 0.12, drumVol: 0.6,
            chords: 'Em Em C D Em Em C B',
            mel: `E5 . E5 G5 . E5 B5 . | A5 G5 F#5 . E5 . D5 . | E5 . E5 G5 . C6 B5 . | A5 . F#5 . D5 . F#5 . |
                  G5 . G5 B5 . G5 E6 . | D6 C6 B5 . A5 . G5 . | C6 . B5 . A5 . G5 . | F#5 - - . D#5 - B4 . |`,
            bass: 'r r o r r r o r', arp: '1 5 8 5 1 5 8 5 1 5 8 5 1 5 8 5', drums: 'k h s h k k s h'
        },
        trainer: {
            bpm: 162, lead: { type: 0.5, vol: 0.06, vib: [6, 0.005] }, arpVol: 0.02, bassVol: 0.12, drumVol: 0.6,
            chords: 'Am G F E Am G F E',
            mel: `A5 . C6 . A5 . E5 . | G5 . B5 . G5 . D5 . | F5 . A5 . C6 . A5 . | G#5 - - . B5 - E5 . |
                  A5 . E6 . D6 . C6 . | B5 . D6 . B5 . G5 . | A5 . F5 . A5 . C6 . | B5 - G#5 - E5 - . . |`,
            bass: 'r o r o r o r o', arp: '1 3 5 8 5 3 1 3 1 3 5 8 5 3 1 3', drums: 'k h s h k h s s'
        },
        boss: {
            bpm: 138, lead: { type: 'sawtooth', vol: 0.045, vib: [6, 0.006] }, arpVol: 0.022, bassVol: 0.13, drumVol: 0.65,
            chords: 'Cm Cm Ab Bb Cm Cm Ab:Bb G',
            mel: `C5 - - Eb5 G5 - - C6 | Bb5 - Ab5 - G5 - Eb5 - | Ab5 - - C6 Eb6 - D6 C6 | D6 - - - Bb5 - - - |
                  G5 - Ab5 G5 F5 - Eb5 - | F5 - Eb5 D5 C5 - - G4 | Ab4 - C5 - Bb4 - D5 - | B4 - - - D5 - G5 - |`,
            bass: 'r r r r r r o r', arp: '1 5 8 5 1 5 8 5 1 5 8 5 1 5 8 5', drums: 'k h s h k k s h'
        }
    };
    // Shadow Hollow: slow and uneasy
    TRACKS.hollow = {
        bpm: 74, lead: { type: 'triangle', vol: 0.085, vib: [4, 0.012] }, echo: 0.5, arpVol: 0.016, bassVol: 0.1, drumVol: 0.22,
        chords: 'Em Em C B Em Em Am B',
        mel: `B4 - - . G5 - F#5 - | E5 - - - . . B4 - | C5 - E5 - G5 - F#5 E5 | D#5 - - - . . . . |
              E5 - - . B5 - A5 - | G5 - F#5 - E5 - . . | A5 - G5 - F#5 - E5 - | D#5 - - - B4 - - - |`,
        bass: 'r - - - - - 5 -', arp: '1 . 5 . 8 . 5 .', drums: 'k . . . . . h .'
    };
    // battles against Team Rocket: fast, sneaky and a little cocky
    TRACKS.rocket = {
        bpm: 168, lead: { type: 0.25, vol: 0.06, vib: [6, 0.004] }, arpVol: 0.02, bassVol: 0.13, drumVol: 0.62,
        chords: 'Dm Dm Bb C Dm Dm Gm A',
        mel: `D5 . D5 F5 . D5 A5 . | G#5 . A5 . F5 . D5 . | Bb4 . D5 F5 . Bb5 . A5 | G5 - E5 - C5 - E5 . |
              D5 . F5 . A5 . D6 . | C#6 . D6 . A5 . F5 . | G5 . Bb5 . D6 . Bb5 . | A5 - - . C#6 - E6 . |`,
        bass: 'r r o r r o r r', arp: '1 5 8 5 1 5 8 5 1 5 8 5 1 5 8 5', drums: 'k h s h k k s s'
    };
    TRACKS.title = { ...TRACKS.field, bpm: 100, drums: null, drumVol: 0 };
    // one-off jingles: { bpm, mel, chords, bassVol, bus, lead }
    const JINGLES = {
        victory: { bpm: 140, bus: 'music', lead: { type: 0.25, vol: 0.08 }, bassVol: 0.12, chords: 'C C F:G C',
            mel: 'C5 E5 G5 C6 - - . . | A5 - B5 - C6 - D6 - | E6 - - - D6 - C6 - | C6 - - - - - . . |', bass: 'r . 5 . r . 5 .' },
        lost: { bpm: 90, bus: 'music', lead: { type: 'triangle', vol: 0.09 }, bassVol: 0.1, chords: 'Am F:E Am',
            mel: 'E5 - D5 - C5 - B4 - | A4 - - - G#4 - - - | A4 - - - . . . . |', bass: 'r - - - r - - -' },
        caught: { bpm: 220, bus: 'sfx', lead: { type: 0.25, vol: 0.07 }, chords: 'C C',
            mel: 'G5 C6 E6 G6 - - E6 G6 | C7 - - - . . . . |' },
        levelup: { bpm: 260, bus: 'sfx', lead: { type: 0.25, vol: 0.06 }, chords: 'C',
            mel: 'C6 E6 G6 C7 - - . . |' },
        heal: { bpm: 170, bus: 'sfx', lead: { type: 'triangle', vol: 0.08 }, chords: 'C C',
            mel: 'C5 E5 G5 C6 - . G5 C6 | - - - - . . . . |' },
        item: { bpm: 240, bus: 'sfx', lead: { type: 0.5, vol: 0.05 }, chords: 'G',
            mel: 'G5 B5 D6 G6 - - . . |' },
        evolve: { bpm: 180, bus: 'sfx', lead: { type: 0.25, vol: 0.07 }, chords: 'C C',
            mel: 'C5 E5 G5 C6 E6 G6 C7 - | - - - - . . . . |' }
    };

    const NOTE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
    const acc = s => (s === '#' ? 1 : s === 'b' ? -1 : 0);
    function midi(n) { const m = /^([A-G])([#b]?)(-?\d)$/.exec(n); return m ? 12 * (+m[3] + 1) + NOTE[m[1]] + acc(m[2]) : null; }
    const hz = m => 440 * Math.pow(2, (m - 69) / 12);
    const QUAL = { '': [0, 4, 7], m: [0, 3, 7], 7: [0, 4, 7, 10], m7: [0, 3, 7, 10], dim: [0, 3, 6], sus: [0, 5, 7] };
    function chordOf(sym) { const m = /^([A-G])([#b]?)(.*)$/.exec(sym); return { root: NOTE[m[1]] + acc(m[2]), iv: QUAL[m[3]] || QUAL[''] }; }

    // Turn a tune into timed events: { step, len, m } per voice, with steps in eighth notes
    function compile(def) {
        if (def._c) return def._c;
        const bars = def.chords.trim().split(/\s+/).map(b => b.split(':').map(chordOf));
        const chordAt = step => { const b = bars[Math.floor(step / 8) % bars.length]; return b[Math.min(b.length - 1, Math.floor((step % 8) / (8 / b.length)))]; };
        const len = bars.length * 8;
        const lead = [];
        const toks = def.mel.replace(/\|/g, ' ').trim().split(/\s+/);
        let last = null;
        toks.forEach((tk, i) => {
            if (tk === '-') { if (last) last.len++; return; }
            last = null;
            const m = midi(tk);
            if (m != null) { last = { step: i, len: 1, m }; lead.push(last); }
        });
        const pattern = (pat, fn) => {
            if (!pat) return [];
            const p = pat.trim().split(/\s+/), div = p.length > 8 ? 2 : 1, ev = [];
            for (let s = 0; s < len * div; s++) {
                const tk = p[s % p.length];
                if (tk === '-') { if (ev.length && ev[ev.length - 1].open) ev[ev.length - 1].len++; continue; }
                if (ev.length) ev[ev.length - 1].open = false;
                if (tk === '.') continue;
                const e = fn(tk, chordAt(Math.floor(s / div)));
                if (e != null) ev.push({ step: s / div, len: 1, sub: 1 / div, m: e, open: true });
            }
            return ev;
        };
        const bassNote = (tk, c) => {
            let r = 36 + c.root; if (r < 40) r += 12;
            return tk === 'r' ? r : tk === '5' ? r + 7 : tk === 'o' ? r + 12 : tk === '3' ? r + c.iv[1] : null;
        };
        const arpNote = (tk, c) => {
            let r = 60 + c.root; if (r > 66) r -= 12;
            return tk === '1' ? r : tk === '3' ? r + c.iv[1] : tk === '5' ? r + c.iv[2] : tk === '7' ? r + (c.iv[3] || 12) : tk === '8' ? r + 12 : null;
        };
        const drumOf = tk => ('khs'.includes(tk) ? tk : null);
        return (def._c = { len, lead, bass: pattern(def.bass, bassNote), arp: pattern(def.arp, arpNote), drums: pattern(def.drums, drumOf) });
    }
    function drum(kind, t, dv, dest) {
        if (kind === 'k') tone({ type: 'sine', f: 140, to: 42, t, dur: 0.12, vol: 0.32 * dv, atk: 0.002, dest });
        else if (kind === 's') { hiss({ type: 'bandpass', f: 1800, q: 0.7, t, dur: 0.1, vol: 0.16 * dv, atk: 0.002, dest }); tone({ type: 'triangle', f: 190, to: 120, t, dur: 0.05, vol: 0.08 * dv, dest }); }
        else if (kind === 'h') hiss({ type: 'highpass', f: 7000, t, dur: 0.03, vol: 0.07 * dv, atk: 0.001, dest });
    }
    // play everything that starts on `step` (eighths) at time t
    function playStep(def, C, step, t, dt, key, dest) {
        const L = def.lead || {};
        for (const e of C.lead) if (e.step === step) tone({ type: L.type, f: hz(e.m + key), t, dur: e.len * dt * 0.94, vol: L.vol, atk: 0.006, dec: 0.08, sus: 0.72, rel: 0.05, vib: e.len > 1 ? L.vib : null, echo: def.echo, dest });
        for (const e of C.bass) if (Math.floor(e.step) === step) tone({ type: 'triangle', f: hz(e.m + key), t: t + (e.step - step) * dt, dur: e.len * e.sub * dt * 0.9, vol: def.bassVol, atk: 0.004, rel: 0.03, dest });
        if (def.arpVol) for (const e of C.arp) if (Math.floor(e.step) === step) tone({ type: 0.125, f: hz(e.m + key), t: t + (e.step - step) * dt, dur: e.sub * dt * 0.85, vol: def.arpVol, atk: 0.003, rel: 0.03, dest });
        if (def.drumVol) for (const e of C.drums) if (Math.floor(e.step) === step) drum(e.m, t + (e.step - step) * dt, def.drumVol, dest);
    }

    let cur = null, holdUntil = 0;
    function play(id, key = 0) {
        if (cur && cur.id === id && cur.key === key) return;
        const now = ctx.currentTime;
        if (cur) {
            const g = cur.gain;
            g.gain.cancelScheduledValues(now);
            g.gain.setValueAtTime(g.gain.value, now);
            g.gain.linearRampToValueAtTime(0, now + 0.8);
            setTimeout(() => g.disconnect(), 2000);
            cur = null;
        }
        const def = id && TRACKS[id];
        if (!def) return;
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0, now);
        gain.gain.linearRampToValueAtTime(1, now + (id === 'wild' || id === 'trainer' || id === 'boss' || id === 'rocket' ? 0.15 : 1.2));
        gain.connect(bus.music);
        cur = { id, key, def, C: compile(def), gain, i: 0, next: now + 0.12, dt: 60 / def.bpm / 2 };
    }
    function schedule() {
        if (!ready() || !cur) return;
        const ahead = ctx.currentTime + 0.2;
        if (cur.next < ctx.currentTime - 0.5) cur.next = ctx.currentTime + 0.05; // after a pause
        while (cur.next < ahead) {
            playStep(cur.def, cur.C, cur.i, cur.next, cur.dt, cur.key, cur.gain);
            cur.i = (cur.i + 1) % cur.C.len;
            cur.next += cur.dt;
        }
    }
    function jingle(name, at = 0) {
        const def = JINGLES[name];
        if (!ready() || !def || !want(def.bus === 'music' ? 'music' : 'sfx')) return 0;
        const C = compile(def), dt = 60 / def.bpm / 2, t0 = ctx.currentTime + at + 0.03;
        const dest = def.bus === 'music' ? bus.music : bus.sfx;
        for (let s = 0; s < C.len; s++) playStep(def, C, s, t0 + s * dt, dt, 0, dest);
        return at + C.len * dt;
    }

    // ------------------------------------------------------------ what plays when
    const AREA_MUSIC = { meadow: ['field', 0], forest: ['field', -2], coast: ['field', 2], canyon: ['trek', 0], snow: ['trek', -3], marsh: ['cave', 2], cave: ['cave', 0], night: ['night', 0], hollow: ['hollow', 0] };
    let encountering = false;
    function pickMusic(S) {
        if (typeof gameStarted !== 'undefined' && !gameStarted) return ['title', 0];
        if (!S || !S.biomeId) return [null, 0];
        const b = typeof battle !== 'undefined' ? battle : null;
        if (S.mode === 'battle' || encountering) return [b && b.boss ? 'boss' : b && b.rocket ? 'rocket' : b && b.kind === 'trainer' ? 'trainer' : 'wild', 0];
        const a = AREA_MUSIC[S.biomeId] || ['field', 0];
        if (a[0] !== 'cave' && a[0] !== 'hollow' && SK.DayCycle && SK.DayCycle.nightK(S) > 0.6) return ['night', 0];
        return a;
    }
    const levels = new Map();
    const level = (g, v) => { if (levels.get(g) !== v) { levels.set(g, v); g.gain.cancelScheduledValues(ctx.currentTime); g.gain.setTargetAtTime(v, ctx.currentTime, 0.25); } };
    let lastT = 0, stepT = 0, stepAlt = false, rustleT = 3, ambT = 3, curBed = null;
    function frame(now) {
        requestAnimationFrame(frame);
        const dt = Math.min(0.1, (now - lastT) / 1000 || 0);
        lastT = now;
        if (!ready()) return;
        const S = window.Scene && Scene._state;
        const battleOn = S && S.mode === 'battle';
        level(bus.music, want('music') ? 0.55 : 0);
        level(bus.sfx, want('sfx') ? 1 : 0);
        level(bus.amb, want('sfx') && S && S.biomeId && !battleOn ? 0.7 : 0);
        if (ctx.currentTime >= holdUntil) { const [id, key] = pickMusic(S); play(id, key); }
        if (!S || !S.biomeId) return;
        // a bed of sound for the place
        const bk = typeof gameStarted !== 'undefined' && gameStarted ? BEDS[S.biomeId] || null : null;
        if ((curBed && curBed.kind) !== bk) { if (curBed) curBed.stop(); curBed = bk ? bed(bk) : null; }
        if (!want('sfx') || battleOn) return;
        // footsteps while walking, and the grass brushing past
        if (S.walking && S.mode === 'explore') {
            stepT -= dt;
            if (stepT <= 0) { stepT = 0.29; stepAlt = !stepAlt; footstep(GROUND[S.biomeId] || 'grass', stepAlt); }
            if (GRASSY.includes(S.biomeId)) { rustleT -= dt; if (rustleT <= 0) { rustleT = rand(1.2, 3.2); rustle(0.05, rand(0.3, 0.5)); } }
        } else stepT = 0.05;
        if (S.rustle > 0.9 && !S._rustled) { S._rustled = true; rustle(0.11, 0.7); }
        if (S.rustle <= 0.9) S._rustled = false;
        // little sounds of the place: crickets at night, birds by day, drips in the cave
        ambT -= dt;
        if (ambT <= 0) {
            ambT = rand(2.5, 6);
            const night = SK.DayCycle ? SK.DayCycle.nightK(S) > 0.5 : false;
            if (S.biomeId === 'cave') drip(0);
            else if (S.biomeId === 'hollow') { if (Math.random() < 0.35) howl(0); else cricket(0); }
            else if (night && S.biomeId !== 'snow') { cricket(0); if (Math.random() < 0.6) cricket(rand(0.3, 0.7)); }
            else if (['meadow', 'forest'].includes(S.biomeId) && Math.random() < 0.7) bird(0);
        }
    }

    // ------------------------------------------------------------ hooks into the scene
    function wrap(obj, name, before) {
        const orig = obj && obj[name];
        if (typeof orig !== 'function') return;
        obj[name] = function (...args) { return before.apply(this, [orig.bind(this), ...args]); };
    }
    const BF = SK.BF, FX = SK.FX;
    const actorId = (S, A) => idOf(A.urlOverride || A.url);
    wrap(BF, 'enterWild', (orig, S, W) => { cry(actorId(S, W), { at: 0.6 }); return orig(S, W); });
    wrap(BF, 'foeRelease', (orig, S, W, from) => { if (sfxOn()) { ball.throwIt(0); ball.pop(0.4); } cry(actorId(S, W), { at: 0.5 }); return orig(S, W, from); });
    wrap(BF, 'releaseAlly', (orig, S, A) => {
        const id = typeof active === 'function' && active() ? active().id : actorId(S, A);
        if (sfxOn()) { ball.throwIt(0); ball.pop(0.32); }
        cry(id, { at: 0.42 });
        return orig(S, A);
    });
    wrap(BF, 'recall', (orig, S, A, to) => { if (sfxOn()) ball.recall(0); return orig(S, A, to); });
    wrap(BF, 'shiny', (orig, S, A) => { if (sfxOn()) sparkle(0.05, 6); return orig(S, A); });
    wrap(BF, 'faint', (orig, S, A) => {
        cry(actorId(S, A), { pitch: 0.72, slow: 1.5 });
        if (sfxOn()) tone({ type: 'sine', f: 600, to: 120, at: 0.35, dur: 0.5, vol: 0.06 });
        return orig(S, A);
    });
    wrap(BF, 'flee', (orig, S, W) => { ui('flee'); return orig(S, W); });
    wrap(BF, 'catchBall', (orig, S, W, o) => { catchSeq(o || { shakes: 0 }); return orig(S, W, o); });
    wrap(BF, 'attack', (orig, S, A, D, type, dmg, onImpact, opts = {}) => {
        launch(type);
        return orig(S, A, D, type, dmg, () => { impact(type, opts); if (onImpact) onImpact(); }, opts);
    });
    wrap(BF, 'quickHit', (orig, S, D, type, dmg, apply, crit) => orig(S, D, type, dmg, () => { impact(type, { crit }); if (apply) apply(); }, crit));
    wrap(BF, 'cast', (orig, S, A, type, T) => { if (sfxOn()) { (MOVE[type] || MOVE.normal)(); sparkle(0.2, 3); } return orig(S, A, type, T); });
    wrap(BF, 'statFx', (orig, S, A, up) => { stat(up); return orig(S, A, up); });
    wrap(BF, 'ailmentFx', (orig, S, A, kind) => { if (sfxOn() && AIL[kind]) AIL[kind](); return orig(S, A, kind); });
    wrap(BF, 'residual', (orig, S, A, kind, apply, text) => orig(S, A, kind, () => {
        if (sfxOn()) (AIL[kind] || (() => impact('normal', { eff: 0.5 })))();
        if (apply) apply();
    }, text));
    wrap(BF, 'evolve', (orig, S, P, fromUrl, toUrl) => {
        if (sfxOn()) tone({ type: 'sine', f: 220, to: 880, dur: 2.6, vol: 0.06, vib: [7, 0.03], atk: 0.6 });
        return Promise.resolve(orig(S, P, fromUrl, toUrl)).then(r => { jingle('evolve'); cry(idOf(toUrl), { at: 0.5 }); return r; });
    });
    wrap(FX, 'heal', (orig, S, A) => { jingle('heal'); return orig(S, A); });
    wrap(FX, 'levelUp', (orig, S, A) => { jingle('levelup'); return orig(S, A); });
    wrap(FX, 'emote', (orig, S, A, text, dur) => {
        if (text === '!') ui('alert'); else if (text === '?') ui('question'); else if (text === '$') ui('coin');
        return orig(S, A, text, dur);
    });
    if (window.Scene) {
        wrap(Scene, 'startEncounter', (orig, monPromise, opts) => {
            ui('encounter');
            encountering = true;
            return Promise.resolve(orig(monPromise, opts)).finally(() => { encountering = false; });
        });
        wrap(Scene, 'fx', (orig, name) => { if (name === 'item') jingle('item'); return orig(name); });
        wrap(Scene, 'npcEnter', (orig, url, opts = {}) => Promise.resolve(orig(url, opts)).then(r => { if (opts.mon && !opts.shade) cry(idOf(url)); return r; }));
    }
    if (SK.Wildlife) wrap(SK.Wildlife, 'spot', (orig, S, pick) => Promise.resolve(orig(S, pick)).then(r => { cry(pick.id, { vol: 0.09 }); return r; }));
    // buttons click
    document.addEventListener('click', e => { if (e.target.closest && e.target.closest('button')) ui('click'); }, true);

    const api = {
        cry, jingle, ui,
        // a new line of dialogue (the partner's {cry} lines make its cry)
        line(key, text) {
            if (!sfxOn()) return;
            if (key === 'PARTNER' && /\{cry\}/.test(text || '') && typeof partner === 'function' && partner()) cry(partner().id, { vol: 0.1 });
            else ui('line');
        },
        // a battle ends: a fanfare for a win, a short tune for a catch, a sad one for a loss
        result(outcome) {
            if (!ready()) return;
            if (outcome === 'won') { play(null); holdUntil = ctx.currentTime + jingle('victory', 0.1) + 0.6; }
            else if (outcome === 'lost') { play(null); holdUntil = ctx.currentTime + jingle('lost', 0.1) + 0.4; }
            else if (outcome === 'caught') { play(null); holdUntil = ctx.currentTime + 2.6; }
        }
    };
    window.Sound = api;
    return api;
})();
