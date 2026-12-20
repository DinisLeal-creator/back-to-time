(() => {
  'use strict';

  const STEP_MS = 2000;
  const STEP_MINUTES = 1;
  const STEP_COUNT = 3;
  const DURATION_MS = STEP_MS * STEP_COUNT;
  const ADVANCE_MS = STEP_COUNT * STEP_MINUTES * 60 * 1000;
  const $ = (id) => document.getElementById(id);

  const intro = $('intro');
  const lockscreen = $('lockscreen');
  const cameraView = $('camera-view');
  const prepareButton = $('prepare-button');
  const photoInput = $('wallpaper-file');
  const photoPreview = $('photo-preview');
  const cropEditor = $('crop-editor');
  const cropStage = $('crop-stage');
  const cropImage = $('crop-image');
  const cropZoomInput = $('crop-zoom');
  const cropZoomValue = $('crop-zoom-value');
  const photoPlaceholder = $('photo-placeholder');
  const photoTitle = $('photo-title');
  const photoSubtitle = $('photo-subtitle');
  const photoStatus = $('photo-status');
  const wallpaperPhoto = $('wallpaper-photo');
  const timeEl = $('rewind-time');
  const dateEl = $('rewind-date');
  const torchButton = $('torch-button');
  const toast = $('toast');
  const exitDialog = $('exit-dialog');
  const video = $('camera-video');
  const cameraError = $('camera-error');
  const canvas = $('capture-canvas');
  const capturePreview = $('capture-preview');
  const capturedImage = $('captured-image');

  const weekdayFormatter = new Intl.DateTimeFormat('pt-PT', { weekday: 'long' });
  const timeFormatter = new Intl.DateTimeFormat('pt-PT', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  });

  let photoUrl = null;
  let clockSlots = [];
  let cropZoom = 1;
  let cropX = 0;
  let cropY = 0;
  let cropDrag = null;
  let idleClockTimer = null;
  let idlePrepared = false;
  let rewindStarted = false;
  let rewindCompleted = false;
  let rewindOrigin = 0;
  let rewindStartPerf = 0;
  let lastStep = -1;
  let animationFrame = 0;
  let wakeLock = null;
  let cameraStream = null;
  let facingMode = 'environment';
  let torchOn = false;
  let toastTimer = 0;
  let exitTapTimes = [];

  function formatDate(timestamp) {
    const date = new Date(timestamp);
    const day = String(date.getDate()).padStart(2, '0');
    const month = String(date.getMonth() + 1).padStart(2, '0');
    return weekdayFormatter.format(date) + ' ' + day + '/' + month;
  }

  function renderClockDigits(value, animateChanges = false) {
    const characters = Array.from(value);

    if (clockSlots.length === 0) {
      timeEl.replaceChildren();
      characters.forEach((character) => {
        if (/\\d/.test(character)) {
          const slot = document.createElement('span');
          slot.className = 'digit-window';
          slot.dataset.value = character;

          const current = document.createElement('span');
          current.className = 'digit-current';
          current.textContent = character;

          const next = document.createElement('span');
          next.className = 'digit-next';
          next.setAttribute('aria-hidden', 'true');

          slot.append(current, next);
          timeEl.append(slot);
          clockSlots.push({ slot, current, next });
        } else {
          const separator = document.createElement('span');
          separator.className = 'clock-separator';
          separator.textContent = character;
          separator.setAttribute('aria-hidden', 'true');
          timeEl.append(separator);
        }
      });
      timeEl.setAttribute('aria-label', value);
      return;
    }

    const digits = characters.filter((character) => /\\d/.test(character));
    digits.forEach((character, index) => {
      const digit = clockSlots[index];
      if (!digit || digit.slot.dataset.value === character) return;

      digit.slot.dataset.value = character;
      if (!animateChanges) {
        digit.current.textContent = character;
        digit.next.textContent = '';
        digit.slot.classList.remove('is-rolling');
        return;
      }

      digit.next.textContent = character;
      digit.slot.classList.remove('is-rolling');
      void digit.slot.offsetWidth;
      digit.slot.classList.add('is-rolling');

      let finished = false;
      const finish = () => {
        if (finished) return;
        finished = true;
        digit.current.textContent = character;
        digit.next.textContent = '';
        digit.slot.classList.remove('is-rolling');
      };
      const onTransitionEnd = (event) => {
        if (event.propertyName === 'transform') finish();
      };
      digit.next.addEventListener('transitionend', onTransitionEnd, { once: true });
      window.setTimeout(finish, 560);
    });

    timeEl.setAttribute('aria-label', value);
  }

  function displayTimestamp(timestamp, animateChanges = false) {
    const date = new Date(timestamp);
    const clockText = String(date.getHours()).padStart(2, '0') + ':' + String(date.getMinutes()).padStart(2, '0');
    renderClockDigits(clockText, animateChanges);
    dateEl.textContent = formatDate(timestamp);
    $('seconds-accessible').textContent = formatDate(timestamp) + ', ' + clockText;
  }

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
    // iOS PWAs open in standalone mode from the Home Screen.
    // The Fullscreen API is attempted only on browsers that expose it.
    try {
      if (document.documentElement.requestFullscreen && !document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      }
    } catch (error) {
      console.info('Fullscreen API não disponível:', error?.name || error);
    }
    try {
      if (screen.orientation?.lock) await screen.orientation.lock('portrait');
    } catch (_) {
      // iOS Safari does not expose orientation lock consistently.
    }
  }

  function handlePhotoSelection(event) {
    const file = event.target.files && event.target.files[0];
    if (!file) return;

    if (!file.type || !file.type.startsWith('image/')) {
      photoStatus.textContent = 'Escolhe um ficheiro de imagem válido.';
      prepareButton.disabled = true;
      return;
    }

    if (photoUrl) URL.revokeObjectURL(photoUrl);
    photoUrl = URL.createObjectURL(file);

    photoPreview.onload = () => {
      photoPreview.hidden = false;
      photoPlaceholder.hidden = true;
      cropImage.src = photoUrl;
      wallpaperPhoto.src = photoUrl;
      cropZoom = 1.35;
      cropX = 0;
      cropY = 0;
      cropZoomInput.value = '135';
      cropZoomValue.textContent = '135%';
      cropEditor.hidden = false;
      applyPhotoCrop();
      photoTitle.textContent = file.name || 'Fotografia escolhida';
      photoSubtitle.textContent = 'Fotografia pronta para o wallpaper';
      photoStatus.textContent = 'Perfeito. A imagem fica neste dispositivo e não é enviada para a internet.';
      prepareButton.disabled = false;
    };

    photoPreview.onerror = () => {
      photoStatus.textContent = 'Não foi possível abrir esta imagem. Experimenta outra fotografia em JPG ou PNG.';
      prepareButton.disabled = true;
    };

    photoPreview.src = photoUrl;
  }

  function applyPhotoCrop() {
    [cropImage, wallpaperPhoto].forEach((image) => {
      if (!image) return;
      image.style.objectPosition = 'center center';
      image.style.transform = 'translate3d(' + cropX + '%, ' + cropY + '%, 0) scale(' + cropZoom + ')';
      image.style.transformOrigin = 'center center';
    });
    cropZoomInput.value = String(Math.round(cropZoom * 100));
    cropZoomValue.textContent = Math.round(cropZoom * 100) + '%';
  }

  function clampCropPan() {
    const maxPan = Math.max(0, (cropZoom - 1) * 50);
    cropX = Math.max(-maxPan, Math.min(maxPan, cropX));
    cropY = Math.max(-maxPan, Math.min(maxPan, cropY));
    applyPhotoCrop();
  }

  function resetPhotoCrop() {
    cropZoom = 1.35;
    cropX = 0;
    cropY = 0;
    applyPhotoCrop();
  }

  function handleCropPointerDown(event) {
    if (!photoUrl) return;
    event.preventDefault();
    cropDrag = { x: event.clientX, y: event.clientY, baseX: cropX, baseY: cropY };
    cropStage.setPointerCapture(event.pointerId);
  }

  function handleCropPointerMove(event) {
    if (!cropDrag) return;
    const rect = cropStage.getBoundingClientRect();
    const maxPan = Math.max(0, (cropZoom - 1) * 50);
    cropX = Math.max(-maxPan, Math.min(maxPan, cropDrag.baseX + (event.clientX - cropDrag.x) / rect.width * 100));
    cropY = Math.max(-maxPan, Math.min(maxPan, cropDrag.baseY + (event.clientY - cropDrag.y) / rect.height * 100));
    applyPhotoCrop();
  }

  function handleCropPointerEnd() {
    cropDrag = null;
  }

  function updateIdleClock() {
    // Keep the large clock exactly three minutes ahead until the first touch.
    displayTimestamp(Date.now() + ADVANCE_MS);
  }

  async function prepareExperience() {
    if (!photoUrl) {
      photoStatus.textContent = 'Primeiro escolhe uma fotografia para o wallpaper.';
      return;
    }

    prepareButton.disabled = true;
    await requestImmersiveMode();
    await requestWakeLock();

    intro.hidden = true;
    lockscreen.hidden = false;
    idlePrepared = true;
    rewindStarted = false;
    rewindCompleted = false;
    lastStep = -1;
    timeEl.classList.remove('clock-tick', 'rewinding', 'rewind-complete');

    updateIdleClock();
    window.clearInterval(idleClockTimer);
    idleClockTimer = window.setInterval(updateIdleClock, 500);
  }

  function beginRewind() {
    if (!idlePrepared || rewindStarted || rewindCompleted) return;

    window.clearInterval(idleClockTimer);
    idleClockTimer = null;
    rewindStarted = true;
    rewindOrigin = Date.now();
    rewindStartPerf = performance.now();
    lastStep = 0;

    // Reset the display from the exact moment of the first touch: +03:00.
    displayTimestamp(rewindOrigin + ADVANCE_MS);
    timeEl.classList.add('rewinding');
    tickRewind();
  }

  function tickRewind() {
    if (!rewindStarted || rewindCompleted) return;

    const elapsed = Math.max(0, performance.now() - rewindStartPerf);
    const step = Math.min(STEP_COUNT, Math.floor(elapsed / STEP_MS));

    if (step > lastStep) {
      lastStep = step;
      displayTimestamp(rewindOrigin + ADVANCE_MS - step * STEP_MINUTES * 60 * 1000, true);
    }

    if (step >= STEP_COUNT) {
      rewindStarted = false;
      rewindCompleted = true;
      timeEl.classList.remove('rewinding');
      timeEl.classList.add('rewind-complete');
      displayTimestamp(rewindOrigin);
      return;
    }

    animationFrame = requestAnimationFrame(tickRewind);
  }

  function handleLockscreenTouch(event) {
    if (event.target.closest('button, a, input, label')) return;
    beginRewind();
  }

  function showExitDialog() {
    exitDialog.hidden = false;
    $('cancel-exit').focus({ preventScroll: true });
  }

  function handleHiddenExitTap() {
    const now = Date.now();
    exitTapTimes = exitTapTimes.filter((time) => now - time < 1800);
    exitTapTimes.push(now);
    if (exitTapTimes.length >= 5) {
      exitTapTimes = [];
      showExitDialog();
    }
  }

  async function endExperience() {
    window.clearInterval(idleClockTimer);
    idleClockTimer = null;
    cancelAnimationFrame(animationFrame);
    idlePrepared = false;
    rewindStarted = false;
    rewindCompleted = false;
    exitDialog.hidden = true;
    cameraView.hidden = true;
    lockscreen.hidden = true;
    intro.hidden = false;
    prepareButton.disabled = !photoUrl;

    await turnTorchOff();
    await stopCamera();

    if (wakeLock) {
      try { await wakeLock.release(); } catch (_) { /* already released */ }
      wakeLock = null;
    }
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
    cameraView.classList.remove('torch-only');
  }

  async function startCameraStream() {
    if (cameraStream) await stopCamera();

    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error('Este navegador não disponibiliza acesso à câmara. Abre a aplicação no Safari através de HTTPS.');
    }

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
    return cameraStream.getVideoTracks()[0];
  }

  async function openCamera() {
    if (torchOn) await turnTorchOff();

    cameraError.hidden = true;
    cameraError.textContent = '';
    capturePreview.hidden = true;
    cameraView.classList.remove('torch-only');
    cameraView.hidden = false;

    try {
      await startCameraStream();
      $('camera-hint').textContent = 'Pré-visualização em direto';
    } catch (error) {
      cameraError.textContent = cameraErrorMessage(error);
      cameraError.hidden = false;
    }
  }

  async function switchCamera() {
    if (!cameraStream) return;

    const nextFacing = facingMode === 'environment' ? 'user' : 'environment';
    facingMode = nextFacing;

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
    capturedImage.src = canvas.toDataURL('image/jpeg', 0.92);
    capturePreview.hidden = false;
  }

  async function setHardwareTorch(enabled) {
    const track = cameraStream?.getVideoTracks?.()[0];
    if (!track || typeof track.applyConstraints !== 'function') return false;

    try {
      const capabilities = typeof track.getCapabilities === 'function' ? track.getCapabilities() : null;
      if (capabilities && capabilities.torch === false) return false;

      // WebKit supports the torch constraint on recent iOS releases.
      // Try the advanced form first, then the direct constraint form.
      try {
        await track.applyConstraints({ advanced: [{ torch: enabled }] });
      } catch (_) {
        await track.applyConstraints({ torch: enabled });
      }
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
      // The physical LED belongs to the rear camera, so always request that lens.
      if (cameraStream && facingMode !== 'environment') await stopCamera();
      facingMode = 'environment';
      // Keep the rear camera element in the live DOM while hiding it beneath
      // the lock screen; some mobile browsers suspend media in hidden parents.
      cameraView.hidden = false;
      cameraView.classList.add('torch-only');

      if (!cameraStream) await startCameraStream();

      const enabled = await setHardwareTorch(true);
      if (!enabled) {
        await stopCamera();
        cameraView.hidden = true;
        announce('O Safari não disponibilizou o LED físico nesta sessão. A câmara continua disponível.');
        return;
      }

      torchOn = true;
      cameraView.classList.add('torch-only');
      cameraView.hidden = false;
      torchButton.classList.add('active');
      announce('Lanterna física ligada.');
    } catch (error) {
      await stopCamera();
      cameraView.hidden = true;
      announce(cameraErrorMessage(error));
    }
  }

  async function turnTorchOff() {
    if (!torchOn) {
      if (cameraView.classList.contains('torch-only')) {
        await stopCamera();
        cameraView.hidden = true;
      }
      torchButton.classList.remove('active');
      return;
    }

    await setHardwareTorch(false);
    torchOn = false;
    torchButton.classList.remove('active');

    if (cameraView.classList.contains('torch-only')) {
      await stopCamera();
      cameraView.hidden = true;
    }
  }

  photoInput.addEventListener('change', handlePhotoSelection);
  cropStage.addEventListener('pointerdown', handleCropPointerDown);
  cropStage.addEventListener('pointermove', handleCropPointerMove);
  cropStage.addEventListener('pointerup', handleCropPointerEnd);
  cropStage.addEventListener('pointercancel', handleCropPointerEnd);
  cropZoomInput.addEventListener('input', () => {
    cropZoom = Number(cropZoomInput.value) / 100;
    clampCropPan();
  });
  $('crop-reset').addEventListener('click', resetPhotoCrop);
  prepareButton.addEventListener('click', prepareExperience);
  lockscreen.addEventListener('pointerdown', handleLockscreenTouch, { passive: true });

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
      if (!cameraView.hidden && !cameraView.classList.contains('torch-only')) {
        stopCamera();
        cameraView.hidden = true;
      } else {
        showExitDialog();
      }
    }
  });

  document.addEventListener('visibilitychange', async () => {
    if (document.visibilityState !== 'visible') return;
    if (!lockscreen.hidden) await requestWakeLock();
    if (rewindStarted) tickRewind();
    else if (idlePrepared && !rewindCompleted) updateIdleClock();
  });

  window.addEventListener('pagehide', () => {
    window.clearInterval(idleClockTimer);
    cancelAnimationFrame(animationFrame);
    stopCamera();
    if (wakeLock) wakeLock.release().catch(() => {});
  });

  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./service-worker.js').catch((error) => {
        console.info('Service worker não registado:', error?.message || error);
      });
    });
  }
})();