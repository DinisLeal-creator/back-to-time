# Back to Time

A dependency-free web magic illusion, designed around an iPhone-style lock screen.

## Performance flow

1. Choose a photograph from the iPhone photo library.
2. Drag the photograph to position it, the editor opens with a small crop zoom so the image can be repositioned immediately, use the zoom slider to adjust further, or tap **Recentrar**.
3. Tap **Preparar ecrã**. The large lock-screen clock stays exactly three minutes ahead of the current time while waiting.
4. The first tap on an empty part of the lock screen starts the rewind. There is no on-screen instruction announcing this gesture.
5. Every two seconds, the displayed clock jumps back by one minute. After three jumps (six seconds in total), it reaches the time captured at the first touch.

The large clock displays hours and minutes, like the iPhone lock screen. Each one-minute jump has a subtle glass highlight animation.

## Features

- Local photo selection, drag-to-position crop, zoom, and reset/recenter controls.
- Full-bleed wallpaper with the selected crop carried over to the lock screen.
- iPhone-inspired lock-screen layout with tall, narrow San Francisco system typography.
- Liquid-glass-inspired flashlight and camera buttons with transparent surfaces, restrained blur, edge reflections, and inset highlights.
- iPhone-style solid flashlight glyph.
- Front/rear camera preview and local still-image capture.
- Physical torch attempt using the rear camera MediaStream track and WebKit's torch constraint, where available.
- Screen Wake Lock request where supported.
- Concealed exit gesture: tap the top-left corner five times quickly. Escape or E also opens the exit dialog on a keyboard.
- PWA manifest, service worker, and automatic GitHub Pages deployment.

## iPhone / iOS limitations

This is a web illusion, not a replacement for the iPhone system lock screen.

- Add it to the Home Screen and launch it as a standalone web app to remove Safari's browser controls.
- `viewport-fit=cover` lets the wallpaper extend into the available safe-area regions. iOS still owns the system status bar and can show the real status indicators/time over a web app; a PWA cannot reliably hide or replace those native indicators.
- A web app cannot prevent the owner from using the Home gesture, Control Center, notifications, or side button.
- Camera access requires HTTPS and explicit permission.
- Physical torch control is attempted through the rear camera track. Availability depends on iOS/WebKit and device permissions; this must be verified on the target iPhone 13.

## Publish with GitHub Pages

A GitHub Actions workflow deploys the static site from the `main` branch.

Expected Pages URL:
https://dinisleal-creator.github.io/back-to-time/

## Add to an iPhone 13

1. Open the deployed HTTPS URL in Safari.
2. Tap Share → **Add to Home Screen**.
3. Open Back to Time from the Home Screen.
4. Choose a photo and adjust its position and zoom.
5. Tap **Preparar ecrã**.
6. Tap once on an empty part of the lock screen. Every two seconds the clock will jump back one minute; after six seconds it reaches the time at the first touch.

## Privacy

There is no backend, analytics, account, or upload. The selected wallpaper uses a browser-local object URL. Camera video and captured image previews remain in the page; no media is sent to a server. Closing or refreshing the app clears the temporary media references.
