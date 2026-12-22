import { useEffect, useMemo, useRef, useState } from 'react'
import {
  getLeaderboard,
  getMatch,
  submitPrediction,
} from '../api.js'
import { useMatchSocket } from '../useMatchSocket.js'

function deriveScoreboard(balls, fallback) {
  if (!balls.length) return fallback

  let runs = 0
  let wickets = 0
  let legalBalls = 0
  for (const ball of balls) {
    runs += ball.runs
    wickets += ball.wicket
    if (ball.legal) legalBalls += 1
  }

  const completedOvers = Math.floor(legalBalls / 6)
  return {
    ...fallback,
    runs,
    wickets,
    overs: `${completedOvers}.${legalBalls % 6}`,
    runRate: legalBalls ? (runs / (legalBalls / 6)).toFixed(2) : '0.00',
    overNumber: completedOvers + 1,
  }
}

function deriveScorecard(balls, fallback) {
  if (!balls.length) return fallback

  const batting = new Map()
  const bowling = new Map()
  for (const ball of balls) {
    if (!batting.has(ball.batter)) {
      batting.set(ball.batter, { name: ball.batter, runs: 0, balls: 0, fours: 0, sixes: 0 })
    }
    const batter = batting.get(ball.batter)
    batter.runs += ball.runs
    if (ball.legal) batter.balls += 1
    if (ball.runs === 4) batter.fours += 1
    if (ball.runs === 6) batter.sixes += 1

    if (!bowling.has(ball.bowler)) {
      bowling.set(ball.bowler, { name: ball.bowler, runs: 0, balls: 0, wickets: 0 })
    }
    const bowler = bowling.get(ball.bowler)
    bowler.runs += ball.runs
    if (ball.legal) bowler.balls += 1
    bowler.wickets += ball.wicket
  }

  return {
    batting: [...batting.values()],
    bowling: [...bowling.values()],
  }
}

function MatchCentre({ matchId, onBack }) {
  const [matchData, setMatchData] = useState(null)
  const [error, setError] = useState('')
  const [scorecardTab, setScorecardTab] = useState('batting')
  const [chatOpen, setChatOpen] = useState(true)
  const [selectedBucket, setSelectedBucket] = useState('')
  const [predictionStatus, setPredictionStatus] = useState('')
  const [leaderboard, setLeaderboard] = useState({ top10: [], pinned: null })
  const [now, setNow] = useState(0)
  const [newBall, setNewBall] = useState(false)
  const feedRef = useRef(null)
  const nearBottomRef = useRef(true)
  const { balls: socketBalls, status } = useMatchSocket(
    matchId,
    matchData?.match.status === 'live',
  )
  const balls = useMemo(() => {
    const bySequence = new Map(
      (matchData?.balls || []).map((ball) => [ball.seq, ball]),
    )
    socketBalls.forEach((ball) => {
      if (!bySequence.has(ball.seq)) bySequence.set(ball.seq, ball)
    })
    return [...bySequence.values()].sort((a, b) => a.seq - b.seq)
  }, [matchData?.balls, socketBalls])

  useEffect(() => {
    let active = true
    getMatch(matchId)
      .then((data) => {
        if (active) setMatchData(data)
      })
      .catch((requestError) => {
        if (active) setError(requestError.message)
      })
    getLeaderboard(matchId)
      .then((data) => {
        if (active) setLeaderboard(data)
      })
      .catch((requestError) => {
        if (active) {
          setError(requestError.message)
          setLeaderboard({ top10: [], pinned: null })
        }
      })

    return () => {
      active = false
    }
  }, [matchId])

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [])

  const scoreboard = useMemo(
    () => deriveScoreboard(balls, matchData?.scoreboard),
    [balls, matchData?.scoreboard],
  )

  const scorecard = useMemo(
    () => deriveScorecard(balls, matchData?.scorecard),
    [balls, matchData?.scorecard],
  )

  useEffect(() => {
    if (!scoreboard?.overNumber) return
    getMatch(matchId)
      .then((data) => setMatchData(data))
      .catch((requestError) => setError(requestError.message))
  }, [matchId, scoreboard?.overNumber])

  useEffect(() => {
    const feed = feedRef.current
    if (!feed) return

    if (nearBottomRef.current) {
      feed.scrollTop = feed.scrollHeight
      setNewBall(false)
    } else {
      setNewBall(true)
    }
  }, [balls.length])

  function handleFeedScroll() {
    const feed = feedRef.current
    if (!feed) return
    nearBottomRef.current = feed.scrollHeight - feed.scrollTop - feed.clientHeight < 24
    if (nearBottomRef.current) setNewBall(false)
  }

  function goToLatest() {
    const feed = feedRef.current
    if (!feed) return
    feed.scrollTo({ top: feed.scrollHeight, behavior: 'smooth' })
    nearBottomRef.current = true
    setNewBall(false)
  }

  async function handlePrediction() {
    if (!selectedBucket || !scoreboard) return
    setPredictionStatus('')

    try {
      await submitPrediction(matchId, {
        innings: scoreboard.innings,
        over: scoreboard.overNumber,
        bucket: selectedBucket,
      })
      setPredictionStatus('Prediction locked')
      const data = await getLeaderboard(matchId)
      setLeaderboard(data)
    } catch (requestError) {
      setPredictionStatus(requestError.message)
    }
  }

  if (error) {
    return (
      <main className="match-centre match-error">
        <p role="alert">{error}</p>
        <button className="primary-button" type="button" onClick={onBack}>Back to Matches</button>
      </main>
    )
  }

  if (!matchData || !scoreboard || !scorecard) {
    return <main className="match-centre match-loading">Loading match...</main>
  }

  if (matchData.match.status !== 'live') {
    return (
      <main className="match-centre match-status-page">
        <button className="back-button" type="button" onClick={onBack}>Back to Matches</button>
        <p className="eyebrow">{matchData.match.status}</p>
        <h1>{matchData.match.name}</h1>
        <p>
          {matchData.match.status === 'upcoming'
            ? 'This match is upcoming. Live match centre will open when it starts.'
            : 'This match has ended. Live match centre is not available.'}
        </p>
      </main>
    )
  }

  const predictionLocked = now >= matchData.scoreboard.predictionClosesAt
  const scorecardRows = scorecardTab === 'batting'
    ? scorecard.batting
    : scorecard.bowling

  return (
    <main className="match-centre">
      <div className="match-centre-header">
        <button className="back-button" type="button" onClick={onBack}>Back to Matches</button>
        <span className={`socket-status ${status}`}>{status}</span>
      </div>

      <section className="match-title">
        <p className="eyebrow">LIVE MATCH CENTRE</p>
        <h1>{matchData.match.name}</h1>
        <p>{matchData.match.venue}</p>
      </section>

      <div className="match-layout">
        <section className="scoreboard-shell">
          <div className="scoreboard">
            <div className="scoreboard-top">
              <span className="live-pill">LIVE</span>
              <span>{matchData.match.battingTeam} innings</span>
            </div>
            <div className="scoreboard-main">
              <strong>{scoreboard.runs}/{scoreboard.wickets}</strong>
              <span>{scoreboard.overs} overs</span>
            </div>
            <div className="scoreboard-meta">
              <span>Run rate <strong>{scoreboard.runRate}</strong></span>
              <span>Over <strong>{scoreboard.overNumber}</strong></span>
            </div>
          </div>

          {chatOpen && (
            <aside className="fan-chat">
              <div className="fan-chat-title">
                <strong>FAN CHAT</strong>
                <button type="button" onClick={() => setChatOpen(false)}>Hide</button>
              </div>
              <p>No messages yet.</p>
              <input aria-label="Fan chat message" placeholder="Chat unavailable" disabled />
            </aside>
          )}
          {!chatOpen && (
            <button className="chat-toggle" type="button" onClick={() => setChatOpen(true)}>
              Show fan chat
            </button>
          )}
        </section>

        <section className="prediction-panel">
          <p className="eyebrow">PREDICT THIS OVER</p>
          <h2>OVER {scoreboard.overNumber}</h2>
          <div className="bucket-buttons">
            {['0-5', '6-10', '11+'].map((bucket) => (
              <button
                type="button"
                key={bucket}
                className={selectedBucket === bucket ? 'active' : ''}
                disabled={predictionLocked}
                onClick={() => setSelectedBucket(bucket)}
              >
                {bucket}
              </button>
            ))}
          </div>
          <button
            className="submit-button"
            type="button"
            disabled={!selectedBucket || predictionLocked}
            onClick={handlePrediction}
          >
            {predictionLocked ? 'Prediction locked' : 'Lock prediction'}
          </button>
          {predictionStatus && <p className="prediction-status" role="status">{predictionStatus}</p>}
        </section>
      </div>

      <div className="match-detail-grid">
        <section className="ball-feed-section">
          <div className="panel-heading">
            <div>
              <p className="eyebrow">BALL BY BALL</p>
              <h2>LIVE FEED</h2>
            </div>
            {newBall && (
              <button className="new-ball-pill" type="button" onClick={goToLatest}>
                New ball
              </button>
            )}
          </div>
          <div className="ball-feed" ref={feedRef} onScroll={handleFeedScroll}>
            {balls.map((ball) => (
              <article className="ball-row" key={ball.seq}>
                <span>{ball.over}.{ball.ball}</span>
                <strong>{ball.runs === 0 ? 'DOT' : ball.runs}</strong>
                <p>{ball.description}</p>
                {ball.wicket ? <b>WICKET</b> : null}
              </article>
            ))}
          </div>
        </section>

        <section className="scorecard-panel">
          <p className="eyebrow">SCORECARD</p>
          <div className="scorecard-tabs">
            <button
              type="button"
              className={scorecardTab === 'batting' ? 'active' : ''}
              onClick={() => setScorecardTab('batting')}
            >
              Batting
            </button>
            <button
              type="button"
              className={scorecardTab === 'bowling' ? 'active' : ''}
              onClick={() => setScorecardTab('bowling')}
            >
              Bowling
            </button>
          </div>
          <div className="scorecard-table">
            {scorecardRows.map((row) => (
              <div className="scorecard-row" key={row.name}>
                <strong>{row.name}</strong>
                {scorecardTab === 'batting'
                  ? <span>{row.runs} ({row.balls}) · 4s {row.fours} · 6s {row.sixes}</span>
                  : <span>{row.runs}/{row.wickets} · {row.balls} balls</span>}
              </div>
            ))}
          </div>
        </section>
      </div>

      <section className="leaderboard-panel" id="leaderboard">
        <p className="eyebrow">LEADERBOARD</p>
        <h2>TOP FANS</h2>
        <div className="leaderboard-list">
          {leaderboard.top10.map((row) => (
            <div className="leaderboard-row" key={row.id}>
              <span>{row.rank}</span>
              <strong>{row.name}</strong>
              <b>{row.points} pts</b>
            </div>
          ))}
          {leaderboard.pinned && (
            <>
              <div className="leaderboard-separator" />
              <div className="leaderboard-row pinned">
                <span>{leaderboard.pinned.rank}</span>
                <strong>{leaderboard.pinned.name}</strong>
                <b>{leaderboard.pinned.points} pts</b>
              </div>
            </>
          )}
        </div>
      </section>

      <button className="ask-ai-button" type="button" aria-label="Ask AI">
        Ask AI
      </button>
    </main>
  )
}

export default MatchCentre
