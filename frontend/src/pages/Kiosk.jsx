import React, { useRef, useState, useCallback, useEffect } from 'react'
import axios from 'axios'
import { CheckCircle, XCircle, Clock, RefreshCw, ScanFace, Mic, Camera, Bluetooth, Shield, AlertTriangle, ArrowRight } from 'lucide-react'
import { BackgroundPaths } from '../components/BackgroundPaths'

/**
 * Enumerate video devices and find the best laptop webcam.
 * Avoids virtual cameras like DroidCam, IP Webcam, OBS, etc.
 */
async function getLaptopWebcamId() {
  try {
    const tempStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false })
    tempStream.getTracks().forEach(track => track.stop())

    const devices = await navigator.mediaDevices.enumerateDevices()
    const videoDevices = devices.filter(d => d.kind === 'videoinput')

    if (videoDevices.length === 0) return null

    const virtualKeywords = [
      'droidcam', 'ip webcam', 'iriun', 'epoccam', 'obs',
      'virtual', 'snap camera', 'xsplit', 'manycam', 'newtek',
      'phone', 'android', 'iphone', 'camo'
    ]

    const builtInKeywords = [
      'built-in', 'integrated', 'laptop', 'internal', 'front camera',
      'facetime', 'webcam', 'hd camera', 'usb camera'
    ]

    const realCameras = videoDevices.filter(d => {
      const label = (d.label || '').toLowerCase()
      return !virtualKeywords.some(kw => label.includes(kw))
    })

    const candidates = realCameras.length > 0 ? realCameras : videoDevices

    for (const device of candidates) {
      const label = (device.label || '').toLowerCase()
      if (builtInKeywords.some(kw => label.includes(kw))) {
        return device.deviceId
      }
    }

    return candidates[0].deviceId
  } catch {
    return null
  }
}

const VOICE_SENTENCES = [
  "The sun sets beautifully over the mountains every evening.",
  "Technology is transforming the way we work and live today.",
  "A quick brown fox jumps over the lazy sleeping dog nearby.",
  "Good morning, I am here to mark my attendance for today.",
  "The rainfall last night brought fresh air to the entire city.",
]

function Kiosk() {
  const videoRef = useRef(null)
  const streamRef = useRef(null)
  const [isStreaming, setIsStreaming] = useState(false)
  const [currentTime, setCurrentTime] = useState(new Date())

  // Authentication flow
  const [phase, setPhase] = useState('idle')
  // idle → face_scanning → face_done → voice_recording → voice_analyzing → voice_done → bt_checking → bt_done → complete → idle
  const [userData, setUserData] = useState(null)
  const [error, setError] = useState('')
  const [result, setResult] = useState(null) // { name, action, time }
  const [voiceSentence, setVoiceSentence] = useState('')

  // Step states
  const [steps, setSteps] = useState({
    face: 'waiting',    // waiting | active | pass | fail | skip
    voice: 'waiting',
    bluetooth: 'waiting',
  })

  useEffect(() => {
    const t = setInterval(() => setCurrentTime(new Date()), 1000)
    return () => clearInterval(t)
  }, [])

  useEffect(() => {
    initCamera()
    return () => { if (streamRef.current) streamRef.current.getTracks().forEach(t => t.stop()) }
  }, [])

  const initCamera = async () => {
    try {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach(track => track.stop())
      }

      // Find the best laptop webcam
      const deviceId = await getLaptopWebcamId()

      const constraints = {
        video: {
          width: { ideal: 1280, min: 640 },
          height: { ideal: 720, min: 480 },
          frameRate: { ideal: 30, min: 15 },
          facingMode: 'user',
          ...(deviceId ? { deviceId: { exact: deviceId } } : {}),
        },
        audio: false,
      }

      const stream = await navigator.mediaDevices.getUserMedia(constraints)
      streamRef.current = stream
      setIsStreaming(true)

      if (videoRef.current) {
        videoRef.current.srcObject = stream
        videoRef.current.setAttribute('playsinline', 'true')
        videoRef.current.play().catch(() => {})
      }
    } catch (err) {
      console.error('Camera error:', err)
      if (err.name === 'OverconstrainedError') {
        // Fallback to any available camera
        try {
          const stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } },
            audio: false,
          })
          streamRef.current = stream
          setIsStreaming(true)
          if (videoRef.current) {
            videoRef.current.srcObject = stream
            videoRef.current.setAttribute('playsinline', 'true')
            videoRef.current.play().catch(() => {})
          }
          return
        } catch {
          // final fallback
        }
      }
      // Last resort: simplest possible request
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false })
        streamRef.current = stream
        setIsStreaming(true)
        if (videoRef.current) {
          videoRef.current.srcObject = stream
          videoRef.current.play().catch(() => {})
        }
        return
      } catch {
        setIsStreaming(false)
      }
    }
  }

  // ═══════════════════════════════════════════════════════════════════════════
  //  STEP 1: FACE RECOGNITION + STRICT LIVENESS (2.5s Video)
  // ═══════════════════════════════════════════════════════════════════════════
  const startAuth = useCallback(async () => {
    if (phase !== 'idle' && phase !== 'complete') return
    if (!streamRef.current) return

    setPhase('face_scanning')
    setError('')
    setResult(null)
    setUserData(null)
    setSteps({ face: 'active', voice: 'waiting', bluetooth: 'waiting' })

    try {
      const recorder = new MediaRecorder(streamRef.current, { mimeType: 'video/webm' })
      const chunks = []

      recorder.ondataavailable = e => { if (e.data.size > 0) chunks.push(e.data) }

      recorder.onstop = async () => {
        const blob = new Blob(chunks, { type: 'video/webm' })
        const fd = new FormData()
        fd.append('video', blob, 'liveness.webm')

        try {
          const res = await axios.post('/authenticate/video', fd, {
            headers: { 'Content-Type': 'multipart/form-data' },
            timeout: 25000,
          })

          if (res.data.status === 'OK') {
            setSteps(s => ({ ...s, face: 'pass' }))
            setUserData(res.data)
            setPhase('face_done')

            // Auto-transition after 800ms
            setTimeout(() => {
              doMultiFactorStep(res.data)
            }, 800)
          } else {
            setSteps(s => ({ ...s, face: 'fail' }))
            setError(res.data.reason || 'Spoof Detected or Face Not Recognized')
            setPhase('idle')
          }
        } catch (err) {
          setSteps(s => ({ ...s, face: 'fail' }))
          setError(err.response?.data?.reason || 'Connection error. Is the backend running?')
          setPhase('idle')
        }
      }

      recorder.start()
      setTimeout(() => { if (recorder.state === 'recording') recorder.stop() }, 2500)
    } catch (err) {
      setSteps(s => ({ ...s, face: 'fail' }))
      setError('Camera recording failed.')
      setPhase('idle')
    }
  }, [phase])

  //  STEP 2: MULTI-FACTOR BIOMETRICS (Voice + Bluetooth combined)
  // ═══════════════════════════════════════════════════════════════════════════
  const doMultiFactorStep = async (user) => {
    setSteps(s => ({ 
      ...s, 
      voice: user.has_voice ? 'active' : 'skip', 
      bluetooth: 'active' 
    }))

    // If user has NO voice enrolled, just immediately call the backend for Bluetooth
    if (!user.has_voice) {
      setPhase('bt_checking')
      const fd = new FormData()
      fd.append('employee_id', user.employee_id)
      
      try {
        const res = await axios.post('/authenticate/multi_factor', fd, {
          headers: { 'Content-Type': 'multipart/form-data' },
          timeout: 20000,
        })
        handleMultiFactorResult(res.data, false)
      } catch {
        setSteps(s => ({ ...s, bluetooth: 'fail' }))
        setError('Multi-factor verification failed')
        setPhase('idle')
      }
      return
    }

    // User HAS voice enrolled -> Generate a random sentence for them to say
    const sentence = VOICE_SENTENCES[Math.floor(Math.random() * VOICE_SENTENCES.length)]
    setVoiceSentence(sentence)
    setPhase('voice_recording')

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const recorder = new MediaRecorder(stream)
      const chunks = []

      recorder.ondataavailable = e => { if (e.data.size > 0) chunks.push(e.data) }

      recorder.onstop = async () => {
        stream.getTracks().forEach(t => t.stop())
        setPhase('voice_analyzing')

        const blob = new Blob(chunks, { type: 'audio/webm' })
        const fd = new FormData()
        fd.append('employee_id', user.employee_id)
        fd.append('audio', blob, 'voice.webm')
        fd.append('expected_phrase', sentence)

        try {
          const res = await axios.post('/authenticate/multi_factor', fd, {
            headers: { 'Content-Type': 'multipart/form-data' },
            timeout: 20000,
          })
          handleMultiFactorResult(res.data, true)
        } catch {
          setSteps(s => ({ ...s, voice: 'fail', bluetooth: 'fail' }))
          setError('Multi-factor verification failed')
          setPhase('idle')
        }
      }

      recorder.start()
      setTimeout(() => { if (recorder.state === 'recording') recorder.stop() }, 4000)
    } catch {
      setSteps(s => ({ ...s, voice: 'fail' }))
      setError('Microphone access denied')
      setPhase('idle')
    }
  }

  // Handle the combined result from backend
  const handleMultiFactorResult = (data, hasVoice) => {
    const { status, message, name, similarity, device_found, decision, reason } = data
    
    if (status === 'OK') {
      setSteps(s => ({ 
        ...s, 
        voice: hasVoice ? 'pass' : 'skip', 
        bluetooth: device_found ? 'pass' : 'fail' 
      }))
      
      setResult({
        name: name,
        action: message.includes("IN") ? "IN" : "OUT",
        time: new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true }),
        similarity: similarity,
        deviceFound: device_found,
        decision: decision
      })
      setPhase('complete')
      
      setTimeout(() => {
        setPhase('idle')
        setSteps({ face: 'waiting', voice: 'waiting', bluetooth: 'waiting' })
        setResult(null)
        setUserData(null)
        setError('')
      }, 6000)
    } else {
      setSteps(s => ({ 
        ...s, 
        voice: hasVoice ? 'fail' : 'skip', 
        bluetooth: device_found ? 'pass' : 'fail' 
      }))
      setError(reason || 'Verification rejected by Multi-Factor engine.')
      setPhase('idle')
    }
  }

  // doBluetoothStep and doComplete have been merged into the multi-factor step

  const isActive = phase !== 'idle' && phase !== 'complete'
  const fmt = d => d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true })

  // Step card component
  const StepCard = ({ num, icon, label, status, detail, children }) => {
    const colors = {
      waiting: { bg: 'rgba(30,32,48,0.6)', border: 'rgba(100,100,140,0.2)', text: '#6b7280', icon: '#4b5563' },
      active: { bg: 'rgba(99,102,241,0.08)', border: '#6366f1', text: '#818cf8', icon: '#6366f1' },
      pass: { bg: 'rgba(16,185,129,0.08)', border: '#10b981', text: '#34d399', icon: '#10b981' },
      fail: { bg: 'rgba(239,68,68,0.08)', border: '#ef4444', text: '#f87171', icon: '#ef4444' },
      skip: { bg: 'rgba(30,32,48,0.3)', border: 'rgba(100,100,140,0.15)', text: '#4b5563', icon: '#374151' },
    }
    const c = colors[status] || colors.waiting
    const statusIcon = status === 'pass' ? '✓' : status === 'fail' ? '✗' : status === 'active' ? '⟳' : status === 'skip' ? '—' : num

    return (
      <div style={{
        flex: 1, minWidth: 160, padding: '16px 14px', borderRadius: 12,
        background: c.bg, border: `1.5px solid ${c.border}`,
        transition: 'all 0.4s ease',
        animation: status === 'active' ? 'pulse 2s infinite' : 'none',
        position: 'relative', overflow: 'hidden',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
          <div style={{
            width: 28, height: 28, borderRadius: '50%', display: 'flex',
            alignItems: 'center', justifyContent: 'center', fontWeight: 800,
            fontSize: status === 'pass' || status === 'fail' ? 16 : 13,
            background: status === 'active' ? c.border : 'transparent',
            border: `2px solid ${c.border}`,
            color: status === 'active' ? '#fff' : c.text,
          }}>
            {statusIcon}
          </div>
          <span style={{ color: c.icon, display: 'flex' }}>{icon}</span>
          <span style={{ fontWeight: 700, fontSize: 13, color: c.text }}>{label}</span>
        </div>
        {detail && <p style={{ fontSize: 11, color: c.text, opacity: 0.8, margin: 0, lineHeight: 1.4 }}>{detail}</p>}
        {children}
      </div>
    )
  }

  const faceDetail = steps.face === 'active' ? 'Scanning...' : steps.face === 'pass' ? `${userData?.name} identified` : steps.face === 'fail' ? 'Not recognized' : steps.face === 'skip' ? 'Skipped' : 'Ready'
  const voiceDetail = steps.voice === 'active' ? (phase === 'voice_recording' ? 'Recording...' : 'Analyzing...') : steps.voice === 'pass' ? 'Voice matched' : steps.voice === 'fail' ? 'Mismatch' : steps.voice === 'skip' ? 'Not required' : 'Pending'
  const btDetail = steps.bluetooth === 'active' ? 'Scanning...' : steps.bluetooth === 'pass' ? 'Device found' : steps.bluetooth === 'fail' ? 'Not found' : steps.bluetooth === 'skip' ? 'Not required' : 'Pending'

  return (
    <BackgroundPaths>
      <div className="kiosk-content mt-24">
        <div style={{ textAlign: 'center' }}>
          <h1 className="kiosk-title" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '12px' }}>
            <img src="/logo.svg" alt="orevo.io logo" style={{ width: '48px', height: '48px', objectFit: 'contain' }} />
            orevo.io
          </h1>
          <p style={{ color: 'var(--text-muted)', fontSize: 13 }}>{currentTime.toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}</p>
        </div>

        <div className="kiosk-status-time">{fmt(currentTime)}</div>

        {/* Camera */}
        <div className="kiosk-camera-wrapper">
          <video ref={videoRef} autoPlay playsInline muted
            style={{ width: '100%', height: '100%', objectFit: 'cover', transform: 'scaleX(-1)' }} />
          <div className={`kiosk-camera-overlay ${phase === 'face_scanning' ? 'scanning' : phase === 'complete' && result?.action === 'IN' ? 'success' : phase === 'complete' && result?.action === 'OUT' ? 'warning' : ''}`}>
            {phase === 'face_scanning' && <div className="kiosk-scanner-line" />}
          </div>
          {isStreaming && (
            <div style={{ position: 'absolute', top: 10, left: 10, background: 'rgba(0,0,0,0.7)', padding: '3px 10px', borderRadius: 20, fontSize: 11, color: '#10b981', fontWeight: 700 }}>
              ● LIVE
            </div>
          )}
          {userData && phase !== 'idle' && phase !== 'complete' && (
            <div style={{ position: 'absolute', bottom: 10, left: '50%', transform: 'translateX(-50%)', background: 'rgba(0,0,0,0.7)', padding: '5px 16px', borderRadius: 20, fontSize: 13, color: '#34d399', fontWeight: 700, whiteSpace: 'nowrap' }}>
              👤 {userData.name}
            </div>
          )}
        </div>

        {/* ── 3-Step Cards ── */}
        <div style={{ display: 'flex', gap: 8, margin: '14px 0', flexWrap: 'wrap' }}>
          <StepCard num="1" icon={<Camera size={16} />} label="Face ID" status={steps.face} detail={faceDetail} />
          <StepCard num="2" icon={<Mic size={16} />} label="Voice" status={steps.voice} detail={voiceDetail}>
            {phase === 'voice_recording' && (
              <div style={{ marginTop: 10, padding: '8px 10px', background: 'rgba(239,68,68,0.08)', borderRadius: 8, borderLeft: '3px solid #ef4444' }}>
                <p style={{ fontSize: 10, color: '#f87171', fontWeight: 700, margin: '0 0 4px 0' }}>🔴 READ ALOUD:</p>
                <p style={{ fontSize: 12, fontStyle: 'italic', margin: 0, color: '#e5e7eb', lineHeight: 1.4 }}>"{voiceSentence}"</p>
              </div>
            )}
          </StepCard>
          <StepCard num="3" icon={<Bluetooth size={16} />} label="Bluetooth" status={steps.bluetooth} detail={btDetail} />
        </div>

        {/* Status messages */}
        <div className="kiosk-status" style={{ minHeight: 60 }}>
          {phase === 'idle' && !error && (
            <p className="kiosk-instructions">Position your face and tap <strong>Mark Attendance</strong></p>
          )}

          {phase === 'idle' && error && (
            <div style={{ textAlign: 'center' }}>
              <AlertTriangle size={22} style={{ color: '#ef4444', marginBottom: 4 }} />
              <p style={{ color: '#f87171', fontWeight: 600, fontSize: 14 }}>{error}</p>
            </div>
          )}

          {phase === 'face_scanning' && (
            <div style={{ textAlign: 'center' }}>
              <RefreshCw size={20} className="spinner" style={{ color: '#6366f1' }} />
              <p style={{ color: '#818cf8', fontWeight: 600, fontSize: 14 }}>Scanning face...</p>
            </div>
          )}

          {(phase === 'face_done') && (
            <div style={{ textAlign: 'center' }}>
              <CheckCircle size={22} style={{ color: '#10b981' }} />
              <p style={{ color: '#34d399', fontWeight: 600, fontSize: 14 }}>Face recognized: {userData?.name}</p>
              <p style={{ color: 'var(--text-muted)', fontSize: 12 }}>Proceeding to next step...</p>
            </div>
          )}

          {phase === 'voice_recording' && (
            <div style={{ textAlign: 'center' }}>
              <Mic size={20} style={{ color: '#ef4444', animation: 'pulse 1s infinite' }} />
              <p style={{ color: '#f87171', fontWeight: 700, fontSize: 14 }}>🔴 Recording — Read the sentence in the Voice card</p>
              <p style={{ color: 'var(--text-muted)', fontSize: 12 }}>4 seconds recording</p>
            </div>
          )}

          {phase === 'voice_analyzing' && (
            <div style={{ textAlign: 'center' }}>
              <RefreshCw size={20} className="spinner" style={{ color: '#6366f1' }} />
              <p style={{ color: '#818cf8', fontWeight: 600, fontSize: 14 }}>Analyzing voice biometrics...</p>
            </div>
          )}

          {phase === 'voice_done' && (
            <div style={{ textAlign: 'center' }}>
              <CheckCircle size={22} style={{ color: '#10b981' }} />
              <p style={{ color: '#34d399', fontWeight: 600, fontSize: 14 }}>Voice verified ✓</p>
            </div>
          )}

          {phase === 'bt_checking' && (
            <div style={{ textAlign: 'center' }}>
              <Bluetooth size={20} style={{ color: '#3b82f6', animation: 'pulse 1.5s infinite' }} />
              <p style={{ color: '#60a5fa', fontWeight: 600, fontSize: 14 }}>Scanning for Bluetooth device...</p>
            </div>
          )}

          {phase === 'bt_done' && (
            <div style={{ textAlign: 'center' }}>
              <CheckCircle size={22} style={{ color: '#10b981' }} />
              <p style={{ color: '#34d399', fontWeight: 600, fontSize: 14 }}>Bluetooth verified ✓</p>
            </div>
          )}

          {/* Completion Screen */}
          {phase === 'complete' && result && (
            <div className="result-card">
              <div className={`result-icon ${result.action === 'IN' ? 'in' : 'out'}`}>✓</div>
              <h2 className="result-name">{result.name}</h2>
              <div className="result-details">
                <p>Status: <strong>{result.action}</strong> at {result.time}</p>
                <div style={{ marginTop: '16px', background: 'rgba(255,255,255,0.05)', padding: '16px', borderRadius: '12px', textAlign: 'left', fontSize: '0.9rem', color: '#ccc' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
                    <span>Voice Similarity:</span>
                    <strong style={{ color: result.similarity >= 0.75 ? '#4ade80' : '#fbbf24' }}>{result.similarity} / 1.0</strong>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
                    <span>Device Proximity:</span>
                    <strong style={{ color: result.deviceFound ? '#4ade80' : '#ef4444' }}>{result.deviceFound ? 'Found' : 'Not Found'}</strong>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '12px', paddingTop: '12px', borderTop: '1px solid rgba(255,255,255,0.1)' }}>
                    <span>Multi-Factor Engine:</span>
                    <strong style={{ color: '#6366f1' }}>{result.decision}</strong>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Button */}
        <div style={{ display: 'flex', gap: 12, justifyContent: 'center' }}>
          {(phase === 'idle' || phase === 'complete') && (
            <button
              className="btn btn-primary btn-lg"
              onClick={startAuth}
              disabled={!isStreaming || isActive}
              style={{ minWidth: 240, fontSize: 16, padding: '14px 36px' }}
            >
              <ScanFace size={22} /> Mark Attendance
            </button>
          )}
        </div>

        {phase === 'idle' && !error && (
          <div style={{ marginTop: 16, textAlign: 'center', fontSize: 11, color: 'var(--text-muted)', lineHeight: 2 }}>
            <strong>Verification Steps:</strong> Face Recognition → Voice Biometrics → Bluetooth Proximity
          </div>
        )}
      </div>
    </BackgroundPaths>
  )
}

export default Kiosk
