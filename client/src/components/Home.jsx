import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { gsap } from 'gsap'
import { getMatches } from '../api.js'

const stadiumImages = [
  'https://images.unsplash.com/photo-1540747913346-19e32dc3e97e?auto=format&fit=crop&w=900&q=80',
  'https://images.unsplash.com/photo-1531415074968-036ba1b575da?auto=format&fit=crop&w=900&q=80',
  'https://images.unsplash.com/photo-1508098682722-e99c43a406b2?auto=format&fit=crop&w=900&q=80',
]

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

  return (
    <main>
      <section className="hero-section">
        <div className="hero-overlay" />
        <div className="hero-content">
          <p className="eyebrow">THE GAME NEVER STOPS</p>
          <h1>HAR BALL.<br />HAR FAN.<br /><span>LIVE.</span></h1>
          <p className="hero-subline">
            Every ball. Every roar. Every moment — live and in your hands.
          </p>
          <button
            className="primary-button"
            type="button"
            disabled={!heroMatch || heroMatch.status !== 'live'}
            onClick={() => onWatchLive(heroMatch.id)}
          >
            Watch Live Match
          </button>
        </div>

        <article className="live-score-card" ref={heroCardRef}>
          <div className="live-card-top">
            <span className="live-pill">LIVE</span>
            <span>
              {matchesLoading
                ? 'Loading'
                : matchError
                  ? 'Unavailable'
                  : heroMatch?.status || 'No live match'}
              {heroScoreboard ? ` · ${heroScoreboard.overs} overs` : ''}
            </span>
          </div>
          <div className="team-row">
            <strong>{heroMatch?.battingTeam || '—'}</strong>
            <span>VS</span>
            <strong>{heroMatch?.bowlingTeam || '—'}</strong>
          </div>
          <div className="score-row">
            <strong ref={scoreRef}>
              {heroScoreboard?.runs || 0}/{heroScoreboard?.wickets || 0}
            </strong>
            <span>{heroScoreboard?.overs || '0.0'} overs</span>
          </div>
          <p>{heroMatch?.venue || 'Venue unavailable'}</p>
        </article>
      </section>

      <section className="matches-section section-pad" id="matches">
        <div className="section-heading">
          <div>
            <p className="eyebrow">MATCHES</p>
            <h2>FOLLOW THE ACTION</h2>
          </div>
          <div className="filter-tabs" aria-label="Filter matches">
            {['All', 'Live', 'Upcoming', 'Results'].map((tab) => (
              <button
                type="button"
                key={tab}
                className={filter === tab ? 'active' : ''}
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
            <p className="match-state">No matches available.</p>
          )}
          {visibleMatches.map((match, index) => (
            <article
              className="match-card"
              key={match.id}
              role="button"
              tabIndex="0"
              onClick={() => onWatchLive(match.id)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault()
                  onWatchLive(match.id)
                }
              }}
            >
              <div
                className="stadium-strip"
                style={{ backgroundImage: `url(${stadiumImages[index % stadiumImages.length]})` }}
              >
                <span className={`status-badge ${match.status.toLowerCase()}`}>
                  {match.status}
                </span>
              </div>
              <div className="match-card-body">
                <h3>{match.name}</h3>
                {match.status === 'live' ? (
                  <>
                    <strong>{match.scoreboard.runs}/{match.scoreboard.wickets}</strong>
                    <span>{match.scoreboard.overs} overs</span>
                  </>
                ) : (
                  <strong>{match.status === 'upcoming' ? 'Upcoming' : 'Result'}</strong>
                )}
                <p>{match.venue}</p>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="features-section section-pad">
        <p className="eyebrow">MORE THAN SCORES</p>
        <h2>BUILT FOR THE FAN</h2>
        <div className="feature-grid">
          {[
            ['01', 'BALL BY BALL', 'Every delivery, wicket and turning point as it happens.'],
            ['02', 'PREDICT & CLIMB', 'Back your instinct and rise up the fan leaderboard.'],
            ['03', 'FAN CHAT', 'Talk cricket with fans from every corner of the game.'],
            ['04', 'ASK AI', 'Get instant match insights, stats and answers.'],
          ].map(([number, title, copy]) => (
            <article className="feature-card" key={title}>
              <span>{number}</span>
              <h3>{title}</h3>
              <p>{copy}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="how-section section-pad">
        <p className="eyebrow">HOW IT WORKS</p>
        <h2>THREE STEPS. ONE GAME.</h2>
        <div className="steps-grid">
          {[
            ['01', 'CHOOSE YOUR MATCH', 'Pick a live fixture or check what is coming next.'],
            ['02', 'JOIN THE ACTION', 'Follow scores, predictions and fan conversations.'],
            ['03', 'OWN THE MOMENT', 'Climb the leaderboard and make every ball count.'],
          ].map(([number, title, copy]) => (
            <article key={title}>
              <span>{number}</span>
              <h3>{title}</h3>
              <p>{copy}</p>
            </article>
          ))}
        </div>
      </section>

      <footer>
        <button className="brand footer-brand" type="button" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}>
          <span className="brand-k">KRIK</span>
          <span className="brand-buzz">BUZZ</span>
        </button>
        <p>Cricket, live for every fan.</p>
        <small>© 2026 Krikbuzz Live</small>
      </footer>

      <nav className="bottom-nav" aria-label="Mobile navigation">
        <button type="button" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}>Home</button>
        <button type="button" onClick={() => onWatchLive(1)}>Live</button>
        <button type="button" onClick={() => onWatchLive(1)}>Predict</button>
        <button type="button" onClick={() => onWatchLive(1)}>Chat</button>
        <button type="button" onClick={() => onWatchLive(1)}>Ask</button>
      </nav>
    </main>
  )
}

export default Home
