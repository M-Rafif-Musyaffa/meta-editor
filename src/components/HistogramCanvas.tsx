import { useEffect, useRef, useState } from 'react'

interface HistogramCanvasProps {
  imageUrl: string
  isVideo: boolean
}

export function HistogramCanvas({ imageUrl, isVideo }: HistogramCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [avgLuma, setAvgLuma] = useState<number | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    if (isVideo) {
      setFailed(false)
      setAvgLuma(null)
      return
    }

    let cancelled = false
    const img = new Image()
    img.crossOrigin = 'anonymous'

    img.onload = () => {
      if (cancelled) return
      const sample = document.createElement('canvas')
      const maxDim = 256
      const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1))
      sample.width = Math.max(1, Math.round((img.width || 1) * scale))
      sample.height = Math.max(1, Math.round((img.height || 1) * scale))

      const sctx = sample.getContext('2d')
      if (!sctx) {
        setFailed(true)
        return
      }
      sctx.drawImage(img, 0, 0, sample.width, sample.height)

      const { data } = sctx.getImageData(0, 0, sample.width, sample.height)
      const rHist = new Uint32Array(256)
      const gHist = new Uint32Array(256)
      const bHist = new Uint32Array(256)
      let lumaSum = 0
      const pixelCount = data.length / 4

      for (let i = 0; i < data.length; i += 4) {
        const r = data[i]
        const g = data[i + 1]
        const b = data[i + 2]
        rHist[r] += 1
        gHist[g] += 1
        bHist[b] += 1
        lumaSum += 0.299 * r + 0.587 * g + 0.114 * b
      }

      setAvgLuma(Math.round(lumaSum / Math.max(1, pixelCount)))
      setFailed(false)

      const canvas = canvasRef.current
      if (!canvas) return
      const ctx = canvas.getContext('2d')
      if (!ctx) return

      const w = canvas.width
      const h = canvas.height
      ctx.fillStyle = '#090D16'
      ctx.fillRect(0, 0, w, h)

      // Grid tipis retro
      ctx.strokeStyle = '#1F2A48'
      ctx.lineWidth = 1
      for (let gx = 1; gx < 4; gx += 1) {
        const x = (w / 4) * gx
        ctx.beginPath()
        ctx.moveTo(x, 0)
        ctx.lineTo(x, h)
        ctx.stroke()
      }

      let maxVal = 1
      for (let i = 0; i < 256; i += 1) {
        if (rHist[i] > maxVal) maxVal = rHist[i]
        if (gHist[i] > maxVal) maxVal = gHist[i]
        if (bHist[i] > maxVal) maxVal = bHist[i]
      }

      const drawChannel = (hist: Uint32Array, color: string) => {
        ctx.fillStyle = color
        for (let i = 0; i < 256; i += 1) {
          const barH = (hist[i] / maxVal) * (h - 6)
          const x = (i / 256) * w
          ctx.fillRect(x, h - barH, Math.ceil(w / 256), barH)
        }
      }

      ctx.globalCompositeOperation = 'screen'
      drawChannel(rHist, 'rgba(230, 57, 70, 0.75)')
      drawChannel(gHist, 'rgba(46, 139, 87, 0.75)')
      drawChannel(bHist, 'rgba(59, 130, 246, 0.75)')
      ctx.globalCompositeOperation = 'source-over'
    }

    img.onerror = () => {
      if (!cancelled) setFailed(true)
    }

    img.src = imageUrl
    return () => {
      cancelled = true
    }
  }, [imageUrl, isVideo])

  if (isVideo) {
    return (
      <div className="border-2 border-[#F4F4F6]/50 bg-[#121629] p-3 text-xs text-[#A7B1D1] rounded-none">
        Histogram RGB tersedia untuk file gambar (foto).
      </div>
    )
  }

  return (
    <div className="border-2 border-[#F4F4F6] bg-[#121629] p-3 flex flex-col gap-2 shadow-[3px_3px_0px_0px_#090D16] rounded-none">
      <div className="flex items-center justify-between text-[10px] font-bold">
        <span className="text-[#F4B41A]">HISTOGRAM RGB</span>
        {avgLuma !== null && (
          <span className="text-[#A7B1D1]">LUMA: {avgLuma}/255</span>
        )}
      </div>
      {failed ? (
        <p className="text-xs text-[#E63946]">Format gambar tidak dapat dibaca canvas.</p>
      ) : (
        <canvas
          ref={canvasRef}
          width={512}
          height={140}
          className="w-full h-32 border-2 border-[#F4F4F6]/40 bg-[#090D16] rounded-none"
        />
      )}
    </div>
  )
}
