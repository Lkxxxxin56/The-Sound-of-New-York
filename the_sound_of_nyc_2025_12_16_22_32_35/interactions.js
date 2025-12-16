// interactions.js

function setupUIListeners() {
  document.getElementById('playBtn').addEventListener('click', togglePlay);
  document.getElementById('clearBtn').addEventListener('click', clearAll);
  // document.getElementById('layerSelect').addEventListener('change', (e) => {
  //   currentLayer = e.target.value;
  // });
  document.getElementById('tempoSlider').addEventListener('input', (e) => {
    tempo = parseInt(e.target.value);
    document.getElementById('tempoValue').textContent = tempo;
    Tone.Transport.bpm.value = tempo;
  });

  const buildingSelect = document.getElementById('buildingSelect');
  buildingSelect.addEventListener('change', (e) => {
    selectedBuildingType = e.target.value; 
  });
  
  const infoBtn = document.getElementById("infoBtn");
  const infoPanel = document.getElementById("infoPanel");

  if (infoBtn && infoPanel) {
    infoBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      infoPanel.hidden = !infoPanel.hidden;
    });

    document.addEventListener("click", () => {
      infoPanel.hidden = true;
    });

    infoPanel.addEventListener("click", (e) => e.stopPropagation());
  }


}

// helper to check 
function isBeatRangeFree(startBeat, lengthBeats, ignoreId = null) {
  const endBeat = startBeat + lengthBeats;
  for (let b of buildings) {
    if (ignoreId && b.id === ignoreId) continue;
    const bStart = b.beat;
    const bEnd = b.beat + b.lengthBeats;
    // intervals overlap if they intersect at all
    if (startBeat < bEnd && endBeat > bStart) {
      return false;
    }
  }
  return true;
}

function blockCanvasClicksOnUI() {
  const ui = document.getElementById("building-ui");
  if (!ui) return;

  const stopBubble = (e) => {
    e.stopPropagation();
  };

  ["pointerdown", "mousedown", "click"].forEach((evt) => {
    ui.addEventListener(evt, stopBubble);
  });

  ["touchstart", "touchend"].forEach((evt) => {
    ui.addEventListener(evt, stopBubble, { passive: true });
  });
}




function mousePressed() {
    if (document.getElementById("infoPanel") && !document.getElementById("infoPanel").hidden) return;
    const ui = document.getElementById("building-ui");
  if (ui) {
    const r = ui.getBoundingClientRect();
    const overUI =
      mouseX >= r.left && mouseX <= r.right &&
      mouseY >= r.top && mouseY <= r.bottom;
    if (overUI) return;
  }
  
  // ignore outside canvas
  if (
    mouseX < 0 || mouseX > canvasWidth ||
    mouseY < 0 || mouseY > canvasHeight
  ) return;

  const beat = floor(mouseX / beatWidth);

  const skylineTop    = canvasHeight / 4;
  const skylineBottom = 3 * canvasHeight / 4;

  // ---------- CLOUDS (top band) ----------
  if (mouseY < skylineTop) {
    addCloud();
    return;
  }

  // ---------- SKYLINE (middle band): drag or create buildings ----------
  if (mouseY >= skylineTop && mouseY < skylineBottom) {
    draggingBuilding = null;
    deleteCandidate = false;

    // 1) check if we clicked an existing building (from topmost)
    for (let i = buildings.length - 1; i >= 0; i--) {
      const b = buildings[i];
      if (
        mouseX >= b.x && mouseX <= b.x + b.width &&
        mouseY >= b.y && mouseY <= b.y + b.height
      ) {
        draggingBuilding = b;
        dragOffsetX = mouseX - b.x;
        originalBeat = b.beat;
        return; // don't create a new one
      }
    }

    // 2) no building clicked → create a new building
    addBuilding(beat);
    return;
  }

  // ---------- SUBWAY (bottom band): chord arrows ----------
  const sectionTop = skylineBottom;          // = 3 * canvasHeight / 4
  const sectionHeight = canvasHeight / 4;
  const trainHeight = sectionHeight * 0.4;
  const y = sectionTop + sectionHeight * 0.3;

  // Only care about clicks in the subway region
  if (mouseY < sectionTop) return;

  trains.forEach((train) => {
    const x = train.startBeat * beatWidth;
    const width = train.lengthBeats * beatWidth;

    const cx = x + width / 2;
    const cy = y + trainHeight / 2;
    const labelDiameter = trainHeight * 0.7;

    // Arrow centers (match drawTrains)
    const upX = cx;
    const upY = cy - labelDiameter * 0.9;
    const downX = cx;
    const downY = cy + labelDiameter * 0.9;

    // Clickable box around each arrow
    const boxSize = labelDiameter * 0.6;

    const inUp =
      mouseX >= upX - boxSize / 2 &&
      mouseX <= upX + boxSize / 2 &&
      mouseY >= upY - boxSize / 2 &&
      mouseY <= upY + boxSize / 2;

    const inDown =
      mouseX >= downX - boxSize / 2 &&
      mouseX <= downX + boxSize / 2 &&
      mouseY >= downY - boxSize / 2 &&
      mouseY <= downY + boxSize / 2;

    if (inUp || inDown) {
      const currentIndex = chordOrder.indexOf(train.chordKey);
      if (currentIndex === -1) return;

      if (inUp) {
        const nextIndex = (currentIndex + 1) % chordOrder.length;
        train.chordKey = chordOrder[nextIndex];
      } else if (inDown) {
        const prevIndex =
          (currentIndex - 1 + chordOrder.length) % chordOrder.length;
        train.chordKey = chordOrder[prevIndex];
      }
    }
  });
}


function mouseDragged() {
  if (!draggingBuilding) return;

  const skylineTop    = canvasHeight / 4;
  const skylineBottom = 3 * canvasHeight / 4;

  // if dragging far below or above skyline → mark for deletion
  const outsideSkyline = (mouseY < skylineTop - 20) ||
                         (mouseY > skylineBottom + 20) ||
                         (mouseX < -20) ||
                         (mouseX > canvasWidth + 20);
  deleteCandidate = outsideSkyline;

  if (deleteCandidate) {
    return;
  }

  // compute tentative snapped beat from mouse position
  const lengthBeats = draggingBuilding.lengthBeats;
  let newBeat = floor((mouseX - dragOffsetX) / beatWidth);

  // clamp to timeline bounds
  newBeat = constrain(newBeat, 0, totalBeats - lengthBeats);

  // check overlap with other buildings
  if (!isBeatRangeFree(newBeat, lengthBeats, draggingBuilding.id)) {
    // if overlapping, don't move (you could also search for nearest free)
    return;
  }

  // update position if valid
  draggingBuilding.beat = newBeat;
  draggingBuilding.x = newBeat * beatWidth;
}

function mouseReleased() {
  if (!draggingBuilding) return;

  if (deleteCandidate) {
    // delete this building
    const idToRemove = draggingBuilding.id;
    buildings = buildings.filter(b => b.id !== idToRemove);
    playedBuildings.delete(idToRemove); // optional clean-up
  }

  draggingBuilding = null;
  deleteCandidate = false;
  originalBeat = null;
}

function addCloud(beat) {
  const notes = ['Bb5', 'C6', 'Eb6', 'F6', 'G6'];
  const picked = random(notes);
  clouds.push({
    x: mouseX,
    y: mouseY,
    beat: floor(mouseX / beatWidth),
    note: picked,
    id: Date.now()
  });
  ambientSynth.triggerAttackRelease(picked, '2n'); // immediate sound preview
}


function addBuilding(beat) {
  const typeKey = selectedBuildingType;
  const type = buildingTypes[typeKey];
  if (!type) return;

  const skylineTop    = canvasHeight / 4;
  const skylineBottom = 3 * canvasHeight / 4;

  const lengthBeats = type.beats;
  const widthPx     = lengthBeats * beatWidth;

  if (!isBeatRangeFree(beat, lengthBeats)) {
    showMessage("Cannot place a building here");
    return;
  }

  let heightPx;
  if (type.img && type.img.width > 0) {
    const aspect = type.img.height / type.img.width;
    heightPx = widthPx * aspect;
  } else {
    heightPx = type.height || 100;
  }

  const x = beat * beatWidth;
  const y = skylineBottom - heightPx -5;

  const building = {
    x,
    y,
    width: widthPx,
    height: heightPx,
    beat,
    lengthBeats,
    typeKey,
    id: Date.now()
  };

  buildings.push(building);
  playPhrasePreview(type);
}

function addTrain(beat) {
  const lengthBeats = 4;
  trains.push({
    startBeat: beat,
    lengthBeats: lengthBeats,
    chordKey: 'C7',    // default
    id: Date.now()
  });
}





function clearAll() {
  clouds = [];
  buildings = [];
  trains = [];
  playedBuildings.clear();
  playedTrains.clear();
  resetTrainsToDefault();
}
