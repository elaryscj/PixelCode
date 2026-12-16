# PixelCode Arena REST API

Base URL: production `https://pixelcode-api.onrender.com/api`, local `http://localhost:8080/api`. All paths below are relative to it.

**Postman:** import [PixelCode-Arena.postman_collection.json](PixelCode-Arena.postman_collection.json) (all endpoints below, grouped like this page). `POST /auth/login` saves the token for the other requests.

## Conventions

- **Format:** JSON in and out (`Content-Type: application/json`), except the payment callback (form in, XML out) and skin images (PNG).
- **Authentication:** `Authorization: Bearer <token>`. The token is returned by `POST /auth/register` and `POST /auth/login`; it stops working after a password change or reset. Students in a lesson have no account and send `X-Lesson-Token: <token>` (returned by `POST /lessons/{code}/join`).
- **Who** column: *guest* = no token needed; *player* = any signed-in user; *admin* = user listed in `ADMIN_USERNAMES`; *teacher* = player with an active teacher subscription or trial; *student* = lesson token.
- **Errors:** status 400 (invalid input), 401 (no or expired token), 403 (not allowed, e.g. not an admin or banned), 404, 409 (action not possible in the current state, e.g. "Walk up to the door first"), 429 (rate limit; body has `retryAfterSeconds`), 503 (code checker busy). Body: `{"message": "...", "field": "username"}` (`field` only for form errors).
- **Language:** server messages and challenge texts follow the `Accept-Language` header (14 languages).
- **Rate limits:** per IP and per user on all `/api/**` except `/health`; stricter limits on register, login, forgot-password and e-mail resend.

## Real-time (WebSocket)

STOMP over WebSocket at `/ws` (production `wss://pixelcode-api.onrender.com/ws`).

| Direction | Destination | Content |
| --- | --- | --- |
| client -> server | `/app/game/move` | position and animation of the player (checked by the server: speed limits, no teleport) |
| server -> client | `/topic/room/{code}` | room lobby changes (player joined, ready, map vote, match start) |
| server -> client | `/topic/room/{code}/game` | match events: opponent position, doors opened, emotes, phrases, finish |
| server -> client | `/topic/inbox/{channel}` | private: friend requests and duel invitations (`channel` is an HMAC of the user id, from `/auth/me`) |

## Endpoints

### Health and public data
| Method | Path | Who | What it does |
| --- | --- | --- | --- |
| GET | `/health` | guest | `{"status":"ok","region":"frankfurt"}`; used by the uptime monitor |
| GET | `/health/deep` | guest | also checks the database connection |
| GET | `/stats` | guest | players online, players in the queue, running matches (menu line) |
| GET | `/seasons/current` | guest | current monthly season and its end time |
| GET | `/leaderboard` | guest | top players by rating (rank, username, rating) |
| GET | `/avatars/{id}` | guest | profile picture of a user |
| GET | `/cosmetics/{skinId}/texture` | guest | 32x16 texture of a skin (for the animation rig) |
| GET | `/cosmetics/{skinId}/image` | guest | preview picture of a skin |

### Account (US-01 – US-04, US-08)
| Method | Path | Who | What it does |
| --- | --- | --- | --- |
| POST | `/auth/register` | guest | create an account (`username` 2-16, `email`, `password` 8-72); returns the token |
| POST | `/auth/login` | guest | sign in; wrong username or password give the same 401 message |
| POST | `/auth/forgot` | guest | request a password reset link; same answer whether the e-mail exists or not |
| POST | `/auth/reset` | guest | set a new password with the token from the e-mail |
| GET | `/auth/me` | player | the signed-in user (rating, PIXELS, skin, admin / teacher flags) |
| GET | `/profile/{id}` | player (own id) | profile data |
| PUT | `/profile/{id}` | player (own id) | change username / e-mail (a new e-mail must be confirmed again) |
| PUT | `/profile/{id}/avatar` | player (own id) | upload a profile picture |
| PUT | `/profile/{id}/password` | player (own id) | change the password (needs the old one) |
| DELETE | `/profile/{id}` | player (own id) | delete the account and its data (body must confirm) |
| GET | `/profile/email/verify?token=` | guest | confirm the e-mail address from the link in the e-mail |
| POST | `/profile/{id}/email/resend` | player (own id) | send the confirmation link again (max 3 per hour) |

### Matchmaking and rooms (US-09 – US-11, US-32)
| Method | Path | Who | What it does |
| --- | --- | --- | --- |
| POST | `/matchmaking/join` | player | enter the ranked queue; 403 with the end time if the player is banned |
| GET | `/matchmaking/status` | player | `IDLE`, `SEARCHING` (seconds waited) or `MATCHED` (`roomCode`) |
| POST | `/matchmaking/cancel` | player | leave the queue |
| POST | `/rooms` | player | create a private room (invite link `/join/CODE`) |
| GET | `/rooms/mine` | player | the player's open room, if any |
| GET | `/rooms/{code}` | guest | room state: players, ratings, ready flags, map votes, join deadline |
| POST | `/rooms/{code}/join` | player | join a room (refused if a player blocked the other) |
| POST | `/rooms/{code}/ready` | player | mark ready; the match starts when both are ready |
| POST | `/rooms/{code}/vote` | player | vote for a map (`mapId` 0-5) |
| POST | `/rooms/{code}/rematch` | player | offer / accept a rematch after a match |
| POST | `/rooms/{code}/leave` | player | leave the room |

### Match (US-12 – US-21, US-24, US-25, US-33 – US-35)
| Method | Path | Who | What it does |
| --- | --- | --- | --- |
| GET | `/games/{code}` | player in the match | full match state: map, both positions, doors, timers, result (also used to reconnect) |
| POST | `/games/{code}/doors/{cp}/open` | player in the match | open door `cp` (1-4) at position `x,y`: returns the challenge and starts the 4-minute server timer |
| POST | `/games/{code}/doors/{cp}/submit` | player in the match | submit Java code; checked in the sandbox; unlocks the door if all tests pass |
| POST | `/games/{code}/finish` | player in the match | claim the finish at position `x,y`; the server checks all doors are open and the player is at the exit |
| POST | `/games/{code}/emote` | player in the match | send an emote (`wave`, `dance`) to the opponent |
| POST | `/games/{code}/phrase` | player in the match | send a quick phrase (fixed list) |
| GET | `/games/history?limit=20` | player | the player's last matches with results and rating changes |
| GET | `/games/{code}/watch` | friend of a player, admin | spectate a running match |
| GET | `/replays/{code}` | player of that match | replay of a finished match (kept 14 days) |
| GET | `/solutions/match/{code}` | player of that match | doors of the match with challenge ids |
| GET | `/solutions/{challengeId}` | player who met the challenge | shortest and fastest accepted solutions |

### Practice
| Method | Path | Who | What it does |
| --- | --- | --- | --- |
| GET | `/practice/challenge?difficulty=EASY` | player | a random published challenge (EASY / MEDIUM / HARD); optional `exclude` = ids to skip |
| POST | `/practice/challenge/{id}/check` | player | check code against the challenge's tests (nothing is recorded) |

### Progress, social, store
| Method | Path | Who | What it does |
| --- | --- | --- | --- |
| GET | `/leaderboard/me` | player | the player's own rank, even outside the top (US-27) |
| GET | `/progress` | player | daily quests, achievements, season places, login streak |
| POST | `/progress/daily-login` | player | claim the daily login reward (once per UTC day) |
| GET | `/progress/unseen` | player | number of new rewards since the last visit |
| POST | `/progress/seen` | player | mark rewards as seen |
| GET | `/tournament` | player | weekend tournament table and the player's points |
| GET | `/players/{id}` | friend or self | public profile: rating, record, achievements, last 10 matches |
| GET | `/friends` | player | friends with online status and pending requests |
| POST | `/friends/requests` | player | send a friend request by `name` |
| POST | `/friends/requests/{id}/accept` | player | accept a request |
| DELETE | `/friends/requests/{id}` | player | decline / cancel a request or remove a friend |
| POST | `/friends/{userId}/challenge` | player | invite an online friend to a duel |
| GET | `/friends/invites` | player | pending duel invitations |
| POST | `/friends/invites/{code}/dismiss` | player | dismiss an invitation |
| GET | `/blocks` | player | blocked players |
| POST | `/blocks/{userId}` | player | block a player |
| DELETE | `/blocks/{userId}` | player | unblock |
| GET | `/store` | player | skins with price and ownership, PIXELS balance (US-28) |
| POST | `/store/buy/{skinId}` | player | buy a skin; price deducted once on the server (US-31) |
| POST | `/store/equip/{skinId}` | player | equip an owned skin (US-29) |

### Teacher mode and lessons
| Method | Path | Who | What it does |
| --- | --- | --- | --- |
| GET | `/teacher/plans` | guest | subscription plans and prices |
| GET | `/teacher/status` | player | teacher access, trial and end date |
| POST | `/teacher/trial` | player | start the free trial (once per account) |
| POST | `/teacher/request` | player | send a subscription request (plan, school, contact) |
| POST | `/payments/checkout` | player | start an online card payment (Freedom Pay), returns the payment page URL |
| GET | `/payments/{orderId}` | player (own order) | payment status |
| POST | `/payments/freedom/result` | Freedom Pay | signed payment callback; activates the subscription once |
| GET | `/lessons` | teacher | the teacher's lessons |
| POST | `/lessons` | teacher | create a lesson (title, map, 4 challenges, 5-180 minutes); returns the join code |
| GET | `/lessons/catalog` | teacher | challenges to pick from (own tasks first) |
| GET | `/lessons/tasks` | teacher | the teacher's own tasks |
| POST | `/lessons/tasks` | teacher | create an own task (the reference solution must pass its tests) |
| PUT | `/lessons/tasks/{id}` | teacher | edit an own task |
| POST | `/lessons/{code}/start` | teacher | start the lesson |
| POST | `/lessons/{code}/end` | teacher | end the lesson |
| GET | `/lessons/{code}/board` | teacher | live table: every student and door |
| GET | `/lessons/{code}/students/{id}` | teacher | all submissions of one student |
| POST | `/lessons/{code}/join` | guest | a student joins with a `name`; returns the lesson token |
| GET | `/lessons/{code}/me` | student | the student's state in the lesson |
| POST | `/lessons/{code}/doors/{door}/open` | student | open a door: returns the task |
| POST | `/lessons/{code}/doors/{door}/submit` | student | submit code for the door |
| POST | `/lessons/{code}/finish` | student | reach the exit |

### Administration (US-22, US-23, US-30)
| Method | Path | Who | What it does |
| --- | --- | --- | --- |
| GET | `/admin/challenges` | admin | all challenges with published flag |
| POST | `/admin/challenges` | admin | add a challenge; published only if the reference solution passes every test |
| POST | `/admin/challenges/{id}/withdraw` | admin | hide from new matches (running matches keep it) |
| POST | `/admin/challenges/{id}/publish` | admin | publish again |
| GET | `/admin/cosmetics` | admin | all store items |
| POST | `/admin/cosmetics` | admin | publish a skin (name, texture, price, season-prize flag) |
| PUT | `/admin/cosmetics/{id}` | admin | edit a skin |
| GET | `/admin/cosmetics/{id}/texture` | admin | texture for the pixel editor |
| POST | `/admin/cosmetics/{id}/publish`, `/withdraw` | admin | show / hide a skin in the store |
| GET | `/admin/users?q=` | admin | search users |
| POST | `/admin/users/{id}/balance` | admin | change a player's PIXELS |
| POST | `/admin/users/{id}/teacher` | admin | give / extend / remove teacher access (+30 days, +1 year, no end, off) |
| GET | `/admin/users/teacher-requests` | admin | open subscription requests |
| POST | `/admin/users/teacher-requests/{requestId}/close` | admin | close a request |
| GET | `/admin/stats?days=30` | admin | matches and per-challenge solve rate, attempts, solve time |
| GET | `/payments/admin/recent` | admin | recent online payments |

## Examples

**Register**
```http
POST /api/auth/register
{"username": "alice", "email": "alice@example.com", "password": "Passw0rd!x"}

200 {"id": 42, "username": "alice", "rating": 1500, "token": "eyJ...", "pixels": 1000, "admin": false, "teacher": false, "emailVerified": false, ...}
400 {"message": "Username must be 2-16 characters: letters, digits or underscore", "field": "username"}
409 {"message": "Username is already in use"}
```

**Enter matchmaking and wait**
```http
POST /api/matchmaking/join          (Authorization: Bearer eyJ...)
200 {"state": "SEARCHING", "waitedSeconds": 0, "playersInQueue": 1}

GET /api/matchmaking/status
200 {"state": "MATCHED", "roomCode": "A020CB", "playersInQueue": 0}
```

**Open a door and submit a solution**
```http
POST /api/games/A020CB/doors/1/open
{"x": 62, "y": 3}
200 {"cpNum": 1, "title": "...", "difficulty": "EASY", "description": "...", "inputDescription": "...", "outputDescription": "...", "functionName": "solve", "initialCode": "...", "examples": [...], "secondsRemaining": 240}
409 {"message": "Walk up to the door first"}

POST /api/games/A020CB/doors/1/submit
{"code": "class Solution { int solve(int[] a) { ... } }"}
200 {"passed": true, "passedCount": 6, "total": 6, "errorMessage": null, "details": [...], "unlocked": true, "matchOver": false, "secondsRemaining": 0}
```

The test script [`docs/qa/run_api_tests.py`](qa/run_api_tests.py) calls most of these endpoints and is a runnable reference.


## Review

Checked by Arman (backend), 2026-12-04, against AuthController, RoomController,
GameController, PracticeController, ProgressController.
Result: endpoints and HTTP methods in API.md match the code of these 5 controllers.
Found: GET /practice/challenge also takes an optional `exclude` parameter (ids of challenges to skip), it was missing in API.md - added in this PR.
