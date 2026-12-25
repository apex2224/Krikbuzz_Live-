Krikbuzz Live — Architecture
Diagram
flowchart LR
Browser[React client] -->|REST /api| Express[Express server]
Browser -->|WS /ws?matchId&since| Hub[WebSocket hub]
Simulator[Simulator, ball / 3s] --> Save[saveBall]
Save --> DB[(SQLite)]
Save --> Hub
Express --> DB
Hub -->|replay missed seq, then live| Browser
Express --> AI[ai.js commentary / ask / moderation]
Data model
users(id, name, email UNIQUE, password_hash, role fan|admin, created_at)
matches(id, name, batting_team, bowling_team, venue, status, innings, prediction_closes_at, over_starts_at, created_at) — id 1 is the always-live demo match (demo alias in URLs).
balls(id, match_id FK, seq, innings, over, ball, runs, wicket, batter, bowler, description, commentary, legal, created_at, UNIQUE(match_id, seq))
predictions(id, match_id FK, user_id FK, innings, over, bucket, points, created_at, UNIQUE(match_id, user_id, innings, over))
chat(id, match_id FK, user_id FK, text, created_at)
Ball flow
Simulator (or admin POST /simulate) builds an event with real player
names from the demo squads.
saveBall assigns the next per-match seq, generates commentary from
the ball data, inserts the row, then broadcasts {type:"ball", seq, ...}
to every socket watching that match. Save-first means replay and live
read the same truth.
On the 6th legal ball of an over, predictions for that over are scored:
exact bucket 10 points, adjacent bucket 3.
10 wickets or 20 overs ends the innings; teams swap. After innings 2
the demo resets, so the demo match is always live. matches.last_seq
survives the reset, so seq stays monotonic forever and a client
reconnecting with an old since never misses new balls.
Reconnect flow
The client stores its last seen seq per match. On (re)connect it opens
/ws?matchId=<id>&since=<lastSeq>; the server replays every stored ball
with seq > since in ascending order, then live balls continue on the
same socket. The client dedupes by seq, so no ball is missed or doubled.
Predictions
Fans predict the next over's runs bucket before it starts. The server
rejects a prediction once the target over has begun (409) and the unique
constraint enforces one prediction per fan per over.
Trade-offs
SQLite vs Postgres: zero-setup, one file, perfect for a single-service
demo and judging; write concurrency is the ceiling.
Raw ws vs Socket.IO: the seq/replay contract stays explicit and
explainable; we hand-roll reconnect on the client.
Single service vs split API/WS: one deploy, server serves client/dist;
scaling out needs the Redis step below.
Rule-based AI vs hosted LLM: commentary/ask are grounded by construction
and never block or invent; a model can replace server/ai.js behind
the same contract when AI_API_KEY is provided.
What breaks first at 100,000 fans
One Node process holding 100k sockets and broadcasting from memory, plus
SQLite write locking. Fix: run multiple server instances behind a load
balancer, publish each saved ball to Redis pub/sub (G1) so every instance
fans out to its own sockets, move storage to Postgres, and put chat rate
limits in Redis. The seq/replay contract does not change.
Security
Passwords bcrypt-hashed; JWT Bearer auth; role checked server-side on
every admin route (simulate returns 403 for fans).
Chat is moderated before saving (422) and rate-limited (5/10s, 429).
Secrets come from env; .env, _.db_, node_modules, dist are
gitignored. Change JWT_SECRET and seeded passwords in production.
