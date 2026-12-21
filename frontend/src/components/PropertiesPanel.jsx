import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { exportProject } from '../api/client'
import useAuthStore from '../store/authStore'
import { interpolateAtFrame } from '../lib/interpolate'
import { errorMessage } from '../lib/errors'

const EASING_COLORS = {
  linear: '#6B6B6B', ease_in: '#378ADD', ease_out: '#639922',
  ease_in_out: '#7F77DD', spring: '#EF9F27', bounce: '#D85A30',
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url; a.download = filename
  document.body.appendChild(a); a.click(); a.remove()
  URL.revokeObjectURL(url)
}

function PropRow({ label, value }) {
  return (
    <div style={{
      display: 'flex', justifyContent: 'space-between', alignItems: 'center',
      height: '32px', borderBottom: '1px solid rgba(255,255,255,0.05)',
    }}>
      <span style={{ fontFamily: "'DM Mono', monospace", fontSize: '10px', letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--gray-500)' }}>
        {label}
      </span>
      <span style={{ fontFamily: "'DM Mono', monospace", fontSize: '13px', color: 'var(--white)' }}>
        {value}
      </span>
    </div>
  )
}

export default function PropertiesPanel({ data, currentFrame, selectedObject, projectId, projectName, hasUnsavedChanges, onSave, onFrameJump }) {
  const navigate = useNavigate()
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated)
  const [activeTab, setActiveTab] = useState('PROPERTIES')
  const [downloading, setDownloading] = useState('')
  const [downloadMsg, setDownloadMsg] = useState('')
  const [saveModal, setSaveModal] = useState(false)
  const [saveName, setSaveName] = useState(projectName || '')
  const [saveError, setSaveError] = useState('')
  const [saving, setSaving] = useState(false)

  const obj = data?.objects?.find(o => o.name === selectedObject) || data?.objects?.[0]
  const vals = obj ? interpolateAtFrame(obj.keyframes, currentFrame) : null

  const totalKeyframes = data?.objects?.reduce((s, o) => s + o.keyframes.length, 0) || 0

  async function handleExport(format) {
    // Exports come from the saved copy, so it has to match what's on screen
    if (!projectId || hasUnsavedChanges) { setDownloadMsg('Save first'); setTimeout(() => setDownloadMsg(''), 2000); return }
    setDownloadMsg('')
    setDownloading(format)
    try {
      const res = await exportProject(projectId, format)
      const ext = { json: 'json', csv: 'csv', blender: 'py' }[format]
      downloadBlob(res.data, `kinara_${projectName || 'export'}.${ext}`)
    } catch (err) {
      // The error body is a Blob here (responseType), so only the status is usable
      setDownloadMsg(errorMessage(err, 'Export failed. Try again.'))
    } finally {
      setDownloading('')
    }
  }

  async function handleSaveChanges() {
    setSaveError('')
    setSaving(true)
    try {
      await onSave(projectName)
    } catch (err) {
      setSaveError(err.message)
    } finally {
      setSaving(false)
    }
  }

  async function handleSaveSubmit(e) {
    e.preventDefault()
    setSaveError('')
    setSaving(true)
    try {
      await onSave(saveName.trim())
      setSaveModal(false)
    } catch (err) {
      setSaveError(err.message || 'Failed to save.')
    } finally {
      setSaving(false)
    }
  }

  const EXPORTS = [
    { format: 'json', label: 'JSON', sub: 'Structured keyframe data' },
    { format: 'csv', label: 'CSV', sub: 'Spreadsheet-compatible' },
    { format: 'blender', label: 'Blender', sub: 'Python script for Blender 3.0+' },
  ]

  return (
    <div style={{
      width: '280px', flexShrink: 0,
      background: 'var(--gray-900)',
      borderLeft: '1px solid rgba(255,255,255,0.08)',
      display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden',
    }}>
      {/* Tabs */}
      <div style={{
        height: '48px', flexShrink: 0,
        borderBottom: '1px solid rgba(255,255,255,0.08)',
        display: 'flex',
      }}>
        {['PROPERTIES', 'EXPORT'].map(tab => (
          <button
            key={tab}
            data-hover
            onClick={() => setActiveTab(tab)}
            style={{
              flex: 1, height: '100%',
              fontFamily: "'DM Mono', monospace",
              fontSize: '10px', letterSpacing: '0.12em',
              textTransform: 'uppercase',
              color: activeTab === tab ? 'var(--white)' : 'var(--gray-500)',
              background: 'none', border: 'none',
              borderBottom: activeTab === tab ? '1px solid var(--white)' : '1px solid transparent',
              transition: 'color 150ms, border-color 150ms',
            }}
          >
            {tab}
          </button>
        ))}
      </div>

      <div style={{ flex: 1, overflowY: 'auto' }}>
        {activeTab === 'PROPERTIES' ? (
          <div style={{ padding: '16px 20px' }}>
            {!obj ? (
              <div style={{ paddingTop: '40px', textAlign: 'center' }}>
                <span style={{ fontFamily: "'DM Mono', monospace", fontSize: '12px', color: '#2C2C2C' }}>
                  Select an object.
                </span>
              </div>
            ) : (
              <>
                <div style={{ marginBottom: '16px' }}>
                  <span style={{ fontFamily: "'DM Mono', monospace", fontSize: '13px', color: 'var(--white)' }}>
                    {obj.name}
                  </span>
                </div>

                {vals && <>
                  <PropRow label="Frame" value={String(currentFrame).padStart(3, '0')} />
                  <PropRow label="X" value={vals.x.toFixed(2)} />
                  <PropRow label="Y" value={vals.y.toFixed(2)} />
                  <PropRow label="Z" value={vals.z.toFixed(2)} />
                  <PropRow label="Rot X" value={`${vals.rotation_x.toFixed(1)}°`} />
                  <PropRow label="Rot Y" value={`${vals.rotation_y.toFixed(1)}°`} />
                  <PropRow label="Rot Z" value={`${vals.rotation_z.toFixed(1)}°`} />
                  <PropRow label="Scale" value={vals.scale.toFixed(2)} />
                  <PropRow label="Opacity" value={vals.opacity.toFixed(2)} />
                  <PropRow label="Easing" value={vals.easing || '—'} />
                </>}

                {/* Keyframe list */}
                <div style={{ marginTop: '20px' }}>
                  <div style={{ fontFamily: "'DM Mono', monospace", fontSize: '9px', letterSpacing: '0.15em', textTransform: 'uppercase', color: 'var(--gray-500)', marginBottom: '8px' }}>
                    Keyframes
                  </div>
                  {[...obj.keyframes].sort((a, b) => a.frame - b.frame).map(kf => (
                    <div
                      key={kf.frame}
                      data-hover
                      onClick={() => onFrameJump?.(kf.frame)}
                      style={{
                        display: 'flex', alignItems: 'center', gap: '10px',
                        height: '28px', cursor: 'default',
                        paddingLeft: '0', paddingRight: '4px',
                      }}
                      onMouseEnter={e => e.currentTarget.style.background = 'rgba(255,255,255,0.03)'}
                      onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
                    >
                      <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: EASING_COLORS[kf.easing] || '#6B6B6B', flexShrink: 0 }} />
                      <span style={{ fontFamily: "'DM Mono', monospace", fontSize: '11px', color: 'var(--gray-300)' }}>
                        {String(kf.frame).padStart(3, '0')}
                      </span>
                      <span style={{ fontFamily: "'DM Mono', monospace", fontSize: '10px', color: 'var(--gray-500)', marginLeft: 'auto' }}>
                        {kf.easing}
                      </span>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        ) : (
          /* EXPORT TAB */
          <div>
            {EXPORTS.map(({ format, label, sub }) => {
              const isDown = downloading === format
              return (
                <div
                  key={format}
                  data-hover
                  onClick={() => handleExport(format)}
                  style={{
                    display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                    padding: '16px 20px',
                    borderBottom: '1px solid rgba(255,255,255,0.08)',
                    cursor: 'default',
                    transition: 'background 150ms',
                  }}
                  onMouseEnter={e => e.currentTarget.style.background = 'rgba(255,255,255,0.03)'}
                  onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
                >
                  <div>
                    <div style={{ fontFamily: "'DM Mono', monospace", fontSize: '13px', color: 'var(--white)' }}>{label}</div>
                    <div style={{ fontFamily: "'DM Mono', monospace", fontSize: '10px', color: 'var(--gray-500)', marginTop: '2px' }}>{sub}</div>
                  </div>
                  <span style={{
                    fontFamily: "'DM Mono', monospace",
                    fontSize: '16px',
                    color: isDown ? 'var(--accent)' : (projectId ? 'var(--gray-500)' : '#2C2C2C'),
                    transform: isDown ? 'translateY(4px)' : 'translateY(0)',
                    transition: 'color 150ms, transform 150ms',
                  }}>
                    {projectId ? '↓' : '—'}
                  </span>
                </div>
              )
            })}

            {projectId && data && hasUnsavedChanges && (
              <div style={{ padding: '16px 20px' }}>
                <button
                  data-hover
                  onClick={handleSaveChanges}
                  disabled={saving}
                  style={{
                    fontFamily: "'DM Mono', monospace",
                    fontSize: '11px',
                    color: 'var(--accent)',
                    background: 'transparent',
                    border: '1px solid var(--accent)',
                    padding: '8px 16px',
                  }}
                >
                  {saving ? 'Saving...' : 'Save changes'}
                </button>
                {saveError && <p style={{ marginTop: '12px', fontFamily: "'DM Mono', monospace", fontSize: '11px', color: '#FF6B6B' }}>{saveError}</p>}
              </div>
            )}

            {!projectId && (
              <div style={{ padding: '16px 20px' }}>
                <p style={{ fontFamily: "'DM Mono', monospace", fontSize: '11px', color: '#2C2C2C', marginBottom: '12px' }}>
                  {isAuthenticated ? 'Save your project to export.' : 'Sign up to save and export.'}
                </p>
                <button
                  data-hover
                  onClick={() => isAuthenticated ? (setSaveName(projectName || ''), setSaveModal(true)) : navigate('/register')}
                  style={{
                    fontFamily: "'DM Mono', monospace",
                    fontSize: '11px',
                    color: 'var(--accent)',
                    background: 'transparent',
                    border: '1px solid var(--accent)',
                    padding: '8px 16px',
                    transition: 'background 150ms',
                  }}
                  onMouseEnter={e => e.currentTarget.style.background = 'rgba(200,255,0,0.06)'}
                  onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
                >
                  {isAuthenticated ? 'Save project' : 'Sign up free →'}
                </button>
              </div>
            )}

            {downloadMsg && (
              <p style={{ padding: '8px 20px', fontFamily: "'DM Mono', monospace", fontSize: '11px', color: '#FF6B6B' }}>
                {downloadMsg}
              </p>
            )}

            {/* Project info */}
            {data && (
              <div style={{ padding: '16px 20px', borderTop: '1px solid rgba(255,255,255,0.06)', marginTop: '8px' }}>
                <div style={{ fontFamily: "'DM Mono', monospace", fontSize: '9px', letterSpacing: '0.15em', textTransform: 'uppercase', color: 'var(--gray-500)', marginBottom: '12px' }}>
                  Project Info
                </div>
                {[
                  ['Scene', data.scene?.slice(0, 30) || '—'],
                  ['Objects', data.objects?.length || 0],
                  ['Keyframes', totalKeyframes],
                  ['FPS', 24],
                ].map(([k, v]) => (
                  <div key={k} style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px' }}>
                    <span style={{ fontFamily: "'DM Mono', monospace", fontSize: '10px', color: 'var(--gray-500)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>{k}</span>
                    <span style={{ fontFamily: "'DM Mono', monospace", fontSize: '12px', color: 'var(--white)' }}>{v}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Save modal */}
      {saveModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.8)', zIndex: 150, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '24px' }}>
          <div style={{ background: 'var(--gray-900)', border: '1px solid rgba(255,255,255,0.08)', padding: '32px', width: '100%', maxWidth: '360px' }}>
            <h2 style={{ fontFamily: "'DM Mono', monospace", fontSize: '14px', color: 'var(--white)', marginBottom: '24px', letterSpacing: '0.05em' }}>
              Save project
            </h2>
            <form onSubmit={handleSaveSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
              <div style={{ borderBottom: '1px solid rgba(255,255,255,0.2)', paddingBottom: '8px' }}>
                <input
                  autoFocus
                  value={saveName}
                  onChange={e => setSaveName(e.target.value)}
                  placeholder="Project name"
                  required
                  maxLength={100}
                  pattern=".*\S.*"
                  title="Enter a name"
                  style={{ fontFamily: "'DM Mono', monospace", fontSize: '14px', color: 'var(--white)', background: 'transparent', border: 'none', outline: 'none', width: '100%' }}
                />
              </div>
              {saveError && <p style={{ fontFamily: "'DM Mono', monospace", fontSize: '11px', color: '#FF6B6B' }}>{saveError}</p>}
              <div style={{ display: 'flex', gap: '12px' }}>
                <button type="submit" disabled={saving} style={{ flex: 1, fontFamily: "'DM Mono', monospace", fontSize: '11px', letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--black)', background: saving ? 'var(--gray-700)' : 'var(--accent)', padding: '12px', border: 'none' }}>
                  {saving ? '_' : 'Save'}
                </button>
                <button type="button" onClick={() => setSaveModal(false)} style={{ flex: 1, fontFamily: "'DM Mono', monospace", fontSize: '11px', letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--gray-300)', background: 'transparent', padding: '12px', border: '1px solid rgba(255,255,255,0.12)' }}>
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
