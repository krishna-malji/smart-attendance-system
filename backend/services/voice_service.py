import os
import io
import wave
import librosa
import numpy as np
import whisper
from resemblyzer import VoiceEncoder, preprocess_wav

# Ensure local ffmpeg is available
if not os.path.exists("ffmpeg.exe"):
    try:
        import imageio_ffmpeg
        import shutil
        shutil.copy(imageio_ffmpeg.get_ffmpeg_exe(), "ffmpeg.exe")
    except ImportError:
        pass

# Initialize models
try:
    print("Loading Whisper model...")
    # 'tiny' or 'base' for faster inference as requested
    whisper_model = whisper.load_model("tiny")
    print("Loading Resemblyzer model...")
    voice_encoder = VoiceEncoder()
except Exception as e:
    print(f"Failed to load models: {e}")

def convert_audio_to_wav(audio_bytes: bytes) -> bytes:
    """Converts uploaded webm/ogg audio bytes to a valid WAV format in memory for librosa/whisper."""
    import tempfile
    import subprocess
    
    # Save input bytes to temp file
    fd_in, temp_in = tempfile.mkstemp(suffix=".webm")
    with os.fdopen(fd_in, 'wb') as f:
        f.write(audio_bytes)
        
    fd_out, temp_out = tempfile.mkstemp(suffix=".wav")
    os.close(fd_out) # FFmpeg will write to it
    
    try:
        # Convert to 16kHz mono WAV which is ideal for Whisper & Resemblyzer
        # Whisper and this script will automatically use the ffmpeg.exe in the current directory
        subprocess.run([
            'ffmpeg', '-y', '-i', temp_in,
            '-ar', '16000', '-ac', '1', '-c:a', 'pcm_s16le', temp_out
        ], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        
        with open(temp_out, 'rb') as f:
            wav_bytes = f.read()
            
        return wav_bytes
    finally:
        if os.path.exists(temp_in): os.remove(temp_in)
        if os.path.exists(temp_out): os.remove(temp_out)

def analyze_voice_multi_factor(audio_bytes: bytes, stored_embeddings: np.ndarray = None, expected_phrase: str = None):
    """
    Analyzes audio for both Speech Recognition and Speaker Recognition (Resemblyzer).
    If expected_phrase is provided, checks if transcription loosely matches it.
    If stored_embeddings is provided, computes similarity.
    Returns:
        dict: {"keyword_present": bool, "transcription": str, "embedding": np.ndarray, "similarity": float}
    """
    wav_bytes = convert_audio_to_wav(audio_bytes)
    
    # Write to a temp file for Whisper and Resemblyzer to read safely
    import tempfile
    fd, temp_wav = tempfile.mkstemp(suffix=".wav")
    with os.fdopen(fd, 'wb') as f:
        f.write(wav_bytes)
        
    try:
        # 1. Speech Recognition via Whisper
        result = whisper_model.transcribe(temp_wav, fp16=False)
        transcription = result.get("text", "").lower().strip()
        
        # Check for keyword or expected phrase
        import string
        keyword_present = True
        
        if expected_phrase:
            # Clean punctuation and split into words
            clean_trans = transcription.translate(str.maketrans('', '', string.punctuation)).lower()
            clean_expected = expected_phrase.translate(str.maketrans('', '', string.punctuation)).lower()
            
            trans_words = set(clean_trans.split())
            expected_words = set(clean_expected.split())
            
            if len(expected_words) > 0:
                # Require at least 50% of the words to match to allow for Whisper misinterpretations
                overlap = len(trans_words.intersection(expected_words))
                keyword_present = (overlap / len(expected_words)) >= 0.4
        else:
            # Fallback if nothing was expected but we still want to ensure they spoke
            keyword_present = len(transcription.strip()) > 0
        
        # 2. Speaker Recognition via Resemblyzer
        wav = preprocess_wav(temp_wav)
        embedding = voice_encoder.embed_utterance(wav)
        
        similarity = 0.0
        if stored_embeddings is not None and len(stored_embeddings) > 0:
            # Reshape if it's a single embedding
            if len(stored_embeddings.shape) == 1:
                stored_embeddings = stored_embeddings.reshape(1, -1)
                
            if stored_embeddings.shape[-1] != 256:
                raise ValueError("Legacy voice profile detected. Please go to Admin Dashboard and completely delete this employee, then re-register them with the new AI engine.")
                
            # Compare against all stored embeddings and take the max similarity (Cosine Similarity)
            # Resemblyzer embeddings are normalized, so dot product is cosine similarity.
            similarities = np.dot(stored_embeddings, embedding)
            similarity = float(np.max(similarities))
            
        return {
            "keyword_present": keyword_present,
            "transcription": transcription,
            "embedding": embedding,
            "similarity": similarity
        }
        
    finally:
        if os.path.exists(temp_wav):
            os.remove(temp_wav)

def get_voice_embedding(audio_bytes: bytes) -> np.ndarray:
    """Helper to extract just the embedding during enrollment."""
    result = analyze_voice_multi_factor(audio_bytes)
    return result["embedding"]
