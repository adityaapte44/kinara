import axios from 'axios'
import { clearSession, getRefreshToken, getToken, isTokenExpired, setToken } from '../lib/session'

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:8000',
  timeout: 35000,
})

// Slightly longer than the backend's own limit (GENERATION_TIMEOUT in
// backend/services/claude_service.py), so its error message gets through.
const GENERATE_TIMEOUT = 85000

const isAuthCall = (config) => config?.url?.startsWith('/api/auth/')

// Access tokens last 15 minutes. Get a new one with the refresh token;
// simultaneous callers share one request.
let refreshing = null
function renewToken() {
  refreshing ??= refreshToken(getRefreshToken())
    .then((res) => {
      setToken(res.data.access_token)
      return res.data.access_token
    })
    .catch((err) => {
      // Only a rejected refresh token ends the session, not a network blip
      if (err.response?.status === 401 || err.response?.status === 422) endSession()
      throw err
    })
    .finally(() => { refreshing = null })
  return refreshing
}

function endSession() {
  clearSession()
  window.location.href = '/login'
}

api.interceptors.request.use(async (config) => {
  if (isAuthCall(config)) return config
  let token = getToken()
  // Renew up front: /api/generate treats an expired token as a guest, not a 401
  if (token && isTokenExpired(token) && getRefreshToken()) token = await renewToken()
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const { config, response } = error
    // A 401 from the auth endpoints is a wrong password, not a lost session
    if (response?.status !== 401 || isAuthCall(config)) throw error
    if (config.retried || !getRefreshToken()) {
      endSession()
      throw error
    }
    await renewToken()
    return api({ ...config, retried: true })
  }
)

export function generate(prompt, refine, previous_data, project_name) {
  return api.post('/api/generate', { prompt, refine, previous_data, project_name }, { timeout: GENERATE_TIMEOUT })
}

export function getProjects() {
  return api.get('/api/projects')
}

export function getProject(id) {
  return api.get(`/api/projects/${id}`)
}

export function saveProject({ name, description, keyframe_data }) {
  return api.post('/api/projects', { name, description, keyframe_data })
}

export function updateProject(id, { name, description, keyframe_data }) {
  return api.put(`/api/projects/${id}`, { name, description, keyframe_data })
}

export function deleteProject(id) {
  return api.delete(`/api/projects/${id}`)
}

export function exportProject(id, format) {
  return api.get(`/api/export/${id}`, { params: { format }, responseType: 'blob' })
}

export function login(email, password) {
  return api.post('/api/auth/login', { email, password })
}

export function register(email, password, name) {
  return api.post('/api/auth/register', { email, password, name })
}

export function forgotPassword(email) {
  return api.post('/api/auth/forgot-password', { email })
}

export function resetPassword(token, new_password) {
  return api.post('/api/auth/reset-password', { token, new_password })
}

export function refreshToken(refresh_token) {
  return api.post('/api/auth/refresh', { refresh_token })
}

export function logout(refresh_token) {
  return api.post('/api/auth/logout', { refresh_token })
}

export default api
