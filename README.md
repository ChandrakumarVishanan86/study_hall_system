<div align="center">

# 🎓 StudyHall

**Virtual classroom & e-learning platform** — courses with video and notes, auto-graded quizzes, assignments with feedback, **live classes with a whiteboard**, discussion forums, a gradebook and verifiable certificates.

![Node](https://img.shields.io/badge/Node.js-18%2B-5FA04E?logo=nodedotjs&logoColor=white) ![Express](https://img.shields.io/badge/Express-5-000000?logo=express&logoColor=white) ![Socket.IO](https://img.shields.io/badge/Socket.IO-4-010101?logo=socketdotio&logoColor=white) ![MySQL](https://img.shields.io/badge/MySQL-MariaDB-4479A1?logo=mysql&logoColor=white) ![WebRTC](https://img.shields.io/badge/WebRTC-live%20video-333333) ![License](https://img.shields.io/badge/License-MIT-green)

![Live class](docs/screenshots/29-live-whiteboard.png)

</div>

## Overview

StudyHall is a complete virtual classroom written **entirely in Node.js**. Teachers build courses from sections and lessons (text, video, downloadable files, links), add quizzes and assignments, and run **live classes** where students watch the teacher's camera or screen, chat, raise a hand, answer quick polls and follow a shared whiteboard. Students progress lesson by lesson, take timed quizzes, submit work, see their grade build up in real time and earn a **certificate with a public verification code** when they finish and pass.

Backend: Express 5, Socket.IO, MySQL (`mysql2`), JWT in an httpOnly cookie, `multer` uploads. Frontend: a dependency-free single-page app (hash router, DOM helper, inline SVG icons) — **no CDN, no build step**. The look is a "sticker on paper" theme (cream paper, forest green, tangerine, hard offset shadows, serif headings) with a **chalkboard dark mode** and a phone layout with a bottom tab bar.

## Screenshots

| Student dashboard | Course overview | Lessons |
|---|---|---|
| ![](docs/screenshots/03-student-dashboard.png) | ![](docs/screenshots/05-course-overview.png) | ![](docs/screenshots/06-course-lessons.png) |

| Taking a quiz | Quiz review | Assignment graded |
|---|---|---|
| ![](docs/screenshots/14-quiz-taking.png) | ![](docs/screenshots/15-quiz-review.png) | ![](docs/screenshots/09-assignment-graded.png) |

| Live class – teacher | Live class – student video | Live summary |
|---|---|---|
| ![](docs/screenshots/28-live-teacher.png) | ![](docs/screenshots/30-live-video.png) | ![](docs/screenshots/31-live-summary.png) |

| Teacher dashboard | Question builder | Grading |
|---|---|---|
| ![](docs/screenshots/22-teacher-dashboard.png) | ![](docs/screenshots/24-question-builder.png) | ![](docs/screenshots/25-grading.png) |

| Gradebook | Quiz item analysis | Certificate |
|---|---|---|
| ![](docs/screenshots/26-gradebook.png) | ![](docs/screenshots/27-quiz-results.png) | ![](docs/screenshots/17-certificate.png) |

| Chalkboard dark mode | Mobile | Admin overview |
|---|---|---|
| ![](docs/screenshots/18-dark-dashboard.png) | ![](docs/screenshots/21-mobile-course.png) | ![](docs/screenshots/32-admin-dashboard.png) |

## Features

**Learning**
- Course catalog with search, category and level filters; free-preview lessons; **private courses** unlocked with an enrolment code; optional **capacity** limit.
- Lessons: Markdown notes, local or hosted video, downloadable files, external links. Mark complete → auto-advance. Progress ring and "continue learning".
- **Quizzes**: single choice, multiple choice, true/false; per-question explanations; time limit enforced **on the server**; limited attempts; open/close window; shuffled questions and answers (stable per attempt); resume an unfinished attempt; item analysis for the teacher.
- **Assignments**: text + optional file upload, late flagging, resubmission until graded, teacher can *return* work for revision, feedback and points.
- **Live classes**: schedule → start (up to 30 min early) → students join only while live. Teacher camera / screen share (WebRTC), chat (rate-limited, can be paused), hand-raise, **shared whiteboard** (optionally opened to students), quick polls, attendance minutes, chat log and CSV export, recording link afterwards.
- **Discussion forum** per course: pin, lock, "mark as answer", notifications.
- **Gradebook**: lessons 30 % + quizzes 35 % + assignments 35 %, letter grade, CSV export. Students see their own breakdown.
- **Certificates**: issued automatically when every lesson is done, every quiz passed, every assignment graded and the final grade reaches the course pass mark. Printable page and **public verification** at `#/verify/SH-XXXXXXXX`.
- Announcements (per course and global), in-app notifications with unread badge, agenda of live classes / deadlines / quiz closings.

**Administration**: users (create, change role, deactivate, reset password), categories, all courses (including drafts), audit log, platform statistics.

**Security**: bcrypt passwords, JWT httpOnly SameSite cookie, CSRF defence (custom header + Origin check), login throttling, role and ownership checks on every route, strict CSP (no inline scripts), upload extension whitelist, rendered content is built with DOM APIs (no `innerHTML` for user data).

## Demo logins

| Role | Email | Password |
|---|---|---|
| Admin | `admin@studyhall.lk` | `admin123` |
| Teacher | `teacher1@studyhall.lk` … `teacher6@studyhall.lk` | `teach123` |
| Student | `student1@studyhall.lk` … `student60@studyhall.lk` | `student123` |

Handy demo hooks: **student1** is mid-way through four courses (one is the private *Mathematics for Computing*, enrolment code `MATH2026`); **student2** has a completed course and a certificate; **student3** is in courses 1, 4 and 9; **teacher1** owns a course with a live class scheduled shortly after you import the database; course 10 is a draft.

## Installation (Windows + WAMP / XAMPP, also Linux / macOS)

> ⚠️ **StudyHall is a Node.js app, not a PHP app.** WAMP/XAMPP is used **only for MySQL** (and phpMyAdmin). The app itself is started with Node and runs on its own port (`3000`). Opening `http://localhost/study_hall` in the browser only shows Apache's folder listing — always use **`http://localhost:3000`**.

### Requirements

- **Node.js 18+** (LTS recommended) – download from <https://nodejs.org>. Check it in a Command Prompt:
  ```bash
  node -v
  npm -v
  ```
- **MySQL or MariaDB** – WAMP or XAMPP is fine. Start it and wait until the tray icon is **green**.
- An internet connection for `npm install` (and for live-class video across different networks).

### Step-by-step

1. **Put the project in your web folder**, for example:
   ```
   C:\wamp64\www\study_hall
   ```
   (Any folder works, but the folder must contain `package.json` and `server.js`.)

2. **Open a terminal inside the project folder.**
   In File Explorer open the `study_hall` folder, click the address bar, type `cmd` and press **Enter**. The prompt must end with the project path:
   ```
   C:\wamp64\www\study_hall>
   ```
   Or, from any Command Prompt:
   ```
   cd /d C:\wamp64\www\study_hall
   ```
   > ❌ Do **not** run `npm install` from `C:\Windows\System32` — npm will fail with `EPERM` / `ENOENT: package.json` because it is looking in the wrong folder. Type only the command itself; do not paste the prompt text (`C:\...>`) in front of it.

3. **Install the packages**
   ```bash
   npm install
   ```
   Wait until the prompt returns (1–2 minutes). A `node_modules` folder will appear.

4. **Create the database** – with MySQL running, open <http://localhost/phpmyadmin> → **Import** → choose `sql/database.sql` → press **Go**. It creates the `study_hall` database, all tables and the demo data. (Dates in the demo data are relative to the moment of import.)

5. **Configure (optional on WAMP)** – copy `.env.example` to `.env`:
   ```bash
   copy .env.example .env
   ```
   ```ini
   PORT=3000
   DB_HOST=127.0.0.1
   DB_PORT=3306
   DB_USER=root
   DB_PASS=
   DB_NAME=study_hall
   JWT_SECRET=put-a-long-random-string-here
   TZ=Asia/Colombo
   ```
   The built-in defaults already match a standard WAMP install (user `root`, empty password), so this step is only needed if your MySQL password or port is different. Set `JWT_SECRET` to a long random string for anything beyond local testing.

6. **Start the server**
   ```bash
   npm start
   ```
   You should see:
   ```
   StudyHall running at http://localhost:3000
   ```
   **Keep this terminal window open** – closing it stops the server. To stop it yourself press `Ctrl + C`; to start again just run `npm start`.

7. **Open the app** in your browser: <http://localhost:3000> and sign in with one of the [demo logins](#demo-logins).

To rebuild the SQL file after editing the seed data: `npm run seed`, then import again.

### Troubleshooting

| Problem | Cause | Fix |
|---|---|---|
| Browser shows **"Index of /study_hall"** | You opened the Apache URL `localhost/study_hall` | Open **`http://localhost:3000`** |
| `'node' is not recognized` | Node.js not installed, or the terminal was opened before installing | Install Node LTS, then open a **new** Command Prompt |
| `npm error EPERM … C:\Windows\System32\package-lock.json` or `ENOENT … package.json` | The terminal is in the wrong folder | `cd /d` into the project folder (step 2) and run the command again |
| `'C:\wamp64\www\study_hall>' is not recognized` | The prompt text was typed/pasted as part of the command | Type only the command (`npm install`, `npm start`) |
| PowerShell says *running scripts is disabled* | PowerShell execution policy | Use **Command Prompt (cmd)** instead |
| `Cannot find module '…'` | `npm install` was not run (no `node_modules`) | Run `npm install` in the project folder |
| `ECONNREFUSED` / `Access denied for user` | MySQL is not running, or wrong credentials / port | Make sure WAMP is green; check `DB_USER`, `DB_PASS`, `DB_PORT` in `.env` |
| `Unknown database 'study_hall'` | The SQL file was not imported | Import `sql/database.sql` in phpMyAdmin (step 4) |
| `EADDRINUSE` | Port 3000 is already in use | Set `PORT=3001` in `.env` and open `http://localhost:3001` (don't use port 80 – Apache uses it) |
| Server starts but login fails | Database empty or `.env` points to a different DB | Check that the `users` table has rows in phpMyAdmin; re-import `sql/database.sql` |
| Camera / screen share does not work | Browsers require HTTPS or `localhost` | Open the app via `http://localhost:3000`, not via a LAN IP |

## Tests

Both suites expect a running server and a **freshly imported** `sql/database.sql`.

```bash
npm start                       # terminal 1
npm test                        # API + Socket.IO end-to-end checks (BASE_URL=http://localhost:3000)
npm run test:ui                 # Playwright browser tests (also refreshes docs/screenshots)
```

- `tests/e2e.test.js` — about 230 checks: auth, CSRF, throttling, role guards, enrolment (private code, capacity), course authoring, quiz rules (scoring, attempts, timer, locking, resume), assignments (late, resubmit, return, grading), progress → completion → certificate and its verification, gradebook maths and CSV, forum, announcements, notifications, live classes over **real Socket.IO connections** (chat, rate limit, hand-raise, polls, whiteboard, WebRTC signalling, attendance) and admin.
- `tests/ui.test.js` — about 75 browser checks including **two browsers in one live class** with a fake camera, whiteboard drawing, mobile layout without horizontal scroll, and dark mode.

For the UI tests install the browser once: `npx playwright install chromium`.

## Grading and completion rules

| Rule | Value |
|---|---|
| Final grade | lessons 30 % + quizzes 35 % + assignments 35 % (weights re-normalised when a course has no quizzes or assignments) |
| Quiz question | all-or-nothing: a multiple-choice answer is right only if exactly the correct set is chosen |
| Quiz timer | server-side; submissions more than 20 s after the limit score 0 and are marked *timed out* |
| Assignment | grade 0…max points; late work is flagged; graded work is locked until the teacher returns it |
| Certificate | all lessons done · every published quiz passed · every published assignment graded · final grade ≥ course pass mark |
| Live class | start ≤ 30 min early; students join only while live; auto-closes 90 min after the scheduled end |

## Project structure

```
server.js            Express + Socket.IO bootstrap, security headers, error handler
src/                 config, db helpers, auth, access rules, grading, progress, uploads
src/routes/          auth, courses, quizzes, assignments, live, social, reports, admin
src/live.js          Socket.IO live-room module (chat, board, polls, WebRTC signalling)
public/              the single-page app (index.html, css/style.css, js/*.js)
sql/                 schema.sql and the generated database.sql (schema + demo data)
scripts/             content.js + seed.js (generate database.sql and sample notes)
tests/               e2e.test.js, ui.test.js
uploads/             demo video, lesson notes, student submissions (git-ignored)
```

## Known limitations

- **Live video is a WebRTC mesh** (the teacher sends one stream to each student). It is comfortable up to roughly 15 students; bigger classes need an SFU (e.g. mediasoup, LiveKit). The code uses a public **STUN** server, so students on different networks need internet access, and some corporate firewalls would also need a TURN server.
- Camera and screen sharing need **HTTPS or `localhost`** (browser rule).
- Uploads are stored on the local disk; notifications are in-app only (no e-mail or SMS).
- The sample lesson video is a tiny test clip; replace it or use `.mp4` links in your own lessons. Videos hosted on other sites open in a new tab (the CSP blocks embedding).
- The login throttle and the live-room state are held in memory, so run a single server process (use sticky sessions + a Socket.IO adapter to scale out).

## Author

**Chandra Kumar Vishanan**
HND in Information Technology (HNDIT) – SLIATE

## License

Released under the [MIT License](LICENSE).
