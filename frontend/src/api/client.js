import axios from 'axios'

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:8000',
  timeout: 35000,
})

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('kinara_token')
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem('kinara_token')
      localStorage.removeItem('kinara_refresh_token')
      localStorage.removeItem('kinara_user')
      window.location.href = '/login'
    }
    return Promise.reject(error)
  }
)

export function generate(prompt, refine, previous_data, project_name) {
  return api.post('/api/generate', { prompt, refine, previous_data, project_name })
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

export function refreshToken(refresh_token) {
  return api.post('/api/auth/refresh', { refresh_token })
}

export function logout(refresh_token) {
  return api.post('/api/auth/logout', { refresh_token })
}

export default api
