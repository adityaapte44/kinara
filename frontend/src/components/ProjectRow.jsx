import { useState } from 'react'
import { useNavigate } from 'react-router-dom'

function formatDate(iso) {
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}

function countKeyframes(project) {
  try {
    const data = typeof project.keyframe_data === 'string'
      ? JSON.parse(project.keyframe_data)
      : project.keyframe_data
    return data?.objects?.reduce((s, o) => s + (o.keyframes?.length || 0), 0) || '—'
  } catch { return '—' }
}

function countObjects(project) {
  try {
    const data = typeof project.keyframe_data === 'string'
      ? JSON.parse(project.keyframe_data)
      : project.keyframe_data
    return data?.objects?.length || '—'
  } catch { return '—' }
}

export default function ProjectRow({ project, onDelete }) {
  const navigate = useNavigate()
  const [hovered, setHovered] = useState(false)
  const [actionsVisible, setActionsVisible] = useState(false)

  function handleDelete(e) {
    e.stopPropagation()
    if (window.confirm(`Delete "${project.name}"?`)) {
      onDelete(project.id)
    }
  }

  return (
    <div
      data-hover
      onClick={() => navigate(`/editor/${project.id}`)}
      onMouseEnter={() => { setHovered(true); setActionsVisible(true) }}
      onMouseLeave={() => { setHovered(false); setActionsVisible(false) }}
      style={{
        display: 'grid',
        gridTemplateColumns: '1fr 80px 100px 120px 160px',
        alignItems: 'center',
        height: '48px',
        paddingLeft: '0',
        paddingRight: '0',
        borderBottom: '1px solid rgba(255,255,255,0.06)',
        background: hovered ? 'rgba(255,255,255,0.03)' : 'transparent',
        transition: 'background 120ms var(--ease-out)',
        cursor: 'default',
        position: 'relative',
      }}
    >
      <span style={{ fontFamily: "'DM Mono', monospace", fontSize: '13px', color: 'var(--white)' }}>
        {project.name}
      </span>
      <span style={{ fontFamily: "'DM Mono', monospace", fontSize: '13px', color: 'var(--gray-300)' }}>
        {countObjects(project)}
      </span>
      <span style={{ fontFamily: "'DM Mono', monospace", fontSize: '13px', color: 'var(--gray-300)' }}>
        {countKeyframes(project)}
      </span>
      <span style={{ fontFamily: "'DM Mono', monospace", fontSize: '13px', color: 'var(--gray-500)' }}>
        {formatDate(project.created_at)}
      </span>

      {/* Actions */}
      <div style={{
        display: 'flex',
        gap: '16px',
        justifyContent: 'flex-end',
        opacity: actionsVisible ? 1 : 0,
        transform: actionsVisible ? 'translateX(0)' : 'translateX(12px)',
        transition: 'opacity 150ms, transform 150ms var(--ease-out)',
      }}>
        <span style={{ fontFamily: "'DM Mono', monospace", fontSize: '12px', color: 'var(--white)' }}>
          Open →
        </span>
        <button
          onClick={handleDelete}
          style={{
            fontFamily: "'DM Mono', monospace",
            fontSize: '12px',
            color: 'var(--gray-500)',
            background: 'none',
            border: 'none',
            transition: 'color 150ms',
          }}
          onMouseEnter={e => e.target.style.color = '#FF6B6B'}
          onMouseLeave={e => e.target.style.color = 'var(--gray-500)'}
        >
          Delete
        </button>
      </div>
    </div>
  )
}
