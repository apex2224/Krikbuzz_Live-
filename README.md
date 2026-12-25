Krikbuzz Live
Real-time cricket match centre: live scoreboard, ball-by-ball feed with
commentary, next-over predictions, leaderboard, fan chat and an Ask AI
panel that answers only from stored match data. Built for the India AI
Open Round 2 brief. The live data comes from a built-in simulator
(a ball every 3 seconds, demo match always live), not a real cricket API.
Stack: React + Vite (plain CSS), Node + Express, raw ws WebSocket,
SQLite (better-sqlite3), JWT + bcryptjs. Single service in production:
the server serves the built client.
Setup
npm install
npm --prefix client install
cp .env.example .env # optional, dev defaults work without it
npm run build # builds client/dist
npm start # http://localhost:3000
Development (hot reload, Vite proxies /api and /ws to :3000):
npm run dev # server :3000 + client :5173
Tests (8 tests: JD contract end-to-end, scoreboard legal balls,
prediction scoring 10/3/0, seq monotonic across demo reset,
commentary score, moderation, Ask grounding/refusal):
npm test
Environment (.env.example)
Variable
Default
Purpose
PORT
3000
Server port
JWT_SECRET
dev fallback
Sign auth tokens, change in production
ADMIN_EMAIL / ADMIN_PASSWORD
admin@krikbuzz.live / Admin@12345
Seeded admin login
FAN_EMAIL / FAN_PASSWORD
fan@krikbuzz.live / Fan@12345
Seeded fan login
AI_API_KEY
empty
Optional; without it commentary/ask use the grounded rule engine
DB_PATH
server/data/krikbuzz.db
SQLite file
SIMULATOR_INTERVAL_MS
3000
Ball interval
Test logins (for judges)
Fan: fan@krikbuzz.live / Fan@12345
Admin: admin@krikbuzz.live / Admin@12345 (can call POST /simulate)
Feature status
Requirement
Status
M1 Auth, fan/admin roles server-enforced
Done
M2 Sequenced balls, scoreboard, legal-ball overs, run rate
Done
M3 WebSocket fan-out, reconnect replay by seq
Done
M4 Predictions before the over, one per fan per over, 10/3 scoring, leaderboard top 10 + pinned rank
Done
M5 Fan chat realtime, 5 msgs/10s rate limit, abuse moderation HTTP 422
Done
M6 Commentary per ball from ball data, Ask grounded in stored data with refusal
Done (rule engine; AI_API_KEY optional)
M7 Responsive mobile UI, loading/empty/error states, keyboard basics
Done
G1 Redis pub/sub across instances
Not done (single instance; see ARCHITECTURE.md)
G2 AI innings summary
Not done
Bonus: push wickets, PWA offline, voice Ask
Not done
API
Method
Path
Auth
Notes
GET
/api/health

- {status:"ok"}
  POST
  /api/auth/signup
- {email,password,name} -> {token,user}
  POST
  /api/auth/login
- {email,password} -> {token,user}
  GET
  /api/matches
- All matches with scoreboards
  GET
  /api/matches/:id
- Match, scoreboard, scorecard, balls (demo = match 1)
  GET
  /api/matches/:id/balls?since=<seq>
- {balls:[...]} after seq
  WS
  /ws?matchId=<id>&since=<seq>
- Replays missed balls in order, then live; ball JSON has type:"ball" and increasing seq; chat arrives as type:"chat"
  POST
  /api/matches/:id/predictions
  Bearer
  {innings,over,bucket} bucket 0-5/6-10/11+, before that over starts
  GET
  /api/matches/:id/leaderboard
  optional
  {top10, pinned}
  GET
  /api/matches/:id/chat
- Last 100 messages
  POST
  /api/matches/:id/chat
  Bearer
  {text}, 422 on abuse, 429 over rate limit
  POST
  /api/matches/:id/ask
- {question} -> {answer}, stored data only
  POST
  /api/matches/:id/simulate
  Admin
  Creates one ball now, 403 for fans
  AI usage log
  Commentary: generated per ball from the ball row only (batter, bowler,
  runs, wicket, score) by server/ai.js; never blocks the feed because
  the ball is saved and broadcast with the commentary attached.
  Ask: answers are computed from stored balls/scorecard; unanswerable or
  future questions are refused, numbers are never invented.
  Moderation: blocklist check on chat text before saving.
  No external model is called by default. AI_API_KEY is reserved for an
  optional model swap that must keep the same grounded contract.
