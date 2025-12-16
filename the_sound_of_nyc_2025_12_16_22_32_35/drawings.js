// drawing.js

// Melodic line
// How many pixels the line moves per semitone (E → F = 1 semitone = this many px)
const melodyPxPerSemitone = 6;
// Main line thickness
const melodyStroke = 4;
// Glow thickness behind the line
const melodyGlow = 10;
// Vertical offset from the top of the skyline band (baseline when no building is present)
const melodyBaselineOffset = 55;
// Pulse dot sizes (follows playhead)
const melodyPulseSize = 10;
const melodyPulseGlow = 30;
const waveAmp = 5; // wave height in px (try 5–14)
const waveFreq = 0.03; // wave frequency across x (smaller = wider waves)
const waveSpeed = -0.03; // wave animation speed
const waveStep = 5; // px between samples (smaller = smoother)


// --- General drawings ---
function drawBackground() {
  image(bg, 0, 0, canvasWidth, canvasHeight);
  fill(0, 150);  // black with transparency
  noStroke();
  rect(0, 0, canvasWidth, canvasHeight);
}

function drawLayerBoundaries() {
  stroke(colors.cream);
  strokeWeight(3);
  line(0, canvasHeight / 4, canvasWidth, canvasHeight / 4);
  line(0, 3 * canvasHeight / 4, canvasWidth, 3 * canvasHeight / 4);
}

function drawBeatGrid() {
  stroke(255, 255, 255, 40);
  strokeWeight(1);
  for (let i = 0; i <= totalBeats; i++) {
    let x = i * beatWidth;
    line(x, 0, x, canvasHeight);
  }
}

function drawLayerLabels() {
  const skyTop = 0;
  const skyH = canvasHeight / 4;

  const skylineTop = canvasHeight / 4;
  const skylineH = canvasHeight / 2;

  const subwayTop = 3 * canvasHeight / 4;
  const subwayH = canvasHeight / 4;

  // Styling
  textAlign(LEFT, CENTER);
  textFont("courier");
  noStroke();

  // A helper for consistent label+instruction rendering
  function layerText(icon, title, instruction, x, y) {
    // Title
    fill(249, 245, 237, 235);
    textStyle(BOLD);
    textSize(16);
    text(`${icon} ${title}`, x, y);

    // Instruction (smaller, lighter)
    textStyle(NORMAL);
    textSize(13);
    fill(249, 245, 237, 180);
    text(instruction, x + 100, y); 
  }

  // Place each label near left side of its band
  layerText(
    "☁",
    "CLOUDS",
    "Click in the sky to add soft ambient clouds of random pitches.",
    14,
    skyTop + skyH * 0.1
  );

  layerText(
    "◼",
    "SKYLINE",
    "Choose a building, click to place, \ndrag to move, drag out to delete.",
    14,
    skylineTop + skylineH * 0.1
  );

  layerText(
    "═",
    "SUBWAY",
    "Click ▲/▼ on trains to change chords.",
    14,
    subwayTop + subwayH * 0.1
  );

  textStyle(NORMAL);
}

// --- 1. Clouds --- 
function drawClouds() {
  noStroke();
  clouds.forEach((cloud, idx) => {
    let drift = sin(frameCount * 0.01 + idx) * 20;
    fill(colors.cream);
    for (let i = 0; i < 5; i++) {
      ellipse(
        cloud.x + drift + i * 15,
        cloud.y + sin(frameCount * 0.02 + i) * 5,
        30 + i * 10,
        20 + i * 5
      );
    }
  });
}

// --- 2. Buildings --- 
function drawBuildings() {
  buildings.forEach((building) => {
    const type = buildingTypes[building.typeKey] || buildingTypes.empire;

    const isActive = isPlaying &&
      playhead >= building.beat &&
      playhead < building.beat + building.lengthBeats;

    if (type.img) {
      if (isActive) {
        push();
        noStroke();
        fill(255, 255, 200, 60);
        rect(building.x - 4, building.y - 4,
             building.width + 8, building.height + 8, 6);
        pop();
      }

      image(type.img, building.x, building.y, building.width, building.height);
    } else {
      // fallback: old rectangle style if image missing
      fill(isActive ? color(colors.warmOrange) : color(colors.deepPurple));
      stroke(colors.cream);
      strokeWeight(2);
      rect(building.x, building.y, building.width, building.height);
    }
  });
}

function durToBeats(dur) {
  // beats relative to quarter note
  return Tone.Time(dur).toSeconds() / Tone.Time("4n").toSeconds();
}

function buildMelodyPoints() {
  const skylineTop = canvasHeight / 4;
  const skylineBottom = 3 * canvasHeight / 4;
  const baseY = canvasHeight/2;

  // start at baseline
  const pts = [{ x: 0, y: baseY }];

  // sort buildings left to right by beat
  const sorted = [...buildings].sort((a, b) => a.beat - b.beat);

  let beatCursor = 0;

  for (const b of sorted) {
    const type = buildingTypes[b.typeKey];
    if (!type?.phrase?.length) continue;

    const notes = type.phrase;
    const durs = type.durations || [];

    const buildingStartBeat = b.beat;
    const buildingBeats = b.lengthBeats ?? type.beats; // use your placed building width
    const startX = buildingStartBeat * beatWidth;
    const endX = startX + buildingBeats * beatWidth;

    // 1) flat gap until building starts
    if (buildingStartBeat > beatCursor) {
      pts.push({ x: startX, y: baseY });
      beatCursor = buildingStartBeat;
    }

    // 2) compute phrase timing inside the building width
    // reference pitch = first note in phrase (keeps each building mountain “self-contained” + symmetric phrases look symmetric)
    const refMidi = noteToMidi(notes[0]);

    let localBeat = 0;

    for (let i = 0; i < notes.length; i++) {
      const dur = durs[i] || "8n";
      const db = durToBeats(dur);

      const midi = noteToMidi(notes[i]);
      const semitoneDiff = midi - refMidi;

      // higher pitch => higher peak => smaller y
      const y = baseY - semitoneDiff * melodyPxPerSemitone;

      // point at CENTER of the note duration (makes “mountains”)
      const x = startX + (localBeat + db / 2) * beatWidth;

      pts.push({ x, y });

      localBeat += db;
    }

    // 3) finish building: connect back to baseline at building end
    pts.push({ x: endX, y: baseY });

    beatCursor = buildingStartBeat + buildingBeats;
  }

  // finish the rest flat
  pts.push({ x: totalBeats * beatWidth, y: baseY });

  // Clamp inside skyline band so it never draws outside
  for (const p of pts) {
    p.y = constrain(p.y, skylineTop + 10, skylineBottom - 10);
  }

  return pts;
}

function drawMelodyLine() {
  const pts = buildMelodyPoints();
  if (pts.length < 2) return;

  push();
  noFill();

  // --- 1) Draw the "carrier" melody line (thin, subtle) ---
  stroke(255, 255, 255, 90);
  strokeWeight(2);
  beginShape();
  for (const p of pts) vertex(p.x, p.y);
  endShape();

  // --- 2) Draw the waveform riding on top of the melody line ---
  // glow
  stroke(255, 255, 255, 60);
  strokeWeight(melodyGlow);
  beginShape();
  for (let x = 0; x <= totalBeats * beatWidth; x += waveStep) {
    const baseY = sampleYOnPolyline(pts, x);
    const y = baseY + sin(frameCount * waveSpeed + x * waveFreq) * waveAmp;
    vertex(x, y);
  }
  endShape();

  // main waveform
  stroke(255, 255, 255, 220);
  strokeWeight(melodyStroke);
  beginShape();
  for (let x = 0; x <= totalBeats * beatWidth; x += waveStep) {
    const baseY = sampleYOnPolyline(pts, x);
    const y = baseY + sin(frameCount * waveSpeed + x * waveFreq) * waveAmp;
    vertex(x, y);
  }
  endShape();

  // --- 3) Pulse dot follows waveform (not just carrier) ---
  const xPlay = playhead * beatWidth;
  const baseYPlay = sampleYOnPolyline(pts, xPlay);
  const yPlay = baseYPlay + sin(frameCount * waveSpeed + xPlay * waveFreq) * waveAmp;

  noStroke();
  fill(255, 255, 255, 40);
  circle(xPlay, yPlay, 26);
  fill(255, 255, 255, 220);
  circle(xPlay, yPlay, 10);

  pop();
}



// --- 3. Trains --- 
function drawTrains() {
  const sectionTop = 3 * canvasHeight / 4;
  const sectionHeight = canvasHeight / 4;
  const trainHeight = sectionHeight * 0.4;
  const y = sectionTop + sectionHeight * 0.3;

  trains.forEach((train) => {
    const chordName = train.chordKey || 'C7';
    const chord = chordTypes[chordName] || chordTypes.C7;

    const x = train.startBeat * beatWidth;
    const width = train.lengthBeats * beatWidth;

    const isActive = isPlaying &&
      playhead >= train.startBeat &&
      playhead < train.startBeat + train.lengthBeats;

    // Train body as chord bar
    fill(color(0, 200));
    stroke(colors.richBlue);
    strokeWeight(2);
    rect(x, y, width, trainHeight, 12);

    // Windows (purely visual)
    fill(isActive ? color(colors.goldenYellow) : color(colors.deepPurple));
    noStroke();
    const windowCount = max(1, floor(width / 40));
    for (let i = 0; i < windowCount; i++) {
      rect(x + 10 + i * 40, y + 8, 25, trainHeight * 0.4, 4);
    }

    // NYC-style chord circle
    const cx = x + width / 2;
    const cy = y + trainHeight / 2;
    const labelDiameter = trainHeight * 0.5;

    let labelColor = '#ffffff';
    if (chordName === 'C7') labelColor = '#1976d2';   // blue
    else if (chordName === 'F7') labelColor = '#fb8c00'; // orange
    else if (chordName === 'G7') labelColor = '#43a047'; // green

    fill(labelColor);
    stroke(colors.cream);
    strokeWeight(1.5);
    circle(cx, cy, labelDiameter);

    // Chord letter
    fill(colors.cream);
    noStroke();
    textAlign(CENTER, CENTER);
    textSize(labelDiameter * 0.5);
    textFont("courier");
    const chordLetter = chordName.charAt(0);
    text(chordLetter, cx, cy);

    // Up/down arrows (just visuals; clicking handled in mousePressed)
    fill(colors.cream);
    textSize(12);
    text("▲", cx, cy - labelDiameter * 0.9);
    text("▼", cx, cy + labelDiameter * 0.9);
  });
}

function drawMessages() {
  const now = millis();
  const x = canvasWidth / 2;
  let y = canvasHeight/3 + 25;

  textAlign(CENTER, CENTER);
  textSize(14);
  textStyle(BOLD);

  for (let i = uiMessages.length - 1; i >= 0; i--) {
    const msg = uiMessages[i];
    const elapsed = now - msg.startTime;

    if (elapsed > msg.duration) {
      uiMessages.splice(i, 1);
      continue;
    }

    // Fade in/out
    const alpha = map(
      elapsed,
      0, msg.duration,
      220, 0
    );

    // Background pill
    noStroke();
    fill(0, 0, 0, alpha * 0.6);
    rectMode(CENTER);
    rect(x, y, textWidth(msg.text) + 24, 28, 14);

    // Text
    fill(255, alpha);
    text(msg.text, x, y);

    y += 32; // stack messages if multiple
  }

  rectMode(CORNER);
  textStyle(NORMAL);
}
