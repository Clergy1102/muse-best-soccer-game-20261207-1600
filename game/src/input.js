// LAST LIGHT DERBY — input: keyboard and mouse, held keys plus edge-triggered
// actions the world step consumes once (pass, shot release, switch, restart).
import { BALL } from './config.js';

export function createInput() {
  return {
    up: false,
    down: false,
    left: false,
    right: false,
    mouseX: 0,
    mouseY: 0,
    mouseIn: false,
    // Edge-triggered, consumed by the frame step:
    passAt: null, // { x, y } in canvas pixels
    shoot: null, // { x, y, power } on right-button release
    switchPressed: false,
    restartPressed: false,
    clickPressed: false, // any click, used to start from the title screen
    charging: false,
    chargeStart: 0,
  };
}

export function attachInput(canvas, input) {
  const toCanvas = (event) => {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * canvas.width,
      y: ((event.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    switch (event.code) {
      case 'KeyW':
      case 'ArrowUp':
        input.up = true;
        break;
      case 'KeyS':
      case 'ArrowDown':
        input.down = true;
        break;
      case 'KeyA':
      case 'ArrowLeft':
        input.left = true;
        break;
      case 'KeyD':
      case 'ArrowRight':
        input.right = true;
        break;
      case 'Space':
        input.switchPressed = true;
        event.preventDefault();
        break;
      case 'KeyR':
        input.restartPressed = true;
        break;
      default:
        break;
    }
  });
  window.addEventListener('keyup', (event) => {
    switch (event.code) {
      case 'KeyW':
      case 'ArrowUp':
        input.up = false;
        break;
      case 'KeyS':
      case 'ArrowDown':
        input.down = false;
        break;
      case 'KeyA':
      case 'ArrowLeft':
        input.left = false;
        break;
      case 'KeyD':
      case 'ArrowRight':
        input.right = false;
        break;
      default:
        break;
    }
  });

  canvas.addEventListener('mousemove', (event) => {
    const p = toCanvas(event);
    input.mouseX = p.x;
    input.mouseY = p.y;
    input.mouseIn = true;
  });
  canvas.addEventListener('mouseleave', () => {
    input.mouseIn = false;
  });
  canvas.addEventListener('mousedown', (event) => {
    const p = toCanvas(event);
    input.mouseX = p.x;
    input.mouseY = p.y;
    input.clickPressed = true;
    if (event.button === 0) input.passAt = p;
    if (event.button === 2) {
      input.charging = true;
      input.chargeStart = performance.now();
    }
    event.preventDefault();
  });
  canvas.addEventListener('mouseup', (event) => {
    if (event.button === 2 && input.charging) {
      input.charging = false;
      const held = (performance.now() - input.chargeStart) / 1000;
      const power = BALL.shootMinPower
        + Math.min(held / BALL.shootChargeMax, 1) * (1 - BALL.shootMinPower);
      const p = toCanvas(event);
      input.shoot = { x: p.x, y: p.y, power };
    }
  });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());
}
