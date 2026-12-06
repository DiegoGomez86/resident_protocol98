// ============================================================
// Resident Protocol 98 - WebGL Edition (p5.js) para Código QR
// ============================================================

const W = 1280, H = 720;
const STATE_MENU = 0, STATE_PLAY = 1, STATE_SCORES = 2, STATE_WIN = 3, STATE_OVER = 4, STATE_CHAR = 5;

let gameState = STATE_MENU;
let currentLevel = 1; // 1: Pasillo, 2: Capilla (RE4), 3: Núcleo
let gamePaused = false;
let pauseCursor = 0;
const pauseItems = ["CONTINUAR PARTIDA", "REINTENTAR", "VOLVER AL MENU"];

// --- PARÁMETROS PRINCIPALES ---
let camSensitivity = 0.04;
let moveSpeed = 3.5;
let px = 0, py = 40, pz = 220, pAngle = -Math.PI / 2;
let activeCamZone = 0;
let activeShaderIdx = 2; // 0: Default, 1: Gouraud/Flat, 2: Phong, 3: Cel-Shaded
const shaderNames = ["DEFAULT", "GOURAUD (Malla)", "PHONG (Especular)", "CEL-SHADED (Toon)"];

// --- PERSONAJES ---
let selectedChar = 0;
const charNames = ["LEON", "CLAIRE", "JILL", "CHRIS"];
const charRoles = ["AGENTE R.P.D.", "SUPERVIVIENTE", "S.T.A.R.S. ALPHA", "S.T.A.R.S. VANGUARDIA"];

// --- MENÚ Y PUNTAJES ---
let menuCursor = 0;
const menuItems = ["INICIAR PROTOCOLO", "ELEGIR PERSONAJE", "TABLERO DE PUNTAJES"];
let highScores = [];
let playerInitials = "";
let scoreSaved = false;

// --- SALUD Y CAMPAÑA ---
let playerHP = 100, hitCooldown = 0, scorePoints = 0;
let gameStartMs = 0, pauseStartMs = 0, finalTimeSec = 0, finalRank = "C";
let level3TimeLeftMs = 120000, lastTickMs = 0;
let flashCooldown = 0, flashActiveTimer = 0;
let levelBannerText = "", levelBannerTimer = 0;
let gameOverReason = "SIN ENERGIA VITAL";

// --- PUZLES ---
let puzzleOpen = false, puzzleRot = 0.6, puzzleShear = 0.4, matrixWasSolved = false, matrixCloseTimer = 0;
let re4PuzzleOpen = false, re4PuzzleSolved = false;
let ringAngles = [1.2, -1.8, 2.4], selectedRing = 0;

// --- ANIMACIÓN AVANZADA ---
let artefactoAngle = 0, ecgPhase = 0, walkCycle = 0, playerMoving = false;
let echoHistory = [], echoT = 0, echoStunTimer = 0;
let sporeCrowd = [];
let sentinels = [];
let coreNodes = [];
let nodesActivated = 0;
const chapelCols = [[-130, -140], [130, -140], [-130, 80], [130, 80]];

// --- TEXTURAS PROCEDURALES Y CAPA 2D ---
let hudGfx;
let texFloor, texWall, texCircuit, texDoor;
let keysDown = {};
let gpConnected = false, gpAxisX = 0, gpAxisY = 0, gpPrevBtns = {}, gpLastNavMs = 0;

// --- AUDIO (HTML5 BGM + Web Audio API SFX) ---
let audioStarted = false, audioMuted = false;
let bgmTracks = {};
let activeBgmKey = "";
let audioCtx = null;
let lastEcgBeepMs = 0, lastAtkSfxMs = 0, lastBurnSfxMs = 0;

function setup() {
  const cnv = createCanvas(W, H, WEBGL);
  cnv.parent("game-container");
  hudGfx = createGraphics(W, H);
  hudGfx.textFont("monospace");

  texFloor = makeTileTexture(128);
  texWall = makeConcreteTexture(128);
  texCircuit = makeCircuitTexture(128);
  texDoor = makeDoorTexture(128);

  loadScores();
  initTouchControls();
  initAudioSystem();
  resetCampaign();
}

function draw() {
  updateBrowserGamepad();
  updateAudioSystem();

  if (gameState === STATE_MENU) {
    drawMenu3D();
  } else if (gameState === STATE_CHAR) {
    drawCharSelect3D();
  } else if (gameState === STATE_SCORES) {
    drawLeaderboard2D();
  } else if (gameState === STATE_WIN) {
    drawEndScreen(true);
  } else if (gameState === STATE_OVER) {
    drawEndScreen(false);
  } else if (gameState === STATE_PLAY) {
    background(10, 12, 16);
    if (!gamePaused) {
      if (hitCooldown > 0) hitCooldown--;
      updatePlayer();
      updateCampaign();
    } else {
      lastTickMs = millis();
    }

    if (gameState === STATE_PLAY) {
      applyCam();
      applyLights();
      drawLevel3D();
      drawHudOverlay();
    }
  }
}

// ---------------- CAMPAÑA Y NIVELES ----------------
function resetCampaign() {
  currentLevel = 1;
  playerHP = 100;
  hitCooldown = 0;
  scorePoints = 0;
  gamePaused = false;
  puzzleOpen = false;
  puzzleRot = 0.6;
  puzzleShear = 0.4;
  matrixWasSolved = false;
  matrixCloseTimer = 0;
  re4PuzzleOpen = false;
  re4PuzzleSolved = false;
  ringAngles = [1.2, -1.8, 2.4];
  selectedRing = 0;
  flashCooldown = 0;
  flashActiveTimer = 0;
  echoStunTimer = 0;
  px = 0; py = 40; pz = 220;
  pAngle = -Math.PI / 2;
  activeCamZone = 0;
  gameStartMs = millis();
  lastTickMs = millis();
  scoreSaved = false;
  playerInitials = "";

  initSpores();
  initSentinels();
  initCoreNodes();
  showBanner("NIVEL 1: PASILLO DE CUARENTENA");
}

function initSpores() {
  sporeCrowd = [];
  for (let i = 0; i < 28; i++) {
    sporeCrowd.push({
      pos: createVector(random(-60, 60), random(-40, 40), random(-190, -90)),
      vel: p5.Vector.random3D().mult(1.3)
    });
  }
}

function initSentinels() {
  sentinels = [
    { pos: createVector(-110, 40, -180), wps: [[-110, -180], [-110, 120], [110, 120]], wp: 1, angle: 0, stun: 0, walk: 0 },
    { pos: createVector(110, 40, 120), wps: [[110, 120], [110, -180], [-110, -180]], wp: 1, angle: Math.PI, stun: 0, walk: 0 }
  ];
}

function initCoreNodes() {
  coreNodes = [
    { x: -165, z: -260, on: false },
    { x: 165, z: -260, on: false },
    { x: 0, z: 75, on: false }
  ];
  nodesActivated = 0;
  level3TimeLeftMs = 120000;
}

function showBanner(txt) {
  levelBannerText = txt;
  levelBannerTimer = 150;
}

function isMatrixSolved() {
  return Math.abs(Math.atan2(Math.sin(puzzleRot), Math.cos(puzzleRot))) < 0.25 && Math.abs(puzzleShear) < 0.15;
}

function isAnyPuzzleOpen() {
  return puzzleOpen || re4PuzzleOpen;
}

function updatePlayer() {
  playerMoving = false;
  if (isAnyPuzzleOpen()) return;
  if (keysDown["A"] || keysDown["ArrowLeft"] || gpAxisX < -0.25) { pAngle -= camSensitivity; playerMoving = true; }
  if (keysDown["D"] || keysDown["ArrowRight"] || gpAxisX > 0.25) { pAngle += camSensitivity; playerMoving = true; }
  if (keysDown["W"] || keysDown["ArrowUp"] || gpAxisY < -0.25) {
    px += Math.cos(pAngle) * moveSpeed; pz += Math.sin(pAngle) * moveSpeed; playerMoving = true;
  }
  if (keysDown["S"] || keysDown["ArrowDown"] || gpAxisY > 0.25) {
    px -= Math.cos(pAngle) * moveSpeed; pz -= Math.sin(pAngle) * moveSpeed; playerMoving = true;
  }
  if (playerMoving) walkCycle += 0.22;

  if (currentLevel === 1) {
    px = constrain(px, -135, 135); pz = constrain(pz, -290, 290);
    let p = pushOut(px, pz, 0, -140, 42); px = p.x; pz = p.y;
  } else if (currentLevel === 2) {
    px = constrain(px, -210, 210); pz = constrain(pz, -310, 310);
    for (let c of chapelCols) { let p = pushOut(px, pz, c[0], c[1], 42); px = p.x; pz = p.y; }
    let a = pushOut(px, pz, 0, -30, 62); px = a.x; pz = a.y;
  } else {
    px = constrain(px, -250, 250); pz = constrain(pz, -340, 160);
    let b = pushOut(px, pz, 0, -140, 52); px = b.x; pz = b.y;
    for (let n of coreNodes) { let p = pushOut(px, pz, n.x, n.z, 34); px = p.x; pz = p.y; }
  }
}

function updateCampaign() {
  const now = millis();
  const dt = Math.min(200, Math.max(0, now - lastTickMs));
  lastTickMs = now;

  if (matrixCloseTimer > 0) {
    matrixCloseTimer--;
    if (matrixCloseTimer === 0) puzzleOpen = false;
  }

  // Congelar enemigos, esporas y temporizador mientras resuelves un puzle
  if (isAnyPuzzleOpen()) return;

  if (flashCooldown > 0) flashCooldown--;
  if (flashActiveTimer > 0) flashActiveTimer--;
  if (echoStunTimer > 0) echoStunTimer--;
  if (levelBannerTimer > 0) levelBannerTimer--;

  if (currentLevel === 1) {
    updateSpores();
    updateEcho();
    if (isMatrixSolved() && pz < -265 && Math.abs(px) < 75) {
      puzzleOpen = false;
      currentLevel = 2;
      px = 0; pz = 260; pAngle = -Math.PI / 2;
      scorePoints += 1000;
      showBanner("NIVEL 2: CAPILLA DEL CULTO");
    }
  } else if (currentLevel === 2) {
    updateSentinels();
    if (re4PuzzleSolved && pz < -275 && Math.abs(px) < 75) {
      currentLevel = 3;
      px = 0; pz = 135; pAngle = -Math.PI / 2;
      level3TimeLeftMs = 120000;
      scorePoints += 500;
      showBanner("NIVEL 3: CAMARA DEL NUCLEO");
    }
  } else if (currentLevel === 3) {
    updateSpores();
    updateEcho();
    level3TimeLeftMs -= dt;
    if (level3TimeLeftMs <= 0) {
      level3TimeLeftMs = 0;
      gameOverReason = "TIEMPO AGOTADO";
      finishGame(false);
    }
    if (dist(px, pz, 0, -140) < 76) applyDamage(20);
  }
}

function pushOut(x, z, cx, cz, minD) {
  const dx = x - cx, dz = z - cz;
  const d = Math.hypot(dx, dz);
  if (d > 0.001 && d < minD) {
    return { x: cx + (dx / d) * minD, y: cz + (dz / d) * minD };
  }
  return { x, y: z };
}

function applyDamage(dmg) {
  if (hitCooldown > 0) return;
  playerHP = Math.max(0, playerHP - dmg);
  hitCooldown = 45;
  playBeep(110, 0.14, "sawtooth", 0.22);
  if (playerHP <= 0) {
    gameOverReason = "SIN ENERGIA VITAL";
    finishGame(false);
  }
}

function finishGame(won) {
  finalTimeSec = Math.max(0.1, (millis() - gameStartMs) / 1000.0);
  if (won) {
    const timeBonus = Math.max(0, Math.floor((600 - finalTimeSec) * 2));
    scorePoints += timeBonus + playerHP * 10;
    finalRank = scorePoints >= 7000 ? "S" : scorePoints >= 5800 ? "A" : scorePoints >= 4500 ? "B" : "C";
    gameState = STATE_WIN;
    playBeep(880, 0.28, "triangle", 0.2);
  } else {
    scorePoints += playerHP * 5;
    finalRank = "C";
    gameState = STATE_OVER;
    playBeep(95, 0.4, "sawtooth", 0.22);
  }
}

// ---------------- CÁMARAS E ILUMINACIÓN 3D ----------------
function applyCam() {
  perspective(Math.PI / 3, W / H, 10, 5000);
  if (activeCamZone === 2) {
    const ox = map(mouseX, 0, width, -340, 340);
    const oy = map(mouseY, 0, height, -240, 60);
    const tz = currentLevel === 3 ? -140 : currentLevel === 2 ? -30 : -50;
    camera(ox, oy, 290, 0, 0, tz, 0, 1, 0);
    return;
  }
  if (currentLevel === 1) {
    if (pz > 0) { activeCamZone = 0; camera(-125, -100, 275, px * 0.4, 20, pz * 0.6, 0, 1, 0); }
    else        { activeCamZone = 1; camera(150, -120, -290, px * 0.4, 20, pz * 0.6, 0, 1, 0); }
  } else if (currentLevel === 2) {
    if (pz > 40) { activeCamZone = 0; camera(-200, -155, 295, px * 0.35, 10, pz * 0.5, 0, 1, 0); }
    else         { activeCamZone = 1; camera(200, -155, -295, px * 0.35, 10, pz * 0.5, 0, 1, 0); }
  } else {
    if (px < 0)  { activeCamZone = 0; camera(-245, -175, 165, 0, 10, -140, 0, 1, 0); }
    else         { activeCamZone = 1; camera(245, -175, 165, 0, 10, -140, 0, 1, 0); }
  }
}

function applyLights() {
  if (activeShaderIdx === 3) {
    ambientLight(70, 75, 85); // Modo Cel-Shaded con contraste alto
  } else {
    ambientLight(34, 38, 46);
  }
  const pulse = 135 + 75 * Math.sin(frameCount * 0.08);
  pointLight(pulse, 30, 30, 0, -90, -240);

  const boost = flashActiveTimer > 0 ? 1.8 : 1.0;
  spotLight(
    Math.min(255, 255 * boost), Math.min(255, 240 * boost), Math.min(255, 210 * boost),
    px, py - 35, pz,
    Math.cos(pAngle), 0.05, Math.sin(pAngle),
    flashActiveTimer > 0 ? Math.PI / 2.6 : Math.PI / 4.5, 14
  );
}

// ---------------- RENDERIZADO 3D ----------------
function drawLevel3D() {
  noStroke();
  if (currentLevel === 1) {
    push(); translate(0, 80, 0); texture(texFloor); box(320, 10, 640); pop();
    push(); translate(-165, -20, 0); texture(texWall); box(10, 200, 640); pop();
    push(); translate(165, -20, 0); texture(texWall); box(10, 200, 640); pop();
    push(); translate(0, -10, -315); texture(texDoor); box(110, 180, 12); pop();

    // Artefacto giratorio
    artefactoAngle += 0.02;
    push(); translate(0, 20, -140); rotateY(artefactoAngle);
    push(); translate(0, 42, 0); texture(texWall); box(40, 36, 40); pop();
    texture(texCircuit);
    if (activeShaderIdx === 2) specularMaterial(255);
    sphere(22, activeShaderIdx === 1 ? 7 : 20, activeShaderIdx === 1 ? 5 : 14);
    pop();

    drawFractalDoor(-307);
    drawSpores();
    drawEcho();
  } else if (currentLevel === 2) {
    push(); translate(0, 80, 0); texture(texFloor); box(480, 10, 680); pop();
    push(); translate(-245, -30, 0); texture(texWall); box(10, 220, 680); pop();
    push(); translate(245, -30, 0); texture(texWall); box(10, 220, 680); pop();
    push(); translate(0, -10, -335); texture(texDoor); box(110, 180, 12); pop();

    for (let c of chapelCols) {
      push(); translate(c[0], -20, c[1]); texture(texWall); box(46, 220, 46); pop();
    }
    push(); translate(0, 56, -30); texture(texWall); box(90, 48, 90); pop();
    push(); translate(0, 22, -30); texture(texCircuit); box(52, 28, 52); pop();

    drawSentinels();
  } else {
    push(); translate(0, 80, -100); texture(texFloor); box(560, 10, 560); pop();
    push(); translate(-285, -30, -100); texture(texWall); box(10, 220, 560); pop();
    push(); translate(285, -30, -100); texture(texWall); box(10, 220, 560); pop();
    push(); translate(0, -30, -375); texture(texDoor); box(560, 220, 12); pop();

    for (let n of coreNodes) {
      push(); translate(n.x, 20, n.z);
      ambientMaterial(n.on ? color(60, 255, 180) : color(220, 70, 70));
      box(36, 110, 36);
      pop();
    }
    drawCoreBossMorph();
    drawSpores();
    drawEcho();
  }

  drawPlayerModel(selectedChar, px, py, pz, pAngle, true);
  if (flashActiveTimer > 0) {
    push();
    translate(px, py - 15, pz);
    rotateX(Math.PI / 2);
    noFill();
    stroke(120, 245, 255, map(flashActiveTimer, 0, 22, 0, 200));
    strokeWeight(3);
    ellipse(0, 0, (1 - flashActiveTimer / 22) * 380, (1 - flashActiveTimer / 22) * 380);
    pop();
  }
}

function drawPlayerModel(charIdx, x, y, z, ang, gameplay) {
  const cols = [color(55, 85, 130), color(175, 45, 55), color(65, 145, 195), color(75, 105, 70)];
  const swing = gameplay && playerMoving ? Math.sin(walkCycle) * 0.45 : 0;
  push();
  translate(x, y, z);
  rotateY(-ang + Math.PI / 2);
  noStroke();
  ambientMaterial(cols[charIdx]);
  box(24, 42, 14);
  push(); translate(0, -30, 0); ambientMaterial(215, 175, 150); sphere(10, 12, 10); pop();
  push(); translate(15, -4, 6); rotateX(swing); ambientMaterial(cols[charIdx]); box(7, 26, 7); pop();
  push(); translate(-15, -4, 0); rotateX(-swing); ambientMaterial(cols[charIdx]); box(7, 26, 7); pop();
  pop();
}

function drawFractalDoor(zPos) {
  push();
  translate(0, -10, zPos);
  rotateZ(frameCount * 0.008);
  stroke(isMatrixSolved() ? color(60, 255, 200) : color(255, 60, 60));
  strokeWeight(2);
  noFill();
  const r = 46;
  sierpinski(createVector(0, -r), createVector(-r * 0.866, r * 0.5), createVector(r * 0.866, r * 0.5), 3);
  pop();
}

function sierpinski(a, b, c, d) {
  if (d <= 0) {
    triangle(a.x, a.y, b.x, b.y, c.x, c.y);
    return;
  }
  const ab = p5.Vector.lerp(a, b, 0.5);
  const bc = p5.Vector.lerp(b, c, 0.5);
  const ca = p5.Vector.lerp(c, a, 0.5);
  sierpinski(a, ab, ca, d - 1);
  sierpinski(ab, b, bc, d - 1);
  sierpinski(ca, bc, c, d - 1);
}

function updateSpores() {
  const target = createVector(0, 10, -140);
  const pPos = createVector(px, py - 20, pz);
  for (let b of sporeCrowd) {
    const home = p5.Vector.sub(target, b.pos).setMag(0.05);
    b.vel.add(home);
    if (p5.Vector.dist(b.pos, pPos) < 95) {
      b.vel.add(p5.Vector.sub(b.pos, pPos).setMag(0.22));
    }
    b.vel.limit(2.3);
    b.pos.add(b.vel);
  }
}

function drawSpores() {
  noStroke();
  ambientMaterial(100, 255, 210);
  for (let b of sporeCrowd) {
    push(); translate(b.pos.x, b.pos.y, b.pos.z); sphere(2.5, 6, 4); pop();
  }
}

function updateEcho() {
  if (echoStunTimer > 0) return;
  echoT += 0.025;
  const ex = Math.sin(echoT) * 85;
  const ez = -130 + Math.cos(echoT * 0.7) * 70;
  const ey = 25 + Math.sin(echoT * 3) * 6;
  if (frameCount % 3 === 0) {
    echoHistory.push({ x: ex, y: ey, z: ez, ang: Math.atan2(Math.cos(echoT), -Math.sin(echoT * 0.7)) });
    if (echoHistory.length > 6) echoHistory.shift();
  }
  if (dist(px, pz, ex, ez) < 36) applyDamage(14);
}

function drawEcho() {
  noStroke();
  for (let i = 0; i < echoHistory.length; i++) {
    const p = echoHistory[i];
    const alpha = map(i, 0, Math.max(1, echoHistory.length - 1), 35, 185);
    const sc = map(i, 0, Math.max(1, echoHistory.length - 1), 0.75, 1.0);
    push();
    translate(p.x, p.y, p.z);
    rotateY(p.ang);
    scale(sc);
    fill(140, 220, 255, alpha);
    box(16, 40, 12);
    translate(0, -28, 0);
    sphere(9, 8, 6);
    pop();
  }
}

function updateSentinels() {
  for (let s of sentinels) {
    if (s.stun > 0) { s.stun--; continue; }
    const dP = dist(s.pos.x, s.pos.z, px, pz);
    let tx, tz, spd;
    if (dP < 190) { tx = px; tz = pz; spd = 2.0; }
    else {
      const wp = s.wps[s.wp];
      tx = wp[0]; tz = wp[1]; spd = 1.4;
      if (dist(s.pos.x, s.pos.z, tx, tz) < 16) s.wp = (s.wp + 1) % s.wps.length;
    }
    const ta = Math.atan2(tz - s.pos.z, tx - s.pos.x);
    s.angle += Math.atan2(Math.sin(ta - s.angle), Math.cos(ta - s.angle)) * 0.12;
    s.pos.x += Math.cos(ta) * spd;
    s.pos.z += Math.sin(ta) * spd;
    s.walk += spd * 0.11;

    for (let c of chapelCols) { let p = pushOut(s.pos.x, s.pos.z, c[0], c[1], 40); s.pos.x = p.x; s.pos.z = p.y; }
    let a = pushOut(s.pos.x, s.pos.z, 0, -30, 58); s.pos.x = a.x; s.pos.z = a.y;

    if (isLitByFlashlight(s.pos.x, s.pos.z, 260)) playEnemyBurn(dP, false);
    if (dP < 64) playEnemyAttack(dP);
    if (dP < 40) applyDamage(18);
  }
}

function drawSentinels() {
  noStroke();
  for (let s of sentinels) {
    const stunned = s.stun > 0;
    push();
    translate(s.pos.x, s.pos.y, s.pos.z);
    rotateY(-s.angle + Math.PI / 2);
    ambientMaterial(stunned ? color(75, 110, 145) : color(110, 32, 42));
    box(26, 48, 16);
    push(); translate(0, -34, 0); ambientMaterial(stunned ? color(90, 240, 255) : color(255, 50, 50)); sphere(11, 10, 8); pop();
    pop();
  }
}

function drawCoreBossMorph() {
  const phase = (Math.sin(frameCount * 0.04) + 1) * 0.5;
  push();
  translate(0, 10, -140);
  rotateY(frameCount * 0.025);
  rotateX(frameCount * 0.015);
  noFill();
  stroke(255, 70, 90);
  strokeWeight(2);
  const r = 34 + phase * 14;
  sphere(r, Math.floor(lerp(4, 16, phase)), Math.floor(lerp(3, 12, phase)));
  pop();
}

// ---------------- CAPA 2D (HUD, ECG B-SPLINE C2, PUZLES, PAUSA) ----------------
function drawHudOverlay() {
  const g = hudGfx;
  g.clear();

  // Panel superior izquierdo
  g.noStroke();
  g.fill(0, 185);
  g.rect(20, 20, 360, 102, 6);
  g.fill(80, 255, 160);
  g.textSize(15);
  g.text(`RP98 // ${charNames[selectedChar]} // CAM 0${activeCamZone}`, 34, 44);
  g.fill(215);
  g.textSize(12);
  g.text("WASD: Mover | E: Usar | F: Linterna | ESC: Pausa", 34, 68);
  g.text("P: Matriz 2D | C: Camara | 0-3: Shader | M: Audio", 34, 88);
  g.text(`Shader: ${shaderNames[activeShaderIdx]}`, 34, 108);

  // Panel superior derecho (Objetivo + Linterna)
  g.fill(0, 185);
  g.stroke(80, 255, 160);
  g.rect(W - 390, 20, 370, 95, 6);
  g.noStroke();
  g.fill(255, 210, 90);
  g.textSize(14);
  const obj = currentLevel === 1
    ? (isMatrixSolved() ? "CRUZA LA PUERTA DEL FONDO" : "PULSA P: PUZLE MATRICIAL")
    : currentLevel === 2
    ? (re4PuzzleSolved ? "CRUZA LA PUERTA DEL FONDO" : "ACERCATE AL ALTAR Y PULSA E")
    : `NODOS ${nodesActivated}/3 (E) | TIEMPO: ${Math.ceil(level3TimeLeftMs / 1000)}S`;
  g.text(`NIVEL ${currentLevel}/3 — ${obj}`, W - 375, 48);
  g.fill(flashCooldown <= 0 ? color(100, 245, 255) : color(255, 175, 60));
  g.text(flashCooldown <= 0 ? "LINTERNA (F): LISTA" : `RECARGA (F): ${(flashCooldown / 60).toFixed(1)}S`, W - 375, 76);
  g.fill(180);
  g.text(`PUNTAJE: ${scorePoints}`, W - 375, 100);

  if (levelBannerTimer > 0) {
    g.fill(0, 200);
    g.stroke(80, 255, 160);
    g.rect(W / 2 - 220, 130, 440, 44, 6);
    g.noStroke();
    g.fill(80, 255, 160);
    g.textAlign(CENTER, CENTER);
    g.textSize(18);
    g.text(levelBannerText, W / 2, 152);
    g.textAlign(LEFT, BASELINE);
  }

  drawECGBSpline2D(g, 35, H - 85, 260, 50);
  if (puzzleOpen) drawMatrixPuzzle2D(g);
  if (re4PuzzleOpen) drawRE4Puzzle2D(g);
  if (gamePaused) drawPause2D(g);

  blitHud(g);
}

function drawECGBSpline2D(g, x, y, w, h) {
  const stCol = playerHP > 65 ? g.color(80, 255, 130) : playerHP > 30 ? g.color(255, 210, 50) : g.color(255, 50, 50);
  const stTxt = playerHP > 65 ? "FINE" : playerHP > 30 ? "CAUTION" : "DANGER";
  g.fill(0, 190);
  g.stroke(stCol);
  g.rect(x - 10, y - h, w + 20, h * 2, 6);
  g.noStroke();
  g.fill(stCol);
  g.textSize(13);
  g.text(`STATUS: ${stTxt} (${playerHP}%)`, x, y - h + 18);

  if (!gamePaused) ecgPhase += playerHP > 65 ? 0.08 : playerHP > 30 ? 0.14 : 0.22;
  const basePy = [0, 0, 0, -0.18, 0.12, -0.92, 0.68, -0.28, 0.08, 0, 0, 0];
  const n = basePy.length;
  const ampBeat = 0.78 + 0.26 * Math.sin(ecgPhase);

  g.noFill();
  g.stroke(stCol);
  g.strokeWeight(2.5);
  g.strokeJoin(ROUND);
  g.beginShape();
  const steps = 20;
  for (let i = 0; i <= n - 4; i++) {
    const maxS = (i === n - 4) ? steps : steps - 1;
    for (let s = 0; s <= maxS; s++) {
      const t = s / steps;
      const b0 = Math.pow(1 - t, 3) / 6;
      const b1 = (3 * Math.pow(t, 3) - 6 * Math.pow(t, 2) + 4) / 6;
      const b2 = (-3 * Math.pow(t, 3) + 3 * Math.pow(t, 2) + 3 * t + 1) / 6;
      const b3 = Math.pow(t, 3) / 6;
      const u = (i + t) / (n - 3);
      const wave = Math.sin(ecgPhase * 1.3 + u * TWO_PI * 1.5) * 0.07 * Math.sin(u * PI);
      const sy = (b0 * basePy[i] + b1 * basePy[i + 1] + b2 * basePy[i + 2] + b3 * basePy[i + 3]) * ampBeat;
      g.vertex(x + u * w, y + (sy + wave) * h);
    }
  }
  g.endShape();
  g.strokeWeight(1);
}

function drawMatrixPuzzle2D(g) {
  g.fill(5, 10, 15, 225);
  g.noStroke();
  g.rect(0, 0, W, H);
  g.fill(255);
  g.textAlign(CENTER, CENTER);
  g.textSize(18);
  g.text("PUZLE MATRIZ 2D — Alinea la figura con el objetivo ROJO (FLECHAS / WASD | P salir)", W / 2, 110);

  // Forma objetivo en color ROJO (identidad sin rotación ni sesgado)
  g.push();
  g.translate(W / 2, H / 2);
  g.noFill();
  g.stroke(255, 65, 65, 190);
  g.strokeWeight(3);
  g.rect(-70, -70, 140, 140);
  g.line(-70, -70, 70, 70);
  g.pop();

  const solved = isMatrixSolved();
  if (solved && !matrixWasSolved) {
    matrixWasSolved = true;
    matrixCloseTimer = 45; // Se cierra automáticamente tras 0.75s
    playBeep(987, 0.25, "triangle", 0.22);
  }

  g.push();
  const c = Math.cos(puzzleRot), s = Math.sin(puzzleRot), sh = puzzleShear;
  g.applyMatrix(c + sh * s, s, -s + sh * c, c, W / 2, H / 2);
  g.noFill();
  g.stroke(solved ? g.color(80, 255, 160) : g.color(0, 240, 200));
  g.strokeWeight(3);
  g.rect(-70, -70, 140, 140);
  g.line(-70, -70, 70, 70);
  g.pop();

  if (solved) {
    g.fill(80, 255, 160);
    g.textSize(20);
    g.text("CERRADURA DESBLOQUEADA!", W / 2, H - 105);
  }
  g.textAlign(LEFT, BASELINE);
}

function drawRE4Puzzle2D(g) {
  g.fill(5, 8, 12, 230);
  g.noStroke();
  g.rect(0, 0, W, H);
  g.fill(230, 70, 70);
  g.textAlign(CENTER, CENTER);
  g.textSize(20);
  g.text("EMBLEMA DE LOS ILUMINADOS (RE4) — W/S: Anillo | A/D: Rotar | P: Cerrar", W / 2, 90);

  g.push();
  g.translate(W / 2, H / 2);
  for (let i = 0; i < 3; i++) {
    g.push();
    g.rotate(ringAngles[i]);
    const rad = 145 * (1 - i * 0.28);
    g.noFill();
    g.stroke(i === selectedRing ? g.color(80, 255, 160) : g.color(200, 45, 45));
    g.strokeWeight(3);
    g.ellipse(0, 0, rad * 2, rad * 2);
    for (let k = 0; k < 2; k++) {
      g.push();
      g.scale(k === 0 ? 1 : -1, 1);
      g.bezier(0, -rad * 0.2, rad * 0.6, -rad * 0.9, rad * 0.9, -rad * 0.1, rad * 0.35, rad * 0.65);
      g.pop();
    }
    g.fill(255, 200, 80);
    g.noStroke();
    g.triangle(0, -rad - 8, -6, -rad + 6, 6, -rad + 6);
    g.pop();
  }
  g.pop();

  const aligned = ringAngles.every(a => Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < 0.18);
  if (aligned && !re4PuzzleSolved) {
    re4PuzzleSolved = true;
    scorePoints += 1500;
    playBeep(987, 0.25, "triangle", 0.22);
  }
  if (re4PuzzleSolved) {
    g.fill(80, 255, 160);
    g.text("EMBLEMA ALINEADO — PUERTA DESBLOQUEADA", W / 2, H - 90);
  }
  g.textAlign(LEFT, BASELINE);
}

function drawPause2D(g) {
  g.fill(4, 8, 12, 205);
  g.noStroke();
  g.rect(0, 0, W, H);
  g.fill(12, 18, 24, 240);
  g.stroke(80, 255, 160);
  g.rect(W / 2 - 220, H / 2 - 140, 440, 280, 8);
  g.noStroke();
  g.textAlign(CENTER, CENTER);
  g.fill(255, 200, 90);
  g.textSize(20);
  g.text("PAUSA // PROTOCOLO EN ESPERA", W / 2, H / 2 - 95);
  g.textSize(18);
  for (let i = 0; i < pauseItems.length; i++) {
    g.fill(i === pauseCursor ? color(80, 255, 160) : color(200));
    g.text((i === pauseCursor ? "> " : "  ") + pauseItems[i], W / 2, H / 2 - 25 + i * 48);
  }
  g.textAlign(LEFT, BASELINE);
}

// ---------------- MENÚ, PERSONAJES, PUNTAJES Y FINALES ----------------
function drawMenu3D() {
  background(8, 10, 14);
  perspective(Math.PI / 3, W / H, 10, 5000);
  camera(0, 0, 340, 0, 0, 0, 0, 1, 0);
  ambientLight(45, 20, 20);
  pointLight(210, 40, 40, 120, -100, 220);
  push();
  translate(0, 10, 0);
  rotateY(frameCount * 0.012);
  noFill();
  stroke(210, 45, 45);
  strokeWeight(2.5);
  ellipse(0, 0, 180, 180);
  ellipse(0, 0, 120, 120);
  pop();

  const g = hudGfx;
  g.clear();
  g.textAlign(CENTER, CENTER);
  g.fill(220, 50, 50);
  g.textSize(42);
  g.text("RESIDENT PROTOCOL 98", W / 2, 110);
  g.fill(160);
  g.textSize(14);
  g.text("WEBGL EDITION // QR INSTANT PLAY", W / 2, 148);

  g.textSize(24);
  for (let i = 0; i < menuItems.length; i++) {
    g.fill(i === menuCursor ? color(80, 255, 160) : color(200));
    g.text((i === menuCursor ? "> " : "  ") + menuItems[i], W / 2, 330 + i * 58);
  }
  g.fill(255, 200, 90);
  g.textSize(15);
  g.text(`PERSONAJE ACTUAL: ${charNames[selectedChar]} (${charRoles[selectedChar]})`, W / 2, 540);
  g.fill(150);
  g.text("FLECHAS / W-S: Navegar | ENTER / A: Seleccionar | TOUCH arriba para movil", W / 2, H - 50);
  g.textAlign(LEFT, BASELINE);
  blitHud(g);
}

function drawCharSelect3D() {
  background(10, 14, 18);
  perspective(Math.PI / 3, W / H, 10, 5000);
  camera(0, -10, 175, 0, -5, 0, 0, 1, 0);
  ambientLight(95, 100, 110);
  directionalLight(255, 240, 220, -0.4, 0.5, -0.8);
  drawPlayerModel(selectedChar, 0, 15, 0, frameCount * 0.02, false);

  const g = hudGfx;
  g.clear();
  g.textAlign(CENTER, CENTER);
  g.fill(80, 255, 160);
  g.textSize(30);
  g.text("SELECCION DE PERSONAJE", W / 2, 85);
  g.fill(255, 210, 90);
  g.textSize(26);
  g.text(`<  ${charNames[selectedChar]} — ${charRoles[selectedChar]}  >`, W / 2, H - 125);
  g.fill(200);
  g.textSize(15);
  g.text("IZQ/DER: Cambiar | ENTER / ESC: Volver al Menu", W / 2, H - 70);
  g.textAlign(LEFT, BASELINE);
  blitHud(g);
}

function drawLeaderboard2D() {
  background(10, 12, 16);
  const g = hudGfx;
  g.clear();
  g.textAlign(CENTER, CENTER);
  g.fill(80, 255, 160);
  g.textSize(32);
  g.text("TABLERO DE PUNTAJES (WEB)", W / 2, 95);
  g.textSize(22);
  for (let i = 0; i < Math.min(6, highScores.length); i++) {
    const r = highScores[i];
    g.fill(i === 0 ? color(255, 220, 90) : color(225));
    g.text(`${i + 1}. ${r.name} — ${r.score} PTS — RANGO ${r.rank}`, W / 2, 200 + i * 50);
  }
  g.fill(255, 100, 100);
  g.textSize(16);
  g.text("ESC / ENTER: VOLVER AL MENU", W / 2, H - 70);
  g.textAlign(LEFT, BASELINE);
  blitHud(g);
}

function drawEndScreen(won) {
  background(won ? color(8, 16, 16) : color(18, 6, 8));
  const g = hudGfx;
  g.clear();
  g.textAlign(CENTER, CENTER);
  g.fill(won ? color(80, 255, 160) : color(255, 70, 70));
  g.textSize(36);
  g.text(won ? "PROTOCOLO COMPLETADO" : "PROTOCOLO FALLIDO", W / 2, 110);
  g.fill(230);
  g.textSize(22);
  g.text(won ? `TIEMPO: ${finalTimeSec.toFixed(1)}S | VIDA: ${playerHP}%` : gameOverReason, W / 2, 220);
  g.fill(255, 210, 90);
  g.text(`PUNTAJE: ${scorePoints}   |   RANGO RE: ${finalRank}`, W / 2, 275);

  if (won && !scoreSaved) {
    g.fill(80, 255, 160);
    g.text(`ESCRIBE 3 INICIALES: [ ${playerInitials.padEnd(3, "_")} ]`, W / 2, 355);
    g.fill(180);
    g.textSize(15);
    g.text("ENTER para guardar en puntaje local", W / 2, 400);
  }
  g.fill(200);
  g.textSize(16);
  g.text("ENTER o ESC: VOLVER AL MENU", W / 2, H - 70);
  g.textAlign(LEFT, BASELINE);
  blitHud(g);
}

function blitHud(g) {
  push();
  camera(0, 0, 500, 0, 0, 0, 0, 1, 0);
  ortho(-W / 2, W / 2, -H / 2, H / 2, -1000, 1000);
  resetMatrix();
  noLights();
  const gl = drawingContext;
  gl.disable(gl.DEPTH_TEST);
  image(g, -W / 2, -H / 2, W, H);
  gl.enable(gl.DEPTH_TEST);
  pop();
}

// ---------------- INTERACCIÓN Y AUDIO ----------------
function handleInteract() {
  if (re4PuzzleOpen) { re4PuzzleOpen = false; return; }
  if (currentLevel === 2 && dist(px, pz, 0, -30) < 120) {
    re4PuzzleOpen = true;
  } else if (currentLevel === 3) {
    for (let i = 0; i < coreNodes.length; i++) {
      const n = coreNodes[i];
      if (!n.on && dist(px, pz, n.x, n.z) < 90) {
        n.on = true;
        nodesActivated++;
        scorePoints += 400;
        playBeep(987, 0.2, "triangle", 0.2);
        if (nodesActivated >= coreNodes.length) {
          scorePoints += 1200;
          finishGame(true);
        } else {
          showBanner(`NODO ${nodesActivated} DE 3 ACTIVADO`);
        }
        return;
      }
    }
  }
}

function triggerFlashlightOverload() {
  if (flashCooldown > 0) return;
  flashCooldown = 360;
  flashActiveTimer = 22;
  playBeep(1320, 0.18, "sine", 0.22);
  if (currentLevel === 2) {
    for (let s of sentinels) {
      const d = dist(px, pz, s.pos.x, s.pos.z);
      if (d < 260) { s.stun = 240; playEnemyBurn(d, true); }
    }
  } else if (echoHistory.length > 0) {
    const ep = echoHistory[echoHistory.length - 1];
    if (dist(px, pz, ep.x, ep.z) < 260) echoStunTimer = 180;
  }
}

function isLitByFlashlight(ex, ez, maxD) {
  const dx = ex - px, dz = ez - pz;
  const d = Math.hypot(dx, dz);
  if (d < 1 || d > maxD) return false;
  const dot = (dx / d) * Math.cos(pAngle) + (dz / d) * Math.sin(pAngle);
  return dot >= Math.cos(flashActiveTimer > 0 ? Math.PI / 2.6 : Math.PI / 4.5);
}

function keyPressed() {
  unlockAudio();
  const k = key.toUpperCase();
  keysDown[k] = true;
  keysDown[key] = true;

  if (gameState === STATE_MENU) {
    if (keyCode === UP_ARROW || k === "W") menuCursor = (menuCursor + menuItems.length - 1) % menuItems.length;
    else if (keyCode === DOWN_ARROW || k === "S") menuCursor = (menuCursor + 1) % menuItems.length;
    else if (keyCode === ENTER) {
      if (menuCursor === 0) { resetCampaign(); gameState = STATE_PLAY; }
      else if (menuCursor === 1) gameState = STATE_CHAR;
      else if (menuCursor === 2) gameState = STATE_SCORES;
    }
    return;
  }
  if (gameState === STATE_CHAR) {
    if (keyCode === LEFT_ARROW || k === "A") selectedChar = (selectedChar + 3) % 4;
    else if (keyCode === RIGHT_ARROW || k === "D") selectedChar = (selectedChar + 1) % 4;
    else if (keyCode === ENTER || keyCode === ESCAPE) gameState = STATE_MENU;
    return;
  }
  if (gameState === STATE_SCORES) {
    if (keyCode === ENTER || keyCode === ESCAPE) gameState = STATE_MENU;
    return;
  }
  if (gameState === STATE_WIN || gameState === STATE_OVER) {
    if (gameState === STATE_WIN && !scoreSaved) {
      if (keyCode === BACKSPACE && playerInitials.length > 0) playerInitials = playerInitials.slice(0, -1);
      else if (keyCode === ENTER && playerInitials.length === 3) {
        saveScore(playerInitials, scorePoints, finalRank);
        scoreSaved = true;
      } else if (/^[A-Z0-9]$/.test(k) && playerInitials.length < 3) {
        playerInitials += k;
      }
    } else if (keyCode === ENTER || keyCode === ESCAPE) {
      gameState = STATE_MENU;
    }
    return;
  }

  if (gameState === STATE_PLAY) {
    if (gamePaused) {
      if (keyCode === ESCAPE) togglePause();
      else if (keyCode === UP_ARROW || k === "W") pauseCursor = (pauseCursor + 2) % 3;
      else if (keyCode === DOWN_ARROW || k === "S") pauseCursor = (pauseCursor + 1) % 3;
      else if (keyCode === ENTER) {
        if (pauseCursor === 0) togglePause();
        else if (pauseCursor === 1) resetCampaign();
        else { gamePaused = false; gameState = STATE_MENU; }
      }
      return;
    }
    if (keyCode === ESCAPE) {
      if (isAnyPuzzleOpen()) { puzzleOpen = false; re4PuzzleOpen = false; }
      else togglePause();
      return;
    }
    if (k === "P") {
      if (re4PuzzleOpen) re4PuzzleOpen = false;
      else if (currentLevel === 1) puzzleOpen = !puzzleOpen;
      return;
    }
    if (k === "E") { handleInteract(); return; }
    if (re4PuzzleOpen) {
      if (k === "W" || keyCode === UP_ARROW) selectedRing = (selectedRing + 2) % 3;
      if (k === "S" || keyCode === DOWN_ARROW) selectedRing = (selectedRing + 1) % 3;
      if (k === "A" || keyCode === LEFT_ARROW) ringAngles[selectedRing] -= 0.15;
      if (k === "D" || keyCode === RIGHT_ARROW) ringAngles[selectedRing] += 0.15;
      return;
    }
    if (puzzleOpen) {
      if (keyCode === LEFT_ARROW || k === "A") puzzleRot -= 0.1;
      if (keyCode === RIGHT_ARROW || k === "D") puzzleRot += 0.1;
      if (keyCode === UP_ARROW || k === "W") puzzleShear += 0.08;
      if (keyCode === DOWN_ARROW || k === "S") puzzleShear -= 0.08;
      return;
    }
    if (k === "F") triggerFlashlightOverload();
    if (k === "C") activeCamZone = activeCamZone === 2 ? 0 : 2;
    if (k === "M") { audioMuted = !audioMuted; updateBgmMute(); }
    if (["0", "1", "2", "3"].includes(key)) activeShaderIdx = int(key);
  }
}

function keyReleased() {
  keysDown[key.toUpperCase()] = false;
  keysDown[key] = false;
}

function togglePause() {
  if (!gamePaused) { gamePaused = true; pauseCursor = 0; pauseStartMs = millis(); }
  else { gameStartMs += millis() - pauseStartMs; lastTickMs = millis(); gamePaused = false; }
}

// ---------------- TEXTURAS PROCEDURALES ----------------
function makeTileTexture(sz) {
  const g = createGraphics(sz, sz); g.loadPixels();
  for (let y = 0; y < sz; y++) for (let x = 0; x < sz; x++) {
    const grid = (x % 32 < 2 || y % 32 < 2);
    const v = grid ? 20 : 55 + noise(x * 0.08, y * 0.08) * 35;
    g.set(x, y, color(v, v + 4, v + 8));
  }
  g.updatePixels(); return g;
}
function makeConcreteTexture(sz) {
  const g = createGraphics(sz, sz); g.loadPixels();
  for (let y = 0; y < sz; y++) for (let x = 0; x < sz; x++) {
    const v = constrain(68 + noise(x * 0.06, y * 0.06) * 55, 20, 140);
    g.set(x, y, color(v + 6, v, v - 4));
  }
  g.updatePixels(); return g;
}
function makeCircuitTexture(sz) {
  const g = createGraphics(sz, sz); g.loadPixels();
  for (let y = 0; y < sz; y++) for (let x = 0; x < sz; x++) {
    const tr = ((x % 16 === 0) || (y % 16 === 0)) && ((x + y) % 32 < 16);
    g.set(x, y, tr ? color(80, 255, 230) : color(20, 120, 115));
  }
  g.updatePixels(); return g;
}
function makeDoorTexture(sz) {
  const g = createGraphics(sz, sz); g.loadPixels();
  for (let y = 0; y < sz; y++) for (let x = 0; x < sz; x++) {
    const st = ((x + y) % 16 < 4 && y > sz * 0.82) ? 1.4 : 1.0;
    g.set(x, y, color((85 + noise(x * 0.1, y * 0.1) * 25) * st, 35, 35));
  }
  g.updatePixels(); return g;
}

// ---------------- PERSISTENCIA Y AUDIO WEB ----------------
function loadScores() {
  const raw = localStorage.getItem("rp98_scores");
  highScores = raw ? JSON.parse(raw) : [{ name: "ADA", score: 6300, rank: "A" }, { name: "CLD", score: 4900, rank: "B" }];
}
function saveScore(name, score, rank) {
  highScores.push({ name, score, rank });
  highScores.sort((a, b) => b.score - a.score);
  localStorage.setItem("rp98_scores", JSON.stringify(highScores));
}

function initAudioSystem() {
  ["menu", "explore", "boss"].forEach(k => {
    const a = new Audio(`audio/bgm_${k}.mp3`);
    a.loop = true; a.volume = 0.35;
    bgmTracks[k] = a;
  });
}
function unlockAudio() {
  if (!audioStarted) {
    audioStarted = true;
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  }
  if (audioCtx && audioCtx.state === "suspended") audioCtx.resume();
}
function updateBgmMute() {
  Object.values(bgmTracks).forEach(a => a.muted = audioMuted);
}
function updateAudioSystem() {
  if (!audioStarted || audioMuted) return;
  const desired = gameState === STATE_PLAY ? (currentLevel === 3 ? "boss" : "explore") : "menu";
  if (desired !== activeBgmKey) {
    Object.values(bgmTracks).forEach(a => { a.pause(); a.currentTime = 0; });
    activeBgmKey = desired;
    bgmTracks[desired].play().catch(() => {});
  }
  if (gameState === STATE_PLAY && !gamePaused) {
    const interval = playerHP > 65 ? 1150 : playerHP > 30 ? 750 : 460;
    if (millis() - lastEcgBeepMs >= interval) {
      lastEcgBeepMs = millis();
      playBeep(playerHP > 65 ? 880 : playerHP > 30 ? 660 : 520, 0.06, "sine", 0.08);
    }
  }
}
function playBeep(freq, dur, type, vol) {
  if (!audioCtx || audioMuted) return;
  const osc = audioCtx.createOscillator(), gain = audioCtx.createGain();
  osc.type = type; osc.frequency.value = freq;
  gain.gain.setValueAtTime(vol, audioCtx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + dur);
  osc.connect(gain); gain.connect(audioCtx.destination);
  osc.start(); osc.stop(audioCtx.currentTime + dur);
}
function playEnemyAttack(d) {
  if (d > 260 || millis() - lastAtkSfxMs < 420) return;
  lastAtkSfxMs = millis();
  playBeep(130, 0.14, "triangle", 0.22 * (1 - d / 260));
}
function playEnemyBurn(d, burst) {
  if (d > 260 || millis() - lastBurnSfxMs < (burst ? 120 : 300)) return;
  lastBurnSfxMs = millis();
  playBeep(burst ? 690 : 540, 0.11, "sawtooth", (burst ? 0.22 : 0.12) * (1 - d / 260));
}

// ---------------- CONTROLES TÁCTILES Y XBOX EN NAVEGADOR ----------------
function initTouchControls() {
  const ui = document.getElementById("touch-ui");
  const btn = document.getElementById("toggle-touch-btn");
  if ("ontouchstart" in window || navigator.maxTouchPoints > 0) ui.classList.remove("hidden");
  btn.addEventListener("click", () => ui.classList.toggle("hidden"));
  ui.querySelectorAll("button").forEach(b => {
    const code = b.dataset.key;
    b.addEventListener("pointerdown", e => {
      e.preventDefault(); unlockAudio();
      if (code === "SH") { activeShaderIdx = (activeShaderIdx + 1) % 4; return; }
      if (code === "ESC") { keyCode = ESCAPE; key = "Escape"; keyPressed(); return; }
      keysDown[code] = true;
      key = code;
      keyCode = code === "W" ? UP_ARROW : code === "S" ? DOWN_ARROW : code === "A" ? LEFT_ARROW : code === "D" ? RIGHT_ARROW : code.charCodeAt(0);
      keyPressed();
    });
    b.addEventListener("pointerup", () => { keysDown[code] = false; });
    b.addEventListener("pointercancel", () => { keysDown[code] = false; });
  });
}

function updateBrowserGamepad() {
  const pads = navigator.getGamepads ? navigator.getGamepads() : [];
  const pad = Array.from(pads).find(p => p && p.connected);
  gpConnected = !!pad;
  gpAxisX = 0; gpAxisY = 0;
  if (!pad) return;
  if (Math.abs(pad.axes[0]) > 0.25) gpAxisX = pad.axes[0];
  if (Math.abs(pad.axes[1]) > 0.25) gpAxisY = pad.axes[1];
  if (pad.buttons[12]?.pressed) gpAxisY = -1;
  if (pad.buttons[13]?.pressed) gpAxisY = 1;
  if (pad.buttons[14]?.pressed) gpAxisX = -1;
  if (pad.buttons[15]?.pressed) gpAxisX = 1;

  const btnMap = { 0: "E", 1: "ESC", 2: "F", 3: "P", 4: "C", 5: "SH", 9: "ESC" };
  Object.entries(btnMap).forEach(([idx, act]) => {
    const p = !!pad.buttons[idx]?.pressed;
    if (p && !gpPrevBtns[idx]) {
      unlockAudio();
      if (act === "SH") activeShaderIdx = (activeShaderIdx + 1) % 4;
      else if (act === "ESC") { keyCode = ESCAPE; key = "Escape"; keyPressed(); }
      else { key = act; keyCode = act === "E" && gameState !== STATE_PLAY ? ENTER : act.charCodeAt(0); keyPressed(); }
    }
    gpPrevBtns[idx] = p;
  });
}
