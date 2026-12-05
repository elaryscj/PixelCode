# PixelCode Arena: case status (Milestone 3)

**Team:** Yelarys (UI/UX), Nurassyl (Frontend), Arman (Backend), Dauren (Backend)
**Product:** https://pixelcode-arena.onrender.com (API https://pixelcode-api.onrender.com/api/health)
**Beta release:** v0.9.6-beta ([release notes](RELEASE_NOTES.md))
**Tier claimed:** Advanced
**Date:** 3 December 2026

> **Where the charter comes from.** The team did not keep a separate Milestone 2 charter document. The agreed scope was the Must stories of the SRS, with their Given/When/Then acceptance criteria ([SRS.md](SRS.md), version 0.2 written before implementation, version 1.0 as built). This page uses exactly those criteria, so the scope has not been widened after the fact. Features built beyond the SRS are listed separately and are **not** counted as charter delivery.

## 1. Case

A real-time 1v1 browser game. Two players race down equivalent four-floor platform maps. Each floor is closed by a door that opens when the player solves a short Java challenge, checked on the server. If the challenge is not solved, the door opens by itself after 4 minutes. The first player to reach the exit wins, and the server updates both ratings. Players who do not join a match, or leave it for more than 5 minutes, get a ban and a technical loss.

**In scope:** 22 Must stories (US-01, US-02, US-09, US-11 – US-22, US-24, US-25, US-32 – US-36) and the security and reliability NFRs.
**Out of scope:** Should and Could stories (built anyway, see Section 4). AI-based checking of solutions is excluded on purpose.

## 2. Acceptance criteria and final result

Result: **Pass** means it works on the production URL as the criterion says. Evidence: test cases in [qa/test-cases.md](qa/test-cases.md), run on production by `qa/run_api_tests.py`. Last full production run: 24 Nov 2026. Rerun on v0.9.6-beta: see test-cases.md.

| # | Story | Acceptance criterion (short) | Result | Evidence |
| --- | --- | --- | --- | --- |
| 1 | US-01 Register | Valid data creates an account; an invalid field blocks it and shows the field error | Pass | TC-01 – TC-06, TC-38, TC-39 |
| 2 | US-02 Sign in | Valid credentials open the menu; invalid ones give one generic error | Pass | TC-07, TC-08, TC-37 |
| 3 | US-09 Matchmaking | Play puts the player in the queue; a banned player sees a ban notice | Pass | TC-10, TC-12, TC-30 |
| 4 | US-11 Versus screen | Both usernames and ratings shown | Pass | TC-13 |
| 5 | US-12 Equivalent map | Both players get the same floors, obstacles and doors | Pass | TC-15 |
| 6 | US-13 Controls | Move and jump work; a locked door cannot be passed | Pass | TC-16, live demo |
| 7 | US-14 Opponent progress | Opponent panel shows the latest server-confirmed position | Pass | TC-19, TC-21 |
| 8 | US-15 Finish | First valid finish ends the match with one winner | Pass | TC-27 |
| 9 | US-16 Open challenge | At a door: challenge, input/output, editor; door timer starts | Pass | TC-17, TC-18, TC-20 |
| 10 | US-17 Submit | Code is evaluated on the server, never in the client | Pass | TC-22 |
| 11 | US-18 Unlock | A verified solution unlocks the door | Pass | TC-25 |
| 12 | US-19 Feedback | A rejected solution shows a status; the door stays locked | Pass | TC-23 |
| 13 | US-20 Countdown | Countdown visible, not reset by resubmission | Pass | TC-24 |
| 14 | US-21 Auto-open | After 4 min of server time the door opens for this player only | Pass (verified locally with a 20 s timer; production uses 4 min) | TC-26 |
| 15 | US-22 Add challenge | A valid challenge is published; one without tests is blocked with an error | Pass (verified locally; needs an admin account on production) | TC-33 – TC-35 |
| 16 | US-24 Result | Result screen: opponent, win/loss, normal or technical | Pass | TC-28 |
| 17 | US-25 Rating | Old rating, signed change, new rating; applied once | Pass | TC-29 |
| 18 | US-32 Join window | 5 minutes to join; time left is shown | Pass | TC-14 |
| 19 | US-33 Reconnect | Rejoining within 5 min restores the state, the door timer keeps running | Pass (local, short timers) | TC-31 |
| 20 | US-34 Ban for absence | 5 min absent -> ban, cannot queue | Pass (local, short timers) | TC-30 |
| 21 | US-35 Technical loss | Absence ends the match once as a technical loss; a finished match is not overwritten | Pass (local, short timers) | TC-32 |
| 22 | US-36 Easy challenge | Every door gives a published Easy challenge, whatever the rating | **Partial (changed on purpose)** | see below |
| 23 | NFR-04 Security | HTTPS, protected endpoints refuse guests, salted password hashes | Pass | TC-09, TC-36 |
| 24 | NFR-05 Sandbox | Player code runs isolated with time and memory limits, no secrets | Pass (3 s, 64 MB, separate JVM, allow-list) | backend tests |
| 25 | NFR-07 / NFR-09 Once only | A result, rating change or ban is applied once, even if the event is repeated | Pass | backend tests, TC-29 |

**Total: 24 of 25 criteria Pass, 1 Partial.** Why the timer cases are checked locally: on production they would take 4 to 5 minutes each and need a second account, so the production run skips them. The live demo shows the main flow on production.

**US-36 (Partial):** every door uses only a published challenge, but the level now depends on the players' average rating. Below 1550: three EASY doors and one MEDIUM. Stronger players meet MEDIUM and HARD doors. Reason: with easy doors only, good players solved every door at once and matches lost tension. The change is recorded in the SRS.

## 3. Known limitations (honest list)

| Limitation | Impact | Decision |
| --- | --- | --- |
| Load test of 50 parallel matches (NFR-02, NFR-03) not done | Performance under load not measured | Deferred: free hosting (0.1 CPU) would make the measurement meaningless |
| Menu load time over 100 visits (NFR-01) not measured | Measured by hand only, 1-2 s | Deferred |
| Usability trial with 5 new users (NFR-06) not done | No formal usability evidence | Deferred |
| Free Render plan: the backend sleeps after 15 min idle | The first request can take ~1 min | An uptime monitor pings `/api/health`; a paid plan would fix it |
| Servers are in Frankfurt (EU) | Kazakhstan personal-data localization law not met yet | Must be solved before real paid customers |
| Online payment (Freedom Pay) is built but off | Teachers pay by invoice for now | Waiting for merchant keys |
| Challenge titles, admin pages and admin-added challenges are English only | Minor, for other languages | Accepted |

No Critical or Major issues are open. All issues found in testing (I-01 – I-05) are closed: [qa/issues.md](qa/issues.md) and GitHub Issues.

## 4. Built beyond the charter (not counted)

Bot opponent, practice mode, private rooms and invite links, map voting, friends, duels, spectators, emotes and phrases, replays, best solutions, seasons, quests, achievements, weekend tournament, skins store with a pixel editor, 14 languages, teacher mode with lessons and subscriptions, e-mail confirmation, weekly encrypted DB backup. Full list in [SRS.md](SRS.md) Section 8 and [STATUS.md](STATUS.md).

## 5. Tier: Advanced

| Requirement | Status |
| --- | --- |
| Production and staging separated | Done: `release` -> production, `main` -> staging (https://pixelcode-staging.onrender.com), separate Neon database branch ([DEPLOY.md](DEPLOY.md)) |
| Secrets in environment variables | Done: no secrets in the repository; see `.env.example` and README |
| Manual test table on every acceptance criterion, rerun on production | Done: [qa/test-cases.md](qa/test-cases.md) |
| Automated tests on critical endpoints, CI on PRs | Done: `qa/run_api_tests.py`, backend JUnit tests, GitHub Actions `ci.yml` |
| Major issues fixed or justified | Done: none open |
| README, SRS, API documentation | Done: [README](../README.md), [SRS.md](SRS.md), [API.md](API.md) |
