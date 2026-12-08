// LAST LIGHT DERBY — screenshot scenes. Each one plays the real rules forward
// from a fresh match with a simple autopilot on the human's player, so the
// frame is what a short game really looks like and the same seed always
// gives the same frame. ?shot=kickoff|buildup|goal|fulltime
import { createMatch, goalCenter, startMatch, stepFrame } from './world.js';
import { decideAll } from './playerAI.js';
import { PITCH } from './config.js';

const DT = 1 / 60;

const SEEDS = { kickoff: 5, buildup: 7, goal: 11, fulltime: 21 };

export function buildScene(name) {
  const state = createMatch(SEEDS[name] ?? 5);
  startMatch(state);
  if (name === 'kickoff') {
    // A clean formation shot for the cover: the KICK OFF banner would sit
    // on the centre spot and hide the ball at the taker's feet.
    state.banner = null;
    return state;
  }
  if (name === 'buildup') {
    // Play until the home side is attacking: ball well into the attacking
    // half in home possession, and at least 8 seconds in so the kick-off
    // banner is gone and the players have spread out of the centre scrum.
    let played = 0;
    const attacking = (s) => {
      played += DT;
      return played > 8 && s.sub === 'play'
        && s.ball.owner && s.ball.owner.team === 'home'
        && s.ball.x > PITCH.centerX + 250;
    };
    if (!simulateUntil(state, attacking, 60)) simulate(state, 14);
    return state;
  }
  if (name === 'goal') {
    const scored = simulateUntil(state, (s) => s.sub === 'celebration', 150);
    if (!scored) forceGoal(state, 'home');
    simulate(state, 1.0); // a second into the celebration
    return state;
  }
  if (name === 'fulltime') {
    simulateUntil(state, (s) => s.phase === 'fulltime', 200);
    return state;
  }
  return state;
}

function simulate(state, seconds) {
  const steps = Math.round(seconds / DT);
  for (let i = 0; i < steps; i += 1) {
    stepFrame(state, autopilot(state), DT, decideAll);
  }
}

function simulateUntil(state, done, maxSeconds) {
  const steps = Math.round(maxSeconds / DT);
  for (let i = 0; i < steps; i += 1) {
    stepFrame(state, autopilot(state), DT, decideAll);
    if (done(state)) return true;
  }
  return false;
}

// If a long simulation somehow produces no goal, stage one honestly from the
// game's own state: score, celebration and ball in the net, drawn by the
// same renderer as a real goal. Used only as a fallback.
function forceGoal(state, team) {
  state.score[team] += 1;
  state.lastGoalTeam = team;
  state.sub = 'celebration';
  state.subTimer = 1.5;
  state.goalFlash = 1.5;
  state.ball.owner = null;
  state.ball.vx = 0;
  state.ball.vy = 0;
  state.ball.x = team === 'home'
    ? PITCH.rightGoalX + PITCH.goalDepth / 2
    : PITCH.leftGoalX - PITCH.goalDepth / 2;
  state.ball.y = PITCH.centerY;
  state.banner = {
    text: 'GOAL!',
    sub: `${team === 'home' ? 'HOME' : 'AWAY'}  ·  ${state.score.home} – ${state.score.away}`,
    t: 1.5,
  };
  state.events.push({ t: state.clock, phase: state.phase, kind: 'goal:staged:' + team });
}

// The human's player, driven by a simple bot: chase the ball, dribble at the
// goal, shoot in range, sometimes slip a pass to a mate ahead.
function autopilot(state) {
  const input = {
    up: false, down: false, left: false, right: false,
    mouseX: state.ball.x, mouseY: state.ball.y, mouseIn: false,
    passAt: null, shoot: null,
    switchPressed: false, restartPressed: false, clickPressed: false,
    charging: false, chargeStart: 0,
  };
  if (state.phase !== 'first' && state.phase !== 'second') return input;
  if (state.sub !== 'play') return input;
  const me = state.players[state.controlled];
  const ball = state.ball;
  let tx;
  let ty;
  if (ball.owner === me) {
    const goal = goalCenter(state, 'home');
    const d = Math.hypot(goal.x - me.x, goal.y - me.y);
    if (d < 250) {
      input.shoot = {
        x: goal.x,
        y: goal.y + (state.rng() - 0.5) * 80,
        power: 0.95,
      };
      return input;
    }
    // Sometimes pass to the mate furthest up the pitch instead of dribbling.
    if (state.rng() < 0.004) {
      const mates = state.players.filter(
        (p) => p.team === 'home' && p !== me && p.role === 'field',
      );
      const ahead = mates.sort((a, b) => b.x - a.x)[0];
      if (ahead && ahead.x > me.x + 60) {
        input.passAt = { x: ahead.x, y: ahead.y };
        return input;
      }
    }
    tx = goal.x;
    ty = goal.y;
  } else if (ball.owner && ball.owner.team === 'home') {
    // Support run: get ahead of the carrier for the pass.
    tx = Math.min(ball.x + 130, PITCH.rightGoalX - 20);
    ty = me.num === 2 ? ball.y - 110 : ball.y + 110;
  } else {
    // Chase the ball.
    tx = ball.x;
    ty = ball.y;
  }
  const dx = tx - me.x;
  const dy = ty - me.y;
  if (Math.hypot(dx, dy) > 12) {
    input.right = dx > 12;
    input.left = dx < -12;
    input.down = dy > 12;
    input.up = dy < -12;
  }
  return input;
}
