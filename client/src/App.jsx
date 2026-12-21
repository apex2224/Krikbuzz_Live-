import { useState } from 'react'
import Header from './components/Header.jsx'
import AuthModal from './components/AuthModal.jsx'
import Home from './components/Home.jsx'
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

  function handleAuth(nextUser) {
    setUser(nextUser)
    setAuthOpen(false)
  }

  function handleLogout() {
    localStorage.removeItem('krikbuzz_token')
    localStorage.removeItem('krikbuzz_user')
    setUser(null)
  }

  function handleNavigate(nextPage) {
    setPage(nextPage)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  return (
    <>
      <Header
        user={user}
        onLogin={() => setAuthOpen(true)}
        onLogout={handleLogout}
        onNavigate={handleNavigate}
      />

      {page === 'home' ? (
        <Home onWatchLive={() => handleNavigate('match-centre')} />
      ) : (
        <main className="placeholder-page">
          <p className="eyebrow">KRIKBUZZ LIVE</p>
          <h1>Match centre coming</h1>
          <button className="primary-button" type="button" onClick={() => handleNavigate('home')}>
            Back to home
          </button>
        </main>
      )}

      {authOpen && (
        <AuthModal onClose={() => setAuthOpen(false)} onAuth={handleAuth} />
      )}
    </>
  )
}

export default App
