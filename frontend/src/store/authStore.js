import { create } from 'zustand'
import { logout as apiLogout } from '../api/client'

function isTokenExpired(token) {
  try {
    const payload = JSON.parse(atob(token.split('.')[1]))
    return payload.exp * 1000 < Date.now()
  } catch {
    return true
  }
}

const useAuthStore = create((set, get) => ({
  user: null,
  token: null,
  isAuthenticated: false,

  login(token, user) {
    localStorage.setItem('kinara_token', token)
    localStorage.setItem('kinara_user', JSON.stringify(user))
    set({ user, token, isAuthenticated: true })
  },

  async logout() {
    const refreshToken = localStorage.getItem('kinara_refresh_token')
    if (refreshToken) {
      try {
        await apiLogout(refreshToken)
      } catch {
        // proceed regardless
      }
    }
    localStorage.removeItem('kinara_token')
    localStorage.removeItem('kinara_refresh_token')
    localStorage.removeItem('kinara_user')
    set({ user: null, token: null, isAuthenticated: false })
  },

  hydrate() {
    const token = localStorage.getItem('kinara_token')
    const userJson = localStorage.getItem('kinara_user')
    if (token && !isTokenExpired(token) && userJson) {
      try {
        const user = JSON.parse(userJson)
        set({ user, token, isAuthenticated: true })
      } catch {
        localStorage.removeItem('kinara_token')
        localStorage.removeItem('kinara_user')
      }
    }
  },
}))

export default useAuthStore
