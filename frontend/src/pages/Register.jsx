import React, { useRef, useState, useCallback, useEffect } from 'react'
import axios from 'axios'
import { Camera, RotateCcw, UserPlus, CheckCircle, XCircle, Loader, Mic, MicOff, Volume2, AlertTriangle, Bluetooth, RefreshCw, Square } from 'lucide-react'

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
  "I am ready to start my work today.",
  "The system is currently operational.",
  "Security is a top priority for us.",
  "Please verify my attendance now.",
  "Artificial intelligence powers this kiosk.",
  "My voice pattern is my unique identifier.",
  "Let's begin the morning brief.",
  "Data privacy is fully guaranteed.",
  "The weather is quite pleasant today.",
  "Innovation drives our daily success."
]

function Register() {
  const videoRef = useRef(null)
  const [capturedImage, setCapturedImage] = useState(null)
  const [formData, setFormData] = useState({
    name: '',
    employee_id: '',
    department: '',
    bluetooth_mac: '',
    voice_password: '',
  })
  const [authFactors, setAuthFactors] = useState({
    face: true,
    voice: false,
    bluetooth: false,
  })
  const [submitting, setSubmitting] = useState(false)
  const [result, setResult] = useState(null)
  const [cameraReady, setCameraReady] = useState(false)
  const [cameraError, setCameraError] = useState(null)
  const [isStreaming, setIsStreaming] = useState(false)
  const [voiceSupported, setVoiceSupported] = useState(false)
  const [isRecordingVoice, setIsRecordingVoice] = useState(false)
  const [audioBlob, setAudioBlob] = useState(null)
  const streamRef = useRef(null)
  const mediaRecorderRef = useRef(null)
  const audioChunksRef = useRef([])

  const [voiceSentence, setVoiceSentence] = useState(VOICE_SENTENCES[0])

  useEffect(() => {
    setVoiceSentence(VOICE_SENTENCES[Math.floor(Math.random() * VOICE_SENTENCES.length)])
    initCamera()
    
    if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
      setVoiceSupported(true)
    }

    return () => {
      stopCamera()
      if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
        mediaRecorderRef.current.stop()
      }
    }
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
      setCameraError(null)

      // videoRef is a native <video> element, NOT react-webcam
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
          setCameraError(null)
          if (videoRef.current) {
            videoRef.current.srcObject = stream
            videoRef.current.play().catch(() => {})
          }
          return
        } catch {
          setCameraError('Camera not available')
        }
      } else if (err.name === 'NotAllowedError') {
        setCameraError('Camera permission denied. Please allow camera access.')
      } else {
        setCameraError('Camera not available. Please check your webcam.')
      }
      setIsStreaming(false)
    }
  }

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop())
      streamRef.current = null
    }
    setIsStreaming(false)
  }

  const capture = useCallback(() => {
    // videoRef is a native <video> element
    if (!videoRef.current) return

    const video = videoRef.current
    if (video.readyState !== 4) return

    const canvas = document.createElement('canvas')
    canvas.width = video.videoWidth
    canvas.height = video.videoHeight
    const ctx = canvas.getContext('2d')
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height)

    const imageSrc = canvas.toDataURL('image/jpeg', 0.9)
    setCapturedImage(imageSrc)
    stopCamera()
  }, [])

  const retake = () => {
    setCapturedImage(null)
    setResult(null)
    initCamera()
  }

  const handleChange = (e) => {
    setFormData(prev => ({ ...prev, [e.target.name]: e.target.value }))
  }

  const handleMacChange = (e) => {
    // Allow any text now (Device Name or MAC)
    setFormData(prev => ({ ...prev, bluetooth_mac: e.target.value }))
  }

  const startVoiceRecording = async () => {
    if (!navigator.mediaDevices) return
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      mediaRecorderRef.current = new MediaRecorder(stream)
      audioChunksRef.current = []

      mediaRecorderRef.current.ondataavailable = e => {
        if (e.data.size > 0) audioChunksRef.current.push(e.data)
      }

      mediaRecorderRef.current.onstop = () => {
        const blob = new Blob(audioChunksRef.current, { type: 'audio/webm' })
        setAudioBlob(blob)
        stream.getTracks().forEach(track => track.stop())
      }

      mediaRecorderRef.current.start()
      setIsRecordingVoice(true)
      setAudioBlob(null)
    } catch (err) {
      console.error('Error starting audio recording:', err)
      setResult({ type: 'error', message: 'Could not access microphone.' })
    }
  }

  const stopVoiceRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
      mediaRecorderRef.current.stop()
      setIsRecordingVoice(false)
    }
  }

  const playRecordedAudio = () => {
    if (audioBlob) {
      const audioUrl = URL.createObjectURL(audioBlob)
      const audio = new Audio(audioUrl)
      audio.play()
    }
  }

  const speakText = (text) => {
    if ('speechSynthesis' in window && text) {
      window.speechSynthesis.cancel()
      const utterance = new SpeechSynthesisUtterance(text)
      utterance.lang = 'en-US'
      utterance.rate = 1
      window.speechSynthesis.speak(utterance)
    }
  }

  const handleSubmit = async (e) => {
    e.preventDefault()

    if (authFactors.face && !capturedImage) {
      setResult({ type: 'error', message: 'Please capture a face photo first.' })
      speakText('Please capture a face photo first.')
      return
    }
    if (!formData.name || !formData.employee_id) {
      setResult({ type: 'error', message: 'Name and Employee ID are required.' })
      speakText('Name and Employee ID are required.')
      return
    }

    // Validate Bluetooth MAC format if provided
    if (authFactors.bluetooth && formData.bluetooth_mac && !/^([A-F0-9]{2}:){5}[A-F0-9]{2}$/.test(formData.bluetooth_mac)) {
      setResult({ type: 'error', message: 'Invalid Bluetooth MAC format. Use XX:XX:XX:XX:XX:XX' })
      return
    }
    if (authFactors.bluetooth && !formData.bluetooth_mac) {
      setResult({ type: 'error', message: 'Bluetooth MAC is required when Bluetooth factor is enabled.' })
      return
    }

    setSubmitting(true)
    setResult(null)

    try {
      const res = await fetch(capturedImage)
      const blob = await res.blob()

      const fd = new FormData()
      fd.append('frame', blob, 'face.jpg')
      fd.append('name', formData.name)
      fd.append('employee_id', formData.employee_id)
      fd.append('department', formData.department)
      fd.append('bluetooth_mac', formData.bluetooth_mac)
      fd.append('voice_required', authFactors.voice ? 'true' : 'false')

      const response = await axios.post('/register', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
        timeout: 30000,
      })

      if (response.data.status === 'OK') {
        // Step 2: Register voice if enabled
        if (authFactors.voice) {
          if (!audioBlob) {
            setResult({ type: 'error', message: 'Face registered, but voice recording is missing.' })
            setSubmitting(false)
            return
          }
          const voiceFd = new FormData()
          voiceFd.append('employee_id', formData.employee_id)
          voiceFd.append('audio', audioBlob, 'voice.webm')
          voiceFd.append('expected_phrase', voiceSentence)
          
          const voiceRes = await axios.post('/voice/register', voiceFd, {
            headers: { 'Content-Type': 'multipart/form-data' },
            timeout: 30000,
          })
          
          if (voiceRes.data.status !== 'OK') {
            setResult({ type: 'error', message: `Face registered, but voice failed: ${voiceRes.data.reason}` })
            setSubmitting(false)
            return
          }
        }

        setResult({ type: 'success', message: response.data.message || `${formData.name} registered successfully!` })
        speakText(`${formData.name} registered successfully!`)
        setFormData({ name: '', employee_id: '', department: '', bluetooth_mac: '' })
        setAudioBlob(null)
        setCapturedImage(null)
        setTimeout(() => initCamera(), 1000)
      } else {
        setResult({ type: 'error', message: response.data.reason || 'Registration failed' })
        speakText('Registration failed')
      }
    } catch (err) {
      const msg = err.response?.data?.reason || err.response?.data?.detail || 'Registration failed. Is the backend running?'
      setResult({ type: 'error', message: msg })
      speakText('Registration failed')
    } finally {
      setSubmitting(false)
    }
  }

  const formFields = [
    { name: 'name', label: 'Full Name', placeholder: 'e.g. Rahul Sharma', required: true, type: 'text', always: true },
    { name: 'employee_id', label: 'Employee ID', placeholder: 'e.g. EMP001', required: true, type: 'text', always: true },
    { name: 'department', label: 'Department', placeholder: 'e.g. Engineering', required: false, type: 'text', always: true },
    { name: 'bluetooth_mac', label: 'Bluetooth Device Name (or MAC)', placeholder: "e.g. Rahul's iPhone", required: false, type: 'bluetooth', icon: <Bluetooth size={16} />, factor: 'bluetooth' },
  ].filter(f => f.always || authFactors[f.factor])

  const toggleFactor = (factor) => {
    setAuthFactors(prev => ({ ...prev, [factor]: !prev[factor] }))
  }

  return (
    <div className="page">
      <div className="page-content">
        <div className="page-header">
          <h1 className="page-title">Employee Registration</h1>
          <p className="page-subtitle">Register new employees with face capture and biometric data</p>
        </div>

        {result && (
          <div className={`alert ${result.type === 'success' ? 'alert-success' : 'alert-error'}`} style={{ marginBottom: 24 }}>
            {result.type === 'success' ? <CheckCircle size={18} /> : <XCircle size={18} />}
            {result.message}
          </div>
        )}

        <div className="register-layout">
          <div className="card">
            <form className="register-form" onSubmit={handleSubmit}>
              {/* Authentication Factor Checkboxes */}
              <div style={{ marginBottom: 20, padding: 16, background: 'var(--bg-elevated)', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-color)' }}>
                <label style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 12, display: 'block' }}>Authentication Factors</label>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {[
                    { key: 'face', label: 'Face Recognition', desc: 'Capture face for identity verification', icon: <Camera size={16} />, color: 'var(--accent-primary)' },
                    { key: 'voice', label: 'Voice Password', desc: 'Record a voice passphrase', icon: <Mic size={16} />, color: 'var(--accent-success)' },
                    { key: 'bluetooth', label: 'Bluetooth Proximity', desc: 'Register phone Bluetooth MAC', icon: <Bluetooth size={16} />, color: 'var(--accent-info)' },
                  ].map(factor => (
                    <label key={factor.key} style={{
                      display: 'flex', alignItems: 'center', gap: 12, padding: '10px 12px',
                      borderRadius: 'var(--radius-sm)', cursor: 'pointer',
                      background: authFactors[factor.key] ? 'rgba(99,102,241,0.08)' : 'transparent',
                      border: `1px solid ${authFactors[factor.key] ? 'var(--accent-primary)' : 'var(--border-color)'}`,
                      transition: 'all 0.2s ease',
                    }}>
                      <input type="checkbox" checked={authFactors[factor.key]}
                        onChange={() => toggleFactor(factor.key)}
                        style={{ width: 18, height: 18, accentColor: factor.color, cursor: 'pointer' }} />
                      <span style={{ color: factor.color, display: 'flex', alignItems: 'center' }}>{factor.icon}</span>
                      <div style={{ flex: 1 }}>
                        <div style={{ fontSize: 13, fontWeight: 600 }}>{factor.label}</div>
                        <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{factor.desc}</div>
                      </div>
                    </label>
                  ))}
                </div>
              </div>

              {formFields.map(field => (
                <div key={field.name} className="form-group">
                  <label className="form-label" htmlFor={`reg-${field.name}`}>
                    {field.type === 'bluetooth' && <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>{field.icon} {field.label}</span>}
                    {field.type !== 'bluetooth' && <>{field.label}</>}
                    {field.required && ' *'}
                  </label>
                  
                  {field.type === 'bluetooth' ? (
                    <div className="voice-input-wrapper">
                      <input
                        id={`reg-${field.name}`}
                        className="form-input"
                        type="text"
                        name={field.name}
                        placeholder={field.placeholder}
                        value={formData[field.name]}
                        onChange={handleMacChange}
                        style={{ fontFamily: 'monospace' }}
                      />
                      <div className="voice-input-controls" style={{ right: 12 }}>
                        <Bluetooth size={16} style={{ color: formData.bluetooth_mac ? 'var(--accent-info)' : 'var(--text-muted)' }} />
                      </div>
                    </div>
                  ) : (
                    <input
                      id={`reg-${field.name}`}
                      className="form-input"
                      type="text"
                      name={field.name}
                      placeholder={field.placeholder}
                      value={formData[field.name]}
                      onChange={handleChange}
                      required={field.required}
                    />
                  )}

                  {/* Helper text for bluetooth field */}
                  {field.type === 'bluetooth' && (
                    <p style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2, lineHeight: 1.4 }}>
                      Enter your phone's exact Bluetooth name (e.g. "Rahul's iPhone"). Ensure Bluetooth is discoverable during check-in.
                    </p>
                  )}
                </div>
              ))}

              {authFactors.voice && (
                <div className="form-group" style={{ background: 'var(--bg-elevated)', padding: 16, borderRadius: 'var(--radius-md)', border: '1px solid var(--border-color)', marginTop: 16 }}>
                  <label className="form-label" style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 12 }}>
                    <Mic size={16} color="var(--accent-success)" /> Voice Registration *
                  </label>
                  <p style={{ fontSize: 13, color: 'var(--text-muted)', marginBottom: 12, lineHeight: 1.5 }}>
                    Please click Record and read the following random phrase clearly:
                  </p>
                  <div style={{ padding: 12, background: 'var(--bg-card)', borderRadius: 'var(--radius-sm)', fontStyle: 'italic', marginBottom: 16, borderLeft: '3px solid var(--accent-success)' }}>
                    "{voiceSentence}"
                  </div>
                  
                  <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                    {!isRecordingVoice && !audioBlob && (
                      <button type="button" className="btn btn-outline" onClick={startVoiceRecording} style={{ borderColor: 'var(--accent-success)', color: 'var(--accent-success)' }}>
                        <Mic size={16} /> Start Recording
                      </button>
                    )}
                    
                    {isRecordingVoice && (
                      <button type="button" className="btn btn-primary" onClick={stopVoiceRecording} style={{ background: 'var(--accent-danger)' }}>
                        <Square size={16} /> Stop Recording
                      </button>
                    )}
                    
                    {audioBlob && !isRecordingVoice && (
                      <>
                        <button type="button" className="btn btn-outline" onClick={playRecordedAudio}>
                          <Volume2 size={16} /> Play Audio
                        </button>
                        <button type="button" className="btn btn-outline" onClick={startVoiceRecording} title="Retake Voice">
                          <RotateCcw size={16} /> Retake
                        </button>
                        <span style={{ fontSize: 12, color: 'var(--accent-success)', fontWeight: 600, marginLeft: 'auto' }}>
                          <CheckCircle size={14} style={{ verticalAlign: -2 }} /> Recorded
                        </span>
                      </>
                    )}
                  </div>
                </div>
              )}

              <button
                type="submit"
                className="btn btn-primary btn-lg"
                disabled={submitting}
                style={{ marginTop: 8 }}
              >
                {submitting ? (
                  <><Loader size={18} className="spinner" /> Registering...</>
                ) : (
                  <><UserPlus size={18} /> Register Employee</>
                )}
              </button>
            </form>
          </div>

          <div className="register-camera">
            <div className="card" style={{ padding: 20 }}>
              <h3 style={{ fontSize: 15, fontWeight: 700, marginBottom: 16 }}>Face Capture</h3>

              {!capturedImage ? (
                <>
                  <div className="register-camera-feed" style={{ position: 'relative' }}>
                    <video
                      ref={videoRef}
                      autoPlay
                      playsInline
                      muted
                      style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                      onLoadedMetadata={() => setCameraReady(true)}
                    />
                    {!isStreaming && !cameraError && (
                      <div className="camera-loading">
                        <Loader size={24} className="spinner" />
                        <span>Initializing laptop webcam...</span>
                      </div>
                    )}
                    {cameraError && (
                      <div className="camera-error">
                        <AlertTriangle size={32} />
                        <span>{cameraError}</span>
                        <button className="btn btn-outline" onClick={initCamera} style={{ marginTop: 8 }}>
                          <RefreshCw size={14} /> Retry Camera
                        </button>
                      </div>
                    )}
                    {isStreaming && (
                      <div className="camera-streaming-indicator">
                        <span className="camera-dot"></span>
                        Live
                      </div>
                    )}
                  </div>
                  <div className="register-camera-actions">
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={capture}
                      disabled={!isStreaming || submitting}
                      style={{ flex: 1 }}
                    >
                      <Camera size={18} /> Capture Face
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <div className="register-preview">
                    <img src={capturedImage} alt="Captured face" />
                  </div>
                  <div className="register-camera-actions">
                    <button type="button" className="btn btn-outline" onClick={retake} style={{ flex: 1 }}>
                      <RotateCcw size={18} /> Retake
                    </button>
                  </div>
                  <div style={{ marginTop: 12, textAlign: 'center' }}>
                    <span className="badge badge-in"><CheckCircle size={14} /> Face captured</span>
                  </div>
                </>
              )}

              <p style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 16, lineHeight: 1.5 }}>
                Ensure good lighting. Face the camera directly. Remove glasses if possible for best recognition accuracy.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

export default Register
