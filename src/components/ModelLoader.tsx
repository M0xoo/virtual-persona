interface ModelLoaderProps {
  progress: number
}

export function ModelLoader({ progress }: ModelLoaderProps) {
  return (
    <div className="model-loader" aria-live="polite" role="status">
      <div className="spinner" />
      <p>Loading model... {Math.round(progress)}%</p>
    </div>
  )
}
