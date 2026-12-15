/*
 * hera Digital Panel Simulator - drawing of the panel (SVG) and creation of its modules.
 * Layout follows the real Digital Panel 520.010.530 (photos of the kit) and the manual.
 */
(function (root) {
  'use strict';
  const NS = 'http://www.w3.org/2000/svg';
  const RS = 26; // row spacing between jacks
  const Mods = () => root.Hera.Modules;

  function el(tag, attrs, parent, text) {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (text !== undefined) e.textContent = text;
    if (parent) parent.appendChild(e);
    return e;
  }

  class Panel {
    constructor(sim, svgLayer) {
      this.sim = sim;
      this.g = svgLayer;
      this.jacks = new Map();   // 'compId:pin' -> {x, y, el, comp, pin}
      this.comps = {};          // id -> comp
      this.dyn = [];            // functions updating dynamic visuals
      this.W = 2500; this.Hh = 1210;
    }

    add(comp) { this.sim.addComp(comp); this.comps[comp.id] = comp; return comp; }

    /* ---------- primitives ---------- */
    jack(comp, pin, x, y, opts) {
      opts = opts || {};
      const key = comp.id + ':' + pin;
      const g = el('g', { class: 'jack', 'data-key': key, transform: `translate(${x},${y})` }, this.jg);
      el('circle', { r: opts.big ? 11 : 8.5, class: 'jack-ring' }, g);
      el('circle', { r: opts.big ? 6 : 4.6, class: 'jack-hole' }, g);
      el('circle', { r: 13, class: 'jack-hit' }, g);
      this.jacks.set(key, { x, y, el: g, comp, pin });
      return g;
    }
    text(x, y, s, cls, parent, anchor) {
      return el('text', { x, y, class: cls || 'lbl', 'text-anchor': anchor || 'middle' }, parent || this.mg, s);
    }
    box(x, y, w, h, parent, cls) { return el('rect', { x, y, width: w, height: h, class: cls || 'mbox' }, parent || this.mg); }
    line(x1, y1, x2, y2, cls, parent) { return el('line', { x1, y1, x2, y2, class: cls || 'pline' }, parent || this.mg); }
    bubble(x, y, parent) { return el('circle', { cx: x, cy: y, r: 4.2, class: 'bubble' }, parent || this.mg); }

    // left input pin: jack at x, line to bx; optional negation bubble and clock triangle
    inPin(comp, pin, x, bx, y, label, opt) {
      opt = opt || {};
      this.line(x + 8, y, bx, y);
      if (opt.neg) this.bubble(bx - 5, y);
      this.jack(comp, pin, x, y);
      if (opt.clk) el('path', { d: `M${bx} ${y - 6} L${bx + 9} ${y} L${bx} ${y + 6} Z`, class: 'tri' }, this.mg);
      if (label) this.text(bx + (opt.clk ? 12 : 4), y + 4, label, 'plbl', null, 'start');
    }
    outPin(comp, pin, bx, x, y, label, opt) {
      opt = opt || {};
      this.line(bx, y, x - 8, y);
      if (opt.neg) this.bubble(bx + 5, y);
      this.jack(comp, pin, x, y);
      if (label) this.text(bx - 4, y + 4, label, 'plbl', null, 'end');
    }

    /* ---------- build the whole panel ---------- */
    build() {
      const s = this.sim;
      const g = this.g;
      // panel body
      el('rect', { x: 0, y: 0, width: this.W, height: this.Hh, rx: 10, class: 'panel-bg' }, g);
      this.mg = el('g', { class: 'modules' }, g);
      this.jg = el('g', { class: 'jacks' }, g);
      this.dg = el('g', { class: 'dynamic' }, g);

      // screws
      [[20, 20], [this.W - 20, 20], [20, this.Hh - 20], [this.W - 20, this.Hh - 20], [700, 20], [1500, 20], [700, this.Hh - 20], [1500, this.Hh - 20], [2180, 20], [2180, this.Hh - 20]]
        .forEach(([x, y]) => this.screw(x, y));

      // title & logo
      this.logo(30, 48);
      this.text(1180, 40, 'Digital Panel', 'title');
      this.line(330, 33, 1090, 33, 'gline'); this.line(1270, 33, 2120, 33, 'gline');
      this.text(this.W - 170, 40, '520.010.530', 'artno');

      // rails: H (+5V) red at top, L (0V) blue at bottom
      const rh = this.add(Mods().constH('railH'));
      const rl = this.add(Mods().constL('railL'));
      const railHJ = this.add(Mods().junction('railHJ', Array.from({ length: 14 }, (_, i) => 'j' + i)));
      const railLJ = this.add(Mods().junction('railLJ', Array.from({ length: 14 }, (_, i) => 'j' + i)));
      s.ties.push([rh.p.H, railHJ.p.j0]); s.ties.push([rl.p.L, railLJ.p.j0]);
      this.line(300, 66, 2140, 66, 'rail-h');
      this.text(300, 58, 'H (+5V)', 'rail-h-t', null, 'start');
      for (let i = 0; i < 14; i++) this.jack(railHJ, 'j' + i, 420 + i * 120, 66);
      this.line(300, 1165, 2140, 1165, 'rail-l');
      this.text(300, 1190, 'L (⊥)', 'rail-l-t', null, 'start');
      for (let i = 0; i < 14; i++) this.jack(railLJ, 'j' + i, 420 + i * 120, 1165);

      this.buildLeft();
      // ---- column A: 7 AND/NAND gates
      for (let i = 0; i < 7; i++) this.gate4(this.add(Mods().and4('and' + (i + 1))), 330, 110 + i * 148, '&');
      // ---- column B: AND with pull-up, 5 OR/NOR, OR with pull-down
      this.andPU(this.add(Mods().andPU('andpu')), 530, 96);
      for (let i = 0; i < 5; i++) this.gate4(this.add(Mods().or4('or' + (i + 1))), 530, 262 + i * 148, '≥1');
      this.orPD(this.add(Mods().orPD('orpd')), 530, 1000);
      // ---- column C
      for (let i = 0; i < 3; i++) this.andOr(this.add(Mods().andOr('ao' + (i + 1))), 730, 110 + i * 148);
      this.gate2(this.add(Mods().xor('xor')), 730, 552, '=1');
      this.gate2(this.add(Mods().xnor('xnor')), 730, 632, '=');
      this.comp1(this.add(Mods().comp1('comp1')), 730, 720);
      this.mono(this.add(Mods().mono('mono')), 730, 838);
      this.schmitt(this.add(Mods().schmitt('st1')), 730, 1040);
      this.schmitt(this.add(Mods().schmitt('st2')), 730, 1100);
      // ---- column D: 4 JK flip-flops
      for (let i = 0; i < 4; i++) this.jk(this.add(Mods().jk('jk' + (i + 1))), 945, 110 + i * 190);
      // below the JK flip-flops: open collector inverters with common pull-up resistor
      this.ocInv(this.add(Mods().ocInv('oc')), 945, 880);
      // ---- column E: 4 D flip-flops, MUX
      for (let i = 0; i < 4; i++) this.dff(this.add(Mods().dlatch('d' + (i + 1))), 1150, 110 + i * 84);
      this.mux(this.add(Mods().mux('mux')), 1150, 470);
      // ---- column F: adder 1, DX, ADC/DAC
      this.adder(this.add(Mods().adder('add1')), 1350, 110, 'Σ');
      this.dx(this.add(Mods().dx('dx')), 1350, 470);
      this.adcdac(this.add(Mods().adc('adc')), this.add(Mods().dac('dac')), 1316, 780);
      // ---- column G: adder 2, RAM, EEPROM
      this.adder(this.add(Mods().adder('add2')), 1545, 110, 'Σ');
      this.memory(this.add(Mods().ram('ram')), 1545, 420, 'RAM 8x4');
      this.memory(this.add(Mods().eeprom('eeprom')), 1545, 760, 'EEPROM 8x4');
      // ---- column H: counter, ALU
      this.counter(this.add(Mods().counter('ctr')), 1740, 110);
      this.alu(this.add(Mods().alu('alu')), 1740, 440);
      // ---- column I: EN2 bus driver, 4-bit comparator, shift register
      this.busDrv(this.add(Mods().busDrv('en')), 1960, 132);
      this.comp4(this.add(Mods().comp4('comp4')), 1960, 316);
      this.shift(this.add(Mods().shift('srg')), 1960, 646);
      // ---- right column: display, LEDs, adapter field, Sub-D
      this.display(this.add(Mods().display('disp')), 2240, 90);
      this.leds(this.add(Mods().leds('leds')), 2276, 420);
      this.adapter(this.add(Mods().junction('adapt1', ['a', 'b'])), this.add(Mods().junction('adapt2', ['a', 'b'])),
        this.add(Mods().junction('adapt3', ['a', 'b'])), this.add(Mods().junction('adapt4', ['a', 'b'])), 2380, 470);
      this.subD(2140, 880);
    }

    screw(x, y) {
      el('circle', { cx: x, cy: y, r: 9, class: 'screw' }, this.mg);
      el('path', { d: `M${x - 5} ${y}h10M${x} ${y - 5}v10`, class: 'screw-x' }, this.mg);
    }
    logo(x, y) {
      const gg = el('g', { transform: `translate(${x},${y})` }, this.mg);
      el('path', { d: 'M0 -6 L14 -6 L19 -18 L24 6 L29 -12 L33 -6 L44 -6', class: 'logo-wave' }, gg);
      el('text', { x: 50, y: 0, class: 'logo' }, gg, 'hera');
    }

    /* ---------- left strip ---------- */
    buildLeft() {
      const M = Mods();
      // mains
      el('rect', { x: 30, y: 78, width: 52, height: 34, rx: 5, class: 'mains-sock' }, this.mg);
      el('rect', { x: 40, y: 86, width: 32, height: 18, rx: 3, class: 'mains-sock-in' }, this.mg);
      this.text(56, 125, 'MAINS', 'tiny');
      const sw = el('g', { class: 'power-switch', transform: 'translate(110,80)' }, this.dg);
      el('rect', { x: 0, y: 0, width: 66, height: 32, rx: 3, class: 'pw-body' }, sw);
      this.pwRocker = el('rect', { x: 34, y: 4, width: 28, height: 24, rx: 2, class: 'pw-on' }, sw);
      el('title', {}, sw, 'Mains switch (power on/off)');
      this.powerSwitchEl = sw;

      this.keypad(this.add(M.keypad('kp1')), 30, 150);
      this.keypad(this.add(M.keypad('kp2')), 30, 430);
      this.startButton(this.add(M.button('btn')), 30, 728);
      this.coding(this.add(M.coding('cod')), 105, 730);
      const clk = this.add(M.clock('clk'));
      this.clockDiv(clk, this.add(M.divider('div', clk)), 150, 880);
      this.pot(this.add(M.pot('pot')), 28, 960);
    }

    keypad(c, x, y) {
      el('rect', { x, y: y + 18, width: 140, height: 222, rx: 4, class: 'kp-frame' }, this.mg);
      el('line', { x1: x + 70, y1: y + 22, x2: x + 70, y2: y + 236, class: 'kp-split' }, this.mg);
      // H jack at top, L at bottom
      this.jack(c, 'H', x + 200, y + 4); this.text(x + 222, y + 8, 'H', 'plbl', null, 'start');
      this.jack(c, 'L', x + 200, y + 256); this.text(x + 222, y + 262, 'L', 'plbl', null, 'start');
      this.text(x + 183, y + 262, '⊥', 'plbl');
      for (let i = 0; i < 4; i++) {
        const ry = y + 30 + i * 52;
        const bL = el('g', { class: 'kbtn', 'data-kp': c.id, 'data-key': i, 'data-v': 0, transform: `translate(${x + 10},${ry})` }, this.dg);
        el('rect', { width: 52, height: 44, rx: 3, class: 'kbtn-face' }, bL); el('text', { x: 26, y: 30, class: 'kbtn-t' }, bL, 'L');
        const bH = el('g', { class: 'kbtn', 'data-kp': c.id, 'data-key': i, 'data-v': 1, transform: `translate(${x + 78},${ry})` }, this.dg);
        el('rect', { width: 52, height: 44, rx: 3, class: 'kbtn-face' }, bH); el('text', { x: 26, y: 30, class: 'kbtn-t' }, bH, 'H');
        const led = el('circle', { cx: x + 160, cy: ry + 10, r: 6.5, class: 'led led-or' }, this.dg);
        this.jack(c, 'Q' + i, x + 200, ry + 10); this.text(x + 222, ry + 14, 'Q', 'plbl', null, 'start');
        this.jack(c, 'NQ' + i, x + 200, ry + 34); this.text(x + 222, ry + 38, 'Q', 'plbl ov', null, 'start');
        this.line(x + 166, ry + 10, x + 192, ry + 10);
        this.dyn.push(() => {
          const on = this.sim.power && c.state[i] === 1;
          led.setAttribute('class', 'led led-or' + (on ? ' on' : ''));
        });
      }
    }

    startButton(c, x, y) {
      const g = el('g', { class: 'startbtn', 'data-btn': c.id, transform: `translate(${x + 18},${y + 10})` }, this.dg);
      el('circle', { r: 16, class: 'sb-nut' }, g);
      this.sbCap = el('rect', { x: -7, y: -20, width: 14, height: 22, rx: 6, class: 'sb-cap' }, g);
      el('title', {}, g, 'Bounce-free start button (hold to press)');
      this.jack(c, 'Q', x + 18, y + 48); this.text(x + 34, y + 53, 'Q', 'plbl', null, 'start');
      this.jack(c, 'NQ', x + 18, y + 76); this.text(x + 34, y + 81, 'Q', 'plbl ov', null, 'start');
      this.dyn.push(() => { this.sbCap.setAttribute('y', c.pressed ? -12 : -20); });
    }

    coding(c, x, y) {
      // left outputs 8,4,2,1 on the left, right outputs on the right
      el('rect', { x: x + 24, y: y + 2, width: 92, height: 76, rx: 4, class: 'cod-body' }, this.mg);
      const ws = [8, 4, 2, 1];
      ws.forEach((w, i) => {
        const yy = y + 4 + i * 23;
        this.text(x + 4, yy + 5, String(w), 'plbl');
        this.jack(c, 'L' + w, x + 16, yy);
        this.line(x + 22, yy, x + 26, yy);
        this.jack(c, 'R' + w, x + 128, yy);
        this.text(x + 146, yy + 5, String(w), 'plbl');
        this.line(x + 114, yy, x + 120, yy);
      });
      for (let d = 0; d < 2; d++) {
        const gx = x + 32 + d * 42;
        const g = el('g', { class: 'cod-wheel', 'data-cod': c.id, 'data-digit': d, transform: `translate(${gx},${y + 10})` }, this.dg);
        el('rect', { width: 34, height: 60, rx: 3, class: 'cod-win' }, g);
        el('path', { d: 'M17 4 L25 13 H9 Z', class: 'cod-arrow' }, g);
        el('path', { d: 'M17 56 L25 47 H9 Z', class: 'cod-arrow' }, g);
        const t = el('text', { x: 17, y: 38, class: 'cod-digit' }, g, '0');
        el('title', {}, g, 'Coding switch: click upper half = +1, lower half = −1 (or use the mouse wheel)');
        this.dyn.push(() => { t.textContent = c.val[d].toString(16).toUpperCase(); });
      }
    }

    clockDiv(clk, div, x, y) {
      // generator
      el('rect', { x: x - 120, y: y - 18, width: 40, height: 32, class: 'mbox' }, this.mg);
      this.text(x - 100, y - 4, 'G', 'plbl b');
      el('path', { d: `M${x - 112} ${y + 8} h6 v-8 h8 v8 h6 v-8 h6`, class: 'sym' }, this.mg);
      this.text(x - 62, y - 8, '100kHz', 'plbl');
      this.jack(clk, 'G', x - 70, y + 10);
      this.jack(div, 'IN', x - 42, y + 10);
      this.text(x - 56, y + 34, 'bridge', 'tiny');
      this.line(x - 34, y + 10, x - 20, y + 10);
      // divider box
      this.box(x - 20, y - 10, 70, 168);
      el('path', { d: `M${x - 14} ${y - 4} l10 6 l-10 6 Z`, class: 'tri' }, this.mg);
      this.text(x + 18, y + 7, 'DIV 10', 'plbl');
      const outs = [['F10k', '10kHz'], ['F1k', '1kHz'], ['F100', '100Hz'], ['F10', '10Hz'], ['F1', '1Hz'], ['F01', '0,1Hz']];
      outs.forEach(([p, lbl], i) => {
        const yy = y + 6 + i * 26;
        if (i > 0) this.line(x - 20, yy - 13, x + 50, yy - 13, 'divline');
        this.line(x + 50, yy, x + 62, yy);
        this.jack(div, p, x + 70, yy);
        this.text(x + 84, yy + 4, lbl, 'plbl', null, 'start');
      });
    }

    pot(c, x, y) {
      el('rect', { x, y, width: 110, height: 140, rx: 4, class: 'pot-frame' }, this.mg);
      this.text(x + 55, y + 18, 'G', 'pot-t');
      this.text(x + 18, y + 132, '0V', 'pot-t');
      this.text(x + 92, y + 132, '5V', 'pot-t');
      el('path', { d: `M${x + 22} ${y + 112} A 40 40 0 1 1 ${x + 88} ${y + 112}`, class: 'pot-scale' }, this.mg);
      const g = el('g', { class: 'pot-knob', 'data-pot': c.id, transform: `translate(${x + 55},${y + 76})` }, this.dg);
      el('circle', { r: 32, class: 'pot-k' }, g);
      const ptr = el('path', { d: 'M-4 0 L-3 -30 L3 -30 L4 0 Z', class: 'pot-ptr' }, g);
      el('circle', { r: 9, class: 'pot-hub' }, g);
      el('title', {}, g, 'Signal source 0…5 V: drag or use the mouse wheel (Shift = fine)');
      const vt = el('text', { x: x + 55, y: y + 160, class: 'tiny' }, this.dg, '0.00 V');
      this.jack(c, 'G', x + 128, y + 128);
      this.dyn.push(() => {
        const ang = -135 + (c.volts / 5) * 270;
        ptr.setAttribute('transform', `rotate(${ang})`);
        vt.textContent = c.volts.toFixed(2) + ' V';
      });
    }

    /* ---------- gates ---------- */
    gate4(c, x, y, sym) {
      const bx = x + 34, w = 58;
      this.box(bx, y - 14, w, RS * 3 + 28);
      this.text(bx + w / 2, y + 4, sym, 'sym-t');
      ['A', 'B', 'C', 'D'].forEach((p, i) => this.inPin(c, p, x, bx, y + i * RS));
      this.outPin(c, 'Q', bx + w, bx + w + 40, y + RS * 0.5);
      this.outPin(c, 'NQ', bx + w, bx + w + 40, y + RS * 2.5, '', { neg: true });
    }
    gate2(c, x, y, sym) {
      const bx = x + 34, w = 64;
      this.box(bx, y - 12, w, RS + 24);
      this.text(bx + w / 2, y + RS / 2 + 6, sym, 'sym-t');
      this.inPin(c, 'A', x, bx, y); this.inPin(c, 'B', x, bx, y + RS);
      this.outPin(c, 'Q', bx + w, bx + w + 40, y + RS / 2);
    }
    andOr(c, x, y) {
      const bx = x + 34, w = 64;
      this.box(bx, y - 14, w, RS * 3 + 28);
      this.line(bx + 30, y - 14, bx + 30, y + RS * 3 + 14, 'divline');
      this.line(bx, y + RS * 1.5, bx + 30, y + RS * 1.5, 'divline');
      this.text(bx + 15, y + 4, '&', 'sym-s');
      this.text(bx + 47, y + 4, '≥1', 'sym-s');
      ['A', 'B', 'C', 'D'].forEach((p, i) => this.inPin(c, p, x, bx, y + i * RS));
      this.outPin(c, 'Q', bx + w, bx + w + 40, y + RS * 0.5);
      this.outPin(c, 'NQ', bx + w, bx + w + 40, y + RS * 2.5, '', { neg: true });
    }
    andPU(c, x, y) {
      const bx = x + 34, w = 58;
      // pull-up resistor box and H
      this.box(bx - 8, y - 4, 44, 16, null, 'mbox r');
      this.line(x + 20, y + 4, bx - 8, y + 4);
      this.line(x + 20, y + 4, x + 20, y + 14 + RS * 3);
      this.jack(c, 'R', bx + 66, y + 4); this.line(bx + 36, y + 4, bx + 58, y + 4);
      this.jack(c, 'H', bx + 96, y + 4); this.text(bx + 96, y - 14, 'H', 'plbl b');
      const y0 = y + 34;
      this.box(bx, y0 - 14, w, RS * 2 + 28);
      this.text(bx + w / 2, y0 + 4, '&', 'sym-t');
      ['A', 'B', 'C'].forEach((p, i) => { this.inPin(c, p, x, bx, y0 + i * RS); el('circle', { cx: x + 20, cy: y0 + i * RS, r: 2.5, class: 'dot' }, this.mg); });
      this.outPin(c, 'Q', bx + w, bx + w + 40, y0 + RS * 0.5);
      this.outPin(c, 'NQ', bx + w, bx + w + 40, y0 + RS * 2, '', { neg: true });
    }
    orPD(c, x, y) {
      const bx = x + 34, w = 58;
      this.box(bx, y - 14, w, RS * 2 + 28);
      this.text(bx + w / 2, y + 4, '≥1', 'sym-t');
      ['A', 'B', 'C'].forEach((p, i) => { this.inPin(c, p, x, bx, y + i * RS); el('circle', { cx: x + 20, cy: y + i * RS, r: 2.5, class: 'dot' }, this.mg); });
      this.outPin(c, 'Q', bx + w, bx + w + 40, y + RS * 0.5);
      this.outPin(c, 'NQ', bx + w, bx + w + 40, y + RS * 2, '', { neg: true });
      // pull-down resistor + L
      const ry = y + RS * 3 + 4;
      this.line(x + 20, y, x + 20, ry); this.line(x + 20, ry, bx - 8, ry);
      this.box(bx - 8, ry - 8, 44, 16, null, 'mbox r');
      this.line(bx + 36, ry, bx + 58, ry); this.jack(c, 'R', bx + 66, ry);
      this.jack(c, 'L', bx + 96, ry); this.text(bx + 114, ry + 4, 'L', 'plbl b', null, 'start');
    }

    comp1(c, x, y) {
      const bx = x + 34, w = 64;
      this.box(bx, y - 22, w, RS * 2 + 36);
      this.text(bx + w / 2, y - 8, 'COMP', 'plbl');
      this.inPin(c, 'P', x, bx, y + 6, 'P'); this.inPin(c, 'Q', x, bx, y + 6 + RS * 2 - 4, 'Q');
      this.outPin(c, 'GT', bx + w, bx + w + 40, y + 6, 'P>Q');
      this.outPin(c, 'EQ', bx + w, bx + w + 40, y + 6 + RS - 2, 'P=Q');
      this.outPin(c, 'LT', bx + w, bx + w + 40, y + 6 + RS * 2 - 4, 'P<Q');
    }

    mono(c, x, y) {
      const bx = x + 34, w = 70;
      this.box(bx, y - 10, w, 64);
      this.text(bx + 14, y + 12, '1', 'sym-s');
      el('path', { d: `M${bx + 24} ${y + 12} h8 v-14 h16 v14 h10`, class: 'sym' }, this.mg);
      this.inPin(c, 'T', x, bx, y + 32, '', { clk: true });
      this.outPin(c, 'Q', bx + w, bx + w + 40, y + 4);
      this.outPin(c, 'NQ', bx + w, bx + w + 40, y + 32, '', { neg: true });
      // timing bridge jacks
      const cx = bx + 36, cy = y + 84;
      this.line(cx, y + 54, cx, cy - 8);
      this.jack(c, 'C', cx, cy);
      this.jack(c, 'T01', cx - 34, cy); this.text(cx - 50, cy + 5, '0,1s', 'plbl', null, 'end');
      this.jack(c, 'T5', cx + 34, cy); this.text(cx + 50, cy + 5, '5s', 'plbl', null, 'start');
      this.jack(c, 'T1', cx, cy + 30); this.text(cx, cy + 58, '1s', 'plbl');
    }

    schmitt(c, x, y) {
      const bx = x + 50, w = 50;
      this.box(bx, y - 18, w, 36);
      el('path', { d: `M${bx + 10} ${y + 10} h14 v-20 h6 M${bx + 20} ${y + 10} h6 v-20 h14`, class: 'sym' }, this.mg);
      this.inPin(c, 'A', x + 16, bx, y);
      this.outPin(c, 'Q', bx + w, bx + w + 40, y, '', { neg: true });
    }

    /* ---------- flip-flops ---------- */
    jk(c, x, y) {
      const bx = x + 34, w = 72;
      this.box(bx, y - 14, w, RS * 4 + 28);
      this.inPin(c, 'S', x, bx, y, 'S', { neg: true });
      this.inPin(c, 'J', x, bx, y + RS, '1J');
      this.line(x + 8, y + RS * 2, bx, y + RS * 2); this.bubble(bx - 5, y + RS * 2); this.jack(c, 'C', x, y + RS * 2);
      el('path', { d: `M${bx} ${y + RS * 2 - 6} L${bx + 9} ${y + RS * 2} L${bx} ${y + RS * 2 + 6} Z`, class: 'tri' }, this.mg);
      this.text(bx + 12, y + RS * 2 + 4, 'C1', 'plbl', null, 'start');
      this.inPin(c, 'K', x, bx, y + RS * 3, '1K');
      this.inPin(c, 'R', x, bx, y + RS * 4, 'R', { neg: true });
      this.outPin(c, 'Q1', bx + w, bx + w + 40, y + RS, 'Q1');
      this.outPin(c, 'Q2', bx + w, bx + w + 40, y + RS * 3, 'Q2', { neg: true });
    }
    dff(c, x, y) {
      const bx = x + 34, w = 62;
      this.box(bx, y - 12, w, RS + 24);
      this.inPin(c, 'D', x, bx, y, '1D');
      this.inPin(c, 'C', x, bx, y + RS, 'C1');
      this.outPin(c, 'Q1', bx + w, bx + w + 40, y, 'Q1');
      this.outPin(c, 'Q2', bx + w, bx + w + 40, y + RS, 'Q2', { neg: true });
    }

    mux(c, x, y) {
      const bx = x + 34, w = 70;
      this.box(bx, y - 36, w, RS * 6 + 50);
      this.text(bx + w / 2, y - 18, 'MUX', 'plbl b');
      this.inPin(c, 'EN', x, bx, y + 4, 'EN', { neg: true });
      el('line', { x1: bx + 4, y1: y - 7, x2: bx + 24, y2: y - 7, class: 'ovl' }, this.mg);
      this.inPin(c, 'A0', x, bx, y + 4 + RS, '0');
      this.inPin(c, 'A1', x, bx, y + 4 + RS * 2, '1');
      this.text(bx + 30, y + 8 + RS * 1.5, '}G 0/3', 'plbl', null, 'start');
      for (let i = 0; i < 4; i++) this.inPin(c, 'D' + i, x, bx, y + 4 + RS * (3 + i), String(i));
      this.outPin(c, 'Y', bx + w, bx + w + 40, y + 4 + RS * 3);
      this.outPin(c, 'NY', bx + w, bx + w + 40, y + 4 + RS * 6, '', { neg: true });
    }

    dx(c, x, y) {
      const bx = x + 34, w = 72;
      this.box(bx, y - 26, w, RS * 3 + 40);
      this.text(bx + w / 2, y - 10, 'DX', 'plbl b');
      this.inPin(c, 'A0', x, bx, y + 6, '0'); this.inPin(c, 'A1', x, bx, y + 6 + RS, '1');
      this.text(bx + 16, y + 10 + RS * 0.5, '}G 0/3', 'plbl', null, 'start');
      el('rect', { x: bx + 4, y: y + RS * 2 - 6, width: 34, height: RS + 18, class: 'subbox' }, this.mg);
      this.text(bx + 21, y + RS * 2.5 + 10, '&', 'plbl b');
      this.inPin(c, 'E1', x, bx, y + 6 + RS * 2, '', { neg: true });
      this.inPin(c, 'E2', x, bx, y + 6 + RS * 3, '');
      for (let i = 0; i < 4; i++) this.outPin(c, 'Y' + i, bx + w, bx + w + 40, y + 6 + RS * i, String(i));
    }

    ocInv(c, x, y) {
      const bx = x + 40;
      this.jack(c, 'H', x, y); this.text(x, y - 16, 'H', 'plbl b');
      this.jack(c, 'R', x + 30, y + 12);
      this.line(x + 38, y + 12, bx + 6, y + 12);
      this.box(bx + 6, y + 4, 40, 16, null, 'mbox r');
      el('path', { d: `M${bx + 46} ${y + 12} H${bx + 78} V${y + 52 + RS * 3}`, class: 'dashline' }, this.mg);
      for (let k = 1; k <= 2; k++) {
        const yy = y + 52 + (k - 1) * RS * 3;
        this.box(bx, yy - 16, 56, 32);
        el('path', { d: `M${bx + 10} ${yy - 8} L${bx + 24} ${yy} L${bx + 10} ${yy + 8} Z`, class: 'sym' }, this.mg);
        el('path', { d: `M${bx + 34} ${yy} l7 -7 l7 7 l-7 7 Z M${bx + 34} ${yy + 9} h14`, class: 'sym' }, this.mg);
        this.inPin(c, 'A' + k, x, bx, yy);
        this.outPin(c, 'Y' + k, bx + 56, bx + 100, yy, '', { neg: true });
        this.text(bx + 100, yy - 14, 'Q', 'plbl ov');
      }
    }

    busDrv(c, x, y) {
      // "EN2" control block on top, four tri-state drivers below (as printed on the panel)
      const bx = x + 34, w = 72;
      el('path', { d: `M${bx + 8} ${y - 20} V${y - 52} H${bx + w - 8} V${y - 20} Z`, class: 'mbox' }, this.mg);
      this.text(bx + w / 2, y - 31, 'EN2', 'plbl b');
      this.inPin(c, 'EN', x, bx + 8, y - 36);
      this.box(bx, y - 20, w, RS * 4 + 14);
      for (let i = 0; i < 4; i++) {
        const yy = y + 2 + RS * i;
        this.inPin(c, 'A' + i, x, bx, yy);
        this.outPin(c, 'Y' + i, bx + w, bx + w + 40, yy);
        if (i > 0) this.line(bx, yy - RS / 2, bx + w, yy - RS / 2, 'divline');
      }
      el('path', { d: `M${bx + 18} ${y - 5} L${bx + 32} ${y + 2} L${bx + 18} ${y + 9} Z`, class: 'sym' }, this.mg);
      this.text(bx + w - 8, y + 4, '2▽', 'plbl', null, 'end');
    }

    /* ---------- arithmetic / complex modules ---------- */
    adder(c, x, y, title) {
      const bx = x + 34, w = 72;
      this.box(bx, y - 26, w, RS * 8 + 40);
      this.text(bx + w / 2, y - 10, title, 'plbl b');
      for (let i = 0; i < 4; i++) this.inPin(c, 'P' + i, x, bx, y + 6 + RS * i, i === 0 ? '0' : i === 3 ? '3' : '');
      this.text(bx + 22, y + 10 + RS * 1.5, '}P', 'plbl', null, 'start');
      for (let i = 0; i < 4; i++) this.inPin(c, 'Q' + i, x, bx, y + 6 + RS * (4 + i), i === 0 ? '0' : i === 3 ? '3' : '');
      this.text(bx + 22, y + 10 + RS * 5.5, '}Q', 'plbl', null, 'start');
      this.inPin(c, 'CI', x, bx, y + 6 + RS * 8, 'CI');
      for (let i = 0; i < 4; i++) this.outPin(c, 'S' + i, bx + w, bx + w + 40, y + 6 + RS * (2 + i), i === 0 ? '0' : i === 3 ? '3' : '');
      this.text(bx + 30, y + 10 + RS * 3.5, 'Σ{', 'plbl', null, 'start');
      this.outPin(c, 'CO', bx + w, bx + w + 40, y + 6 + RS * 8, 'CO');
    }

    adcdac(adc, dac, x, y) {
      // AD converter
      const ax = x + 30;
      el('path', { d: `M${ax} ${y} L${ax + 40} ${y - 8} L${ax + 40} ${y + 196} L${ax} ${y + 196} Z`, class: 'mboxp' }, this.mg);
      this.line(ax + 2, y + 194, ax + 38, y - 4, 'divline');
      this.text(ax + 12, y + 56, 'A', 'plbl b'); this.text(ax + 29, y + 150, 'D', 'plbl b');
      this.inPin(adc, 'SOC', x, ax, y + 26, '', { clk: true }); this.text(x - 8, y + 10, 'SOC', 'plbl b', null, 'start');
      this.inPin(adc, 'VIN', x, ax, y + 186); this.text(x - 8, y + 172, 'VIN', 'plbl b', null, 'start');
      // DA converter
      const dx2 = ax + 116;
      el('path', { d: `M${dx2} ${y - 8} L${dx2 + 40} ${y} L${dx2 + 40} ${y + 196} L${dx2} ${y + 196} Z`, class: 'mboxp' }, this.mg);
      this.line(dx2 + 2, y + 194, dx2 + 38, y - 4, 'divline');
      this.text(dx2 + 12, y + 56, 'D', 'plbl b'); this.text(dx2 + 29, y + 150, 'A', 'plbl b');
      for (let k = 0; k < 4; k++) {
        const i = 3 - k;
        const yy = y + 30 + k * 40;
        this.outPin(adc, 'D' + i, ax + 40, ax + 56, yy);
        this.text(ax + 91, yy - 12, 'D' + i, 'plbl b');
        this.jack(dac, 'D' + i, ax + 80, yy); this.line(ax + 88, yy, ax + 94, yy); this.jack(dac, 'D' + i + 'b', ax + 102, yy);
        this.line(ax + 110, yy, dx2, yy);
      }
      this.outPin(adc, 'EOC', ax + 40, ax + 66, y + 186); this.text(ax + 70, y + 168, 'EOC', 'plbl b');
      this.outPin(dac, 'VOUT', dx2 + 40, dx2 + 60, y + 186); this.text(dx2 + 44, y + 166, 'VOUT', 'plbl b');
    }

    memory(c, x, y, title) {
      const bx = x + 34, w = 76;
      this.box(bx, y - 26, w, RS * 5 + 34);
      this.box(bx, y + RS * 5 + 8, w, RS * 4 + 20);
      this.text(bx + w / 2, y - 10, title, 'plbl b');
      for (let i = 0; i < 3; i++) this.inPin(c, 'A' + i, x, bx, y + 6 + RS * i, i === 0 ? '0' : i === 2 ? '2' : '');
      this.text(bx + 18, y + 10 + RS, '}A 0/7', 'plbl', null, 'start');
      this.inPin(c, 'WE', x, bx, y + 6 + RS * 3, 'WE', { neg: true });
      this.inPin(c, 'OE', x, bx, y + 6 + RS * 4, 'OE', { neg: true });
      this.inPin(c, 'CS', x, bx, y + 6 + RS * 5, 'CS', { neg: true });
      this.jack(c, 'L', x, y + 6 + RS * 6); this.text(x, y + 30 + RS * 6, 'L⊥', 'plbl b');
      this.text(bx + w - 12, y + RS * 5 + 26, '▽', 'plbl');
      for (let i = 0; i < 4; i++) {
        const yy = y + 6 + RS * (6 + i) + 4;
        if (i > 0) this.line(bx, yy - RS / 2, bx + w, yy - RS / 2, 'divline');
        this.line(bx + w, yy, bx + w + 32, yy);
        el('path', { d: `M${bx + w + 14} ${yy + 4} l-6 4 l6 4 M${bx + w + 8} ${yy + 8} h14 v-8`, class: 'sym thin' }, this.mg);
        this.jack(c, 'D' + i, bx + w + 40, yy);
      }
    }

    counter(c, x, y) {
      const bx = x + 34, w = 84;
      this.box(bx, y - 26, w, RS * 6 + 18);
      this.box(bx, y + RS * 6 + 2, w, RS * 4 + 10);
      this.text(bx + w / 2, y - 10, 'CTR DIV 16', 'plbl b');
      this.inPin(c, 'CLR', x, bx, y + 6, 'CT=0');
      this.inPin(c, 'UP', x, bx, y + 6 + RS, '2+', { clk: true });
      this.line(x + 20, y + 6 + RS, x + 20, y + 6 + RS * 2); this.line(x + 20, y + 6 + RS * 2, bx, y + 6 + RS * 2);
      this.text(bx + 6, y + 10 + RS * 2, 'G1', 'plbl', null, 'start');
      this.inPin(c, 'DN', x, bx, y + 6 + RS * 3, '1−', { clk: true });
      this.line(x + 20, y + 6 + RS * 3, x + 20, y + 6 + RS * 4); this.line(x + 20, y + 6 + RS * 4, bx, y + 6 + RS * 4);
      this.text(bx + 6, y + 10 + RS * 4, 'G2', 'plbl', null, 'start');
      this.inPin(c, 'LD', x, bx, y + 6 + RS * 5, 'C3', { neg: true });
      for (let i = 0; i < 4; i++) {
        const yy = y + 6 + RS * (6 + i) + 4;
        this.inPin(c, 'D' + i, x, bx, yy, i === 0 ? '3D' : '');
        this.outPin(c, 'Q' + i, bx + w, bx + w + 40, yy);
        if (i > 0) this.line(bx, yy - RS / 2, bx + w, yy - RS / 2, 'divline');
      }
      this.outPin(c, 'CO', bx + w, bx + w + 40, y + 6 + RS * 1.5, '1CT=15', { neg: true });
      this.outPin(c, 'BO', bx + w, bx + w + 40, y + 6 + RS * 3.5, '2CT=0', { neg: true });
    }

    alu(c, x, y) {
      const bx = x + 34, w = 100;
      this.box(bx, y - 26, w, RS * 6 + 18);
      this.box(bx, y + RS * 6 + 2, w, RS * 8 + 10);
      this.text(bx + w / 2, y - 10, 'ALU', 'plbl b');
      ['S0', 'S1', 'S2', 'S3', 'M'].forEach((p, i) => this.inPin(c, p, x, bx, y + 6 + RS * i, i === 0 ? '0' : i === 4 ? '4' : ''));
      this.text(bx + 14, y + 10 + RS * 2, '}M 0/31', 'plbl', null, 'start');
      this.inPin(c, 'CI', x, bx, y + 6 + RS * 5, 'CI');
      this.outPin(c, 'CP', bx + w, bx + w + 40, y + 6 + RS * 1, 'CP');
      this.outPin(c, 'CG', bx + w, bx + w + 40, y + 6 + RS * 2, 'CG');
      this.outPin(c, 'CO', bx + w, bx + w + 40, y + 6 + RS * 3, 'CO');
      this.outPin(c, 'EQ', bx + w, bx + w + 40, y + 6 + RS * 5, 'P=Q');
      for (let i = 0; i < 4; i++) {
        const yy = y + 6 + RS * (6 + 2 * i) + 4;
        this.inPin(c, 'P' + i, x, bx, yy, 'P' + i, { neg: true });
        this.inPin(c, 'Q' + i, x, bx, yy + RS, 'Q' + i, { neg: true });
        this.outPin(c, 'F' + i, bx + w, bx + w + 40, yy + RS / 2, 'F' + i, { neg: true });
        if (i > 0) this.line(bx, yy - RS / 2, bx + w, yy - RS / 2, 'divline');
      }
    }

    comp4(c, x, y) {
      const bx = x + 34, w = 84;
      this.box(bx, y - 26, w, RS * 10 + 40);
      this.text(bx + w / 2, y - 10, 'COMP', 'plbl b');
      for (let i = 0; i < 4; i++) this.inPin(c, 'P' + i, x, bx, y + 6 + RS * i, i === 0 ? '0' : i === 3 ? '3' : '');
      this.text(bx + 18, y + 10 + RS * 1.5, '}P', 'plbl', null, 'start');
      this.inPin(c, 'IGT', x, bx, y + 6 + RS * 4, '>');
      this.inPin(c, 'IEQ', x, bx, y + 6 + RS * 5, '=');
      this.inPin(c, 'ILT', x, bx, y + 6 + RS * 6, '<');
      for (let i = 0; i < 4; i++) this.inPin(c, 'Q' + i, x, bx, y + 6 + RS * (7 + i), i === 0 ? '0' : i === 3 ? '3' : '');
      this.text(bx + 18, y + 10 + RS * 8.5, '}Q', 'plbl', null, 'start');
      this.outPin(c, 'GT', bx + w, bx + w + 40, y + 6 + RS * 4, 'P>Q');
      this.outPin(c, 'EQ', bx + w, bx + w + 40, y + 6 + RS * 5, 'P=Q');
      this.outPin(c, 'LT', bx + w, bx + w + 40, y + 6 + RS * 6, 'P<Q');
    }

    shift(c, x, y) {
      const bx = x + 34, w = 84;
      this.box(bx, y - 26, w, RS * 4 + 34);
      this.box(bx, y + RS * 4 + 14, w, RS * 6 + 14);
      this.text(bx + w / 2, y - 10, 'SRG4', 'plbl b');
      this.inPin(c, 'M0', x, bx, y + 6, '0'); this.inPin(c, 'M1', x, bx, y + 6 + RS, '1');
      this.text(bx + 16, y + 10 + RS * 0.5, '}M 0/3', 'plbl', null, 'start');
      this.inPin(c, 'C', x, bx, y + 6 + RS * 2, 'C4', { clk: true });
      el('path', { d: `M${bx} ${y + 6 + RS * 3 - 6} L${bx + 9} ${y + 6 + RS * 3} L${bx} ${y + 6 + RS * 3 + 6} Z`, class: 'tri' }, this.mg);
      this.line(x + 20, y + 6 + RS * 2, x + 20, y + 6 + RS * 3); this.line(x + 20, y + 6 + RS * 3, bx, y + 6 + RS * 3);
      this.text(bx + 12, y + 10 + RS * 3, '1→/2←', 'plbl', null, 'start');
      this.inPin(c, 'R', x, bx, y + 6 + RS * 4, 'R', { neg: true });
      const y2 = y + 6 + RS * 5 + 6;
      this.inPin(c, 'SR', x, bx, y2, '1,4D');
      for (let i = 0; i < 4; i++) this.inPin(c, 'D' + i, x, bx, y2 + RS * (i + 1), '3,4D');
      this.inPin(c, 'SL', x, bx, y2 + RS * 5, '2,4D');
      [0.5, 2, 3, 4.5].forEach((r, i) => {
        this.outPin(c, 'Q' + i, bx + w, bx + w + 40, y2 + RS * r);
      });
      [1.5, 2.5, 3.5].forEach(r => this.line(bx, y2 + RS * r, bx + w, y2 + RS * r, 'divline'));
    }

    /* ---------- outputs ---------- */
    display(c, x, y) {
      // 5V supply jacks above
      this.jack(c, 'V5a', x + 120, y); this.jack(c, 'V5b', x + 150, y);
      this.line(x + 128, y, x + 142, y, 'pline red');
      this.text(x + 135, y - 14, '+5V/0,5A', 'plbl red');
      this.box(x + 10, y + 20, 160, 258, null, 'mbox');
      el('rect', { x: x + 24, y: y + 34, width: 132, height: 94, rx: 6, class: 'seg-win' }, this.mg);
      const segs = [];
      for (let d = 0; d < 2; d++) segs.push(this.segDigit(x + 46 + d * 58, y + 46));
      this.dyn.push(() => {
        for (let d = 0; d < 2; d++) for (let i = 0; i < 7; i++) {
          const b = c.bright[d * 7 + i];
          segs[d][i].setAttribute('opacity', (0.08 + 0.92 * b).toFixed(3));
        }
      });
      const L = ['1', '2', '4', '8'];
      for (let i = 0; i < 4; i++) this.inPin(c, 'L' + L[i], x - 14, x + 10, y + 150 + i * 16, '');
      for (let i = 0; i < 4; i++) this.inPin(c, 'R' + L[i], x - 14, x + 10, y + 214 + i * 16, '');
      for (let i = 0; i < 8; i++) this.text(x - 30, y + 154 + i * 16, L[i % 4], 'plbl');
      ['a', 'b', 'c', 'd', 'e', 'f', 'g'].forEach((s, i) => {
        this.line(x + 170, y + 150 + i * 16, x + 184, y + 150 + i * 16);
        this.jack(c, s, x + 192, y + 150 + i * 16);
        this.text(x + 208, y + 154 + i * 16, s, 'plbl', null, 'start');
      });
      this.line(x + 170, y + 150 + 7 * 16, x + 184, y + 150 + 7 * 16);
      this.jack(c, 'x', x + 192, y + 150 + 7 * 16); this.text(x + 160, y + 154 + 7 * 16, 'x', 'plbl');
      this.jack(c, 'GND', x + 192, y + 150 + 8 * 16 + 4); this.text(x + 208, y + 158 + 8 * 16, 'L', 'plbl b', null, 'start');
      el('path', { d: `M${x + 120} ${y + 146} q-12 0 -12 12 v40 l-8 6 l8 6 v40 q0 12 12 12`, class: 'sym thin' }, this.mg);
      this.text(x + 92, y + 208, 'x', 'plbl');
      el('path', { d: `M${x + 10} ${y + 206} H${x + 70} V${y + 130}`, class: 'sym thin' }, this.mg);
    }
    segDigit(x, y) {
      // 7 segments a..g, digit about 40x70, slightly slanted
      const d = [
        'M6 0 H34 L30 6 H10 Z', 'M36 2 L40 2 L37 34 L33 30 L35 8 Z', 'M37 38 L40 38 L37 70 L33 66 L35 42 Z',
        'M4 72 H32 L36 66 H8 Z', 'M2 38 L6 42 L4 66 L0 70 Z'.replace('M2 38', 'M3 38'), 'M5 2 L9 8 L7 30 L3 34 Z', 'M6 33 H34 L36 36 L33 39 H7 L4 36 Z'];
      const g = el('g', { transform: `translate(${x},${y}) skewX(-6)` }, this.dg);
      return d.map(p => el('path', { d: p, class: 'seg', opacity: 0.08 }, g));
    }

    leds(c, x, y) {
      const cls = ['led-r', 'led-r', 'led-r', 'led-r', 'led-y', 'led-y', 'led-y', 'led-y', 'led-g', 'led-g', 'led-g', 'led-g'];
      const ledEls = [];
      for (let i = 0; i < 12; i++) {
        const yy = y + i * 26;
        this.text(x - 6, yy - 6, String((i % 4) + 1), 'plbl');
        this.jack(c, c.names[i], x - 22, yy);
        this.line(x - 14, yy, x + 16, yy);
        ledEls.push(el('circle', { cx: x + 24, cy: yy, r: 9, class: 'led ' + cls[i] }, this.dg));
      }
      this.dyn.push(() => {
        for (let i = 0; i < 12; i++) {
          const b = c.bright[i];
          ledEls[i].style.setProperty('--b', b.toFixed(3));
          ledEls[i].classList.toggle('on', b > 0.02);
        }
      });
    }

    adapter(a1, a2, a3, a4, x, y) {
      [a1, a2, a3, a4].forEach((c, i) => {
        const yy = y + i * 64;
        this.jack(c, 'a', x, yy);
        this.line(x + 8, yy, x + 30, yy);
        this.jack(c, 'b', x + 40, yy, { big: true });
      });
      this.text(x + 20, y - 24, 'adapter 2/4 mm', 'tiny');
    }

    subD(x, y) {
      const M = Mods();
      const names = Array.from({ length: 25 }, (_, i) => 'p' + (i + 1));
      const pins = names.map(n => this.add(M.junction('subd_' + n, [n])));
      el('rect', { x: x + 20, y: y + 40, width: 300, height: 56, rx: 8, class: 'subd-frame' }, this.mg);
      el('rect', { x: x + 60, y: y + 50, width: 220, height: 36, rx: 10, class: 'subd-plug' }, this.mg);
      for (let i = 0; i < 13; i++) {
        const jx = x + 290 - i * 22;
        this.jack(pins[i], names[i], jx, y + 18);
        this.line(jx, y + 26, jx, y + 46, 'pline');
      }
      for (let i = 0; i < 12; i++) {
        const jx = x + 279 - i * 22;
        this.jack(pins[13 + i], names[13 + i], jx, y + 118);
        this.line(jx, y + 110, jx, y + 90, 'pline');
      }
      this.text(x + 290, y - 2, '1', 'tiny'); this.text(x + 26, y - 2, '13', 'tiny');
      this.text(x + 279, y + 144, '14', 'tiny'); this.text(x + 37, y + 144, '25', 'tiny');
      const gnd = this.add(M.constL('gnd0v'));
      const gj = this.add(M.junction('gndj', ['a', 'b']));
      this.sim.ties.push([gnd.p.L, gj.p.a]);
      this.jack(gj, 'a', x + 300, y + 170); this.jack(gj, 'b', x + 330, y + 170, { big: true });
      this.text(x + 262, y + 175, '0V(⊥)', 'plbl b');
    }

    updateDynamic() {
      for (const f of this.dyn) f();
      this.pwRocker.setAttribute('class', this.sim.power ? 'pw-on' : 'pw-off');
    }
  }

  root.Hera = root.Hera || {};
  root.Hera.Panel = Panel;
  root.Hera.svgEl = el;
})(window);
