// Round 4 engine. Layers are [delay, rise, fade, material, Hz, weight, end pitch ratio].
// Placement sits roughly 8 dB below Round 4. Overtime contrasts with the
// selected once-per-second Muted key by grouping pulses within a shorter cycle.
window.cues = [
  {
    id: 'move', group: 'Cards', name: 'Place or move',
    note: 'A quiet landing after Silk accent',
    level: .27, period: 0,
    labels: ['Fine felt', 'Silk settle', 'Soft fingertip'],
    scores: [
      [[0, 81, 139, 'felt', 370], [26, 64, 94, 'paper', 630, .26]],
      [[0, 68, 146, 'silk', 294, .76, .964], [12, 78, 109, 'felt', 319, .43]],
      [[0, 60, 106, 'cork', 283, .69], [18, 64, 127, 'key', 196, .42]],
    ],
  },
  {
    id: 'grace', group: 'Turns & timers', name: 'Grace overtime',
    note: 'Play an option, then loop to hear the rhythm',
    level: .82, period: 850,
    labels: ['Double heartbeat', 'Quickening keys', 'Alternating pulse'],
    scores: [
      [[0, 65, 177, 'key', 165], [0, 69, 138, 'cork', 285, .36],
       [192, 61, 185, 'key', 185, .76], [193, 66, 151, 'felt', 325, .33]],
      [[0, 72, 151, 'key', 247, .67], [279, 68, 157, 'key', 247, .82],
       [493, 67, 184, 'key', 294], [498, 80, 178, 'silk', 147, .48]],
      [[0, 91, 262, 'reed', 220, .82], [5, 102, 248, 'silk', 165, .57],
       [425, 88, 246, 'silk', 262, .92], [426, 93, 231, 'key', 196, .54]],
    ],
  },
]
