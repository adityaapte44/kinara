import { useNavigate } from 'react-router-dom'

function formatDate(iso) {
  return new Date(iso).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
}

export default function ProjectCard({ project, onDelete }) {
  const navigate = useNavigate()
  const description = project.description || ''
  const truncated = description.length > 80 ? description.slice(0, 80) + '…' : description

  function handleDelete() {
    if (window.confirm(`Delete "${project.name}"? This cannot be undone.`)) {
      onDelete(project.id)
    }
  }

  return (
    <div className="bg-gray-900 border border-gray-800 rounded-xl p-5 flex flex-col gap-3 hover:border-gray-700 transition">
      <div className="flex-1">
        <h3 className="font-semibold text-white text-base">{project.name}</h3>
        {truncated && <p className="text-gray-500 text-sm mt-1">{truncated}</p>}
        <p className="text-gray-600 text-xs mt-2">{formatDate(project.created_at)}</p>
      </div>
      <div className="flex gap-2">
        <button
          onClick={() => navigate(`/editor/${project.id}`)}
          className="flex-1 py-1.5 bg-indigo-600 hover:bg-indigo-500 rounded-lg text-sm font-medium transition"
        >
          Open
        </button>
        <button
          onClick={handleDelete}
          className="px-3 py-1.5 bg-gray-800 hover:bg-red-900/50 hover:text-red-400 rounded-lg text-sm text-gray-400 transition"
        >
          Delete
        </button>
      </div>
    </div>
  )
}
