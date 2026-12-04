// Scene Kit - particles, ambient life (weather, critters) and small scene effects.
(function (SK) {
    'use strict';
    const { lerp, clamp, wrap, TAU } = SK;
    const FX = SK.FX = {};

    // ---------------------------------------------------------------- particles
    FX.particle = function (S, p) {
        p.life = p.max = p.life || 1;
        p.vx = p.vx || 0; p.vy = p.vy || 0;
        p.ax = p.ax || 0; p.ay = p.ay || 0;
        p.drag = p.drag != null ? p.drag : 0;
        p.size = p.size || 1;
        p.rot = p.rot || 0; p.vr = p.vr || 0;
        p.px = p.x; p.py = p.y;
        S.particles.push(p);
        return p;
    };

    FX.burst = function (S, x, y, o) {
        const n = o.count || 12;
        for (let i = 0; i < n; i++) {
            const a = o.angle != null ? o.angle + (Math.random() - 0.5) * (o.spread || TAU) : Math.random() * TAU;
            const sp = lerp(o.speed[0], o.speed[1], Math.random());
            FX.particle(S, {
                x: x + (Math.random() - 0.5) * (o.jitter || 0),
                y: y + (Math.random() - 0.5) * (o.jitter || 0),
                vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * (o.flat || 1),
                ay: o.gravity || 0, drag: o.drag != null ? o.drag : 2.5,
                life: lerp(o.life[0], o.life[1], Math.random()),
                size: o.size ? lerp(o.size[0], o.size[1], Math.random()) : 1,
                shape: o.shape || 'px', colors: o.colors, color: o.color,
                glow: o.glow, shrink: o.shrink, vr: (Math.random() - 0.5) * 12,
                ground: o.ground
            });
        }
    };

    FX.update = function (S, dt) {
        const list = S.particles;
        for (let i = list.length - 1; i >= 0; i--) {
            const p = list[i];
            p.px = p.x; p.py = p.y;
            p.vx += p.ax * dt; p.vy += p.ay * dt;
            if (p.drag) { const k = Math.exp(-p.drag * dt); p.vx *= k; p.vy *= k; }
            p.x += p.vx * dt; p.y += p.vy * dt;
            p.rot += p.vr * dt;
            if (p.ground != null && p.y > p.ground) { p.y = p.ground; p.vy *= -0.35; p.vx *= 0.6; }
            if (p.update) p.update(p, S, dt);
            p.life -= dt;
            if (p.life <= 0) list.splice(i, 1);
        }
        for (let i = S.effects.length - 1; i >= 0; i--) {
            const e = S.effects[i];
            e.t += dt;
            if (e.update) e.update(S, dt, e);
            if (e.t >= e.dur) {
                S.effects.splice(i, 1);
                if (e.end) e.end(S, e);
                if (e.resolve) e.resolve();
            }
        }
    };

    function colorOf(p) {
        if (p.colors) {
            const k = 1 - p.life / p.max;
            return p.colors[Math.min(p.colors.length - 1, Math.floor(k * p.colors.length))];
        }
        return p.color || '#ffffff';
    }

    FX.drawParticle = function (g, p) {
        const k = p.life / p.max;
        const c = colorOf(p);
        const sz = p.shrink ? Math.max(1, p.size * k) : p.size;
        const x = Math.round(p.x), y = Math.round(p.y);
        if (p.fade !== false && k < 0.35) g.globalAlpha = k / 0.35;
        if (p.glow) {
            g.save();
            g.globalCompositeOperation = 'lighter';
            const r = p.glow * (0.6 + 0.4 * k);
            const gr = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
            gr.addColorStop(0, SK.rgba(c.startsWith('#') ? c : '#ffffff', 0.45));
            gr.addColorStop(1, 'rgba(0,0,0,0)');
            g.fillStyle = gr;
            g.fillRect(p.x - r, p.y - r, r * 2, r * 2);
            g.restore();
        }
        g.fillStyle = c;
        switch (p.shape) {
            case 'disc': SK.disc(g, p.x, p.y, sz); break;
            case 'spark': {
                g.strokeStyle = c; g.lineWidth = 1;
                g.beginPath(); g.moveTo(p.px + 0.5, p.py + 0.5); g.lineTo(p.x + 0.5, p.y + 0.5); g.stroke();
                g.fillRect(x, y, 1, 1);
                break;
            }
            case 'star':
                g.fillRect(x, y - Math.round(sz), 1, Math.round(sz) * 2 + 1);
                g.fillRect(x - Math.round(sz), y, Math.round(sz) * 2 + 1, 1);
                break;
            case 'plus':
                g.fillRect(x - 1, y, 3, 1); g.fillRect(x, y - 1, 1, 3);
                break;
            case 'ring':
                g.strokeStyle = c; g.lineWidth = 1;
                g.beginPath(); g.ellipse(p.x, p.y, Math.max(0.5, p.size * (1 - k) + 1), Math.max(0.5, (p.size * (1 - k) + 1) * (p.flat || 1)), 0, 0, TAU); g.stroke();
                break;
            case 'bubble':
                g.strokeStyle = c; g.lineWidth = 1;
                g.beginPath(); g.arc(p.x, p.y, Math.max(1, sz), 0, TAU); g.stroke();
                g.fillStyle = '#ffffff'; g.fillRect(Math.round(p.x - sz * 0.4), Math.round(p.y - sz * 0.4), 1, 1);
                break;
            case 'leaf': {
                const flip = Math.sin(p.rot) > 0;
                g.fillRect(x, y, flip ? 3 : 1, flip ? 1 : 2);
                g.fillStyle = 'rgba(255,255,255,0.35)';
                g.fillRect(x, y, 1, 1);
                break;
            }
            case 'rock':
                g.fillRect(x - 1, y - 1, 3, 3);
                g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(x - 1, y - 1, 1, 1);
                break;
            default:
                g.fillRect(x, y, Math.round(sz), Math.round(sz));
        }
        g.globalAlpha = 1;
    };

    FX.drawParticles = function (g, S) {
        for (const p of S.particles) {
            if (p.draw) p.draw(g, p, S);
            else FX.drawParticle(g, p);
        }
        for (const e of S.effects) if (e.draw) e.draw(g, S, e);
    };

    // ---------------------------------------------------------------- ambient life
    const rnd = (a, b) => a + Math.random() * (b - a);
    SK.AMBIENT = {
        butterfly: {
            init(p, S) {
                p.x = rnd(0, S.VW); p.y = rnd(S.B.H + 6, S.VH * 0.72);
                p.c = ['#ffffff', '#ffe066', '#ff9a4a', '#a8d8ff'][Math.floor(Math.random() * 4)];
                p.ph = Math.random() * TAU; p.vx = rnd(-10, 10) || 6; p.depth = 0.8;
            },
            update(p, S, dt) {
                p.ph += dt;
                p.x += (p.vx + Math.sin(p.ph * 0.7) * 8) * dt;
                p.y += Math.sin(p.ph * 2.3) * 10 * dt;
                p.y = clamp(p.y, S.B.H + 4, S.VH * 0.78);
                if (Math.random() < dt * 0.2) p.vx = rnd(-12, 12);
            },
            draw(g, p, S) {
                const open = Math.sin(S.t * 18 + p.ph * 5) > 0;
                const x = Math.round(p.x), y = Math.round(p.y);
                g.fillStyle = '#2a2a2a'; g.fillRect(x, y, 1, 2);
                g.fillStyle = p.c;
                if (open) { g.fillRect(x - 2, y - 1, 2, 2); g.fillRect(x + 1, y - 1, 2, 2); }
                else { g.fillRect(x - 1, y - 2, 1, 2); g.fillRect(x + 1, y - 2, 1, 2); }
            }
        },
        pollen: {
            init(p, S) { p.x = rnd(0, S.VW); p.y = rnd(S.VH * 0.2, S.VH); p.ph = Math.random() * TAU; p.depth = rnd(0.4, 1.2); },
            update(p, S, dt) { p.y -= 4 * dt; p.x += (Math.sin(S.t + p.ph) * 4 + S.wind * 10) * dt; if (p.y < S.VH * 0.15) p.y = S.VH; },
            draw(g, p, S) {
                const a = 0.35 + 0.35 * Math.sin(S.t * 2 + p.ph);
                g.fillStyle = `rgba(255,250,200,${a.toFixed(2)})`;
                g.fillRect(Math.round(p.x), Math.round(p.y), 1, 1);
            }
        },
        leaf: {
            init(p, S, first) {
                p.x = rnd(-20, S.VW); p.y = first ? rnd(0, S.VH) : rnd(-20, -2);
                p.c = ['#d88a2a', '#e8c040', '#8aa83a', '#c8582a'][Math.floor(Math.random() * 4)];
                p.ph = Math.random() * TAU; p.vy = rnd(10, 18); p.depth = rnd(0.6, 1.3);
            },
            update(p, S, dt) {
                p.ph += dt * 2;
                p.y += p.vy * dt;
                p.x += (Math.sin(p.ph) * 14 + S.wind * 30 + 4) * dt;
                if (p.y > S.VH + 4) this.init(p, S, false);
            },
            draw(g, p, S) {
                const flip = Math.sin(p.ph * 1.7) > 0;
                g.fillStyle = p.c;
                g.fillRect(Math.round(p.x), Math.round(p.y), flip ? 3 : 1, flip ? 1 : 2);
            }
        },
        mote: {
            init(p, S) {
                p.x = rnd(0, S.VW); p.y = rnd(S.VH * 0.1, S.VH * 0.9); p.ph = Math.random() * TAU; p.depth = rnd(0.5, 1.2);
                p.c = S.biomeId === 'cave' ? (Math.random() < 0.5 ? '#8ff0ff' : '#ffaaf6') : S.biomeId === 'hollow' ? (Math.random() < 0.6 ? '#ff6a8a' : '#b48aff') : '#fff4b0';
            },
            update(p, S, dt) { p.x += Math.sin(S.t * 0.4 + p.ph) * 3 * dt; p.y += Math.cos(S.t * 0.3 + p.ph) * 3 * dt - 1 * dt; if (p.y < 0) p.y = S.VH; },
            draw(g, p, S) {
                const a = 0.25 + 0.5 * (0.5 + 0.5 * Math.sin(S.t * 1.5 + p.ph * 3));
                g.fillStyle = SK.rgba(p.c, a);
                g.fillRect(Math.round(p.x), Math.round(p.y), 1, 1);
                if (a > 0.6) { g.fillStyle = SK.rgba(p.c, a * 0.3); g.fillRect(Math.round(p.x) - 1, Math.round(p.y), 3, 1); g.fillRect(Math.round(p.x), Math.round(p.y) - 1, 1, 3); }
            }
        },
        gull: {
            init(p, S, first) { p.x = first ? rnd(0, S.VW) : -10; p.y = rnd(S.B.H * 0.25, S.B.H * 0.8); p.vx = rnd(12, 24); p.ph = Math.random() * TAU; p.depth = 0.1; },
            update(p, S, dt) { p.x += p.vx * dt; p.y += Math.sin(S.t + p.ph) * 3 * dt; if (p.x > S.VW + 10) this.init(p, S, false); },
            draw(g, p, S) {
                const up = Math.sin(S.t * 7 + p.ph) > 0;
                const x = Math.round(p.x), y = Math.round(p.y);
                g.fillStyle = '#ffffff';
                g.fillRect(x, y, 1, 1);
                if (up) { g.fillRect(x - 2, y - 1, 2, 1); g.fillRect(x + 1, y - 1, 2, 1); }
                else { g.fillRect(x - 2, y, 2, 1); g.fillRect(x + 1, y, 2, 1); g.fillRect(x - 3, y + 1, 1, 1); g.fillRect(x + 3, y + 1, 1, 1); }
                g.fillStyle = '#8a9aa8'; g.fillRect(x, y + 1, 1, 1);
            }
        },
        snow: {
            init(p, S, first) {
                p.layer = Math.random(); // 0 far .. 1 near
                p.x = rnd(-10, S.VW + 10); p.y = first ? rnd(0, S.VH) : rnd(-10, -1);
                p.vy = lerp(10, 30, p.layer); p.ph = Math.random() * TAU; p.depth = lerp(0.3, 1.4, p.layer);
                p.s = p.layer > 0.85 ? 2 : 1;
            },
            update(p, S, dt) {
                p.y += p.vy * dt;
                p.x += (Math.sin(S.t * 1.3 + p.ph) * 6 + S.wind * 25 - 3) * dt;
                if (p.y > S.VH + 2) this.init(p, S, false);
                if (p.x < -12) p.x += S.VW + 20; else if (p.x > S.VW + 12) p.x -= S.VW + 20;
            },
            draw(g, p) {
                g.fillStyle = p.layer < 0.35 ? 'rgba(255,255,255,0.6)' : '#ffffff';
                g.fillRect(Math.round(p.x), Math.round(p.y), p.s, p.s);
            }
        },
        dust: {
            init(p, S) { p.x = rnd(0, S.VW); p.y = rnd(S.B.H - 20, S.VH); p.ph = Math.random() * TAU; p.vx = rnd(4, 12); p.depth = rnd(0.5, 1.2); },
            update(p, S, dt) { p.x += (p.vx + S.wind * 20) * dt; p.y += Math.sin(S.t + p.ph) * 2 * dt; if (p.x > S.VW + 2) p.x = -2; },
            draw(g, p, S) {
                g.fillStyle = `rgba(255,220,170,${(0.3 + 0.3 * Math.sin(S.t * 2 + p.ph)).toFixed(2)})`;
                g.fillRect(Math.round(p.x), Math.round(p.y), 1, 1);
            }
        },
        firefly: {
            init(p, S) { p.x = rnd(0, S.VW); p.y = rnd(S.B.H - 10, S.VH * 0.95); p.ph = Math.random() * TAU; p.depth = rnd(0.6, 1.2); p.dir = Math.random() * TAU; },
            update(p, S, dt) {
                p.dir += (Math.random() - 0.5) * 4 * dt;
                p.x += Math.cos(p.dir) * 6 * dt; p.y += Math.sin(p.dir) * 4 * dt;
                if (p.y < S.B.H - 20 || p.y > S.VH) p.dir += Math.PI;
                if (p.x < -5) p.x = S.VW + 4; else if (p.x > S.VW + 5) p.x = -4;
            },
            draw(g, p, S) {
                const a = clamp(Math.sin(S.t * 1.8 + p.ph) * 0.8 + 0.3, 0, 1);
                if (a <= 0.02) return;
                g.save();
                g.globalCompositeOperation = 'lighter';
                const gr = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, 6);
                gr.addColorStop(0, `rgba(210,255,120,${(a * 0.55).toFixed(2)})`);
                gr.addColorStop(1, 'rgba(210,255,120,0)');
                g.fillStyle = gr;
                g.fillRect(p.x - 6, p.y - 6, 12, 12);
                g.restore();
                g.fillStyle = `rgba(240,255,170,${a.toFixed(2)})`;
                g.fillRect(Math.round(p.x), Math.round(p.y), 1, 1);
            }
        },
        rain: {
            init(p, S, first) {
                p.layer = Math.random();
                p.x = rnd(-20, S.VW + 20); p.y = first ? rnd(-10, S.VH) : rnd(-30, -5);
                p.vy = lerp(160, 260, p.layer); p.len = Math.round(lerp(3, 7, p.layer));
                p.hit = lerp(S.B.H + 4, S.VH + 5, Math.pow(Math.random(), 0.7)); p.depth = lerp(0.3, 1.3, p.layer);
            },
            update(p, S, dt) {
                p.y += p.vy * dt;
                p.x += (-p.vy * 0.18 + S.wind * 30) * dt;
                if (p.y > p.hit) {
                    if (p.hit < S.VH && Math.random() < 0.6) {
                        FX.particle(S, { x: p.x, y: p.hit, vx: -8, vy: -14, ay: 60, life: 0.18, color: 'rgba(210,225,240,0.8)' });
                        FX.particle(S, { x: p.x, y: p.hit, vx: 8, vy: -12, ay: 60, life: 0.18, color: 'rgba(210,225,240,0.8)' });
                    }
                    this.init(p, S, false);
                }
            },
            draw(g, p) {
                g.strokeStyle = `rgba(200,220,240,${lerp(0.25, 0.6, p.layer).toFixed(2)})`;
                g.lineWidth = 1;
                g.beginPath();
                g.moveTo(Math.round(p.x) + 0.5, Math.round(p.y) + 0.5);
                g.lineTo(Math.round(p.x + p.len * 0.18) + 0.5, Math.round(p.y - p.len) + 0.5);
                g.stroke();
            }
        },
        drip: {
            init(p, S) { p.x = rnd(10, S.VW - 10); p.y = rnd(S.VH * 0.04, S.VH * 0.14); p.vy = 0; p.wait = rnd(0.5, 4); p.hit = rnd(S.B.H + 10, S.VH * 0.95); p.depth = 0.5; },
            update(p, S, dt) {
                if (p.wait > 0) { p.wait -= dt; return; }
                p.vy += 260 * dt; p.y += p.vy * dt;
                if (p.y > p.hit) {
                    FX.particle(S, { x: p.x, y: p.hit, size: 4, shape: 'ring', flat: 0.3, life: 0.45, color: 'rgba(150,230,255,0.7)' });
                    this.init(p, S);
                }
            },
            draw(g, p) {
                g.fillStyle = 'rgba(160,230,255,0.85)';
                g.fillRect(Math.round(p.x), Math.round(p.y), 1, p.wait > 0 ? 1 : 2);
            }
        }
    };

    // ---------------------------------------------------------------- small scene effects
    FX.add = function (S, e) {
        e.t = 0;
        return new Promise(resolve => { e.resolve = resolve; S.effects.push(e); });
    };

    FX.sparkle = function (S, x, y, colors = ['#ffffff', '#fff3a0', '#ffe066']) {
        FX.burst(S, x, y, { count: 10, speed: [10, 35], life: [0.4, 0.8], shape: 'star', colors, size: [1, 2], drag: 3, jitter: 4 });
    };

    FX.heal = function (S, A) {
        const c = S.center(A), w = S.width(A);
        let acc = 0;
        S.groundGlow(A, '#8affc0', 1.4);
        return FX.add(S, {
            dur: 1.4,
            update(S, dt, e) {
                acc += dt;
                while (acc > 0.05 && e.t < 1.1) {
                    acc -= 0.05;
                    FX.particle(S, {
                        x: c.x + (Math.random() - 0.5) * w, y: A.y - Math.random() * 6, vy: -rnd(14, 26), vx: 0,
                        life: rnd(0.6, 1), shape: Math.random() < 0.5 ? 'plus' : 'star', size: 1,
                        colors: ['#ffffff', '#b8ffd8', '#7ff0b0', '#ff9ad5']
                    });
                }
                A.glow = Math.sin(Math.min(1, e.t / 1.3) * Math.PI) * 0.45;
            },
            end() { A.glow = 0; }
        });
    };

    FX.levelUp = function (S, A) {
        const c = S.center(A);
        S.groundGlow(A, '#ffe066', 1.5);
        FX.burst(S, c.x, c.y, { count: 22, speed: [30, 70], life: [0.5, 0.9], shape: 'star', colors: ['#ffffff', '#fff3a0', '#ffc840'], drag: 3 });
        S.texts.push({ x: c.x, y: S.top(A) - 4, text: 'LEVEL UP!', life: 1.6, max: 1.6, color: '#ffe066', stroke: '#6a3a00', size: 9 });
        let acc = 0;
        return FX.add(S, {
            dur: 1.4,
            update(S, dt, e) {
                acc += dt;
                while (acc > 0.06 && e.t < 1.1) { acc -= 0.06; FX.particle(S, { x: c.x + (Math.random() - 0.5) * S.width(A), y: A.y, vy: -rnd(30, 50), life: 0.8, shape: 'px', colors: ['#ffffff', '#ffe066', '#ffb020'] }); }
                A.glow = Math.sin(Math.min(1, e.t / 1.3) * Math.PI) * 0.6;
                A.glowColor = '#fff2a0';
            },
            end() { A.glow = 0; A.glowColor = null; }
        });
    };

    FX.emote = function (S, A, text, dur = 1.1) {
        S.bubbles = S.bubbles.filter(b => b.actor !== A);
        S.bubbles.push({ actor: A, text, life: dur, max: dur });
    };

    FX.birds = function (S) {
        const n = 4 + Math.floor(Math.random() * 3);
        const y0 = S.B.H * rnd(0.25, 0.55);
        for (let i = 0; i < n; i++) {
            FX.particle(S, {
                x: -10 - i * 7, y: y0 + (i % 2) * 4 + i, vx: 42, life: (S.VW + 60) / 42, fade: false, ph: Math.random() * TAU,
                update(p, S, dt) { p.y += Math.sin(S.t * 2 + p.ph) * 4 * dt; },
                shape: 'bird'
            }).draw = drawBird;
        }
    };
    function drawBird(g, p, S) {
        const up = Math.sin(S.t * 10 + p.ph) > 0;
        const x = Math.round(p.x), y = Math.round(p.y);
        g.fillStyle = '#6a4a3a';
        g.fillRect(x, y, 2, 1);
        if (up) { g.fillRect(x - 2, y - 1, 2, 1); g.fillRect(x + 2, y - 1, 2, 1); }
        else { g.fillRect(x - 2, y + 1, 2, 1); g.fillRect(x + 2, y + 1, 2, 1); }
        g.fillStyle = '#f0c060'; g.fillRect(x + 2, y, 1, 1);
    }

    FX.breeze = function (S) {
        const colors = S.biomeId === 'snow' ? ['#ffffff'] : S.biomeId === 'canyon' ? ['#d8a860', '#b88040'] : ['#8ad66a', '#ffd84a', '#ff9ad5', '#ffffff'];
        for (let i = 0; i < 18; i++) {
            FX.particle(S, {
                x: -rnd(0, 60), y: rnd(S.B.H, S.VH * 0.95), vx: rnd(70, 120), vy: rnd(-8, 8),
                life: rnd(2, 3), shape: 'leaf', color: colors[Math.floor(Math.random() * colors.length)], vr: 10, fade: false,
                update(p, S, dt) { p.vy += Math.sin(S.t * 6 + p.x * 0.1) * 30 * dt; }
            });
        }
        return FX.add(S, { dur: 2.2, update(S, dt, e) { S.gust = Math.sin(Math.min(1, e.t / 2.2) * Math.PI) * 1.4; }, end(S) { S.gust = 0; } });
    };

    FX.spawnTumbleweed = function (S) {
        if (S.mode !== 'explore') return;
        const B = S.B;
        const gy = Math.round(B.GH * (0.2 + Math.random() * 0.15));
        const r = Math.max(4, Math.round(B.VH * 0.025));
        const baseY = B.H + gy;
        const dir = Math.random() < 0.5 ? 1 : -1;
        const tw = { x: dir > 0 ? -r * 2 : S.VW + r * 2, rot: 0, hop: 0 };
        FX.add(S, {
            dur: 6,
            update(S, dt, e) {
                tw.x += dir * 45 * dt - S.camDX * B.pAt(gy);
                tw.rot += dir * dt * 6;
                tw.hop = Math.abs(Math.sin(e.t * 4.2)) * r * 0.9;
                if (Math.random() < dt * 8 && tw.hop < 1.5) FX.particle(S, { x: tw.x, y: baseY, vx: -dir * 10, vy: -6, life: 0.4, color: 'rgba(230,180,120,0.7)', size: 2 });
            },
            draw(g) {
                g.fillStyle = 'rgba(60,20,10,0.25)';
                SK.ellipse(g, tw.x, baseY, r * (1 - tw.hop / (r * 2)), 1.5);
                g.strokeStyle = '#a8783a';
                g.lineWidth = 1;
                const cx = tw.x, cy = baseY - r - tw.hop;
                for (let i = 0; i < 5; i++) {
                    g.beginPath();
                    g.ellipse(cx, cy, r, r * 0.55, tw.rot + i * 0.63, 0, TAU);
                    g.stroke();
                }
            }
        });
    };
})(window.SK);
