import { useEffect, useMemo, useRef, useState } from 'react'
import { gsap } from 'gsap'
import {
  askAI,
  getChat,
  getLeaderboard,
  getMatch,
  sendChat,
  submitPrediction,
} from '../api.js'
import { useMatchSocket } from '../useMatchSocket.js'

// Approved preview: background photo theme per match, crossfades on 4/6/wicket.
const matchPhotos = {
  1: ['/images/hero-mcg-night.jpg', '/images/hero-mcg-dusk.jpg', '/images/hero-under-lights.jpg'],
  2: ['/images/hero-dubai-night.jpg', '/images/hero-under-lights.jpg', '/images/hero-mcg-dusk.jpg'],
  3: ['/images/hero-lords-aerial.jpg', '/images/hero-lords-city.jpg', '/images/hero-under-lights.jpg'],
}
const teamNames = {
  IND: 'India', AUS: 'Australia', PAK: 'Pakistan', ENG: 'England',
  NZ: 'New Zealand', SA: 'South Africa', SL: 'Sri Lanka',
  AFG: 'Afghanistan', NED: 'Netherlands',
}

function ballBadge(ball) {
  if (ball.wicket) return { label: 'W', cls: 'wkt' }
  if (ball.runs === 6) return { label: '6', cls: 'six' }
  if (ball.runs === 4) return { label: '4', cls: 'four' }
  if (ball.runs === 0) return { label: '•', cls: 'dot' }
  return { label: String(ball.runs), cls: '' }
}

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

function MatchCentre({ matchId, onBack, user, onLogin }) {
  const [matchData, setMatchData] = useState(null)
  const [error, setError] = useState('')
  const [scorecardTab, setScorecardTab] = useState('batting')
  const [chatOpen, setChatOpen] = useState(true)
  const [selectedBucket, setSelectedBucket] = useState('')
  const [predictionStatus, setPredictionStatus] = useState('')
  const [leaderboard, setLeaderboard] = useState({ top10: [], pinned: null })
  const [newBall, setNewBall] = useState(false)
  const [chatHistory, setChatHistory] = useState([])
  const [chatText, setChatText] = useState('')
  const [chatStatus, setChatStatus] = useState('')
  const [askOpen, setAskOpen] = useState(false)
  const [askText, setAskText] = useState('')
  const [askAnswer, setAskAnswer] = useState('')
  const loggedIn = Boolean(localStorage.getItem('krikbuzz_token'))
  const feedRef = useRef(null)
  const nearTopRef = useRef(true)
  const scoreRef = useRef(null)
  const lastEventSeqRef = useRef(0)
  const { balls: socketBalls, chatMessages: liveChat, status } = useMatchSocket(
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
    getChat(matchId)
      .then((data) => { if (active) setChatHistory(data.messages || []) })
      .catch(() => {})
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

  // Feed is newest-first: stay pinned to top unless the fan scrolled down
  // to read history, then show the "New ball" pill instead of yanking.
  useEffect(() => {
    const feed = feedRef.current
    if (!feed || balls.length === 0) return
    if (nearTopRef.current) {
      feed.scrollTop = 0
      setNewBall(false)
    } else {
      setNewBall(true)
    }
  }, [balls.length])

  function handleFeedScroll() {
    const feed = feedRef.current
    if (!feed) return
    nearTopRef.current = feed.scrollTop < 24
    if (nearTopRef.current) setNewBall(false)
  }

  function goToLatest() {
    const feed = feedRef.current
    if (!feed) return
    feed.scrollTo({ top: 0, behavior: 'smooth' })
    nearTopRef.current = true
    setNewBall(false)
  }

  // 4 / 6 / wicket: crossfade the stadium photo and pop the score (light GSAP).
  useEffect(() => {
    const latest = balls[balls.length - 1]
    if (!latest || latest.seq <= lastEventSeqRef.current) return
    lastEventSeqRef.current = latest.seq
    if (!(latest.wicket || latest.runs === 4 || latest.runs === 6)) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const animation = gsap.fromTo(
      scoreRef.current,
      { scale: 0.88, y: -2 },
      { scale: 1, y: 0, duration: 0.22, ease: 'back.out(1.7)', clearProps: 'transform' },
    )
    return () => animation.kill()
  }, [balls])

  async function handlePrediction() {
    if (!selectedBucket || !scoreboard) return
    setPredictionStatus('')

    try {
      await submitPrediction(matchId, {
        innings: scoreboard.innings,
        over: scoreboard.overNumber + 1,
        bucket: selectedBucket,
      })
      setPredictionStatus('Prediction locked')
      const data = await getLeaderboard(matchId)
      setLeaderboard(data)
    } catch (requestError) {
      setPredictionStatus(requestError.message)
    }
  }

  const chatMessages = [...chatHistory, ...liveChat.filter(
    (m) => !chatHistory.some((h) => h.id === m.id),
  )]

  async function handleChatSubmit(event) {
    event.preventDefault()
    if (!chatText.trim()) return
    setChatStatus('')
    try {
      await sendChat(matchId, chatText.trim())
      setChatText('')
    } catch (requestError) {
      setChatStatus(requestError.message)
    }
  }

  async function handleAsk(event) {
    event.preventDefault()
    if (!askText.trim()) return
    setAskAnswer('Thinking...')
    try {
      const data = await askAI(matchId, askText.trim())
      setAskAnswer(data.answer)
    } catch (requestError) {
      setAskAnswer(requestError.message)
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

  const scorecardRows = scorecardTab === 'batting'
    ? scorecard.batting
    : scorecard.bowling
  const photos = matchPhotos[matchId] || matchPhotos[1]
  // Photo advances once per four/six/wicket already in the feed.
  const eventCount = balls.filter(
    (ball) => ball.wicket || ball.runs === 4 || ball.runs === 6,
  ).length
  const activePhoto = eventCount % photos.length
  const thisOverBalls = balls.filter(
    (ball) => ball.over === scoreboard.overNumber && ball.legal,
  )
  const feedBalls = [...balls].reverse()

  return (
    <main className="match-centre">
      <div className="match-centre-header">
        <button className="back-button" type="button" onClick={onBack}>← Back to Matches</button>
        <span className={`socket-status ${status}`} role="status">
          {status === 'live' ? 'Live feed connected' : status}
        </span>
      </div>

      <section className={`scoreboard-shell${chatOpen ? '' : ' chat-hidden'}`} aria-label="Live scoreboard">
        <div className="scoreboard-bg" aria-hidden="true">
          {photos.map((photo, index) => (
            <div
              key={photo}
              className={`bg-photo${index === activePhoto ? ' active' : ''}`}
              style={{ backgroundImage: `url(${photo})` }}
            />
          ))}
        </div>

        <div className="scoreboard">
          <div className="scoreboard-top">
            <span className="live-pill"><span className="dot" aria-hidden="true" />Live</span>
            <span>{matchData.match.name}</span>
            <span>{scoreboard.innings === 1 ? '1st' : '2nd'} innings</span>
            <span className="demo">Demo</span>
          </div>
          <div className="scoreboard-main">
            <div className="team-line">
              <span className="team-badge">{matchData.match.battingTeam}</span>
              <span className="team-name">
                {teamNames[matchData.match.battingTeam] || matchData.match.battingTeam}
              </span>
              <span className="big-score" ref={scoreRef}>
                {scoreboard.runs}<span className="wkts">/{scoreboard.wickets}</span>
              </span>
            </div>
            <div className="team-line">
              <span className="team-badge away">{matchData.match.bowlingTeam}</span>
              <span className="team-name dim">
                {teamNames[matchData.match.bowlingTeam] || matchData.match.bowlingTeam}
              </span>
              <span className="yet-to-bat">yet to bat</span>
            </div>
          </div>
          <div className="scoreboard-meta">
            <span><b>{scoreboard.overs}</b> overs</span>
            <span>Run rate <b>{scoreboard.runRate}</b></span>
            <span>Over <b>{scoreboard.overNumber}</b></span>
          </div>
          <div className="this-over" aria-label="This over">
            <span className="lbl">This over</span>
            {thisOverBalls.length === 0 && <span className="lbl">waiting for first ball…</span>}
            {thisOverBalls.map((ball) => {
              const badge = ballBadge(ball)
              return (
                <span key={ball.seq} className={`ball-badge ${badge.cls}`} title={ball.description}>
                  {badge.label}
                </span>
              )
            })}
          </div>
          <p className="photo-caption">
            <b>{matchData.match.name}</b> · {matchData.match.venue} · photo changes on four, six and wicket
          </p>
        </div>

        {chatOpen ? (
          <aside className="fan-chat" aria-label="Fan chat">
            <div className="fan-chat-title">
              <strong>Fan Chat</strong>
              <span className="tag">Live</span>
              <button type="button" onClick={() => setChatOpen(false)} aria-expanded="true">
                <span className="cdot" aria-hidden="true" />Hide chat
              </button>
            </div>
            <div className="fan-chat-messages" aria-live="polite">
              {chatMessages.length === 0 && (
                <p className="empty">No messages yet. Be the first fan here.</p>
              )}
              {chatMessages.slice(-30).map((message) => (
                <p
                  key={message.id}
                  className={`chat-msg${user && message.name === user.name ? ' me' : ''}`}
                >
                  <span className="who">{message.name}</span>
                  {message.text}
                </p>
              ))}
            </div>
            {chatStatus && <p className="chat-status" role="alert">{chatStatus}</p>}
            {loggedIn ? (
              <form className="chat-form" onSubmit={handleChatSubmit}>
                <input
                  aria-label="Fan chat message"
                  placeholder="Type a message…"
                  value={chatText}
                  maxLength={280}
                  onChange={(event) => setChatText(event.target.value)}
                />
                <button className="send-btn" type="submit" disabled={!chatText.trim()}>
                  Send
                </button>
              </form>
            ) : (
              <form className="chat-form" onSubmit={(event) => { event.preventDefault(); onLogin?.() }}>
                <input aria-label="Login to chat" placeholder="Login to join the chat" disabled />
                <button className="send-btn" type="submit">Login</button>
              </form>
            )}
          </aside>
        ) : (
          <button
            className="chat-toggle"
            type="button"
            aria-expanded="false"
            onClick={() => setChatOpen(true)}
          >
            <span className="cdot" aria-hidden="true" />Show chat
          </button>
        )}
      </section>

      <div className="match-grid-layout">
        <section className="card" aria-label="Ball by ball feed">
          <div className="panel-heading">
            <div>
              <h2>Ball by ball <span className="tag">AI commentary</span></h2>
              <p className="sub">Latest ball on top. Scroll for full history.</p>
            </div>
            {newBall && (
              <button className="new-ball-pill" type="button" onClick={goToLatest}>
                New ball ↑
              </button>
            )}
          </div>
          <div className="feed-wrap">
            <div className="ball-feed" ref={feedRef} onScroll={handleFeedScroll}>
              {feedBalls.length === 0 && (
                <p className="feed-empty">Waiting for the first ball… the simulator bowls every 3 seconds.</p>
              )}
              {feedBalls.map((ball) => {
                const badge = ballBadge(ball)
                return (
                  <article className="ball-row" key={ball.seq}>
                    <span className="ov">{ball.over}.{ball.ball}</span>
                    <span className={`ball-badge ${badge.cls}`}>{badge.label}</span>
                    <div>
                      <p className="desc">
                        {ball.batter} to {ball.bowler} — {ball.description}
                      </p>
                      {ball.commentary && (
                        <p className="ai"><b>AI</b>{ball.commentary}</p>
                      )}
                    </div>
                  </article>
                )
              })}
            </div>
          </div>
        </section>

        <div>
          <section className="card prediction-panel" id="predict" aria-label="Predict the next over">
            <h2>Predict next over <span className="tag">Over {scoreboard.overNumber + 1}</span></h2>
            <p className="sub">
              How many runs in over {scoreboard.overNumber + 1}? Exact bucket 10 pts, adjacent 3 pts.
              Locks when the over starts.
            </p>
            <div className="bucket-buttons">
              {['0-5', '6-10', '11+'].map((bucket) => (
                <button
                  type="button"
                  key={bucket}
                  className={selectedBucket === bucket ? 'active' : ''}
                  aria-pressed={selectedBucket === bucket}
                  onClick={() => setSelectedBucket(bucket)}
                >
                  <span className="r">{bucket}</span>
                  <span className="p">runs</span>
                </button>
              ))}
            </div>
            <button
              className="submit-button"
              type="button"
              disabled={!selectedBucket}
              onClick={handlePrediction}
            >
              Lock prediction
            </button>
            {predictionStatus && (
              <p className="prediction-status" role="status">{predictionStatus}</p>
            )}
          </section>

          <section className="card" id="leaderboard" aria-label="Prediction leaderboard" style={{ marginTop: 16 }}>
            <h2>Leaderboard <span className="tag">Top 10</span></h2>
            <p className="sub">Top predictors in this match. Your rank stays pinned below.</p>
            <div className="leaderboard-list">
              {leaderboard.top10.length === 0 && (
                <p className="leaderboard-empty">No predictions yet. Predict the next over to get on the board.</p>
              )}
              {leaderboard.top10.map((row) => (
                <div className="leaderboard-row" key={row.id}>
                  <span className="rank">{row.rank}</span>
                  <strong>{row.name}</strong>
                  {leaderboard.pinned && row.id === leaderboard.pinned.id && (
                    <span className="you-tag">You</span>
                  )}
                  <span className="pts">{row.points} pts</span>
                </div>
              ))}
              {leaderboard.pinned && leaderboard.pinned.rank > 10 && (
                <>
                  <div className="leaderboard-separator" aria-hidden="true">···</div>
                  <div className="leaderboard-row pinned">
                    <span className="rank">{leaderboard.pinned.rank}</span>
                    <strong>{leaderboard.pinned.name}</strong>
                    <span className="you-tag">You</span>
                    <span className="pts">{leaderboard.pinned.points} pts</span>
                  </div>
                </>
              )}
            </div>
          </section>
        </div>
      </div>

      <section className="card" aria-label="Scorecard" style={{ marginTop: 16 }}>
        <div className="scorecard-tabs" role="tablist" aria-label="Scorecard">
          <button
            type="button"
            role="tab"
            aria-selected={scorecardTab === 'batting'}
            className={scorecardTab === 'batting' ? 'active' : ''}
            onClick={() => setScorecardTab('batting')}
          >
            Batting
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={scorecardTab === 'bowling'}
            className={scorecardTab === 'bowling' ? 'active' : ''}
            onClick={() => setScorecardTab('bowling')}
          >
            Bowling
          </button>
        </div>
        <div>
          {scorecardRows.length === 0 && (
            <p className="scorecard-empty">Scorecard fills in as balls are bowled.</p>
          )}
          {scorecardRows.map((row) => (
            <div className="scorecard-row" key={row.name}>
              <strong>{row.name}</strong>
              {scorecardTab === 'batting' ? (
                <span><b>{row.runs}</b> ({row.balls}) · 4s {row.fours} · 6s {row.sixes}</span>
              ) : (
                <span>
                  {Math.floor(row.balls / 6)}.{row.balls % 6} ov · <b>{row.runs}/{row.wickets}</b>
                  {' '}· Econ {row.balls ? (row.runs / (row.balls / 6)).toFixed(2) : '0.00'}
                </span>
              )}
            </div>
          ))}
        </div>
      </section>

      {askOpen && (
        <section className="ask-ai-panel" role="dialog" aria-label="Ask the match AI">
          <div className="fan-chat-title">
            <h2>Ask AI <span className="tag">Match data only</span></h2>
            <button className="ask-close" type="button" aria-label="Close Ask AI" onClick={() => setAskOpen(false)}>
              ✕
            </button>
          </div>
          <p className="sub">
            Ask about {matchData.match.name} — score, top scorer, run rate.
            Answers come only from stored match data.
          </p>
          <form className="ask-form" onSubmit={handleAsk}>
            <input
              aria-label="Ask a question about this match"
              placeholder="What is the score?"
              value={askText}
              onChange={(event) => setAskText(event.target.value)}
            />
            <button className="send-btn" type="submit" disabled={!askText.trim()}>Ask</button>
          </form>
          {askAnswer && (
            <div className="ask-answer" role="status">
              <b>Answer</b>
              <p>{askAnswer}</p>
            </div>
          )}
        </section>
      )}
      <button
        className="ask-ai-button"
        type="button"
        aria-label="Ask AI"
        aria-expanded={askOpen}
        onClick={() => setAskOpen((open) => !open)}
      >
        <span className="fab-icon" aria-hidden="true">?</span>
        Ask AI
      </button>
    </main>
  )
}

export default MatchCentre
