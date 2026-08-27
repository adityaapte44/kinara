import { useState } from 'react'
import { exportProject, saveProject } from '../api/client'

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}

export default function ExportPanel({ projectId, projectName, onSave }) {
  const [downloading, setDownloading] = useState('')
  const [saveModal, setSaveModal] = useState(false)
  const [saveName, setSaveName] = useState(projectName || '')
  const [saveError, setSaveError] = useState('')
  const [saving, setSaving] = useState(false)

  async function handleExport(format) {
    if (!projectId) return
    setDownloading(format)
    try {
      const res = await exportProject(projectId, format)
      const extMap = { json: 'json', csv: 'csv', blender: 'py' }
      const name = `kinara_${projectName || 'export'}.${extMap[format]}`
      downloadBlob(res.data, name)
    } catch {
      // silently ignore — in a real app show an error
    } finally {
      setDownloading('')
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

  if (!projectId) {
    return (
      <div className="flex items-center gap-4">
        <p className="text-sm text-gray-500 flex-1">Save your project to enable exports</p>
        <button
          onClick={() => { setSaveName(''); setSaveModal(true) }}
          className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 rounded-lg text-sm font-medium transition"
        >
          Save project
        </button>

        {saveModal && (
          <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 px-4">
            <div className="bg-gray-900 border border-gray-700 rounded-2xl p-6 max-w-sm w-full flex flex-col gap-4">
              <h2 className="font-bold text-lg">Save project</h2>
              <form onSubmit={handleSaveSubmit} className="flex flex-col gap-3">
                {saveError && (
                  <p className="text-red-400 text-sm">{saveError}</p>
                )}
                <input
                  type="text"
                  value={saveName}
                  onChange={(e) => setSaveName(e.target.value)}
                  required
                  maxLength={100}
                  placeholder="Project name"
                  className="bg-gray-800 border border-gray-700 rounded-lg px-4 py-2.5 text-white focus:outline-none focus:border-indigo-500 transition"
                />
                <div className="flex gap-3">
                  <button
                    type="submit"
                    disabled={saving}
                    className="flex-1 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 rounded-lg py-2 font-medium text-sm transition"
                  >
                    {saving ? 'Saving…' : 'Save'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setSaveModal(false)}
                    className="flex-1 bg-gray-800 hover:bg-gray-700 rounded-lg py-2 font-medium text-sm transition"
                  >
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

  return (
    <div className="flex items-center gap-3 flex-wrap">
      <span className="text-sm text-gray-400 mr-auto">Export</span>

      <button
        onClick={() => handleExport('json')}
        disabled={!!downloading}
        className="px-4 py-2 bg-gray-800 hover:bg-gray-700 disabled:opacity-50 rounded-lg text-sm font-medium transition"
      >
        {downloading === 'json' ? 'Downloading…' : 'Download JSON'}
      </button>

      <button
        onClick={() => handleExport('csv')}
        disabled={!!downloading}
        className="px-4 py-2 bg-gray-800 hover:bg-gray-700 disabled:opacity-50 rounded-lg text-sm font-medium transition"
      >
        {downloading === 'csv' ? 'Downloading…' : 'Download CSV'}
      </button>

      <div className="relative group">
        <button
          onClick={() => handleExport('blender')}
          disabled={!!downloading}
          className="px-4 py-2 bg-gray-800 hover:bg-gray-700 disabled:opacity-50 rounded-lg text-sm font-medium transition"
        >
          {downloading === 'blender' ? 'Downloading…' : 'Download Blender Script (.py)'}
        </button>
        <div className="absolute bottom-full mb-2 left-1/2 -translate-x-1/2 hidden group-hover:block bg-gray-700 text-xs text-gray-200 rounded-lg px-3 py-2 w-56 text-center shadow-lg pointer-events-none z-10">
          Run in Blender's Scripting workspace. Requires Blender 3.0+
        </div>
      </div>
    </div>
  )
}
