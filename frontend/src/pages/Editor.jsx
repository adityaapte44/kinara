import { useState, useEffect } from 'react'
import { useParams, useSearchParams, Link, useNavigate } from 'react-router-dom'
import { generate, getProject, saveProject } from '../api/client'
import useAuthStore from '../store/authStore'
import PromptPanel from '../components/PromptPanel'
import TimelinePanel from '../components/TimelinePanel'
import PropertiesPanel from '../components/PropertiesPanel'

export default function Editor() {
  const { id } = useParams()
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated)

  const [generationData, setGenerationData] = useState(null)
  const [isLoading, setIsLoading] = useState(false)
  const [currentFrame, setCurrentFrame] = useState(0)
  const [projectId, setProjectId] = useState(id || null)
  const [projectName, setProjectName] = useState('')
  const [saveStatus, setSaveStatus] = useState('') // 'Saved' | 'Saving...' | 'Unsaved changes'
  const [selectedObject, setSelectedObject] = useState(null)
  const [demoLimitModal, setDemoLimitModal] = useState(false)
  const [demoLeft, setDemoLeft] = useState(2)

  useEffect(() => {
    if (id) loadProject(id)
  }, [id])

  // Auto-submit from URL param
  useEffect(() => {
    const pre = searchParams.get('prompt')
    if (pre && !id) {
      handleGenerate(pre, null)
    }
  }, [])

  async function loadProject(pid) {
    setIsLoading(true)
    try {
      const res = await getProject(pid)
      // GET /api/projects/{id} already returns keyframe_data as an object
      setGenerationData(res.data.keyframe_data)
      setProjectName(res.data.name)
      setSaveStatus('Saved')
    } catch { /* not found or unauthorized */ }
    finally { setIsLoading(false) }
  }

  async function handleGenerate(prompt, refine) {
    setIsLoading(true)
    setSaveStatus('Unsaved changes')
    try {
      const res = await generate(
        prompt,
        refine || undefined,
        refine && generationData ? generationData : undefined,
        undefined,
      )
      setGenerationData(res.data)
      setCurrentFrame(0)
      setDemoLeft(l => Math.max(0, l - 1))
    } catch (err) {
      if (err.response?.data?.error === 'demo_limit_reached') {
        setDemoLimitModal(true)
        return
      }
      throw err
    } finally {
      setIsLoading(false)
    }
  }

  async function handleSave(name) {
    if (!generationData) throw new Error('Nothing to save.')
    setSaveStatus('Saving...')
    try {
      const res = await saveProject({
        name,
        description: generationData.scene || '',
        keyframe_data: generationData,
      })
      setProjectId(res.data.id)
      setProjectName(name)
      setSaveStatus('Saved')
      navigate(`/editor/${res.data.id}`, { replace: true })
    } catch (err) {
      setSaveStatus('Unsaved changes')
      throw new Error('Failed to save project.')
    }
  }

  function handleProjectNameChange(name) {
    setProjectName(name)
    setSaveStatus('Unsaved changes')
  }

  const isGuest = !isAuthenticated

  return (
    <div style={{ height: '100vh', background: 'var(--black)', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
      {/* Top nav */}
      <div style={{
        height: '48px', flexShrink: 0,
        borderBottom: '1px solid rgba(255,255,255,0.08)',
        display: 'flex', alignItems: 'center',
        padding: '0 20px', gap: '24px',
      }}>
        <Link to="/" style={{ fontFamily: "'DM Mono', monospace", fontSize: '11px', letterSpacing: '0.2em', textTransform: 'uppercase', color: 'var(--gray-500)', transition: 'color 150ms' }}
          onMouseEnter={e => e.target.style.color = 'var(--white)'}
          onMouseLeave={e => e.target.style.color = 'var(--gray-500)'}
        >
          KINARA
        </Link>
        <div style={{ flex: 1 }} />
        {isAuthenticated ? (
          <Link to="/dashboard" style={{ fontFamily: "'DM Mono', monospace", fontSize: '11px', color: 'var(--gray-500)', transition: 'color 150ms' }}
            onMouseEnter={e => e.target.style.color = 'var(--white)'}
            onMouseLeave={e => e.target.style.color = 'var(--gray-500)'}
          >
            Dashboard
          </Link>
        ) : (
          <div style={{ display: 'flex', gap: '16px', alignItems: 'center' }}>
            <Link to="/login" style={{ fontFamily: "'DM Mono', monospace", fontSize: '11px', color: 'var(--gray-500)', transition: 'color 150ms' }}
              onMouseEnter={e => e.target.style.color = 'var(--white)'}
              onMouseLeave={e => e.target.style.color = 'var(--gray-500)'}
            >
              Log in
            </Link>
            <Link to="/register" style={{ fontFamily: "'DM Mono', monospace", fontSize: '11px', letterSpacing: '0.08em', color: 'var(--black)', background: 'var(--accent)', padding: '6px 14px' }}>
              Start free
            </Link>
          </div>
        )}
      </div>

      {/* Three-panel layout */}
      <div style={{ flex: 1, display: 'flex', overflow: 'hidden' }}>
        <PromptPanel
          onGenerate={handleGenerate}
          hasGeneration={!!generationData}
          isLoading={isLoading}
          projectName={projectName}
          onProjectNameChange={handleProjectNameChange}
          saveStatus={saveStatus}
          demoGenerationsLeft={demoLeft}
          isGuest={isGuest}
        />

        <TimelinePanel
          data={generationData}
          currentFrame={currentFrame}
          onFrameChange={setCurrentFrame}
          onObjectSelect={(obj) => setSelectedObject(obj?.name || null)}
        />

        <PropertiesPanel
          data={generationData}
          currentFrame={currentFrame}
          selectedObject={selectedObject}
          projectId={projectId}
          projectName={projectName}
          onSave={handleSave}
          onFrameJump={setCurrentFrame}
        />
      </div>

      {/* Demo limit modal */}
      {demoLimitModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.85)', zIndex: 150, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '24px' }}>
          <div style={{ background: 'var(--gray-900)', border: '1px solid rgba(255,255,255,0.08)', padding: '40px', maxWidth: '380px', width: '100%' }}>
            <h2 style={{ fontFamily: "'Playfair Display', serif", fontWeight: 200, fontSize: '32px', color: 'var(--white)', marginBottom: '16px', letterSpacing: '-0.02em' }}>
              Demo limit reached.
            </h2>
            <p style={{ fontFamily: "'DM Mono', monospace", fontSize: '13px', color: 'var(--gray-300)', marginBottom: '32px', lineHeight: 1.6 }}>
              You've used your 2 free generations. Sign up to keep going — it's free.
            </p>
            <div style={{ display: 'flex', gap: '12px' }}>
              <Link to="/register" style={{ flex: 1, fontFamily: "'DM Mono', monospace", fontSize: '11px', letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--black)', background: 'var(--accent)', padding: '14px', display: 'block', textAlign: 'center' }}>
                Sign up free
              </Link>
              <Link to="/login" style={{ flex: 1, fontFamily: "'DM Mono', monospace", fontSize: '11px', letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--gray-300)', background: 'transparent', border: '1px solid rgba(255,255,255,0.12)', padding: '14px', display: 'block', textAlign: 'center' }}>
                Log in
              </Link>
            </div>
            <button onClick={() => setDemoLimitModal(false)} style={{ marginTop: '16px', fontFamily: "'DM Mono', monospace", fontSize: '10px', color: 'var(--gray-700)', background: 'none', border: 'none', display: 'block', cursor: 'default', padding: 0 }}>
              Dismiss
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
