/*
 * hera Digital Panel Simulator - user interface: wiring, controls, ICs,
 * logic analyser, truth tables, saving and loading.
 */
(function () {
  'use strict';
  const H = window.Hera;
  const { L, Z, X } = H.Logic;
  const el = H.svgEl;
  const $ = (id) => document.getElementById(id);

  const sim = new H.Sim();
  const svg = $('board');
  const viewport = $('viewport');
  const wireLayer = $('wireLayer');
  const tempLayer = $('tempLayer');
  const icLayer = $('icLayer');
  const panel = new H.Panel(sim, $('panelLayer'));
  panel.build();

  const IC_Y0 = 1250, IC_H = 620;
  const settings = { showLevels: true, speed: 1, floatPolicy: 'X', requirePower: true };
  const CABLE = ['#d32f2f', '#212121', '#1565c0', '#f9a825', '#2e7d32', '#ef6c00', '#6a1b9a', '#00838f'];
  let cableIdx = 0;

  /* ===================== titles & labels ===================== */
  const TITLES = {
    kp1: 'Key pad 1', kp2: 'Key pad 2', btn: 'Start button (bounce-free)', cod: 'Coding switch', clk: 'Clock generator 100 kHz',
    div: 'Frequency divider DIV 10', pot: 'Signal source 0…5 V', andpu: 'AND/NAND with optional pull-up', orpd: 'OR/NOR with optional pull-down',
    xor: 'XOR gate (=1)', xnor: 'XNOR / equivalence gate (=)', comp1: '1-bit comparator', mono: 'Monoflop', st1: 'Schmitt trigger 1', st2: 'Schmitt trigger 2',
    mux: 'Multiplexer MUX', dx: 'De-multiplexer DX', oc: 'Open-collector inverters', en: 'EN 4-bit tri-state driver', adc: 'A/D converter', dac: 'D/A converter',
    ram: 'RAM 8x4', eeprom: 'EEPROM 8x4', ctr: 'Counter CTR DIV 16', alu: 'ALU 74HC/HCT181', comp4: '4-bit comparator', srg: 'Shift register SRG4',
    disp: '7-segment display', leds: 'LED indication', gndj: '0V (⊥)', railHJ: 'H (+5V) rail', railLJ: 'L (0V) rail', meter: 'Multimeter',
  };
  function compTitle(c) {
    if (TITLES[c.id]) return TITLES[c.id];
    let m;
    if ((m = c.id.match(/^and(\d)$/))) return 'AND/NAND gate ' + m[1];
    if ((m = c.id.match(/^or(\d)$/))) return 'OR/NOR gate ' + m[1];
    if ((m = c.id.match(/^ao(\d)$/))) return 'AND-OR gate ' + m[1];
    if ((m = c.id.match(/^jk(\d)$/))) return 'JK flip-flop ' + m[1];
    if ((m = c.id.match(/^d(\d)$/))) return 'D flip-flop ' + m[1];
    if ((m = c.id.match(/^add(\d)$/))) return '4-bit full adder ' + m[1];
    if ((m = c.id.match(/^adapt(\d)$/))) return 'Adapter field ' + m[1];
    if (c.id.startsWith('subd_')) return 'Sub-D pin ' + c.id.slice(6);
    if (c.type === 'ic') return c.def.family + ' (' + c.id + ')';
    return c.id;
  }
  const PIN_NAMES = {
    NQ: 'Q̄ (inverted)', NY: 'Ȳ (inverted)', GT: 'P>Q', EQ: 'P=Q', LT: 'P<Q', IGT: 'input >', IEQ: 'input =', ILT: 'input <',
    CO: 'CO', CI: 'CI', R: 'R', S: 'S', C: 'clock C', T: 'trigger', T01: '0,1 s', T1: '1 s', T5: '5 s',
    F10k: '10 kHz', F1k: '1 kHz', F100: '100 Hz', F10: '10 Hz', F1: '1 Hz', F01: '0,1 Hz', IN: 'divider input', G: 'output G',
  };
  function pinTitle(c, name) {
    if (c.type === 'ic') return 'pin ' + c.pinNo[name] + ' ' + name;
    const special = {
      jk: { S: '/S (set, active L)', R: '/R (reset, active L)', C: 'C1 clock (falling edge)', J: '1J', K: '1K' },
      dlatch: { D: '1D', C: 'C1 (state controlled)' },
      mux: { EN: '/EN', A0: 'G0 (address 0)', A1: 'G1 (address 1)' },
      dx: { A0: 'G0', A1: 'G1', E1: '& input (active L)', E2: '& input' },
      counter: { CLR: 'CT=0 (clear)', UP: '2+ / G1 (count up)', DN: '1− / G2 (count down)', LD: 'C3 (/load)', CO: '1CT=15 (carry, active L)', BO: '2CT=0 (borrow, active L)' },
      shift: { M0: 'M0 (S0)', M1: 'M1 (S1)', C: 'C4 clock', R: '/R reset', SR: '1,4D serial right', SL: '2,4D serial left' },
      memory: {}, ram: { WE: '/WE', OE: '/OE', CS: '/CS' }, eeprom: { WE: '/WE', OE: '/OE', CS: '/CS' },
      alu: { S0: 'S0', S1: 'S1', S2: 'S2', S3: 'S3', M: 'M (mode)', CP: 'CP (carry propagate)', CG: 'CG (carry generate)', CO: 'CO (carry out)', EQ: 'P=Q' },
      andPU: { R: 'pull-up resistor (bridge to H)' }, orPD: { R: 'pull-down resistor (bridge to L)' }, ocInv: { R: 'pull-up resistor (bridge to H)', Y1: 'output 1 (open collector)', Y2: 'output 2 (open collector)' },
      mono: { C: 'timing common (bridge to 0,1 s / 1 s / 5 s)' }, adc: { SOC: 'SOC start of conversion', VIN: 'VIN analogue input', EOC: 'EOC end of conversion' },
      display: { x: 'x (L = segment mode)', GND: 'L (0 V)', V5a: '+5 V', V5b: '+5 V' }, coding: {},
    };
    const t = special[c.type] && special[c.type][name];
    if (t) return t;
    if (c.type === 'coding') return (name[0] === 'L' ? 'left digit ' : 'right digit ') + name.slice(1);
    if (c.type === 'display' && /^[LR]\d$/.test(name)) return (name[0] === 'L' ? 'left digit input ' : 'right digit input ') + name.slice(1);
    if (c.type === 'keypad' && /^N?Q\d$/.test(name)) return 'switch ' + (+name.slice(-1) + 1) + (name[0] === 'N' ? ' Q̄' : ' Q');
    if (c.type === 'adder' && /^S\d$/.test(name)) return 'Σ' + name[1];
    if (c.type === 'dac' && /b$/.test(name)) return name.slice(0, 2);
    return PIN_NAMES[name] || name;
  }
  const VAL_TXT = ['L (0)', 'H (1)', 'Z (open)', 'X (undefined)'];
  const VAL_CLS = ['L', 'H', 'Z', 'X'];

  /* ===================== IC area & instruments ===================== */
  const icArea = el('g', {}, icLayer);
  el('rect', { x: 0, y: IC_Y0, width: panel.W, height: IC_H, rx: 10, class: 'ic-area' }, icArea);
  el('text', { x: 24, y: IC_Y0 + 34, class: 'ic-area-t' }, icArea, 'IC sockets / breadboard — use “＋ Add IC”, drag an IC by its body, right-click for datasheet or delete');
  const icJacks = new Map(); // key -> {x,y,el}
  const icViews = new Map(); // comp.id -> {g, comp}

  function jackPos(key) {
    return panel.jacks.get(key) || icJacks.get(key);
  }
  function keyOfPin(idx) { const p = sim.pins[idx]; return p.comp.id + ':' + p.name; }
  function pinOfKey(key) {
    const i = key.lastIndexOf(':');
    const c = findComp(key.slice(0, i));
    if (!c) return undefined;
    return c.p[key.slice(i + 1)];
  }
  function findComp(id) { return sim.comps.find(c => c.id === id); }

  function icSize(c) {
    const n = c.pins.length / 2;
    return { w: n * 30 + 24, h: 74 };
  }
  function drawIC(c) {
    const old = icViews.get(c.id);
    if (old) old.g.remove();
    const { w, h } = icSize(c);
    const n = c.pins.length / 2;
    const g = el('g', { class: 'ic', 'data-ic': c.id, transform: `translate(${c.x},${c.y})` }, icLayer);
    // pins: 1..n bottom left->right, n+1..2n top right->left
    for (let k = 0; k < c.pins.length; k++) {
      const no = k + 1;
      const bottom = no <= n;
      const col = bottom ? k : (2 * n - 1 - k);
      const px = 24 + col * 30;
      const py = bottom ? h + 22 : -22;
      el('rect', { x: px - 4, y: bottom ? h : -10, width: 8, height: 10, class: 'ic-leg' }, g);
      const name = c.pins[k].n;
      const key = c.id + ':' + name;
      const jg = el('g', { class: 'jack', 'data-key': key, transform: `translate(${px},${py})` }, g);
      el('circle', { r: 8.5, class: 'jack-ring' }, jg);
      el('circle', { r: 4.6, class: 'jack-hole' }, jg);
      el('circle', { r: 13, class: 'jack-hit' }, jg);
      icJacks.set(key, { x: c.x + px, y: c.y + py, el: jg, rel: [px, py] });
      el('text', { x: px, y: bottom ? h - 6 : 13, class: 'ic-pinno' }, g, String(no));
      el('text', { x: px, y: bottom ? h - 17 : 24, class: 'ic-pinname' }, g, name.startsWith('NC') ? 'NC' : name);
    }
    el('rect', { x: 0, y: 0, width: w, height: h, rx: 4, class: 'ic-body' }, g);
    el('path', { d: `M0 ${h / 2 - 9} A9 9 0 0 1 0 ${h / 2 + 9} Z`, class: 'ic-notch' }, g);
    // re-append labels above body
    for (const t of g.querySelectorAll('text')) g.appendChild(t);
    el('text', { x: w / 2, y: h / 2 + 2, class: 'ic-part' }, g, c.def.family);
    el('text', { x: w / 2, y: h / 2 + 14, class: 'ic-title' }, g, c.def.title.length > 38 ? c.def.title.slice(0, 36) + '…' : c.def.title);
    const warn = el('text', { x: w / 2, y: -34, class: 'ic-warn' }, g, '');
    for (const j of g.querySelectorAll('.jack')) g.appendChild(j);
    icViews.set(c.id, { g, comp: c, warn });
  }
  function moveIC(c, x, y) {
    c.x = Math.round(x); c.y = Math.round(y);
    const v = icViews.get(c.id);
    v.g.setAttribute('transform', `translate(${c.x},${c.y})`);
    for (const p of c.pins) {
      const j = icJacks.get(c.id + ':' + p.n);
      j.x = c.x + j.rel[0]; j.y = c.y + j.rel[1];
    }
    renderWires();
  }
  let icSeq = 1;
  function addIC(part, x, y, id) {
    id = id || ('IC' + icSeq++);
    while (!arguments[3] && findComp(id)) id = 'IC' + icSeq++;
    const c = H.createIC(part, id);
    if (x === undefined) {
      const pos = freeSpot(icSize(c));
      x = pos.x; y = pos.y;
    }
    c.x = x; c.y = y;
    sim.addComp(c);
    drawIC(c);
    sim.settle();
    return c;
  }
  function freeSpot(sz) {
    for (let y = IC_Y0 + 90; y < IC_Y0 + IC_H - 120; y += 150) {
      for (let x = 40; x < panel.W - sz.w - 40; x += 40) {
        let ok = true;
        for (const v of icViews.values()) {
          const s2 = v.comp.type === 'ic' ? icSize(v.comp) : { w: 180, h: 150 };
          if (x < v.comp.x + s2.w + 40 && x + sz.w + 40 > v.comp.x && y < v.comp.y + s2.h + 50 && y + sz.h + 50 > v.comp.y) { ok = false; break; }
        }
        if (ok) return { x, y };
      }
    }
    return { x: 60, y: IC_Y0 + 90 };
  }
  function removeIC(c) {
    sim.removeComp(c);
    const v = icViews.get(c.id);
    if (v) v.g.remove();
    icViews.delete(c.id);
    for (const p of c.pins) icJacks.delete(c.id + ':' + p.n);
    sim.rebuild();
    renderWires();
    pushHistory();
  }

  // multimeter instrument
  const meter = H.Modules.meter('meter');
  sim.addComp(meter);
  meter.x = panel.W - 260; meter.y = IC_Y0 + 70;
  function drawMeter() {
    const g = el('g', { class: 'ic', 'data-ic': 'meter', transform: `translate(${meter.x},${meter.y})` }, icLayer);
    el('rect', { x: 0, y: 0, width: 200, height: 150, rx: 14, class: 'meter-body' }, g);
    el('rect', { x: 16, y: 16, width: 168, height: 56, rx: 4, class: 'meter-lcd' }, g);
    const val = el('text', { x: 172, y: 55, class: 'meter-val' }, g, '---');
    el('text', { x: 100, y: 88, class: 'meter-lbl' }, g, 'MULTIMETER  V DC');
    el('text', { x: 60, y: 140, class: 'meter-lbl' }, g, 'V');
    el('text', { x: 140, y: 140, class: 'meter-lbl' }, g, 'COM');
    const mk = (pin, x, y) => {
      const key = 'meter:' + pin;
      const jg = el('g', { class: 'jack', 'data-key': key, transform: `translate(${x},${y})` }, g);
      el('circle', { r: 11, class: 'jack-ring' }, jg); el('circle', { r: 6, class: 'jack-hole' }, jg); el('circle', { r: 14, class: 'jack-hit' }, jg);
      icJacks.set(key, { x: meter.x + x, y: meter.y + y, el: jg, rel: [x, y] });
    };
    mk('V', 60, 112); mk('COM', 140, 112);
    icViews.set('meter', { g, comp: meter, val });
  }
  drawMeter();
  function moveMeter(x, y) {
    meter.x = Math.round(x); meter.y = Math.round(y);
    const v = icViews.get('meter');
    v.g.setAttribute('transform', `translate(${meter.x},${meter.y})`);
    for (const pn of ['V', 'COM']) { const j = icJacks.get('meter:' + pn); j.x = meter.x + j.rel[0]; j.y = meter.y + j.rel[1]; }
    renderWires();
  }

  /* ===================== view (pan / zoom) ===================== */
  const view = { s: 0.5, x: 0, y: 0 };
  function applyView() { viewport.setAttribute('transform', `translate(${view.x},${view.y}) scale(${view.s})`); }
  function fit(includeIC) {
    const r = svg.getBoundingClientRect();
    const hh = includeIC ? IC_Y0 + IC_H : panel.Hh;
    view.s = Math.min(r.width / (panel.W + 40), r.height / (hh + 40));
    view.x = (r.width - panel.W * view.s) / 2;
    view.y = Math.max(10, (r.height - hh * view.s) / 2);
    applyView();
  }
  function toWorld(cx, cy) {
    const r = svg.getBoundingClientRect();
    return { x: (cx - r.left - view.x) / view.s, y: (cy - r.top - view.y) / view.s };
  }
  function zoomAt(cx, cy, f) {
    const r = svg.getBoundingClientRect();
    const ns = Math.max(0.15, Math.min(4, view.s * f));
    const px = cx - r.left, py = cy - r.top;
    view.x = px - (px - view.x) * (ns / view.s);
    view.y = py - (py - view.y) * (ns / view.s);
    view.s = ns;
    applyView();
  }

  /* ===================== wires ===================== */
  let selWire = null;
  const wireEls = new Map();
  function wirePath(a, b) {
    const dx = b.x - a.x, dy = b.y - a.y;
    const dist = Math.hypot(dx, dy);
    const sag = Math.min(140, 18 + dist * 0.22);
    return `M${a.x} ${a.y} C${a.x + dx * 0.15} ${a.y + sag + dy * 0.1} ${b.x - dx * 0.15} ${b.y + sag - dy * 0.1} ${b.x} ${b.y}`;
  }
  function renderWires() {
    wireLayer.textContent = '';
    wireEls.clear();
    for (const w of sim.wires) {
      const pa = jackPos(keyOfPin(w.a)), pb = jackPos(keyOfPin(w.b));
      if (!pa || !pb) continue;
      const d = wirePath(pa, pb);
      const g = el('g', { 'data-wire': w.id }, wireLayer);
      el('path', { d, class: 'wire-under', 'stroke-width': 7.5 }, g);
      const p = el('path', { d, class: 'wire' + (selWire === w.id ? ' sel' : ''), 'stroke-width': 4.6, 'data-wire': w.id, stroke: w.color }, g);
      const c1 = el('circle', { cx: pa.x, cy: pa.y, r: 6.5, class: 'plug', fill: w.color }, g);
      const c2 = el('circle', { cx: pb.x, cy: pb.y, r: 6.5, class: 'plug', fill: w.color }, g);
      wireEls.set(w.id, { p, c1, c2, w, last: '' });
    }
    updateWireColors(true);
  }
  const lastToggles = new Map();
  function updateWireColors(force) {
    if (sim.dirty) return;
    for (const [, o] of wireEls) {
      const net = sim.pinNet[o.w.a];
      if (net === undefined) continue;
      let col = o.w.color;
      if (settings.showLevels) {
        const v = sim.netVal[net];
        const tg = sim.netToggles[net];
        const lt = lastToggles.get(net) || 0;
        if (sim.netShort[net]) col = '#ff00c8';
        else if (tg - lt > 2) col = '#9c27b0';
        else col = v === 1 ? '#e53935' : v === 0 ? '#1a3d8f' : v === Z ? '#9e9e9e' : '#ff9800';
        if (!sim.power && v === Z) col = '#9e9e9e';
      }
      if (force || o.last !== col) {
        o.p.setAttribute('stroke', col); o.c1.setAttribute('fill', col); o.c2.setAttribute('fill', col);
        o.last = col;
      }
    }
    for (let n = 0; n < sim.netCount; n++) lastToggles.set(n, sim.netToggles[n]);
  }
  function addWire(ka, kb) {
    const a = pinOfKey(ka), b = pinOfKey(kb);
    if (a === undefined || b === undefined || a === b) return null;
    const w = sim.addWire(a, b, CABLE[cableIdx++ % CABLE.length]);
    if (w) { sim.rebuild(); renderWires(); pushHistory(); }
    return w;
  }
  function deleteWire(id) {
    sim.removeWire(id);
    if (selWire === id) selWire = null;
    sim.rebuild(); renderWires(); pushHistory();
  }

  /* ===================== pointer interaction ===================== */
  let mode = null; // {type:'pan'|'wire'|'ic'|'pot', ...}
  let pendingWire = null; // key of first jack in click-click mode
  const pointers = new Map();
  let pinch = null;
  const tooltip = $('tooltip');
  const ctx = $('ctxMenu');

  function jackAt(target) {
    const j = target.closest && target.closest('.jack');
    return j ? j.getAttribute('data-key') : null;
  }
  function drawTemp(fromKey, wx, wy) {
    tempLayer.textContent = '';
    const a = jackPos(fromKey);
    if (!a) return;
    el('path', { d: wirePath(a, { x: wx, y: wy }), class: 'wire-temp' }, tempLayer);
    el('circle', { cx: a.x, cy: a.y, r: 12, fill: 'none', stroke: '#36d1ff', 'stroke-width': 3 }, tempLayer);
  }
  function cancelWire() { pendingWire = null; tempLayer.textContent = ''; svg.classList.remove('wiring'); }

  svg.addEventListener('pointerdown', (e) => {
    hideCtx();
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 2) {
      const [p1, p2] = [...pointers.values()];
      pinch = { d: Math.hypot(p1.x - p2.x, p1.y - p2.y), s: view.s };
      mode = null; return;
    }
    if (e.button === 2) return;
    const t = e.target;
    const key = jackAt(t);
    const wpt = toWorld(e.clientX, e.clientY);
    if (key) {
      e.preventDefault();
      if (pendingWire) {
        if (pendingWire !== key) addWire(pendingWire, key);
        cancelWire();
        return;
      }
      mode = { type: 'wire', from: key, sx: e.clientX, sy: e.clientY, moved: false };
      svg.classList.add('wiring');
      drawTemp(key, wpt.x, wpt.y);
      svg.setPointerCapture(e.pointerId);
      return;
    }
    if (pendingWire) { cancelWire(); }
    const wireId = t.getAttribute && t.getAttribute('data-wire');
    if (wireId && t.classList.contains('wire')) {
      selWire = +wireId; selectIC(null); renderWires(); return;
    }
    // controls
    const kb = t.closest('.kbtn');
    if (kb) { pressKey(kb, e); return; }
    const sb = t.closest('.startbtn');
    if (sb) { setButton(true); svg.setPointerCapture(e.pointerId); mode = { type: 'btn' }; return; }
    const cw = t.closest('.cod-wheel');
    if (cw) {
      const d = +cw.getAttribute('data-digit');
      const bb = cw.getBoundingClientRect();
      stepCoding(d, e.clientY < bb.top + bb.height / 2 ? 1 : -1);
      return;
    }
    const pk = t.closest('.pot-knob');
    if (pk) { mode = { type: 'pot', sy: e.clientY, v0: panel.comps.pot.volts }; svg.setPointerCapture(e.pointerId); return; }
    if (t.closest('.power-switch')) { togglePower(); return; }
    const icg = t.closest('.ic');
    if (icg) {
      const id = icg.getAttribute('data-ic');
      const c = id === 'meter' ? meter : findComp(id);
      selectIC(id === 'meter' ? null : id);
      selWire = null; renderWires();
      mode = { type: 'ic', comp: c, ox: wpt.x - c.x, oy: wpt.y - c.y, moved: false };
      svg.setPointerCapture(e.pointerId);
      return;
    }
    if (selWire !== null) { selWire = null; renderWires(); }
    selectIC(null);
    mode = { type: 'pan', sx: e.clientX, sy: e.clientY, vx: view.x, vy: view.y };
    svg.classList.add('panning');
    svg.setPointerCapture(e.pointerId);
  });

  svg.addEventListener('pointermove', (e) => {
    if (pointers.has(e.pointerId)) pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch && pointers.size === 2) {
      const [p1, p2] = [...pointers.values()];
      const d = Math.hypot(p1.x - p2.x, p1.y - p2.y);
      zoomAt((p1.x + p2.x) / 2, (p1.y + p2.y) / 2, (pinch.s * d / pinch.d) / view.s);
      return;
    }
    const wpt = toWorld(e.clientX, e.clientY);
    if (mode && mode.type === 'pan') {
      view.x = mode.vx + e.clientX - mode.sx; view.y = mode.vy + e.clientY - mode.sy; applyView();
    } else if (mode && mode.type === 'wire') {
      if (Math.hypot(e.clientX - mode.sx, e.clientY - mode.sy) > 6) mode.moved = true;
      drawTemp(mode.from, wpt.x, wpt.y);
      highlightJack(jackAt(document.elementFromPoint(e.clientX, e.clientY)));
    } else if (mode && mode.type === 'ic') {
      mode.moved = true;
      let nx = wpt.x - mode.ox, ny = wpt.y - mode.oy;
      ny = Math.max(IC_Y0 + 40, Math.min(IC_Y0 + IC_H - 130, ny));
      nx = Math.max(10, Math.min(panel.W - 200, nx));
      if (mode.comp === meter) moveMeter(nx, ny); else moveIC(mode.comp, nx, ny);
    } else if (mode && mode.type === 'pot') {
      const f = e.shiftKey ? 0.002 : 0.012;
      setPot(mode.v0 + (mode.sy - e.clientY) * f);
    } else if (pendingWire) {
      drawTemp(pendingWire, wpt.x, wpt.y);
    }
    showTooltip(e);
  });

  let hlJack = null;
  function highlightJack(key) {
    if (hlJack === key) return;
    if (hlJack) { const j = jackPos(hlJack); if (j) j.el.classList.remove('hl'); }
    hlJack = key;
    if (key) { const j = jackPos(key); if (j) j.el.classList.add('hl'); }
  }

  function endPointer(e) {
    pointers.delete(e.pointerId);
    if (pointers.size < 2) pinch = null;
    if (!mode) return;
    if (mode.type === 'wire') {
      const target = document.elementFromPoint(e.clientX, e.clientY);
      const key = jackAt(target);
      highlightJack(null);
      if (key && key !== mode.from && mode.moved) { addWire(mode.from, key); cancelWire(); }
      else if (!mode.moved) { pendingWire = mode.from; } // click-click mode
      else cancelWire();
    } else if (mode.type === 'btn') setButton(false);
    else if (mode.type === 'ic' && mode.moved) pushHistory();
    else if (mode.type === 'pot') pushHistory(true);
    svg.classList.remove('panning');
    mode = null;
  }
  svg.addEventListener('pointerup', endPointer);
  svg.addEventListener('pointercancel', endPointer);
  svg.addEventListener('pointerleave', () => { tooltip.hidden = true; });

  svg.addEventListener('dblclick', (e) => {
    const wid = e.target.getAttribute && e.target.getAttribute('data-wire');
    if (wid) { deleteWire(+wid); return; }
    const icg = e.target.closest && e.target.closest('.ic');
    if (icg && icg.getAttribute('data-ic') !== 'meter') showDatasheet(findComp(icg.getAttribute('data-ic')));
  });

  svg.addEventListener('wheel', (e) => {
    e.preventDefault();
    const cw = e.target.closest && e.target.closest('.cod-wheel');
    if (cw) { stepCoding(+cw.getAttribute('data-digit'), e.deltaY < 0 ? 1 : -1); return; }
    const pk = e.target.closest && e.target.closest('.pot-knob');
    if (pk) { setPot(panel.comps.pot.volts + (e.deltaY < 0 ? 1 : -1) * (e.shiftKey ? 0.01 : 0.05)); pushHistory(true); return; }
    zoomAt(e.clientX, e.clientY, Math.exp(-e.deltaY * 0.0015));
  }, { passive: false });

  svg.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    const key = jackAt(e.target);
    const items = [];
    if (key) {
      const idx = pinOfKey(key);
      items.push(['Add to logic analyser', () => { addProbe(key); }]);
      items.push(['Connect multimeter V here', () => { addWire('meter:V', key); }]);
      const ws = sim.wires.filter(w => w.a === idx || w.b === idx);
      if (ws.length) items.push(['Remove ' + ws.length + ' wire(s) on this jack', () => { ws.forEach(w => sim.removeWire(w.id)); sim.rebuild(); renderWires(); pushHistory(); }]);
    } else if (e.target.getAttribute && e.target.getAttribute('data-wire')) {
      const id = +e.target.getAttribute('data-wire');
      items.push(['Delete wire', () => deleteWire(id)]);
      items.push(['Change cable colour', () => { const w = sim.wires.find(x => x.id === id); w.color = CABLE[cableIdx++ % CABLE.length]; renderWires(); }]);
    } else {
      const icg = e.target.closest && e.target.closest('.ic');
      if (icg && icg.getAttribute('data-ic') !== 'meter') {
        const c = findComp(icg.getAttribute('data-ic'));
        items.push(['Datasheet / pinout of ' + c.def.family, () => showDatasheet(c)]);
        items.push(['Delete ' + c.def.family, () => removeIC(c)]);
      } else {
        items.push(['Fit panel to window', () => fit(false)]);
        items.push(['Show panel + IC area', () => fit(true)]);
      }
    }
    if (!items.length) return;
    ctx.textContent = '';
    for (const [t, f] of items) {
      const d = document.createElement('div');
      d.textContent = t; d.onclick = () => { hideCtx(); f(); };
      ctx.appendChild(d);
    }
    const r = $('stage').getBoundingClientRect();
    ctx.style.left = (e.clientX - r.left) + 'px'; ctx.style.top = (e.clientY - r.top) + 'px';
    ctx.hidden = false;
  });
  function hideCtx() { ctx.hidden = true; }

  function showTooltip(e) {
    const key = jackAt(e.target);
    if (!key || mode && mode.type === 'pan') { tooltip.hidden = true; return; }
    const idx = pinOfKey(key);
    if (idx === undefined) { tooltip.hidden = true; return; }
    const p = sim.pins[idx];
    const net = sim.pinNet[idx];
    const v = sim.netVal[net];
    const volts = sim.netV[net];
    const wires = sim.wires.filter(w => w.a === idx || w.b === idx).length;
    let html = `<div><b>${compTitle(p.comp)}</b> — ${pinTitle(p.comp, p.name)}</div>`;
    html += `<div>level: <span class="st ${VAL_CLS[v]}">${VAL_TXT[v]}</span>` + (volts === volts ? ` · ${volts.toFixed(2)} V` : '') + `</div>`;
    if (sim.netShort[net]) html += `<div class="X">⚠ short circuit / bus conflict on this connection!</div>`;
    if (p.pull) html += `<div style="color:#aaa">input with pull-${p.pull} resistor</div>`;
    else if (p.dir === 'in') html += `<div style="color:#aaa">input without pull resistor (open = undefined)</div>`;
    if (wires) html += `<div style="color:#aaa">${wires} wire(s) plugged</div>`;
    tooltip.innerHTML = html;
    const r = $('stage').getBoundingClientRect();
    tooltip.style.left = (e.clientX - r.left + 16) + 'px';
    tooltip.style.top = (e.clientY - r.top + 14) + 'px';
    tooltip.hidden = false;
  }

  /* ===================== panel controls ===================== */
  let momentary = null;
  function pressKey(kb, e) {
    const kp = panel.comps[kb.getAttribute('data-kp')];
    const i = +kb.getAttribute('data-key');
    const v = +kb.getAttribute('data-v');
    if (v === 1 && (e.shiftKey || kp.state[i] === 0 && e.button === 1)) {
      // Shift + H: short push-button signal (like holding L and pressing H on the real key pad)
      kp.set(i, 1); sim.poke();
      momentary = { kp, i };
      kb.classList.add('pressed');
      const up = () => { kp.set(i, 0); sim.poke(); kb.classList.remove('pressed'); window.removeEventListener('pointerup', up); momentary = null; };
      window.addEventListener('pointerup', up);
      return;
    }
    kp.set(i, v); sim.poke(); pushHistory(true);
  }
  function setButton(on) { panel.comps.btn.pressed = on; sim.poke(); }
  function stepCoding(d, dir) { const c = panel.comps.cod; c.val[d] = (c.val[d] + dir + 16) % 16; sim.poke(); pushHistory(true); }
  function setPot(v) { panel.comps.pot.volts = Math.max(0, Math.min(5, Math.round(v * 1000) / 1000)); sim.poke(); }
  function togglePower() {
    sim.powerSet(!sim.power);
    $('btnPower').classList.toggle('on', sim.power); $('btnPower').classList.toggle('off', !sim.power);
  }

  window.addEventListener('keydown', (e) => {
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT' || e.target.tagName === 'TEXTAREA') return;
    if (!$('modal').hidden) { if (e.key === 'Escape') closeModal(); return; }
    if (e.key === 'Escape') { cancelWire(); selWire = null; selectIC(null); renderWires(); hideCtx(); }
    if ((e.key === 'Delete' || e.key === 'Backspace')) {
      if (selWire !== null) { deleteWire(selWire); e.preventDefault(); }
      else if (selIC) { const c = findComp(selIC); if (c) removeIC(c); selIC = null; e.preventDefault(); }
    }
    if (e.key === ' ' && !e.repeat) { setButton(true); e.preventDefault(); }
    if (/^[1-8]$/.test(e.key) && !e.ctrlKey && !e.metaKey) {
      const n = +e.key - 1; const kp = n < 4 ? panel.comps.kp1 : panel.comps.kp2;
      kp.set(n % 4, kp.state[n % 4] ? 0 : 1); sim.poke(); pushHistory(true);
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); undo(); }
    if ((e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === 'y' || (e.shiftKey && e.key.toLowerCase() === 'z'))) { e.preventDefault(); redo(); }
  });
  window.addEventListener('keyup', (e) => { if (e.key === ' ') setButton(false); });

  let selIC = null;
  function selectIC(id) {
    if (selIC && icViews.get(selIC)) icViews.get(selIC).g.classList.remove('sel');
    selIC = id;
    if (id && icViews.get(id)) icViews.get(id).g.classList.add('sel');
  }

  /* ===================== save / load / history ===================== */
  function serialize() {
    return {
      app: 'hera-digital-panel-sim', version: 1,
      wires: sim.wires.map(w => [keyOfPin(w.a), keyOfPin(w.b), w.color]),
      ics: sim.comps.filter(c => c.type === 'ic').map(c => ({ id: c.id, part: c.part, x: c.x, y: c.y })),
      meter: { x: meter.x, y: meter.y },
      state: {
        kp1: panel.comps.kp1.state.slice(), kp2: panel.comps.kp2.state.slice(),
        cod: panel.comps.cod.val.slice(), pot: panel.comps.pot.volts,
      },
      probes: sim.probes.map(p => keyOfPin(p.pin)),
    };
  }
  function load(data, keepHistory) {
    if (!data || !Array.isArray(data.wires)) throw new Error('not a circuit file');
    // remove ICs and wires
    for (const c of sim.comps.filter(c => c.type === 'ic')) {
      sim.removeComp(c);
      const v = icViews.get(c.id); if (v) v.g.remove();
      icViews.delete(c.id);
      for (const p of c.pins) icJacks.delete(c.id + ':' + p.n);
    }
    sim.clearWires();
    sim.probes = [];
    for (const ic of data.ics || []) {
      if (!H.ICs[ic.part]) continue;
      addIC(ic.part, ic.x, ic.y, ic.id);
      const m = /^IC(\d+)$/.exec(ic.id); if (m) icSeq = Math.max(icSeq, +m[1] + 1);
    }
    if (data.meter) moveMeter(data.meter.x, data.meter.y);
    for (const [a, b, col] of data.wires) {
      const pa = pinOfKey(a), pb = pinOfKey(b);
      if (pa !== undefined && pb !== undefined) sim.addWire(pa, pb, col || CABLE[cableIdx++ % CABLE.length]);
    }
    const st = data.state || {};
    if (st.kp1) panel.comps.kp1.state = st.kp1.slice();
    if (st.kp2) panel.comps.kp2.state = st.kp2.slice();
    if (st.cod) panel.comps.cod.val = st.cod.slice();
    if (typeof st.pot === 'number') panel.comps.pot.volts = st.pot;
    for (const k of data.probes || []) { const i = pinOfKey(k); if (i !== undefined) sim.addProbe(i); }
    sim.rebuild();
    renderWires();
    if (!keepHistory) pushHistory();
    if (data.probes && data.probes.length) openAnalyzer(true);
  }
  const history = []; let hpos = -1; let saveTimer = null;
  function pushHistory(stateOnly) {
    const snap = JSON.stringify(serialize());
    if (stateOnly && history[hpos] && JSON.parse(history[hpos]).wires.length === sim.wires.length) {
      history[hpos] = snap; // controls only: update without new undo step
    } else if (history[hpos] !== snap) {
      history.splice(hpos + 1);
      history.push(snap); hpos = history.length - 1;
      if (history.length > 200) { history.shift(); hpos--; }
    }
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => { try { localStorage.setItem('hera.circuit', snap); } catch (e) { /* ignore */ } }, 300);
  }
  function undo() { if (hpos > 0) { hpos--; load(JSON.parse(history[hpos]), true); saveNow(); } }
  function redo() { if (hpos < history.length - 1) { hpos++; load(JSON.parse(history[hpos]), true); saveNow(); } }
  function saveNow() { try { localStorage.setItem('hera.circuit', history[hpos]); } catch (e) { /* ignore */ } }

  $('btnUndo').onclick = undo; $('btnRedo').onclick = redo;
  $('btnClear').onclick = () => {
    if (!confirm('Remove all wires and ICs from the panel?')) return;
    load({ wires: [], ics: [], probes: [], state: { kp1: [0, 0, 0, 0], kp2: [0, 0, 0, 0], cod: [0, 0], pot: 0 } });
  };
  $('btnSave').onclick = () => {
    const name = prompt('File name', 'my-circuit');
    if (!name) return;
    const blob = new Blob([JSON.stringify(serialize(), null, 1)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name.replace(/\.json$/, '') + '.hera.json';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };
  $('btnLoad').onclick = () => $('fileInput').click();
  $('fileInput').onchange = (e) => {
    const f = e.target.files[0]; if (!f) return;
    const r = new FileReader();
    r.onload = () => { try { load(JSON.parse(r.result)); } catch (err) { alert('Could not open file: ' + err.message); } };
    r.readAsText(f); e.target.value = '';
  };

  /* ===================== toolbar ===================== */
  $('btnPower').onclick = togglePower;
  $('btnZoomIn').onclick = () => { const r = svg.getBoundingClientRect(); zoomAt(r.left + r.width / 2, r.top + r.height / 2, 1.25); };
  $('btnZoomOut').onclick = () => { const r = svg.getBoundingClientRect(); zoomAt(r.left + r.width / 2, r.top + r.height / 2, 0.8); };
  let fitAll = false;
  $('btnFit').onclick = () => { fitAll = !fitAll; fit(fitAll); };

  function openModal(html) { $('modalBody').innerHTML = html; $('modal').hidden = false; }
  function closeModal() { $('modal').hidden = true; }
  $('modalX').onclick = closeModal;
  $('modal').addEventListener('pointerdown', (e) => { if (e.target === $('modal')) closeModal(); });

  $('btnAddIC').onclick = () => {
    const parts = Object.values(H.ICs);
    openModal(`<h2>Add an integrated circuit</h2>
      <p>The IC is placed in the IC area below the panel. Like a real chip it needs power: connect <b>VCC</b> to <b>H (+5V)</b> and <b>GND</b> to <b>L (0V)</b>
      (settings can switch this off). Unconnected inputs read HIGH (TTL behaviour).</p>
      <input class="ic-search" id="icSearch" placeholder="Search e.g. 7400, NAND, counter…">
      <div class="ic-list" id="icList"></div>`);
    const list = $('icList');
    const render = (q) => {
      list.textContent = '';
      q = (q || '').toLowerCase();
      for (const d of parts) {
        if (q && !(d.part + ' ' + d.family + ' ' + d.title).toLowerCase().includes(q)) continue;
        const it = document.createElement('div'); it.className = 'ic-item';
        it.innerHTML = `<b>${d.family}</b> <span>${d.title}</span><span>${d.pins.length}-pin DIP</span>`;
        it.onclick = () => {
          closeModal();
          const c = addIC(d.part);
          pushHistory();
          // scroll to make the IC visible
          const r = svg.getBoundingClientRect();
          if (c.y * view.s + view.y > r.height - 80) { view.y = r.height - (c.y + 160) * view.s; applyView(); }
          selectIC(c.id);
        };
        list.appendChild(it);
      }
    };
    render('');
    $('icSearch').oninput = (e) => render(e.target.value);
    setTimeout(() => $('icSearch').focus(), 50);
  };

  function showDatasheet(c) {
    const d = c.def;
    const n = d.pins.length / 2;
    const name = (k) => { const s = d.pins[k]; return s === 'v' ? 'VCC' : s === 'g' ? 'GND' : s === 'n' ? 'NC' : s.slice(2); };
    let txt = '';
    const wdt = 9;
    txt += '        ┌────────────┐\n';
    for (let i = 0; i < n; i++) {
      const l = name(i), r = name(2 * n - 1 - i);
      txt += `${l.padStart(wdt)} ─┤${String(i + 1).padStart(2)}${i === 0 ? ' ◖' : '  '}      ${String(2 * n - i).padStart(2)}├─ ${r}\n`;
    }
    txt += '        └────────────┘';
    openModal(`<h2>${d.family} — ${d.title}</h2>
      <div class="pinout">${txt.replace(/</g, '&lt;')}</div>
      <h3>Function</h3><p>${d.table || ''}</p>
      <p style="color:#555">Pin 1 is marked by the notch (left side of the IC drawing). Pin names starting with “/” are active LOW.
      Power: VCC = pin ${d.pins.indexOf('v') + 1}, GND = pin ${d.pins.indexOf('g') + 1}.</p>`);
  }

  /* ===================== logic analyser ===================== */
  const an = { open: false, paused: false, pauseT: 0 };
  function openAnalyzer(on) {
    an.open = on === undefined ? !an.open : on;
    $('analyzer').hidden = !an.open;
    $('btnAnalyzer').classList.toggle('active', an.open);
    resizeCanvas();
  }
  $('btnAnalyzer').onclick = () => openAnalyzer();
  $('anClose').onclick = () => openAnalyzer(false);
  $('anClear').onclick = () => { for (const p of sim.probes) p.hist = []; sim.settle(); };
  $('anRemoveAll').onclick = () => { sim.probes = []; sim.dirty = true; sim.rebuild(); pushHistory(); };
  $('anPause').onclick = () => { an.paused = !an.paused; an.pauseT = sim.time; $('anPause').textContent = an.paused ? '▶ Run' : '❚❚ Pause'; };
  function addProbe(key) {
    const i = pinOfKey(key);
    if (sim.probes.length >= 16) { alert('Maximum 16 channels'); return; }
    sim.addProbe(i); sim.rebuild(); openAnalyzer(true); pushHistory();
  }
  const canvas = $('anCanvas');
  function resizeCanvas() {
    const r = canvas.getBoundingClientRect();
    canvas.width = Math.max(10, r.width * devicePixelRatio); canvas.height = Math.max(10, r.height * devicePixelRatio);
  }
  window.addEventListener('resize', () => { resizeCanvas(); });
  canvas.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    const r = canvas.getBoundingClientRect();
    const rowH = Math.max(18, Math.min(34, (r.height - 20) / Math.max(1, sim.probes.length)));
    const k = Math.floor((e.clientY - r.top - 4) / rowH);
    if (sim.probes[k] && confirm('Remove channel ' + probeName(sim.probes[k]) + '?')) { sim.removeProbe(sim.probes[k].pin); sim.rebuild(); pushHistory(); }
  });
  function probeName(pr) {
    const p = sim.pins[pr.pin];
    const c = p.comp;
    const short = c.type === 'ic' ? c.id : (compTitle(c).replace(/ \(.*\)/, ''));
    return short + ' ' + pinTitle(c, p.name).replace(/ \(.*\)/, '');
  }
  function drawAnalyzer() {
    if (!an.open) return;
    const cx = canvas.getContext('2d');
    const W = canvas.width, Hh = canvas.height, dpr = devicePixelRatio;
    cx.fillStyle = '#0d1012'; cx.fillRect(0, 0, W, Hh);
    const win = +$('anWindow').value;
    const tEnd = an.paused ? an.pauseT : sim.time;
    const tStart = tEnd - win;
    const lab = 190 * dpr;
    const n = sim.probes.length;
    if (!n) {
      cx.fillStyle = '#8b959b'; cx.font = `${13 * dpr}px Arial`;
      cx.fillText('No channels. Right-click any jack on the panel and choose “Add to logic analyser”.', 14 * dpr, 30 * dpr);
      return;
    }
    const rowH = Math.max(18, Math.min(34, (Hh / dpr - 20) / n)) * dpr;
    // grid
    cx.strokeStyle = '#1f272c'; cx.lineWidth = 1;
    const div = 10;
    for (let i = 0; i <= div; i++) { const x = lab + (W - lab - 10 * dpr) * i / div; cx.beginPath(); cx.moveTo(x, 0); cx.lineTo(x, Hh - 16 * dpr); cx.stroke(); }
    cx.fillStyle = '#7d878d'; cx.font = `${10 * dpr}px Arial`;
    const fmt = (us) => us >= 1e6 ? (us / 1e6).toFixed(us % 1e6 ? 2 : 0) + ' s' : us >= 1e3 ? (us / 1e3).toFixed(1) + ' ms' : us.toFixed(0) + ' µs';
    cx.fillText('−' + fmt(win), lab, Hh - 4 * dpr);
    cx.fillText('now ' + fmt(tEnd), W - 90 * dpr, Hh - 4 * dpr);
    cx.fillText(fmt(win / div) + ' / div', lab + (W - lab) / 2 - 20 * dpr, Hh - 4 * dpr);
    const tx = (t) => lab + (W - lab - 10 * dpr) * (t - tStart) / win;
    sim.probes.forEach((pr, k) => {
      const y0 = 4 * dpr + k * rowH;
      const yH = y0 + 4 * dpr, yL = y0 + rowH - 6 * dpr;
      cx.fillStyle = '#cfd8dc'; cx.font = `${12 * dpr}px Arial`;
      cx.fillText(probeName(pr).slice(0, 34), 8 * dpr, y0 + rowH / 2 + 4 * dpr);
      const h = pr.hist;
      // find start index
      let i = h.length - 1;
      while (i > 0 && h[i][0] > tStart) i--;
      cx.lineWidth = 2 * dpr;
      let prevV = null, prevX = lab;
      const segEnd = (x2, v) => {
        if (v === 1 || v === 0) {
          cx.strokeStyle = v === 1 ? '#ff5a4a' : '#4fa3ff';
          const y = v === 1 ? yH : yL;
          cx.beginPath(); cx.moveTo(prevX, y); cx.lineTo(x2, y); cx.stroke();
        } else {
          cx.fillStyle = v === Z ? 'rgba(160,160,160,.35)' : 'rgba(255,152,0,.45)';
          cx.fillRect(prevX, yH, Math.max(1, x2 - prevX), yL - yH);
        }
      };
      for (; i < h.length; i++) {
        if (i < 0) continue;
        const [t, v] = h[i];
        const x = Math.max(lab, tx(t));
        if (prevV !== null) {
          segEnd(x, prevV);
          if ((prevV === 0 || prevV === 1) && (v === 0 || v === 1) && v !== prevV) {
            cx.strokeStyle = '#cfd8dc'; cx.lineWidth = 1 * dpr; cx.beginPath(); cx.moveTo(x, yH); cx.lineTo(x, yL); cx.stroke(); cx.lineWidth = 2 * dpr;
          }
        }
        prevV = v; prevX = x;
      }
      if (prevV !== null) segEnd(tx(tEnd), prevV);
      cx.strokeStyle = '#1f272c'; cx.lineWidth = 1; cx.beginPath(); cx.moveTo(0, y0 + rowH); cx.lineTo(W, y0 + rowH); cx.stroke();
    });
  }

  /* ===================== truth table generator ===================== */
  $('btnTruth').onclick = () => {
    const keys = [];
    for (let k = 0; k < 8; k++) keys.push(`<label><input type="checkbox" data-k="${k}" ${k < 2 ? 'checked' : ''}> Key ${k < 4 ? 'pad 1' : 'pad 2'} / switch ${k % 4 + 1}</label>`);
    const outs = sim.probes.map((p, i) => `<label><input type="checkbox" data-o="${i}" checked> ${probeName(p)}</label>`).join('');
    openModal(`<h2>Truth table generator</h2>
      <p>Choose the key-pad switches that drive your circuit inputs. The outputs are the channels of the logic analyser
      (right-click a jack → “Add to logic analyser”). The simulator steps through all combinations and records the outputs.
      <br><i>For sequential circuits (flip-flops, counters) the result depends on the previous state — use the pulse diagram instead.</i></p>
      <h3>Inputs (first selected = most significant bit)</h3><div class="chk-grid">${keys.join('')}</div>
      <h3>Outputs</h3><div class="chk-grid">${outs || '<span style="color:#b00">No analyser channels yet.</span>'}</div>
      <button class="btn" id="ttGo">Generate</button>
      <div class="tt-wrap" id="ttOut"></div>`);
    $('ttGo').onclick = () => {
      const ins = [...document.querySelectorAll('[data-k]')].filter(c => c.checked).map(c => +c.dataset.k);
      const os = [...document.querySelectorAll('[data-o]')].filter(c => c.checked).map(c => sim.probes[+c.dataset.o]);
      if (!ins.length || !os.length) { $('ttOut').textContent = 'Select at least one input and one output.'; return; }
      const save = [panel.comps.kp1.state.slice(), panel.comps.kp2.state.slice()];
      const sw = (k, v) => (k < 4 ? panel.comps.kp1 : panel.comps.kp2).set(k % 4, v);
      let html = '<table class="tt"><tr>' + ins.map(k => `<th>K${k < 4 ? 1 : 2}.${k % 4 + 1}</th>`).join('') + '<th></th>' + os.map(p => `<th>${probeName(p)}</th>`).join('') + '</tr>';
      for (let m = 0; m < (1 << ins.length); m++) {
        ins.forEach((k, j) => sw(k, (m >> (ins.length - 1 - j)) & 1));
        sim.poke();
        html += '<tr>' + ins.map((k, j) => `<td>${(m >> (ins.length - 1 - j)) & 1}</td>`).join('') + '<td></td>' +
          os.map(p => { const v = sim.netVal[sim.pinNet[p.pin]]; return `<td class="${v === 1 ? 'h' : v > 1 ? 'x' : ''}">${['0', '1', 'Z', 'X'][v]}</td>`; }).join('') + '</tr>';
      }
      html += '</table>';
      panel.comps.kp1.state = save[0]; panel.comps.kp2.state = save[1]; sim.poke();
      $('ttOut').innerHTML = html;
    };
  };

  /* ===================== examples ===================== */
  $('btnExamples').onclick = () => {
    const ex = window.HeraExamples || [];
    openModal('<h2>Example circuits from the manual</h2><p>Loading an example replaces the current wiring (you can undo with Ctrl+Z).</p>' +
      ex.map((x, i) => `<div class="ex-item" data-ex="${i}"><b>${x.name}</b><span>${x.desc}</span></div>`).join(''));
    document.querySelectorAll('[data-ex]').forEach(d => d.onclick = () => { closeModal(); load(window.HeraExamples[+d.dataset.ex]); });
  };

  /* ===================== settings & help ===================== */
  $('btnSettings').onclick = () => {
    openModal(`<h2>Settings</h2>
      <div class="set-row"><label><input type="checkbox" id="sLevels" ${settings.showLevels ? 'checked' : ''}> Colour wires by logic level
        (<span style="color:#e53935">red = H</span>, <span style="color:#1a3d8f">blue = L</span>, grey = open, <span style="color:#ff9800">orange = undefined</span>,
        <span style="color:#9c27b0">purple = toggling</span>, <span style="color:#ff00c8">magenta = short circuit</span>). Off = real cable colours.</label></div>
      <div class="set-row">Open (floating) inputs without pull resistor read as
        <select id="sFloat"><option value="X">undefined X (realistic, as in the manual)</option><option value="H">H (simplified TTL)</option></select></div>
      <div class="set-row"><label><input type="checkbox" id="sPower" ${settings.requirePower ? 'checked' : ''}> ICs need VCC (H) and GND (L) connected, like real chips</label></div>
      <div class="set-row">Simulation speed <select id="sSpeed">
        <option value="0.1">0.1 ×</option><option value="0.25">0.25 ×</option><option value="0.5">0.5 ×</option><option value="1">1 × (real time)</option><option value="2">2 ×</option><option value="5">5 ×</option></select></div>
      <div class="set-row"><button class="btn sec" id="sEeprom">Erase EEPROM</button></div>`);
    $('sFloat').value = settings.floatPolicy; $('sSpeed').value = String(settings.speed);
    $('sLevels').onchange = (e) => { settings.showLevels = e.target.checked; renderWires(); saveSettings(); };
    $('sFloat').onchange = (e) => { settings.floatPolicy = e.target.value; sim.floatPolicy = e.target.value; sim.settle(); saveSettings(); };
    $('sPower').onchange = (e) => { settings.requirePower = e.target.checked; H.setRequirePower(e.target.checked); sim.settle(); saveSettings(); };
    $('sSpeed').onchange = (e) => { settings.speed = +e.target.value; saveSettings(); };
    $('sEeprom').onclick = () => { panel.comps.eeprom.mem = Array(8).fill(15); try { localStorage.removeItem('hera.eeprom'); } catch (e) { /* */ } sim.settle(); };
  };
  function saveSettings() { try { localStorage.setItem('hera.settings', JSON.stringify(settings)); } catch (e) { /* */ } }

  $('btnHelp').onclick = () => {
    openModal(`<h2>How to use the hera Digital Panel simulator</h2>
    <h3>Wiring</h3><ul>
      <li><b>Plug a wire:</b> click a jack, then click the target jack (or drag from jack to jack). <kbd>Esc</kbd> cancels.</li>
      <li><b>Remove a wire:</b> click it and press <kbd>Del</kbd>, or double-click it, or right-click → Delete. Right-click a jack to remove all its wires.</li>
      <li>Several wires may be plugged into the same jack (stackable plugs). Jacks drawn connected on the panel (e.g. adapter field, D/A inputs) are internally connected.</li>
      <li>Hover over a jack to see its name, logic level and voltage. Connecting two outputs with different levels is shown as a <b>short circuit</b>.</li>
      <li><b>2 mm bridges</b> are made with a short wire: pull-up (AND gate: R ↔ H), pull-down (OR gate: R ↔ L), open-collector pull-up (R ↔ H), monoflop time (middle jack ↔ 0,1 s / 1 s / 5 s), clock generator → divider (100 kHz ↔ divider input).</li>
    </ul>
    <h3>Inputs</h3><ul>
      <li><b>Key pads:</b> click L or H (latching). <b>Shift+click H</b> gives a short H pulse while held (like holding L and pressing H). Keyboard <kbd>1</kbd>–<kbd>8</kbd> toggles the switches.</li>
      <li><b>Start button:</b> hold the mouse on it or hold <kbd>Space</kbd>. Bounce-free, outputs Q and Q̄.</li>
      <li><b>Coding switch:</b> click the upper/lower half of a digit or use the mouse wheel (0…F).</li>
      <li><b>Signal source 0…5 V:</b> drag the knob up/down or use the wheel (hold Shift for fine steps).</li>
      <li><b>Clock:</b> plug a bridge from the 100 kHz jack to the divider input to get 10 kHz … 0,1 Hz.</li>
    </ul>
    <h3>Real-kit behaviour</h3><ul>
      <li>Like the real panel, flip-flops, counters, registers and the RAM start in a random state after power-on — reset them first. The EEPROM keeps its data when the power is switched off.</li>
      <li>AND gates have pull-up resistors, OR gates pull-down resistors, so unused inputs do not disturb. The 1-bit comparator, the Schmitt trigger, the ALU and the cascade inputs of the 4-bit comparator have no pull resistors: an open input is <b>undefined (X)</b>.</li>
      <li>JK flip-flops: S and R are active LOW, clock C1 triggers on the falling edge. D flip-flops are state controlled (transparent while C1 = H). The counter and the shift register trigger on the rising edge.</li>
      <li>The display decodes hex 0…F. With x = L the right digit is driven directly by the segment inputs a…g.</li>
      <li>High clock frequencies (100 kHz, 10 kHz) are simulated exactly; if the PC cannot keep up, the simulation runs slower than real time (shown in the status bar). LEDs show the average brightness.</li>
    </ul>
    <h3>Tools</h3><ul>
      <li><b>Logic analyser:</b> right-click jacks → “Add to logic analyser” to draw pulse diagrams. Right-click a channel in the analyser to remove it.</li>
      <li><b>Truth table:</b> generates the value table automatically for combinational circuits driven by the key pads.</li>
      <li><b>Multimeter:</b> plug its V jack (and COM to 0 V if you like) to measure voltages, e.g. the Schmitt-trigger thresholds.</li>
      <li><b>ICs:</b> “＋ Add IC” places real 74xx chips; double-click or right-click an IC for its pinout.</li>
      <li>Your work is saved automatically in the browser. Use Save/Open to keep files.</li>
    </ul>`);
  };

  /* ===================== main loop ===================== */
  let last = performance.now();
  let frame = 0;
  function loop(now) {
    const dt = Math.min(100, now - last); last = now;
    const target = dt * 1000 * settings.speed;
    const t0 = sim.time;
    sim.advance(target, 3000);
    const ratio = target > 0 ? (sim.time - t0) / target : 1;
    panel.updateDynamic();
    updateWireColors(false);
    // multimeter
    const mv = meter.reading(sim);
    icViews.get('meter').val.textContent = mv === mv ? mv.toFixed(2) : '- - -';
    for (const [, v] of icViews) if (v.warn) v.warn.textContent = v.comp.unpowered && sim.power ? '⚠ no power: connect VCC→H, GND→L' : '';
    drawAnalyzer();
    if ((frame++ & 7) === 0) {
      $('stTime').textContent = 't = ' + (sim.time / 1e6).toFixed(3) + ' s';
      $('stSpeed').textContent = sim.lagging ? `simulation ${(ratio * settings.speed).toFixed(3)} × real time (high frequency)` : (settings.speed !== 1 ? settings.speed + ' × speed' : '');
      const shorts = sim.netShort.reduce((a, b) => a + b, 0);
      const warns = [];
      if (!sim.power) warns.push('POWER OFF');
      if (shorts) warns.push(`⚠ ${shorts} short circuit(s)`);
      if (sim.oscillating) warns.push('⚠ oscillation (unstable feedback loop)');
      const unp = sim.comps.filter(c => c.type === 'ic' && c.unpowered).length;
      if (unp && sim.power) warns.push(`⚠ ${unp} IC(s) without power`);
      $('stWarn').textContent = warns.join('  ·  ');
    }
    requestAnimationFrame(loop);
  }

  /* ===================== start ===================== */
  try {
    const st = JSON.parse(localStorage.getItem('hera.settings') || 'null');
    if (st) Object.assign(settings, st);
  } catch (e) { /* ignore */ }
  sim.floatPolicy = settings.floatPolicy;
  H.setRequirePower(settings.requirePower);
  sim.rebuild();
  let restored = false;
  try {
    const saved = localStorage.getItem('hera.circuit');
    if (saved) { load(JSON.parse(saved)); restored = true; }
  } catch (e) { console.warn('could not restore circuit', e); }
  if (!restored) { renderWires(); pushHistory(); }
  fit(false);
  window.addEventListener('resize', () => { if (!fitAll) fit(false); });
  requestAnimationFrame(loop);

  // expose for debugging / tests
  window.HeraApp = { sim, panel, addWire, addIC, load, serialize, pinOfKey, removeIC };
})();
