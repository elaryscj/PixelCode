# PixelCode Arena release notes

## v0.9.6-beta (2 December 2026)

### Added
- **108 new challenges, 150 in total** (60 EASY, 60 MEDIUM, 30 HARD), all original. New topics: strings, matrices, stacks and queues, hash maps, sorting, binary search, bit tricks and dynamic programming (edit distance, coin change, paths in a grid, word break, decode ways and more). Every challenge has at least 6 tests including an edge case (empty array, negative numbers, a single element...).
- All new texts are translated into the 13 other languages.
- **No repeats:** a door does not give a player a challenge they met in their last 40 doors (about 10 matches) while fresh ones of the wanted level are left.

### Fixed
- The code checker refused `StringBuilder.length()`, `setLength()` and `charAt()` ("AbstractStringBuilder is not available"): these methods are declared on StringBuilder's hidden parent class, which was missing from the sandbox allowlist.

### Tested
- Backend tests: 79 passed. Each new challenge was written twice (a Python reference computes the expected answers, the Java reference must pass them in the real sandbox). New tests: StringBuilder methods allowed, door picking avoids recent challenges (21 runs) and still works when every challenge is recent. Local stack: the seeder added 108 challenges to PostgreSQL; a HARD challenge was served in Russian through the practice API and its reference solution passed 6/6.


## v0.9.5-beta (2 December 2026)

Code freeze moved to Friday, 4 December 2026, 23:59 (see README).

### Added
- **Jumping feels precise.** Tap jump for a short hop, hold it for the full jump (the full jump is unchanged, so every map plays as before). A jump pressed just before landing is no longer lost. Jumping into the rim of a floor above slides you into the gap instead of stopping you.
- **Ceiling hits** land with a flash, sparks, falling grit, the block jolting, the character squashing and a steel clank; harder landings squash the character too.
- **Respawn:** the character bursts into its own pixels and a teleport beam rebuilds it at the last safe spot.
- **Doors** stop the action for a split second and punch the camera in when they open.
- **Arena depth:** the city backdrop drifts with the player (parallax), a soft light follows the character, doors light the wall around them (red sealed, amber with a task open, cyan open).
- **Race music:** a synthesized layer swells over the lo-fi track when the rival is ahead or one door is left, and drives hard once every door is open. It follows the music volume.
- **Icicles** redrawn: ice clusters with a frosted cap, a glint and melt drips, hanging from frost on the ceiling.

### Fixed
- FROST LINE: the spot under a dropping icicle could be saved as the respawn point, so the player died again on every respawn (90 repeat deaths in a 100-second simulation, now 0).

### Tested
- Backend tests: 57 passed (bot pathfinder on all 6 maps with the corner correction). Frontend type check and build. Physics simulations: full jump height unchanged (14.8), short hop 7.2, buffered jump, corner correction, respawn safety on all 6 maps. Checked in the browser on practice maps 0 and 3.


## v0.9.4-beta (25 November 2026)

### Added
- **E-mail confirmation (soft).** The welcome e-mail carries a confirmation link (valid 3 days, works on any device without logging in). Until it is opened you can play as usual; the main menu shows "!" on the Profile tile and the profile offers "Send the link again" (at most 3 per hour). Changing the e-mail asks for a new confirmation and the old link stops working. Password reset links go only to confirmed addresses. Accounts created before this release count as confirmed. New texts in all 14 languages.

### Fixed
- Characters' hair was cut off at the top in poses that lift the body (walking, jumping, the win celebration): frames now have 2 spare rows on top; the figure keeps its size.

### Tested
- Backend tests: 57 passed (2 new: confirmation link, forged link, changed e-mail). Frontend type check and build; all 24 animation frames of a skin checked for the hair; sprite size in practice measured unchanged.

## v0.9.3-beta (24 November 2026)

### Fixed
- I-05: on DATA STREAM door 1 could be opened from the start position (it was inside the server's "at the door" range). Door 1 moved further from the start.

### Changed
- The API test script deletes the test accounts it created at the end of a run (`--keep-accounts` to keep them); the qa* accounts from earlier runs were removed from production.

### Tested
- Backend tests: 55 passed. Local API run on DATA STREAM: 29 passed, 0 failed, 6 skipped (TC-17 PASS), test accounts deleted afterwards.

## v0.9.2-beta (24 November 2026)

### Changed
- **Every screen fits the window.** Duel, practice, lesson and spectator screens use the full window height with no page scroll; arenas keep a fixed square shape per player and grow to the largest size that fits (FitBox), so maps are never stretched on wide or narrow screens. Text sizes follow the window. The main menu, mode select, finding a match and the match lobby fit one screen (checked from 844x390 to 2560x1440; a very small phone may still scroll a few pixels). Leaderboard, admin, profile and the replay's details still scroll.
- **Sounds:** footsteps (by surface), landing thud, ceiling bump, door hiss.
- **Doors** open with sliding leaves, steam and sparks.
- **First practice:** a guided start (move, jump, open door 1, climb a floor), shown once, skippable, in all 14 languages.
- **Phones turned sideways:** a mini-map of the rival's run in the corner of your arena.

### Tested
- Frontend type check and build; screenshots of the duel, practice, menu and lobby at 1280x720, 1366x768, 1440x900, 1920x1080, 2560x1440, 1180x820 and 844x390.

## v0.9.1-beta (24 November 2026)

Released after the original code freeze date (23 November, later moved to 4 December) as an exception: the arena looked unfinished next to other 2D games, and players could jump up through the floors. Tested on staging and production before the tag.

### Changed
- **Solid floors.** Fixed platforms are solid blocks: you bump your head on the underside and the sides stop you. Lifts, blinking and crumbling blocks stay one-way. Same rules in the browser (physics.ts) and in the bot's server copy (BotPhysics.java).
- **All six maps rebuilt** for solid floors: four floors 24 apart (enough room to jump spikes under a ceiling); the way up is a gap in the floor above with a step, a lift or a bounce pad. Themes kept (acid pillars, ice and icicles, lifts and belts, moving blocks, phase blocks). Door and exit positions changed (server MapGeometry and the QA script updated).
- **New look of the arena:** steel block platforms, a layered background per map (city, factory or server hall), steel spikes, numbered door plates, a light beam over the exit once all doors are open.
- **Dust** when jumping and landing.
- **Bigger arena, less on screen:** the duel and practice arenas fill the screen; name and rating appear once, no site navigation over the match, one quiet row of emotes and phrases, practice stats on the arena, key hints that fade.
- Footer shows the real version (was a hard-coded "v1.0-beta").

### Fixed
- Piston Works: the F2 lift no longer passes through a player standing under it (open shaft under the lift); Data Stream blinking steps no longer touch a standing player's head.
- Bot route planning skips falls to lower floors: about twice as fast as before.

### Tested
- Backend tests: 55 passed (the bot finds a route through every map from three start times).
- 24 November 2026, production, after the deploy: API test run 29 passed, 0 failed, 6 skipped (timer and admin cases); `docs/qa/results-2026-11-24-prod-v0.9.1.json`.

### Known limitations
- Replays of matches played before this version are drawn on the new maps (positions do not match the new walls). Replays are kept 14 days.
- Everything listed under v0.9-beta below.

## v0.9-beta (24 November 2026)
Beta release for the SOE 205 capstone defense. Code freeze: see README.

### Included
- **Core 1v1 race (all 22 Must stories):** sign-up / sign-in, Quick Play matchmaking by rating, versus screen, the same map for both players, live opponent position, four doors with Java challenges checked on the server, 4-minute auto-opening doors, server-decided finish, Elo rating applied once, 5-minute join and reconnect windows with bans and technical results.
- **All Should and Could stories:** password reset by e-mail, sign-out, cancel search, withdraw challenges, leaderboard with your position, store with animated pixel skins, admin skin editor, 14 languages, music and sound settings, fullscreen.
- **Beyond the SRS:** PIXEL_BOT when nobody else is queuing (gentler for a newcomer's first match), practice mode with real tasks, private rooms and invite links, seasons, quests, achievements, friends, duels, blocking, spectator mode, emotes and quick phrases, replays, best solutions, weekend tournament, teacher mode for classes, admin statistics, weekly encrypted database backup.

### Fixed since Week 10 testing
- I-01 username input stops at 16 characters in the register form.
- I-02 sign-in and recovery pages show the real server location.
- I-03 admin page fits phone screens.
- I-04 unknown addresses and malformed requests return 404 / 400 instead of 500.

### Tested
- 24 November 2026, production: API test run 29 passed, 0 failed, 6 skipped (timer and admin cases); see docs/qa/test-cases.md.

### Known limitations
- Free hosting: the backend sleeps after 15 minutes without visitors; the first request can take up to a minute.
- Only Java is supported for solutions.
- Performance targets NFR-01 – NFR-03 (100 visits, 50 concurrent matches) are not load-tested yet; NFR-06 usability test is planned.
- Edge and Firefox were not tested (Chrome, Safari and phones were).
- Online payment for the teacher subscription is switched off until the merchant account is approved.
- Servers are in Frankfurt (Germany); storing Kazakhstan users' personal data abroad needs a legal review before a public launch.
