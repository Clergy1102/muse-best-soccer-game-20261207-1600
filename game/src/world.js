// LAST LIGHT DERBY — world: match state, physics and rules. No drawing here.
// The phase machine has one rule that matters: kickoff never changes the phase.
// A goal in the second half kicks off again in the second half, never in the first.
import { AI, BALL, CANVAS, MATCH, PITCH, PLAYER, TEAMS, mulberry32 } from './config.js';

export function createMatch(seed = 20261208) {
  const rng = mulberry32(seed);
  const state = {
    seed,
    rng,
    phase: 'title', // title | first | halftime | second | fulltime
    sub: 'play', // play | celebration | restart
    clock: 0,
    score: { home: 0, away: 0 },
    players: [],
    ball: { x: PITCH.centerX, y: PITCH.centerY, vx: 0, vy: 0, owner: null, lastTouch: 'home', looseTime: 0, pickupImmune: 0 },
    controlled: 1, // index into players: a home outfield player
    subTimer: 0,
    banner: null, // { text, sub, t } — drawn while t > 0, never blocks play
    restart: null, // { kind, team, x, y, taker }
    aiTimer: 0,
    goalFlash: 0, // seconds of warm light left at the goal that was just scored in
    events: [],
  };
  state.players = makeTeams();
  return state;
}

function makeTeams() {
  const players = [];
  // Home (coral) attacks right; away (sky) attacks left. 4v4: keeper + 3 outfield.
  const spots = [
    { role: 'gk', hx: 0.06, ax: 0.94, y: 0.5 },
    { role: 'field', hx: 0.3, ax: 0.7, y: 0.3 },
    { role: 'field', hx: 0.38, ax: 0.62, y: 0.62 },
    { role: 'field', hx: 0.3, ax: 0.7, y: 0.5 },
  ];
  for (const team of ['home', 'away']) {
    spots.forEach((spot, i) => {
      const fx = team === 'home' ? spot.hx : spot.ax;
      players.push({
        team,
        role: spot.role,
        num: i + 1,
        x: PITCH.x + PITCH.width * fx,
        y: PITCH.y + PITCH.height * spot.y,
        vx: 0,
        vy: 0,
        tx: 0,
        ty: 0,
        face: team === 'home' ? 0 : Math.PI, // radians, toward the goal they attack
        pressTime: 0,
        speed: spot.role === 'gk' ? PLAYER.keeperSpeed : PLAYER.speed,
        radius: spot.role === 'gk' ? PLAYER.keeperRadius : PLAYER.radius,
      });
    });
  }
  return players;
}

export function homePlayers(state) {
  return state.players.filter((p) => p.team === 'home');
}

export function awayPlayers(state) {
  return state.players.filter((p) => p.team === 'away');
}

export function goalCenter(state, team) {
  // The goal the given team attacks.
  const attacks = TEAMS[team].attacks;
  return {
    x: attacks > 0 ? PITCH.rightGoalX : PITCH.leftGoalX,
    y: PITCH.centerY,
  };
}

export function startMatch(state) {
  state.score = { home: 0, away: 0 };
  state.phase = 'first';
  state.clock = 0;
  resetKickoff(state, 'home');
  showBanner(state, 'KICK OFF', 'LAST LIGHT FC  ·  first half');
}

export function resetKickoff(state, kickingTeam) {
  // Positions back to the formation; the ball at the centre for kickingTeam.
  // NOTE: this deliberately does not touch state.phase (see header comment).
  const spots = makeTeams();
  state.players.forEach((p, i) => {
    p.x = spots[i].x;
    p.y = spots[i].y;
    p.vx = 0;
    p.vy = 0;
    p.tx = p.x;
    p.ty = p.y;
    p.pressTime = 0;
  });
  // The taker stands beside the ball at the centre spot, not in formation:
  // the formation's centre forward starts 192 px from the ball otherwise.
  const taker = state.players.find(
    (p) => p.team === kickingTeam && p.role === 'field' && Math.abs(p.y - PITCH.centerY) < 1,
  ) ?? null;
  if (taker) {
    taker.x = PITCH.centerX - 24;
    taker.y = PITCH.centerY;
    taker.tx = taker.x;
    taker.ty = taker.y;
    taker.face = kickingTeam === 'home' ? 0 : Math.PI;
  }
  state.ball.x = PITCH.centerX;
  state.ball.y = PITCH.centerY;
  state.ball.vx = 0;
  state.ball.vy = 0;
  state.ball.lastTouch = kickingTeam;
  state.ball.owner = taker;
  state.ball.looseTime = 0;
  state.sub = 'play';
  state.subTimer = 0;
  state.restart = null;
  state.controlled = indexOfNearestOutfield(state, 'home');
}

export function indexOfNearestOutfield(state, team) {
  let best = -1;
  let bestD = Infinity;
  state.players.forEach((p, i) => {
    if (p.team !== team || p.role !== 'field') return;
    const d = Math.hypot(p.x - state.ball.x, p.y - state.ball.y);
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  });
  return best === -1 ? 0 : best;
}

export function showBanner(state, text, sub = '') {
  state.banner = { text, sub, t: 1.6 };
}

function log(state, kind) {
  state.events.push({ t: state.clock, phase: state.phase, kind });
}

// ---- passing and shooting (called from the input step) ----

export function tryPass(state, clickX, clickY) {
  const ball = state.ball;
  if (!ball.owner || ball.owner.team !== 'home') return false;
  const passer = ball.owner;
  const mates = homePlayers(state).filter((p) => p !== passer);
  if (mates.length === 0) return false;
  // Best mate in the click direction: smallest angle, weighted by distance
  // and open space ahead; a mate standing free inside the box wins ties.
  const dx = clickX - passer.x;
  const dy = clickY - passer.y;
  const clickLen = Math.hypot(dx, dy) || 1;
  let best = null;
  let bestScore = Infinity;
  for (const mate of mates) {
    const mx = mate.x - passer.x;
    const my = mate.y - passer.y;
    const len = Math.hypot(mx, my) || 1;
    const cos = (dx * mx + dy * my) / (clickLen * len);
    const angle = Math.acos(Math.max(-1, Math.min(1, cos)));
    const inBox = mate.x > PITCH.rightGoalX - 220;
    const score = angle * 2 + len / 600 - (inBox ? 0.35 : 0);
    if (score < bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  releaseBall(state, best, BALL.passSpeed);
  log(state, 'pass');
  return true;
}

export function tryShoot(state, mouseX, mouseY, power) {
  const ball = state.ball;
  if (!ball.owner || ball.owner.team !== 'home') return false;
  const shooter = ball.owner;
  const goal = goalCenter(state, 'home');
  // Aim: mostly where the mouse points, pulled a little toward goal centre.
  const mx = mouseX - shooter.x;
  const my = mouseY - shooter.y;
  const mLen = Math.hypot(mx, my) || 1;
  const gx = goal.x - shooter.x;
  const gy = goal.y - shooter.y;
  const gLen = Math.hypot(gx, gy) || 1;
  let ax = (mx / mLen) * 0.7 + (gx / gLen) * 0.3;
  let ay = (my / mLen) * 0.7 + (gy / gLen) * 0.3;
  const aLen = Math.hypot(ax, ay) || 1;
  ax /= aLen;
  ay /= aLen;
  return shootAtGoal(state, shooter, power, shooter.x + ax * 100, shooter.y + ay * 100);
}

// A shot at an aim point: shared by the human (tryShoot) and the AI.
export function shootAtGoal(state, shooter, power, aimX, aimY) {
  const ball = state.ball;
  if (ball.owner !== shooter) return false;
  const goal = goalCenter(state, shooter.team);
  const dist = Math.hypot(goal.x - shooter.x, goal.y - shooter.y);
  const falloff = dist > BALL.shootFarDistance
    ? Math.max(BALL.shootFarFalloff, 1 - (dist - BALL.shootFarDistance) / 900)
    : 1;
  const speed = BALL.shootBase * power * falloff;
  const dx = aimX - shooter.x;
  const dy = aimY - shooter.y;
  const len = Math.hypot(dx, dy) || 1;
  ball.owner = null;
  ball.vx = (dx / len) * speed;
  ball.vy = (dy / len) * speed;
  ball.lastTouch = shooter.team;
  ball.looseTime = 0;
  ball.pickupImmune = 0.35; // a struck ball must travel: nobody traps it at the shooter's feet
  ball.passerCooldown = 0.25;
  ball.passer = shooter;
  log(state, 'shoot:' + shooter.team);
  return true;
}

export function releaseBall(state, target, speed) {
  const ball = state.ball;
  const from = ball.owner;
  // Lead the target a little along its current motion.
  const tx = target.x + target.vx * 0.15;
  const ty = target.y + target.vy * 0.15;
  const dx = tx - ball.x;
  const dy = ty - ball.y;
  const len = Math.hypot(dx, dy) || 1;
  ball.owner = null;
  ball.vx = (dx / len) * speed;
  ball.vy = (dy / len) * speed;
  ball.lastTouch = 'home';
  ball.looseTime = 0;
  ball.pickupImmune = 0.3; // a passed ball must travel before anyone traps it
  ball.passerCooldown = 0.25;
  ball.passer = from;
}

// ---- the frame step (shared by live play and screenshot scenes) ----

// Consume this frame's edge-triggered actions, then advance the world one step.
// Title / full-time transitions live in main.js; this handles in-play actions.
export function stepFrame(state, input, dt, aiDecide) {
  if (input.switchPressed) {
    input.switchPressed = false;
    if (state.phase === 'first' || state.phase === 'second') {
      state.controlled = indexOfNearestOutfield(state, 'home');
    }
  }
  if (input.passAt) {
    const p = input.passAt;
    input.passAt = null;
    if (state.phase === 'first' || state.phase === 'second') {
      tryPass(state, p.x, p.y);
    }
  }
  if (input.shoot) {
    const s = input.shoot;
    input.shoot = null;
    if (state.phase === 'first' || state.phase === 'second') {
      tryShoot(state, s.x, s.y, s.power);
    }
  }
  state.mouse = input.mouseIn
    ? { x: input.mouseX, y: input.mouseY }
    : null;
  stepMatch(state, input, dt, aiDecide);
}

export function stepMatch(state, input, dt, aiDecide) {
  if (state.banner && state.banner.t > 0) state.banner.t -= dt;
  if (state.goalFlash > 0) state.goalFlash -= dt;

  if (state.phase === 'title' || state.phase === 'fulltime') return;
  if (state.phase === 'halftime') {
    state.subTimer -= dt;
    if (state.subTimer <= 0) {
      state.phase = 'second';
      state.clock = 0;
      resetKickoff(state, 'away');
      showBanner(state, 'SECOND HALF', 'LAST LIGHT FC  ·  45:00');
    }
    return;
  }

  if (state.sub === 'celebration') {
    state.subTimer -= dt;
    driftBallInNet(state, dt);
    if (state.subTimer <= 0) {
      // The team that conceded kicks off; the phase stays exactly as it was.
      const conceding = state.lastGoalTeam === 'home' ? 'away' : 'home';
      resetKickoff(state, conceding);
    }
    return;
  }

  if (state.sub === 'restart') {
    state.subTimer -= dt;
    if (state.subTimer <= 0) finishRestart(state);
    return;
  }

  // Normal play.
  state.clock += dt;
  if (state.clock >= MATCH.halfSeconds) {
    state.clock = MATCH.halfSeconds; // freeze the board on 45:00 / 90:00
    if (state.phase === 'first') {
      state.phase = 'halftime';
      state.subTimer = MATCH.halftimeSeconds;
      state.ball.vx = 0;
      state.ball.vy = 0;
      showBanner(state, 'HALF TIME', scoreText(state));
    } else {
      state.phase = 'fulltime';
      state.ball.vx = 0;
      state.ball.vy = 0;
      showBanner(state, 'FULL TIME', scoreText(state));
    }
    return;
  }

  state.aiTimer -= dt;
  if (state.aiTimer <= 0) {
    state.aiTimer = AI.thinkInterval;
    aiDecide(state);
  }

  movePlayers(state, input, dt);
  moveBall(state, dt);
  checkPickup(state);
  checkTackle(state, dt);
  checkBoundsAndGoals(state);
}

function driftBallInNet(state, dt) {
  // The scored ball settles inside the net instead of rolling away.
  const ball = state.ball;
  ball.vx *= 1 - 3 * dt;
  ball.vy *= 1 - 3 * dt;
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
}

function movePlayers(state, input, dt) {
  const controlled = state.players[state.controlled];
  for (const p of state.players) {
    let mx = 0;
    let my = 0;
    if (p === controlled) {
      // The human steers the controlled player with WASD, ball or not.
      mx = (input.right ? 1 : 0) - (input.left ? 1 : 0);
      my = (input.down ? 1 : 0) - (input.up ? 1 : 0);
      const len = Math.hypot(mx, my);
      if (len > 0) {
        mx /= len;
        my /= len;
        p.face = Math.atan2(my, mx);
      }
    } else if (p !== controlled) {
      // AI players steer toward their target and stop on arrival.
      const dx = p.tx - p.x;
      const dy = p.ty - p.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 6) {
        mx = dx / dist;
        my = dy / dist;
        p.face = Math.atan2(my, mx);
      }
    }
    const carrying = state.ball.owner === p;
    const speed = p.speed * (carrying ? PLAYER.dribbleFactor : 1);
    p.vx = mx * speed;
    p.vy = my * speed;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    // Keep players on the pitch (keepers may step a little into their net).
    const margin = p.role === 'gk' ? PITCH.goalDepth : 0;
    p.x = Math.max(PITCH.x - margin, Math.min(PITCH.rightGoalX + margin, p.x));
    p.y = Math.max(PITCH.y, Math.min(PITCH.y + PITCH.height, p.y));
  }
  // Bodies push apart so players never stack on one spot.
  for (let i = 0; i < state.players.length; i += 1) {
    for (let j = i + 1; j < state.players.length; j += 1) {
      const a = state.players[i];
      const b = state.players[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      const min = a.radius + b.radius - 2;
      if (dist > 0 && dist < min) {
        const push = (min - dist) / 2;
        const nx = dx / dist;
        const ny = dy / dist;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
      }
    }
  }
  // The ball rides at the carrier's feet, a little ahead of them.
  const owner = state.ball.owner;
  if (owner) {
    state.ball.x = owner.x + Math.cos(owner.face) * (owner.radius + 6);
    state.ball.y = owner.y + Math.sin(owner.face) * (owner.radius + 6);
    state.ball.vx = owner.vx;
    state.ball.vy = owner.vy;
  }
}

function moveBall(state, dt) {
  const ball = state.ball;
  if (ball.owner) return;
  if (ball.passerCooldown > 0) ball.passerCooldown -= dt;
  if (ball.pickupImmune > 0) ball.pickupImmune -= dt;
  ball.looseTime += dt;
  const damp = Math.exp(-BALL.friction * dt);
  ball.vx *= damp;
  ball.vy *= damp;
  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed > BALL.maxSpeed) {
    ball.vx = (ball.vx / speed) * BALL.maxSpeed;
    ball.vy = (ball.vy / speed) * BALL.maxSpeed;
  }
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
}

function checkPickup(state) {
  const ball = state.ball;
  if (ball.owner) return;
  if (ball.pickupImmune > 0) return; // a struck ball is still travelling
  for (const p of state.players) {
    if (ball.passerCooldown > 0 && p === ball.passer) continue;
    const d = Math.hypot(p.x - ball.x, p.y - ball.y);
    if (d < p.radius + BALL.radius + 4) {
      ball.owner = p;
      ball.lastTouch = p.team;
      ball.vx = 0;
      ball.vy = 0;
      if (p.team === 'home' && p.role === 'field') {
        // The human takes over the teammate who just won the ball.
        state.controlled = state.players.indexOf(p);
      }
      log(state, 'pickup:' + p.team);
      return;
    }
  }
}

function checkTackle(state, dt) {
  const ball = state.ball;
  const owner = ball.owner;
  if (!owner) return;
  for (const p of state.players) {
    if (p.team === owner.team) continue;
    const d = Math.hypot(p.x - owner.x, p.y - owner.y);
    if (d < PLAYER.tackleRadius) {
      p.pressTime += dt;
      if (p.pressTime >= PLAYER.tackleTime) {
        // The ball pops loose toward open space.
        const angle = state.rng() * Math.PI * 2;
        ball.owner = null;
        ball.vx = Math.cos(angle) * 220;
        ball.vy = Math.sin(angle) * 220;
        ball.lastTouch = p.team;
        ball.looseTime = 0;
        ball.passerCooldown = 0.2;
        ball.passer = owner;
        p.pressTime = 0;
        log(state, 'tackle:' + p.team);
        return;
      }
    } else {
      p.pressTime = 0;
    }
  }
}

function checkBoundsAndGoals(state) {
  const ball = state.ball;
  if (ball.owner) return;
  const top = PITCH.y;
  const bottom = PITCH.y + PITCH.height;
  const inMouth = Math.abs(ball.y - PITCH.centerY) < PITCH.goalHalf;

  // Goals: the ball's centre crosses a goal line inside the mouth.
  if (ball.x < PITCH.leftGoalX && inMouth) {
    onGoal(state, 'away'); // away attacks the left goal
    return;
  }
  if (ball.x > PITCH.rightGoalX && inMouth) {
    onGoal(state, 'home'); // home attacks the right goal
    return;
  }

  // Out of bounds: throw-in off the touchlines, goal kick or corner off the ends.
  if (ball.y < top || ball.y > bottom) {
    const y = ball.y < top ? top : bottom;
    startRestart(state, 'throw-in', otherTeam(ball.lastTouch), ball.x, y);
    return;
  }
  if (ball.x < PITCH.leftGoalX || ball.x > PITCH.rightGoalX) {
    const attackingLeft = ball.x < PITCH.leftGoalX;
    const attackingTeam = attackingLeft ? 'away' : 'home';
    const defendingTeam = otherTeam(attackingTeam);
    if (ball.lastTouch === attackingTeam) {
      // Attacker put it out: goal kick for the defence, from the six-yard spot.
      const gx = attackingLeft
        ? PITCH.leftGoalX + 90
        : PITCH.rightGoalX - 90;
      startRestart(state, 'goal kick', defendingTeam, gx, PITCH.centerY);
    } else {
      // Defender put it out: corner for the attack, from the nearest corner.
      const cx = attackingLeft ? PITCH.leftGoalX + 6 : PITCH.rightGoalX - 6;
      const cy = ball.y < PITCH.centerY ? top + 6 : bottom - 6;
      startRestart(state, 'corner', attackingTeam, cx, cy);
    }
  }
}

function otherTeam(team) {
  return team === 'home' ? 'away' : 'home';
}

function onGoal(state, scoringTeam) {
  state.score[scoringTeam] += 1;
  state.lastGoalTeam = scoringTeam;
  state.sub = 'celebration';
  state.subTimer = MATCH.celebrationSeconds;
  state.goalFlash = MATCH.celebrationSeconds;
  // Park the ball just inside the net it crossed.
  const ball = state.ball;
  ball.vx *= 0.2;
  ball.vy *= 0.2;
  ball.x = scoringTeam === 'home'
    ? PITCH.rightGoalX + PITCH.goalDepth / 2
    : PITCH.leftGoalX - PITCH.goalDepth / 2;
  const scorerName = TEAMS[scoringTeam].short;
  showBanner(state, 'GOAL!', `${scorerName}  ·  ${scoreText(state)}`);
  log(state, 'goal:' + scoringTeam);
}

function startRestart(state, kind, team, x, y) {
  const ball = state.ball;
  ball.vx = 0;
  ball.vy = 0;
  ball.x = Math.max(PITCH.x + 4, Math.min(PITCH.rightGoalX - 4, x));
  ball.y = Math.max(PITCH.y + 4, Math.min(PITCH.y + PITCH.height - 4, y));
  // The nearest player of the team taking it walks to the spot at once.
  const candidates = state.players.filter((p) => p.team === team);
  let taker = candidates[0];
  let best = Infinity;
  for (const p of candidates) {
    const d = Math.hypot(p.x - ball.x, p.y - ball.y);
    if (d < best) {
      best = d;
      taker = p;
    }
  }
  taker.x = ball.x;
  taker.y = ball.y;
  state.restart = { kind, team, x: ball.x, y: ball.y, taker };
  state.sub = 'restart';
  state.subTimer = MATCH.restartSeconds;
  showBanner(state, kind.toUpperCase(), `${TEAMS[team].short} ball`);
  log(state, 'restart:' + kind + ':' + team);
}

function finishRestart(state) {
  const restart = state.restart;
  state.restart = null;
  state.sub = 'play';
  if (restart) {
    state.ball.owner = restart.taker;
    state.ball.lastTouch = restart.team;
    if (restart.team === 'home' && restart.taker.role === 'field') {
      state.controlled = state.players.indexOf(restart.taker);
    }
  }
}

export function scoreText(state) {
  return `${state.score.home} – ${state.score.away}`;
}

export function clockText(state) {
  // A half lasts 45 real seconds and reads as 45 match minutes: the seconds
  // of the clock count as minutes on the board (00:00 -> 45:00 -> 90:00).
  // Round to whole seconds first so 44.9 never shows as 44:53.
  const minutes = (state.phase === 'second' || state.phase === 'fulltime' ? 45 : 0) + state.clock;
  const totalSeconds = Math.round(minutes * 60);
  const mm = String(Math.floor(totalSeconds / 60)).padStart(2, '0');
  const ss = String(totalSeconds % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

export function phaseLabel(state) {
  if (state.phase === 'first') return '1ST HALF';
  if (state.phase === 'second') return '2ND HALF';
  if (state.phase === 'halftime') return 'HALF TIME';
  if (state.phase === 'fulltime') return 'FULL TIME';
  return 'KICK OFF';
}

export function resultText(state) {
  if (state.score.home > state.score.away) return 'VICTORY';
  if (state.score.home < state.score.away) return 'DEFEAT';
  return 'DRAW';
}

export { CANVAS };
