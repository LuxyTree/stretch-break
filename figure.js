/* Stick-figure renderer.
 * A pose is a small set of joint angles. Two poses can be blended, which is how the
 * diagrams animate. Everything is drawn as SVG, so there are no image files.
 *
 * Angles are in degrees. dir(0) points down, dir(90) points right, dir(180) points up,
 * dir(-90) points left (SVG y grows downward).
 * Arm and head angles are relative to an upright torso: when the torso leans, they lean with it.
 * In front view, "l" limbs are on the left of the screen and "r" limbs on the right.
 * In side view the figure faces right; "l" limbs are the near side, "r" limbs the far side.
 */
(() => {
  'use strict';

  const LEN = { torso: 48, neck: 8, headR: 11, upper: 27, fore: 25, hand: 7, thigh: 34, shin: 36, shoulder: 15, hip: 8 };

  const FRONT_SEATED = {
    view: 'front', seated: true, px: 100, py: 125, torso: 180, curve: 0, head: 0, hx: 0, hy: 0, shrug: 0, sx: 0, sw: 1,
    lu: -8, lf: -2, lh: 0, ru: 8, rf: 2, rh: 0,
    lt: -6, ls: -2, rt: 6, rs: 2, ltl: 0.45, rtl: 0.45, lul: 1, rul: 1,
    lo: 0.35, ro: 0.35, lth: 0.5, rth: 0.5, face: 0, ex: 0, ey: 0, blink: 0,
  };
  const SIDE_SEATED = {
    ...FRONT_SEATED, view: 'side', px: 88, py: 128,
    lu: 20, lf: 40, lh: 70, ru: 16, rf: 46, rh: 76,
    lt: 90, ls: 0, rt: 90, rs: 0, ltl: 1, rtl: 1,
  };
  const SIDE_STANDING = {
    ...SIDE_SEATED, seated: false, px: 100, py: 95,
    lu: 4, lf: 8, lh: 8, ru: -2, rf: 4, rh: 4,
    lt: 0, ls: 0, rt: 2, rs: -2,
  };
  const FRONT_STANDING = {
    ...FRONT_SEATED, seated: false, py: 95, lt: -4, ls: -2, rt: 4, rs: 2, ltl: 1, rtl: 1,
  };
  const BASES = { front: FRONT_SEATED, side: SIDE_SEATED, sideStand: SIDE_STANDING, frontStand: FRONT_STANDING };

  const rad = (d) => (d * Math.PI) / 180;
  const dir = (d, len) => [Math.sin(rad(d)) * len, Math.cos(rad(d)) * len];
  const add = (p, v) => [p[0] + v[0], p[1] + v[1]];
  const f = (n) => Math.round(n * 10) / 10;

  // Expand a pose definition ({ base: 'side', ...overrides }) into a full pose.
  function resolve(def) {
    const base = BASES[def.base || 'front'];
    const pose = { ...base, ...def };
    delete pose.base;
    return pose;
  }

  // Left/right swap for doing the other side of a front-view stretch.
  function mirror(p) {
    if (p.view !== 'front') return { ...p };
    const m = { ...p };
    const pairs = [['lu', 'ru'], ['lf', 'rf'], ['lh', 'rh'], ['lt', 'rt'], ['ls', 'rs'], ['ltl', 'rtl'], ['lul', 'rul'], ['lo', 'ro'], ['lth', 'rth']];
    const angle = new Set(['lu', 'ru', 'lf', 'rf', 'lh', 'rh', 'lt', 'rt', 'ls', 'rs']);
    for (const [a, b] of pairs) {
      m[a] = angle.has(a) ? -p[b] : p[b];
      m[b] = angle.has(b) ? -p[a] : p[a];
    }
    m.torso = 360 - p.torso;
    m.head = -p.head; m.hx = -p.hx; m.face = -p.face; m.ex = -p.ex; m.curve = -p.curve;
    m.px = 200 - p.px;
    return m;
  }

  function blend(a, b, t) {
    const out = { ...a };
    for (const k in b) if (typeof b[k] === 'number' && typeof a[k] === 'number') out[k] = a[k] + (b[k] - a[k]) * t;
    return out;
  }

  function line(a, b, cls, w) {
    return `<line x1="${f(a[0])}" y1="${f(a[1])}" x2="${f(b[0])}" y2="${f(b[1])}" class="${cls}"${w ? ` stroke-width="${w}"` : ''}/>`;
  }

  // Arm from shoulder S. Returns SVG for upper arm, forearm and hand with fingers.
  function arm(S, u, fo, h, open, thumb, cls, thumbSide, ul) {
    const E = add(S, dir(u, LEN.upper * ul));
    const W = add(E, dir(fo, LEN.fore));
    const P = add(W, dir(h, LEN.hand));
    let s = line(S, E, cls) + line(E, W, cls) + line(W, P, cls, 4.5);
    const fl = 1.5 + 6.5 * open;
    for (const k of [-1.5, -0.5, 0.5, 1.5]) {
      const a = h + k * (3 + 12 * open);
      s += line(P, add(P, dir(a, fl)), cls + ' finger', 2.2);
    }
    // Thumb: tucked across the palm at 0, stretched wide at 1.
    const T0 = add(W, dir(h, LEN.hand * 0.4));
    const ta = h + thumbSide * (10 + 70 * thumb);
    s += line(T0, add(T0, dir(ta, 2.5 + 4.5 * thumb)), cls + ' finger', 2.2);
    return s;
  }

  function leg(H, t, sh, tl, cls, side) {
    const K = add(H, dir(t, LEN.thigh * tl));
    const A = add(K, dir(sh, LEN.shin));
    const toe = side ? add(A, [8, 0]) : add(A, [0, 2]);
    return line(H, K, cls) + line(K, A, cls) + line(A, toe, cls, 4.5);
  }

  function chair(p) {
    if (!p.seated) return '';
    if (p.view === 'side') {
      const y = p.py + 3, x = p.px;
      return `<g class="prop">${line([x - 20, y], [x + 24, y])}${line([x - 18, y], [x - 23, y - 48])}` +
        `${line([x - 16, y], [x - 16, 166])}${line([x + 22, y], [x + 22, 166])}</g>`;
    }
    const y = p.py + 3;
    return `<g class="prop">${line([70, y], [130, y])}${line([73, y], [73, 178])}${line([127, y], [127, 178])}</g>`;
  }

  // Build the SVG markup for one pose.
  function render(p) {
    const side = p.view === 'side';
    const lean = p.torso - 180;
    const pelvis = [p.px, p.py];
    const neck = add(pelvis, dir(p.torso, LEN.torso));
    // Spine: a curve lets us show rounding (slouch, cat) and arching (cow).
    const mid = add([(pelvis[0] + neck[0]) / 2, (pelvis[1] + neck[1]) / 2], dir(p.torso - 90, p.curve));
    const spine = `<path d="M${f(pelvis[0])} ${f(pelvis[1])} Q${f(mid[0])} ${f(mid[1])} ${f(neck[0])} ${f(neck[1])}" class="limb near" fill="none"/>`;

    const headC = add(add(neck, dir(p.torso + p.head, LEN.neck + LEN.headR)), [p.hx, p.hy]);
    const sw = side ? 0 : LEN.shoulder * p.sw;
    const sBase = add(neck, [p.sx, -p.shrug]);
    // Shoulders sit on the line through the neck, perpendicular to the torso.
    const sl = side ? sBase : add(sBase, [-Math.cos(rad(lean)) * sw, Math.sin(rad(lean)) * sw]);
    const sr = side ? sBase : add(sBase, [Math.cos(rad(lean)) * sw, -Math.sin(rad(lean)) * sw]);
    const hw = side ? 0 : LEN.hip;
    const hl = add(pelvis, [-hw, 0]), hr = add(pelvis, [hw, 0]);

    const near = 'limb near', far = side ? 'limb far' : 'limb near';
    let s = chair(p);
    s += `<line x1="20" y1="${side || !p.seated ? 167 : 179}" x2="180" y2="${side || !p.seated ? 167 : 179}" class="floor"/>`;
    // Far side first so the near side draws on top.
    s += leg(hr, p.rt, p.rs, p.rtl, far, side);
    s += arm(sr, p.ru + lean, p.rf + lean, p.rh + lean, p.ro, p.rth, far, side ? -1 : 1, p.rul);
    if (!side) s += line(sl, sr, near);
    s += spine;
    s += leg(hl, p.lt, p.ls, p.ltl, near, side);
    s += line(neck, headC, near);
    s += `<circle cx="${f(headC[0])}" cy="${f(headC[1])}" r="${LEN.headR}" class="head"/>`;
    s += face(p, headC, side);
    s += arm(sl, p.lu + lean, p.lf + lean, p.lh + lean, p.lo, p.lth, near, -1, p.lul);
    return s;
  }

  function face(p, c, side) {
    const tilt = p.torso - 180 + p.head;
    const rot = (v) => { const a = rad(-tilt); return [v[0] * Math.cos(a) - v[1] * Math.sin(a), v[0] * Math.sin(a) + v[1] * Math.cos(a)]; };
    if (side) {
      const e = add(c, rot([5, -2]));
      const n = add(c, rot([10.5, 1]));
      return `<circle cx="${f(e[0])}" cy="${f(e[1])}" r="1.6" class="side-eye"/>` + line(add(c, rot([10.6, -1])), n, 'nose', 1.6);
    }
    let s = '';
    for (const k of [-1, 1]) {
      const e = add(c, rot([k * 4.3 + p.face * 4, -1.5]));
      if (p.blink > 0.5) {
        s += line(add(e, rot([-1.8, 0])), add(e, rot([1.8, 0])), 'nose', 1.2);
      } else {
        s += `<circle cx="${f(e[0])}" cy="${f(e[1])}" r="2.3" class="eye"/>`;
        const pu = add(e, rot([p.ex * 1.1, p.ey * 1.1]));
        s += `<circle cx="${f(pu[0])}" cy="${f(pu[1])}" r="1.05" class="eye-dot"/>`;
      }
    }
    if (Math.abs(p.face) > 0.05) {
      const n0 = add(c, rot([p.face * 6.5, 0])), n1 = add(c, rot([p.face * 9, 3]));
      s += line(n0, n1, 'nose', 1.4);
    }
    return s;
  }

  window.Figure = { resolve, mirror, blend, render };
})();
