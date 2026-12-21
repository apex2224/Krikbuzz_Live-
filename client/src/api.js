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
