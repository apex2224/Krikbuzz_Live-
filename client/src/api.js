const API_BASE = '/api'

// Shared fetch wrapper for API calls and auth headers.
export async function apiFetch(path, options = {}) {
  const token = localStorage.getItem('krikbuzz_token')
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  }

  if (token) headers.Authorization = `Bearer ${token}`

  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  })

  let data = {}
  try {
    data = await response.json()
  } catch {
    // A non-JSON response will use the status text below.
  }

  if (!response.ok) {
    throw new Error(data.error || data.message || response.statusText || 'Request failed')
  }

  return data
}

export function getMatch(matchId) {
  return apiFetch(`/matches/${matchId}`)
}

export function getMatches() {
  return apiFetch('/matches')
}

export function submitPrediction(matchId, prediction) {
  return apiFetch(`/matches/${matchId}/predictions`, {
    method: 'POST',
    body: JSON.stringify(prediction),
  })
}

export function getLeaderboard(matchId) {
  return apiFetch(`/matches/${matchId}/leaderboard`)
}

export function getChat(matchId) {
  return apiFetch(`/matches/${matchId}/chat`)
}

export function sendChat(matchId, text) {
  return apiFetch(`/matches/${matchId}/chat`, {
    method: 'POST',
    body: JSON.stringify({ text }),
  })
}

export function askAI(matchId, question) {
  return apiFetch(`/matches/${matchId}/ask`, {
    method: 'POST',
    body: JSON.stringify({ question }),
  })
}
