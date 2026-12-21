/* Stretch library and routines.
 * type "hold": ease from `rest` into `pose`, hold for `seconds` (each side if `sides`).
 * type "reps": loop through `frames`, one every `beat` seconds, for `seconds` in total.
 * `zoom` crops the diagram: "upper" (head, shoulders and hands) or "head".
 */
(() => {
  'use strict';

  const AREAS = {
    hands: 'Hands & wrists',
    neck: 'Head & neck',
    shoulders: 'Shoulders',
    back: 'Back & hips',
    posture: 'Posture',
    eyes: 'Eyes',
    legs: 'Legs & feet',
  };

  const REST_FRONT = { base: 'front' };
  const REST_SIDE = { base: 'side' };
  const HANDS_UP = { base: 'front', lu: -20, lf: -170, lh: -175, ru: 20, rf: 170, rh: 175 };

  const STRETCHES = [
    // ---------- Hands & wrists ----------
    {
      id: 'wrist-flexor', name: 'Wrist flexor stretch', area: 'hands', type: 'hold', seconds: 15, sides: true,
      cues: ['Straighten one arm in front of you, palm facing away, fingers pointing up.',
        'With the other hand, gently pull the fingers back toward you.',
        'Feel it along the inside of your forearm. Keep the elbow straight and shoulders relaxed.'],
      rest: REST_SIDE,
      pose: { base: 'side', ru: 90, rf: 90, rh: 180, ro: 0.6, lu: 60, lf: 110, lh: 150, lo: 0.7 },
    },
    {
      id: 'wrist-extensor', name: 'Wrist extensor stretch', area: 'hands', type: 'hold', seconds: 15, sides: true,
      cues: ['Straighten one arm in front of you and let the hand drop, fingers pointing down.',
        'With the other hand, gently press the back of the hand toward you.',
        'Feel it along the top of your forearm, the muscles that work hardest on a mouse.'],
      rest: REST_SIDE,
      pose: { base: 'side', ru: 90, rf: 90, rh: 0, ro: 0.4, lu: 55, lf: 100, lh: 40, lo: 0.6 },
    },
    {
      id: 'finger-fan', name: 'Fist to fan', area: 'hands', type: 'reps', seconds: 20, beat: 1.1, zoom: 'hands',
      cues: ['Hold both hands up in front of you.',
        'Make a soft fist, then spread your fingers as wide as they go.',
        'Keep switching at a steady pace.'],
      frames: [{ ...HANDS_UP, lo: 0, ro: 0, lth: 0, rth: 0 }, { ...HANDS_UP, lo: 1, ro: 1, lth: 1, rth: 1 }],
    },
    {
      id: 'prayer', name: 'Prayer stretch', area: 'hands', type: 'hold', seconds: 20, zoom: 'hands',
      cues: ['Press your palms together in front of your chest, fingers pointing up.',
        'Slowly lower your hands toward your waist while keeping the palms together.',
        'Stop when you feel a stretch in the wrists and forearms.'],
      rest: { base: 'front', lu: -25, lf: 114, lh: 172, ru: 25, rf: -114, rh: -172, lo: 0.4, ro: 0.4, lth: 0.2, rth: 0.2 },
      pose: { base: 'front', lu: -35, lf: 82, lh: 175, ru: 35, rf: -82, rh: -175, lo: 0.4, ro: 0.4, lth: 0.2, rth: 0.2 },
    },
    {
      id: 'wrist-circles', name: 'Wrist circles', area: 'hands', type: 'reps', seconds: 20, beat: 0.6, zoom: 'hands',
      cues: ['Hold both hands up with loose fingers.',
        'Slowly circle your wrists, 5 times one way, then 5 times the other way.',
        'Keep the movement smooth and easy.'],
      frames: [
        { ...HANDS_UP, lh: -140, rh: 140 }, { ...HANDS_UP, lh: -180, rh: 180 },
        { ...HANDS_UP, lh: -220, rh: 220 }, { ...HANDS_UP, lh: -180, rh: 180 },
      ],
    },
    {
      id: 'thumb-flex', name: 'Thumb reach', area: 'hands', type: 'reps', seconds: 20, beat: 1.2, zoom: 'hands',
      cues: ['Hold your hands up, fingers relaxed.',
        'Touch each thumb to the base of your little finger, then stretch it out wide.',
        'Great after a long session on a controller.'],
      frames: [{ ...HANDS_UP, lth: 0, rth: 0, lo: 0.6, ro: 0.6 }, { ...HANDS_UP, lth: 1, rth: 1, lo: 0.8, ro: 0.8 }],
    },
    {
      id: 'shake-out', name: 'Shake out your hands', area: 'hands', type: 'reps', seconds: 10, beat: 0.16,
      cues: ['Let your arms hang by your sides.', 'Shake your hands loosely, like you are flicking off water.'],
      frames: [
        { base: 'front', lu: -10, lf: -4, lh: -22, ru: 10, rf: 4, rh: 22, lo: 0.8, ro: 0.8 },
        { base: 'front', lu: -10, lf: -10, lh: 14, ru: 10, rf: 10, rh: -14, lo: 0.8, ro: 0.8 },
      ],
    },

    // ---------- Head & neck ----------
    {
      id: 'chin-tuck', name: 'Chin tucks', area: 'neck', type: 'reps', seconds: 20, beat: 2,
      cues: ['Sit tall and look straight ahead.',
        'Glide your chin straight back, making a gentle double chin. Do not tip your head down.',
        'Hold for a second, then relax. This undoes "gamer neck".'],
      frames: [{ base: 'side', hx: 5 }, { base: 'side', hx: -4 }],
    },
    {
      id: 'neck-tilt', name: 'Side neck stretch', area: 'neck', type: 'hold', seconds: 20, sides: true,
      cues: ['Sit tall and let your shoulders drop.',
        'Slowly tip one ear toward your shoulder. Do not lift the shoulder to meet it.',
        'Breathe and let the opposite side of your neck lengthen.'],
      rest: REST_FRONT,
      pose: { base: 'front', head: 40, hx: -2 },
    },
    {
      id: 'neck-rotation', name: 'Neck turns', area: 'neck', type: 'hold', seconds: 15, sides: true, zoom: 'upper',
      cues: ['Sit tall with your chin level.', 'Slowly turn your head to look over one shoulder.', 'Go only as far as is comfortable.'],
      rest: REST_FRONT,
      pose: { base: 'front', face: -0.9, ex: -1 },
    },
    {
      id: 'levator', name: 'Look to your armpit', area: 'neck', type: 'hold', seconds: 20, sides: true, zoom: 'upper',
      cues: ['Turn your head about halfway to one side.', 'Tip your nose down toward that armpit.',
        'You will feel it at the back and side of the neck, where tension from hunching builds up.'],
      rest: REST_FRONT,
      pose: { base: 'front', head: 28, face: -0.55, ey: 1, hy: 2 },
    },

    // ---------- Shoulders ----------
    {
      id: 'shoulder-rolls', name: 'Shoulder rolls', area: 'shoulders', type: 'reps', seconds: 20, beat: 0.7,
      cues: ['Let your arms hang.', 'Lift your shoulders up to your ears, roll them back, then let them drop down.',
        'Make big slow circles.'],
      frames: [
        { base: 'side', lu: 2, lf: 4, lh: 4, ru: 0, rf: 2, rh: 2, shrug: 0, sx: 2 },
        { base: 'side', lu: 2, lf: 4, lh: 4, ru: 0, rf: 2, rh: 2, shrug: 7, sx: 0 },
        { base: 'side', lu: 2, lf: 4, lh: 4, ru: 0, rf: 2, rh: 2, shrug: 4, sx: -4 },
        { base: 'side', lu: 2, lf: 4, lh: 4, ru: 0, rf: 2, rh: 2, shrug: -1, sx: -2 },
      ],
    },
    {
      id: 'chest-opener', name: 'Chest opener', area: 'shoulders', type: 'hold', seconds: 20,
      cues: ['Scoot to the front of your seat.', 'Clasp your hands behind your back and straighten your arms.',
        'Squeeze your shoulder blades together and lift your chest. This undoes the hunch from leaning toward the screen.'],
      rest: REST_SIDE,
      pose: { base: 'side', torso: 184, curve: -3, lu: -38, lf: -38, lh: -38, ru: -34, rf: -36, rh: -36, head: 6 },
    },
    {
      id: 'cross-body', name: 'Cross-body shoulder stretch', area: 'shoulders', type: 'hold', seconds: 20, sides: true, zoom: 'upper',
      cues: ['Bring one arm straight across your chest.', 'Use the other hand to gently hug it closer at the elbow.',
        'Keep the shoulder down, away from your ear.'],
      rest: REST_FRONT,
      pose: { base: 'front', lu: 84, lf: 96, lh: 94, lo: 0.7, ru: 24, rf: -140, rh: -150 },
    },
    {
      id: 'overhead-reach', name: 'Overhead side reach', area: 'shoulders', type: 'hold', seconds: 15, sides: true,
      cues: ['Reach both arms overhead and link your fingers.', 'Lean gently to one side, keeping both hips on the seat.',
        'Breathe into the side of your ribs.'],
      rest: REST_FRONT,
      pose: { base: 'front', torso: 166, lu: -170, lf: 139, lh: 150, ru: 170, rf: -139, rh: -150, lo: 0.5, ro: 0.5 },
    },

    // ---------- Back & hips ----------
    {
      id: 'upper-back', name: 'Upper back stretch', area: 'back', type: 'hold', seconds: 20,
      cues: ['Link your fingers and push your hands straight out in front of you.',
        'Round your upper back and let your head drop between your arms.',
        'Feel the space open up between your shoulder blades.'],
      rest: REST_SIDE,
      pose: { base: 'side', torso: 168, curve: 7, head: -28, lu: 96, lf: 96, lh: 96, ru: 94, rf: 94, rh: 94 },
    },
    {
      id: 'seated-twist', name: 'Seated twist', area: 'back', type: 'hold', seconds: 20, sides: true,
      cues: ['Sit tall with both feet flat.', 'Turn your chest to one side, using the opposite hand on your knee for a gentle assist.',
        'Lift up through the top of your head as you breathe.'],
      rest: REST_FRONT,
      pose: { base: 'front', sw: 0.45, face: 0.85, ex: 1, lu: 12, lf: 18, lh: 22, ru: 50, rf: 25, rh: 15 },
    },
    {
      id: 'cat-cow', name: 'Seated cat-cow', area: 'back', type: 'reps', seconds: 24, beat: 2.4,
      cues: ['Hands on your thighs.', 'Breathe in: lift your chest and look slightly up, arching your back.',
        'Breathe out: round your back and drop your chin toward your chest.'],
      frames: [{ base: 'side', torso: 178, curve: -9, head: 18, hx: -1 }, { base: 'side', torso: 170, curve: 12, head: -30, hx: 2 }],
    },
    {
      id: 'figure-four', name: 'Seated hip stretch', area: 'back', type: 'hold', seconds: 20, sides: true,
      cues: ['Cross one ankle over the opposite knee.', 'Sit tall, then lean forward slightly until you feel it in the outer hip.',
        'Great after hours on the couch with a controller.'],
      rest: REST_FRONT,
      pose: { base: 'front', lt: -75, ls: 90, ltl: 0.6, torso: 180, hy: 2, ey: 0.6, lu: 4, lf: 30, lh: 50 },
    },
    {
      id: 'hamstring', name: 'Seated hamstring stretch', area: 'back', type: 'hold', seconds: 20, sides: true,
      cues: ['Scoot to the edge of your seat.', 'Straighten one leg out in front, heel on the floor, toes up.',
        'Keep your back flat and hinge forward from your hips.'],
      rest: REST_SIDE,
      pose: { base: 'side', lt: 57, ls: 57, torso: 160, lu: 72, lf: 84, lh: 90, ru: 70, rf: 82, rh: 90 },
    },
    {
      id: 'stand-back', name: 'Standing back bend', area: 'back', type: 'hold', seconds: 15,
      cues: ['Stand up and put your hands on your lower back.', 'Gently lean backward, pushing your hips forward.',
        'Look up slightly. Small movement is plenty.'],
      rest: { base: 'sideStand', lu: -30, lf: 23, lh: 10, ru: -26, rf: 25, rh: 10 },
      pose: { base: 'sideStand', torso: 196, curve: -4, head: 8, lu: -30, lf: 23, lh: 10, ru: -26, rf: 25, rh: 10 },
    },

    // ---------- Posture ----------
    {
      id: 'posture-reset', name: 'Posture reset', area: 'posture', type: 'hold', seconds: 20,
      cues: ['Slide your hips all the way back in the chair.', 'Feet flat, shoulders down and back, chin tucked a little.',
        'Screen at eye level, elbows close to your sides. Hold that tall position.'],
      rest: { base: 'side', torso: 188, curve: 9, hx: 8, sx: 3, shrug: 2, head: -6 },
      pose: { base: 'side', torso: 180, curve: 0, hx: -1 },
    },

    // ---------- Eyes ----------
    {
      id: 'eye-20', name: '20-20-20 eye break', area: 'eyes', type: 'reps', seconds: 20, beat: 4, zoom: 'head',
      cues: ['Look at something at least 20 feet (6 m) away.', 'Keep looking for 20 seconds and blink normally.',
        'This relaxes the focusing muscles that lock up when you stare at a screen.'],
      frames: [{ base: 'front', blink: 0 }, { base: 'front', blink: 0 }, { base: 'front', blink: 0 }, { base: 'front', blink: 1 }],
    },
    {
      id: 'eye-moves', name: 'Eye movements', area: 'eyes', type: 'reps', seconds: 20, beat: 1.2, zoom: 'head',
      cues: ['Keep your head still.', 'Look up, right, down and left, slowly, like tracing a big circle.', 'Then switch direction.'],
      frames: [{ base: 'front', ey: -1 }, { base: 'front', ex: 1 }, { base: 'front', ey: 1 }, { base: 'front', ex: -1 }],
    },
    {
      id: 'palming', name: 'Palming', area: 'eyes', type: 'hold', seconds: 30, zoom: 'upper',
      cues: ['Rub your palms together to warm them.', 'Close your eyes and cup your palms over them without pressing.',
        'Breathe slowly and enjoy the dark.'],
      rest: REST_FRONT,
      pose: { base: 'front', lu: 30, lul: 0.5, lf: 174, lh: 176, ru: -30, rul: 0.5, rf: -174, rh: -176, lo: 0.5, ro: 0.5, blink: 1 },
    },

    // ---------- Legs & feet (walk warm-ups and cool-downs) ----------
    {
      id: 'march', name: 'March in place', area: 'legs', type: 'reps', seconds: 20, beat: 0.7,
      cues: ['Stand tall next to the treadmill.', 'Lift one knee to about hip height, then the other, swinging your arms.',
        'Easy pace. This wakes up your hips before you walk.'],
      frames: [
        { base: 'sideStand', lt: 75, ls: 5, rt: 0, rs: 0, lu: -25, lf: -10, ru: 30, rf: 60 },
        { base: 'sideStand', lt: 0, ls: 0, rt: 75, rs: 5, lu: 30, lf: 60, ru: -25, rf: -10 },
      ],
    },
    {
      id: 'leg-swings', name: 'Leg swings', area: 'legs', type: 'reps', seconds: 20, beat: 0.9, sides: true,
      cues: ['Hold the treadmill rail or a wall with one hand.', 'Swing the outside leg forward and back like a pendulum.',
        'Let it get a little higher each swing. No forcing.'],
      frames: [
        { base: 'sideStand', lt: 40, ls: 30, lu: 70, lf: 80, lh: 85, ru: -10, rf: 0 },
        { base: 'sideStand', lt: -30, ls: -35, lu: 70, lf: 80, lh: 85, ru: -10, rf: 0 },
      ],
    },
    {
      id: 'heel-raises', name: 'Heel raises', area: 'legs', type: 'reps', seconds: 20, beat: 1.4,
      cues: ['Stand with your feet hip-width apart, a hand on the rail for balance.', 'Rise up onto your toes, pause, then lower slowly.',
        'Gets your calves and ankles ready for walking.'],
      frames: [
        { base: 'sideStand', lu: 60, lf: 80, lh: 85 },
        { base: 'sideStand', py: 88, lu: 66, lf: 86, lh: 90 },
      ],
    },
    {
      id: 'calf-wall', name: 'Standing calf stretch', area: 'legs', type: 'hold', seconds: 20, sides: true,
      cues: ['Face a wall or the treadmill console and put your hands on it.', 'Step one foot back, heel down, back leg straight.',
        'Lean forward until you feel the stretch in the back calf.'],
      rest: { base: 'sideStand', lu: 60, lf: 80, lh: 85, ru: 58, rf: 78, rh: 85 },
      pose: { base: 'sideStand', py: 100, torso: 168, lt: 28, ls: 0, rt: -35, rs: -35, lu: 78, lf: 78, lh: 80, ru: 76, rf: 76, rh: 80 },
    },
    {
      id: 'quad-stand', name: 'Standing quad stretch', area: 'legs', type: 'hold', seconds: 20, sides: true,
      cues: ['Hold the rail or a wall with one hand.', 'Bend the other knee and hold that ankle behind you.',
        'Knees side by side, hips pushed slightly forward. Feel it down the front of the thigh.'],
      rest: { base: 'sideStand' },
      pose: { base: 'sideStand', lt: -12, ls: -150, lu: -26, lf: -28, lh: -30, ru: 70, rf: 80, rh: 85 },
    },
    {
      id: 'hip-flexor', name: 'Standing hip flexor stretch', area: 'legs', type: 'hold', seconds: 20, sides: true,
      cues: ['Take a long step forward into a small lunge, back heel lifted.', 'Tuck your tailbone under and squeeze the back glute.',
        'Feel the stretch at the front of the back hip. Great after hours in a chair.'],
      rest: { base: 'sideStand', lu: -30, lf: 23, lh: 10, ru: -26, rf: 25, rh: 10 },
      pose: { base: 'sideStand', py: 110, lt: 50, ls: 0, rt: -40, rs: -55, lu: -30, lf: 23, lh: 10, ru: -26, rf: 25, rh: 10 },
    },
  ];

  // Walking pose for the treadmill screen and walk reminders (not a stretch, so not in the library).
  const WALK = {
    id: 'walk', name: 'Walk', area: 'legs', type: 'reps', seconds: 60, beat: 0.55,
    frames: [
      { base: 'sideStand', py: 97, lt: 22, ls: 6, rt: -22, rs: -32, lu: -22, lf: -8, lh: -8, ru: 24, rf: 50, rh: 50 },
      { base: 'sideStand', py: 97, lt: -22, ls: -32, rt: 22, rs: 6, lu: 24, lf: 50, lh: 50, ru: -22, rf: -8, rh: -8 },
    ],
  };

  const SETUPS = {
    pc: {
      name: 'PC gaming', blurb: 'Mouse and keyboard: wrists, fingers, neck and that forward lean.',
      order: ['wrist-flexor', 'neck-tilt', 'chest-opener', 'wrist-extensor', 'chin-tuck', 'finger-fan', 'shoulder-rolls', 'prayer',
        'eye-20', 'posture-reset', 'overhead-reach', 'seated-twist', 'wrist-circles', 'cross-body', 'shake-out', 'levator', 'palming'],
    },
    console: {
      name: 'Console gaming', blurb: 'Controller and couch: thumbs, wrists, rounded back and hips.',
      order: ['thumb-flex', 'chin-tuck', 'upper-back', 'finger-fan', 'seated-twist', 'wrist-circles', 'chest-opener', 'figure-four',
        'stand-back', 'eye-20', 'neck-tilt', 'prayer', 'cat-cow', 'posture-reset', 'hip-flexor', 'levator', 'hamstring', 'shake-out'],
    },
    desk: {
      name: 'Desk work', blurb: 'Long sitting sessions: neck, shoulders, back and eyes.',
      order: ['chin-tuck', 'shoulder-rolls', 'chest-opener', 'neck-tilt', 'seated-twist', 'wrist-flexor', 'cat-cow', 'levator', 'eye-20',
        'hamstring', 'overhead-reach', 'posture-reset', 'hip-flexor', 'neck-rotation', 'figure-four', 'palming', 'stand-back', 'cross-body', 'quad-stand', 'wrist-extensor', 'eye-moves'],
    },
  };

  // Stretches that go before and after a walk. Lengths match the break-length setting.
  const WALK_ROUTINES = {
    warmup: ['march', 'leg-swings', 'heel-raises'],
    cooldown: { quick: ['calf-wall', 'quad-stand'], standard: ['calf-wall', 'quad-stand', 'hip-flexor'],
      long: ['calf-wall', 'quad-stand', 'hip-flexor', 'stand-back', 'hamstring'] },
  };

  const byId = Object.fromEntries(STRETCHES.map((s) => [s.id, s]));
  const duration = (s) => s.seconds * (s.sides ? 2 : 1);

  window.Library = { AREAS, STRETCHES, SETUPS, WALK, WALK_ROUTINES, byId, duration };
})();
