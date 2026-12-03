// Scene Kit - battle choreography: type-themed attacks, ball throws, entrances.
(function (SK) {
    'use strict';
    const { lerp, seg, ease, TAU } = SK;
    const FX = SK.FX;
    const BF = SK.BF = {};
    const rnd = (a, b) => a + Math.random() * (b - a);

    const FAMILY = {
        electric: 'bolt', fire: 'flame', water: 'water', ice: 'ice', grass: 'leaf', bug: 'leaf',
        psychic: 'orb', ghost: 'orb', dark: 'orb', dragon: 'orb', fairy: 'orb',
        rock: 'rock', ground: 'rock', poison: 'sludge', flying: 'wind',
        normal: 'impact', fighting: 'impact', steel: 'impact'
    };

    // Rasterised thick line (keeps effects on the pixel grid)
    function pixLine(g, x0, y0, x1, y1, w) {
        const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0)));
        const o = Math.floor(w / 2);
        for (let i = 0; i <= n; i++) {
            const k = i / n;
            g.fillRect(Math.round(x0 + (x1 - x0) * k) - o, Math.round(y0 + (y1 - y0) * k) - o, w, w);
        }
    }
    function polyline(g, pts, color, w) {
        g.fillStyle = color;
        for (let i = 1; i < pts.length; i++) pixLine(g, pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1], w);
    }
    function boltPath(x0, y0, x1, y1, n, amp) {
        const pts = [[x0, y0]];
        for (let i = 1; i < n; i++) {
            const k = i / n;
            pts.push([lerp(x0, x1, k) + rnd(-amp, amp), lerp(y0, y1, k)]);
        }
        pts.push([x1, y1]);
        return pts;
    }
    function bezier(a, c, b, k) {
        const u = 1 - k;
        return { x: u * u * a.x + 2 * u * k * c.x + k * k * b.x, y: u * u * a.y + 2 * u * k * c.y + k * k * b.y };
    }
    // stream of particles from a to b that arrive after `tt` seconds (with gravity `gy`)
    function stream(S, st, dt, rate, a, b, tt, gy, mk) {
        st.acc = (st.acc || 0) + dt;
        while (st.acc > rate) {
            st.acc -= rate;
            const t2 = tt * rnd(0.9, 1.1);
            const p = mk();
            p.x = a.x + rnd(-2, 2); p.y = a.y + rnd(-2, 2);
            p.vx = (b.x - a.x) / t2 + rnd(-8, 8);
            p.vy = (b.y - a.y) / t2 - 0.5 * gy * t2 + rnd(-8, 8);
            p.ay = gy; p.life = t2;
            FX.particle(S, p);
        }
    }

    const FAM = {
        bolt: {
            impact: 0.55, shake: 3,
            update(S, dt, t, st, a, d) {
                if (t < 0.45 && Math.random() < dt * 45) {
                    FX.particle(S, { x: a.x + rnd(-10, 10), y: a.y + rnd(-10, 10), shape: 'spark', vx: rnd(-40, 40), vy: rnd(-40, 40), life: 0.14, color: '#fff27a', drag: 0 });
                }
                if (t > 0.42 && t < 0.8) {
                    const step = Math.floor(t / 0.045);
                    if (st.step !== step) {
                        st.step = step;
                        st.pts = boltPath(d.x + rnd(-6, 6), -4, d.x, d.y, 10, 5);
                        const m = st.pts[4];
                        st.branch = boltPath(m[0], m[1], m[0] + rnd(-20, 20), m[1] + rnd(10, 24), 4, 3);
                    }
                } else st.pts = null;
            },
            draw(g, S, t, st) {
                if (!st.pts) return;
                polyline(g, st.pts, '#f8c820', 3);
                polyline(g, st.branch, '#f8d030', 1);
                polyline(g, st.pts, '#ffffff', 1);
            },
            hit(S, st, d) {
                FX.burst(S, d.x, d.y, { count: 26, speed: [40, 120], life: [0.2, 0.5], shape: 'spark', colors: ['#ffffff', '#fff27a', '#f8d030'], drag: 4 });
                S.flash = { color: '#fff8a0', a: 0.5, decay: 3 };
            }
        },
        flame: {
            impact: 0.6, shake: 2,
            update(S, dt, t, st, a, d) {
                if (t > 0.16 && t < 0.5) stream(S, st, dt, 0.012, a, d, 0.32, 0, () => ({
                    shape: 'disc', size: rnd(1.5, 3), shrink: true, glow: 5,
                    colors: ['#fffbe0', '#ffe070', '#ffa030', '#f05a20', '#a02a1a']
                }));
            },
            hit(S, st, d, col, D) {
                FX.burst(S, d.x, D.y - 4, { count: 30, speed: [20, 60], angle: -Math.PI / 2, spread: 1.6, life: [0.35, 0.75], shape: 'disc', size: [1.5, 3.5], shrink: true, colors: ['#fffbe0', '#ffd050', '#ff8a20', '#e04a1a', '#6a2a1a'], gravity: -50, drag: 2, glow: 4 });
                S.flash = { color: '#ffb060', a: 0.3, decay: 3 };
            }
        },
        water: {
            impact: 0.62, shake: 2,
            update(S, dt, t, st, a, d) {
                if (t > 0.16 && t < 0.5) stream(S, st, dt, 0.014, a, d, 0.36, 140, () => (Math.random() < 0.4
                    ? { shape: 'bubble', size: rnd(1.5, 2.5), color: '#d8f4ff' }
                    : { shape: 'disc', size: rnd(1, 2), colors: ['#ffffff', '#bfeaff', '#6fb8f8', '#3a78d8'] }));
            },
            hit(S, st, d, col, D) {
                FX.burst(S, d.x, d.y, { count: 28, speed: [40, 95], angle: -Math.PI / 2, spread: 2.4, life: [0.4, 0.8], shape: 'disc', size: [1, 2], colors: ['#ffffff', '#bfeaff', '#6fb8f8'], gravity: 220, drag: 1, ground: D.y });
                FX.particle(S, { x: d.x, y: D.y, shape: 'ring', size: 16, flat: 0.3, life: 0.5, color: '#bfeaff' });
            }
        },
        ice: {
            impact: 0.52, shake: 2,
            update(S, dt, t, st, a, d) {
                if (t > 0.16 && t < 0.42) stream(S, st, dt, 0.02, a, d, 0.24, 0, () => ({ shape: 'spark', colors: ['#ffffff', '#d8f8ff', '#98d8d8'], drag: 0 }));
            },
            hit(S, st, d) {
                FX.burst(S, d.x, d.y, { count: 16, speed: [20, 60], life: [0.4, 0.8], shape: 'star', size: [1, 2], colors: ['#ffffff', '#d8f8ff', '#98d8d8'], drag: 3 });
                FX.burst(S, d.x, d.y, { count: 14, speed: [50, 100], life: [0.2, 0.4], shape: 'spark', colors: ['#ffffff', '#bff4ff'], drag: 4 });
                S.flash = { color: '#d8f8ff', a: 0.35, decay: 3 };
            }
        },
        leaf: {
            impact: 0.62, shake: 2,
            update(S, dt, t, st, a, d) {
                if (!st.leaves) {
                    st.leaves = [];
                    for (let i = 0; i < 7; i++) st.leaves.push({ t0: 0.14 + i * 0.03, dur: 0.42 - i * 0.012, c: { x: lerp(a.x, d.x, 0.5) + rnd(-30, 30), y: Math.min(a.y, d.y) - rnd(20, 50) } });
                }
                for (const L of st.leaves) {
                    const k = (t - L.t0) / L.dur;
                    if (k >= 1 && !L.done) {
                        L.done = true;
                        FX.burst(S, d.x, d.y, { count: 3, speed: [20, 50], life: [0.3, 0.5], shape: 'leaf', color: S.leafColor || '#78c850', drag: 3 });
                    }
                }
            },
            draw(g, S, t, st, a, d) {
                if (!st.leaves) return;
                for (const L of st.leaves) {
                    const k = (t - L.t0) / L.dur;
                    if (k < 0 || k >= 1) continue;
                    const p = bezier(a, L.c, d, k);
                    const flip = Math.sin(t * 30 + L.t0 * 50) > 0;
                    g.fillStyle = S.leafColor || '#78c850';
                    g.fillRect(Math.round(p.x) - 1, Math.round(p.y), flip ? 3 : 2, flip ? 1 : 2);
                    g.fillStyle = '#d8ffb0';
                    g.fillRect(Math.round(p.x), Math.round(p.y), 1, 1);
                }
            },
            hit(S, st, d) {
                FX.burst(S, d.x, d.y, { count: 16, speed: [30, 70], life: [0.4, 0.8], shape: 'leaf', colors: ['#78c850', '#a8e060', '#4a9a30'], drag: 2.5 });
            }
        },
        orb: {
            impact: 0.62, shake: 2,
            update(S, dt, t, st, a, d, col) {
                if (t > 0.06 && t < 0.32 && Math.random() < dt * 60) {
                    const ang = Math.random() * TAU, r = 16;
                    FX.particle(S, { x: a.x + Math.cos(ang) * r, y: a.y + Math.sin(ang) * r, vx: -Math.cos(ang) * r / 0.25, vy: -Math.sin(ang) * r / 0.25, life: 0.25, color: col, drag: 0 });
                }
                if (t > 0.34 && t < 0.62 && Math.random() < dt * 50) {
                    const o = st.pos || a;
                    FX.particle(S, { x: o.x + rnd(-2, 2), y: o.y + rnd(-2, 2), life: 0.3, color: col, size: 1, vx: rnd(-6, 6), vy: rnd(-6, 6) });
                }
            },
            draw(g, S, t, st, a, d, col) {
                if (t < 0.06 || t > 0.62) return;
                let x = a.x, y = a.y, r;
                if (t < 0.34) r = 1 + 4 * seg(t, 0.06, 0.34);
                else {
                    const k = ease.inQuad(seg(t, 0.34, 0.62));
                    x = lerp(a.x, d.x, k); y = lerp(a.y, d.y, k) - Math.sin(k * Math.PI) * 8;
                    r = 5;
                }
                st.pos = { x, y };
                g.save();
                g.globalCompositeOperation = 'lighter';
                const gr = g.createRadialGradient(x, y, 0, x, y, r * 3);
                gr.addColorStop(0, SK.rgba(col, 0.7));
                gr.addColorStop(1, SK.rgba(col, 0));
                g.fillStyle = gr;
                g.fillRect(x - r * 3, y - r * 3, r * 6, r * 6);
                g.restore();
                g.fillStyle = col;
                SK.disc(g, x, y, r);
                g.fillStyle = '#ffffff';
                SK.disc(g, x - r * 0.2, y - r * 0.2, Math.max(1, r * 0.5));
            },
            hit(S, st, d, col) {
                for (let i = 0; i < 3; i++) FX.particle(S, { x: d.x, y: d.y, shape: 'ring', size: 10 + i * 7, life: 0.35 + i * 0.12, color: i === 1 ? '#ffffff' : col });
                FX.burst(S, d.x, d.y, { count: 18, speed: [30, 80], life: [0.3, 0.6], colors: [col, '#ffffff'], drag: 3 });
                S.flash = { color: col, a: 0.25, decay: 3 };
            }
        },
        rock: {
            impact: 0.66, shake: 5,
            update(S, dt, t, st, a, d, col, D) {
                if (!st.rocks) st.rocks = [{ t0: 0.2, x: d.x - 9, s: 4 }, { t0: 0.32, x: d.x + 8, s: 3 }, { t0: 0.44, x: d.x, s: 5 }];
                for (const R of st.rocks) {
                    const k = (t - R.t0) / 0.2;
                    if (k >= 1 && !R.done) {
                        R.done = true;
                        S.shake = Math.max(S.shake, 3);
                        FX.burst(S, R.x, D.y, { count: 10, speed: [15, 45], angle: -Math.PI / 2, spread: 2.6, life: [0.4, 0.8], size: [2, 3], shape: 'disc', shrink: true, colors: ['#e8d4b0', '#c8b088', '#a08a68'], gravity: -10, drag: 3, flat: 0.5 });
                        FX.burst(S, R.x, D.y - 2, { count: 5, speed: [30, 60], angle: -Math.PI / 2, spread: 2, life: [0.5, 0.8], shape: 'rock', color: col === '#e0c068' ? '#b8904a' : '#8a7050', gravity: 200, ground: D.y });
                    }
                }
            },
            draw(g, S, t, st, a, d, col, D) {
                if (!st.rocks) return;
                for (const R of st.rocks) {
                    const k = (t - R.t0) / 0.2;
                    if (k < 0 || k >= 1) continue;
                    const y = lerp(-10, D.y - R.s, ease.inQuad(k));
                    g.fillStyle = 'rgba(0,0,0,0.25)';
                    SK.ellipse(g, R.x, D.y, R.s * (0.4 + k * 0.8), 1.5);
                    g.fillStyle = '#6a5030';
                    SK.disc(g, R.x, y, R.s);
                    g.fillStyle = col === '#e0c068' ? '#c8a060' : '#a08460';
                    SK.disc(g, R.x - 1, y - 1, R.s - 1);
                    g.fillStyle = '#d8c090';
                    g.fillRect(Math.round(R.x - R.s * 0.5), Math.round(y - R.s * 0.5), 2, 1);
                }
            },
            hit(S, st, d, col, D) {
                FX.burst(S, d.x, D.y, { count: 18, speed: [20, 60], angle: -Math.PI / 2, spread: 3, life: [0.5, 0.9], size: [2, 4], shape: 'disc', shrink: true, colors: ['#e8d4b0', '#c8b088', '#a08a68'], drag: 2.5, flat: 0.5 });
            }
        },
        sludge: {
            impact: 0.62, shake: 2,
            update(S, dt, t, st, a, d) {
                if (t > 0.16 && t < 0.42) stream(S, st, dt, 0.05, a, d, 0.4, 260, () => ({ shape: 'disc', size: rnd(2, 3.5), colors: ['#e0a0f0', '#a040a0', '#702870'] }));
            },
            hit(S, st, d, col, D) {
                FX.burst(S, d.x, d.y, { count: 20, speed: [30, 80], angle: -Math.PI / 2, spread: 2.6, life: [0.4, 0.8], shape: 'disc', size: [1, 2.5], colors: ['#e0a0f0', '#a040a0', '#702870'], gravity: 200, ground: D.y });
                for (let i = 0; i < 8; i++) FX.particle(S, { x: d.x + rnd(-12, 12), y: D.y - rnd(0, 10), vy: -rnd(10, 25), life: rnd(0.6, 1.1), shape: 'bubble', size: rnd(1, 2), color: '#d890f0' });
            }
        },
        impact: {
            impact: 0.34, shake: 3, melee: true,
            update(S, dt, t, st, a, d, col, D, A) {
                if (t > 0.18 && t < 0.34 && Math.random() < dt * 60) {
                    FX.particle(S, { x: a.x + rnd(-8, 8), y: a.y + rnd(-10, 10), vx: -(d.x - a.x) * 0.8, vy: -(d.y - a.y) * 0.8, shape: 'spark', life: 0.12, color: 'rgba(255,255,255,0.8)', drag: 0 });
                }
            },
            hit(S, st, d, col) {
                const c = col === '#c03028' ? ['#ffffff', '#ffb060', '#f05020'] : col === '#b8b8d0' ? ['#ffffff', '#e0e8ff', '#a8b0c8'] : ['#ffffff', '#fff3a0', '#ffd040'];
                FX.burst(S, d.x, d.y, { count: 14, speed: [80, 150], life: [0.12, 0.25], shape: 'spark', colors: c, drag: 6 });
                FX.particle(S, { x: d.x, y: d.y, shape: 'ring', size: 14, life: 0.25, color: '#ffffff' });
                FX.burst(S, d.x, d.y, { count: 8, speed: [20, 50], life: [0.3, 0.5], shape: 'star', colors: c, drag: 3 });
                S.flash = { color: '#ffffff', a: 0.25, decay: 4 };
            }
        },
        wind: {
            impact: 0.55, shake: 2,
            update() {},
            draw(g, S, t, st, a, d) {
                for (let i = 0; i < 3; i++) {
                    const k = seg(t, 0.16 + i * 0.07, 0.42 + i * 0.07);
                    if (k <= 0 || k >= 1) continue;
                    const x = lerp(a.x, d.x, k), y = lerp(a.y, d.y, k) + (i - 1) * 5;
                    g.strokeStyle = `rgba(255,255,255,${(0.9 - k * 0.3).toFixed(2)})`;
                    g.lineWidth = 2;
                    g.beginPath();
                    g.arc(x, y, 7, -0.9 + Math.PI * (d.x > a.x ? 0 : 1), 0.9 + Math.PI * (d.x > a.x ? 0 : 1));
                    g.stroke();
                }
                const h = seg(t, 0.55, 0.8);
                if (h > 0 && h < 1) {
                    g.fillStyle = `rgba(255,255,255,${(1 - h).toFixed(2)})`;
                    for (let i = -1; i <= 1; i++) pixLine(g, d.x - 12 + i * 6, d.y - 12, d.x + 8 + i * 6, d.y + 10, 1);
                }
            },
            hit(S, st, d) {
                FX.burst(S, d.x, d.y, { count: 12, speed: [30, 70], life: [0.3, 0.6], colors: ['#ffffff', '#e8e0ff'], drag: 3 });
            }
        }
    };

    function lungeCurve(t, T) {
        if (t < T.wind) return -T.back * ease.outQuad(t / T.wind);
        if (t < T.peak) return lerp(-T.back, T.fwd, ease.inQuad((t - T.wind) / (T.peak - T.wind)));
        if (t < T.ret) return T.fwd * (1 - ease.outCubic((t - T.peak) / (T.ret - T.peak)));
        return 0;
    }

    // A attacks D. onImpact fires on the frame the hit lands (apply damage there).
    BF.attack = function (S, A, D, type, dmg, onImpact, opts = {}) {
        const fam = FAMILY[type] || 'impact';
        const F = FAM[fam];
        const col = SK.TYPE_COLORS[type] || '#ffffff';
        S.leafColor = type === 'bug' ? '#a8b820' : '#78c850';
        const a0 = S.center(A), d0 = S.center(D);
        const dx = d0.x - a0.x, dy = D.y - A.y;
        const T = F.melee
            ? { wind: 0.14, peak: F.impact, ret: F.impact + 0.36, fwd: 0.42, back: 0.05 }
            : { wind: 0.12, peak: 0.24, ret: 0.5, fwd: 0.06, back: 0.04 };
        const st = {};
        let hit = false;
        const dir = Math.sign(dx) || 1;
        return FX.add(S, {
            dur: F.impact + 0.75,
            update(S, dt, e) {
                const t = e.t;
                const m = lungeCurve(t, T);
                A.ox += dx * m;
                A.oy += dy * m * 0.5;
                // wind-up crouch, then a hop into the move
                if (t < T.wind) { A.sx *= 1.06; A.sy *= 0.92; A.rot -= dir * 0.06 * seg(t, 0, T.wind); }
                else if (t < T.ret) {
                    const k = seg(t, T.wind, T.ret);
                    A.lift += Math.sin(k * Math.PI) * (F.melee ? 7 : 3);
                    A.rot += dir * 0.1 * Math.sin(k * Math.PI);
                    A.sy *= 1 + Math.sin(k * Math.PI) * 0.06;
                }
                if (!opts.miss) F.update(S, dt, t, st, a0, d0, col, D, A);
                if (!hit && t >= F.impact) {
                    hit = true;
                    const top = S.top(D) - 2;
                    if (opts.miss) {
                        S.texts.push({ x: d0.x, y: top, text: 'MISS', life: 1, max: 1, color: '#ffffff', stroke: '#3a3a4c', size: 10 });
                    } else {
                        F.hit(S, st, d0, col, D);
                        S.shake = Math.max(S.shake, (F.shake || 2) * (opts.crit ? 1.8 : 1));
                        if (dmg > 0) S.texts.push({ x: d0.x, y: top, text: '-' + dmg, life: 1.1, max: 1.1, color: '#ffffff', stroke: '#b81c1c', size: 11 });
                        const note = opts.eff === 0 ? ['NO EFFECT', '#d0d0d8'] : opts.eff > 1 ? ['SUPER EFFECTIVE!', '#ffe066'] : opts.eff > 0 && opts.eff < 1 ? ['NOT VERY EFFECTIVE', '#c8d0e0'] : null;
                        if (note) S.texts.push({ x: d0.x, y: top - 10, text: note[0], life: 1.4, max: 1.4, color: note[1], stroke: '#202020', size: 8 });
                        if (opts.crit) S.texts.push({ x: d0.x, y: top - 20, text: 'CRITICAL HIT!', life: 1.4, max: 1.4, color: '#ff8a5a', stroke: '#202020', size: 8 });
                    }
                    if (onImpact) onImpact();
                }
                if (hit) {
                    const k = (t - F.impact) / 0.5;
                    if (k < 1) {
                        if (opts.miss) {
                            // sidestep the attack
                            D.ox -= dir * Math.sin(k * Math.PI) * 10;
                            D.lift += Math.sin(k * Math.PI) * 3;
                        } else {
                            D.flash = Math.floor(k * 9) % 2 === 0 ? 0.9 : 0;
                            D.ox += Math.sin(t * 70) * 3 * (1 - k) + dir * 4 * (1 - k);
                            D.rot += dir * 0.16 * (1 - k);
                            D.sy *= 1 - 0.08 * (1 - k);
                        }
                    }
                }
            },
            draw(g, S, e) { if (F.draw && !opts.miss) F.draw(g, S, e.t, st, a0, d0, col, D); }
        });
    };

    // ---------------------------------------------------------------- ball
    BF.drawBall = function (g, x, y, R, rot = 0, open = 0, glow = 0, dim = 0) {
        g.save();
        g.translate(Math.round(x), Math.round(y));
        g.rotate(rot);
        g.fillStyle = '#202020';
        g.beginPath(); g.arc(0, 0, R + 1, 0, Math.PI); g.fill();
        g.fillStyle = '#f4f4f4';
        g.beginPath(); g.arc(0, 0, R, 0, Math.PI); g.fill();
        g.save();
        if (open) { g.translate(-R, 0); g.rotate(-open * 1.2); g.translate(R, 0); }
        g.fillStyle = '#202020';
        g.beginPath(); g.arc(0, 0, R + 1, Math.PI, TAU); g.fill();
        g.fillStyle = '#e8383a';
        g.beginPath(); g.arc(0, 0, R, Math.PI, TAU); g.fill();
        g.fillStyle = '#ff9a9a';
        g.fillRect(-Math.round(R * 0.55), -Math.round(R * 0.65), 2, 1);
        g.restore();
        g.fillStyle = '#202020';
        g.fillRect(-R - 1, -1, R * 2 + 2, 2);
        g.beginPath(); g.arc(0, 0, Math.max(1.5, R * 0.42), 0, TAU); g.fill();
        g.fillStyle = glow > 0.5 ? '#ff5050' : '#ffffff';
        g.beginPath(); g.arc(0, 0, Math.max(0.8, R * 0.24), 0, TAU); g.fill();
        if (dim) {
            g.fillStyle = `rgba(0,0,0,${(dim * 0.25).toFixed(2)})`;
            g.beginPath(); g.arc(0, 0, R + 1, 0, TAU); g.fill();
        }
        g.restore();
    };

    // Throw a ball at W. Resolves 'caught' or 'broke'.
    BF.catchBall = function (S, W, o) {
        const target = S.center(W);
        const R = Math.max(3, Math.round(S.VH * 0.018));
        const hover = { x: target.x, y: target.y - 6 };
        const restY = W.y - R - 1;
        const start = { x: -6, y: S.VH * 0.8 };
        const ball = { x: start.x, y: start.y, rot: 0, open: 0, glow: 0, dim: 0, show: true, sh: 0 };
        const h = S.height(W);
        const phases = [];
        phases.push({ d: 0.7, f: p => {
            ball.x = lerp(start.x, hover.x, p);
            ball.y = lerp(start.y, hover.y, p) - Math.sin(p * Math.PI) * S.VH * 0.3;
            ball.rot = p * TAU * 2.5;
            ball.sh = p;
        } });
        phases.push({ d: 0.6, start() {
            S.flash = { color: '#ffffff', a: 0.35, decay: 3 };
            FX.burst(S, hover.x, hover.y, { count: 14, speed: [30, 70], life: [0.3, 0.5], shape: 'star', colors: ['#ffffff', '#ffd0d0'], drag: 3 });
        }, f: p => {
            ball.rot = 0;
            ball.open = p < 0.85 ? Math.min(1, p * 4) : (1 - p) / 0.15;
            ball.y = hover.y - Math.sin(Math.min(1, p * 2) * Math.PI) * 3;
            const k = ease.inQuad(p);
            W.pivot = 'center';
            W.sx = W.sy = Math.max(0.02, 1 - k);
            W.oy += (hover.y - (W.y - h / 2)) * k;
            W.ox += (hover.x - target.x) * k;
            W.silhouette = '#ff6a6a'; W.silA = Math.min(1, p * 3);
            if (Math.random() < 0.6) FX.particle(S, { x: target.x + rnd(-h / 2, h / 2), y: target.y + rnd(-h / 2, h / 2), shape: 'spark', vx: 0, vy: 0, life: 0.15, color: '#ff8a8a', update(pp, S, dt) { pp.x += (hover.x - pp.x) * dt * 12; pp.y += (hover.y - pp.y) * dt * 12; } });
        }, end() { W.hidden = true; ball.open = 0; } });
        phases.push({ d: 0.6, f: p => {
            // drop to the ground with two small bounces
            const b = p < 0.55 ? ease.inQuad(p / 0.55) : p < 0.8 ? 1 - Math.sin(((p - 0.55) / 0.25) * Math.PI) * 0.18 : 1 - Math.sin(((p - 0.8) / 0.2) * Math.PI) * 0.06;
            ball.y = lerp(hover.y, restY, b);
        } });
        for (let i = 0; i < o.shakes; i++) {
            phases.push({ d: 0.4, f: p => { ball.glow = Math.sin(p * Math.PI); } });
            phases.push({ d: 0.55, f: p => { ball.glow = 0; ball.rot = Math.sin(p * TAU) * 0.5; ball.x = hover.x + Math.sin(p * TAU) * 1.5; } });
        }
        phases.push({ d: 0.45, f: () => { ball.rot = 0; ball.x = hover.x; } });
        if (o.caught) {
            phases.push({ d: 1.2, start() {
                FX.burst(S, hover.x, restY - R, { count: 3, speed: [40, 50], angle: -Math.PI / 2, spread: 1.6, life: [0.7, 0.8], shape: 'star', size: [2, 2], colors: ['#ffe066'], drag: 2 });
                S.shake = Math.max(S.shake, 1);
            }, f: p => { ball.dim = Math.min(1, p * 4); } });
        } else {
            phases.push({ d: 0.6, start() {
                ball.show = false;
                W.hidden = false;
                S.flash = { color: '#ffffff', a: 0.4, decay: 3 };
                FX.burst(S, hover.x, restY, { count: 20, speed: [40, 90], life: [0.3, 0.6], shape: 'star', colors: ['#ffffff', '#ff8a8a', '#ffd0d0'], drag: 3 });
                FX.particle(S, { x: hover.x, y: restY, shape: 'ring', size: 18, life: 0.4, color: '#ffffff' });
            }, f: p => {
                const k = ease.outBack(Math.min(1, p * 1.7));
                W.sx = W.sy = Math.max(0.05, k);
                W.silhouette = '#ffffff'; W.silA = 1 - p;
            } });
        }
        const total = phases.reduce((s, ph) => s + ph.d, 0);
        let idx = -1;
        return FX.add(S, {
            dur: total,
            update(S, dt, e) {
                let acc = 0, i = 0;
                while (i < phases.length - 1 && e.t >= acc + phases[i].d) { acc += phases[i].d; i++; }
                while (idx < i) {
                    if (idx >= 0 && phases[idx].end) phases[idx].end();
                    idx++;
                    if (phases[idx].start) phases[idx].start();
                }
                const ph = phases[i];
                ph.f(Math.min(1, (e.t - acc) / ph.d));
            },
            draw(g, S) {
                if (!ball.show) return;
                const gy = W.y;
                const near = Math.min(1, ball.sh);
                const shY = lerp(S.VH * 0.96, gy, near);
                const lift = Math.max(0, shY - ball.y - R);
                g.fillStyle = `rgba(0,0,0,${Math.max(0.08, 0.3 - lift * 0.004).toFixed(2)})`;
                SK.ellipse(g, ball.x, shY, Math.max(1.5, R * (1 - Math.min(0.6, lift * 0.01))), 1.2);
                BF.drawBall(g, ball.x, ball.y, R, ball.rot, ball.open, ball.glow, ball.dim);
            },
            end(S) {
                if (o.caught) S.restingBall = { x: hover.x, y: restY, R };
            }
        }).then(() => (o.caught ? 'caught' : 'broke'));
    };

    // ---------------------------------------------------------------- entrances & exits
    BF.enterWild = function (S, W) {
        return FX.add(S, {
            dur: 1.0,
            update(S, dt, e) {
                const p = seg(e.t, 0, 0.6);
                W.ox += (1 - ease.outCubic(p)) * S.VW * 0.55;
                const sil = 1 - seg(e.t, 0.55, 0.95);
                if (sil > 0) { W.silhouette = '#141420'; W.silA = sil; }
                if (p < 1 && Math.random() < dt * 40) {
                    FX.particle(S, { x: W.x + W.ox + rnd(-6, 6), y: W.y, vx: rnd(10, 30), vy: -rnd(4, 12), life: 0.4, size: 2, shape: 'disc', shrink: true, color: 'rgba(230,220,200,0.6)' });
                }
            }
        });
    };

    BF.releaseAlly = function (S, A) {
        const c = S.center(A);
        const start = { x: -8, y: S.VH * 0.7 };
        let popped = false;
        return FX.add(S, {
            dur: 0.85,
            update(S, dt, e) {
                const t = e.t;
                if (t < 0.32) { A.sx = A.sy = 0; return; }
                if (!popped) {
                    popped = true;
                    S.flash = { color: '#ffffff', a: 0.35, decay: 3 };
                    FX.burst(S, c.x, c.y, { count: 18, speed: [30, 80], life: [0.3, 0.6], shape: 'star', colors: ['#ffffff', '#ffe8a0', '#a8e0ff'], drag: 3 });
                    FX.particle(S, { x: c.x, y: A.y, shape: 'ring', size: 22, flat: 0.3, life: 0.45, color: '#ffffff' });
                }
                const k = ease.outBack(seg(t, 0.32, 0.6));
                A.sx = A.sy = Math.max(0.02, k);
                const s = 1 - seg(t, 0.45, 0.8);
                if (s > 0) { A.silhouette = '#ffffff'; A.silA = s; }
            },
            draw(g, S, e) {
                const p = seg(e.t, 0, 0.32);
                if (p <= 0 || p >= 1) return;
                const x = lerp(start.x, c.x, p), y = lerp(start.y, c.y, p) - Math.sin(p * Math.PI) * 30;
                BF.drawBall(g, x, y, Math.max(3, Math.round(S.VH * 0.018)), p * TAU * 2);
            }
        });
    };

    // An opposing trainer's ball arcs in from `from` and pops open on W's spot
    BF.foeRelease = function (S, W, from) {
        const c = S.center(W);
        let popped = false;
        return FX.add(S, {
            dur: 0.95,
            update(S, dt, e) {
                const t = e.t;
                if (t < 0.4) { W.sx = W.sy = 0; return; }
                if (!popped) {
                    popped = true;
                    S.flash = { color: '#ffffff', a: 0.35, decay: 3 };
                    FX.burst(S, c.x, c.y, { count: 18, speed: [30, 80], life: [0.3, 0.6], shape: 'star', colors: ['#ffffff', '#ffd0d0', '#ffe8a0'], drag: 3 });
                    FX.particle(S, { x: c.x, y: W.y, shape: 'ring', size: 20, flat: 0.3, life: 0.45, color: '#ffffff' });
                }
                const k = ease.outBack(seg(t, 0.4, 0.7));
                W.sx = W.sy = Math.max(0.02, k);
                const sil = 1 - seg(t, 0.55, 0.9);
                if (sil > 0) { W.silhouette = '#ffffff'; W.silA = sil; }
            },
            draw(g, S, e) {
                const p = seg(e.t, 0, 0.4);
                if (p <= 0 || p >= 1) return;
                const x = lerp(from.x, c.x, p), y = lerp(from.y, c.y, p) - Math.sin(p * Math.PI) * 24;
                BF.drawBall(g, x, y, Math.max(3, Math.round(S.VH * 0.018)), -p * TAU * 2);
            }
        });
    };

    // A shiny Pokemon: two rings of stars burst out around it and it glows
    BF.shiny = function (S, A) {
        const c = S.center(A), r = Math.max(10, S.height(A) * 0.5);
        const at = [0.05, 0.42];
        let i = 0;
        return FX.add(S, {
            dur: 1.15,
            update(S, dt, e) {
                while (i < at.length && e.t >= at[i]) {
                    const turn = i * (TAU / 16);
                    for (let k = 0; k < 8; k++) {
                        const a = turn + (k / 8) * TAU;
                        FX.particle(S, {
                            x: c.x + Math.cos(a) * r * 0.25, y: c.y + Math.sin(a) * r * 0.25,
                            vx: Math.cos(a) * r * 2.2, vy: Math.sin(a) * r * 2.2, drag: 3.5,
                            life: 0.6, shape: 'star', size: k % 2 ? 1 : 2, color: k % 2 ? '#fff3a0' : '#ffffff', vr: 6
                        });
                    }
                    FX.sparkle(S, c.x, c.y, ['#ffffff', '#fff3a0', '#a8e0ff']);
                    S.flash = { color: '#fff8d0', a: 0.25, decay: 2.5 };
                    i++;
                }
                A.glow = Math.sin(Math.min(1, e.t / 1.15) * Math.PI) * 0.55;
            }
        });
    };

    // A Pokemon is drawn back into its ball by a red beam.
    // `to`: where the ball is (your side by default; an opposing trainer's on the right).
    BF.recall = function (S, A, toPoint) {
        const c = S.center(A);
        const to = toPoint || { x: -6, y: S.VH * 0.72 };
        return FX.add(S, {
            dur: 0.6,
            update(S, dt, e) {
                const k = ease.inQuad(seg(e.t, 0.1, 0.55));
                A.pivot = 'center';
                A.sx = A.sy = Math.max(0.02, 1 - k);
                A.silhouette = '#ff5a5a'; A.silA = Math.min(1, e.t * 6);
                if (Math.random() < 0.7) FX.particle(S, { x: c.x + rnd(-10, 10), y: c.y + rnd(-10, 10), shape: 'spark', life: 0.2, color: '#ff8a8a', update(p, S, dt) { p.x += (to.x - p.x) * dt * 8; p.y += (to.y - p.y) * dt * 8; } });
            },
            end() { A.hidden = true; }
        });
    };

    // Evolution: dim the world, the Pokemon glows white and flickers between forms faster and faster
    BF.evolve = function (S, P, fromUrl, toUrl) {
        let flashed = false;
        return FX.add(S, {
            dur: 5.2,
            update(S, dt, e) {
                const t = e.t;
                S.dim = 0.65 * seg(t, 0, 0.6) * (1 - seg(t, 4.6, 5.2));
                if (t > 0.6 && t < 4.0) {
                    P.silhouette = '#ffffff';
                    P.silA = Math.min(1, (t - 0.6) * 2);
                    const k = seg(t, 0.6, 4.0);
                    const freq = 1.5 + k * k * 14;
                    const other = Math.sin((t - 0.6) * freq * Math.PI) > 0;
                    P.urlOverride = other ? toUrl : fromUrl;
                    P.sy *= 1 + Math.sin(t * 9) * 0.05;
                    if (Math.random() < 0.4) {
                        const c = S.center(P);
                        FX.particle(S, { x: c.x + rnd(-30, 30), y: c.y + rnd(-30, 30), shape: 'star', size: 1, life: 0.5, color: '#ffffff', update(p, S, dt) { p.x += (c.x - p.x) * dt * 3; p.y += (c.y - p.y) * dt * 3; } });
                    }
                } else if (t >= 4.0) {
                    if (!flashed) {
                        flashed = true;
                        P.urlOverride = toUrl;
                        S.flash = { color: '#ffffff', a: 1, decay: 1.4 };
                        const c = S.center(P);
                        FX.burst(S, c.x, c.y, { count: 30, speed: [30, 90], life: [0.6, 1.1], shape: 'star', size: [1, 2], colors: ['#ffffff', '#fff3a0', '#a8e0ff'], drag: 2 });
                    }
                    P.silhouette = '#ffffff';
                    P.silA = 1 - seg(t, 4.0, 4.8);
                }
            },
            end(S) { S.dim = 0; }
        });
    };

    // ---------------------------------------------------------------- status & stat effects
    const AIL_COLORS = {
        par: ['#fff27a', '#f8d030', '#ffffff'], slp: ['#d8d8f0', '#a8a8d0'], psn: ['#e0a0f0', '#a040a0', '#702870'],
        tox: ['#e0a0f0', '#a040a0', '#702870'], brn: ['#fffbe0', '#ffd050', '#ff8a20', '#e04a1a'], frz: ['#ffffff', '#d8f8ff', '#98d8d8'],
        confusion: ['#fff3a0', '#ffffff'], seed: ['#9be07a', '#4a9a30'], trap: ['#ffffff', '#ffd0a0'], recoil: ['#ffffff', '#ffb0b0'],
        rock: ['#c8a870', '#8a7050']
    };

    // Rising red arrows (stat up) or falling blue arrows (stat down)
    BF.statFx = function (S, A, up) {
        const c = S.center(A), w = S.width(A), h = S.height(A);
        const col = up ? ['#ffffff', '#ff9a9a', '#e0352b'] : ['#ffffff', '#9ac0ff', '#3a6fd8'];
        for (let i = 0; i < 10; i++) {
            FX.particle(S, {
                x: c.x + rnd(-w / 2, w / 2), y: up ? A.y - rnd(0, h * 0.4) : S.top(A) + rnd(0, h * 0.4),
                vy: up ? -rnd(25, 45) : rnd(25, 45), life: rnd(0.5, 0.8), colors: col,
                draw(g, p) {
                    const x = Math.round(p.x), y = Math.round(p.y), d = up ? -1 : 1;
                    g.globalAlpha = Math.min(1, p.life / 0.3);
                    g.fillStyle = colorAt(p);
                    g.fillRect(x, y, 1, 4);
                    g.fillRect(x - 1, y + (d < 0 ? 1 : 2), 3, 1);
                    g.fillRect(x - 2, y + (d < 0 ? 2 : 1), 5, 1);
                    g.globalAlpha = 1;
                }
            });
        }
        return FX.add(S, { dur: 0.6, update(S, dt, e) { A.glow = Math.sin(e.t / 0.6 * Math.PI) * 0.35; A.glowColor = up ? '#ff8a8a' : '#8ab0ff'; }, end() { A.glow = 0; A.glowColor = null; } });
    };
    function colorAt(p) {
        const k = 1 - p.life / p.max;
        return p.colors[Math.min(p.colors.length - 1, Math.floor(k * p.colors.length))];
    }

    // A status condition takes hold (or shows its effect)
    BF.ailmentFx = function (S, A, kind) {
        const c = S.center(A), w = S.width(A), h = S.height(A);
        const cols = AIL_COLORS[kind] || ['#ffffff'];
        if (kind === 'slp') {
            for (let i = 0; i < 3; i++) {
                FX.particle(S, {
                    x: c.x + 6 + i * 4, y: S.top(A) + 4, vx: 6, vy: -14, life: 1.1 + i * 0.2, colors: cols, fade: true,
                    draw(g, p) {
                        const x = Math.round(p.x), y = Math.round(p.y), s = 1 + (i === 2 ? 1 : 0);
                        g.globalAlpha = Math.min(1, p.life / 0.4);
                        g.fillStyle = '#e8e8ff';
                        g.fillRect(x, y, 3 * s, s); g.fillRect(x + s, y + s, s, s); g.fillRect(x, y + 2 * s, 3 * s, s);
                        g.globalAlpha = 1;
                    }
                });
            }
        } else if (kind === 'confusion') {
            for (let i = 0; i < 4; i++) {
                const ph = i * Math.PI / 2;
                FX.particle(S, {
                    x: c.x, y: S.top(A), life: 1.2, shape: 'star', color: '#fff3a0', size: 1,
                    update(p, S, dt) { const t = (1.2 - p.life) * 6 + ph; p.x = c.x + Math.cos(t) * w * 0.4; p.y = S.top(A) - 2 + Math.sin(t) * 3; }
                });
            }
        } else if (kind === 'par') {
            FX.burst(S, c.x, c.y, { count: 14, speed: [30, 80], life: [0.15, 0.35], shape: 'spark', colors: cols, drag: 4, jitter: w * 0.6 });
        } else if (kind === 'frz') {
            FX.burst(S, c.x, c.y, { count: 14, speed: [10, 30], life: [0.5, 0.9], shape: 'star', colors: cols, drag: 3, jitter: w * 0.5 });
        } else if (kind === 'brn') {
            for (let i = 0; i < 12; i++) FX.particle(S, { x: c.x + rnd(-w / 2, w / 2), y: A.y - rnd(0, h * 0.5), vy: -rnd(20, 35), life: rnd(0.4, 0.7), shape: 'disc', size: rnd(1.5, 2.5), shrink: true, colors: cols, glow: 3 });
        } else if (kind === 'psn' || kind === 'tox') {
            for (let i = 0; i < 9; i++) FX.particle(S, { x: c.x + rnd(-w / 2, w / 2), y: c.y + rnd(0, h * 0.3), vy: -rnd(10, 22), life: rnd(0.6, 1), shape: 'bubble', size: rnd(1, 2.2), color: cols[i % 3] });
        } else {
            FX.burst(S, c.x, c.y, { count: 12, speed: [20, 50], life: [0.3, 0.6], colors: cols, drag: 3, jitter: w * 0.4 });
        }
        return FX.add(S, {
            dur: 0.6,
            update(S, dt, e) {
                const k = Math.sin(e.t / 0.6 * Math.PI);
                A.glow = k * 0.4; A.glowColor = cols[Math.min(1, cols.length - 1)];
                if (kind === 'par' || kind === 'frz') A.ox += Math.sin(e.t * 60) * 1.5 * k;
            },
            end() { A.glow = 0; A.glowColor = null; }
        });
    };

    // Status-move cast: the user glows in the move's type colour and bobs
    BF.cast = function (S, A, type, T) {
        const col = SK.TYPE_COLORS[type] || '#ffffff';
        const c = S.center(A);
        FX.burst(S, c.x, c.y, { count: 10, speed: [15, 35], life: [0.4, 0.7], shape: 'star', colors: ['#ffffff', col], drag: 3, jitter: S.width(A) * 0.5 });
        if (T) {
            const d = S.center(T);
            for (let i = 0; i < 8; i++) {
                const t0 = 0.15 + i * 0.03;
                FX.particle(S, { x: c.x, y: c.y, life: 0.5 + t0, color: col, size: 2, shape: 'disc', shrink: true,
                    update(p, S, dt) { const k = Math.min(1, Math.max(0, (0.5 + t0 - p.life) / 0.4)); p.x = lerp(c.x, d.x, k) + Math.sin(k * 9 + i) * 3; p.y = lerp(c.y, d.y, k) - Math.sin(k * Math.PI) * 14; } });
            }
        }
        return FX.add(S, {
            dur: 0.7,
            update(S, dt, e) {
                const k = Math.sin(seg(e.t, 0, 0.5) * Math.PI);
                A.glow = k * 0.45; A.glowColor = col;
                A.lift += k * 3;
                A.sy *= 1 + k * 0.05;
            },
            end() { A.glow = 0; A.glowColor = null; }
        });
    };

    // A quick extra hit (multi-hit moves) on D
    BF.quickHit = function (S, D, type, dmg, apply, crit) {
        const c = S.center(D);
        const col = SK.TYPE_COLORS[type] || '#ffffff';
        let done = false;
        return FX.add(S, {
            dur: 0.4,
            update(S, dt, e) {
                if (!done) {
                    done = true;
                    FX.burst(S, c.x, c.y, { count: 8, speed: [50, 110], life: [0.12, 0.25], shape: 'spark', colors: ['#ffffff', col], drag: 5, jitter: 6 });
                    S.shake = Math.max(S.shake, crit ? 4 : 2);
                    if (dmg > 0) S.texts.push({ x: c.x + rnd(-6, 6), y: S.top(D) - 2, text: '-' + dmg, life: 0.9, max: 0.9, color: '#ffffff', stroke: '#b81c1c', size: 10 });
                    if (apply) apply();
                }
                const k = e.t / 0.4;
                D.flash = Math.floor(k * 6) % 2 === 0 ? 0.85 : 0;
                D.ox += Math.sin(e.t * 70) * 2 * (1 - k);
            }
        });
    };

    // Damage over time / recoil / self-hit: flash + particles in the effect's colour
    BF.residual = function (S, A, kind, apply, dmgText) {
        const c = S.center(A);
        const cols = AIL_COLORS[kind] || AIL_COLORS.recoil;
        let done = false;
        return FX.add(S, {
            dur: 0.65,
            update(S, dt, e) {
                if (!done && e.t > 0.15) {
                    done = true;
                    FX.burst(S, c.x, c.y, { count: 10, speed: [15, 45], life: [0.3, 0.6], colors: cols, drag: 3, jitter: S.width(A) * 0.5 });
                    if (dmgText) S.texts.push({ x: c.x, y: S.top(A) - 2, text: dmgText, life: 0.9, max: 0.9, color: '#ffffff', stroke: '#7a1c8a', size: 9 });
                    if (apply) apply();
                }
                const k = e.t / 0.65;
                A.glow = Math.sin(k * Math.PI) * 0.5; A.glowColor = cols[1] || cols[0];
                A.ox += Math.sin(e.t * 50) * 1.5 * (1 - k);
            },
            end() { A.glow = 0; A.glowColor = null; }
        });
    };

    BF.faint = function (S, A) {
        return FX.add(S, {
            dur: 0.9,
            update(S, dt, e) {
                const p = seg(e.t, 0.15, 0.85);
                A.sink = ease.inQuad(p);
                A.alpha = 1 - p * 0.7;
                if (e.t < 0.15) A.flash = 0.6;
            },
            end() { A.hidden = true; A.sink = 0; A.alpha = 1; }
        });
    };

    BF.flee = function (S, W) {
        const dir = 1;
        return FX.add(S, {
            dur: 0.85,
            update(S, dt, e) {
                const t = e.t;
                if (t < 0.36) W.oy -= Math.abs(Math.sin((t / 0.36) * TAU)) * 5;
                const k = ease.inQuad(seg(t, 0.36, 0.85));
                W.ox += dir * k * S.VW * 0.6;
                W.alpha = 1 - k;
                if (t > 0.36 && Math.random() < dt * 40) FX.particle(S, { x: W.x + W.ox, y: W.y, vx: -30, vy: -rnd(3, 10), life: 0.4, size: 2, shape: 'disc', shrink: true, color: 'rgba(230,220,200,0.7)' });
            },
            end() { W.hidden = true; W.alpha = 1; }
        });
    };
})(window.SK);
