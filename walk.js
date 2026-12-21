/* Walking math: steps per minute from treadmill speed, and a plan to reach the daily step goal.
 * Steps per minute = speed (mph) × 63,360 inches per mile ÷ 60 ÷ step length (inches).
 * Step length is the distance from one heel strike to the next (left to right), about 0.41 × height.
 * It is an estimate, so the app lets you calibrate it against a phone or watch.
 */
(() => {
  'use strict';

  const IN_PER_MILE = 63360;
  const MAX_WALK_MPH = 4.5; // above this most people are jogging

  const stepsPerMin = (mph, stepIn) => (mph > 0 && stepIn > 0 ? (mph * IN_PER_MILE) / 60 / stepIn : 0);

  // Step length that makes `steps` in `minutes` at `mph` (used to calibrate against a tracker).
  const stepLengthFrom = (mph, minutes, steps) => (steps > 0 ? (mph * IN_PER_MILE * (minutes / 60)) / steps : 0);

  // Speed needed to take `steps` in `minutes`.
  const mphFor = (steps, minutes, stepIn) => (minutes > 0 ? (steps * stepIn * 60) / (IN_PER_MILE * minutes) : 0);

  /**
   * goal, done: steps. mph: treadmill speed. stepIn: step length in inches. len: minutes per session.
   * Returns how far there is to go and how that splits into sessions.
   */
  function plan({ goal, done, mph, stepIn, len }) {
    const left = Math.max(0, Math.round(goal - done));
    const spm = stepsPerMin(mph, stepIn);
    const perSession = Math.round(spm * len);
    const minutesLeft = spm ? left / spm : 0;
    const sessions = perSession ? Math.ceil(left / perSession) : 0;
    const fullSessions = perSession ? Math.floor(left / perSession) : 0;
    const lastMin = spm ? Math.ceil((left - fullSessions * perSession) / spm) : 0;
    // Same walking time, split into equal sessions.
    const evenMin = sessions ? Math.ceil(minutesLeft / sessions) : 0;
    // Speed needed to finish in 1..4 sessions of `len` minutes.
    const speeds = [];
    for (let n = 1; n <= 4; n++) {
      const v = mphFor(left / n, len, stepIn);
      speeds.push({ sessions: n, mph: Math.round(v * 10) / 10, jog: v > MAX_WALK_MPH });
    }
    return { left, spm, perSession, minutesLeft, sessions, fullSessions, lastMin, evenMin, speeds, reached: left === 0 };
  }

  window.Walk = { stepsPerMin, stepLengthFrom, mphFor, plan, MAX_WALK_MPH };
})();
