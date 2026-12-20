# Back to Time

A dependency-free web illusion that displays a simulated iPhone-style lock screen and rewinds the displayed local time by exactly three minutes.

## Features

- Starts a three-minute reverse-time sequence when the performer taps **Iniciar experiência**.
- Uses the monotonic Performance API for elapsed time, so ordinary system-clock changes do not alter the duration while the page remains active.
- Displays a simulated local date and hour in an iOS-inspired lock-screen layout.
- Requests Screen Wake Lock where the browser supports it.
- Opens the device camera after permission and allows switching between front and rear cameras.
- Attempts physical torch control through the camera track where the browser exposes it. If unavailable, it shows a clearly identified screen-light fallback.
- Includes a concealed exit gesture: tap the top-left corner five times quickly. Escape or E also opens the exit dialog on a keyboard.
- Includes a service worker for repeat/offline loading after the first successful visit.

## iPhone / iOS limitations

This is a web illusion, not a replacement for the iPhone system lock screen.

A web app cannot change the real system clock, replace the iOS status bar or notification indicators, prevent the owner from using system controls, or read the phone's real wallpaper and notifications. The large clock rendered by this app is simulated.

Camera access requires HTTPS and explicit permission. Physical torch availability depends on the iPhone, iOS/Safari version, selected camera, and browser support. The physical LED path has not yet been device-tested on an iPhone 13.

## Publish with GitHub Pages

The repository includes a GitHub Actions workflow. In the repository, open **Settings → Pages** and choose **GitHub Actions** as the build and deployment source. A push to the main branch will trigger deployment.

The expected Pages URL is:
https://dinisleal-creator.github.io/back-to-time/

## Add to an iPhone 13

1. Open the deployed HTTPS URL in Safari.
2. Tap Share → **Add to Home Screen**.
3. Open Back to Time from the Home Screen.
4. Allow camera access only when testing the camera shortcut.
5. Tap **Iniciar experiência** to begin the three-minute rewind.

## Privacy

There is no backend, analytics, account, or upload. Camera video stays in the browser tab; a captured preview is held in page memory only and is discarded when the page is closed or refreshed. No media is sent to a server.
