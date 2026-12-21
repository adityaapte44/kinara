// The signed-in session, as kept in localStorage.
const TOKEN = 'kinara_token'
const REFRESH = 'kinara_refresh_token'
const USER = 'kinara_user'

export const getToken = () => localStorage.getItem(TOKEN)
export const getRefreshToken = () => localStorage.getItem(REFRESH)
export const setToken = (token) => localStorage.setItem(TOKEN, token)
export const setRefreshToken = (token) => localStorage.setItem(REFRESH, token)

export function isTokenExpired(token) {
  try {
    const payload = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')))
    return payload.exp * 1000 < Date.now()
  } catch {
    return true
  }
}

export function clearSession() {
  localStorage.removeItem(TOKEN)
  localStorage.removeItem(REFRESH)
  localStorage.removeItem(USER)
}

// The stored user, or null. An expired access token is fine as long as there
// is a refresh token to get a new one with (see api/client.js).
export function readUser() {
  const token = getToken()
  if (!token || (isTokenExpired(token) && !getRefreshToken())) return null
  try {
    return JSON.parse(localStorage.getItem(USER))
  } catch {
    return null
  }
}

export function storeUser(user) {
  localStorage.setItem(USER, JSON.stringify(user))
}
