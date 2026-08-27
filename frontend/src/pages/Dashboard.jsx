import { useEffect, useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { getProjects, deleteProject } from '../api/client'
import useAuthStore from '../store/authStore'
import ProjectRow from '../components/ProjectRow'

export default function Dashboard() {
  const navigate = useNavigate()
  const { user, logout } = useAuthStore()
  const [projects, setProjects] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [activeNav, setActiveNav] = useState('Projects')

  useEffect(() => {
    fetchProjects()
  }, [])

  async function fetchProjects() {
    setLoading(true)
    try {
      const res = await getProjects()
      setProjects(res.data)
    } catch {
      setError('Failed to load projects.')
    } finally {
      setLoading(false)
    }
  }

  async function handleDelete(id) {
    try {
      await deleteProject(id)
      setProjects(p => p.filter(x => x.id !== id))
    } catch {
      setError('Failed to delete project.')
    }
  }

  async function handleLogout() {
    await logout()
    navigate('/')
  }

  const NAV_ITEMS = ['New animation +', 'Projects', 'Exports']

  return (
    <div style={{ display: 'flex', height: '100vh', background: 'var(--black)', overflow: 'hidden' }}>
      {/* Sidebar */}
      <aside style={{
        width: '220px',
        flexShrink: 0,
        background: 'var(--gray-900)',
        borderRight: '1px solid rgba(255,255,255,0.08)',
        display: 'flex',
        flexDirection: 'column',
        position: 'relative',
      }}>
        <div style={{ padding: '24px 20px', borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
          <Link to="/" style={{
            fontFamily: "'DM Mono', monospace",
            fontSize: '11px',
            letterSpacing: '0.2em',
            textTransform: 'uppercase',
            color: 'var(--gray-500)',
          }}>
            KINARA
          </Link>
        </div>

        <nav style={{ flex: 1, paddingTop: '8px' }}>
          {NAV_ITEMS.map(item => {
            const isNew = item === 'New animation +'
            const isActive = item === activeNav
            return (
              <div
                key={item}
                data-hover
                onClick={() => {
                  if (isNew) navigate('/editor')
                  else setActiveNav(item)
                }}
                style={{
                  height: '40px',
                  paddingLeft: '20px',
                  paddingRight: '20px',
                  display: 'flex',
                  alignItems: 'center',
                  fontFamily: "'DM Mono', monospace",
                  fontSize: isNew ? '13px' : '12px',
                  color: isNew || isActive ? 'var(--white)' : 'var(--gray-300)',
                  borderLeft: isActive ? '2px solid var(--accent)' : '2px solid transparent',
                  background: 'transparent',
                  transition: 'background 120ms, color 120ms',
                  cursor: 'default',
                }}
                onMouseEnter={e => { e.currentTarget.style.background = 'rgba(255,255,255,0.04)' }}
                onMouseLeave={e => { e.currentTarget.style.background = 'transparent' }}
              >
                {item}
              </div>
            )
          })}
        </nav>

        {/* Bottom user info */}
        <div style={{
          padding: '16px 20px',
          borderTop: '1px solid rgba(255,255,255,0.06)',
        }}>
          <div style={{
            fontFamily: "'DM Mono', monospace",
            fontSize: '11px',
            color: 'var(--gray-500)',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
            marginBottom: '8px',
          }}>
            {user?.email}
          </div>
          <button
            onClick={handleLogout}
            style={{
              fontFamily: "'DM Mono', monospace",
              fontSize: '11px',
              color: 'var(--gray-500)',
              background: 'none',
              border: 'none',
              padding: 0,
              transition: 'color 150ms',
            }}
            onMouseEnter={e => e.target.style.color = '#FF6B6B'}
            onMouseLeave={e => e.target.style.color = 'var(--gray-500)'}
          >
            Sign out
          </button>
        </div>
      </aside>

      {/* Main */}
      <main style={{
        flex: 1,
        overflowY: 'auto',
        padding: '48px clamp(32px, 4vw, 64px)',
      }}>
        {/* Header */}
        <div style={{
          display: 'flex',
          alignItems: 'baseline',
          justifyContent: 'space-between',
          marginBottom: '32px',
        }}>
          <h1>
            <span className="display" style={{ fontSize: '48px', color: 'var(--white)' }}>
              {activeNav === 'Exports' ? 'Exports' : 'Projects'}
            </span>
            <span className="display-italic" style={{ fontSize: '48px', color: 'var(--white)' }}>.</span>
          </h1>
          {activeNav === 'Projects' && (
            <span style={{ fontFamily: "'DM Mono', monospace", fontSize: '11px', color: 'var(--gray-500)' }}>
              {projects.length} {projects.length === 1 ? 'project' : 'projects'}
            </span>
          )}
        </div>

        <div style={{ borderBottom: '1px solid rgba(255,255,255,0.08)', marginBottom: '0' }} />

        {error && (
          <p style={{ fontFamily: "'DM Mono', monospace", fontSize: '12px', color: '#FF6B6B', marginTop: '16px' }}>
            {error}
          </p>
        )}

        {/* Exports tab */}
        {activeNav === 'Exports' && (
          <div style={{ paddingTop: '48px' }}>
            <p style={{ fontFamily: "'DM Mono', monospace", fontSize: '13px', color: 'var(--gray-300)', lineHeight: 1.8, maxWidth: '480px', marginBottom: '32px' }}>
              Exports are available inside each project. Open any project, switch to the <span style={{ color: 'var(--white)' }}>Export tab</span> in the right panel, and download JSON, CSV, or a Blender Python script.
            </p>
            {projects.length > 0 ? (
              <>
                <p style={{ fontFamily: "'DM Mono', monospace", fontSize: '10px', letterSpacing: '0.1em', textTransform: 'uppercase', color: 'var(--gray-500)', marginBottom: '16px' }}>
                  Your projects
                </p>
                {projects.map(p => (
                  <ProjectRow key={p.id} project={p} onDelete={handleDelete} />
                ))}
              </>
            ) : (
              <button
                onClick={() => navigate('/editor')}
                data-hover
                style={{
                  fontFamily: "'DM Mono', monospace",
                  fontSize: '12px',
                  letterSpacing: '0.05em',
                  color: 'var(--accent)',
                  background: 'transparent',
                  border: '1px solid var(--accent)',
                  padding: '10px 20px',
                  transition: 'background 150ms',
                }}
                onMouseEnter={e => e.currentTarget.style.background = 'rgba(200,255,0,0.06)'}
                onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
              >
                Create your first animation
              </button>
            )}
          </div>
        )}

        {activeNav === 'Projects' && loading ? (
          <div style={{ paddingTop: '64px', fontFamily: "'DM Mono', monospace", fontSize: '12px', color: 'var(--gray-700)' }}>
            Loading...
          </div>
        ) : activeNav === 'Projects' && projects.length === 0 ? (
          /* Empty state */
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', paddingTop: '80px', gap: '12px' }}>
            <h2>
              <span className="display" style={{ fontSize: '32px', color: 'var(--white)' }}>Nothing </span>
              <span className="display-italic" style={{ fontSize: '32px', color: 'var(--white)' }}>yet.</span>
            </h2>
            <p style={{ fontFamily: "'DM Mono', monospace", fontSize: '13px', color: 'var(--gray-500)' }}>
              Start with a prompt.
            </p>
            <button
              onClick={() => navigate('/editor')}
              data-hover
              style={{
                marginTop: '8px',
                fontFamily: "'DM Mono', monospace",
                fontSize: '12px',
                letterSpacing: '0.05em',
                color: 'var(--accent)',
                background: 'transparent',
                border: '1px solid var(--accent)',
                padding: '10px 20px',
                transition: 'background 150ms',
              }}
              onMouseEnter={e => e.currentTarget.style.background = 'rgba(200,255,0,0.06)'}
              onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
            >
              New animation +
            </button>
          </div>
        ) : activeNav === 'Projects' ? (
          <>
            {/* Table header */}
            <div style={{
              display: 'grid',
              gridTemplateColumns: '1fr 80px 100px 120px 160px',
              height: '36px',
              alignItems: 'center',
              borderBottom: '1px solid rgba(255,255,255,0.06)',
            }}>
              {['Name', 'Objects', 'Keyframes', 'Date', ''].map(h => (
                <span key={h} style={{
                  fontFamily: "'DM Mono', monospace",
                  fontSize: '10px',
                  letterSpacing: '0.1em',
                  textTransform: 'uppercase',
                  color: 'var(--gray-500)',
                }}>
                  {h}
                </span>
              ))}
            </div>
            {projects.map(p => (
              <ProjectRow key={p.id} project={p} onDelete={handleDelete} />
            ))}
          </>
        ) : null}
      </main>
    </div>
  )
}
