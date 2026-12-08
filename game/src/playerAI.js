// LAST LIGHT DERBY — brains: teammates, opponents and keepers decide where to go.
// Called every AI.thinkInterval from the world step; it only sets targets,
// the world step does the steering. The human's controlled player is skipped.
import { AI, BALL, PITCH } from './config.js';
import { awayPlayers, goalCenter, homePlayers, releaseBall, shootAtGoal } from './world.js';

export function decideAll(state) {
  const controlled = state.players[state.controlled];
  for (const p of state.players) {
    if (p === controlled) continue;
    if (p.role === 'gk') decideKeeper(state, p);
    else if (p.team === 'home') decideTeammate(state, p);
    else decideOpponent(state, p);
  }
  decideShot(state);
  decideCarrierAction(state);
}

// A home teammate with the ball (not the human's player) must do something
// with it: shoot in range, or slip a pass to the furthest-forward mate.
function decideCarrierAction(state) {
  const ball = state.ball;
  const owner = ball.owner;
  if (!owner || owner.team !== 'home' || owner.role === 'gk') return;
  if (owner === state.players[state.controlled]) return; // the human decides
  const goal = goalCenter(state, 'home');
  const d = Math.hypot(goal.x - owner.x, goal.y - owner.y);
  if (d < 280) {
    shootAtGoal(state, owner, 0.92, goal.x, goal.y + (state.rng() - 0.5) * 80);
    return;
  }
  if (owner.x > PITCH.centerX - 100 && state.rng() < 0.06) {
    const mates = homePlayers(state).filter((p) => p !== owner && p.x > owner.x + 40);
    if (mates.length > 0) {
      const target = mates.sort((a, b) => b.x - a.x)[0];
      releaseBall(state, target, BALL.passSpeed);
      state.events.push({ t: state.clock, phase: state.phase, kind: 'pass:home' });
    }
  }
}

function decideTeammate(state, p) {
  const ball = state.ball;
  const mates = homePlayers(state);
  const hasBall = ball.owner && ball.owner.team === 'home';
  if (hasBall) {
    if (ball.owner === p) {
      // The carrier dribbles at the goal; the shot/pass decision is made by
      // decideCarrierAction once a tick (a carrier that never shoots stalls).
      const goal = goalCenter(state, 'home');
      p.tx = clampX(p.x + (goal.x - p.x) * 0.3);
      p.ty = p.y + (goal.y - p.y) * 0.25;
      return;
    }
    // Off the ball: spread into a triangle around the carrier, one mate
    // always offering a forward lane, one dropping back for the recycle.
    const carrier = ball.owner;
    const idx = mates.filter((m) => m !== carrier).indexOf(p);
    if (idx === 0) {
      p.tx = clampX(carrier.x + 150);
      p.ty = carrier.y < PITCH.centerY ? carrier.y + 130 : carrier.y - 130;
    } else {
      p.tx = clampX(carrier.x - 90);
      p.ty = PITCH.centerY + (p.num === 2 ? -140 : 140);
    }
    return;
  }
  // Chasing: the closest mate presses the ball, the others fall back to
  // goal-side positions so a through ball has to beat them first.
  const closest = nearestTo(state, mates, ball.x, ball.y);
  if (closest === p) {
    p.tx = clampX(ball.x);
    p.ty = clampY(ball.y);
  } else {
    const goal = goalCenter(state, 'away'); // the goal we defend
    p.tx = clampX(goal.x + (ball.x - goal.x) * 0.45);
    p.ty = clampY(PITCH.centerY + (p.num - 2) * 110);
  }
}

function decideOpponent(state, p) {
  const ball = state.ball;
  const foes = awayPlayers(state);
  const hasBall = ball.owner && ball.owner.team === 'away';
  if (hasBall) {
    if (ball.owner === p) {
      // The away carrier drives at our goal; a mate overlaps for the pass.
      const goal = goalCenter(state, 'away');
      p.tx = clampX(p.x + (goal.x - p.x) * 0.3);
      p.ty = p.y + (goal.y - p.y) * 0.2;
      return;
    }
    const carrier = ball.owner;
    const idx = foes.filter((m) => m !== carrier).indexOf(p);
    if (idx === 0) {
      p.tx = clampX(carrier.x - 140);
      p.ty = carrier.y < PITCH.centerY ? carrier.y + 120 : carrier.y - 120;
    } else {
      p.tx = clampX(carrier.x + 90);
      p.ty = PITCH.centerY + (p.num === 2 ? 130 : -130);
    }
    return;
  }
  // Defending: the two nearest press, the third drops to cover.
  const ranked = [...foes].sort(
    (a, b) => dist(a, ball.x, ball.y) - dist(b, ball.x, ball.y),
  );
  const pressers = ranked.slice(0, AI.pressCount);
  if (pressers.includes(p)) {
    p.tx = clampX(ball.x);
    p.ty = clampY(ball.y);
  } else {
    const goal = goalCenter(state, 'home'); // the goal they defend
    p.tx = clampX(goal.x + (ball.x - goal.x) * 0.4);
    p.ty = clampY(PITCH.centerY + (p.num - 2) * 110);
  }
  // Away attackers shoot when they are close and roughly facing our goal.
  if (ball.owner === p) {
    const goal = goalCenter(state, 'away');
    const d = dist(p, goal.x, goal.y);
    if (d < 260 && Math.abs(p.y - PITCH.centerY) < 200) {
      // Handled by the world step's AI shot hook (see decideShot below).
      p.wantShot = true;
    }
  }
}

function decideKeeper(state, p) {
  const ball = state.ball;
  const defended = p.team === 'home'
    ? { x: PITCH.leftGoalX, y: PITCH.centerY }
    : { x: PITCH.rightGoalX, y: PITCH.centerY };
  // Stand on the line between the ball and the centre of the defended goal,
  // a step off the line; rush out only for a slow loose ball — a driven shot
  // at 500+ px/s must beat the rush, or no shot ever scores.
  const d = dist(p, ball.x, ball.y);
  const ballSpeed = Math.hypot(ball.vx, ball.vy);
  if (!ball.owner && d < AI.keeperRushDistance && ball.lastTouch !== p.team && ballSpeed < 350) {
    p.tx = clampX(ball.x);
    p.ty = clampY(ball.y);
    return;
  }
  const t = 0.82; // most of the way from the ball to the goal mouth
  const gy = defended.y + (ball.y - defended.y) * (1 - t);
  // A step in front of the line, sliding along it with the ball.
  p.tx = defended.x === PITCH.leftGoalX
    ? PITCH.leftGoalX + 14
    : PITCH.rightGoalX - 14;
  p.ty = clampY(gy);
}

// The away carrier's shot: called from the world step after AI decides.
export function decideShot(state) {
  for (const p of awayPlayers(state)) {
    if (p.wantShot && state.ball.owner === p) {
      p.wantShot = false;
      const goal = goalCenter(state, 'away');
      shootAtGoal(state, p, 0.9, goal.x, goal.y + (state.rng() - 0.5) * 60);
      return true;
    }
    p.wantShot = false;
  }
  return false;
}

function nearestTo(state, list, x, y) {
  let best = null;
  let bestD = Infinity;
  for (const p of list) {
    const d = dist(p, x, y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}

function dist(p, x, y) {
  return Math.hypot(p.x - x, p.y - y);
}

function clampX(x) {
  return Math.max(PITCH.x + 10, Math.min(PITCH.rightGoalX - 10, x));
}

function clampY(y) {
  return Math.max(PITCH.y + 10, Math.min(PITCH.y + PITCH.height - 10, y));
}
