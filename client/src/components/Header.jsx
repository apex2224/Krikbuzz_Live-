import { useEffect, useRef, useState } from 'react'

function Header({ user, onLogin, onLogout, onNavigate }) {
  const [menuOpen, setMenuOpen] = useState(false)
  const menuRef = useRef(null)

  useEffect(() => {
    function closeMenu(event) {
      if (menuRef.current && !menuRef.current.contains(event.target)) {
        setMenuOpen(false)
      }
    }

    document.addEventListener('mousedown', closeMenu)
    return () => document.removeEventListener('mousedown', closeMenu)
  }, [])

  const initials = user?.name
    ? user.name
        .split(' ')
        .map((part) => part[0])
        .join('')
        .slice(0, 2)
        .toUpperCase()
    : 'K'

  return (
    <header className="site-header">
      <button className="brand" type="button" onClick={() => onNavigate('home')}>
        KRIK<span>BUZZ</span>
      </button>

      <nav className="desktop-nav" aria-label="Main navigation">
        <button type="button" onClick={() => onNavigate('home')}>Home</button>
        <button type="button" onClick={() => onNavigate('match-centre')}>Live</button>
        <button type="button" onClick={() => onNavigate('match-centre')}>Matches</button>
        <button type="button" onClick={() => onNavigate('match-centre')}>Leaderboard</button>
      </nav>

      {user ? (
        <div className="profile-wrap" ref={menuRef}>
          <button
            className="profile-button"
            type="button"
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((open) => !open)}
          >
            <span className="avatar">{initials}</span>
            <span className="profile-name">{user.name}</span>
          </button>
          {menuOpen && (
            <div className="profile-menu" role="menu">
              <span>{user.email}</span>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false)
                  onLogout()
                }}
              >
                Log out
              </button>
            </div>
          )}
        </div>
      ) : (
        <button className="login-button" type="button" onClick={onLogin}>
          Login / Sign up
        </button>
      )}
    </header>
  )
}

export default Header
