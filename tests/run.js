/* Logic verification tests. Run: node tests/run.js */
'use strict';
const { Sim, Logic } = require('../js/engine.js');
const { Modules: M, Fn } = require('../js/components.js');
const ICL = require('../js/ics.js');
const { L, H, Z, X } = Logic;

let pass = 0, fail = 0;
function eq(got, exp, msg) {
  if (JSON.stringify(got) === JSON.stringify(exp)) pass++;
  else { fail++; console.log('FAIL:', msg, 'got', JSON.stringify(got), 'expected', JSON.stringify(exp)); }
}

function bench() {
  const s = new Sim();
  const kp1 = s.addComp(M.keypad('kp1'));
  const kp2 = s.addComp(M.keypad('kp2'));
  const hi = s.addComp(M.constH('H'));
  const lo = s.addComp(M.constL('L'));
  return { s, kp1, kp2, hi, lo };
}
const pin = (c, n) => c.p[n];
function wire(s, a, an, b, bn) { s.addWire(pin(a, an), pin(b, bn)); }
function setKeys(b, vals) { vals.forEach((v, i) => { (i < 4 ? b.kp1 : b.kp2).set(i % 4, v); }); b.s.poke(); }
const rd = (s, c, n) => s.netVal[s.pinNet[pin(c, n)]];

/* ---- basic gates of the panel ---- */
{
  const b = bench(); const s = b.s;
  const and = s.addComp(M.and4('and')); const or = s.addComp(M.or4('or'));
  const xo = s.addComp(M.xor('xor')); const xn = s.addComp(M.xnor('xnor'));
  const ao = s.addComp(M.andOr('ao'));
  wire(s, b.kp1, 'Q0', and, 'A'); wire(s, b.kp1, 'Q1', and, 'B');
  wire(s, b.kp1, 'Q0', or, 'A'); wire(s, b.kp1, 'Q1', or, 'B');
  wire(s, b.kp1, 'Q0', xo, 'A'); wire(s, b.kp1, 'Q1', xo, 'B');
  wire(s, b.kp1, 'Q0', xn, 'A'); wire(s, b.kp1, 'Q1', xn, 'B');
  wire(s, b.kp1, 'Q0', ao, 'A'); wire(s, b.kp1, 'Q1', ao, 'B');
  s.rebuild();
  for (const [a, bb] of [[0, 0], [0, 1], [1, 0], [1, 1]]) {
    setKeys(b, [a, bb]);
    eq(rd(s, and, 'Q'), a & bb, `AND ${a}${bb}`); eq(rd(s, and, 'NQ'), 1 - (a & bb), `NAND ${a}${bb}`);
    eq(rd(s, or, 'Q'), a | bb, `OR ${a}${bb}`); eq(rd(s, or, 'NQ'), 1 - (a | bb), `NOR ${a}${bb}`);
    eq(rd(s, xo, 'Q'), a ^ bb, `XOR ${a}${bb}`); eq(rd(s, xn, 'Q'), 1 - (a ^ bb), `XNOR ${a}${bb}`);
    eq(rd(s, ao, 'Q'), a & bb, `AND-OR (one section) ${a}${bb}`);
  }
}

/* ---- AND with optional pull-up / OR with optional pull-down (manual chart 1.67 / 1.69) ---- */
{
  const b = bench(); const s = b.s;
  const g = s.addComp(M.andPU('apu'));
  wire(s, b.kp1, 'Q0', g, 'A'); wire(s, b.kp1, 'Q1', g, 'B');
  s.rebuild();
  setKeys(b, [0, 0]); eq(rd(s, g, 'Q'), L, 'andPU L L open');
  setKeys(b, [1, 1]); eq(rd(s, g, 'Q'), X, 'andPU H H open -> undefined');
  s.addWire(pin(g, 'R'), pin(g, 'H')); s.rebuild();
  setKeys(b, [1, 1]); eq(rd(s, g, 'Q'), H, 'andPU H H pull-up');
  eq(rd(s, g, 'NQ'), L, 'andPU NAND H H pull-up');
  setKeys(b, [0, 0]); eq(rd(s, g, 'Q'), L, 'andPU L L pull-up');

  const o = s.addComp(M.orPD('opd'));
  wire(s, b.kp2, 'Q0', o, 'A'); wire(s, b.kp2, 'Q1', o, 'B'); s.rebuild();
  setKeys(b, [0, 0, 0, 0]); eq(rd(s, o, 'Q'), X, 'orPD L L open -> undefined');
  setKeys(b, [0, 0, 0, 0, 1, 1]); eq(rd(s, o, 'Q'), H, 'orPD H H open');
  s.addWire(pin(o, 'R'), pin(o, 'L')); s.rebuild();
  setKeys(b, [0, 0, 0, 0, 0, 0]); eq(rd(s, o, 'Q'), L, 'orPD L L pull-down'); eq(rd(s, o, 'NQ'), H, 'NOR pull-down');
}

/* ---- SR flip-flop from NAND gates (manual 3.3.2) ---- */
{
  const b = bench(); const s = b.s;
  const g1 = s.addComp(M.and4('g1')), g2 = s.addComp(M.and4('g2'));
  wire(s, b.kp1, 'Q0', g1, 'A'); // /S
  wire(s, g2, 'NQ', g1, 'B');
  wire(s, b.kp1, 'Q1', g2, 'A'); // /R
  wire(s, g1, 'NQ', g2, 'B');
  s.rebuild();
  setKeys(b, [0, 1]); eq([rd(s, g1, 'NQ'), rd(s, g2, 'NQ')], [1, 0], 'NAND latch set');
  setKeys(b, [1, 1]); eq([rd(s, g1, 'NQ'), rd(s, g2, 'NQ')], [1, 0], 'NAND latch hold after set');
  setKeys(b, [1, 0]); eq([rd(s, g1, 'NQ'), rd(s, g2, 'NQ')], [0, 1], 'NAND latch reset');
  setKeys(b, [1, 1]); eq([rd(s, g1, 'NQ'), rd(s, g2, 'NQ')], [0, 1], 'NAND latch hold after reset');
  setKeys(b, [0, 0]); eq([rd(s, g1, 'NQ'), rd(s, g2, 'NQ')], [1, 1], 'NAND latch irregular');
  setKeys(b, [1, 1]);
  const q = [rd(s, g1, 'NQ'), rd(s, g2, 'NQ')];
  eq(q[0] !== q[1] && q[0] < 2, true, 'NAND latch resolves to a stable state after forbidden state ' + q);
  eq(s.oscillating, false, 'no oscillation flag');
}

/* ---- JK flip-flop of the panel ---- */
{
  const b = bench(); const s = b.s;
  const ff = s.addComp(M.jk('jk'));
  wire(s, b.kp1, 'Q0', ff, 'J'); wire(s, b.kp1, 'Q1', ff, 'K'); wire(s, b.kp1, 'Q2', ff, 'C');
  wire(s, b.kp2, 'Q0', ff, 'S'); wire(s, b.kp2, 'Q1', ff, 'R');
  s.rebuild();
  const clk = (j, k) => { setKeys(b, [j, k, 1, 0, 1, 1]); setKeys(b, [j, k, 0, 0, 1, 1]); };
  setKeys(b, [0, 0, 1, 0, 1, 0]); eq(rd(s, ff, 'Q1'), 0, 'JK async reset (/R=L)');
  setKeys(b, [0, 0, 1, 0, 0, 1]); eq(rd(s, ff, 'Q1'), 1, 'JK async set (/S=L)');
  setKeys(b, [0, 0, 1, 0, 0, 0]); eq([rd(s, ff, 'Q1'), rd(s, ff, 'Q2')], [1, 1], 'JK /S=/R=L both outputs H');
  setKeys(b, [0, 0, 1, 0, 1, 0]); // reset
  setKeys(b, [1, 0, 1, 0, 1, 1]); eq(rd(s, ff, 'Q1'), 0, 'JK no change at rising edge');
  setKeys(b, [1, 0, 0, 0, 1, 1]); eq(rd(s, ff, 'Q1'), 1, 'JK J=1 sets on falling edge');
  clk(0, 0); eq(rd(s, ff, 'Q1'), 1, 'JK hold');
  clk(0, 1); eq(rd(s, ff, 'Q1'), 0, 'JK K resets');
  clk(1, 1); eq(rd(s, ff, 'Q1'), 1, 'JK toggle 1');
  clk(1, 1); eq(rd(s, ff, 'Q1'), 0, 'JK toggle 2');
  eq(rd(s, ff, 'Q2'), 1, 'JK Q2 = /Q1');
}

/* ---- 4-bit asynchronous counter from panel JK flip-flops + modulo-10 reset with NAND ---- */
{
  const b = bench(); const s = b.s;
  const btn = s.addComp(M.button('btn'));
  const ffs = [0, 1, 2, 3].map(i => s.addComp(M.jk('ff' + i)));
  wire(s, btn, 'Q', ffs[0], 'C');
  for (let i = 1; i < 4; i++) wire(s, ffs[i - 1], 'Q1', ffs[i], 'C');
  // J,K open -> H (toggle). Reset line: NAND of QB(2) and QD(8)
  const nand = s.addComp(M.and4('nand'));
  wire(s, ffs[1], 'Q1', nand, 'A'); wire(s, ffs[3], 'Q1', nand, 'B');
  // reset line /R = NAND(QB,QD) AND manual reset key (key L = reset)
  const and = s.addComp(M.and4('and'));
  wire(s, nand, 'NQ', and, 'A'); wire(s, b.kp1, 'Q0', and, 'B');
  for (const f of ffs) s.addWire(pin(and, 'Q'), pin(f, 'R'));
  s.rebuild();
  setKeys(b, [0]); setKeys(b, [1]);
  const val = () => ffs.reduce((a, f, i) => a | (rd(s, f, 'Q1') << i), 0);
  const seq = [];
  for (let k = 0; k < 12; k++) { btn.pressed = true; s.poke(); btn.pressed = false; s.poke(); seq.push(val()); }
  eq(seq, [1, 2, 3, 4, 5, 6, 7, 8, 9, 0, 1, 2], 'mod-10 asynchronous counter');
}

/* ---- synchronous 3-bit counter with JK (manual 7.2) ---- */
{
  const b = bench(); const s = b.s;
  const btn = s.addComp(M.button('btn'));
  const ffs = [0, 1, 2].map(i => s.addComp(M.jk('ff' + i)));
  for (const f of ffs) wire(s, btn, 'Q', f, 'C');
  // A: J=K=1 (open). B: J=K=QA. C: J=K=QA·QB
  wire(s, ffs[0], 'Q1', ffs[1], 'J'); wire(s, ffs[0], 'Q1', ffs[1], 'K');
  const and = s.addComp(M.and4('and'));
  wire(s, ffs[0], 'Q1', and, 'A'); wire(s, ffs[1], 'Q1', and, 'B');
  wire(s, and, 'Q', ffs[2], 'J'); wire(s, and, 'Q', ffs[2], 'K');
  s.rebuild(); for (const f of ffs) f.q = 0; s.poke();
  const val = () => ffs.reduce((a, f, i) => a | (rd(s, f, 'Q1') << i), 0);
  const seq = [];
  for (let k = 0; k < 9; k++) { btn.pressed = true; s.poke(); btn.pressed = false; s.poke(); seq.push(val()); }
  eq(seq, [1, 2, 3, 4, 5, 6, 7, 0, 1], 'synchronous 3-bit counter');
}

/* ---- D latch ---- */
{
  const b = bench(); const s = b.s;
  const d = s.addComp(M.dlatch('d'));
  wire(s, b.kp1, 'Q0', d, 'D'); wire(s, b.kp1, 'Q1', d, 'C'); s.rebuild();
  setKeys(b, [1, 1]); eq(rd(s, d, 'Q1'), 1, 'D latch transparent 1');
  setKeys(b, [0, 1]); eq(rd(s, d, 'Q1'), 0, 'D latch transparent 0');
  setKeys(b, [0, 0]); setKeys(b, [1, 0]); eq(rd(s, d, 'Q1'), 0, 'D latch holds when C=0');
  eq(rd(s, d, 'Q2'), 1, 'D latch Q2');
}

/* ---- 1-bit and 4-bit comparators ---- */
{
  const b = bench(); const s = b.s;
  const c = s.addComp(M.comp1('c'));
  wire(s, b.kp1, 'Q0', c, 'P'); wire(s, b.kp1, 'Q1', c, 'Q'); s.rebuild();
  for (const [p, q] of [[0, 0], [0, 1], [1, 0], [1, 1]]) {
    setKeys(b, [p, q]);
    eq([rd(s, c, 'GT'), rd(s, c, 'EQ'), rd(s, c, 'LT')], [+(p > q), +(p === q), +(p < q)], `comp1 ${p}${q}`);
  }
  for (let p = 0; p < 16; p++) for (let q = 0; q < 16; q++) {
    const r = Fn.comp85([0, 1, 2, 3].map(i => (p >> i) & 1), [0, 1, 2, 3].map(i => (q >> i) & 1), L, H, L);
    eq(r, [+(p > q), +(p === q), +(p < q)], `comp4 ${p} ${q}`);
  }
}

/* ---- 4-bit adder ---- */
for (let p = 0; p < 16; p++) for (let q = 0; q < 16; q++) for (let ci = 0; ci < 2; ci++) {
  const r = Fn.add4([0, 1, 2, 3].map(i => (p >> i) & 1), [0, 1, 2, 3].map(i => (q >> i) & 1), ci);
  const sum = p + q + ci;
  eq(r, [sum & 1, (sum >> 1) & 1, (sum >> 2) & 1, (sum >> 3) & 1, sum >> 4], `adder ${p}+${q}+${ci}`);
}

/* ---- ALU 74181 against the datasheet function table (active-high data) ---- */
{
  const bitsOf = n => [0, 1, 2, 3].map(i => (n >> i) & 1);
  const val = F => F.reduce((a, v, i) => a | (v << i), 0);
  // logic functions M=H (S3S2S1S0 index)
  const logic = [
    (a, b) => ~a, (a, b) => ~(a | b), (a, b) => ~a & b, () => 0, (a, b) => ~(a & b), (a, b) => ~b, (a, b) => a ^ b, (a, b) => a & ~b,
    (a, b) => ~a | b, (a, b) => ~(a ^ b), (a, b) => b, (a, b) => a & b, () => 15, (a, b) => a | ~b, (a, b) => a | b, (a) => a];
  // arithmetic M=L, Cn=H (no carry). Cn=L adds 1.
  const arith = [
    (a, b) => a, (a, b) => (a | b), (a, b) => (a | (~b & 15)), () => -1, (a, b) => a + (a & ~b & 15), (a, b) => (a | b) + (a & ~b & 15),
    (a, b) => a - b - 1, (a, b) => (a & ~b & 15) - 1, (a, b) => a + (a & b), (a, b) => a + b, (a, b) => (a | (~b & 15)) + (a & b),
    (a, b) => (a & b) - 1, (a, b) => a + a, (a, b) => (a | b) + a, (a, b) => (a | (~b & 15)) + a, (a, b) => a - 1];
  for (let S = 0; S < 16; S++) for (let a = 0; a < 16; a++) for (let b = 0; b < 16; b++) {
    const rl = Fn.alu181(bitsOf(a), bitsOf(b), bitsOf(S), H, H);
    eq(val(rl.F), logic[S](a, b) & 15, `ALU logic S=${S} a=${a} b=${b}`);
    for (const cn of [H, L]) {
      const ra = Fn.alu181(bitsOf(a), bitsOf(b), bitsOf(S), L, cn);
      const full = arith[S](a, b) + (cn === L ? 1 : 0);
      eq(val(ra.F), ((full % 16) + 16) % 16, `ALU arith S=${S} a=${a} b=${b} cn=${cn}`);
    }
  }
  // carry out for addition: A + B, S=1001, Cn=H. Cn+4 = L when sum > 15
  for (let a = 0; a < 16; a++) for (let b = 0; b < 16; b++) {
    const r = Fn.alu181(bitsOf(a), bitsOf(b), bitsOf(9), L, H);
    eq(r.cn4, a + b > 15 ? L : H, `ALU carry A+B ${a} ${b}`);
    // subtraction A-B (S=0110, Cn=L): Cn+4 = H means no borrow (A>=B)
    const r2 = Fn.alu181(bitsOf(a), bitsOf(b), bitsOf(6), L, L);
    eq(r2.cn4, a >= b ? L : H, `ALU carry A-B ${a} ${b}` /* L = carry = no borrow */);
    eq(val(r2.F), ((a - b) % 16 + 16) % 16, `ALU A-B ${a} ${b}`);
    // comparator output A=B in subtract mode with Cn=H (A-B-1 = 1111 when A=B)
    const r3 = Fn.alu181(bitsOf(a), bitsOf(b), bitsOf(6), L, H);
    eq(r3.eq, a === b ? H : L, `ALU A=B ${a} ${b}`);
  }
  // examples from the manual's table
  const ex = (S, cn, a, b) => val(Fn.alu181(bitsOf(a), bitsOf(b), bitsOf(S), L, cn).F);
  eq(ex(0, L, 7, 0), 8, 'manual: A+1 (S=0000, CI=0)');
  eq(ex(9, H, 7, 6), 13, 'manual: A+B (S=1001, CI=1)');
  eq(ex(6, L, 9, 5), 4, 'manual: A-B (S=0110, CI=0)');
  eq(ex(12, H, 5, 0), 10, 'manual: A+A shift left (S=1100, CI=1)');
  eq(ex(15, H, 5, 0), 4, 'manual: A-1 (S=1111, CI=1)');
}

/* ---- counter 74193 type on the panel ---- */
{
  const b = bench(); const s = b.s;
  const c = s.addComp(M.counter('ctr'));
  wire(s, b.kp1, 'Q0', c, 'UP'); wire(s, b.kp1, 'Q1', c, 'DN'); wire(s, b.kp1, 'Q2', c, 'CLR'); wire(s, b.kp1, 'Q3', c, 'LD');
  s.rebuild();
  const v = () => [0, 1, 2, 3].reduce((a, i) => a | (rd(s, c, 'Q' + i) << i), 0);
  setKeys(b, [1, 1, 1, 1]); eq(v(), 0, 'counter clear');
  setKeys(b, [1, 1, 0, 1]);
  const seq = [];
  for (let k = 0; k < 17; k++) { setKeys(b, [0, 1, 0, 1]); setKeys(b, [1, 1, 0, 1]); seq.push(v()); }
  eq(seq, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 0, 1], 'counter counts up');
  for (let k = 0; k < 2; k++) { setKeys(b, [1, 0, 0, 1]); setKeys(b, [1, 1, 0, 1]); }
  eq(v(), 15, 'counter counts down through 0');
  setKeys(b, [0, 1, 0, 1]); eq(rd(s, c, 'CO'), L, 'carry 1CT=15 low at 15 while UP low');
  setKeys(b, [1, 1, 0, 1]); eq(rd(s, c, 'CO'), H, 'carry high again');
  // load: D inputs open = H -> 15; tie D to L
  setKeys(b, [1, 1, 1, 1]); setKeys(b, [1, 1, 0, 0]); eq(v(), 15, 'load (D inputs open = H)');
}

/* ---- shift register SRG4 ---- */
{
  const b = bench(); const s = b.s;
  const r = s.addComp(M.shift('srg'));
  const btn = s.addComp(M.button('btn'));
  wire(s, btn, 'Q', r, 'C');
  wire(s, b.kp1, 'Q0', r, 'M0'); wire(s, b.kp1, 'Q1', r, 'M1'); wire(s, b.kp1, 'Q2', r, 'SR'); wire(s, b.kp1, 'Q3', r, 'R');
  wire(s, b.kp2, 'Q0', r, 'SL');
  s.rebuild();
  const v = () => [0, 1, 2, 3].map(i => rd(s, r, 'Q' + i));
  const clk = () => { btn.pressed = true; s.poke(); btn.pressed = false; s.poke(); };
  setKeys(b, [1, 0, 1, 0]); eq(v(), [0, 0, 0, 0], 'SRG clear');
  setKeys(b, [1, 0, 1, 1]); clk(); eq(v(), [1, 0, 0, 0], 'SRG shift right 1');
  setKeys(b, [1, 0, 0, 1]); clk(); eq(v(), [0, 1, 0, 0], 'SRG shift right 2');
  setKeys(b, [0, 1, 0, 1, 1]); clk(); eq(v(), [1, 0, 0, 1], 'SRG shift left');
  setKeys(b, [0, 0, 0, 1]); clk(); eq(v(), [1, 0, 0, 1], 'SRG hold');
  setKeys(b, [1, 1, 0, 1]); clk(); eq(v(), [1, 1, 1, 1], 'SRG parallel load (open inputs H)');
}

/* ---- MUX and DX ---- */
{
  const b = bench(); const s = b.s;
  const m = s.addComp(M.mux('mux')); const d = s.addComp(M.dx('dx'));
  wire(s, b.kp1, 'Q0', m, 'A0'); wire(s, b.kp1, 'Q1', m, 'A1'); wire(s, b.kp1, 'Q2', m, 'EN');
  wire(s, b.kp1, 'Q0', d, 'A0'); wire(s, b.kp1, 'Q1', d, 'A1');
  // data 0:H 1:L 2:H 3:L (manual 9.1.1)
  wire(s, b.kp2, 'Q0', m, 'D0'); wire(s, b.kp2, 'Q1', m, 'D1'); wire(s, b.kp2, 'Q2', m, 'D2'); wire(s, b.kp2, 'Q3', m, 'D3');
  wire(s, m, 'Y', d, 'E2'); s.addWire(pin(d, 'E1'), pin(b.lo, 'L'));
  s.rebuild();
  for (let a = 0; a < 4; a++) {
    setKeys(b, [a & 1, a >> 1, 0, 0, 1, 0, 1, 0]);
    const dv = [1, 0, 1, 0][a];
    eq(rd(s, m, 'Y'), dv, 'MUX select ' + a); eq(rd(s, m, 'NY'), 1 - dv, 'MUX /Y ' + a);
    eq([0, 1, 2, 3].map(i => rd(s, d, 'Y' + i)), [0, 1, 2, 3].map(i => (i === a ? dv : 0)), 'DX ' + a);
  }
  setKeys(b, [0, 0, 1, 1, 1, 1, 1, 1]); eq(rd(s, m, 'Y'), 0, 'MUX disabled by EN=H');
}

/* ---- RAM write / read (manual chart 11.5) ---- */
{
  const b = bench(); const s = b.s;
  const ram = s.addComp(M.ram('ram')); const cod = s.addComp(M.coding('cod'));
  const leds = s.addComp(M.leds('leds'));
  wire(s, b.kp1, 'Q0', ram, 'WE'); wire(s, b.kp1, 'Q1', ram, 'OE'); wire(s, b.kp1, 'Q2', ram, 'CS');
  wire(s, cod, 'L1', ram, 'A0'); wire(s, cod, 'L2', ram, 'A1'); wire(s, cod, 'L4', ram, 'A2');
  for (let i = 0; i < 4; i++) wire(s, ram, 'D' + i, leds, 'G' + (i + 1));
  s.rebuild();
  const data = [3, 9, 15, 0, 6, 10, 12, 5];
  for (let a = 0; a < 8; a++) {
    // write: data from right coding switch digit connected to D0..D3
    cod.val = [a, data[a]];
    for (let i = 0; i < 4; i++) s.addWire(pin(cod, 'R' + (1 << i)), pin(ram, 'D' + i));
    s.rebuild();
    setKeys(b, [0, 1, 1]); setKeys(b, [0, 1, 0]); setKeys(b, [0, 1, 1]);
    s.wires.filter(w => w.a >= pin(cod, 'R1') && w.a <= pin(cod, 'R8')).forEach(w => s.removeWire(w.id));
    s.rebuild();
  }
  const got = [];
  for (let a = 0; a < 8; a++) {
    cod.val = [a, 0]; setKeys(b, [1, 0, 0]);
    got.push([0, 1, 2, 3].reduce((x, i) => x | (rd(s, ram, 'D' + i) << i), 0));
  }
  eq(got, data, 'RAM write/read');
  setKeys(b, [1, 0, 1]); eq(rd(s, ram, 'D0'), Z, 'RAM not selected: high impedance');
}

/* ---- monoflop and timing ---- */
{
  const b = bench(); const s = b.s;
  const mf = s.addComp(M.mono('mf')); const btn = s.addComp(M.button('btn'));
  wire(s, btn, 'Q', mf, 'T'); s.addWire(pin(mf, 'C'), pin(mf, 'T1')); s.rebuild();
  btn.pressed = true; s.poke(); btn.pressed = false; s.poke();
  eq(rd(s, mf, 'Q'), H, 'monoflop triggered');
  s.advance(500000, 1000); eq(rd(s, mf, 'Q'), H, 'monoflop still on at 0.5 s');
  btn.pressed = true; s.poke(); btn.pressed = false; s.poke(); // non-retriggerable
  s.advance(600000, 1000); eq(rd(s, mf, 'Q'), L, 'monoflop off after 1 s (non-retriggerable)');
}

/* ---- clock generator + divider ---- */
{
  const s = new Sim();
  const clk = s.addComp(M.clock('clk')); const div = s.addComp(M.divider('div', clk));
  const leds = s.addComp(M.leds('leds'));
  s.addWire(pin(clk, 'G'), pin(div, 'IN')); s.addWire(pin(div, 'F1'), pin(leds, 'R1'));
  s.rebuild();
  let toggles = 0, last = rd(s, div, 'F1');
  for (let k = 0; k < 100; k++) { s.advance(50000, 100000); const v = rd(s, div, 'F1'); if (v !== last) toggles++; last = v; }
  eq(toggles, 10, '1 Hz output toggles 10 times in 5 s');
}

/* ---- ADC / DAC ---- */
{
  const s = new Sim();
  const pot = s.addComp(M.pot('pot')); const adc = s.addComp(M.adc('adc')); const dac = s.addComp(M.dac('dac'));
  const btn = s.addComp(M.button('b'));
  s.addWire(pin(pot, 'G'), pin(adc, 'VIN')); s.addWire(pin(btn, 'Q'), pin(adc, 'SOC'));
  for (let i = 0; i < 4; i++) s.addWire(pin(adc, 'D' + i), pin(dac, 'D' + i));
  s.rebuild();
  pot.volts = 3.2; btn.pressed = true; s.poke(); btn.pressed = false; s.poke(); s.advance(1000, 100);
  const code = [0, 1, 2, 3].reduce((a, i) => a | (rd(s, adc, 'D' + i) << i), 0);
  eq(code, 10, 'ADC 3.2 V -> 10');
  eq(Math.abs(s.volt(pin(dac, 'VOUT')) - 3.125) < 1e-9, true, 'DAC 10 -> 3.125 V');
}

/* ---- Schmitt trigger hysteresis ---- */
{
  const s = new Sim();
  const pot = s.addComp(M.pot('pot')); const st = s.addComp(M.schmitt('st'));
  s.addWire(pin(pot, 'G'), pin(st, 'A')); s.rebuild();
  const seq = [];
  for (const v of [0, 1.2, 1.8, 1.2, 0.8, 1.2]) { pot.volts = v; s.poke(); seq.push(rd(s, st, 'Q')); }
  eq(seq, [1, 1, 0, 0, 1, 1], 'Schmitt trigger hysteresis');
}

/* ---- short circuit detection ---- */
{
  const b = bench(); const s = b.s;
  s.addWire(pin(b.hi, 'H'), pin(b.lo, 'L')); s.rebuild();
  eq(s.netShort[s.pinNet[pin(b.hi, 'H')]], 1, 'short circuit H-L detected');
}

/* ---- 7-segment display decoding ---- */
{
  const s = new Sim();
  const disp = s.addComp(M.display('disp')); const cod = s.addComp(M.coding('cod'));
  ['1', '2', '4', '8'].forEach(w => { s.addWire(pin(cod, 'L' + w), pin(disp, 'L' + w)); s.addWire(pin(cod, 'R' + w), pin(disp, 'R' + w)); });
  s.rebuild();
  cod.val = [3, 11]; s.poke();
  eq(disp.current(s), [Fn.HEX7[3], Fn.HEX7[11]], 'display shows 3b');
  const lo = s.addComp(M.constL('lo')); s.addWire(pin(lo, 'L'), pin(disp, 'x')); s.rebuild();
  eq(disp.current(s)[1], 0, 'x=L: right digit segment mode, segments open = off');
}

/* =================== 74xx ICs =================== */
function icBench(part) {
  const s = new Sim();
  const hi = s.addComp(M.constH('H')), lo = s.addComp(M.constL('L'));
  const ic = s.addComp(ICL.createIC(part, 'ic'));
  s.addWire(pin(ic, 'VCC'), pin(hi, 'H')); s.addWire(pin(ic, 'GND'), pin(lo, 'L'));
  const srcs = {};
  const set = (vals) => {
    for (const k in vals) {
      if (!srcs[k]) { srcs[k] = s.addComp(M.button('s' + k)); s.addWire(pin(srcs[k], 'Q'), pin(ic, k)); s.rebuild(); }
      srcs[k].pressed = !!vals[k];
    }
    s.poke();
  };
  s.rebuild();
  const r = (n) => s.netVal[s.pinNet[pin(ic, n)]];
  return { s, ic, set, r, hi, lo };
}
{
  const t2 = [['7400', (a, b) => 1 - (a & b)], ['7408', (a, b) => a & b], ['7432', (a, b) => a | b], ['7402', (a, b) => 1 - (a | b)], ['7486', (a, b) => a ^ b], ['747266', (a, b) => 1 - (a ^ b)]];
  for (const [part, fn] of t2) {
    const t = icBench(part);
    for (let k = 1; k <= 4; k++) for (const [a, b] of [[0, 0], [0, 1], [1, 0], [1, 1]]) {
      t.set({ [k + 'A']: a, [k + 'B']: b }); eq(t.r(k + 'Y'), fn(a, b), `${part} gate ${k} ${a}${b}`);
    }
  }
  const t = icBench('7404');
  for (let k = 1; k <= 6; k++) { t.set({ [k + 'A']: 0 }); eq(t.r(k + 'Y'), 1, '7404 ' + k); t.set({ [k + 'A']: 1 }); eq(t.r(k + 'Y'), 0, '7404 ' + k); }
  // unpowered IC
  const u = icBench('7400'); u.s.wires = u.s.wires.filter(w => w.a !== pin(u.ic, 'VCC')); u.s.dirty = true; u.s.rebuild();
  eq(u.r('1Y'), Z, 'unpowered IC outputs are not driven');
}
{
  const t = icBench('7474');
  t.set({ '1PRE': 1, '1CLR': 0, '1CLK': 0 }); eq(t.r('1Q'), 0, '7474 clear');
  t.set({ '1CLR': 1, '1D': 1 }); t.set({ '1CLK': 1 }); eq(t.r('1Q'), 1, '7474 D=1 on rising edge');
  t.set({ '1D': 0 }); eq(t.r('1Q'), 1, '7474 holds');
  t.set({ '1CLK': 0 }); t.set({ '1CLK': 1 }); eq(t.r('1Q'), 0, '7474 D=0 on rising edge'); eq(t.r('1/Q'), 1, '7474 /Q');
}
{
  for (const part of ['7476', '74112', '74107']) {
    const t = icBench(part);
    t.set({ '1CLR': 0, '1CLK': 1 }); eq(t.r('1Q'), 0, part + ' clear');
    t.set({ '1CLR': 1, '1J': 1, '1K': 1 });
    const seq = [];
    for (let k = 0; k < 4; k++) { t.set({ '1CLK': 0 }); t.set({ '1CLK': 1 }); seq.push(t.r('1Q')); }
    eq(seq, [1, 0, 1, 0], part + ' toggles on falling edge');
  }
}
{
  const t = icBench('74138');
  for (let n = 0; n < 8; n++) {
    t.set({ A: n & 1, B: (n >> 1) & 1, C: n >> 2, G1: 1, '/G2A': 0, '/G2B': 0 });
    eq([0, 1, 2, 3, 4, 5, 6, 7].map(i => t.r('/Y' + i)), [0, 1, 2, 3, 4, 5, 6, 7].map(i => (i === n ? 0 : 1)), '74138 ' + n);
  }
  t.set({ G1: 0 }); eq(t.r('/Y0'), 1, '74138 disabled');
}
{
  const t = icBench('74151');
  for (let n = 0; n < 8; n++) {
    const vals = { A: n & 1, B: (n >> 1) & 1, C: n >> 2, '/G': 0 };
    for (let i = 0; i < 8; i++) vals['D' + i] = i === n ? 1 : 0;
    t.set(vals); eq(t.r('Y'), 1, '74151 select ' + n); eq(t.r('W'), 0, '74151 W ' + n);
  }
}
{
  const t = icBench('7483');
  for (const [a, b, c] of [[5, 7, 0], [15, 1, 0], [9, 9, 1], [0, 0, 0], [15, 15, 1]]) {
    const v = { C0: c }; for (let i = 0; i < 4; i++) { v['A' + (i + 1)] = (a >> i) & 1; v['B' + (i + 1)] = (b >> i) & 1; }
    t.set(v);
    const sum = [1, 2, 3, 4].reduce((x, i) => x | (t.r('Σ' + i) << (i - 1)), 0) + (t.r('C4') << 4);
    eq(sum, a + b + c, `7483 ${a}+${b}+${c}`);
  }
  const t2 = icBench('74283');
  const v = { C0: 0 }; for (let i = 0; i < 4; i++) { v['A' + (i + 1)] = (6 >> i) & 1; v['B' + (i + 1)] = (11 >> i) & 1; }
  t2.set(v); eq([1, 2, 3, 4].reduce((x, i) => x | (t2.r('Σ' + i) << (i - 1)), 0) + (t2.r('C4') << 4), 17, '74283 6+11');
}
{
  const t = icBench('7447');
  t.set({ A: 1, B: 0, C: 0, D: 0 });
  eq(['a', 'b', 'c', 'd', 'e', 'f', 'g'].map(t.r), [1, 0, 0, 1, 1, 1, 1], '7447 shows 1 (active low)');
  const t8 = icBench('7448');
  t8.set({ A: 0, B: 0, C: 0, D: 1 });
  eq(['a', 'b', 'c', 'd', 'e', 'f', 'g'].map(t8.r), [1, 1, 1, 1, 1, 1, 1], '7448 shows 8');
}
{
  const t = icBench('7490');
  // BCD: QA -> CKB
  t.s.addWire(pin(t.ic, 'QA'), pin(t.ic, 'CKB')); t.s.rebuild();
  t.set({ 'R0(1)': 1, 'R0(2)': 1, 'R9(1)': 0, 'R9(2)': 0, CKA: 1 });
  t.set({ 'R0(1)': 0 });
  const v = () => ['QA', 'QB', 'QC', 'QD'].reduce((x, n, i) => x | (t.r(n) << i), 0);
  const seq = [];
  for (let k = 0; k < 11; k++) { t.set({ CKA: 0 }); t.set({ CKA: 1 }); seq.push(v()); }
  eq(seq, [1, 2, 3, 4, 5, 6, 7, 8, 9, 0, 1], '7490 BCD count');
}
{
  const t = icBench('74161');
  t.set({ '/CLR': 0 }); t.set({ '/CLR': 1, '/LOAD': 1, ENP: 1, ENT: 1, CLK: 0 });
  const v = () => ['QA', 'QB', 'QC', 'QD'].reduce((x, n, i) => x | (t.r(n) << i), 0);
  const seq = [];
  for (let k = 0; k < 17; k++) { t.set({ CLK: 1 }); seq.push(v()); t.set({ CLK: 0 }); }
  eq(seq, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 0, 1], '74161 count');
}
{
  const t = icBench('74194');
  t.set({ '/CLR': 0 }); t.set({ '/CLR': 1, S0: 1, S1: 0, SR: 1, CLK: 0 });
  t.set({ CLK: 1 }); t.set({ CLK: 0 });
  eq(['QA', 'QB', 'QC', 'QD'].map(t.r), [1, 0, 0, 0], '74194 shift right');
}
{
  // 7495: MODE=L serial right shift on falling CLK1 (SISO/SIPO), MODE=H parallel load on falling CLK2
  const t = icBench('7495');
  const q = () => ['QA', 'QB', 'QC', 'QD'].map(t.r);
  const pulse1 = () => { t.set({ CLK1: 1 }); t.set({ CLK1: 0 }); };
  const pulse2 = () => { t.set({ CLK2: 1 }); t.set({ CLK2: 0 }); };
  t.set({ MODE: 0, CLK1: 0, CLK2: 0, SER: 0 });
  for (let k = 0; k < 4; k++) pulse1();
  eq(q(), [0, 0, 0, 0], '7495 cleared by shifting zeros');
  const bits = [1, 0, 1, 1], outQD = [];
  for (const b of bits) { t.set({ SER: b }); pulse1(); }
  eq(q(), [1, 1, 0, 1], '7495 SIPO after 4 clocks (QA = last bit)');
  t.set({ SER: 0 });
  for (let k = 0; k < 4; k++) { outQD.push(t.r('QD')); pulse1(); }
  eq(outQD, bits, '7495 SISO: bits come out at QD in input order');
  t.set({ SER: 1, CLK1: 1 }); eq(q(), [0, 0, 0, 0], '7495 no change on rising CLK1');
  t.set({ CLK1: 0 }); eq(q(), [1, 0, 0, 0], '7495 shifts on falling CLK1');
  t.set({ MODE: 1, A: 0, B: 1, C: 1, D: 0 }); pulse1();
  eq(q(), [1, 0, 0, 0], '7495 CLK1 inhibited in MODE=H');
  pulse2(); eq(q(), [0, 1, 1, 0], '7495 PIPO parallel load on CLK2');
  t.set({ MODE: 0, A: 1, B: 1, C: 1, D: 1 }); pulse2();
  eq(q(), [0, 1, 1, 0], '7495 CLK2 inhibited in MODE=L');
}
{
  const t = icBench('7485');
  const v = { 'A=Bin': 1, 'A>Bin': 0, 'A<Bin': 0 };
  for (let i = 0; i < 4; i++) { v['A' + i] = (9 >> i) & 1; v['B' + i] = (9 >> i) & 1; }
  t.set(v); eq([t.r('A>Bout'), t.r('A=Bout'), t.r('A<Bout')], [0, 1, 0], '7485 equal');
  t.set({ B0: 0 }); eq([t.r('A>Bout'), t.r('A=Bout'), t.r('A<Bout')], [1, 0, 0], '7485 greater');
}
{
  const t = icBench('74125');
  t.set({ '1/G': 0, '1A': 1 }); eq(t.r('1Y'), 1, '74125 enabled');
  t.set({ '1/G': 1 }); eq(t.r('1Y'), Z, '74125 high impedance');
}
{
  // every IC can be created and evaluated with no inputs connected
  for (const part of Object.keys(ICL.ICs)) {
    const t = icBench(part);
    eq(t.ic.pins.length === ICL.ICs[part].pins.length && [14, 16, 24].includes(t.ic.pins.length), true, part + ' pin count');
  }
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
