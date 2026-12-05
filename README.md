# My Strength Tracker 3.4.0

My Strength is an offline-first workout tracker. Run it from a web server, for example with `python3 -m http.server 3000`, and open `http://localhost:3000`. On a hosted installation the service worker requires HTTPS.

- **Train** includes a saved training profile, a personalised greeting, an editable starter programme and the original Gym A, Gym B, Gym C and Home D sessions. Profile changes can be applied to future sessions independently of the workout history.
- **Guide** searches the 876-entry exercise catalogue on-device. It includes typo suggestions, plan exercises, recently viewed exercises, muscle and equipment filters, instructions and zoomable anatomical illustrations. The service worker downloads the illustrations in the background and displays progress in the Guide.
- **Cardio** records treadmill duration, speed in km/h or mph, and incline from 0 to 9. The treadmill fields are included in session history and CSV exports.
- **Workout editing** supports permanent, current-week and current-session changes. Existing histories, drafts, and backups use the original storage keys.

The exercise names, equipment labels and written instructions use [Free Exercise DB](https://github.com/yuhonas/free-exercise-db). The anatomy images and app logo are the My Strength illustrations.

## Scan configuration

Gym scans and home equipment scans use the optional Cloudflare connection under **AI Scan**. Profile photo uploads are sent to the existing Worker only when the user chooses a photo. For handheld equipment such as dumbbells and bands, the Worker needs support for the `home-equipment` purpose. The frontend accepts the existing response shape, including a machine ID or a suggested name. Users can confirm the suggestion or enter equipment manually.
