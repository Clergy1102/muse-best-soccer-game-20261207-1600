// LAST LIGHT DERBY — configuration: one place for every number the game uses.
// Canvas 1200x760, fixed full-pitch camera. The pitch sits under a rooftop sky.
export const CANVAS = { width: 1200, height: 760 };

// The pitch rectangle, in canvas pixels. Goals sit on its left and right ends.
export const PITCH = {
  x: 120,
  y: 110,
  width: 960,
  height: 540,
  goalWidth: 140, // mouth, centred on the pitch's vertical middle
  goalDepth: 40, // how far the net sticks out past the goal line
  lineWidth: 4,
};
PITCH.centerX = PITCH.x + PITCH.width / 2;
PITCH.centerY = PITCH.y + PITCH.height / 2;
PITCH.goalHalf = PITCH.goalWidth / 2; // single source of truth for goal width
PITCH.leftGoalX = PITCH.x;
PITCH.rightGoalX = PITCH.x + PITCH.width;

// Teams: home attacks the right goal, away attacks the left goal.
export const TEAMS = {
  home: { name: 'LAST LIGHT FC', short: 'HOME', color: '#F06B55', dark: '#C24A38', attacks: +1 },
  away: { name: 'SKYLINE BLUE', short: 'AWAY', color: '#58BDEB', dark: '#2E86B8', attacks: -1 },
};

// Palette — night rooftop: warm gold sky, purple-grey city, green pitch.
export const COLORS = {
  skyTop: '#E5A16B',
  skyBottom: '#C97E5A',
  cityFar: '#7A6480',
  cityNear: '#655477',
  windowLit: '#F5CA68',
  pitch: '#246B58',
  pitchStripe: '#307C62',
  pitchLine: '#F4EAD6',
  hud: '#F4EAD6',
  gold: '#F5CA68',
  ball: '#F8F4E8',
  shadow: 'rgba(20, 16, 32, 0.35)',
  night: 'rgba(18, 12, 40, 0.55)',
};

export const PLAYER = {
  radius: 16,
  keeperRadius: 18,
  speed: 260, // px per second, outfield
  keeperSpeed: 210,
  dribbleFactor: 0.8, // ball carrier moves slower
  controlRadius: 24, // pick the ball up within this distance
  tackleRadius: 34, // opponent this close starts a steal (must clear the
  // 30 px bodies keep apart, or a tackle can never happen)
  tackleTime: 0.4, // seconds of contact before the ball pops loose
};

export const BALL = {
  radius: 9,
  friction: 0.35, // per-second exponential damping of a loose ball
  passSpeed: 520,
  shootBase: 610,
  shootChargeMax: 1.1, // seconds of right-button hold for full power
  shootMinPower: 0.75,
  shootFarFalloff: 0.68, // beyond this range a shot loses power
  shootFarDistance: 170,
  maxSpeed: 900,
};

// Match timing: two 45-second halves, 3-second half-time, 2.5-second goal party.
export const MATCH = {
  halfSeconds: 45,
  halftimeSeconds: 3,
  celebrationSeconds: 2.5,
  restartSeconds: 1.2, // throw-in / goal-kick / corner pause
  kickoffCountdown: 0.6,
};

export const AI = {
  thinkInterval: 0.1, // seconds between AI decisions
  pressCount: 2, // how many opponents chase the ball
  keeperRushDistance: 170, // ball this close and the keeper charges
};

// Seeded random, so screenshot scenes replay exactly the same way.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
