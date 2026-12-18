# hera Digital Panel Simulator

A browser simulator of the **hera Digital Panel** (Art.-No. 520.010.530 / 520.010.535) used with the manual
**“Digital Technology – Fundamental Tests”** (Art.-No. 520.018.001). Practise every test of the manual
at home: plug wires between the 2 mm jacks exactly as on the real kit.

**Open `index.html` in a browser** – no installation, no server, works offline. (Or host the folder with GitHub Pages.)

The manual is included: [`docs/Digital_Technology_Manual.pdf`](docs/Digital_Technology_Manual.pdf).

## Modules on the panel (as in the manual / photo)

| Module | Behaviour |
|---|---|
| 2 key pads (4 × L/H each, Q and Q̄, H and L jacks) | latching; Shift+click H = short pulse |
| Bounce-free start button (Q, Q̄) | hold mouse or <kbd>Space</kbd> |
| Coding switch, 2 hex digits (8-4-2-1) | click / mouse wheel |
| Clock generator 100 kHz + 6-fold divider (10 kHz … 0,1 Hz) | bridge 100 kHz → divider input |
| Signal source 0…5 V | drag knob / wheel |
| 7 × AND/NAND (4 inputs, pull-up) | |
| AND/NAND with optional pull-up (bridge R↔H) | open inputs undefined without bridge (manual 1.9.1) |
| 5 × OR/NOR (4 inputs) | unused inputs pulled low |
| OR/NOR with optional pull-down (bridge R↔L) | manual 1.9.2 |
| 3 × AND-OR (Q, Q̄), XOR (=1), XNOR (=) | |
| 1-bit comparator (no pull resistors) | P>Q, P=Q, P<Q |
| Monoflop (non-retriggerable, 0,1 s / 1 s / 5 s bridge) | |
| 2 × inverting Schmitt trigger (≈1.7 V / 0.9 V) | |
| 4 × JK flip-flop: /S, /R active low, C1 falling edge | |
| 4 × D flip-flop, state controlled (1D, C1) | |
| Multiplexer (/EN, G0/G1, 4 data, Y, Ȳ), de-multiplexer DX | |
| 2 open-collector inverters with optional pull-up | |
| 2 × 4-bit full adder Σ | |
| Counter CTR DIV 16 (74193 type: CT=0, 2+, 1−, /C3 load, 1CT=15, 2CT=0) | rising edge |
| RAM 8×4 and EEPROM 8×4 (/WE, /OE, /CS, tri-state data) | EEPROM keeps data at power-off |
| ALU 74HC/HCT181 (S0…S3, M, CI, CP, CG, CO, P=Q) | all 32 functions, gate-level model |
| 4-bit comparator (cascade inputs > = <) | |
| Shift register SRG4 (74194 type) | |
| A/D converter (SOC, EOC, 4 bit, ≈312 mV) and D/A converter | |
| 7-segment display (hex decoder, x = L → segments a…g), 12 LEDs, adapter field, Sub-D | |
| H (+5V) and L (0V) rails, mains switch | |

Like the real kit, flip-flops/counters/RAM power up in a random state, outputs connected together show a
**short circuit**, and open inputs without pull resistors are **undefined (X)**.

## Extra tools
* **Add IC** – real 74xx chips with datasheet pinouts (7400, 7402, 7404, 7408, 7410, 7411, 7414, 7420, 7421, 7427, 7430,
  7432, 7486, 74HC7266, 7474, 7475, 7476, 74107, 74112, 7442, 7447, 7448, 74138, 74139, 74147, 74148, 74151, 74153,
  74157, 7483, 74283, 7485, 74181, 7490, 7493, 74160, 74161, 74163, 74192, 74193, 74194, 7495, 74164, 74165, 74125, 74126).
  ICs need VCC→H and GND→L (switchable in settings).
* **Logic analyser** for pulse diagrams, **truth-table generator**, **multimeter**, examples from the manual,
  undo/redo, auto-save, save/open files.

## Tests
`node tests/run.js` – about 14 000 automatic checks (all gates, flip-flops, counters, every ALU function, RAM, ADC/DAC, all ICs).

## Notes / assumptions
Some details are not stated in the manual and were taken from the panel photo or standard chips:
OR and AND-OR gates use pull-down resistors (manual says “pull resistors”); the “EN” module (not in the manual)
is modelled as a 4-bit tri-state driver; the display inputs 1-2-4-8 read H when open (manual tells you to tie unused ones to L).
