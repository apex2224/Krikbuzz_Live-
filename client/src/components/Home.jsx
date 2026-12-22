import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { gsap } from 'gsap'

const MATCHES = [
  {
    id: 1,
    status: 'Live',
    teams: 'IND vs AUS',
    score: 'IND 182/4',
    detail: '18.2 overs',
    venue: 'Wankhede Stadium, Mumbai',
  },
  {
    id: 2,
    status: 'Live',
    teams: 'IND vs PAK',
    score: 'PAK 146/6',
    detail: '16.4 overs',
    venue: 'Narendra Modi Stadium, Ahmedabad',
  },
  {
    id: 3,
    status: 'Live',
    teams: 'ENG vs NZ',
    score: 'ENG 201/3',
    detail: '19.1 overs',
    venue: 'Edgbaston, Birmingham',
  },
  {
    id: 4,
    status: 'Upcoming',
    teams: 'SA vs SL',
    score: 'Starts 7:30 PM',
    detail: 'T20 International',
    venue: 'Newlands, Cape Town',
  },
  {
    id: 5,
    status: 'Upcoming',
    teams: 'WI vs BAN',
    score: 'Starts 9:00 PM',
    detail: 'T20 International',
    venue: 'Kensington Oval, Bridgetown',
  },
  {
    id: 6,
    status: 'Results',
    teams: 'AFG vs NED',
    score: 'AFG won by 28 runs',
    detail: 'Final score: 224/6',
    venue: 'Sharjah Cricket Stadium',
  },
]

const stadiumImages = [
  'https://images.unsplash.com/photo-1540747913346-19e32dc3e97e?auto=format&fit=crop&w=900&q=80',
  'https://images.unsplash.com/photo-1531415074968-036ba1b575da?auto=format&fit=crop&w=900&q=80',
  'https://images.unsplash.com/photo-1508098682722-e99c43a406b2?auto=format&fit=crop&w=900&q=80',
]

function Home({ onWatchLive }) {
  const [filter, setFilter] = useState('All')
  const [runs, setRuns] = useState(182)
  const [balls, setBalls] = useState(110)
  const [wickets, setWickets] = useState(4)
  const [scoreEvent, setScoreEvent] = useState(null)
  const heroCardRef = useRef(null)
  const scoreRef = useRef(null)
  const matchGridRef = useRef(null)

  // Demo score updates locally until the live API is connected.
  useEffect(() => {
    const timer = setInterval(() => {
      const events = [
        { type: 'dot', runs: 0, wickets: 0 },
        { type: 'single', runs: 1, wickets: 0 },
        { type: 'four', runs: 4, wickets: 0 },
        { type: 'six', runs: 6, wickets: 0 },
        { type: 'wicket', runs: 0, wickets: 1 },
      ]
      const event = events[Math.floor(Math.random() * events.length)]

      setRuns((current) => current + event.runs)
      setBalls((current) => current + 1)
      setWickets((current) => Math.max(0, current - event.wickets))
      setScoreEvent({ type: event.type, id: Date.now() })
    }, 3000)

    return () => clearInterval(timer)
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
    if (filter === 'All') return MATCHES
    return MATCHES.filter((match) => match.status === filter)
  }, [filter])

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
          <button className="primary-button" type="button" onClick={onWatchLive}>
            Watch Live Match
          </button>
        </div>

        <article className="live-score-card" ref={heroCardRef}>
          <div className="live-card-top">
            <span className="live-pill">LIVE</span>
            <span>1st ODI · 18.2 overs</span>
          </div>
          <div className="team-row">
            <strong>IND</strong>
            <span>VS</span>
            <strong>AUS</strong>
          </div>
          <div className="score-row">
            <strong ref={scoreRef}>{runs}/{wickets}</strong>
            <span>{balls} balls</span>
          </div>
          <p>Wankhede Stadium, Mumbai</p>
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
          {visibleMatches.map((match, index) => (
            <article className="match-card" key={match.id}>
              <div
                className="stadium-strip"
                style={{ backgroundImage: `url(${stadiumImages[index % stadiumImages.length]})` }}
              >
                <span className={`status-badge ${match.status.toLowerCase()}`}>
                  {match.status}
                </span>
              </div>
              <div className="match-card-body">
                <h3>{match.teams}</h3>
                <strong>{match.score}</strong>
                <span>{match.detail}</span>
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
          KRIK<span>BUZZ</span>
        </button>
        <p>Cricket, live for every fan.</p>
        <small>© 2026 Krikbuzz Live</small>
      </footer>

      <nav className="bottom-nav" aria-label="Mobile navigation">
        <button type="button" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}>Home</button>
        <button type="button" onClick={onWatchLive}>Live</button>
        <button type="button" onClick={onWatchLive}>Predict</button>
        <button type="button" onClick={onWatchLive}>Chat</button>
        <button type="button" onClick={onWatchLive}>Ask</button>
      </nav>
    </main>
  )
}

export default Home
