(() => {
  'use strict';

  const DURATION_MS = 3 * 60 * 1000;
  const $ = (id) => document.getElementById(id);

  const intro = $('intro');
  const lockscreen = $('lockscreen');
  const cameraView = $('camera-view');
  const startButton = $('start-button');
  const timeEl = $('rewind-time');
  const dateEl = $('rewind-date');
  const miniDayEl = $('mini-day');
  const miniMonthEl = $('mini-month');
  const accessibleSeconds = $('seconds-accessible');
  const torchButton = $('torch-button');
  const torchGlow = $('torch-glow');
  const toast = $('toast');
  const exitDialog = $('exit-dialog');
  const video = $('camera-video');
  const cameraError = $('camera-error');
  const canvas = $('capture-canvas');
  const capturePreview = $('capture-preview');
  const capturedImage = $('captured-image');

  let startedAt = 0;
  let startedPerf = 0;
  let animationFrame = 0;
  let lastRenderedSecond = null;
  let finished = false;
  let wakeLock = null;
  let cameraStream = null;
  let facingMode = 'environment';
  let torchOn = false;
  let torchSupported = false;
  let toastTimer = 0;
  let tapTimes = [];

  const ptDate = new Intl.DateTimeFormat('pt-PT', {
    weekday: 'long', day: 'numeric', month: 'long'
  });
  const ptTime = new Intl.DateTimeFormat('pt-PT', {
    hour: '2-digit', minute: '2-digit', hour12: false
  });
  const ptMonthShort = new Intl.DateTimeFormat('pt-PT', { month: 'short' });

  function announce(message, duration = 2600) {
    toast.textContent = message;
    toast.classList.add('visible');
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toast.classList.remove('visible'), duration);
  }

  async function requestWakeLock() {
    if (!('wakeLock' in navigator) || document.visibilityState !== 'visible') return;
    try {
      if (wakeLock && !wakeLock.released) return;
      wakeLock = await navigator.wakeLock.request('screen');
      wakeLock.addEventListener('release', () => { wakeLock = null; });
    } catch (error) {
      console.info('Screen Wake Lock indisponível:', error?.name || error);
    }
  }

  async function requestImmersiveMode() {
    // iOS Safari does not expose a conventional Fullscreen API for web pages.
    // This still helps on browsers that support it; Home Screen mode is best on iPhone.
    try {
      if (document.documentElement.requestFullscreen && !document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      }
    } catch (error) {
      console.info('Fullscreen não disponível neste navegador:', error?.name || error);
    }
    try {
      if (screen.orientation?.lock) await screen.orientation.lock('portrait');
    } catch (_) {
      // Orientation lock is optional and commonly unavailable on iOS.
    }
  }

  function renderTime(remainingElapsedMs) {
    const simulatedTimestamp = startedAt - remainingElapsedMs;
    const simulatedDate = new Date(simulatedTimestamp);
    const secondKey = Math.floor(simulatedTimestamp / 1000);
    if (secondKey === lastRenderedSecond) return;
    lastRenderedSecond = secondKey;

    timeEl.textContent = ptTime.format(simulatedDate);
    const dateText = ptDate.format(simulatedDate);
    dateEl.textContent = dateText;
    miniDayEl.textContent = String(simulatedDate.getDate());
    miniMonthEl.textContent = ptMonthShort.format(simulatedDate).replace('.', '').toUpperCase();
    accessibleSeconds.textContent = dateText + ', ' + ptTime.format(simulatedDate);
  }

  function tick() {
    if (!startedAt || finished) return;
    const elapsed = Math.min(DURATION_MS, Math.max(0, performance.now() - startedPerf));
    renderTime(elapsed);

    if (elapsed >= DURATION_MS) {
      finished = true;
      cancelAnimationFrame(animationFrame);
      renderTime(DURATION_MS);
      announce('Viagem concluída.', 1800);
      return;
    }
    animationFrame = requestAnimationFrame(tick);
  }

  async function startExperience() {
    startButton.disabled = true;
    await requestImmersiveMode();
    await requestWakeLock();

    startedAt = Date.now();
    startedPerf = performance.now();
    lastRenderedSecond = null;
    finished = false;
    intro.hidden = true;
    lockscreen.hidden = false;
    renderTime(0);
    animationFrame = requestAnimationFrame(tick);
  }

  function showExitDialog() {
    exitDialog.hidden = false;
    $('cancel-exit').focus({ preventScroll: true });
  }

  async function endExperience() {
    cancelAnimationFrame(animationFrame);
    startedAt = 0;
    finished = false;
    lastRenderedSecond = null;
    exitDialog.hidden = true;
    cameraView.hidden = true;
    lockscreen.hidden = true;
    intro.hidden = false;
    startButton.disabled = false;
    await turnTorchOff();
    await stopCamera();
    if (wakeLock) {
      try { await wakeLock.release(); } catch (_) { /* already released */ }
      wakeLock = null;
    }
  }

  function handleHiddenExitTap() {
    const now = Date.now();
    tapTimes = tapTimes.filter((time) => now - time < 1800);
    tapTimes.push(now);
    if (tapTimes.length >= 5) {
      tapTimes = [];
      showExitDialog();
    }
  }

  async function openCamera() {
    if (torchOn) await turnTorchOff();
    cameraError.hidden = true;
    cameraError.textContent = '';
    capturePreview.hidden = true;
    cameraView.hidden = false;
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error('Este navegador não disponibiliza acesso à câmara. Abre a app através de HTTPS no Safari.');
      }
      await startCameraStream();
    } catch (error) {
      cameraError.textContent = cameraErrorMessage(error);
      cameraError.hidden = false;
    }
  }

  async function startCameraStream() {
    await stopCamera();
    cameraStream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: {
        facingMode: { ideal: facingMode },
        width: { ideal: 1920 },
        height: { ideal: 1080 }
      }
    });
    video.srcObject = cameraStream;
    await video.play();
    const track = cameraStream.getVideoTracks()[0];
    const capabilities = typeof track.getCapabilities === 'function' ? track.getCapabilities() : {};
    torchSupported = Boolean(capabilities?.torch);
    $('camera-hint').textContent = 'Pré-visualização em direto';
  }

  function cameraErrorMessage(error) {
    if (error?.name === 'NotAllowedError' || error?.name === 'PermissionDeniedError') {
      return 'O acesso à câmara foi recusado. Permite a câmara nas definições do Safari e tenta novamente.';
    }
    if (error?.name === 'NotFoundError' || error?.name === 'DevicesNotFoundError') {
      return 'Não foi encontrada uma câmara disponível neste dispositivo.';
    }
    if (error?.name === 'NotReadableError' || error?.name === 'TrackStartError') {
      return 'A câmara está a ser utilizada por outra aplicação. Fecha essa aplicação e tenta novamente.';
    }
    return error?.message || 'Não foi possível iniciar a câmara. Confirma que estás a usar HTTPS.';
  }

  async function stopCamera() {
    if (cameraStream) {
      cameraStream.getTracks().forEach((track) => track.stop());
      cameraStream = null;
    }
    video.srcObject = null;
  }

  async function switchCamera() {
    if (!cameraStream) return;
    facingMode = facingMode === 'environment' ? 'user' : 'environment';
    try {
      await startCameraStream();
      cameraError.hidden = true;
    } catch (error) {
      cameraError.textContent = cameraErrorMessage(error);
      cameraError.hidden = false;
    }
  }

  function captureFrame() {
    if (!cameraStream || !video.videoWidth || !video.videoHeight) return;
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const context = canvas.getContext('2d');
    if (!context) return;
    context.drawImage(video, 0, 0, canvas.width, canvas.height);
    capturedImage.src = canvas.toDataURL('image/jpeg', 0.9);
    capturePreview.hidden = false;
  }

  async function setHardwareTorch(enabled) {
    const track = cameraStream?.getVideoTracks?.()[0];
    if (!track) return false;
    try {
      const capabilities = typeof track.getCapabilities === 'function' ? track.getCapabilities() : {};
      if (!capabilities?.torch || typeof track.applyConstraints !== 'function') return false;
      await track.applyConstraints({ advanced: [{ torch: enabled }] });
      torchSupported = true;
      return true;
    } catch (error) {
      console.info('Controlo físico da lanterna indisponível:', error?.name || error);
      return false;
    }
  }

  async function toggleTorch() {
    if (torchOn) {
      await turnTorchOff();
      return;
    }

    try {
      // The torch is controlled through the rear camera's MediaStream track.
      // Starting a stream here lets the lock-screen shortcut work without
      // first opening the visible camera view.
      if (!cameraStream) await startCameraStream();
      const physicallyEnabled = await setHardwareTorch(true);
      if (physicallyEnabled) {
        torchOn = true;
        torchButton.classList.add('active');
        announce('Lanterna física ligada.');
        return;
      }
    } catch (error) {
      console.info('Não foi possível iniciar o LED físico:', error?.name || error);
    }

    await stopCamera();
    // Honest fallback: this lights the display, not the rear LED.
    torchGlow.hidden = false;
    torchOn = true;
    torchButton.classList.add('active');
    announce('Este dispositivo não disponibilizou o LED físico nesta sessão.');
  }

  async function turnTorchOff() {
    if (!torchOn) return;
    await setHardwareTorch(false);
    torchGlow.hidden = true;
    torchOn = false;
    torchButton.classList.remove('active');
    if (cameraView.hidden) await stopCamera();
  }

  startButton.addEventListener('click', startExperience);
  torchButton.addEventListener('click', toggleTorch);
  $('camera-button').addEventListener('click', openCamera);
  $('close-camera').addEventListener('click', async () => {
    await stopCamera();
    cameraView.hidden = true;
  });
  $('switch-camera').addEventListener('click', switchCamera);
  $('capture-button').addEventListener('click', captureFrame);
  $('dismiss-capture').addEventListener('click', () => { capturePreview.hidden = true; });
  $('exit-hotspot').addEventListener('click', handleHiddenExitTap);
  $('cancel-exit').addEventListener('click', () => { exitDialog.hidden = true; });
  $('confirm-exit').addEventListener('click', endExperience);

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' || event.key.toLowerCase() === 'e') {
      if (!intro.hidden) return;
      if (!cameraView.hidden) {
        stopCamera();
        cameraView.hidden = true;
      } else {
        showExitDialog();
      }
    }
  });

  document.addEventListener('visibilitychange', async () => {
    if (document.visibilityState === 'visible' && !lockscreen.hidden) {
      await requestWakeLock();
      if (!finished && startedAt) tick();
    }
  });

  window.addEventListener('pagehide', () => {
    cancelAnimationFrame(animationFrame);
    stopCamera();
  });

  // Register the offline shell when served from HTTPS or localhost.
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./service-worker.js').catch((error) => {
        console.info('Service worker não registado:', error?.message || error);
      });
    });
  }
})();