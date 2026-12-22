import { useEffect, useRef, useState } from 'react'

function Header({ user, onLogin, onLogout, onNavigate, activeNav }) {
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

  const navigation = [
    ['home', 'Home'],
    ['live', 'Live'],
    ['matches', 'Matches'],
    ['leaderboard', 'Leaderboard'],
  ]

  return (
    <header className="site-header">
      <button className="brand" type="button" onClick={() => onNavigate('home')}>
        <span className="brand-k">KRIK</span>
        <span className="brand-buzz">BUZZ</span>
      </button>

      <nav className="desktop-nav" aria-label="Main navigation">
        {navigation.map(([target, label]) => (
          <button
            type="button"
            key={target}
            className={activeNav === target ? 'active' : ''}
            onClick={() => onNavigate(target)}
          >
            {label}
          </button>
        ))}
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

      <nav className="mobile-nav" aria-label="Mobile main navigation">
        {navigation.map(([target, label]) => (
          <button
            type="button"
            key={target}
            className={activeNav === target ? 'active' : ''}
            onClick={() => onNavigate(target)}
          >
            {label}
          </button>
        ))}
      </nav>
    </header>
  )
}

export default Header
