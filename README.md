# Back to Time

A dependency-free web magic illusion, designed around an iPhone-style lock screen.

## Performance flow

1. Choose a photograph from the iPhone photo library.
2. The selected image becomes the full-screen lock-screen wallpaper. It is processed locally in the browser and is not uploaded.
3. Tap **Preparar ecrã**. The large lock-screen clock stays exactly three minutes ahead of the current time while waiting.
4. The first tap anywhere on the lock screen (except the camera, flashlight, and hidden exit control) starts the rewind.
5. The displayed clock moves backwards by two seconds every two seconds: 90 steps over three minutes. It lands on the time captured at the first touch.

The large clock intentionally displays hours and minutes, like the iPhone lock screen. Two-second steps are maintained internally, with a subtle glass tick animation at each step.

## Features

- Local photo selection and full-bleed wallpaper.
- iPhone-inspired lock-screen layout with glass-refraction clock styling.
- Liquid-glass-inspired flashlight and camera buttons using blur, layered highlights, translucent gradients, and inset reflections.
- Front/rear camera preview and local still-image capture.
- Physical torch attempt using the rear camera MediaStream track and WebKit's torch constraint, where available.
- Screen Wake Lock request where supported.
- Concealed exit gesture: tap the top-left corner five times quickly. Escape or E also opens the exit dialog on a keyboard.
- PWA manifest, service worker, and automatic GitHub Pages deployment.

## iPhone / iOS limitations

This is a web illusion, not a replacement for the iPhone system lock screen.

- Add it to the Home Screen and launch it as a standalone web app to remove Safari's browser controls.
- viewport-fit=cover lets the page draw into the screen's safe-area regions. iOS still owns the system status bar and can show the real status indicators/time over the web app. A PWA cannot reliably hide or replace those native indicators.
- A web app cannot prevent the owner from using the Home gesture, Control Center, notifications, or side button.
- Camera access requires HTTPS and explicit permission.
- Physical torch control is attempted through the rear camera track. Availability depends on iOS/WebKit and device permissions; this must be verified on the target iPhone 13. The app does not pretend the screen glow is the rear LED.

## Publish with GitHub Pages

A GitHub Actions workflow deploys the static site from the main branch.

Expected Pages URL:
https://dinisleal-creator.github.io/back-to-time/

## Add to an iPhone 13

1. Open the deployed HTTPS URL in Safari.
2. Tap Share → **Add to Home Screen**.
3. Open Back to Time from the Home Screen.
4. Choose a photo and tap **Preparar ecrã**.
5. When the lock screen appears, tap once on an empty part of the screen to begin the rewind.

## Privacy

There is no backend, analytics, account, or upload. The selected wallpaper uses a browser-local object URL. Camera video and captured image previews remain in the page; no media is sent to a server. Closing or refreshing the app clears the temporary media references.
