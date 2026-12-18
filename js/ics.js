/*
 * hera Digital Panel Simulator - library of real 74xx integrated circuits.
 * Pin numbers follow the standard DIP datasheets (TI / Fairchild / NXP).
 * Inputs behave like 74LS TTL inputs: an unconnected input reads HIGH.
 * An IC only works when VCC is connected to H (+5 V) and GND to L (0 V).
 */
(function (root) {
  'use strict';
  const isNode = typeof module !== 'undefined' && module.exports;
  const E = isNode ? require('./engine.js') : root.Hera;
  const C = isNode ? require('./components.js') : root.Hera;
  const { L, H, Z, X } = E.Logic;
  const Lg = E.Logic;
  const F = C.Fn;
  const rnd = () => (Math.random() < 0.5 ? L : H);

  // pin spec string: "i:NAME" input, "o:NAME" output, "t:NAME" tri-state output, "c:NAME" open collector,
  // "v" VCC, "g" GND, "n" not connected
  const IC = {};
  function def(part, title, family, pins, f, extra) {
    IC[part] = Object.assign({ part, title, family, pins, f }, extra || {});
  }

  const gates2 = (fn) => (o, r, w, map) => { for (const [a, b, y] of map) w(y, fn(r(a), r(b))); };
  const quad = ['1A', '1B', '1Y', '2A', '2B', '2Y', '3A', '3B', '3Y', '4A', '4B', '4Y'];
  const quadMap = [['1A', '1B', '1Y'], ['2A', '2B', '2Y'], ['3A', '3B', '3Y'], ['4A', '4B', '4Y']];
  const P_00 = ['i:1A', 'i:1B', 'o:1Y', 'i:2A', 'i:2B', 'o:2Y', 'g', 'o:3Y', 'i:3A', 'i:3B', 'o:4Y', 'i:4A', 'i:4B', 'v'];
  const nand = (a, b) => Lg.not(Lg.and([a, b]));
  const nor = (a, b) => Lg.not(Lg.or([a, b]));

  def('7400', 'Quad 2-input NAND gate', '74LS00', P_00, (o, r, w) => gates2(nand)(o, r, w, quadMap),
    { table: 'Y = /(A·B)' });
  def('7402', 'Quad 2-input NOR gate', '74LS02',
    ['o:1Y', 'i:1A', 'i:1B', 'o:2Y', 'i:2A', 'i:2B', 'g', 'i:3A', 'i:3B', 'o:3Y', 'i:4A', 'i:4B', 'o:4Y', 'v'],
    (o, r, w) => gates2(nor)(o, r, w, quadMap), { table: 'Y = /(A+B)' });
  const P_04 = ['i:1A', 'o:1Y', 'i:2A', 'o:2Y', 'i:3A', 'o:3Y', 'g', 'o:4Y', 'i:4A', 'o:5Y', 'i:5A', 'o:6Y', 'i:6A', 'v'];
  def('7404', 'Hex inverter', '74LS04', P_04, (o, r, w) => { for (let i = 1; i <= 6; i++) w(i + 'Y', Lg.not(r(i + 'A'))); },
    { table: 'Y = /A' });
  def('7408', 'Quad 2-input AND gate', '74LS08', P_00, (o, r, w) => gates2((a, b) => Lg.and([a, b]))(o, r, w, quadMap),
    { table: 'Y = A·B' });
  const P_10 = ['i:1A', 'i:1B', 'i:2A', 'i:2B', 'i:2C', 'o:2Y', 'g', 'o:3Y', 'i:3A', 'i:3B', 'i:3C', 'o:1Y', 'i:1C', 'v'];
  const tri3 = (fn) => (o, r, w) => { for (const k of ['1', '2', '3']) w(k + 'Y', fn([r(k + 'A'), r(k + 'B'), r(k + 'C')])); };
  def('7410', 'Triple 3-input NAND gate', '74LS10', P_10, tri3(a => Lg.not(Lg.and(a))), { table: 'Y = /(A·B·C)' });
  def('7411', 'Triple 3-input AND gate', '74LS11', P_10, tri3(a => Lg.and(a)), { table: 'Y = A·B·C' });
  def('7414', 'Hex Schmitt-trigger inverter', '74LS14', P_04, (o, r, w) => { for (let i = 1; i <= 6; i++) w(i + 'Y', Lg.not(r(i + 'A'))); },
    { table: 'Y = /A (hysteresis)' });
  const P_20 = ['i:1A', 'i:1B', 'n', 'i:1C', 'i:1D', 'o:1Y', 'g', 'o:2Y', 'i:2A', 'i:2B', 'n', 'i:2C', 'i:2D', 'v'];
  const dual4 = (fn) => (o, r, w) => { for (const k of ['1', '2']) w(k + 'Y', fn([r(k + 'A'), r(k + 'B'), r(k + 'C'), r(k + 'D')])); };
  def('7420', 'Dual 4-input NAND gate', '74LS20', P_20, dual4(a => Lg.not(Lg.and(a))), { table: 'Y = /(A·B·C·D)' });
  def('7421', 'Dual 4-input AND gate', '74LS21', P_20, dual4(a => Lg.and(a)), { table: 'Y = A·B·C·D' });
  def('7427', 'Triple 3-input NOR gate', '74LS27', P_10, tri3(a => Lg.not(Lg.or(a))), { table: 'Y = /(A+B+C)' });
  def('7430', '8-input NAND gate', '74LS30',
    ['i:A', 'i:B', 'i:C', 'i:D', 'i:E', 'i:F', 'g', 'o:Y', 'n', 'n', 'i:G', 'i:H', 'n', 'v'],
    (o, r, w) => w('Y', Lg.not(Lg.and(['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'].map(r)))), { table: 'Y = /(A·B·C·D·E·F·G·H)' });
  def('7432', 'Quad 2-input OR gate', '74LS32', P_00, (o, r, w) => gates2((a, b) => Lg.or([a, b]))(o, r, w, quadMap),
    { table: 'Y = A+B' });
  def('7486', 'Quad 2-input XOR gate', '74LS86', P_00, (o, r, w) => gates2(Lg.xor)(o, r, w, quadMap), { table: 'Y = A⊕B' });
  def('747266', 'Quad 2-input XNOR gate', '74HC7266',
    ['i:1A', 'i:1B', 'o:1Y', 'o:2Y', 'i:2A', 'i:2B', 'g', 'i:3A', 'i:3B', 'o:3Y', 'o:4Y', 'i:4A', 'i:4B', 'v'],
    (o, r, w) => gates2((a, b) => Lg.not(Lg.xor(a, b)))(o, r, w, quadMap), { table: 'Y = /(A⊕B)' });

  /* ---- flip-flops ---- */
  def('7474', 'Dual D flip-flop, positive edge, preset & clear', '74LS74',
    ['i:1CLR', 'i:1D', 'i:1CLK', 'i:1PRE', 'o:1Q', 'o:1/Q', 'g', 'o:2/Q', 'o:2Q', 'i:2PRE', 'i:2CLK', 'i:2D', 'i:2CLR', 'v'],
    (o, r, w) => {
      for (const k of ['1', '2']) {
        const st = o.st[k];
        const clk = r(k + 'CLK'), pre = r(k + 'PRE'), clr = r(k + 'CLR');
        const rise = st.lc === L && clk === H;
        if (clk !== X) st.lc = clk;
        let q, nq;
        if (pre === L && clr === L) { q = H; nq = H; st.both = true; }
        else {
          if (st.both) { st.both = false; st.q = pre === L ? H : clr === L ? L : rnd(); }
          if (pre === L) st.q = H;
          else if (clr === L) st.q = L;
          else if (pre > 1 || clr > 1) st.q = X;
          else if (rise) { const d = r(k + 'D'); st.q = d > 1 ? X : d; }
          q = st.q; nq = Lg.not(st.q);
        }
        w(k + 'Q', q); w(k + '/Q', nq);
      }
    }, { state: () => ({ st: { 1: { q: rnd(), lc: H }, 2: { q: rnd(), lc: H } } }), table: 'Q+ = D on ↑CLK; /PRE=L → Q=1; /CLR=L → Q=0' });

  def('7475', '4-bit bistable latch (D latch)', '74LS75',
    ['o:1/Q', 'i:1D', 'i:2D', 'i:3C4', 'v', 'i:3D', 'i:4D', 'o:4/Q', 'o:4Q', 'o:3/Q', 'o:3Q', 'g', 'i:1C2', 'o:2/Q', 'o:2Q', 'o:1Q'],
    (o, r, w) => {
      for (let i = 1; i <= 4; i++) {
        const c = r(i <= 2 ? '1C2' : '3C4');
        if (c === H) { const d = r(i + 'D'); o.q[i] = d > 1 ? X : d; }
        w(i + 'Q', o.q[i]); w(i + '/Q', Lg.not(o.q[i]));
      }
    }, { state: () => ({ q: [0, rnd(), rnd(), rnd(), rnd()] }), table: 'C=H: Q follows D; C=L: Q stored' });

  const jkPair = (names) => (o, r, w) => {
    for (const k of ['1', '2']) {
      const n = names(k);
      const S = n.pre ? r(n.pre) : H;
      const res = F.jkStep(o.st[k], S, r(n.clr), r(n.clk), r(n.j), r(n.k));
      w(k + 'Q', res[0]); w(k + '/Q', res[1]);
    }
  };
  const jkState = () => ({ st: { 1: { q: rnd(), lastC: H }, 2: { q: rnd(), lastC: H } } });
  def('7476', 'Dual JK flip-flop, preset & clear (negative edge)', '74LS76A',
    ['i:1CLK', 'i:1PRE', 'i:1CLR', 'i:1J', 'v', 'i:2CLK', 'i:2PRE', 'i:2CLR', 'i:2J', 'o:2/Q', 'o:2Q', 'i:2K', 'g', 'o:1/Q', 'o:1Q', 'i:1K'],
    jkPair(k => ({ pre: k + 'PRE', clr: k + 'CLR', clk: k + 'CLK', j: k + 'J', k: k + 'K' })),
    { state: jkState, table: 'on ↓CLK: JK=00 hold, 01 Q=0, 10 Q=1, 11 toggle' });
  def('74107', 'Dual JK flip-flop with clear (negative edge)', '74LS107',
    ['i:1J', 'o:1/Q', 'o:1Q', 'i:1K', 'o:2Q', 'o:2/Q', 'g', 'i:2J', 'i:2CLK', 'i:2CLR', 'i:2K', 'i:1CLK', 'i:1CLR', 'v'],
    jkPair(k => ({ pre: null, clr: k + 'CLR', clk: k + 'CLK', j: k + 'J', k: k + 'K' })),
    { state: jkState, table: 'on ↓CLK: JK=00 hold, 01 Q=0, 10 Q=1, 11 toggle' });
  def('74112', 'Dual JK flip-flop, preset & clear (negative edge)', '74LS112',
    ['i:1CLK', 'i:1K', 'i:1J', 'i:1PRE', 'o:1Q', 'o:1/Q', 'o:2/Q', 'g', 'o:2Q', 'i:2PRE', 'i:2J', 'i:2K', 'i:2CLK', 'i:2CLR', 'i:1CLR', 'v'],
    jkPair(k => ({ pre: k + 'PRE', clr: k + 'CLR', clk: k + 'CLK', j: k + 'J', k: k + 'K' })),
    { state: jkState, table: 'on ↓CLK: JK=00 hold, 01 Q=0, 10 Q=1, 11 toggle' });

  /* ---- decoders / encoders ---- */
  def('7442', 'BCD to decimal decoder (outputs active low)', '74LS42',
    ['o:0', 'o:1', 'o:2', 'o:3', 'o:4', 'o:5', 'o:6', 'g', 'o:7', 'o:8', 'o:9', 'i:D', 'i:C', 'i:B', 'i:A', 'v'],
    (o, r, w) => {
      const n = Lg.bits([r('A'), r('B'), r('C'), r('D')]);
      for (let i = 0; i < 10; i++) w(String(i), n < 0 ? X : (n === i ? L : H));
    }, { table: 'output n = L when DCBA = n (0..9), inputs 10..15: all H' });

  const SEG47 = [0x3F, 0x06, 0x5B, 0x4F, 0x66, 0x6D, 0x7C, 0x07, 0x7F, 0x67, 0x58, 0x4C, 0x62, 0x69, 0x78, 0x00];
  const seg7 = (activeLow) => (o, r, w) => {
    const segs = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];
    const lt = r('/LT'), bi = r('/BI'), rbi = r('/RBI');
    const n = Lg.bits([r('A'), r('B'), r('C'), r('D')]);
    let pat;
    if (bi === L) pat = 0;
    else if (lt === L) pat = 0x7F;
    else if (n < 0) pat = -1;
    else if (n === 0 && rbi === L) pat = 0;
    else pat = SEG47[n];
    segs.forEach((s, i) => {
      const on = pat < 0 ? X : (pat >> i) & 1;
      w(s, on === X ? X : activeLow ? (on ? L : H) : on);
    });
  };
  const P_47 = ['i:B', 'i:C', 'i:/LT', 'i:/BI', 'i:/RBI', 'i:D', 'i:A', 'g', 'o:e', 'o:d', 'o:c', 'o:b', 'o:a', 'o:g', 'o:f', 'v'];
  def('7447', 'BCD to 7-segment decoder/driver (outputs active low)', '74LS47', P_47, seg7(true),
    { table: 'segment output L = segment on (common-anode display)' });
  def('7448', 'BCD to 7-segment decoder (outputs active high)', '74LS48', P_47, seg7(false),
    { table: 'segment output H = segment on (common-cathode display / panel display x=L)' });

  def('74138', '3-to-8 line decoder/demultiplexer', '74LS138',
    ['i:A', 'i:B', 'i:C', 'i:/G2A', 'i:/G2B', 'i:G1', 'o:/Y7', 'g', 'o:/Y6', 'o:/Y5', 'o:/Y4', 'o:/Y3', 'o:/Y2', 'o:/Y1', 'o:/Y0', 'v'],
    (o, r, w) => {
      const en = Lg.and([r('G1'), Lg.not(r('/G2A')), Lg.not(r('/G2B'))]);
      const n = Lg.bits([r('A'), r('B'), r('C')]);
      for (let i = 0; i < 8; i++) w('/Y' + i, en === L ? H : (en === X || n < 0) ? X : (n === i ? L : H));
    }, { table: 'G1=H, /G2A=/G2B=L: /Yn = L for CBA = n' });
  def('74139', 'Dual 2-to-4 line decoder/demultiplexer', '74LS139',
    ['i:1/G', 'i:1A', 'i:1B', 'o:1/Y0', 'o:1/Y1', 'o:1/Y2', 'o:1/Y3', 'g', 'o:2/Y3', 'o:2/Y2', 'o:2/Y1', 'o:2/Y0', 'i:2B', 'i:2A', 'i:2/G', 'v'],
    (o, r, w) => {
      for (const k of ['1', '2']) {
        const g = r(k + '/G'), n = Lg.bits([r(k + 'A'), r(k + 'B')]);
        for (let i = 0; i < 4; i++) w(k + '/Y' + i, g === H ? H : (g === X || n < 0) ? X : (n === i ? L : H));
      }
    }, { table: '/G=L: /Yn = L for BA = n' });
  def('74147', '10-to-4 line priority encoder (active low)', '74LS147',
    ['i:/4', 'i:/5', 'i:/6', 'i:/7', 'i:/8', 'o:/C', 'o:/B', 'g', 'o:/A', 'i:/9', 'i:/1', 'i:/2', 'i:/3', 'o:/D', 'n', 'v'],
    (o, r, w) => {
      let n = 0, bad = false;
      for (let i = 9; i >= 1; i--) { const v = r('/' + i); if (v > 1) { bad = true; break; } if (v === L) { n = i; break; } }
      ['/A', '/B', '/C', '/D'].forEach((p, b) => w(p, bad ? X : ((n >> b) & 1) ? L : H));
    }, { table: 'highest active (L) input n gives /D/C/B/A = complement of n' });
  def('74148', '8-to-3 line priority encoder (active low)', '74LS148',
    ['i:/4', 'i:/5', 'i:/6', 'i:/7', 'i:/EI', 'o:/A2', 'o:/A1', 'g', 'o:/A0', 'i:/0', 'i:/1', 'i:/2', 'i:/3', 'o:/GS', 'o:/EO', 'v'],
    (o, r, w) => {
      const ei = r('/EI');
      if (ei !== L) { ['/A0', '/A1', '/A2', '/GS', '/EO'].forEach(p => w(p, ei === H ? H : X)); return; }
      let n = -1, bad = false;
      for (let i = 7; i >= 0; i--) { const v = r('/' + i); if (v > 1) { bad = true; break; } if (v === L) { n = i; break; } }
      if (bad) { ['/A0', '/A1', '/A2', '/GS', '/EO'].forEach(p => w(p, X)); return; }
      if (n < 0) { ['/A0', '/A1', '/A2', '/GS'].forEach(p => w(p, H)); w('/EO', L); return; }
      ['/A0', '/A1', '/A2'].forEach((p, b) => w(p, ((n >> b) & 1) ? L : H));
      w('/GS', L); w('/EO', H);
    }, { table: '/EI=L: highest active input n → /A2/A1/A0 = complement of n' });

  /* ---- multiplexers ---- */
  def('74151', '8-to-1 data selector/multiplexer', '74LS151',
    ['i:D3', 'i:D2', 'i:D1', 'i:D0', 'o:Y', 'o:W', 'i:/G', 'g', 'i:C', 'i:B', 'i:A', 'i:D7', 'i:D6', 'i:D5', 'i:D4', 'v'],
    (o, r, w) => {
      const g = r('/G'), n = Lg.bits([r('A'), r('B'), r('C')]);
      const y = g === H ? L : (g === X || n < 0) ? X : r('D' + n);
      w('Y', y); w('W', Lg.not(y));
    }, { table: '/G=L: Y = D(CBA), W = /Y' });
  def('74153', 'Dual 4-to-1 data selector/multiplexer', '74LS153',
    ['i:1/G', 'i:B', 'i:1C3', 'i:1C2', 'i:1C1', 'i:1C0', 'o:1Y', 'g', 'o:2Y', 'i:2C0', 'i:2C1', 'i:2C2', 'i:2C3', 'i:A', 'i:2/G', 'v'],
    (o, r, w) => {
      const n = Lg.bits([r('A'), r('B')]);
      for (const k of ['1', '2']) { const g = r(k + '/G'); w(k + 'Y', g === H ? L : (g === X || n < 0) ? X : r(k + 'C' + n)); }
    }, { table: '/G=L: Y = C(BA)' });
  def('74157', 'Quad 2-to-1 data selector/multiplexer', '74LS157',
    ['i:S', 'i:1A', 'i:1B', 'o:1Y', 'i:2A', 'i:2B', 'o:2Y', 'g', 'o:3Y', 'i:3B', 'i:3A', 'o:4Y', 'i:4B', 'i:4A', 'i:/G', 'v'],
    (o, r, w) => {
      const g = r('/G'), sel = r('S');
      for (const k of ['1', '2', '3', '4']) w(k + 'Y', g === H ? L : (g === X || sel === X) ? X : r(k + (sel === H ? 'B' : 'A')));
    }, { table: '/G=L: Y = A when S=L, Y = B when S=H' });

  /* ---- arithmetic ---- */
  const addEval = (o, r, w) => {
    const res = F.add4(['A1', 'A2', 'A3', 'A4'].map(r), ['B1', 'B2', 'B3', 'B4'].map(r), r('C0'));
    ['Σ1', 'Σ2', 'Σ3', 'Σ4'].forEach((p, i) => w(p, res[i]));
    w('C4', res[4]);
  };
  def('7483', '4-bit binary full adder (fast carry)', '74LS83A',
    ['i:A4', 'o:Σ3', 'i:A3', 'i:B3', 'v', 'o:Σ2', 'i:B2', 'i:A2', 'o:Σ1', 'i:A1', 'i:B1', 'g', 'i:C0', 'o:C4', 'o:Σ4', 'i:B4'],
    addEval, { table: 'Σ = A + B + C0, carry out C4' });
  def('74283', '4-bit binary full adder (fast carry)', '74LS283',
    ['o:Σ2', 'i:B2', 'i:A2', 'o:Σ1', 'i:A1', 'i:B1', 'i:C0', 'g', 'o:C4', 'o:Σ4', 'i:B4', 'i:A4', 'o:Σ3', 'i:A3', 'i:B3', 'v'],
    addEval, { table: 'Σ = A + B + C0, carry out C4' });
  def('7485', '4-bit magnitude comparator', '74LS85',
    ['i:B3', 'i:A<Bin', 'i:A=Bin', 'i:A>Bin', 'o:A>Bout', 'o:A=Bout', 'o:A<Bout', 'g', 'i:B0', 'i:A0', 'i:B1', 'i:A1', 'i:A2', 'i:B2', 'i:A3', 'v'],
    (o, r, w) => {
      const res = F.comp85(['A0', 'A1', 'A2', 'A3'].map(r), ['B0', 'B1', 'B2', 'B3'].map(r), r('A>Bin'), r('A=Bin'), r('A<Bin'));
      w('A>Bout', res[0]); w('A=Bout', res[1]); w('A<Bout', res[2]);
    }, { table: 'compares A3..A0 with B3..B0; cascade inputs used when A=B' });
  def('74181', '4-bit arithmetic logic unit', '74LS181',
    ['i:B0', 'i:A0', 'i:S3', 'i:S2', 'i:S1', 'i:S0', 'i:Cn', 'i:M', 'o:F0', 'o:F1', 'o:F2', 'g', 'o:F3', 'c:A=B', 'o:P', 'o:Cn+4', 'o:G', 'i:B3', 'i:A3', 'i:B2', 'i:A2', 'i:B1', 'i:A1', 'v'],
    (o, r, w) => {
      const res = F.alu181(['A0', 'A1', 'A2', 'A3'].map(r), ['B0', 'B1', 'B2', 'B3'].map(r), ['S0', 'S1', 'S2', 'S3'].map(r), r('M'), r('Cn'));
      ['F0', 'F1', 'F2', 'F3'].forEach((p, i) => w(p, res.F[i]));
      w('Cn+4', res.cn4); w('P', res.P); w('G', res.G); w('A=B', res.eq); // open collector on the real chip (needs a pull-up resistor)
    }, { table: 'see function table (active-high data). A=B is open collector' });

  /* ---- counters ---- */
  const ripple = (mod5or8, nine) => (o, r, w) => {
    // 7490 / 7493: QA toggles on ↓CKA; QB..QD form a /5 (7490) or /8 (7493) counter on ↓CKB
    const a = r('CKA'), b = r('CKB');
    const fa = o.la === H && a === L, fb = o.lb === H && b === L;
    if (a !== X) o.la = a; if (b !== X) o.lb = b;
    const r0 = Lg.and([r('R0(1)'), r('R0(2)')]);
    const r9 = nine ? Lg.and([r('R9(1)'), r('R9(2)')]) : L;
    if (r9 === H) { o.qa = 1; o.qbcd = 4; }
    else if (r0 === H) { o.qa = 0; o.qbcd = 0; }
    else {
      if (fa) o.qa ^= 1;
      if (fb) o.qbcd = (o.qbcd + 1) % mod5or8;
    }
    w('QA', o.qa);
    w('QB', o.qbcd & 1); w('QC', (o.qbcd >> 1) & 1); w('QD', (o.qbcd >> 2) & 1);
  };
  def('7490', 'Decade counter (÷2 and ÷5)', '74LS90',
    ['i:CKB', 'i:R0(1)', 'i:R0(2)', 'n', 'v', 'i:R9(1)', 'i:R9(2)', 'o:QC', 'o:QB', 'g', 'o:QD', 'o:QA', 'n', 'i:CKA'],
    ripple(5, true), {
      state: () => ({ qa: Math.random() < 0.5 ? 1 : 0, qbcd: Math.floor(Math.random() * 5), la: H, lb: H }),
      table: 'BCD count: connect QA to CKB, clock CKA (↓). R0(1)·R0(2)=H → 0, R9(1)·R9(2)=H → 9'
    });
  def('7493', '4-bit binary counter (÷2 and ÷8)', '74LS93',
    ['i:CKB', 'i:R0(1)', 'i:R0(2)', 'n', 'v', 'n', 'n', 'o:QC', 'o:QB', 'g', 'o:QD', 'o:QA', 'n', 'i:CKA'],
    ripple(8, false), {
      state: () => ({ qa: Math.random() < 0.5 ? 1 : 0, qbcd: Math.floor(Math.random() * 8), la: H, lb: H }),
      table: '÷16: connect QA to CKB, clock CKA (↓). R0(1)·R0(2)=H → 0'
    });
  const P_161 = ['i:/CLR', 'i:CLK', 'i:A', 'i:B', 'i:C', 'i:D', 'i:ENP', 'g', 'i:/LOAD', 'i:ENT', 'o:QD', 'o:QC', 'o:QB', 'o:QA', 'o:RCO', 'v'];
  const sync161 = (syncClear, mod) => (o, r, w) => {
    const clk = r('CLK');
    const rise = o.lc === L && clk === H;
    if (clk !== X) o.lc = clk;
    const clr = r('/CLR');
    if (!syncClear && clr === L) o.q = 0;
    else if (rise) {
      if (syncClear && clr === L) o.q = 0;
      else if (r('/LOAD') === L) { const d = Lg.bits(['A', 'B', 'C', 'D'].map(r)); o.q = d; }
      else if (r('ENP') === H && r('ENT') === H && o.q >= 0) o.q = (o.q + 1) % mod;
    }
    ['QA', 'QB', 'QC', 'QD'].forEach((p, i) => w(p, o.q < 0 ? X : (o.q >> i) & 1));
    w('RCO', (o.q === mod - 1 && r('ENT') === H) ? H : L);
  };
  const ctrState = () => ({ q: Math.floor(Math.random() * 16), lc: H });
  def('74160', 'Synchronous decade counter, async clear', '74LS160', P_161, sync161(false, 10),
    { state: () => ({ q: Math.floor(Math.random() * 10), lc: H }), table: '↑CLK counts when ENP=ENT=H; /LOAD=L loads DCBA on ↑CLK; /CLR=L clears at once' });
  def('74161', 'Synchronous 4-bit binary counter, async clear', '74LS161', P_161, sync161(false, 16),
    { state: ctrState, table: '↑CLK counts when ENP=ENT=H; /LOAD=L loads DCBA on ↑CLK; /CLR=L clears at once' });
  def('74163', 'Synchronous 4-bit binary counter, sync clear', '74LS163', P_161, sync161(true, 16),
    { state: ctrState, table: '↑CLK counts when ENP=ENT=H; /LOAD=L loads; /CLR=L clears on ↑CLK' });
  const P_193 = ['i:B', 'o:QB', 'o:QA', 'i:DOWN', 'i:UP', 'o:QC', 'o:QD', 'g', 'i:D', 'i:C', 'i:/LOAD', 'o:/CO', 'o:/BO', 'i:CLR', 'i:A', 'v'];
  const ud = (max) => (o, r, w) => {
    const res = F.ctr193(o, r('CLR'), r('UP'), r('DOWN'), r('/LOAD'), ['A', 'B', 'C', 'D'].map(r), max);
    ['QA', 'QB', 'QC', 'QD'].forEach((p, i) => w(p, res.q < 0 ? X : (res.q >> i) & 1));
    w('/CO', res.co); w('/BO', res.bo);
  };
  def('74192', 'Synchronous up/down decade counter', '74LS192', P_193, ud(9),
    { state: () => ({ q: Math.floor(Math.random() * 10), lu: H, ld: H }), table: '↑UP counts up, ↑DOWN counts down, CLR=H → 0, /LOAD=L loads DCBA' });
  def('74193', 'Synchronous up/down 4-bit binary counter', '74LS193', P_193, ud(15),
    { state: () => ({ q: Math.floor(Math.random() * 16), lu: H, ld: H }), table: '↑UP counts up, ↑DOWN counts down, CLR=H → 0, /LOAD=L loads DCBA' });

  /* ---- shift registers ---- */
  def('74194', '4-bit bidirectional universal shift register', '74LS194',
    ['i:/CLR', 'i:SR', 'i:A', 'i:B', 'i:C', 'i:D', 'i:SL', 'g', 'i:S0', 'i:S1', 'i:CLK', 'o:QD', 'o:QC', 'o:QB', 'o:QA', 'v'],
    (o, r, w) => {
      F.sr194(o, r('/CLR'), r('CLK'), r('S0'), r('S1'), r('SR'), r('SL'), ['A', 'B', 'C', 'D'].map(r));
      ['QA', 'QB', 'QC', 'QD'].forEach((p, i) => w(p, o.q[i]));
    }, { state: () => ({ q: [rnd(), rnd(), rnd(), rnd()], lc: H }), table: 'S1S0: 00 hold, 01 shift right (SR→QA), 10 shift left (SL→QD), 11 load' });
  def('7495', '4-bit shift register, parallel in / parallel out (right shift, parallel load)', '74LS95',
    ['i:SER', 'i:A', 'i:B', 'i:C', 'i:D', 'i:MODE', 'g', 'i:CLK2', 'i:CLK1', 'o:QD', 'o:QC', 'o:QB', 'o:QA', 'v'],
    (o, r, w) => {
      // both clocks act on the falling edge; MODE=L: CLK1 shifts right (SER -> QA -> QB -> QC -> QD),
      // MODE=H: CLK2 loads A..D in parallel (shift left by wiring QB->A, QC->B, QD->C, serial in -> D)
      const m = r('MODE'), c1 = r('CLK1'), c2 = r('CLK2');
      const f1 = o.l1 === H && c1 === L, f2 = o.l2 === H && c2 === L;
      if (c1 !== X) o.l1 = c1; if (c2 !== X) o.l2 = c2;
      const v = (x) => (x > 1 ? X : x);
      if (m === L && f1) o.q = [v(r('SER'))].concat(o.q.slice(0, 3));
      else if (m === H && f2) o.q = ['A', 'B', 'C', 'D'].map(c => v(r(c)));
      else if (m === X && (f1 || f2)) o.q = [X, X, X, X];
      w('QA', o.q[0]); w('QB', o.q[1]); w('QC', o.q[2]); w('QD', o.q[3]);
    }, { state: () => ({ q: Array.from({ length: 4 }, rnd), l1: L, l2: L }),
      table: 'MODE=L: ↓CLK1 shifts right (SER→QA→QB→QC→QD); MODE=H: ↓CLK2 loads A..D (left shift by external wiring)' });
  def('74164', '8-bit serial-in parallel-out shift register', '74LS164',
    ['i:A', 'i:B', 'o:QA', 'o:QB', 'o:QC', 'o:QD', 'g', 'i:CLK', 'i:/CLR', 'o:QE', 'o:QF', 'o:QG', 'o:QH', 'v'],
    (o, r, w) => {
      const clk = r('CLK'); const rise = o.lc === L && clk === H; if (clk !== X) o.lc = clk;
      if (r('/CLR') === L) o.q = Array(8).fill(L);
      else if (rise) o.q = [Lg.and([r('A'), r('B')])].concat(o.q.slice(0, 7));
      'ABCDEFGH'.split('').forEach((c, i) => w('Q' + c, o.q[i]));
    }, { state: () => ({ q: Array.from({ length: 8 }, rnd), lc: H }), table: '↑CLK: QA ← A·B, Qn+1 ← Qn' });
  def('74165', '8-bit parallel-in serial-out shift register', '74LS165',
    ['i:SH//LD', 'i:CLK', 'i:E', 'i:F', 'i:G', 'i:H', 'o:/QH', 'g', 'o:QH', 'i:SER', 'i:A', 'i:B', 'i:C', 'i:D', 'i:CLKINH', 'v'],
    (o, r, w) => {
      const clk = Lg.or([r('CLK'), r('CLKINH')]);
      const rise = o.lc === L && clk === H; if (clk !== X) o.lc = clk;
      if (r('SH//LD') === L) o.q = 'ABCDEFGH'.split('').map(c => { const v = r(c); return v > 1 ? X : v; });
      else if (rise) o.q = [r('SER')].concat(o.q.slice(0, 7));
      w('QH', o.q[7]); w('/QH', Lg.not(o.q[7]));
    }, { state: () => ({ q: Array.from({ length: 8 }, rnd), lc: H }), table: 'SH/LD=L loads A..H; ↑CLK shifts towards QH' });

  /* ---- buffers ---- */
  const P_125 = ['i:1/G', 'i:1A', 't:1Y', 'i:2/G', 'i:2A', 't:2Y', 'g', 't:3Y', 'i:3A', 'i:3/G', 't:4Y', 'i:4A', 'i:4/G', 'v'];
  def('74125', 'Quad bus buffer, tri-state (enable active low)', '74LS125', P_125,
    (o, r, w) => { for (const k of ['1', '2', '3', '4']) { const g = r(k + '/G'); w(k + 'Y', g === L ? r(k + 'A') : g === H ? Z : X); } },
    { table: '/G=L: Y = A; /G=H: Y = high impedance' });
  def('74126', 'Quad bus buffer, tri-state (enable active high)', '74LS126',
    P_125.map(p => p.replace('/G', 'G')),
    (o, r, w) => { for (const k of ['1', '2', '3', '4']) { const g = r(k + 'G'); w(k + 'Y', g === H ? r(k + 'A') : g === L ? Z : X); } },
    { table: 'G=H: Y = A; G=L: Y = high impedance' });

  /* ---------- build a simulator component from a definition ---------- */
  let requirePower = true;
  function create(part, id) {
    const d = IC[part];
    if (!d) throw new Error('unknown IC ' + part);
    const pins = [];
    const pinNo = {}; // name -> pin number
    const outs = [];
    d.pins.forEach((spec, k) => {
      const no = k + 1;
      let name, dir, pull = null;
      if (spec === 'v') { name = 'VCC'; dir = 'in'; }
      else if (spec === 'g') { name = 'GND'; dir = 'in'; }
      else if (spec === 'n') { name = 'NC' + no; dir = 'pass'; }
      else {
        const [t, nm] = [spec[0], spec.slice(2)];
        name = nm;
        if (t === 'i') { dir = 'in'; pull = 'up'; } else { dir = 'out'; outs.push(nm); }
      }
      pinNo[name] = no;
      pins.push({ n: name, d: dir, pull, weakLoad: name === 'VCC' || name === 'GND', label: name });
    });
    const comp = {
      id, type: 'ic', part, def: d, pins, pinNo, outs, unpowered: false, x: 0, y: 0,
      eval(s) {
        const powered = !requirePower || (s.rawNet(this.p.VCC) === H && s.rawNet(this.p.GND) === L);
        this.unpowered = !powered;
        if (!powered) { for (const o of this.outs) s.wr(this.p[o], Z); return; }
        const r = (n) => s.rd(this.p[n]);
        const w = (n, v) => s.wr(this.p[n], v);
        d.f(this, r, w);
      },
      onPower(on) { if (on && d.state) Object.assign(this, d.state()); },
    };
    if (d.state) Object.assign(comp, d.state());
    return comp;
  }

  const api = {
    ICs: IC,
    createIC: create,
    setRequirePower(v) { requirePower = v; },
    getRequirePower() { return requirePower; },
  };
  if (isNode) module.exports = api;
  else Object.assign(root.Hera, api);
})(typeof window !== 'undefined' ? window : globalThis);
