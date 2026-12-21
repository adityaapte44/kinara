import { create } from 'zustand'
import { logout as apiLogout } from '../api/client'
import { clearSession, getRefreshToken, readUser, setRefreshToken, setToken, storeUser } from '../lib/session'

// Read synchronously, so protected routes don't bounce to /login on reload
const storedUser = readUser()

const useAuthStore = create((set) => ({
  user: storedUser,
  isAuthenticated: !!storedUser,

  login({ access_token, refresh_token }, user) {
    setToken(access_token)
    setRefreshToken(refresh_token)
    storeUser(user)
    set({ user, isAuthenticated: true })
  },

  async logout() {
    const refreshToken = getRefreshToken()
    if (refreshToken) {
      try {
        await apiLogout(refreshToken)
      } catch {
        // proceed regardless
      }
    }
    clearSession()
    set({ user: null, isAuthenticated: false })
  },
}))

export default useAuthStore
