// globals.js

// Canvas settings
let canvasWidth, canvasHeight;
let beatWidth;
const totalBeats = 16;
let bg;
let uiMessages = [];

// Musical elements storage
let clouds = [];
let buildings = [];
let trains = [];

// Playback state
let isPlaying = false;
let playhead = 0;
//let currentLayer = 'clouds';
let tempo = 100;

// Track which elements have already played in this loop
let playedClouds = new Set();
let playedBuildings = new Set();
let playedTrains = new Set();

// Subway chords selection
const chordTypes = {
  C7: {
    name: "C",
    color: "#ffb74d",
    notes: ["C3", "Bb3", "Eb4", "G4"],
  },
  F7: {
    name: "F",
    color: "#4db6ac",
    notes: ["F3", "Eb4", "A3", "C4"],
  },
  G7: {
    name: "G",
    color: "#ba68c8",
    notes: ["G3", "F4", "B3", "D4"],
  },
};
const chordOrder = ["C7", "F7", "G7"];

// Skyline buildings selection
let draggingBuilding = null;
let dragOffsetX = 0;
let originalBeat = null;
let deleteCandidate = false;
const palette = {
  x: 16,
  y: 0,
  w: 180,
  itemH: 44,
  pad: 10,
};

const buildingTypes = {
  empire: {
    label: "Empire State Building",
    beats: 1,
    phrase: ["Eb4", "Eb5", "Eb4"],
    durations: ["16n", "16n", "8n"],
    img: null,
  },

  liberty: {
    label: "Statue of Liberty",
    beats: 1,
    phrase: ["G4", "F#4", "F4", "Eb4"],
    durations: ["16n", "16n", "16n", "16n"],
    img: null,
  },

  stpatrick: {
    label: "St. Patrick's Cathedral",
    beats: 2,
    phrase: ["Eb5", "Bb5", "F5", "F#5", "F5", "Bb5", "Eb5"],
    durations: ["16n", "16n", "16n", "8n", "16n", "16n", "16n"],

    img: null,
  },

  arch: {
    label: "Washington Square Arch",
    beats: 2,
    phrase: ["F#3", "G3", "Bb3", "C4", "Bb3", "G3", "F#3"],
    durations: ["16n", "16n", "16n", "8n", "16n", "16n", "16n"],
    img: null,
  },
};

const buildingTypeKeys = ["empire", "liberty", "stpatrick", "arch"];
let selectedBuildingType = "empire";
function noteToMidi(note) {
  return Tone.Frequency(note).toMidi();
}
function sampleYOnPolyline(points, xQuery) {
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i],
      b = points[i + 1];
    if ((xQuery >= a.x && xQuery <= b.x) || (xQuery >= b.x && xQuery <= a.x)) {
      const t = (xQuery - a.x) / (b.x - a.x || 1e-6);
      return lerp(a.y, b.y, constrain(t, 0, 1));
    }
  }
  return points.length ? points[points.length - 1].y : 0;
}

// New Yorker inspired color palette
const colors = {
  deepPurple: "#2d1f6e",
  richBlue: "#1a1464",
  skyBlue: "#6b9bd1",
  warmOrange: "#ffa726",
  goldenYellow: "#ffd54f",
  cream: "#f9f5ed",
  darkBrown: "#5d4e37",
  lightTan: "#e8dcc4",
};

// sketch.js

function preload() {
  bg = loadImage("bg.png");
  buildingTypes.empire.img = loadImage("img/empire.png");
  buildingTypes.liberty.img = loadImage("img/liberty.png");
  buildingTypes.stpatrick.img = loadImage("img/stpatrick.png");
  buildingTypes.arch.img = loadImage("img/arch.png");
}

function setup() {
  const topUI = document.querySelector(".header")?.offsetHeight || 0;
  const controlsUI = document.querySelector(".controls")?.offsetHeight || 0;
  const padding = 40; // poster padding/margins

  canvasWidth = min(windowWidth - padding * 2, 1200); // cap so it doesn't get huge
  canvasHeight = min(windowHeight - topUI - controlsUI - padding * 2, 600);
  canvasHeight = min(canvasHeight, canvasWidth * 0.58);
  beatWidth = canvasWidth / totalBeats;

  let c = createCanvas(canvasWidth, canvasHeight);
  c.parent("canvas-container");

  initializeAudio();
  setupUIListeners();
  blockCanvasClicksOnUI();
}

function windowResized() {
  resizeCanvas(canvasWidth, canvasHeight);
}

function draw() {
  drawBackground();
  drawLayerBoundaries();
  drawBeatGrid();
  drawClouds();
  drawBuildings();
  drawTrains();
  updatePlayhead();
  drawMelodyLine();
  drawLayerLabels();
  drawMessages();
}

function showMessage(text, duration = 2500) {
  uiMessages.push({
    text: text,
    startTime: millis(),
    duration: duration,
  });
}

function resetTrainsToDefault() {
  trains = [
    { startBeat: 0, lengthBeats: 4, chordKey: "C7", id: "bar1" },
    { startBeat: 4, lengthBeats: 4, chordKey: "F7", id: "bar2" },
    { startBeat: 8, lengthBeats: 4, chordKey: "G7", id: "bar3" },
    { startBeat: 12, lengthBeats: 4, chordKey: "C7", id: "bar4" },
  ];
}

// call once so trains exist as default
resetTrainsToDefault();
