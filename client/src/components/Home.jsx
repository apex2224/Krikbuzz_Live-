import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { gsap } from 'gsap'
import { getMatches } from '../api.js'

// Approved preview stadium photos, one theme per live match.
const stadiumImages = [
  '/images/hero-mcg-night.jpg',
  '/images/hero-dubai-night.jpg',
  '/images/hero-lords-aerial.jpg',
  '/images/hero-under-lights.jpg',
  '/images/hero-mcg-dusk.jpg',
]

const teamNames = {
  IND: 'India', AUS: 'Australia', PAK: 'Pakistan', ENG: 'England',
  NZ: 'New Zealand', SA: 'South Africa', SL: 'Sri Lanka',
  AFG: 'Afghanistan', NED: 'Netherlands',
}

function Home({ onWatchLive }) {
  const [filter, setFilter] = useState('All')
  const [scoreEvent, setScoreEvent] = useState(null)
  const [matches, setMatches] = useState([])
  const [matchError, setMatchError] = useState('')
  const [matchesLoading, setMatchesLoading] = useState(true)
  const heroCardRef = useRef(null)
  const scoreRef = useRef(null)
  const matchGridRef = useRef(null)
  const previousScoreRef = useRef(null)

  useEffect(() => {
    let active = true

    function loadMatches() {
      getMatches()
        .then((data) => {
          if (!active) return
          const nextMatches = data.matches
          setMatches(nextMatches)
          setMatchesLoading(false)

          const nextScore = nextMatches.find(
            (match) => match.status === 'live',
          )?.scoreboard
          const previousScore = previousScoreRef.current
          if (nextScore && previousScore) {
            const runDelta = nextScore.runs - previousScore.runs
            const wicketDelta = nextScore.wickets - previousScore.wickets
            if (wicketDelta > 0) {
              setScoreEvent({ type: 'wicket', id: Date.now() })
            } else if (runDelta >= 6) {
              setScoreEvent({ type: 'six', id: Date.now() })
            } else if (runDelta >= 4) {
              setScoreEvent({ type: 'four', id: Date.now() })
            }
          }
          previousScoreRef.current = nextScore
        })
        .catch((requestError) => {
          if (active) {
            setMatchError(requestError.message)
            setMatchesLoading(false)
          }
        })
    }

    loadMatches()
    const timer = window.setInterval(loadMatches, 3000)
    return () => {
      active = false
      window.clearInterval(timer)
    }
  }, [])

  useLayoutEffect(() => {
    const context = gsap.context(() => {
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

      gsap.from(heroCardRef.current, {
        opacity: 0,
        y: 18,
        duration: 0.26,
        ease: 'power2.out',
        clearProps: 'opacity,transform',
      })
    }, heroCardRef)

    return () => context.revert()
  }, [])

  useEffect(() => {
    if (!scoreEvent || !['four', 'six', 'wicket'].includes(scoreEvent.type)) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

    const animation = gsap.fromTo(
      scoreRef.current,
      { scale: 0.88, y: -2 },
      {
        scale: 1,
        y: 0,
        duration: 0.22,
        ease: 'back.out(1.7)',
        clearProps: 'transform',
      },
    )

    return () => animation.kill()
  }, [scoreEvent])

  const visibleMatches = useMemo(() => {
    if (filter === 'All') return matches
    const normalizedFilter = filter === 'Results' ? 'result' : filter.toLowerCase()
    return matches.filter(
      (match) => match.status.toLowerCase() === normalizedFilter,
    )
  }, [filter, matches])

  const heroMatch = useMemo(
    () => matches.find((match) => match.status === 'live'),
    [matches],
  )
  const heroScoreboard = heroMatch?.scoreboard

  useLayoutEffect(() => {
    const context = gsap.context(() => {
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

      gsap.from(matchGridRef.current?.querySelectorAll('.match-card') || [], {
        opacity: 0,
        y: 12,
        duration: 0.18,
        stagger: 0.02,
        ease: 'power2.out',
        clearProps: 'opacity,transform',
      })
    }, matchGridRef)

    return () => context.revert()
  }, [visibleMatches])

  const liveCount = matches.filter((match) => match.status === 'live').length

  return (
    <main>
      <section className="hero-section">
        <div className="hero-overlay" />
        <div className="hero-inner">
          <div className="hero-content">
            <p className="hero-live-tag">
              <span className="dot" aria-hidden="true" />
              {matchesLoading ? 'Loading matches' : `${liveCount} matches live now · Pick yours`}
            </p>
            <h1>HAR BALL.<br />HAR FAN.<br /><span>LIVE.</span></h1>
            <p className="hero-subline">
              Pick a live match and only that match opens: ball-by-ball scores
              with AI commentary, next-over predictions, a fan leaderboard
              and live chat over the game.
            </p>
            <div className="hero-actions">
              <button
                className="primary-button"
                type="button"
                disabled={!heroMatch}
                onClick={() => heroMatch && onWatchLive(heroMatch.id)}
              >
                Pick a live match
              </button>
              <button
                className="ghost-button"
                type="button"
                onClick={() => document.getElementById('matches')?.scrollIntoView({ behavior: 'smooth' })}
              >
                All matches
              </button>
            </div>
            <div className="hero-chips">
              <div className="hero-chip"><strong>Every ball</strong><span>AI commentary</span></div>
              <div className="hero-chip"><strong>10 pts</strong><span>Exact prediction</span></div>
              <div className="hero-chip"><strong>Top 10</strong><span>Fan leaderboard</span></div>
            </div>
            {heroMatch && (
              <p className="hero-photo-note">
                Featured · <b>{heroMatch.name}</b> · {heroMatch.venue}
              </p>
            )}
          </div>

          <article className="live-score-card" ref={heroCardRef} aria-label="Featured live match">
            <div className="live-card-top">
              <span className="live-pill"><span className="dot" aria-hidden="true" />Live</span>
              <span>Featured</span>
              <span>{heroScoreboard ? `${heroScoreboard.innings === 1 ? '1st' : '2nd'} innings` : 'Demo match'}</span>
              <span className="demo">Demo</span>
            </div>
            {matchesLoading && <p className="match-state">Loading live score...</p>}
            {!matchesLoading && matchError && <p className="match-state" role="alert">{matchError}</p>}
            {!matchesLoading && !matchError && !heroMatch && (
              <p className="match-state">No live match right now.</p>
            )}
            {heroMatch && heroScoreboard && (
              <>
                <div className="team-line">
                  <span className="team-badge">{heroMatch.battingTeam}</span>
                  <span className="team-name">{teamNames[heroMatch.battingTeam] || heroMatch.battingTeam}</span>
                  <span className="big-score" ref={scoreRef}>
                    {heroScoreboard.runs}<span className="wkts">/{heroScoreboard.wickets}</span>
                  </span>
                </div>
                <div className="team-line">
                  <span className="team-badge away">{heroMatch.bowlingTeam}</span>
                  <span className="team-name dim">{teamNames[heroMatch.bowlingTeam] || heroMatch.bowlingTeam}</span>
                  <span className="yet-to-bat">yet to bat</span>
                </div>
                <div className="live-card-meta">
                  <span><b>{heroScoreboard.overs}</b> overs</span>
                  <span>CRR <b>{heroScoreboard.runRate}</b></span>
                  <span>{heroMatch.venue}</span>
                </div>
                <button
                  className="primary-button watch-btn"
                  type="button"
                  onClick={() => onWatchLive(heroMatch.id)}
                >
                  Watch {heroMatch.name} live →
                </button>
              </>
            )}
          </article>
        </div>
      </section>

      <section className="matches-section section-pad" id="matches">
        <div className="section-inner">
          <div className="section-heading">
            <div>
              <p className="eyebrow">Matches</p>
              <h2>Follow the action</h2>
            </div>
            <div className="filter-tabs" aria-label="Filter matches">
              {['All', 'Live', 'Upcoming', 'Results'].map((tab) => (
                <button
                  type="button"
                  key={tab}
                  className={filter === tab ? 'active' : ''}
                  aria-pressed={filter === tab}
                  onClick={() => setFilter(tab)}
                >
                  {tab}
                </button>
              ))}
            </div>
          </div>

          <div className="match-grid" ref={matchGridRef}>
            {matchesLoading && <p className="match-state">Loading matches...</p>}
            {!matchesLoading && matchError && <p className="match-state" role="alert">{matchError}</p>}
            {!matchesLoading && !matchError && visibleMatches.length === 0 && (
              <p className="match-state">No {filter.toLowerCase()} matches right now.</p>
            )}
            {visibleMatches.map((match, index) => (
              <button
                type="button"
                className="match-card"
                key={match.id}
                onClick={() => onWatchLive(match.id)}
                aria-label={`Open ${match.name}, ${match.status}`}
              >
                <span
                  className="stadium-strip"
                  style={{ display: 'block', backgroundImage: `url(${stadiumImages[index % stadiumImages.length]})` }}
                >
                  <span className={`status-badge ${match.status.toLowerCase()}`}>
                    {match.status === 'live' && <span className="dot" aria-hidden="true" />}
                    {match.status}
                  </span>
                  <span className="venue-tag">{match.venue}</span>
                </span>
                <span className="match-card-body" style={{ display: 'block' }}>
                  <h3>{match.name}</h3>
                  {match.status === 'live' ? (
                    <span className="match-card-score">
                      <strong>{match.scoreboard.runs}<span className="wkts">/{match.scoreboard.wickets}</span></strong>
                      <span>{match.scoreboard.overs} overs · CRR {match.scoreboard.runRate}</span>
                    </span>
                  ) : (
                    <span className="match-card-score">
                      <strong>{match.status === 'upcoming' ? 'Upcoming' : 'Result'}</strong>
                    </span>
                  )}
                  <p>{teamNames[match.battingTeam] || match.battingTeam} vs {teamNames[match.bowlingTeam] || match.bowlingTeam}</p>
                  <span className="card-cta">
                    {match.status === 'live' ? 'Watch live →' : 'View match →'}
                  </span>
                </span>
              </button>
            ))}
          </div>
        </div>
      </section>

      <section className="features-section section-pad">
        <div className="section-inner">
          <p className="eyebrow">More than scores</p>
          <h2>Built for the fan</h2>
          <div className="feature-grid">
            {[
              ['01', 'Ball by ball', 'Every delivery, wicket and turning point as it happens, with AI commentary on each ball.'],
              ['02', 'Predict & climb', 'Call the next over before it starts. Exact bucket earns 10 points, close earns 3.'],
              ['03', 'Fan chat', 'Talk cricket with fans live, in a glass chat that floats over the scoreboard.'],
              ['04', 'Ask AI', 'Ask about the score, top scorer or run rate. Answers come only from this match data.'],
            ].map(([number, title, copy]) => (
              <article className="feature-card" key={title}>
                <span>{number}</span>
                <h3>{title}</h3>
                <p>{copy}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="how-section section-pad">
        <div className="section-inner">
          <p className="eyebrow">How it works</p>
          <h2>Three steps. One game.</h2>
          <div className="steps-grid">
            {[
              ['01', 'Choose your match', 'Pick a live fixture. Only that match opens in the live centre.'],
              ['02', 'Join the action', 'Follow every ball, predict the next over and chat with fans.'],
              ['03', 'Own the moment', 'Climb the leaderboard and make every ball count.'],
            ].map(([number, title, copy]) => (
              <article key={title}>
                <span>{number}</span>
                <h3>{title}</h3>
                <p>{copy}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <footer>
        <button className="brand" type="button" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}>
          KRIK<span className="brand-buzz">BUZZ</span>
        </button>
        <p>Cricket, live for every fan.</p>
        <small>© 2026 Krikbuzz Live · Demo simulator matches, ball every 3 seconds</small>
      </footer>
    </main>
  )
}

export default Home
