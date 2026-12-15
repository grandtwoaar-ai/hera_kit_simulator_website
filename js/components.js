/*
 * hera Digital Panel Simulator - behaviour of every module on the Digital Panel
 * (Art.-No. 520.010.530 / 520.010.535) as described in the manual
 * "Digital Technology" (Art.-No. 520.018.001).
 */
(function (root) {
  'use strict';
  const E = (typeof module !== 'undefined' && module.exports) ? require('./engine.js') : root.Hera;
  const { L, H, Z, X } = E.Logic;
  const Lg = E.Logic;

  const rnd = () => (Math.random() < 0.5 ? L : H);
  const inp = (n, pull, extra) => Object.assign({ n, d: 'in', pull: pull === undefined ? 'up' : pull }, extra || {});
  const out = (n, extra) => Object.assign({ n, d: 'out' }, extra || {});
  const pas = (n) => ({ n, d: 'pass' });

  const M = {};

  /* ---------------- constant sources ---------------- */
  M.constH = (id) => ({ id, type: 'constH', pins: [out('H')], eval(s) { s.wr(this.p.H, H); } });
  M.constL = (id) => ({ id, type: 'constL', pins: [out('L')], eval(s) { s.wr(this.p.L, L); } });
  // a group of jacks that are internally connected (adapter field, display +5V, etc.)
  M.junction = (id, names) => ({
    id, type: 'junction', pins: names.map(pas),
    tie: names.slice(1).map(n => [names[0], n]), eval() {},
  });

  /* ---------------- input key pad ---------------- */
  // 4 latching switches. L sets low, H sets high. Holding L while pressing H gives a short H pulse.
  M.keypad = (id) => ({
    id, type: 'keypad',
    pins: [out('H'), out('L'), out('Q0'), out('NQ0'), out('Q1'), out('NQ1'), out('Q2'), out('NQ2'), out('Q3'), out('NQ3')],
    state: [L, L, L, L], held: [false, false, false, false],
    eval(s) {
      s.wr(this.p.H, H); s.wr(this.p.L, L);
      for (let i = 0; i < 4; i++) { const v = this.state[i]; s.wr(this.p['Q' + i], v); s.wr(this.p['NQ' + i], Lg.not(v)); }
    },
    set(i, v) { this.state[i] = v; },
  });

  /* ---------------- bounce-free start button ---------------- */
  M.button = (id) => ({
    id, type: 'button', pins: [out('Q'), out('NQ')], pressed: false,
    eval(s) { const v = this.pressed ? H : L; s.wr(this.p.Q, v); s.wr(this.p.NQ, Lg.not(v)); },
  });

  /* ---------------- hexadecimal coding switch, 2 figures ---------------- */
  M.coding = (id) => ({
    id, type: 'coding',
    pins: ['L1', 'L2', 'L4', 'L8', 'R1', 'R2', 'R4', 'R8'].map(n => out(n)),
    val: [0, 0],
    eval(s) {
      [1, 2, 4, 8].forEach(w => {
        s.wr(this.p['L' + w], (this.val[0] & w) ? H : L);
        s.wr(this.p['R' + w], (this.val[1] & w) ? H : L);
      });
    },
  });

  /* ---------------- signal source 0..5 V ---------------- */
  M.pot = (id) => ({
    id, type: 'pot', pins: [out('G')], volts: 0,
    eval(s) { s.wrV(this.p.G, this.volts); },
  });

  /* ---------------- clock generator 100 kHz ---------------- */
  M.clock = (id) => ({
    id, type: 'clock', pins: [out('G')],
    f: 100000,
    halfUs() { return 1e6 / this.f / 2; },
    eval(s, t) { const k = Math.floor(t / this.halfUs()); s.wr(this.p.G, (k % 2 === 0) ? H : L); },
    nextEvent(t) {
      const s = this.sim;
      if (!s.netHasLoad[s.pinNet[this.p.G]]) return Infinity;
      const hp = this.halfUs();
      return (Math.floor(t / hp) + 1) * hp;
    },
  });

  /* ---------------- 6-fold frequency divider, factor 10 each ---------------- */
  M.divider = (id, clockComp) => ({
    id, type: 'divider',
    pins: [inp('IN', 'up', { weakLoad: true }), out('F10k'), out('F1k'), out('F100'), out('F10'), out('F1'), out('F01')],
    names: ['F10k', 'F1k', 'F100', 'F10', 'F1', 'F01'],
    count: 0, last: H,
    analytic(s) {
      // input bridged to the 100 kHz generator: outputs are exact square waves
      return clockComp && s.sameNet(this.p.IN, clockComp.p.G) && s.netDrivers[s.pinNet[this.p.IN]].length === 1;
    },
    eval(s, t) {
      if (this.analytic(s)) {
        let f = 10000;
        for (const n of this.names) {
          const hp = 1e6 / f / 2;
          s.wr(this.p[n], (Math.floor(t / hp) % 2 === 0) ? H : L);
          f /= 10;
        }
        return;
      }
      const v = s.rd(this.p.IN);
      if (this.last === H && v === L) this.count = (this.count + 1) % 1000000; // counts falling edges
      this.last = v;
      let c = this.count;
      for (const n of this.names) { s.wr(this.p[n], (c % 10) >= 5 ? H : L); c = Math.floor(c / 10); }
    },
    nextEvent(t) {
      const s = this.sim;
      if (!this.analytic(s)) return Infinity;
      let best = Infinity, f = 10000;
      for (const n of this.names) {
        if (s.netHasLoad[s.pinNet[this.p[n]]]) {
          const hp = 1e6 / f / 2;
          const te = (Math.floor(t / hp) + 1) * hp;
          if (te < best) best = te;
        }
        f /= 10;
      }
      return best;
    },
  });

  /* ---------------- AND / NAND gate, 4 inputs with pull-up ---------------- */
  M.and4 = (id) => ({
    id, type: 'and4', pins: [inp('A'), inp('B'), inp('C'), inp('D'), out('Q'), out('NQ')],
    eval(s) {
      const q = Lg.and([s.rd(this.p.A), s.rd(this.p.B), s.rd(this.p.C), s.rd(this.p.D)]);
      s.wr(this.p.Q, q); s.wr(this.p.NQ, Lg.not(q));
    },
  });

  /* ---------------- OR / NOR gate, 4 inputs ---------------- */
  // The manual states pull resistors on all inputs so unused inputs are defined.
  // For an OR gate the neutral (non-disturbing) level is L, therefore pull-down.
  M.or4 = (id) => ({
    id, type: 'or4', pins: [inp('A', 'down'), inp('B', 'down'), inp('C', 'down'), inp('D', 'down'), out('Q'), out('NQ')],
    eval(s) {
      const q = Lg.or([s.rd(this.p.A), s.rd(this.p.B), s.rd(this.p.C), s.rd(this.p.D)]);
      s.wr(this.p.Q, q); s.wr(this.p.NQ, Lg.not(q));
    },
  });

  /* ---------------- AND / NAND with optional pull-up (2 mm bridge to H) ---------------- */
  M.andPU = (id) => ({
    id, type: 'andPU', pins: [out('H'), pas('R'), inp('A', null), inp('B', null), inp('C', null), out('Q'), out('NQ')],
    eval(s) {
      s.wr(this.p.H, H);
      const pu = s.rawNet(this.p.R) === H ? 'up' : null;
      for (const n of ['A', 'B', 'C']) s.pullDyn[this.p[n]] = pu;
      const q = Lg.and([s.rd(this.p.A), s.rd(this.p.B), s.rd(this.p.C)]);
      s.wr(this.p.Q, q); s.wr(this.p.NQ, Lg.not(q));
    },
  });

  /* ---------------- OR / NOR with optional pull-down (2 mm bridge to L) ---------------- */
  M.orPD = (id) => ({
    id, type: 'orPD', pins: [inp('A', null), inp('B', null), inp('C', null), pas('R'), out('L'), out('Q'), out('NQ')],
    eval(s) {
      s.wr(this.p.L, L);
      const pd = s.rawNet(this.p.R) === L ? 'down' : null;
      for (const n of ['A', 'B', 'C']) s.pullDyn[this.p[n]] = pd;
      const q = Lg.or([s.rd(this.p.A), s.rd(this.p.B), s.rd(this.p.C)]);
      s.wr(this.p.Q, q); s.wr(this.p.NQ, Lg.not(q));
    },
  });

  /* ---------------- AND-OR gate (2x2-input AND into OR), outputs Q and /Q ---------------- */
  M.andOr = (id) => ({
    id, type: 'andOr', pins: [inp('A', 'down'), inp('B', 'down'), inp('C', 'down'), inp('D', 'down'), out('Q'), out('NQ')],
    eval(s) {
      const a1 = Lg.and([s.rd(this.p.A), s.rd(this.p.B)]);
      const a2 = Lg.and([s.rd(this.p.C), s.rd(this.p.D)]);
      const q = Lg.or([a1, a2]);
      s.wr(this.p.Q, q); s.wr(this.p.NQ, Lg.not(q));
    },
  });

  /* ---------------- XOR (=1) and XNOR (=) ---------------- */
  M.xor = (id) => ({
    id, type: 'xor', pins: [inp('A'), inp('B'), out('Q')],
    eval(s) { s.wr(this.p.Q, Lg.xor(s.rd(this.p.A), s.rd(this.p.B))); },
  });
  M.xnor = (id) => ({
    id, type: 'xnor', pins: [inp('A'), inp('B'), out('Q')],
    eval(s) { s.wr(this.p.Q, Lg.not(Lg.xor(s.rd(this.p.A), s.rd(this.p.B)))); },
  });

  /* ---------------- 1-bit comparator (inputs without pull resistors) ---------------- */
  M.comp1 = (id) => ({
    id, type: 'comp1', pins: [inp('P', null), inp('Q', null), out('GT'), out('EQ'), out('LT')],
    eval(s) {
      const p = s.rd(this.p.P), q = s.rd(this.p.Q);
      if (p > 1 || q > 1) { s.wr(this.p.GT, X); s.wr(this.p.EQ, X); s.wr(this.p.LT, X); return; }
      s.wr(this.p.GT, p > q ? H : L); s.wr(this.p.EQ, p === q ? H : L); s.wr(this.p.LT, p < q ? H : L);
    },
  });

  /* ---------------- 4-bit comparator (P,Q with pull-up, expander inputs without) ---------------- */
  M.comp4 = (id) => ({
    id, type: 'comp4',
    pins: [inp('P0'), inp('P1'), inp('P2'), inp('P3'), inp('IGT', null), inp('IEQ', null), inp('ILT', null),
      inp('Q0'), inp('Q1'), inp('Q2'), inp('Q3'), out('GT'), out('EQ'), out('LT')],
    eval(s) {
      const r = comp85(
        [0, 1, 2, 3].map(i => s.rd(this.p['P' + i])), [0, 1, 2, 3].map(i => s.rd(this.p['Q' + i])),
        s.rd(this.p.IGT), s.rd(this.p.IEQ), s.rd(this.p.ILT));
      s.wr(this.p.GT, r[0]); s.wr(this.p.EQ, r[1]); s.wr(this.p.LT, r[2]);
    },
  });
  // 7485 behaviour, returns [A>B, A=B, A<B]
  function comp85(P, Q, igt, ieq, ilt) {
    for (let i = 3; i >= 0; i--) {
      if (P[i] > 1 || Q[i] > 1) return [X, X, X];
      if (P[i] > Q[i]) return [H, L, L];
      if (P[i] < Q[i]) return [L, L, H];
    }
    if (ieq === H) return [L, H, L];
    if (ieq > 1 || igt > 1 || ilt > 1) return [X, X, X];
    if (igt === H && ilt === L) return [H, L, L];
    if (igt === L && ilt === H) return [L, L, H];
    if (igt === H && ilt === H) return [L, L, L];
    return [H, L, H]; // all cascade inputs L
  }

  /* ---------------- 4-bit full adder ---------------- */
  M.adder = (id) => ({
    id, type: 'adder',
    pins: [inp('P0'), inp('P1'), inp('P2'), inp('P3'), inp('Q0'), inp('Q1'), inp('Q2'), inp('Q3'), inp('CI'),
      out('S0'), out('S1'), out('S2'), out('S3'), out('CO')],
    eval(s) {
      const r = add4([0, 1, 2, 3].map(i => s.rd(this.p['P' + i])), [0, 1, 2, 3].map(i => s.rd(this.p['Q' + i])), s.rd(this.p.CI));
      for (let i = 0; i < 4; i++) s.wr(this.p['S' + i], r[i]);
      s.wr(this.p.CO, r[4]);
    },
  });
  function add4(P, Q, ci) {
    const a = Lg.bits(P), b = Lg.bits(Q);
    if (a < 0 || b < 0 || ci > 1) return [X, X, X, X, X];
    const sum = a + b + ci;
    return [sum & 1, (sum >> 1) & 1, (sum >> 2) & 1, (sum >> 3) & 1, (sum >> 4) & 1];
  }

  /* ---------------- monostable multivibrator (non-retriggerable, rising edge) ---------------- */
  M.mono = (id) => ({
    id, type: 'mono', pins: [inp('T'), out('Q'), out('NQ'), pas('C'), pas('T01'), pas('T1'), pas('T5')],
    last: L, endT: -1, active: false,
    width(s) {
      if (s.sameNet(this.p.C, this.p.T01)) return 100000;
      if (s.sameNet(this.p.C, this.p.T1)) return 1000000;
      if (s.sameNet(this.p.C, this.p.T5)) return 5000000;
      return 1; // no timing bridge plugged: only a very short spike
    },
    eval(s, t) {
      const v = s.rd(this.p.T);
      if (this.active && t >= this.endT) this.active = false;
      if (this.last === L && v === H && !this.active) { this.active = true; this.endT = t + this.width(s); }
      this.last = v;
      s.wr(this.p.Q, this.active ? H : L); s.wr(this.p.NQ, this.active ? L : H);
    },
    nextEvent(t) { return this.active ? Math.max(this.endT, t + 1) : Infinity; },
    onPower(on) { if (!on) { this.active = false; } },
  });

  /* ---------------- inverting Schmitt trigger (no pull resistor) ---------------- */
  M.schmitt = (id) => ({
    id, type: 'schmitt', pins: [inp('A', null), out('Q')], st: L, vtPlus: 1.7, vtMinus: 0.9,
    eval(s) {
      const v = s.volt(this.p.A);
      if (v !== v) { s.wr(this.p.Q, X); return; }
      if (v >= this.vtPlus) this.st = H; else if (v <= this.vtMinus) this.st = L;
      s.wr(this.p.Q, Lg.not(this.st));
    },
  });

  /* ---------------- JK flip-flop: /S, J, C1 (falling edge), K, /R ---------------- */
  M.jk = (id) => ({
    id, type: 'jk', pins: [inp('S'), inp('J'), inp('C'), inp('K'), inp('R'), out('Q1'), out('Q2')],
    q: rnd(), lastC: H,
    eval(s) {
      const S = s.rd(this.p.S), R = s.rd(this.p.R), C = s.rd(this.p.C);
      const r = jkStep(this, S, R, C, s.rd(this.p.J), s.rd(this.p.K));
      s.wr(this.p.Q1, r[0]); s.wr(this.p.Q2, r[1]);
    },
    onPower(on) { if (on) this.q = rnd(); },
  });
  // shared by JK flip-flops and the 74xx JK ICs. negative edge, async active-low S/R
  function jkStep(o, S, R, C, J, K) {
    const fall = o.lastC === H && C === L;
    o.lastC = C === X ? o.lastC : C;
    if (S === L && R === L) { o.both = true; return [H, H]; }
    if (S === L) { o.q = H; o.both = false; }
    else if (R === L) { o.q = L; o.both = false; }
    else if (S > 1 || R > 1) { return [X, X]; }
    else {
      if (o.both) { o.both = false; o.q = rnd(); }
      if (fall) {
        if (J > 1 || K > 1) o.q = X;
        else if (J === H && K === H) o.q = o.q === X ? X : Lg.not(o.q);
        else if (J === H) o.q = H;
        else if (K === H) o.q = L;
      }
    }
    return [o.q, Lg.not(o.q)];
  }

  /* ---------------- D flip-flop, state controlled (1D, C1) ---------------- */
  M.dlatch = (id) => ({
    id, type: 'dlatch', pins: [inp('D'), inp('C'), out('Q1'), out('Q2')], q: rnd(),
    eval(s) {
      const C = s.rd(this.p.C), D = s.rd(this.p.D);
      if (C === H) this.q = D > 1 ? X : D;
      else if (C === X && D !== this.q) this.q = X;
      s.wr(this.p.Q1, this.q); s.wr(this.p.Q2, Lg.not(this.q));
    },
    onPower(on) { if (on) this.q = rnd(); },
  });

  /* ---------------- 4 channel multiplexer: /EN, G0..1, data 0..3, Y and /Y ---------------- */
  M.mux = (id) => ({
    id, type: 'mux', pins: [inp('EN'), inp('A0'), inp('A1'), inp('D0'), inp('D1'), inp('D2'), inp('D3'), out('Y'), out('NY')],
    eval(s) {
      const en = s.rd(this.p.EN);
      let y;
      if (en === H) y = L;
      else {
        const a = Lg.bits([s.rd(this.p.A0), s.rd(this.p.A1)]);
        y = a < 0 ? X : s.rd(this.p['D' + a]);
        if (en === X) y = y === L ? L : X;
      }
      s.wr(this.p.Y, y); s.wr(this.p.NY, Lg.not(y));
    },
  });

  /* ---------------- 4 channel de-multiplexer: G0..1, enable & (/E1, E2), outputs 0..3 ---------------- */
  M.dx = (id) => ({
    id, type: 'dx', pins: [inp('A0'), inp('A1'), inp('E1'), inp('E2'), out('Y0'), out('Y1'), out('Y2'), out('Y3')],
    eval(s) {
      const en = Lg.and([Lg.not(s.rd(this.p.E1)), s.rd(this.p.E2)]);
      const a = Lg.bits([s.rd(this.p.A0), s.rd(this.p.A1)]);
      for (let i = 0; i < 4; i++) {
        let v;
        if (en === L) v = L; else if (a < 0) v = X; else v = (a === i) ? en : L;
        s.wr(this.p['Y' + i], v);
      }
    },
  });

  /* ---------------- open collector inverters with optional pull-up ---------------- */
  M.ocInv = (id) => ({
    id, type: 'ocInv', pins: [out('H'), pas('R'), inp('A1'), out('Y1'), inp('A2'), out('Y2')],
    eval(s) {
      s.wr(this.p.H, H);
      const pu = s.rawNet(this.p.R) === H;
      for (const k of ['1', '2']) {
        const a = s.rd(this.p['A' + k]);
        s.pullDyn[this.p['Y' + k]] = undefined;
        // output transistor on (L) when input is H, otherwise open; pull-up resistor gives H
        s.wr(this.p['Y' + k], a === H ? L : a === X ? X : (pu ? H : Z));
      }
    },
  });

  /* ---------------- EN: 4-bit tri-state bus driver ---------------- */
  M.busDrv = (id) => ({
    id, type: 'busDrv', pins: [inp('EN'), inp('A0'), inp('A1'), inp('A2'), inp('A3'), out('Y0'), out('Y1'), out('Y2'), out('Y3')],
    eval(s) {
      const en = s.rd(this.p.EN);
      for (let i = 0; i < 4; i++) s.wr(this.p['Y' + i], en === H ? s.rd(this.p['A' + i]) : en === L ? Z : X);
    },
  });

  /* ---------------- synchronous 4-bit up/down counter (74193 type) ---------------- */
  M.counter = (id) => ({
    id, type: 'counter',
    pins: [inp('CLR'), inp('UP'), inp('DN'), inp('LD'), inp('D0'), inp('D1'), inp('D2'), inp('D3'),
      out('Q0'), out('Q1'), out('Q2'), out('Q3'), out('CO'), out('BO')],
    q: Math.floor(Math.random() * 16), lu: H, ld: H,
    eval(s) {
      const r = ctr193(this, s.rd(this.p.CLR), s.rd(this.p.UP), s.rd(this.p.DN), s.rd(this.p.LD),
        [0, 1, 2, 3].map(i => s.rd(this.p['D' + i])), 15);
      for (let i = 0; i < 4; i++) s.wr(this.p['Q' + i], r.q < 0 ? X : (r.q >> i) & 1);
      s.wr(this.p.CO, r.co); s.wr(this.p.BO, r.bo);
    },
    onPower(on) { if (on) this.q = Math.floor(Math.random() * 16); },
  });
  function ctr193(o, clr, up, dn, ld, D, max) {
    const upR = o.lu === L && up === H, dnR = o.ld === L && dn === H;
    if (up !== X) o.lu = up; if (dn !== X) o.ld = dn;
    if (clr === H) o.q = 0;
    else if (clr === X) o.q = -1;
    else if (ld === L) { const d = Lg.bits(D); o.q = d; }
    else if (ld === X) o.q = -1;
    else if (o.q >= 0) {
      if (upR && dn === H) o.q = o.q >= max ? 0 : o.q + 1;
      else if (dnR && up === H) o.q = o.q <= 0 ? max : o.q - 1;
    }
    const co = (o.q === max && up === L) ? L : H;
    const bo = (o.q === 0 && dn === L) ? L : H;
    return { q: o.q, co, bo };
  }

  /* ---------------- universal 4-bit shift register SRG4 (74194 type) ---------------- */
  M.shift = (id) => ({
    id, type: 'shift',
    pins: [inp('M0'), inp('M1'), inp('C'), inp('R'), inp('SR'), inp('D0'), inp('D1'), inp('D2'), inp('D3'), inp('SL'),
      out('Q0'), out('Q1'), out('Q2'), out('Q3')],
    q: [rnd(), rnd(), rnd(), rnd()], lc: H,
    eval(s) {
      const g = n => s.rd(this.p[n]);
      sr194(this, g('R'), g('C'), g('M0'), g('M1'), g('SR'), g('SL'), [g('D0'), g('D1'), g('D2'), g('D3')]);
      for (let i = 0; i < 4; i++) s.wr(this.p['Q' + i], this.q[i]);
    },
    onPower(on) { if (on) this.q = [rnd(), rnd(), rnd(), rnd()]; },
  });
  function sr194(o, clr, clk, s0, s1, dsr, dsl, D) {
    const rise = o.lc === L && clk === H;
    if (clk !== X) o.lc = clk;
    if (clr === L) { o.q = [L, L, L, L]; return; }
    if (!rise) return;
    if (s0 > 1 || s1 > 1) { o.q = [X, X, X, X]; return; }
    const q = o.q;
    if (s0 === H && s1 === H) o.q = D.map(v => (v > 1 ? X : v));
    else if (s0 === H) o.q = [dsr > 1 ? X : dsr, q[0], q[1], q[2]];
    else if (s1 === H) o.q = [q[1], q[2], q[3], dsl > 1 ? X : dsl];
  }

  /* ---------------- ALU 74HC/HCT181 ---------------- */
  M.alu = (id) => ({
    id, type: 'alu',
    pins: [inp('S0', null), inp('S1', null), inp('S2', null), inp('S3', null), inp('M', null), inp('CI', null),
      inp('P0', null), inp('Q0', null), inp('P1', null), inp('Q1', null), inp('P2', null), inp('Q2', null), inp('P3', null), inp('Q3', null),
      out('CP'), out('CG'), out('CO'), out('EQ'), out('F0'), out('F1'), out('F2'), out('F3')],
    eval(s) {
      const g = n => s.rd(this.p[n]);
      const r = alu181([g('P0'), g('P1'), g('P2'), g('P3')], [g('Q0'), g('Q1'), g('Q2'), g('Q3')],
        [g('S0'), g('S1'), g('S2'), g('S3')], g('M'), g('CI'));
      for (let i = 0; i < 4; i++) s.wr(this.p['F' + i], r.F[i]);
      s.wr(this.p.CO, r.cn4); s.wr(this.p.CP, r.P); s.wr(this.p.CG, r.G); s.wr(this.p.EQ, r.eq);
    },
  });
  /* gate level model of the 74181 (active-high data). All values pin levels. */
  function alu181(A, B, S, Mo, Cn) {
    const all = A.concat(B, S, [Mo, Cn]);
    if (all.some(v => v > 1)) return { F: [X, X, X, X], cn4: X, P: X, G: X, eq: X };
    const p = [], g = [], h = [];
    for (let i = 0; i < 4; i++) {
      const a = A[i], b = B[i], nb = 1 - b;
      p[i] = a | (b & S[0]) | (nb & S[1]);          // carry propagate
      g[i] = (a & nb & S[2]) | (a & b & S[3]);      // carry generate
      h[i] = p[i] ^ g[i];                           // half sum (g implies p)
    }
    const c = [1 - Cn];
    for (let i = 0; i < 4; i++) c[i + 1] = g[i] | (p[i] & c[i]);
    const F = [];
    for (let i = 0; i < 4; i++) F[i] = Mo === H ? 1 - h[i] : h[i] ^ c[i];
    // in logic mode the carry chain is inhibited; the datasheet still defines Cn+4 from the
    // carry look-ahead, which is independent of M
    const Gc = g[3] | (p[3] & g[2]) | (p[3] & p[2] & g[1]) | (p[3] & p[2] & p[1] & g[0]);
    const Pc = p[0] & p[1] & p[2] & p[3];
    const cn4 = 1 - (Gc | (Pc & c[0]));
    return { F, cn4, P: 1 - Pc, G: 1 - Gc, eq: (F[0] & F[1] & F[2] & F[3]) ? H : L };
  }

  /* ---------------- RAM 8x4 and EEPROM 8x4 ---------------- */
  // control lines /WE, /OE, /CS active low; data lines bidirectional with tri-state
  function memory(id, type, persistent) {
    return {
      id, type,
      pins: [inp('A0'), inp('A1'), inp('A2'), inp('WE'), inp('OE'), inp('CS'), out('L'),
        { n: 'D0', d: 'io' }, { n: 'D1', d: 'io' }, { n: 'D2', d: 'io' }, { n: 'D3', d: 'io' }],
      mem: persistent ? loadEeprom() : randomMem(), persistent,
      eval(s) {
        s.wr(this.p.L, L);
        const cs = s.rd(this.p.CS), we = s.rd(this.p.WE), oe = s.rd(this.p.OE);
        const a = Lg.bits([s.rd(this.p.A0), s.rd(this.p.A1), s.rd(this.p.A2)]);
        let driveOut = false;
        if (cs === L && we === L) {
          // write: data lines are inputs
          if (a >= 0) {
            let v = 0, bad = false;
            for (let i = 0; i < 4; i++) {
              const d = s.rawNet(this.p['D' + i]);
              const bit = d === Z ? H : d; // a floating CMOS/TTL input reads high
              if (bit > 1) bad = true; else v |= bit << i;
            }
            const nv = bad ? -1 : v;
            if (this.mem[a] !== nv) { this.mem[a] = nv; if (this.persistent) saveEeprom(this.mem); }
          }
        } else if (cs === L && we === H && oe === L) driveOut = true;
        for (let i = 0; i < 4; i++) {
          let v = Z;
          if (driveOut) v = a < 0 || this.mem[a] < 0 ? X : (this.mem[a] >> i) & 1;
          else if ((cs === X || we === X || oe === X) && !(cs === H)) v = X;
          s.wr(this.p['D' + i], v);
        }
      },
      onPower(on) { if (!persistent && !on) this.mem = randomMem(); },
    };
  }
  function randomMem() { return Array.from({ length: 8 }, () => Math.floor(Math.random() * 16)); }
  function loadEeprom() {
    try {
      if (typeof localStorage !== 'undefined') {
        const m = JSON.parse(localStorage.getItem('hera.eeprom') || 'null');
        if (Array.isArray(m) && m.length === 8) return m;
      }
    } catch (e) { /* ignore */ }
    return Array(8).fill(15);
  }
  function saveEeprom(m) {
    try { if (typeof localStorage !== 'undefined') localStorage.setItem('hera.eeprom', JSON.stringify(m)); } catch (e) { /* ignore */ }
  }
  M.ram = (id) => memory(id, 'ram', false);
  M.eeprom = (id) => memory(id, 'eeprom', true);

  /* ---------------- 4-bit AD converter (SOC, EOC) ---------------- */
  const LSB = 5 / 16; // approx. 312 mV
  M.adc = (id) => ({
    id, type: 'adc', pins: [inp('SOC'), inp('VIN', null), out('D0'), out('D1'), out('D2'), out('D3'), out('EOC')],
    code: 0, last: L, convEnd: -1, eocEnd: -1,
    eval(s, t) {
      const soc = s.rd(this.p.SOC);
      if (this.last === L && soc === H && this.convEnd < 0) this.convEnd = t + 100; // 100 µs conversion
      if (soc !== X) this.last = soc;
      if (this.convEnd >= 0 && t >= this.convEnd) {
        const v = s.volt(this.p.VIN);
        this.code = v !== v ? 0 : Math.max(0, Math.min(15, Math.floor(v / LSB + 1e-9)));
        this.convEnd = -1;
        this.eocEnd = t + 10;
      }
      const eoc = this.eocEnd >= 0 && t < this.eocEnd;
      if (!eoc && this.eocEnd >= 0 && t >= this.eocEnd) this.eocEnd = -1;
      for (let i = 0; i < 4; i++) s.wr(this.p['D' + i], (this.code >> i) & 1);
      s.wr(this.p.EOC, eoc ? H : L);
    },
    nextEvent(t) {
      let n = Infinity;
      if (this.convEnd >= 0) n = this.convEnd;
      if (this.eocEnd >= 0) n = Math.min(n, this.eocEnd);
      return n === Infinity ? n : Math.max(n, t + 1);
    },
    onPower(on) { if (!on) { this.convEnd = -1; this.eocEnd = -1; } },
  });

  /* ---------------- 4-bit DA converter ---------------- */
  M.dac = (id) => ({
    id, type: 'dac',
    pins: [inp('D0'), inp('D0b'), inp('D1'), inp('D1b'), inp('D2'), inp('D2b'), inp('D3'), inp('D3b'), out('VOUT')],
    tie: [['D0', 'D0b'], ['D1', 'D1b'], ['D2', 'D2b'], ['D3', 'D3b']],
    eval(s) {
      const c = Lg.bits([s.rd(this.p.D0), s.rd(this.p.D1), s.rd(this.p.D2), s.rd(this.p.D3)]);
      if (c < 0) s.wr(this.p.VOUT, X); else s.wrV(this.p.VOUT, c * LSB);
    },
  });

  /* ---------------- 7-segment display with hex decoder ---------------- */
  // segment bit order a,b,c,d,e,f,g (bit0 = a)
  const HEX7 = [0x3F, 0x06, 0x5B, 0x4F, 0x66, 0x6D, 0x7D, 0x07, 0x7F, 0x6F, 0x77, 0x7C, 0x39, 0x5E, 0x79, 0x71];
  M.display = (id) => ({
    id, type: 'display',
    pins: [inp('L1'), inp('L2'), inp('L4'), inp('L8'), inp('R1'), inp('R2'), inp('R4'), inp('R8'),
      inp('a', 'down'), inp('b', 'down'), inp('c', 'down'), inp('d', 'down'), inp('e', 'down'), inp('f', 'down'), inp('g', 'down'),
      inp('x'), out('GND'), out('V5a'), out('V5b')],
    tie: [['V5a', 'V5b']],
    acc: new Float64Array(14), bright: new Float64Array(14), segs: [0, 0], xflag: [false, false],
    eval(s) { s.wr(this.p.GND, L); s.wr(this.p.V5a, H); s.wr(this.p.V5b, H); },
    current(s) {
      if (!s.power) return [0, 0, false, false];
      const l = Lg.bits(['L1', 'L2', 'L4', 'L8'].map(n => s.rd(this.p[n])));
      const left = l < 0 ? -1 : HEX7[l];
      let right;
      const x = s.rd(this.p.x);
      if (x === L) {
        right = 0;
        ['a', 'b', 'c', 'd', 'e', 'f', 'g'].forEach((n, i) => { if (s.rd(this.p[n]) === H) right |= 1 << i; });
      } else {
        const r = Lg.bits(['R1', 'R2', 'R4', 'R8'].map(n => s.rd(this.p[n])));
        right = r < 0 || x === X ? -1 : HEX7[r];
      }
      return [left, right];
    },
    frameStart() { this.acc.fill(0); this.span = 0; },
    integrate(s, dt) {
      const [l, r] = this.current(s);
      for (let i = 0; i < 7; i++) {
        if (l > 0 && (l >> i) & 1) this.acc[i] += dt; else if (l < 0) this.acc[i] += dt * 0.15;
        if (r > 0 && (r >> i) & 1) this.acc[7 + i] += dt; else if (r < 0) this.acc[7 + i] += dt * 0.15;
      }
      this.span += dt;
    },
    frameEnd(span) {
      if (span > 0) for (let i = 0; i < 14; i++) this.bright[i] = this.acc[i] / span;
      else this.snapshot();
    },
    snapshot() {
      const s = this.sim; const [l, r] = this.current(s);
      for (let i = 0; i < 7; i++) {
        this.bright[i] = l < 0 ? 0.15 : ((l >> i) & 1);
        this.bright[7 + i] = r < 0 ? 0.15 : ((r >> i) & 1);
      }
    },
  });

  /* ---------------- LED indication, 3 x 4 LEDs with driver ---------------- */
  M.leds = (id) => {
    const names = ['R1', 'R2', 'R3', 'R4', 'Y1', 'Y2', 'Y3', 'Y4', 'G1', 'G2', 'G3', 'G4'];
    return {
      id, type: 'leds', names,
      pins: names.map(n => inp(n, null)),
      acc: new Float64Array(12), bright: new Float64Array(12), span: 0,
      eval() {},
      level(s, i) { if (!s.power) return 0; const v = s.rawNet(this.p[names[i]]); return v === H ? 1 : v === X ? 0.3 : 0; },
      frameStart() { this.acc.fill(0); this.span = 0; },
      integrate(s, dt) { for (let i = 0; i < 12; i++) this.acc[i] += this.level(s, i) * dt; this.span += dt; },
      frameEnd(span) { if (span > 0) for (let i = 0; i < 12; i++) this.bright[i] = this.acc[i] / span; else this.snapshot(); },
      snapshot() { for (let i = 0; i < 12; i++) this.bright[i] = this.level(this.sim, i); },
    };
  };

  /* ---------------- multimeter (instrument, measures voltage between V and COM) ---------------- */
  M.meter = (id) => ({
    id, type: 'meter', alwaysOn: true, pins: [inp('V', null), inp('COM', null)],
    eval() {},
    reading(s) {
      const v = s.volt(this.p.V), c = s.volt(this.p.COM);
      const com = c !== c ? (s.rawNet(this.p.COM) === Z ? NaN : 0) : c;
      if (v !== v || com !== com) return NaN;
      return v - com;
    },
  });

  const api = { Modules: M, Fn: { comp85, add4, alu181, jkStep, ctr193, sr194, HEX7, LSB } };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else Object.assign(root.Hera, api);
})(typeof window !== 'undefined' ? window : globalThis);
