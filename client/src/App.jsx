import { useState } from 'react'
import Header from './components/Header.jsx'
import AuthModal from './components/AuthModal.jsx'
import Home from './components/Home.jsx'
import MatchCentre from './components/MatchCentre.jsx'
import './styles.css'

// Restore a saved profile without breaking the app if storage is invalid.
function getSavedUser() {
  try {
    return JSON.parse(localStorage.getItem('krikbuzz_user'))
  } catch {
    return null
  }
}

function App() {
  const [authOpen, setAuthOpen] = useState(false)
  const [user, setUser] = useState(getSavedUser)
  const [page, setPage] = useState('home')
  const [selectedMatchId, setSelectedMatchId] = useState(1)
  const [activeNav, setActiveNav] = useState('home')

  function handleAuth(nextUser) {
    setUser(nextUser)
    setAuthOpen(false)
  }

  function handleLogout() {
    localStorage.removeItem('krikbuzz_token')
    localStorage.removeItem('krikbuzz_user')
    setUser(null)
  }

  function handleNavigate(target, matchId) {
    if (matchId) setSelectedMatchId(matchId)

    if (target === 'home' || target === 'matches') {
      setPage('home')
      setActiveNav(target)
      window.setTimeout(() => {
        if (target === 'matches') {
          document.getElementById('matches')?.scrollIntoView({ behavior: 'smooth' })
        } else {
          window.scrollTo({ top: 0, behavior: 'smooth' })
        }
      }, 100)
      return
    }

    setPage('match-centre')
    setActiveNav(target === 'match-centre' ? 'live' : target)
    window.setTimeout(() => {
      const anchor = { leaderboard: 'leaderboard', predict: 'predict' }[target]
      if (anchor) {
        document.getElementById(anchor)?.scrollIntoView({ behavior: 'smooth' })
      } else if (target === 'ask') {
        document.querySelector('.ask-ai-button')?.click()
        window.scrollTo({ top: 0, behavior: 'smooth' })
      } else {
        window.scrollTo({ top: 0, behavior: 'smooth' })
      }
    }, 150)
  }

  return (
    <>
      <Header
        user={user}
        onLogin={() => setAuthOpen(true)}
        onLogout={handleLogout}
        onNavigate={handleNavigate}
        activeNav={activeNav}
      />

      {page === 'home' ? (
        <Home onWatchLive={(matchId) => handleNavigate('match-centre', matchId)} />
      ) : (
        <MatchCentre
          key={selectedMatchId}
          matchId={selectedMatchId}
          user={user}
          onLogin={() => setAuthOpen(true)}
          onBack={() => handleNavigate('matches')}
        />
      )}

      <nav className="bottom-nav" aria-label="Mobile navigation">
        {[
          ['home', 'Home'],
          ['live', 'Live'],
          ['predict', 'Predict'],
          ['chat', 'Chat'],
          ['ask', 'Ask AI'],
        ].map(([target, label]) => (
          <button
            key={target}
            type="button"
            className={activeNav === target ? 'active' : ''}
            onClick={() => handleNavigate(target === 'home' ? 'home' : target)}
          >
            {label}
          </button>
        ))}
      </nav>

      {authOpen && (
        <AuthModal onClose={() => setAuthOpen(false)} onAuth={handleAuth} />
      )}
    </>
  )
}

export default App
