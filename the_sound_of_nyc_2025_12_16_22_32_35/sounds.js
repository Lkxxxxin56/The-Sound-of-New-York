// sounds.js
let piano; 
let sax; 
let guitar; 
let ambientSynth;
let reverb; 
let brushSynth;
let kichSynth;
let drumLoop;
let drumsEnabled = true;

function initializeAudio() {
  reverb = new Tone.Reverb(2.5).toDestination();
  ambientSynth = new Tone.Synth().connect(reverb);
  ambientSynth.volume.value = -12;
  
  piano = new Tone.Sampler({
    urls: {
      A1: "A1.mp3",
      A2: "A2.mp3",
      A3: "A3.mp3",
      A4: "A4.mp3",
      A5: "A5.mp3"
    },
    baseUrl: "https://tonejs.github.io/audio/salamander/",
    release: 0.4
  }).connect(reverb);
  
    const guitarFilter = new Tone.Filter(2200, "lowpass").toDestination();
    const guitarChorus = new Tone.Chorus(4, 2.5, 0.3).connect(guitarFilter).start();
    guitar = new Tone.PolySynth(Tone.AMSynth, {
    harmonicity: 2,
    oscillator: { type: "triangle" },
    modulation: { type: "square" },
    envelope: {
      attack: 0.01,
      decay: 0.25,
      sustain: 0.25,
      release: 0.4
    },
    modulationEnvelope: {
      attack: 0.01,
      decay: 0.2,
      sustain: 0.1,
      release: 0.2
    }
  }).connect(guitarChorus);
  
  const brushFilter = new Tone.Filter({
    type: "highpass",
    frequency: 4000,
    rolloff: -24
  }).connect(reverb);

  brushSynth = new Tone.NoiseSynth({
    noise: {
      type: "pink"
    },
    envelope: {
      attack: 0.005,
      decay: 0.25,
      sustain: 0.0,
      release: 0.4
    }
  }).connect(brushFilter);

  brushSynth.volume.value = -12;
  
  kickSynth = new Tone.MembraneSynth({
    pitchDecay: 0.02,
    octaves: 4,
    oscillator: { type: "sine" },
    envelope: {
      attack: 0.001,
      decay: 0.3,
      sustain: 0.0,
      release: 0.3
    }
  }).toDestination();
  kickSynth.volume.value = -10;

  drumLoop = new Tone.Loop((time) => {
    const quarter = Tone.Time("4n").toSeconds();
    const eighth  = Tone.Time("8n").toSeconds();

    // Beat 1 – quarter-like wash
    brushSynth.triggerAttackRelease("4n", time);

    // Beat 2  – eighth & eighth
    brushSynth.triggerAttackRelease("8n", time + quarter);
    brushSynth.triggerAttackRelease("8n", time + quarter + eighth);

    // Beat 3 – quarter
    brushSynth.triggerAttackRelease("4n", time + quarter * 2);

    // Beat 4 – eighth & eighth
    brushSynth.triggerAttackRelease("8n", time + quarter * 3);
    brushSynth.triggerAttackRelease("8n", time + quarter * 3 + eighth);

    // KICK LAYER 
    kickSynth.triggerAttackRelease("C2", "4n", time); // Beat 1
    kickSynth.triggerAttackRelease("C2", "4n", time + quarter * 2); // Beat 3
  }, "1m");
}


function updatePlayhead() {
  if (!isPlaying) return;
  
  // playhead velocity
  let prevPlayhead = playhead;
  playhead += (tempo / 60) * (1 / frameRate());
  
  // playhead reset after 4 bars
  if (playhead >= totalBeats) {
    playhead = 0;
    playedClouds.clear();
    playedBuildings.clear();
    playedTrains.clear();
  }
  // 1. Trigger sounds for clouds
  clouds.forEach((cloud) => {
  if (
    playhead >= cloud.beat &&
    prevPlayhead < cloud.beat &&
    !playedClouds.has(cloud.id)
  ) {
    ambientSynth.triggerAttackRelease(cloud.note, '2n');
    playedClouds.add(cloud.id);
  }
});

  // Trigger phrases for buildings
  buildings.forEach((building) => {
  if (
    playhead >= building.beat &&
    prevPlayhead < building.beat &&
    !playedBuildings.has(building.id)
  ) {
    playPhraseForBuilding(building);
    playedBuildings.add(building.id);
  }
});

  // Trigger chords for trains
  trains.forEach((train) => {
  if (
    playhead >= train.startBeat &&
    prevPlayhead <= train.startBeat &&
    !playedTrains.has(train.id)
  ) {
    playChordForTrain(train);
    playedTrains.add(train.id);
    }
  });

  // Draw playhead
  let playheadX = playhead * beatWidth;
  stroke(colors.warmOrange);
  strokeWeight(4);
  line(playheadX, 0, playheadX, canvasHeight);
}

// Play a short preview of the building's phrase
function playPhrasePreview(type) {
  if (!piano || !type || !type.phrase || type.phrase.length === 0) return;

  const notes = type.phrase;
  const durations = type.durations || [];
  const now = Tone.now();

  let t = now;

  for (let i = 0; i < notes.length; i++) {
    const note = notes[i];
    const dur = durations[i] || "8n";
    piano.triggerAttackRelease(note, dur, t);
    t += Tone.Time(dur).toSeconds();
  }
}

// Play full phrase when playhead hits the building
function playPhraseForBuilding(building) {
  const type = buildingTypes[building.typeKey];
  if (!piano || !type || !type.phrase || type.phrase.length === 0) return;

  const notes = type.phrase;
  const durations = type.durations || [];

  let t = Tone.now();

  for (let i = 0; i < notes.length; i++) {
    const note = notes[i];
    const dur = durations[i] || "8n"; // fallback
    piano.triggerAttackRelease(note, dur, t);
    t += Tone.Time(dur).toSeconds();
  }
}



function playChordForTrain(train) {
  const chord = chordTypes[train.chordKey] || chordTypes.C7;
  if (!guitar || !chord.notes) return;

  const now = Tone.now();
  guitar.triggerAttackRelease(chord.notes, "1n", now);
}


// button interactions
async function togglePlay() {
  const btn = document.getElementById('playBtn');

  if (!isPlaying) {
    await Tone.start();
    await Tone.loaded();

    Tone.Transport.bpm.value = tempo;

    // Start drums if enabled
    if (drumsEnabled && drumLoop) {
      drumLoop.start(0);
    }

    Tone.Transport.start();
    btn.textContent = '⏸ PAUSE';
    isPlaying = true;
  } else {
    Tone.Transport.stop();

    // Stop drums
    if (drumLoop) {
      drumLoop.stop(0);
    }

    btn.textContent = '▶ PLAY';
    isPlaying = false;
  }
}


