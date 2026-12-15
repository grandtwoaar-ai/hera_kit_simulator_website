/*
 * hera Digital Panel Simulator - simulation engine
 *
 * Logic values: L=0, H=1, Z=2 (high impedance / not driven), X=3 (undefined / conflict)
 * Analog drivers are marked with A=4 and carry a voltage.
 *
 * Every component owns pins. Wires (and internal ties) join pins into nets.
 * A net is resolved from its strong drivers (outputs), then from weak pulls
 * (pull-up / pull-down resistors on inputs). Components are evaluated in
 * Jacobi fashion (all read the same snapshot) until the circuit is stable,
 * which models simultaneous clocking of edge-triggered flip-flops correctly.
 * Time is kept in integer microseconds.
 */
(function (root) {
  'use strict';
  const L = 0, H = 1, Z = 2, X = 3, A = 4;
  const VH = 5.0;          // voltage of a logic high output
  const VIL = 0.8, VIH = 2.0; // TTL input thresholds

  function vToLogic(v) {
    if (v !== v) return X; // NaN
    if (v >= VIH) return H;
    if (v <= VIL) return L;
    return X;
  }

  class Sim {
    constructor() {
      this.comps = [];
      this.pins = [];      // {comp, name, dir, pull, idx}
      this.wires = [];     // {id, a, b, color}
      this.ties = [];      // [pinIdx, pinIdx]
      this.time = 0;       // microseconds
      this.power = true;
      this.floatPolicy = 'X';   // what a floating input without pull reads: 'X' or 'H'
      this.wireSeq = 1;
      this.oscillating = false;
      this.lagging = false;
      this.listeners = [];
      this.probes = [];   // logic analyser channels: {pin, hist:[[t,v]...]}
      this.dirty = true;
      this._fallback = 0;
    }

    /* ---------- construction ---------- */
    addComp(comp) {
      comp.sim = this;
      comp.p = {};
      for (const pd of comp.pins) {
        const idx = this.pins.length;
        const pin = { comp, name: pd.n, dir: pd.d, pull: pd.pull || null, idx, label: pd.label || pd.n, weakLoad: !!pd.weakLoad };
        this.pins.push(pin);
        comp.p[pd.n] = idx;
      }
      if (comp.tie) for (const [a, b] of comp.tie) this.ties.push([comp.p[a], comp.p[b]]);
      this.comps.push(comp);
      if (comp.init) comp.init(this);
      this.dirty = true;
      return comp;
    }

    removeComp(comp) {
      // remove wires touching it, then rebuild pin arrays without it
      const pinSet = new Set(Object.values(comp.p));
      this.wires = this.wires.filter(w => !pinSet.has(w.a) && !pinSet.has(w.b));
      this.probes = this.probes.filter(pr => !pinSet.has(pr.pin));
      const old = this.pins;
      const remap = new Map();
      const newPins = [];
      for (const p of old) {
        if (p.comp === comp) continue;
        remap.set(p.idx, newPins.length);
        p.idx = newPins.length;
        newPins.push(p);
      }
      this.pins = newPins;
      for (const c of this.comps) if (c !== comp) for (const k in c.p) c.p[k] = remap.get(c.p[k]);
      this.wires.forEach(w => { w.a = remap.get(w.a); w.b = remap.get(w.b); });
      this.ties = this.ties.filter(([a, b]) => remap.has(a) && remap.has(b)).map(([a, b]) => [remap.get(a), remap.get(b)]);
      this.probes.forEach(pr => { pr.pin = remap.get(pr.pin); });
      this.comps = this.comps.filter(c => c !== comp);
      this.dirty = true;
    }

    addWire(a, b, color) {
      if (a === b) return null;
      for (const w of this.wires) if ((w.a === a && w.b === b) || (w.a === b && w.b === a)) return null;
      const w = { id: this.wireSeq++, a, b, color: color || null };
      this.wires.push(w);
      this.dirty = true;
      return w;
    }
    removeWire(id) {
      this.wires = this.wires.filter(w => w.id !== id);
      this.dirty = true;
    }
    clearWires() { this.wires = []; this.dirty = true; }

    /* ---------- nets ---------- */
    rebuild() {
      const n = this.pins.length;
      const parent = new Int32Array(n);
      for (let i = 0; i < n; i++) parent[i] = i;
      const find = (i) => { while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i]; } return i; };
      const unite = (a, b) => { a = find(a); b = find(b); if (a !== b) parent[a] = b; };
      for (const [a, b] of this.ties) unite(a, b);
      for (const w of this.wires) unite(w.a, w.b);
      const netId = new Map();
      this.pinNet = new Int32Array(n);
      for (let i = 0; i < n; i++) {
        const r = find(i);
        if (!netId.has(r)) netId.set(r, netId.size);
        this.pinNet[i] = netId.get(r);
      }
      const nn = netId.size;
      this.netCount = nn;
      this.netDrivers = Array.from({ length: nn }, () => []);
      this.netPulls = Array.from({ length: nn }, () => []);
      this.netPins = Array.from({ length: nn }, () => []);
      this.netHasLoad = new Uint8Array(nn);
      for (let i = 0; i < n; i++) {
        const p = this.pins[i], net = this.pinNet[i];
        this.netPins[net].push(i);
        if (p.dir === 'out' || p.dir === 'io') this.netDrivers[net].push(i);
        if (p.dir === 'in' || p.dir === 'io') {
          this.netPulls[net].push(i);
          if (!p.weakLoad) this.netHasLoad[net] = 1;
        }
      }
      for (const pr of this.probes) this.netHasLoad[this.pinNet[pr.pin]] = 1;
      // keep old drive arrays where possible (pins unchanged) to preserve state
      if (!this.drive || this.drive.length !== n) {
        this.drive = new Uint8Array(n).fill(Z);
        this.driveV = new Float64Array(n).fill(NaN);
        this.pullDyn = new Array(n).fill(undefined);
      }
      this.netVal = new Uint8Array(nn).fill(Z);
      this.netV = new Float64Array(nn).fill(NaN);
      this.netShort = new Uint8Array(nn);
      this.netToggles = new Uint32Array(nn);
      this.netWires = Array.from({ length: nn }, () => []);
      for (const w of this.wires) this.netWires[this.pinNet[w.a]].push(w);
      this.timed = this.comps.filter(c => c.nextEvent);
      this.displays = this.comps.filter(c => c.integrate);
      this.dirty = false;
      for (let i = 0; i < nn; i++) this.resolveNet(i);
      this.settle();
    }

    pullOf(i) {
      const d = this.pullDyn[i];
      return d === undefined ? this.pins[i].pull : d;
    }

    resolveNet(net) {
      const drv = this.netDrivers[net];
      let val = Z, v = NaN, nDig = 0, nAna = 0, conflict = false;
      for (let k = 0; k < drv.length; k++) {
        const i = drv[k];
        const d = this.drive[i];
        if (d === Z) continue;
        if (d === A) {
          nAna++;
          if (nAna > 1 && Math.abs(v - this.driveV[i]) > 0.05) conflict = true;
          v = this.driveV[i];
          continue;
        }
        nDig++;
        if (val === Z) val = d;
        else if (val !== d) conflict = true;
      }
      let short = 0;
      if (nAna && nDig) {
        conflict = true;
      }
      if (conflict) { val = X; v = NaN; short = 1; }
      else if (nAna) { val = vToLogic(v); }
      else if (nDig) { v = val === H ? VH : (val === L ? 0 : NaN); }
      else {
        // no strong driver: pull resistors
        const pl = this.netPulls[net];
        let up = false, down = false;
        for (let k = 0; k < pl.length; k++) {
          const pu = this.pullOf(pl[k]);
          if (pu === 'up') up = true; else if (pu === 'down') down = true;
        }
        if (up && down) { val = X; v = 2.5; }
        else if (up) { val = H; v = VH; }
        else if (down) { val = L; v = 0; }
        else { val = Z; v = NaN; }
      }
      this.netShort[net] = short;
      if (this.netVal[net] !== val || !(this.netV[net] === v || (v !== v && this.netV[net] !== this.netV[net]))) {
        if (this.netVal[net] !== val) this.netToggles[net]++;
        this.netVal[net] = val;
        this.netV[net] = v;
        return true;
      }
      return false;
    }

    resolveAll() {
      let changed = false;
      for (let i = 0; i < this.netCount; i++) if (this.resolveNet(i)) changed = true;
      return changed;
    }

    /* ---------- pin access used by components ---------- */
    // digital value seen by an input pin (Z -> floating policy)
    rd(i) {
      const v = this.netVal[this.pinNet[i]];
      if (v === Z) return this.floatPolicy === 'H' ? H : X;
      return v;
    }
    rawNet(i) { return this.netVal[this.pinNet[i]]; }
    volt(i) { return this.netV[this.pinNet[i]]; }
    sameNet(i, j) { return this.pinNet[i] === this.pinNet[j]; }
    wr(i, v) { this.drive[i] = v; }
    wrV(i, volts) { this.drive[i] = A; this.driveV[i] = volts; }

    /* ---------- evaluation ---------- */
    evalComp(c) {
      if (!this.power && !c.alwaysOn) {
        for (const k in c.p) { const i = c.p[k]; const pd = this.pins[i]; if (pd.dir === 'out' || pd.dir === 'io') this.drive[i] = Z; }
        return;
      }
      c.eval(this, this.time);
    }

    settle() {
      if (this.dirty) { this.rebuild(); return; }
      const comps = this.comps;
      let it = 0;
      this.resolveAll();
      for (; it < 80; it++) {
        for (let k = 0; k < comps.length; k++) this.evalComp(comps[k]);
        if (!this.resolveAll()) { this.oscillating = false; this.afterSettle(); return; }
      }
      // Possibly a race (e.g. an SR latch released from the forbidden state).
      // Evaluate in random order (like real hardware: one gate wins).
      for (let round = 0; round < 60; round++) {
        let changed = false;
        const order = comps.slice();
        for (let k = order.length - 1; k > 0; k--) { const j = Math.floor(Math.random() * (k + 1)); const t = order[k]; order[k] = order[j]; order[j] = t; }
        for (const c of order) {
          this.evalComp(c);
          for (const kk in c.p) {
            const i = c.p[kk];
            const pd = this.pins[i];
            if (pd.dir === 'out' || pd.dir === 'io') if (this.resolveNet(this.pinNet[i])) changed = true;
          }
        }
        if (!this.resolveAll() && !changed) { this.oscillating = false; this.afterSettle(); return; }
      }
      this.oscillating = true;
      this.afterSettle();
    }

    afterSettle() {
      // record probe history
      for (const pr of this.probes) {
        const v = this.netVal[this.pinNet[pr.pin]];
        const h = pr.hist;
        if (!h.length || h[h.length - 1][1] !== v) {
          h.push([this.time, v]);
          if (h.length > 40000) h.splice(0, 10000);
        }
      }
      for (const f of this.listeners) f();
    }

    /* user changed something (button, switch) */
    poke() { this.settle(); }

    /* advance simulated time by dt microseconds, processing timed events */
    advance(dtUs, maxEvents) {
      if (this.dirty) this.rebuild();
      const target = this.time + dtUs;
      let count = 0;
      this.lagging = false;
      for (const d of this.displays) d.frameStart && d.frameStart();
      let start = this.time;
      while (true) {
        let te = Infinity;
        if (this.power) for (const c of this.timed) { const t = c.nextEvent(this.time); if (t < te) te = t; }
        if (te > target) break;
        if (te <= this.time) te = this.time + 1;
        if (++count > maxEvents) { this.lagging = true; break; }
        this.integrate(te - this.time);
        this.time = te;
        this.settle();
      }
      if (!this.lagging) { this.integrate(target - this.time); this.time = target; }
      const span = this.time - start;
      for (const d of this.displays) d.frameEnd && d.frameEnd(span);
      return count;
    }

    integrate(dt) {
      if (dt <= 0) return;
      for (const d of this.displays) d.integrate(this, dt);
    }

    powerSet(on) {
      this.power = on;
      for (const c of this.comps) if (c.onPower) c.onPower(on, this);
      this.settle();
    }

    /* logic analyser */
    addProbe(pin) {
      if (this.probes.find(p => p.pin === pin)) return;
      this.probes.push({ pin, hist: [] });
      this.dirty = true;
    }
    removeProbe(pin) { this.probes = this.probes.filter(p => p.pin !== pin); this.dirty = true; }
  }

  // helpers for component authors
  const Logic = {
    L, H, Z, X, A, VH,
    not: v => (v === L ? H : v === H ? L : X),
    and: (arr) => { let x = false; for (const v of arr) { if (v === L) return L; if (v !== H) x = true; } return x ? X : H; },
    or: (arr) => { let x = false; for (const v of arr) { if (v === H) return H; if (v !== L) x = true; } return x ? X : L; },
    xor: (a, b) => (a > 1 || b > 1 ? X : (a ^ b)),
    bits: (arr) => { let n = 0; for (let i = 0; i < arr.length; i++) { if (arr[i] > 1) return -1; n |= arr[i] << i; } return n; },
    vToLogic,
  };

  const api = { Sim, Logic };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else { root.Hera = root.Hera || {}; Object.assign(root.Hera, api); }
})(typeof window !== 'undefined' ? window : globalThis);
