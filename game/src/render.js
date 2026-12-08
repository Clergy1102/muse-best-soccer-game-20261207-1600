// LAST LIGHT DERBY — render: everything the judge sees. One frame is drawn
// from the state alone, so a screenshot scene and live play look identical.
import { BALL, CANVAS, COLORS, PITCH, TEAMS } from './config.js';
import { clockText, phaseLabel, resultText, scoreText } from './world.js';

// Rooftop skyline, generated once per canvas from the seed so it never moves.
let skyline = null;
function getSkyline(seed) {
  if (skyline && skyline.seed === seed) return skyline;
  const far = [];
  const near = [];
  let s = seed * 7919 + 13;
  const rnd = () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
  for (let x = 0; x < CANVAS.width; x += 46 + rnd() * 60) {
    far.push({ x, w: 40 + rnd() * 55, h: 40 + rnd() * 70 });
  }
  for (let x = -10; x < CANVAS.width; x += 70 + rnd() * 80) {
    const lit = [];
    for (let i = 0; i < 6; i += 1) if (rnd() > 0.55) lit.push(i);
    near.push({ x, w: 60 + rnd() * 70, h: 70 + rnd() * 110, lit });
  }
  skyline = { seed, far, near };
  return skyline;
}

export function drawFrame(ctx, state) {
  drawSky(ctx, state);
  drawPitch(ctx, state);
  drawPlayers(ctx, state);
  drawBall(ctx, state);
  drawHud(ctx, state);
  // The banner never shows over a centre card: half-time and full-time
  // already carry the same message, and the two texts overlap.
  const cardPhase = state.phase === 'halftime' || state.phase === 'fulltime';
  if (state.banner && state.banner.t > 0 && !cardPhase) drawBanner(ctx, state);
  if (state.phase === 'title') drawTitle(ctx, state);
  if (state.phase === 'halftime') drawCenterCard(ctx, 'HALF TIME', scoreText(state), 'Second half kicks off soon');
  if (state.phase === 'fulltime') drawFullTime(ctx, state);
}

function drawSky(ctx, state) {
  const g = ctx.createLinearGradient(0, 0, 0, PITCH.y + 40);
  g.addColorStop(0, COLORS.skyTop);
  g.addColorStop(1, COLORS.skyBottom);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, CANVAS.width, PITCH.y + 40);
  const sky = getSkyline(state.seed);
  // Far towers, then near rooftops with lit windows.
  ctx.fillStyle = COLORS.cityFar;
  for (const b of sky.far) {
    ctx.fillRect(b.x, PITCH.y - b.h, b.w, b.h);
  }
  ctx.fillStyle = COLORS.cityNear;
  for (const b of sky.near) {
    ctx.fillRect(b.x, PITCH.y - b.h + 26, b.w, b.h);
    ctx.fillStyle = COLORS.windowLit;
    for (const i of b.lit) {
      ctx.fillRect(b.x + 10 + (i % 3) * 18, PITCH.y - b.h + 40 + Math.floor(i / 3) * 26, 9, 12);
    }
    ctx.fillStyle = COLORS.cityNear;
  }
  // Floodlight glow follows the ball: bright at kick-off, dim at the edges
  // as play builds, warm gold flaring at the goal while it celebrates.
  const ball = state.ball;
  const glow = ctx.createRadialGradient(
    ball.x, ball.y, 60, ball.x, ball.y, 560,
  );
  const warm = state.goalFlash > 0 ? 0.5 : 0.22;
  glow.addColorStop(0, `rgba(245, 202, 104, ${warm})`);
  glow.addColorStop(1, 'rgba(245, 202, 104, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, CANVAS.width, CANVAS.height);
  // Vignette: the city darkens toward the edges so the pitch reads first.
  const v = ctx.createRadialGradient(
    CANVAS.width / 2, CANVAS.height / 2, 320,
    CANVAS.width / 2, CANVAS.height / 2, 780,
  );
  v.addColorStop(0, 'rgba(18, 12, 40, 0)');
  v.addColorStop(1, 'rgba(18, 12, 40, 0.4)');
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, CANVAS.width, CANVAS.height);
}

function drawPitch(ctx, state) {
  // Rooftop edge and the pitch slab.
  ctx.fillStyle = '#3A2F4D';
  ctx.fillRect(0, PITCH.y - 26, CANVAS.width, PITCH.height + 52);
  ctx.fillStyle = COLORS.pitch;
  ctx.fillRect(PITCH.x, PITCH.y, PITCH.width, PITCH.height);
  // Mowing stripes.
  ctx.fillStyle = COLORS.pitchStripe;
  const stripeW = PITCH.width / 12;
  for (let i = 0; i < 12; i += 2) {
    ctx.fillRect(PITCH.x + i * stripeW, PITCH.y, stripeW, PITCH.height);
  }
  // Lines: boundary, halfway line, centre circle and spot, boxes.
  ctx.strokeStyle = COLORS.pitchLine;
  ctx.lineWidth = PITCH.lineWidth;
  ctx.strokeRect(PITCH.x, PITCH.y, PITCH.width, PITCH.height);
  ctx.beginPath();
  ctx.moveTo(PITCH.centerX, PITCH.y);
  ctx.lineTo(PITCH.centerX, PITCH.y + PITCH.height);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(PITCH.centerX, PITCH.centerY, 70, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = COLORS.pitchLine;
  ctx.beginPath();
  ctx.arc(PITCH.centerX, PITCH.centerY, 5, 0, Math.PI * 2);
  ctx.fill();
  for (const side of [-1, 1]) {
    const bx = side < 0 ? PITCH.x : PITCH.rightGoalX - 150;
    ctx.strokeRect(bx, PITCH.centerY - 130, 150, 260);
    const sx = side < 0 ? PITCH.x : PITCH.rightGoalX - 60;
    ctx.strokeRect(sx, PITCH.centerY - 70, 60, 140);
  }
  drawGoal(ctx, state, -1);
  drawGoal(ctx, state, +1);
}

function drawGoal(ctx, state, side) {
  // side -1: left goal (away attacks it); +1: right goal (home attacks it).
  const mouthTop = PITCH.centerY - PITCH.goalHalf;
  const x0 = side < 0 ? PITCH.leftGoalX - PITCH.goalDepth : PITCH.rightGoalX;
  const x1 = side < 0 ? PITCH.leftGoalX : PITCH.rightGoalX + PITCH.goalDepth;
  ctx.fillStyle = state.goalFlash > 0 ? 'rgba(245, 202, 104, 0.35)' : 'rgba(244, 234, 214, 0.12)';
  ctx.fillRect(Math.min(x0, x1), mouthTop, PITCH.goalDepth, PITCH.goalWidth);
  ctx.strokeStyle = '#F4EAD6';
  ctx.lineWidth = 4;
  ctx.strokeRect(Math.min(x0, x1), mouthTop, PITCH.goalDepth, PITCH.goalWidth);
  // Net mesh.
  ctx.strokeStyle = 'rgba(244, 234, 214, 0.5)';
  ctx.lineWidth = 1;
  for (let gx = Math.min(x0, x1) + 10; gx < Math.max(x0, x1); gx += 10) {
    ctx.beginPath();
    ctx.moveTo(gx, mouthTop);
    ctx.lineTo(gx, mouthTop + PITCH.goalWidth);
    ctx.stroke();
  }
  for (let gy = mouthTop + 10; gy < mouthTop + PITCH.goalWidth; gy += 10) {
    ctx.beginPath();
    ctx.moveTo(Math.min(x0, x1), gy);
    ctx.lineTo(Math.max(x0, x1), gy);
    ctx.stroke();
  }
  // Posts.
  ctx.fillStyle = '#F4EAD6';
  ctx.fillRect(side < 0 ? PITCH.leftGoalX - 3 : PITCH.rightGoalX - 3, mouthTop - 4, 6, 8);
  ctx.fillRect(side < 0 ? PITCH.leftGoalX - 3 : PITCH.rightGoalX - 3, mouthTop + PITCH.goalWidth - 4, 6, 8);
}

function drawPlayers(ctx, state) {
  const controlled = state.players[state.controlled];
  for (const p of state.players) {
    const team = TEAMS[p.team];
    // Shadow.
    ctx.fillStyle = COLORS.shadow;
    ctx.beginPath();
    ctx.ellipse(p.x + 3, p.y + p.radius - 2, p.radius, p.radius * 0.4, 0, 0, Math.PI * 2);
    ctx.fill();
    // Controlled-player ring.
    if (p === controlled && state.phase !== 'title') {
      ctx.strokeStyle = COLORS.gold;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius + 7, 0, Math.PI * 2);
      ctx.stroke();
    }
    // Body: kit circle with a darker ring, number on the chest.
    ctx.fillStyle = team.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = team.dark;
    ctx.lineWidth = 3;
    ctx.stroke();
    // Head.
    ctx.fillStyle = '#F2C89B';
    ctx.beginPath();
    ctx.arc(p.x, p.y - 4, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2B2118';
    ctx.beginPath();
    ctx.arc(p.x, p.y - 7, 7, Math.PI, 0);
    ctx.fill();
    // Number.
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(p.num), p.x, p.y + 6);
    // Keeper gloves.
    if (p.role === 'gk') {
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(p.x - p.radius - 2, p.y + 2, 4, 0, Math.PI * 2);
      ctx.arc(p.x + p.radius + 2, p.y + 2, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    // Ball carrier: a small gold tick under the feet.
    if (state.ball.owner === p) {
      ctx.fillStyle = COLORS.gold;
      ctx.beginPath();
      ctx.arc(p.x, p.y + p.radius + 6, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawBall(ctx, state) {
  const ball = state.ball;
  ctx.fillStyle = COLORS.shadow;
  ctx.beginPath();
  ctx.ellipse(ball.x + 2, ball.y + BALL.radius - 1, BALL.radius, BALL.radius * 0.4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = COLORS.ball;
  ctx.beginPath();
  ctx.arc(ball.x, ball.y, BALL.radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#1E1A2E';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  // Pentagons, rotating with the roll.
  const roll = (ball.x + ball.y) / 14;
  ctx.fillStyle = '#1E1A2E';
  for (let i = 0; i < 3; i += 1) {
    const a = roll + (i * Math.PI * 2) / 3;
    ctx.beginPath();
    ctx.arc(ball.x + Math.cos(a) * 4, ball.y + Math.sin(a) * 4, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawHud(ctx, state) {
  // Top bar: scoreboard left, clock centre, half right.
  ctx.fillStyle = 'rgba(18, 12, 40, 0.72)';
  ctx.fillRect(0, 0, CANVAS.width, 64);
  ctx.fillStyle = COLORS.hud;
  ctx.font = 'bold 26px sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('HOME', 28, 34);
  ctx.textAlign = 'right';
  ctx.fillText('AWAY', CANVAS.width - 28, 34);
  // Score, gold when the match is live.
  ctx.fillStyle = COLORS.gold;
  ctx.font = 'bold 34px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(scoreText(state), CANVAS.width / 2 - 90, 34);
  ctx.fillStyle = COLORS.hud;
  ctx.font = 'bold 26px sans-serif';
  ctx.fillText(clockText(state), CANVAS.width / 2 + 90, 34);
  ctx.font = 'bold 16px sans-serif';
  ctx.fillStyle = COLORS.gold;
  ctx.fillText(phaseLabel(state), CANVAS.width / 2, 56);
  // Bottom hint.
  ctx.fillStyle = 'rgba(18, 12, 40, 0.55)';
  ctx.fillRect(0, CANVAS.height - 34, CANVAS.width, 34);
  ctx.fillStyle = 'rgba(244, 234, 214, 0.85)';
  ctx.font = '15px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('WASD move  ·  SPACE switch player  ·  LEFT CLICK pass  ·  HOLD RIGHT CLICK to charge a shot  ·  R restart', CANVAS.width / 2, CANVAS.height - 17);
  // Pass hint: a faint dotted line from the carrier toward the mouse.
  if (state.ball.owner && state.ball.owner.team === 'home' && state.mouse) {
    const o = state.ball.owner;
    ctx.strokeStyle = 'rgba(244, 234, 214, 0.6)';
    ctx.setLineDash([6, 6]);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(o.x, o.y);
    ctx.lineTo(state.mouse.x, state.mouse.y);
    ctx.stroke();
    ctx.setLineDash([]);
  }
}

function drawBanner(ctx, state) {
  const b = state.banner;
  const alpha = Math.min(1, b.t / 0.4);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = 'rgba(18, 12, 40, 0.66)';
  ctx.fillRect(0, CANVAS.height / 2 - 74, CANVAS.width, 116);
  ctx.fillStyle = COLORS.gold;
  ctx.font = 'bold 64px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(b.text, CANVAS.width / 2, CANVAS.height / 2 - 22);
  if (b.sub) {
    ctx.fillStyle = COLORS.hud;
    ctx.font = '22px sans-serif';
    ctx.fillText(b.sub, CANVAS.width / 2, CANVAS.height / 2 + 28);
  }
  ctx.restore();
}

function drawTitle(ctx, state) {
  ctx.fillStyle = 'rgba(18, 12, 40, 0.62)';
  ctx.fillRect(0, 0, CANVAS.width, CANVAS.height);
  ctx.fillStyle = COLORS.gold;
  ctx.font = 'bold 72px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('LAST LIGHT DERBY', CANVAS.width / 2, 250);
  ctx.fillStyle = COLORS.hud;
  ctx.font = '26px sans-serif';
  ctx.fillText('FOOTBALL UNDER THE CITY LIGHTS', CANVAS.width / 2, 300);
  ctx.font = '20px sans-serif';
  ctx.fillText('LAST LIGHT FC  vs  SKYLINE BLUE  ·  4v4  ·  two 45-second halves', CANVAS.width / 2, 340);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 26px sans-serif';
  ctx.fillText('CLICK TO KICK OFF', CANVAS.width / 2, 420);
  ctx.fillStyle = 'rgba(244, 234, 214, 0.85)';
  ctx.font = '17px sans-serif';
  ctx.fillText('WASD move  ·  SPACE switch player  ·  LEFT CLICK pass  ·  HOLD RIGHT CLICK to charge a shot', CANVAS.width / 2, 462);
}

function drawCenterCard(ctx, title, score, sub) {
  ctx.fillStyle = 'rgba(18, 12, 40, 0.6)';
  ctx.fillRect(0, 0, CANVAS.width, CANVAS.height);
  ctx.fillStyle = COLORS.gold;
  ctx.font = 'bold 56px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, CANVAS.width / 2, 300);
  ctx.fillStyle = COLORS.hud;
  ctx.font = 'bold 40px sans-serif';
  ctx.fillText(score, CANVAS.width / 2, 360);
  ctx.font = '20px sans-serif';
  ctx.fillText(sub, CANVAS.width / 2, 410);
}

function drawFullTime(ctx, state) {
  // The pitch stays visible behind the result.
  ctx.fillStyle = 'rgba(18, 12, 40, 0.62)';
  ctx.fillRect(0, 0, CANVAS.width, CANVAS.height);
  ctx.fillStyle = COLORS.gold;
  ctx.font = 'bold 60px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('FULL TIME', CANVAS.width / 2, 260);
  ctx.fillStyle = COLORS.hud;
  ctx.font = 'bold 44px sans-serif';
  ctx.fillText(`HOME  ${scoreText(state)}  AWAY`, CANVAS.width / 2, 330);
  const result = resultText(state);
  ctx.fillStyle = result === 'VICTORY' ? COLORS.gold : COLORS.hud;
  ctx.font = 'bold 40px sans-serif';
  ctx.fillText(result, CANVAS.width / 2, 400);
  ctx.fillStyle = 'rgba(244, 234, 214, 0.85)';
  ctx.font = '20px sans-serif';
  ctx.fillText('Press R to play again', CANVAS.width / 2, 452);
}
