# My Strength Tracker v3.3.4 animation prototype

## Exercise illustrations

Gym illustrations use crops from the original 300 dpi logbook pages. Exercises that share a logbook cell can have separate illustrations.

Tap an exercise illustration in the guide to enlarge it. The viewer fits the full image between the exercise title and form cue.

## Animated machine guides

Open **Guide → Machine demos** and choose **Lat pulldown** or **45° leg press**. Play one controlled repetition or tap the three steps to explore the positions at your own pace. The step view is available with reduced motion enabled.

Machine demos have stable machine IDs in `motion-guides.js`, separate from the exercise IDs used for logging. A future photo feature can suggest a supported machine ID, let the user confirm or correct the match, and open the same guide. Manual machine selection already uses that guide. Camera capture and recognition are outside this prototype.

## What is new in v3.3
- Build, save and edit custom programmes from the full exercise library. Choose **One-off extra** (does not advance A–B–C–D), **Add to repeating rotation** (a recurring fifth or additional session, removable later), or **Replace** (takes the place of any A/B/C/D workout once). All completed sessions, including extras, affect the recommended recovery day.
- Groups by muscle or exercise type, monthly workout calendar, independent background palette, dark/light/system.
- Progress sections, working settings, gallery enlargement, refreshed Home D exercise image crops, and one in-app numeric keypad.
- Audible isometric timer with configurable prep countdown (5 seconds by default), start/halfway/final three-second/finish beeps. Rest timer alerts included. iOS may suspend sound in background.
- Saved workouts, histories, drafts and assessments remain in the existing `my-strength-v2` local storage / IndexedDB; the old `my-strength-v1` history migration remains supported.

## Deploy safely
1. **Back up** existing data in Settings before updating.
2. On Netlify, open your EXISTING project's Deploys page and upload this **folder** (the directory holding `index.html`). Do not create a new site.
3. Check the main production URL, not just the unique deploy permalink. Close all open Safari tabs and older Home Screen copies of the app; the update uses a network-first service worker to reduce stale versions.
4. Confirm v3.3.4 in header and Settings. Test a custom routine, progress tabs and numerical keypad before logging a real workout.

## Notes
- Stored on-device by default. Export backups regularly. Deleting a PWA or clearing website storage may erase local records.
- Illustrations are guiding drawings, not diagnostic anatomy. Muscle-location mini-diagrams are schematic.
- The gym-set volume dashboard reports training exposure, not measured muscle growth.
- Sounds in Safari require a user-initiated Start/Test action and might stop when the screen locks.
