const sizeMap = {
  sm: 'w-4 h-4 border-2',
  md: 'w-7 h-7 border-2',
  lg: 'w-12 h-12 border-4',
}

export default function LoadingSpinner({ size = 'md' }) {
  const cls = sizeMap[size] || sizeMap.md
  return (
    <div
      className={`${cls} rounded-full border-gray-700 border-t-indigo-500 animate-spin`}
      role="status"
      aria-label="Loading"
    />
  )
}
