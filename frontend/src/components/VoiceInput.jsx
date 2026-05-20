import React, { useState, useRef, useCallback, useEffect } from 'react'
import { Mic, MicOff, Volume2 } from 'lucide-react'

const VoiceInput = ({ onResult, placeholder, value, onChange, fieldId, disabled = false }) => {
  const [isListening, setIsListening] = useState(false)
  const [isSupported, setIsSupported] = useState(false)
  const recognitionRef = useRef(null)
  const synthRef = useRef(null)

  useEffect(() => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition
    if (SpeechRecognition) {
      setIsSupported(true)
      recognitionRef.current = new SpeechRecognition()
      recognitionRef.current.continuous = false
      recognitionRef.current.interimResults = true
      recognitionRef.current.lang = 'en-US'

      recognitionRef.current.onresult = (event) => {
        const transcript = Array.from(event.results)
          .map(result => result[0].transcript)
          .join('')
        
        onResult(transcript)
        
        if (event.results[0].isFinal) {
          setIsListening(false)
        }
      }

      recognitionRef.current.onerror = (event) => {
        console.error('Speech recognition error:', event.error)
        setIsListening(false)
      }

      recognitionRef.current.onend = () => {
        setIsListening(false)
      }
    }

    synthRef.current = window.speechSynthesis

    return () => {
      if (recognitionRef.current) {
        recognitionRef.current.abort()
      }
    }
  }, [onResult])

  const startListening = useCallback(() => {
    if (!recognitionRef.current || disabled) return
    
    try {
      recognitionRef.current.start()
      setIsListening(true)
    } catch (e) {
      console.error('Failed to start recognition:', e)
    }
  }, [disabled])

  const stopListening = useCallback(() => {
    if (!recognitionRef.current) return
    
    try {
      recognitionRef.current.stop()
      setIsListening(false)
    } catch (e) {
      console.error('Failed to stop recognition:', e)
    }
  }, [])

  const speakText = useCallback((text) => {
    if (!synthRef.current || !text) return
    
    synthRef.current.cancel()
    const utterance = new SpeechSynthesisUtterance(text)
    utterance.lang = 'en-US'
    utterance.rate = 1
    utterance.pitch = 1
    synthRef.current.speak(utterance)
  }, [])

  if (!isSupported) {
    return null
  }

  return (
    <div className="voice-input-wrapper">
      <input
        id={fieldId}
        className="form-input voice-input-field"
        type="text"
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        disabled={disabled}
      />
      <div className="voice-input-controls">
        <button
          type="button"
          className={`voice-btn voice-btn-mic ${isListening ? 'listening' : ''}`}
          onClick={isListening ? stopListening : startListening}
          disabled={disabled}
          title={isListening ? 'Stop listening' : 'Start voice input'}
        >
          {isListening ? <MicOff size={16} /> : <Mic size={16} />}
        </button>
        {value && (
          <button
            type="button"
            className="voice-btn voice-btn-speak"
            onClick={() => speakText(value)}
            title="Read aloud"
          >
            <Volume2 size={16} />
          </button>
        )}
      </div>
      {isListening && (
        <div className="voice-listening-indicator">
          <span className="voice-dot"></span>
          Listening...
        </div>
      )}
    </div>
  )
}

export default VoiceInput
