// Pixel-art UI icons in a classic handheld style (16x16, drawn as crisp SVG).
// Use <span class="ico" data-icon="ball"></span> in HTML (Icons.mount fills them)
// or Icons.svg('ball') in rendered strings.
window.Icons = (function () {
    'use strict';
    const PAL = {
        k: '#1d1b26', w: '#ffffff', W: '#d9deea', r: '#e8433a', R: '#a8262a', y: '#ffd23f', Y: '#d39a14',
        b: '#3d7be6', B: '#24479a', g: '#5cc35a', G: '#2f8a3a', o: '#f58a2c', O: '#c4561a', s: '#c9cfdc', S: '#8b93a6',
        p: '#a56bff', P: '#6b3fc4', n: '#c08550', N: '#7a4a28', c: '#8fe0ff', C: '#3aa6d8', l: '#fff2c8', L: '#e6cf8e', m: '#ff9cc8', e: '#a8e67e'
    };

    // Hand-placed grids ('.' is transparent)
    const GRIDS = {
        ball: [
            '.....kkkkkk.....', '...kkrrrrrrkk...', '..krrwwrrrrrrk..', '.krwwrrrrrrrrrk.',
            '.krwrrrrrrrrrRk.', 'krrrrrrrrrrrrRRk', 'krrrrrkkkkrrRRRk', 'kkkkkkwwwwkkkkkk',
            'kkkkkkwwwwkkkkkk', 'kwwwwwkkkkwwwwWk', 'kwwwwwwwwwwwwWWk', '.kwwwwwwwwwwwWk.',
            '.kwwwwwwwwwwWWk.', '..kwwwwwwwwWWk..', '...kkWWWWWWkk...', '.....kkkkkk.....'
        ],
        bag: [
            '................', '......kkkk......', '.....kNNNNk.....', '....kN....Nk....',
            '..kkkkkkkkkkkk..', '.kyyyyyyyyyyyyk.', '.kyyyyyyyyyyyyk.', '.kYYYYYYYYYYYYk.',
            '.kkkkkkkkkkkkkk.', '.kyyyykrrkyyyyk.', '.kyyyykrrkyyyyk.', '.kyyyyykkyyyyyk.',
            '.kyyyyyyyyyyyyk.', '.kYYYYYYYYYYYYk.', '..kkkkkkkkkkkk..', '................'
        ],
        dex: [
            '..kkkkkkkkkkkk..', '.krrrrrrrrrrrrk.', '.krkkkrrrkrkrrk.', '.krkcckrrrrrrrk.',
            '.krkcbkrrrrrrrk.', '.krkkkrrrrrrrrk.', '.krrrrrrrrrrrrk.', '.krkkkkkkkkkkrk.',
            '.krkggggggggkrk.', '.krkgGggggggkrk.', '.krkggggggggkrk.', '.krkkkkkkkkkkrk.',
            '.krrrrrrrrrrrrk.', '.krRRkrrrrkkkrk.', '.kRRRRRRRRRRRRk.', '..kkkkkkkkkkkk..'
        ],
        card: [
            '................', '................', 'kkkkkkkkkkkkkkkk', 'kbbbbbbbbbbbbbbk',
            'kbkkkkbwwwwwwwbk', 'kbkllkbbbbbbbbbk', 'kbkllkbwwwwwbbbk', 'kbkrrkbbbbbbbbbk',
            'kbkkkkbwwwwwwbbk', 'kbbbbbbbbbbbbbbk', 'kbyyyyyyyyyyyybk', 'kbykykykykykyybk',
            'kbbbbbbbbbbbbbbk', 'kkkkkkkkkkkkkkkk', '................', '................'
        ],
        journal: [
            '................', '..kkkkkkkkkkk...', '.kNnnnnnnnnnnk..', '.kNnnnnnnnnnnk..',
            '.kNnnnnyynnnnk..', '.kNnnnyyyynnnk..', '.kNnyyyyyyyynk..', '.kNnnyyyyyynnk..',
            '.kNnnyynnyynnk..', '.kNnnnnnnnnnnk..', '.kNnnnnnnnnnnk..', '.kNkkkkkkkkkkkk.',
            '.kNlllllllllllk.', '.kNkkkkkkkkkkkk.', '..kk............', '................'
        ],
        center: [
            '................', '....kkkkkkkk....', '...krrrrrrrrk...', '..krrrkkkkrrrk..',
            '.krrrkwwwwkrrrk.', 'kkkkkkkkkkkkkkkk', '.kwwwwwwwwwwwwk.', '.kwccwwwwwwccwk.',
            '.kwccwwwwwwccwk.', '.kwwwwkkkkwwwwk.', '.kwwwwkcckwwwwk.', '.kWWWWkcckWWWWk.',
            '.kWWWWkcckWWWWk.', 'kkkkkkkkkkkkkkkk', '................', '................'
        ],
        mart: [
            '................', '..kkkkkkkkkkkk..', '.kbwbwbwbwbwbwk.', 'kbwbwbwbwbwbwbwk',
            'kkkkkkkkkkkkkkkk', '.kwwwwwwwwwwwwk.', '.kwkkkkwwwkkkwk.', '.kwkcckwwwkckwk.',
            '.kwkkkkwwwkckwk.', '.kwwwwwwwwkckwk.', '.kbbbbbbbbkkkbk.', '.kbbbbbbbbbbbbk.',
            '.kBBBBBBBBBBBBk.', 'kkkkkkkkkkkkkkkk', '................', '................'
        ],
        pc: [
            '................', '.kkkkkkkkkkkkkk.', '.ksssssssssssSk.', '.kskkkkkkkkkkSk.',
            '.kskccckkccckSk.', '.kskcckrrkcckSk.', '.kskcckkkkcckSk.', '.kskcckwwkcckSk.',
            '.kskccckkccckSk.', '.kskkkkkkkkkkSk.', '.ksssssssssssSk.', '.kkkkkkkkkkkkkk.',
            '......kSSk......', '....kkkkkkkk....', '....ksssssSk....', '....kkkkkkkk....'
        ],
        trade: [
            '................', '....k...........', '...kbk..........', '..kbbkkkkkkkkk..',
            '.kbbbbbbbbbbbbk.', '..kbbkkkkkkkkk..', '...kbk..........', '....k...........',
            '...........k....', '..........krk...', '..kkkkkkkkkrrk..', '.krrrrrrrrrrrrk.',
            '..kkkkkkkkkrrk..', '..........krk...', '...........k....', '................'
        ],
        save: [
            '................', '.kkkkkkkkkkkkk..', '.krkssssssskrrk.', '.krkssssskskrrk.',
            '.krkssssskskrrk.', '.krkkkkkkkkkrrk.', '.krrrrrrrrrrrrk.', '.krkkkkkkkkkkrk.',
            '.krkwwwwwwwwkrk.', '.krkwwkkkkwwkrk.', '.krkwkrrrrkwkrk.', '.krkwwkkkkwwkrk.',
            '.krkwwwwwwwwkrk.', '.kkkkkkkkkkkkkk.', '................', '................'
        ],
        // Region map: one glyph per area, plus the lock for unexplored places
        'a-meadow': [
            '................', '.......kk.......', '......krrk......', '.....krrrrk.....',
            '....krrrrrrk....', '...krrrrrrrrk...', '..krrrrrrrrrrk..', '.kRRRRRRRRRRRRk.',
            '.kkkkkkkkkkkkkk.', '..kwwwwwwwwwwk..', '..kwccwwwwccwk..', '..kwccwnnwccwk..',
            '..kwwwwnnwwwwk..', '..kWWWWnnWWWWk..', '..kkkkkkkkkkkk..', '................'
        ],
        'a-coast': [
            '.......kk.......', '......kyyk......', '.....kkkkkk.....', '......kwwk......',
            '......krrk......', '......krrk......', '.....kwwwwk.....', '.....kwwwwk.....',
            '.....krrrrk.....', '.....krrrrk.....', '....kwwwwwwk....', '....kwwwwwwk....',
            '...kSSSSSSSSk...', '..kSsSSsSSSsSk..', '.kcccccccccccck.', '.kkkkkkkkkkkkkk.'
        ],
        'a-canyon': [
            '................', '.kkkkkkkkkkkkkk.', '.kllllllllllllk.', '.kLLLLLLLLLLLLk.',
            '.kkkkkkkkkkkkkk.', '..klLk....klLk..', '..klLk....klLk..', '..klLk.kk.klLk..',
            '..klLkkppkklLk..', '..klLkkpPkklLk..', '..klLk.kk.klLk..', '..klLk....klLk..',
            '.klllLk..klllLk.', '.kkkkkk..kkkkkk.', '.kOOOOOOOOOOOOk.', '.kkkkkkkkkkkkkk.'
        ],
        'a-hollow': [
            '................', '..k..k....k..k..', '...kk.k..k.kk...', '....kk.kk.kk....',
            '.....kkPPkk.....', '......kPPk......', '..kk..kPPk..kk..', '..krk.kPPk.krk..',
            '..kkk.kPPk.kkk..', '......kPPk......', '.....kPPPPk.....', '....kPPkkPPk....',
            '...kPPk..kPPk...', '.kkkkkkkkkkkkkk.', '.kppppppppppppk.', '.kkkkkkkkkkkkkk.'
        ],
        lock: [
            '................', '.....kkkkkk.....', '....kSSSSSSk....', '....kSkkkkSk....',
            '....kSk..kSk....', '....kSk..kSk....', '..kkkkkkkkkkkk..', '..kyyyyyyyyyyk..',
            '..kyyyyyyyyyyk..', '..kyyyykkyyyyk..', '..kyyyykkyyyyk..', '..kYYYYYYYYYYk..',
            '..kYYYYYYYYYYk..', '..kkkkkkkkkkkk..', '................', '................'
        ],
        run: [
            '................', '................', '................', '....kkkk........',
            '...kbbbbk.......', 'SS.kbwbbk.......', '...kbbwbbkk.....', 'SS.kbbbwbbbkk...',
            '..kbbbbbbbbbbk..', 'SSkbbbbbbbbbbbk.', '..kwwwwwwwwwwwk.', '...kkkkkkkkkkkk.',
            '................', '................', '................', '................'
        ]
    };

    // Small pixel canvas for the procedural ones (auto-outlined)
    function Pix() { this.g = Array.from({ length: 16 }, () => Array(16).fill('.')); }
    Pix.prototype = {
        set(x, y, c) { if (x >= 0 && y >= 0 && x < 16 && y < 16) this.g[y][x] = c || '.'; },
        get(x, y) { return x >= 0 && y >= 0 && x < 16 && y < 16 ? this.g[y][x] : '.'; },
        rect(x, y, w, h, c) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, c); },
        each(test, c) { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) if (test(x + 0.5, y + 0.5, x, y)) this.set(x, y, c); },
        disc(cx, cy, r, c) { this.each((x, y) => (x - cx) ** 2 + (y - cy) ** 2 <= r * r, c); },
        ellipse(cx, cy, rx, ry, c) { this.each((x, y) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1, c); },
        poly(pts, c) {
            this.each((x, y) => {
                let inside = false;
                for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
                    const [xi, yi] = pts[i], [xj, yj] = pts[j];
                    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
                }
                return inside;
            }, c);
        },
        line(x0, y0, x1, y1, c, w = 1) {
            const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) * 2 || 1;
            for (let i = 0; i <= n; i++) this.rect(Math.round(x0 + (x1 - x0) * i / n), Math.round(y0 + (y1 - y0) * i / n), w, w, c);
        },
        recolor(test, c) { this.each((x, y, ix, iy) => this.g[iy][ix] !== '.' && test(ix, iy, this.g[iy][ix]), c); },
        outline() {
            const src = this.g.map(r => r.slice());
            for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
                if (src[y][x] !== '.') continue;
                const n = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => { const v = (src[y + dy] || [])[x + dx]; return v && v !== '.' && v !== 'k'; });
                if (n) this.g[y][x] = 'k';
            }
        }
    };

    const DRAW = {
        'a-forest'(p) {
            p.disc(8, 6.5, 5.6, 'g');
            p.recolor((x, y) => x + y > 15, 'G');
            p.set(5, 4, 'e'); p.set(6, 3, 'e'); p.set(5, 5, 'e'); p.set(7, 3, 'e'); p.set(4, 6, 'e');
            p.rect(7, 11, 2, 4, 'N');
        },
        'a-marsh'(p) {
            p.disc(5.5, 7, 3, 'W'); p.disc(9.5, 5.5, 3.8, 'W'); p.disc(12.2, 7.6, 2.6, 'W'); p.rect(4, 7, 10, 3, 'W');
            p.recolor((x, y) => y >= 8, 'S');
            p.poly([[9, 9], [6, 13.5], [8.2, 13.5], [6.5, 16], [11.5, 11], [9.2, 11], [11, 9]], 'y');
        },
        'a-snow'(p) {
            p.line(7, 1, 7, 13, 'c'); p.line(2, 4, 12, 10, 'c'); p.line(2, 10, 12, 4, 'c');
            p.set(6, 3, 'c'); p.set(8, 3, 'c'); p.set(6, 11, 'c'); p.set(8, 11, 'c');
            p.rect(6, 6, 3, 3, 'w');
            [[7, 1], [7, 13], [2, 4], [12, 10], [2, 10], [12, 4]].forEach(([x, y]) => p.set(x, y, 'w'));
        },
        'a-night'(p) {
            p.disc(7.5, 8, 6, 'y');
            p.disc(10.6, 5.6, 5, null);
            p.recolor((x, y) => x + y > 15, 'Y');
            p.set(12, 12, 'w'); p.set(11, 12, 'l'); p.set(13, 12, 'l'); p.set(12, 11, 'l'); p.set(12, 13, 'l');
        },
        'a-cave'(p) {
            p.poly([[9, 0.5], [13, 4.5], [12, 14.5], [6, 14.5], [5, 4.5]], 'p');
            p.recolor((x, y) => x >= 9, 'P');
            p.rect(7, 4, 1, 8, 'm');
            p.poly([[3, 7], [5, 9], [5, 14.5], [1.5, 14.5], [1, 9]], 'c');
            p.recolor((x, y, v) => v === 'c' && x >= 3, 'C');
        },
        shiny(p) {
            p.poly([[8, 0.5], [9.6, 6.4], [15.5, 8], [9.6, 9.6], [8, 15.5], [6.4, 9.6], [0.5, 8], [6.4, 6.4]], 'y');
            p.recolor((x, y) => x + y > 16, 'Y');
            p.rect(7, 6, 2, 3, 'w');
            p.set(13, 2, 'y'); p.set(12, 2, 'w'); p.set(13, 1, 'w');
        },
        flag(p) {
            p.rect(3, 1, 2, 14, 'S'); p.rect(3, 1, 1, 14, 'W');
            p.poly([[5, 1.5], [15, 5.2], [5, 9]], 'y');
            p.recolor((x, y, v) => v === 'y' && y >= 6, 'Y');
            p.set(7, 5, 'r'); p.set(8, 5, 'r'); p.set(8, 4, 'r'); p.set(8, 6, 'r'); p.set(9, 5, 'r');
            p.rect(1, 14, 6, 1, 'S');
        },
        check(p) {
            p.disc(8, 8, 7, 'g');
            p.recolor((x, y) => x + y > 17, 'G');
            p.line(4, 8, 7, 11, 'w', 2);
            p.line(7, 11, 11, 5, 'w', 2);
        },
        mail(p) {
            p.rect(1, 3, 14, 10, 'w');
            p.recolor((x, y) => y >= 11, 'W');
            p.line(1, 3, 7, 8, 'S'); p.line(14, 3, 8, 8, 'S');
            p.rect(7, 7, 2, 2, 'r');
        },
        alert(p) {
            p.ellipse(8, 7, 7, 6, 'w');
            p.poly([[3, 10], [2, 15.5], [8, 12]], 'w');
            p.recolor((x, y) => y >= 11, 'W');
            p.rect(7, 2, 2, 6, 'p'); p.rect(7, 9, 2, 2, 'p');
        },
        gear(p) {
            p.disc(8, 8, 5, 's');
            for (let i = 0; i < 8; i++) {
                const a = (i * Math.PI) / 4;
                p.rect(Math.round(8 + Math.cos(a) * 5.4 - 1), Math.round(8 + Math.sin(a) * 5.4 - 1), 2, 2, 's');
            }
            p.recolor((x, y) => x + y > 17, 'S');
            p.disc(8, 8, 2, null);
        },
        egg(p) {
            p.ellipse(8, 8.6, 5.2, 6.4, 'l');
            p.recolor((x, y) => x + y > 18, 'L');
            p.disc(5.6, 7.2, 1.5, 'g'); p.disc(10.4, 10.6, 1.8, 'g'); p.disc(6.4, 12.4, 1.1, 'g'); p.disc(10.2, 5.2, 1, 'g');
            p.set(5, 4, 'w'); p.set(6, 3, 'w');
        },
        search(p) {
            p.line(10, 10, 13, 13, 'N', 2);
            p.disc(6.5, 6.5, 4.6, 's');
            p.disc(6.5, 6.5, 3.3, 'c');
            p.set(5, 4, 'w'); p.set(4, 5, 'w'); p.set(5, 5, 'w');
            p.set(8, 9, 'C'); p.set(9, 8, 'C');
        },
        fight(p) {
            const pts = [];
            for (let i = 0; i < 16; i++) { const a = (i * Math.PI) / 8 - Math.PI / 2, r = i % 2 ? 3.4 : 7; pts.push([8 + Math.cos(a) * r, 8 + Math.sin(a) * r]); }
            p.poly(pts, 'o');
            p.poly(pts.map(([x, y]) => [8 + (x - 8) * 0.55, 8 + (y - 8) * 0.55]), 'y');
            p.set(7, 6, 'w'); p.set(8, 6, 'w');
        },
        explore(p) {
            const blade = (x, h, c) => p.poly([[x, 15], [x + 3.2, 15], [x + 1.4, 15 - h]], c);
            blade(1, 9, 'G'); blade(4, 12, 'g'); blade(7, 8, 'G'); blade(9, 13, 'g'); blade(12, 9, 'G');
            p.rect(1, 13, 14, 2, 'G');
            p.set(5, 7, 'w'); p.set(10, 6, 'w');
        },
        map(p) {
            p.rect(1, 3, 14, 11, 'l');
            p.rect(5, 3, 1, 11, 'L'); p.rect(10, 3, 1, 11, 'L');
            p.disc(4, 10, 2.6, 'g'); p.disc(9, 7, 2.4, 'g'); p.rect(11, 9, 3, 4, 'c');
            [[3, 6], [5, 5], [7, 6], [9, 10], [11, 11]].forEach(([x, y]) => p.set(x, y, 'r'));
            p.disc(12, 4.5, 2.2, 'r'); p.set(11, 4, 'w'); p.rect(12, 6, 1, 2, 'R');
        },
        chat(p) {
            p.rect(4, 3, 8, 12, 'b');
            p.rect(5, 4, 6, 5, 'c');
            p.rect(5, 10, 2, 1, 'w'); p.rect(9, 10, 2, 1, 'w'); p.rect(5, 12, 2, 1, 'w'); p.rect(9, 12, 2, 1, 'w');
            p.rect(11, 0, 1, 3, 'S');
            p.recolor((x, y, c) => c === 'b' && x >= 10, 'B');
            p.set(6, 5, 'w');
        },
        auto(p) {
            p.poly([[1.5, 3], [1.5, 13], [8, 8]], 'y');
            p.poly([[8, 3], [8, 13], [14.5, 8]], 'y');
            p.recolor((x, y, c) => c === 'y' && y >= 9, 'Y');
        },
        guide(p) {
            p.poly([[8, 1], [14.5, 7], [8, 15], [1.5, 7]], 'p');
            p.recolor((x, y) => x >= 8, 'P');
            p.poly([[8, 1], [11.5, 4.5], [4.5, 4.5]], 'm');
            p.set(5, 6, 'w'); p.set(6, 5, 'w'); p.set(7, 4, 'w');
        },
        badge(p) {
            const pts = [];
            for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4 + Math.PI / 8; pts.push([8 + Math.cos(a) * 6.6, 8 + Math.sin(a) * 6.6]); }
            p.poly(pts, 'y');
            p.recolor((x, y) => x + y > 17, 'Y');
            p.poly([[8, 4], [12, 8], [8, 12], [4, 8]], 'o');
            p.set(5, 4, 'w'); p.set(4, 5, 'w');
        },
        potion(p) {
            p.rect(4, 6, 8, 9, 'p');
            p.rect(5, 9, 6, 3, 'w');
            p.rect(6, 4, 4, 2, 's');
            p.rect(5, 2, 6, 2, 'S');
            p.rect(11, 2, 2, 1, 'S');
            p.recolor((x, y, c) => c === 'p' && x >= 10, 'P');
            p.set(5, 7, 'm');
        },
        fullheal(p) {
            DRAW.potion(p);
            p.recolor((x, y, c) => c === 'p', 'y');
            p.recolor((x, y, c) => c === 'P', 'Y');
            p.recolor((x, y, c) => c === 'm', 'w');
        },
        party(p) {
            const mini = (cx, cy) => {
                p.disc(cx, cy, 3.4, 'w');
                p.each((x, y) => (x - cx) ** 2 + (y - cy) ** 2 <= 3.4 ** 2 && y < cy, 'r');
                p.rect(Math.round(cx - 3), Math.round(cy - 0.5), 6, 1, 'k');
                p.disc(cx, cy, 1.1, 'w');
            };
            mini(8, 4.5); mini(4, 11); mini(12, 11);
        },
        heart(p) {
            p.disc(5.5, 6, 3.2, 'm'); p.disc(10.5, 6, 3.2, 'm');
            p.poly([[2.4, 7], [13.6, 7], [8, 14]], 'm');
            p.recolor((x, y) => x + y > 16, 'r');
            p.set(4, 4, 'w'); p.set(5, 4, 'w');
        },
        stone(p) {
            p.poly([[8, 2], [13, 6], [12, 12], [5, 13.5], [2.5, 7]], 'c');
            p.recolor((x, y) => x + y > 16, 'C');
            p.set(6, 5, 'w'); p.set(7, 4, 'w');
        },
        // Quest Board: a cork board with pinned notes on two legs
        board(p) {
            p.rect(3, 12, 1, 3, 'N'); p.rect(12, 12, 1, 3, 'N');
            p.rect(1, 2, 14, 11, 'N');
            p.rect(2, 3, 12, 9, 'n');
            p.rect(3, 4, 4, 5, 'w'); p.rect(4, 6, 2, 1, 'S'); p.rect(4, 7, 2, 1, 'S');
            p.rect(8, 4, 5, 3, 'l'); p.rect(9, 5, 3, 1, 'L');
            p.rect(8, 8, 4, 3, 'y'); p.rect(9, 9, 2, 1, 'Y');
            p.set(5, 4, 'r'); p.set(10, 4, 'b'); p.set(10, 8, 'g');
        },
        // Old Rod: bent rod, reel, line and a red-and-white float
        rod(p) {
            p.line(2, 14, 12, 2, 'N', 1);
            p.line(2, 14, 4, 11, 'k', 1);
            p.disc(5, 11, 1.7, 's'); p.set(5, 11, 'S');
            p.rect(12, 2, 1, 1, 'S');
            p.line(13, 3, 13, 9, 'W');
            p.disc(13, 11.2, 1.9, 'w');
            p.each((x, y) => (x - 13) ** 2 + (y - 11.2) ** 2 <= 1.9 * 1.9 && y < 11.2, 'r');
        },
        shovel(p) {
            p.line(2, 2, 8, 8, 'N', 2);
            p.rect(1, 1, 3, 2, 'n');
            p.poly([[7.5, 8.5], [10.5, 5.5], [15, 10], [13, 15], [9, 13]], 's');
            p.recolor((x, y, c) => c === 's' && x + y > 22, 'S');
            p.set(10, 7, 'w'); p.set(11, 8, 'w');
        },
        // Oran Berry
        berry(p) {
            p.disc(8, 9.6, 5.3, 'b');
            p.recolor((x, y) => x + y > 19, 'B');
            p.poly([[8, 4.5], [12, 1.5], [12.5, 4.5]], 'g');
            p.poly([[8, 4.5], [4.5, 1.5], [4, 4.5]], 'G');
            p.rect(8, 3, 1, 3, 'N');
            p.set(5, 7, 'w'); p.set(6, 6, 'w'); p.set(5, 8, 'c');
        }
    };

    const cache = {};
    function grid(name) {
        if (GRIDS[name]) return GRIDS[name].map(r => r.split(''));
        if (!DRAW[name]) return null;
        const p = new Pix();
        DRAW[name](p);
        p.outline();
        return p.g;
    }

    function svg(name) {
        if (cache[name] != null) return cache[name];
        const g = grid(name);
        if (!g) return (cache[name] = '');
        let rects = '';
        for (let y = 0; y < 16; y++) {
            let x = 0;
            while (x < 16) {
                const c = g[y][x];
                let w = 1;
                while (x + w < 16 && g[y][x + w] === c) w++;
                if (c !== '.' && PAL[c]) rects += `<rect x="${x}" y="${y}" width="${w}" height="1" fill="${PAL[c]}"/>`;
                x += w;
            }
        }
        return (cache[name] = `<svg class="px-icon" viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true" focusable="false">${rects}</svg>`);
    }

    function mount(root) {
        (root || document).querySelectorAll('[data-icon]').forEach(el => {
            if (el.dataset.mounted === el.dataset.icon) return;
            el.innerHTML = svg(el.dataset.icon);
            el.dataset.mounted = el.dataset.icon;
        });
    }

    const names = () => [...Object.keys(GRIDS), ...Object.keys(DRAW)];
    return { svg, mount, names };
})();
