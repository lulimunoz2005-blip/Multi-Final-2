import {
  FilesetResolver,
  HandLandmarker
} from "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.22";

const sections = [
  { id: "tools", title: "Tools", level: "LEVEL 01 · TOOLSMITH" },
  { id: "projects", title: "Projects", level: "LEVEL 02 · BUILDER" },
  { id: "connections", title: "Connections", level: "LEVEL 03 · CONNECTOR" },
  { id: "skills", title: "Skills", level: "LEVEL 04 · PLAYER UP" },
  { id: "final", title: "Final Level", level: "LEVEL 05 · DESIGNER" }
];

const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];

const introView = $("#intro-view");
const gameView = $("#game-view");
const startButton = $("#start-button");
const cameraButton = $("#camera-button");
const cameraVideo = $("#camera-video");
const cameraPlaceholder = $("#camera-placeholder");
const cameraTitle = $("#camera-title");
const cameraMessage = $("#camera-message");
const handCursor = $("#hand-cursor");

const hubPanel = $("#hub-panel");
const contentPanel = $("#content-panel");
const sectionTitle = $("#section-title");
const sectionKicker = $("#section-kicker");
const sectionIndex = $("#section-index");
const levelLabel = $("#level-label");
const screenHint = $("#screen-hint");
const backButton = $("#back-button");

const slides = $$("#slides .slide");
const stationButtons = $$(".station-button");

let currentSectionIndex = 0;
let currentSlideIndex = 0;
let activeSection = null;
let gameStarted = false;
let handLandmarker = null;
let cameraStream = null;
let lastVideoTime = -1;
let pinchWasActive = false;
let crankActive = false;
let previousCrankAngle = null;
let crankAngleTotal = 0;
let lastCrankStep = 0;

const visited = new Set();

function updateProgress() {
  const count = visited.size;
  const percent = (count / sections.length) * 100;

  $("#progress-label").textContent = `${count} / 5 SECCIONES`;
  $("#progress-fill").style.width = `${percent}%`;
  $("#progress-track").setAttribute("aria-valuenow", String(count));
  $("#xp-label").textContent = `${String(count * 200).padStart(3, "0")} XP`;

  $("#unlock-banner").hidden = count !== sections.length;

  if (count === sections.length) {
    levelLabel.textContent = "LEVEL MAX · DESIGNER UNLOCKED";
  }
}

function selectSection(index) {
  currentSectionIndex = (index + sections.length) % sections.length;
  stationButtons.forEach((button, buttonIndex) => {
    button.classList.toggle("is-selected", buttonIndex === currentSectionIndex);
  });
}

function enterSection(id) {
  const section = sections.find((item) => item.id === id);
  if (!section) return;

  activeSection = section;
  currentSlideIndex = 0;
  visited.add(section.id);

  introView.hidden = true;
  gameView.hidden = false;
  hubPanel.hidden = true;
  contentPanel.hidden = false;
  backButton.hidden = false;
  sectionTitle.textContent = section.title;
  sectionKicker.textContent = `${section.level} · PLAYER 01`;
  sectionIndex.textContent = `${String(sections.indexOf(section) + 1).padStart(2, "0")} / 05`;
  levelLabel.textContent = section.level;
  screenHint.textContent = "Gira la manivela con un movimiento circular o usa los controles de contenido.";

  selectSection(sections.indexOf(section));
  showSlide(0);
  updateProgress();
}

function showHub() {
  activeSection = null;
  introView.hidden = true;
  gameView.hidden = false;
  hubPanel.hidden = false;
  contentPanel.hidden = true;
  backButton.hidden = true;
  sectionTitle.textContent = "Tu recorrido empieza aquí";
  sectionKicker.textContent = "SELECT YOUR LEVEL";
  sectionIndex.textContent = "00 / 05";
  screenHint.textContent = "Apunta a una estación y haz una pinza para entrar.";
  levelLabel.textContent = "LEVEL 01 · EXPLORER";
  updateProgress();
}

function showSlide(index) {
  if (!activeSection) return;

  const sectionSlides = slides.filter((slide) => slide.dataset.section === activeSection.id);
  if (!sectionSlides.length) return;

  currentSlideIndex = (index + sectionSlides.length) % sectionSlides.length;

  sectionSlides.forEach((slide, slideIndex) => {
    slide.hidden = slideIndex !== currentSlideIndex;
  });

  $("#slide-counter").textContent =
    `${String(currentSlideIndex + 1).padStart(2, "0")} / ${String(sectionSlides.length).padStart(2, "0")}`;

  $("#previous-slide").disabled = sectionSlides.length < 2;
  $("#next-slide").disabled = sectionSlides.length < 2;
}

function changeSlide(direction) {
  if (!activeSection) return;
  showSlide(currentSlideIndex + direction);
}

function startGame() {
  gameStarted = true;
  introView.hidden = true;
  gameView.hidden = false;
  showHub();
}

startButton.addEventListener("click", startGame);

stationButtons.forEach((button, index) => {
  button.addEventListener("pointerenter", () => selectSection(index));
  button.addEventListener("click", () => enterSection(button.dataset.section));
});

$("#joystick-left").addEventListener("click", () => selectSection(currentSectionIndex - 1));
$("#joystick-right").addEventListener("click", () => selectSection(currentSectionIndex + 1));
$("#joystick-select").addEventListener("click", () => {
  enterSection(sections[currentSectionIndex].id);
});

$("#previous-slide").addEventListener("click", () => changeSlide(-1));
$("#next-slide").addEventListener("click", () => changeSlide(1));
$("#crank-previous").addEventListener("click", () => changeSlide(-1));
$("#crank-next").addEventListener("click", () => changeSlide(1));
backButton.addEventListener("click", showHub);

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && activeSection) {
    showHub();
    return;
  }

  if (event.key === "ArrowLeft") {
    event.preventDefault();
    activeSection ? changeSlide(-1) : selectSection(currentSectionIndex - 1);
  }

  if (event.key === "ArrowRight") {
    event.preventDefault();
    activeSection ? changeSlide(1) : selectSection(currentSectionIndex + 1);
  }

  if (event.key === "Enter" && !activeSection && gameStarted) {
    enterSection(sections[currentSectionIndex].id);
  }
});

function setCameraMessage(title, message, isError = false) {
  cameraTitle.textContent = title;
  cameraMessage.textContent = message;
  document.body.classList.toggle("camera-error", isError);
}

async function activateCamera() {
  cameraButton.disabled = true;
  cameraButton.textContent = "INICIANDO…";
  setCameraMessage("INICIANDO CÁMARA", "Solicitando permiso y cargando el detector de manos…");

  try {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error("Este navegador no permite acceso a la cámara. Usa localhost o HTTPS.");
    }

    cameraStream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: {
        facingMode: "user",
        width: { ideal: 640 },
        height: { ideal: 480 }
      }
    });

    cameraVideo.srcObject = cameraStream;
    await cameraVideo.play();

    const vision = await FilesetResolver.forVisionTasks(
      "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.22/wasm"
    );

    handLandmarker = await HandLandmarker.createFromOptions(vision, {
      baseOptions: {
        modelAssetPath:
          "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task",
        delegate: "GPU"
      },
      runningMode: "VIDEO",
      numHands: 1
    });

    cameraPlaceholder.hidden = true;
    cameraButton.textContent = "CÁMARA ACTIVA";
    cameraButton.disabled = true;
    setCameraMessage(
      "MANO DETECTADA · CONTROLES ACTIVOS",
      "Apunta con el índice. Haz una pinza para presionar un control; gira en círculo sobre la manivela para avanzar o retroceder."
    );

    if (!gameStarted) startGame();
    requestAnimationFrame(trackHands);
  } catch (error) {
    console.error("No se pudo iniciar la cámara:", error);

    if (cameraStream) {
      cameraStream.getTracks().forEach((track) => track.stop());
      cameraStream = null;
    }

    cameraButton.disabled = false;
    cameraButton.textContent = "REINTENTAR CÁMARA";
    setCameraMessage(
      "NO SE PUDO ACTIVAR LA CÁMARA",
      error?.message || "Comprueba los permisos y vuelve a intentarlo. La cámara requiere localhost o HTTPS.",
      true
    );
  }
}

cameraButton.addEventListener("click", activateCamera);

function distance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function pointOnScreen(landmark) {
  // La previsualización está espejada para que el movimiento se sienta natural.
  return {
    x: (1 - landmark.x) * window.innerWidth,
    y: landmark.y * window.innerHeight
  };
}

function getCrankAngle(x, y) {
  const rect = $("#crank-wheel").getBoundingClientRect();
  const centerX = rect.left + rect.width / 2;
  const centerY = rect.top + rect.height / 2;
  return Math.atan2(y - centerY, x - centerX);
}

function angleDelta(current, previous) {
  let delta = current - previous;
  while (delta > Math.PI) delta -= Math.PI * 2;
  while (delta < -Math.PI) delta += Math.PI * 2;
  return delta;
}

function handleCrankRotation(point, pinchActive) {
  const crank = $("#crank-wheel");
  const rect = crank.getBoundingClientRect();
  const inside =
    point.x >= rect.left - 24 &&
    point.x <= rect.right + 24 &&
    point.y >= rect.top - 24 &&
    point.y <= rect.bottom + 24;

  if (!pinchActive || !inside) {
    crankActive = false;
    previousCrankAngle = null;
    crankAngleTotal = 0;
    return;
  }

  const angle = getCrankAngle(point.x, point.y);

  if (!crankActive) {
    crankActive = true;
    previousCrankAngle = angle;
    crankAngleTotal = 0;
    return;
  }

  crankAngleTotal += angleDelta(angle, previousCrankAngle);
  previousCrankAngle = angle;

  // Cada giro suficiente de la manivela recorre una tarjeta.
  if (Math.abs(crankAngleTotal) > 1.35 && performance.now() - lastCrankStep > 450) {
    changeSlide(crankAngleTotal > 0 ? 1 : -1);
    lastCrankStep = performance.now();
    crankAngleTotal = 0;
  }
}

function activatePointedControl(x, y) {
  const target = document.elementFromPoint(x, y);
  if (!target) return;

  // La manivela requiere un giro circular sostenido, no un simple toque.
  if (target.closest("#crank-wheel")) return;

  const button = target.closest("button");
  if (button && !button.disabled) {
    button.click();
  }
}

function trackHands() {
  if (!handLandmarker || cameraVideo.readyState < 2) {
    requestAnimationFrame(trackHands);
    return;
  }

  if (cameraVideo.currentTime !== lastVideoTime) {
    lastVideoTime = cameraVideo.currentTime;
    const result = handLandmarker.detectForVideo(cameraVideo, performance.now());
    const landmarks = result.landmarks?.[0];

    if (landmarks) {
      const indexTip = landmarks[8];
      const thumbTip = landmarks[4];
      const point = pointOnScreen(indexTip);
      const pinchActive = distance(indexTip, thumbTip) < 0.055;

      handCursor.style.left = `${point.x}px`;
      handCursor.style.top = `${point.y}px`;
      handCursor.classList.add("is-visible");
      handCursor.classList.toggle("is-pinching", pinchActive);

      handleCrankRotation(point, pinchActive);

      if (pinchActive && !pinchWasActive) {
        activatePointedControl(point.x, point.y);
      }

      pinchWasActive = pinchActive;
      setCameraMessage(
        "MANO DETECTADA · CONTROLES ACTIVOS",
        pinchActive
          ? "Pinza detectada. Suelta y vuelve a hacer una pinza para activar otro botón."
          : "Apunta con el índice. Haz una pinza para presionar; mantén la pinza y gira sobre la manivela para recorrer."
      );
    } else {
      handCursor.classList.remove("is-visible", "is-pinching");
      pinchWasActive = false;
      crankActive = false;
      previousCrankAngle = null;
      setCameraMessage(
        "BUSCANDO TU MANO",
        "Coloca una mano frente a la cámara, dentro del encuadre."
      );
    }
  }

  requestAnimationFrame(trackHands);
}

window.addEventListener("beforeunload", () => {
  cameraStream?.getTracks().forEach((track) => track.stop());
  handLandmarker?.close();
});
