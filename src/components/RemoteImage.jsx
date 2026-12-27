import React, { useEffect, useRef, useState } from 'react'
import { useAuth } from '../context/AuthContext.jsx'

// 한 번 받은 사진은 기억해 둬요 (같은 사진을 또 받지 않게)
const imageCache = new Map()
const pending = new Map()

// 사진 불러오기
// - 화면 가까이 올 때가 되어서야 받아요 (글이 많은 날도 처음 뜨는 속도가 빨라요)
// - 원본 파일로 받아서 base64보다 가볍고, 1MB 넘는 사진도 받을 수 있어요
// - 실패하면 눌러서 다시 받을 수 있어요
// eager: true면 바로 받아요 (크게 보기처럼 지금 당장 보이는 곳)
export default function RemoteImage({ path, className, alt, eager = false }) {
  const auth = useAuth()
  const [src, setSrc] = useState(imageCache.get(path) || null)
  const [error, setError] = useState(false)
  const [visible, setVisible] = useState(eager)
  const [tick, setTick] = useState(0)
  const holderRef = useRef(null)

  useEffect(() => {
    if (visible || !holderRef.current) return undefined
    if (typeof IntersectionObserver === 'undefined') { setVisible(true); return undefined }
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) { setVisible(true); io.disconnect() }
    }, { rootMargin: '400px' })
    io.observe(holderRef.current)
    return () => io.disconnect()
  }, [visible, src, error])

  useEffect(() => {
    setSrc(imageCache.get(path) || null)
    setError(false)
    if (!path || imageCache.has(path) || !visible) return undefined
    let cancelled = false
    loadImage(auth.client, path)
      .then((url) => { if (!cancelled) (url ? setSrc(url) : setError(true)) })
      .catch(() => { if (!cancelled) setError(true) })
    return () => { cancelled = true }
  }, [path, visible, tick])

  if (!path) return null
  if (error) {
    return (
      <button type="button" className="comment-image-error" onClick={() => { pending.delete(path); setTick((t) => t + 1) }}>
        사진을 불러오지 못했어요. 눌러서 다시 시도
      </button>
    )
  }
  if (!src) return <div ref={holderRef} className={`${className || ''} skeleton`} />
  return <img className={className} src={src} alt={alt || '첨부 이미지'} />
}

// 같은 사진을 여러 곳에서 동시에 요청해도 한 번만 받아요
function loadImage(client, path) {
  if (imageCache.has(path)) return Promise.resolve(imageCache.get(path))
  if (pending.has(path)) return pending.get(path)
  const p = (async () => {
    let url = null
    try {
      url = await client.getImageUrl(path) // 원본 그대로 (가벼움)
    } catch (_) {
      const base64 = await client.getBase64File(path) // 예전 방식
      if (base64) url = `data:${guessMime(path)};base64,${base64}`
    }
    if (url) imageCache.set(path, url)
    return url
  })()
  pending.set(path, p)
  p.finally(() => pending.delete(path))
  return p
}

function guessMime(path) {
  if (path.endsWith('.gif')) return 'image/gif'
  if (path.endsWith('.png')) return 'image/png'
  if (path.endsWith('.webp')) return 'image/webp'
  return 'image/jpeg'
}
