/* Example circuits (chapters of the manual). Wires use "moduleId:pin" keys. */
(function (root) {
  'use strict';
  const LJ = (i) => 'railLJ:j' + i;
  const HJ = (i) => 'railHJ:j' + i;
  const ex = [];

  ex.push({
    name: '1.2 Basic gates: AND, NAND, OR, NOR, NOT',
    desc: 'Key pad switches 1 and 2 are the inputs A and B. Red LEDs: AND / NAND, yellow: OR / NOR, green 1: NOT A.',
    wires: [['kp1:Q0', 'and1:A'], ['kp1:Q1', 'and1:B'], ['and1:Q', 'leds:R1'], ['and1:NQ', 'leds:R2'],
      ['kp1:Q0', 'or1:A'], ['kp1:Q1', 'or1:B'], ['or1:Q', 'leds:Y1'], ['or1:NQ', 'leds:Y2'],
      ['kp1:Q0', 'and2:A'], ['and2:NQ', 'leds:G1']],
    probes: ['kp1:Q0', 'kp1:Q1', 'and1:Q', 'and1:NQ', 'or1:Q', 'or1:NQ'],
    state: { kp1: [0, 0, 0, 0], kp2: [0, 0, 0, 0], cod: [0, 0], pot: 0 },
  });
  ex.push({
    name: '3.3.2 SR flip-flop with NAND gates',
    desc: 'Switch 1 = /S, switch 2 = /R (active LOW). Red LED 1 = Q1, red LED 2 = Q2. Try /S=/R=0 (irregular state) and release both.',
    wires: [['kp1:Q0', 'and1:A'], ['and2:NQ', 'and1:B'], ['kp1:Q1', 'and2:A'], ['and1:NQ', 'and2:B'],
      ['and1:NQ', 'leds:R1'], ['and2:NQ', 'leds:R2']],
    probes: ['kp1:Q0', 'kp1:Q1', 'and1:NQ', 'and2:NQ'],
    state: { kp1: [1, 1, 0, 0], kp2: [0, 0, 0, 0], cod: [0, 0], pot: 0 },
  });
  ex.push({
    name: '7.5 Modulo-10 counter with JK flip-flops',
    desc: 'Press the start button (or Space). Asynchronous counter; the NAND gate resets at 1010. Key pad switch 1 = L resets the counter by hand.',
    wires: [['btn:Q', 'jk1:C'], ['jk1:Q1', 'jk2:C'], ['jk2:Q1', 'jk3:C'], ['jk3:Q1', 'jk4:C'],
      ['jk2:Q1', 'and1:A'], ['jk4:Q1', 'and1:B'], ['and1:NQ', 'and2:A'], ['kp1:Q0', 'and2:B'],
      ['and2:Q', 'jk1:R'], ['and2:Q', 'jk2:R'], ['and2:Q', 'jk3:R'], ['and2:Q', 'jk4:R'],
      ['jk1:Q1', 'disp:R1'], ['jk2:Q1', 'disp:R2'], ['jk3:Q1', 'disp:R4'], ['jk4:Q1', 'disp:R8'],
      ['disp:L1', LJ(13)], ['disp:L2', LJ(13)], ['disp:L4', LJ(13)], ['disp:L8', LJ(13)],
      ['jk1:Q1', 'leds:G1'], ['jk2:Q1', 'leds:G2'], ['jk3:Q1', 'leds:G3'], ['jk4:Q1', 'leds:G4']],
    probes: ['btn:Q', 'jk1:Q1', 'jk2:Q1', 'jk3:Q1', 'jk4:Q1', 'and1:NQ'],
    state: { kp1: [1, 0, 0, 0], kp2: [0, 0, 0, 0], cod: [0, 0], pot: 0 },
  });
  ex.push({
    name: '6.2 4-bit full adder with coding switch and display',
    desc: 'Left coding digit = P, right digit = Q. The display shows the sum in hex (left digit = carry CO).',
    wires: [['cod:L1', 'add1:P0'], ['cod:L2', 'add1:P1'], ['cod:L4', 'add1:P2'], ['cod:L8', 'add1:P3'],
      ['cod:R1', 'add1:Q0'], ['cod:R2', 'add1:Q1'], ['cod:R4', 'add1:Q2'], ['cod:R8', 'add1:Q3'],
      ['add1:CI', LJ(9)], ['add1:S0', 'disp:R1'], ['add1:S1', 'disp:R2'], ['add1:S2', 'disp:R4'], ['add1:S3', 'disp:R8'],
      ['add1:CO', 'disp:L1'], ['disp:L2', LJ(13)], ['disp:L4', LJ(13)], ['disp:L8', LJ(13)]],
    probes: [],
    state: { kp1: [0, 0, 0, 0], kp2: [0, 0, 0, 0], cod: [7, 6], pot: 0 },
  });
  ex.push({
    name: '10.3.1 ALU 74181: addition A + B',
    desc: 'Coding switch: left = A (P), right = B (Q). Key pad 1 = S0…S3, key pad 2 switch 1 = M, switch 2 = CI. Preset: S=1001, M=0, CI=1 → A+B. F0…F3 on red LEDs and right display digit, CO on yellow LED 1 (L = carry).',
    wires: [['cod:L1', 'alu:P0'], ['cod:L2', 'alu:P1'], ['cod:L4', 'alu:P2'], ['cod:L8', 'alu:P3'],
      ['cod:R1', 'alu:Q0'], ['cod:R2', 'alu:Q1'], ['cod:R4', 'alu:Q2'], ['cod:R8', 'alu:Q3'],
      ['kp1:Q0', 'alu:S0'], ['kp1:Q1', 'alu:S1'], ['kp1:Q2', 'alu:S2'], ['kp1:Q3', 'alu:S3'], ['kp2:Q0', 'alu:M'], ['kp2:Q1', 'alu:CI'],
      ['alu:F0', 'leds:R1'], ['alu:F1', 'leds:R2'], ['alu:F2', 'leds:R3'], ['alu:F3', 'leds:R4'], ['alu:CO', 'leds:Y1'],
      ['alu:F0', 'disp:R1'], ['alu:F1', 'disp:R2'], ['alu:F2', 'disp:R4'], ['alu:F3', 'disp:R8'],
      ['disp:L1', LJ(13)], ['disp:L2', LJ(13)], ['disp:L4', LJ(13)], ['disp:L8', LJ(13)]],
    probes: [],
    state: { kp1: [1, 0, 0, 1], kp2: [0, 1, 0, 0], cod: [7, 6], pot: 0 },
  });
  ex.push({
    name: '7.4 Counter module clocked with 1 Hz',
    desc: 'Bridge 100 kHz → divider, 1 Hz → counter input 2+. The counter counts 0…F on the display and the green LEDs.',
    wires: [['clk:G', 'div:IN'], ['div:F1', 'ctr:UP'], ['ctr:CLR', LJ(12)],
      ['ctr:Q0', 'disp:R1'], ['ctr:Q1', 'disp:R2'], ['ctr:Q2', 'disp:R4'], ['ctr:Q3', 'disp:R8'],
      ['disp:L1', LJ(13)], ['disp:L2', LJ(13)], ['disp:L4', LJ(13)], ['disp:L8', LJ(13)],
      ['ctr:Q0', 'leds:G1'], ['ctr:Q1', 'leds:G2'], ['ctr:Q2', 'leds:G3'], ['ctr:Q3', 'leds:G4'], ['ctr:CO', 'leds:R1']],
    probes: ['div:F1', 'ctr:Q0', 'ctr:Q1', 'ctr:Q2', 'ctr:Q3', 'ctr:CO'],
    state: { kp1: [0, 0, 0, 0], kp2: [0, 0, 0, 0], cod: [0, 0], pot: 0 },
  });
  ex.push({
    name: '2.1 Inverting Schmitt trigger with signal source',
    desc: 'Turn the 0…5 V knob slowly up and down and read the switching thresholds on the multimeter. Red LED 1 shows the output.',
    wires: [['pot:G', 'st1:A'], ['st1:Q', 'leds:R1'], ['meter:V', 'pot:G'], ['meter:COM', 'gndj:a']],
    probes: [],
    state: { kp1: [0, 0, 0, 0], kp2: [0, 0, 0, 0], cod: [0, 0], pot: 0 },
  });
  ex.push({
    name: '11.4.1 RAM 8x4 write and read',
    desc: 'Write: /WE = L (switch 1), /OE = H (switch 2), set address (left digit) and data (right digit), press the start button (/CS). Read: unplug the data wires from the coding switch, set /WE = H, /OE = L and press the button.',
    wires: [['cod:L1', 'ram:A0'], ['cod:L2', 'ram:A1'], ['cod:L4', 'ram:A2'],
      ['cod:R1', 'ram:D0'], ['cod:R2', 'ram:D1'], ['cod:R4', 'ram:D2'], ['cod:R8', 'ram:D3'],
      ['kp1:Q0', 'ram:WE'], ['kp1:Q1', 'ram:OE'], ['btn:NQ', 'ram:CS'],
      ['ram:D0', 'leds:G1'], ['ram:D1', 'leds:G2'], ['ram:D2', 'leds:G3'], ['ram:D3', 'leds:G4']],
    probes: [],
    state: { kp1: [0, 1, 0, 0], kp2: [0, 0, 0, 0], cod: [0, 5], pot: 0 },
  });
  ex.push({
    name: 'IC: 74LS00 quad NAND on the breadboard',
    desc: 'A real 7400 chip powered from the H and L rails. Key pad switches 1 and 2 drive gate 1 (pins 1, 2); pin 3 lights red LED 1.',
    ics: [{ id: 'IC1', part: '7400', x: 80, y: 1360 }],
    wires: [['IC1:VCC', HJ(0)], ['IC1:GND', LJ(0)], ['kp1:Q0', 'IC1:1A'], ['kp1:Q1', 'IC1:1B'], ['IC1:1Y', 'leds:R1']],
    probes: ['kp1:Q0', 'kp1:Q1', 'IC1:1Y'],
    state: { kp1: [0, 0, 0, 0], kp2: [0, 0, 0, 0], cod: [0, 0], pot: 0 },
  });
  root.HeraExamples = ex;
})(window);
