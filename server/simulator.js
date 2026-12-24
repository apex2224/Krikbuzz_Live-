import { commentaryForBall } from './ai.js'
import { scorePredictions } from './predictions.js'
import { getMatchState } from './score.js'
import { broadcastBall } from './ws.js'

// Demo squads: simulator data only, clearly not a real live feed.
const SQUADS = {
  IND: ['R. Sharma', 'S. Gill', 'V. Kohli', 'S. Iyer', 'K. Rahul', 'H. Pandya', 'R. Jadeja', 'A. Patel', 'K. Yadav', 'J. Bumrah', 'M. Siraj'],
  AUS: ['T. Head', 'D. Warner', 'S. Smith', 'M. Labuschagne', 'G. Maxwell', 'A. Carey', 'M. Stoinis', 'P. Cummins', 'M. Starc', 'A. Zampa', 'J. Hazlewood'],
  PAK: ['B. Azam', 'M. Rizwan', 'F. Zaman', 'S. Ayub', 'I. Ahmed', 'S. Khan', 'I. Wasim', 'S. Afridi', 'N. Shah', 'H. Rauf', 'U. Mir'],
  ENG: ['J. Buttler', 'P. Salt', 'J. Root', 'H. Brook', 'L. Livingstone', 'M. Ali', 'S. Curran', 'C. Woakes', 'A. Rashid', 'J. Archer', 'M. Wood'],
  NZ: ['D. Conway', 'R. Ravindra', 'K. Williamson', 'D. Mitchell', 'G. Phillips', 'T. Latham', 'M. Santner', 'T. Southee', 'T. Boult', 'L. Ferguson', 'I. Sodhi'],
  SA: ['Q. de Kock', 'R. Hendricks', 'A. Markram', 'H. Klaasen', 'D. Miller', 'T. Stubbs', 'M. Jansen', 'K. Rabada', 'A. Nortje', 'K. Maharaj', 'L. Ngidi'],
  SL: ['P. Nissanka', 'K. Mendis', 'C. Asalanka', 'S. Samarawickrama', 'D. Shanaka', 'W. Hasaranga', 'M. Theekshana', 'D. Chameera', 'L. Kumara', 'M. Pathirana', 'D. Wellalage'],
  AFG: ['R. Gurbaz', 'I. Zadran', 'R. Shah', 'H. Shahidi', 'A. Omarzai', 'M. Nabi', 'R. Khan', 'M. Ur Rahman', 'F. Farooqi', 'N. Ul Haq', 'M. Ahmad'],
  NED: ['M. O\'Dowd', 'V. Singh', 'C. Ackermann', 'B. de Leede', 'S. Edwards', 'T. Nidamanuru', 'R. van der Merwe', 'P. van Meekeren', 'L. van Beek', 'A. Dutt', 'V. Kingma'],
}

function squad(team) {
  return SQUADS[team] || [`${team} Batter 1`, `${team} Batter 2`, `${team} Batter 3`]
}

export function playersFor(state) {
  const batting = squad(state.match.batting_team)
  const bowling = squad(state.match.bowling_team)
  const batterIndex = Math.min(state.scoreboard.wickets, batting.length - 1)
  const bowlerIndex = (state.scoreboard.overNumber - 1) % bowling.length
  return { batter: batting[batterIndex], bowler: bowling[bowlerIndex] }
}

export function nextEvent() {
  const events = [
    { runs: 0, wicket: 0, description: 'No run' },
    { runs: 1, wicket: 0, description: 'A quick single' },
    { runs: 1, wicket: 0, description: 'Worked away for one' },
    { runs: 2, wicket: 0, description: 'Driven into the gap for two' },
    { runs: 4, wicket: 0, description: 'Four! Cracked through the covers' },
    { runs: 6, wicket: 0, description: 'Six! Clean strike over long-on' },
    { runs: 0, wicket: 1, description: 'Wicket! The batter is out' },
  ]
  return events[Math.floor(Math.random() * events.length)]
}

export function saveBall(db, matchId, ballData) {
  const state = getMatchState(db, matchId)
  if (!state) throw new Error('Match not found')
  if (!ballData.batter || !ballData.bowler) {
    throw new Error('A ball requires batter and bowler data')
  }

  // seq must stay monotonic even after the demo resets and old balls are
  // deleted, otherwise a reconnecting client with a high since= would
  // silently miss every new ball. matches.last_seq survives the reset.
  const seq = db.prepare(`
    SELECT MAX(
      COALESCE((SELECT MAX(seq) FROM balls WHERE match_id = ?), 0),
      COALESCE((SELECT last_seq FROM matches WHERE id = ?), 0)
    ) + 1 AS seq
  `).get(matchId, matchId).seq
  db.prepare('UPDATE matches SET last_seq = ? WHERE id = ?').run(seq, matchId)

  const event = {
    innings: state.match.innings,
    over: state.scoreboard.overNumber,
    ball: (Number(state.scoreboard.overs.split('.')[1]) || 0) + 1,
    runs: 0,
    wicket: 0,
    description: 'No run',
    legal: 1,
    ...ballData,
  }
  const legalAfter = state.balls.filter((b) => b.legal).length + (event.legal ? 1 : 0)
  const after = {
    runs: state.scoreboard.runs + event.runs,
    wickets: state.scoreboard.wickets + event.wicket,
    overs: `${Math.floor(legalAfter / 6)}.${legalAfter % 6}`,
  }
  event.commentary = commentaryForBall(event, after)

  // Save first, then broadcast: reconnect replay reads the same rows.
  db.prepare(`
    INSERT INTO balls (
      match_id, seq, innings, over, ball, runs, wicket,
      batter, bowler, description, commentary, legal, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    matchId, seq, event.innings, event.over, event.ball, event.runs,
    event.wicket, event.batter, event.bowler, event.description,
    event.commentary, event.legal, Date.now(),
  )

  const payload = { type: 'ball', matchId, seq, ...event }
  broadcastBall(matchId, payload)

  if (event.legal) {
    const completed = db.prepare(`
      SELECT COUNT(*) AS count FROM balls
      WHERE match_id = ? AND innings = ? AND over = ? AND legal = 1
    `).get(matchId, event.innings, event.over).count

    if (completed === 6) {
      const actualRuns = db.prepare(`
        SELECT COALESCE(SUM(runs), 0) AS runs FROM balls
        WHERE match_id = ? AND innings = ? AND over = ?
      `).get(matchId, event.innings, event.over).runs
      scorePredictions(db, matchId, event.innings, event.over, actualRuns)
    }
  }

  // Loop forever for the demo: 10 wickets or 20 overs ends the innings,
  // teams swap; after innings 2 the demo resets to a fresh innings 1.
  const fresh = getMatchState(db, matchId)
  if (fresh.scoreboard.wickets >= 10 || fresh.scoreboard.overNumber > 20) {
    if (fresh.match.innings >= 2) {
      db.prepare('DELETE FROM balls WHERE match_id = ?').run(matchId)
      db.prepare('DELETE FROM predictions WHERE match_id = ?').run(matchId)
      db.prepare('UPDATE matches SET innings = 1 WHERE id = ?').run(matchId)
    } else {
      db.prepare(`
        UPDATE matches
        SET innings = 2, batting_team = bowling_team, bowling_team = batting_team
        WHERE id = ?
      `).run(matchId)
    }
  }

  return payload
}

export function startSimulator(db, matchId = 1, intervalMs = 3000) {
  return setInterval(() => {
    const state = getMatchState(db, matchId)
    if (!state || state.match.status !== 'live') return
    saveBall(db, matchId, { ...nextEvent(), ...playersFor(state) })
  }, intervalMs)
}
