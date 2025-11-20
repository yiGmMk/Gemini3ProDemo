'use client'
import React, { useEffect, useRef, useState } from 'react'

type Photo = {
  id: string
  dataUrl: string
  caption: string
  date: string
  developing: boolean
  attachedToCamera: boolean
  x: number
  y: number
  z: number
}

function formatDate(lang: string) {
  try { return new Date().toLocaleDateString(lang, { year: 'numeric', month: '2-digit', day: '2-digit' }) } catch { return new Date().toLocaleDateString() }
}

function getLang() { if (typeof navigator !== 'undefined') return navigator.language || 'en'; return 'en' }

async function ensureHtml2Canvas(): Promise<any> {
  const w: any = window as any
  if (w.html2canvas) return w.html2canvas
  return new Promise((resolve, reject) => { const s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/html2canvas@1.4.1/dist/html2canvas.min.js'; s.async = true; s.onload = () => resolve((window as any).html2canvas); s.onerror = reject; document.head.appendChild(s) })
}

async function generateCaption(dataUrl: string, lang: string): Promise<string> {
  try {
    const key: string | undefined = (process.env as any).NEXT_PUBLIC_GEMINI_API_KEY
    if (!key) { const preset: Record<string, string> = { 'zh': '愿你的每一天都被温柔和光照亮', 'en': 'May your day be warm and bright', 'ja': 'あなたの一日が優しさで満ちますように', 'ko': '당신의 하루가 따뜻함으로 가득하길' }; const base = (lang || 'en').split('-')[0]; return preset[base] || preset['en'] }
    const base64 = dataUrl.split(',')[1]
    const localeHint = lang || 'en'
    const prompt = `根据照片内容，用${localeHint}写一句温暖简短的祝福或好评，不超过20个词。`
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash-latest:generateContent?key=${key}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ contents: [{ parts: [{ text: prompt }, { inline_data: { mime_type: 'image/png', data: base64 } }] }] }) })
    const json = await res.json()
    const t = json?.candidates?.[0]?.content?.parts?.[0]?.text
    if (typeof t === 'string' && t.trim().length > 0) return t.trim()
    return '美好正在发生'
  } catch { return '愿你此刻被温柔以待' }
}

function Icon({ name, size = 16 }: { name: 'pencil' | 'refresh' | 'download' | 'trash'; size?: number }) {
  const common = { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' } as any
  if (name === 'pencil') return (<svg {...common}><path d="M12 20h9" /><path d="M16.5 3.5a2.121 2.121 0 1 1 3 3L7 19l-4 1 1-4 12.5-12.5z" /></svg>)
  if (name === 'refresh') return (<svg {...common}><path d="M3 12a9 9 0 1 0 9-9" /><path d="M3 4v6h6" /></svg>)
  if (name === 'download') return (<svg {...common}><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><path d="M7 10l5 5 5-5" /><path d="M12 15V3" /></svg>)
  return (<svg {...common}><path d="M3 6h18" /><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" /><path d="M10 11v6" /><path d="M14 11v6" /></svg>)
}

export default function Page() {
  const [photos, setPhotos] = useState<Photo[]>([])
  const [ejectingId, setEjectingId] = useState<string | null>(null)
  const [hoveringTextId, setHoveringTextId] = useState<string | null>(null)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editingText, setEditingText] = useState<string>('')
  const [lang, setLang] = useState<string>('en')
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const cameraRef = useRef<HTMLDivElement | null>(null)
  const ejectRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => { setLang(getLang()) }, [])
  useEffect(() => { const link = document.createElement('link'); link.href = 'https://fonts.googleapis.com/css2?family=Patrick+Hand&display=swap'; link.rel = 'stylesheet'; document.head.appendChild(link) }, [])
  useEffect(() => { let active = true; navigator.mediaDevices.getUserMedia({ video: true, audio: false }).then(stream => { if (!active) return; if (videoRef.current) { (videoRef.current as any).srcObject = stream; videoRef.current.play().catch(() => {}) } }).catch(() => {}); return () => { active = false } }, [])

  function playShutter() { try { const ctx = new (window.AudioContext || (window as any).webkitAudioContext)(); const osc = ctx.createOscillator(); const gain = ctx.createGain(); osc.type = 'square'; osc.frequency.value = 1200; gain.gain.setValueAtTime(0.0001, ctx.currentTime); gain.gain.exponentialRampToValueAtTime(0.4, ctx.currentTime + 0.01); gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.15); osc.connect(gain); gain.connect(ctx.destination); osc.start(); osc.stop(ctx.currentTime + 0.16) } catch {} }

  function captureFrame(): string | null { const v = videoRef.current; const c = canvasRef.current; if (!v || !c) return null; const vw = v.videoWidth || 640; const vh = v.videoHeight || 480; const targetW = 900; const targetH = 1200; c.width = targetW; c.height = targetH; const ctx = c.getContext('2d'); if (!ctx) return null; const videoAR = vw / vh; const targetAR = targetW / targetH; let sx = 0, sy = 0, sw = vw, sh = vh; if (videoAR > targetAR) { sw = vh * targetAR; sx = (vw - sw) / 2 } else { sh = vw / targetAR; sy = (vh - sh) / 2 } ctx.drawImage(v as any, sx, sy, sw, sh, 0, 0, targetW, targetH); return c.toDataURL('image/png') }

  async function onShutter() { playShutter(); const dataUrl = captureFrame(); if (!dataUrl) return; const id = Math.random().toString(36).slice(2); const date = formatDate(lang); const photo: Photo = { id, dataUrl, caption: '', date, developing: true, attachedToCamera: true, x: 0, y: 0, z: 25 }; setPhotos(prev => [...prev, photo]); setEjectingId(id); setTimeout(() => { setEjectingId(null) }, 900); const text = await generateCaption(dataUrl, lang); setPhotos(prev => prev.map(p => p.id === id ? { ...p, caption: text } : p)); setTimeout(() => { setPhotos(prev => prev.map(p => p.id === id ? { ...p, developing: false } : p)) }, 3000) }

  function startDrag(e: React.MouseEvent, pid: string) { e.preventDefault(); const target = e.currentTarget as HTMLDivElement; const rect = target.getBoundingClientRect(); const startX = e.clientX; const startY = e.clientY; const offsetX = startX - rect.left; const offsetY = startY - rect.top; setPhotos(prev => prev.map(p => p.id === pid ? { ...p, attachedToCamera: false, z: 40 } : p)); function onMove(ev: MouseEvent) { setPhotos(prev => prev.map(p => p.id === pid ? { ...p, x: ev.clientX - offsetX, y: ev.clientY - offsetY } : p)) } function onUp() { window.removeEventListener('mousemove', onMove); window.removeEventListener('mouseup', onUp) } window.addEventListener('mousemove', onMove); window.addEventListener('mouseup', onUp) }

  async function downloadPhoto(node: HTMLElement, pid: string) { const h2c = await ensureHtml2Canvas(); const canvas = await h2c(node, { backgroundColor: null, scale: 2 }); const url = canvas.toDataURL('image/png'); const a = document.createElement('a'); a.href = url; a.download = `retro-${pid}.png`; a.click() }

  function deletePhoto(pid: string) { setPhotos(prev => prev.filter(p => p.id !== pid)) }

  function refreshCaption(pid: string) { const p = photos.find(x => x.id === pid); if (!p) return; generateCaption(p.dataUrl, lang).then(text => { setPhotos(prev => prev.map(x => x.id === pid ? { ...x, caption: text } : x)) }) }

  function enterEdit(pid: string) { const p = photos.find(x => x.id === pid); if (!p) return; setEditingId(pid); setEditingText(p.caption || '') }

  function commitEdit() { if (!editingId) return; setPhotos(prev => prev.map(p => p.id === editingId ? { ...p, caption: editingText } : p)); setEditingId(null) }

  function cancelEdit() { setEditingId(null) }

  const fontFamily = { fontFamily: '"Patrick Hand", cursive' }

  return (
    <div style={{ ...fontFamily, color: '#222' }}>
      <canvas ref={canvasRef} style={{ display: 'none' }} />
      <div style={{ position: 'fixed', top: 16, left: '50%', transform: 'translateX(-50%)', zIndex: 50, fontSize: 28 }}>Bao Retro Camera</div>
      <div style={{ position: 'fixed', bottom: 32, right: 32, zIndex: 50, maxWidth: 420, textAlign: 'right', opacity: 0.8 }}>点击相机按钮拍照；拖拽拍立得到墙上；悬停可下载或删除；文字可编辑或重新生成</div>
      <div ref={cameraRef} style={{ position: 'fixed', bottom: 64, left: 64, width: 450, height: 450, zIndex: 20 }}>
        <img src="https://s.baoyu.io/images/retro-camera.webp" alt="camera" style={{ position: 'absolute', left: 0, bottom: 0, width: '100%', height: '100%', objectFit: 'cover', zIndex: 20 }} />
        <video ref={videoRef} muted playsInline style={{ position: 'absolute', bottom: '32%', left: '62%', transform: 'translateX(-50%)', width: '27%', height: '27%', borderRadius: '50%', zIndex: 30, objectFit: 'cover' }} />
        <div onClick={onShutter} style={{ position: 'absolute', bottom: '40%', left: '18%', width: '11%', height: '11%', cursor: 'pointer', zIndex: 30 }} />
        <div ref={ejectRef} style={{ position: 'absolute', transform: 'translateX(-50%)', top: 0, left: '50%', width: '35%', height: '100%' }}>
          {photos.filter(p => p.attachedToCamera).map(p => (
            <div key={p.id} style={{ position: 'absolute', top: 0, left: 0, width: '100%', zIndex: ejectingId === p.id ? 30 : 10, transform: `translateY(${ejectingId === p.id ? '-40%' : '0'})`, transition: 'transform 0.9s ease' }}>
              <PolaroidCard photo={p} onDragStart={(e) => startDrag(e, p.id)} onHoverText={(h) => setHoveringTextId(h ? p.id : null)} onEdit={() => enterEdit(p.id)} onRefresh={() => refreshCaption(p.id)} editing={editingId === p.id} editingText={editingText} setEditingText={setEditingText} onCommitEdit={commitEdit} onCancelEdit={cancelEdit} onDownload={async (el) => downloadPhoto(el, p.id)} onDelete={() => deletePhoto(p.id)} />
            </div>
          ))}
        </div>
      </div>
      {photos.filter(p => !p.attachedToCamera).map(p => (
        <WallPhoto key={p.id} photo={p} hoveringTextId={hoveringTextId} onHoverText={(h) => setHoveringTextId(h ? p.id : null)} onDragStart={(e) => startDrag(e, p.id)} onEdit={() => enterEdit(p.id)} onRefresh={() => refreshCaption(p.id)} editing={editingId === p.id} editingText={editingText} setEditingText={setEditingText} onCommitEdit={commitEdit} onCancelEdit={cancelEdit} onDownload={async (el) => downloadPhoto(el, p.id)} onDelete={() => deletePhoto(p.id)} />
      ))}
    </div>
  )
}

function PolaroidCard({ photo, onDragStart, onHoverText, onEdit, onRefresh, editing, editingText, setEditingText, onCommitEdit, onCancelEdit, onDownload, onDelete }:
  { photo: Photo, onDragStart: (e: React.MouseEvent<HTMLDivElement>) => void, onHoverText: (hover: boolean) => void, onEdit: () => void, onRefresh: () => void, editing: boolean, editingText: string, setEditingText: (v: string) => void, onCommitEdit: () => void, onCancelEdit: () => void, onDownload: (el: HTMLElement) => void, onDelete: () => void }) {
  const cardRef = useRef<HTMLDivElement | null>(null)
  const [hovering, setHovering] = useState(false)
  const [textHover, setTextHover] = useState(false)
  return (
    <div ref={cardRef} onMouseEnter={() => setHovering(true)} onMouseLeave={() => setHovering(false)} onMouseDown={onDragStart} style={{ position: 'relative', width: '100%', aspectRatio: '3 / 4', background: '#fff', borderRadius: 8, boxShadow: '0 6px 18px rgba(0,0,0,0.25)', overflow: 'hidden' }} onDoubleClick={onEdit}>
      <div style={{ position: 'absolute', top: 8, left: 8, right: 8, height: '72%', background: '#222', borderRadius: 6, overflow: 'hidden' }}>
        <img src={photo.dataUrl} alt="photo" style={{ width: '100%', height: '100%', objectFit: 'cover', filter: photo.developing ? 'blur(4px) saturate(0.8)' : 'none', transition: 'filter 2.2s ease' }} />
        <div style={{ position: 'absolute', inset: 0, background: '#fff', opacity: photo.developing ? 0.6 : 0, transition: 'opacity 2.2s ease' }} />
      </div>
      <div style={{ position: 'absolute', bottom: 8, left: 8, right: 8, height: '24%', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }} onMouseEnter={() => { setTextHover(true); onHoverText(true) }} onMouseLeave={() => { setTextHover(false); onHoverText(false) }}>
        <div style={{ fontSize: 12, opacity: 0.8 }}>{photo.date}</div>
        {!editing ? (
          <div style={{ position: 'relative' }}>
            <div style={{ paddingRight: 48, minHeight: 20 }}>{photo.caption || '…'}</div>
            {textHover && (
              <div style={{ position: 'absolute', right: 0, top: '50%', transform: 'translateY(-50%)', display: 'flex', gap: 8 }}>
                <button onClick={onEdit} style={{ background: 'transparent', border: 'none', cursor: 'pointer' }}><Icon name='pencil' size={18} /></button>
                <button onClick={onRefresh} style={{ background: 'transparent', border: 'none', cursor: 'pointer' }}><Icon name='refresh' size={18} /></button>
              </div>
            )}
          </div>
        ) : (
          <input autoFocus value={editingText} onChange={(e) => setEditingText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') onCommitEdit(); if (e.key === 'Escape') onCancelEdit() }} style={{ width: '100%', fontSize: 16, border: '1px solid #ddd', borderRadius: 4, padding: '6px 8px' }} />
        )}
      </div>
      {hovering && !photo.attachedToCamera && (
        <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 28, display: 'flex', justifyContent: 'flex-end', gap: 8, padding: 6 }}>
          <button onClick={() => cardRef.current && onDownload(cardRef.current)} style={{ background: 'rgba(255,255,255,0.9)', border: 'none', borderRadius: 6, cursor: 'pointer', padding: 4 }}><Icon name='download' /></button>
          <button onClick={onDelete} style={{ background: 'rgba(255,255,255,0.9)', border: 'none', borderRadius: 6, cursor: 'pointer', padding: 4 }}><Icon name='trash' /></button>
        </div>
      )}
    </div>
  )
}

function WallPhoto({ photo, onDragStart, onHoverText, onEdit, onRefresh, editing, editingText, setEditingText, onCommitEdit, onCancelEdit, onDownload, onDelete, hoveringTextId }:
  { photo: Photo, onDragStart: (e: React.MouseEvent<HTMLDivElement>) => void, onHoverText: (hover: boolean) => void, onEdit: () => void, onRefresh: () => void, editing: boolean, editingText: string, setEditingText: (v: string) => void, onCommitEdit: () => void, onCancelEdit: () => void, onDownload: (el: HTMLElement) => void, onDelete: () => void, hoveringTextId: string | null }) {
  const wrapperRef = useRef<HTMLDivElement | null>(null)
  return (
    <div ref={wrapperRef} style={{ position: 'absolute', left: photo.x || 320, top: photo.y || 160, zIndex: photo.z }}>
      <PolaroidCard photo={photo} onDragStart={onDragStart} onHoverText={(h) => onHoverText(h)} onEdit={onEdit} onRefresh={onRefresh} editing={editing} editingText={editingText} setEditingText={setEditingText} onCommitEdit={onCommitEdit} onCancelEdit={onCancelEdit} onDownload={async (el) => onDownload(el)} onDelete={onDelete} />
    </div>
  )
}

