# Stretch Break

Stretch reminders for PC gamers, console gamers and desk workers, with animated stick-figure diagrams and a short guided timer for every stretch.

Runs in your PC browser. No account, no server, nothing leaves your computer.

## Features

- **Pick your setup:** PC gaming, console gaming or desk work. Each one has its own stretch rotation, so every break is a little different.
- **Focus areas:** hands and wrists, head and neck, shoulders, back and hips, posture, eyes. Turn off any you don't want.
- **Break length:** quick (3 stretches), standard (5) or long (8).
- **25 stretches** with animated stick-figure diagrams that show the movement, plus step-by-step cues.
- **Guided timer:** a get-ready countdown, then a hold or reps timer for each stretch, with "switch sides" for one-sided stretches. Soft ticks in the last 3 seconds and optional spoken stretch names.
- **Reminders:** every 20, 30, 45, 60, 90 or 120 minutes, or any custom interval. Snooze 5 or 10 minutes, skip, or pause for 1 hour, 2 hours or until tomorrow (handy during a match).
- **Posture checks** and **20-20-20 eye breaks** as optional extra reminders.
- **Reminder hours:** only remind between the times you choose.
- **Streak counter:** set a daily goal, keep your streak alive, and see the last 7 days at a glance.
- **Desktop notifications** with Start and Snooze buttons, so you get reminded even when the game or another window is in front.

## Using it

Keep the page open in a tab (it can be in the background). For the best experience, install it as an app: in Chrome or Edge, click the install icon in the address bar. It then runs in its own window, works offline, and its notifications look like a normal app's.

Turn on notifications in the **Reminders** tab, then press **Test a reminder** and switch to another window to see one.

## Run it locally

Any static file server works. On Windows with Python installed:

```
cd stretch-break
python -m http.server 8000
```

Then open http://localhost:8000.

## Publish free with GitHub Pages

GitHub Pages is free for public repositories (private ones need a paid GitHub plan).

1. Make the repository public under **Settings → General → Danger Zone → Change visibility**.
2. Go to **Settings → Pages**, set Source to **Deploy from a branch**, pick `main` and `/ (root)`, then Save.
3. After a minute it is live at `https://luxytree.github.io/stretch-break/`.

When you change a file later, bump `VERSION` in `sw.js` (and the `?v=` numbers in `index.html` and `sw.js`) so browsers pick up the update.

## Tech

Plain HTML, CSS and JavaScript. No framework, no build step, no dependencies.

- `figure.js` draws the stick figure from a handful of joint angles and blends between poses to animate it.
- `stretches.js` holds the stretch library and the routine for each setup. Adding a stretch is one entry with its cues and two poses.
- `app.js` runs the reminders, the guided player and the streak.

## Disclaimer

Stretch gently and stop if anything hurts. This is general wellness guidance, not medical advice.
