import cv2
import tempfile
import os
import numpy as np
import mediapipe as mp
from scipy.spatial import distance

# Initialize MediaPipe Face Mesh
mp_face_mesh = mp.solutions.face_mesh
face_mesh = mp_face_mesh.FaceMesh(
    static_image_mode=False,
    max_num_faces=1,
    refine_landmarks=True,
    min_detection_confidence=0.5,
    min_tracking_confidence=0.5
)

# Eye landmarks
LEFT_EYE = [362, 385, 387, 263, 373, 380]
RIGHT_EYE = [33, 160, 158, 133, 153, 144]
NOSE_TIP = 1

def _eye_aspect_ratio(eye_points, landmarks):
    """Calculate the Eye Aspect Ratio (EAR) for blink detection."""
    # Vertical distances
    v1 = distance.euclidean(landmarks[eye_points[1]], landmarks[eye_points[5]])
    v2 = distance.euclidean(landmarks[eye_points[2]], landmarks[eye_points[4]])
    # Horizontal distance
    h = distance.euclidean(landmarks[eye_points[0]], landmarks[eye_points[3]])
    
    if h == 0:
        return 0
    return (v1 + v2) / (2.0 * h)

def check_liveness_video(video_bytes: bytes) -> dict:
    """
    Takes a short WebM video and analyzes it for real human motion.
    Requires:
    1. A blink (EAR drops below threshold and rises back).
    2. Head movement (Nose tip moves continuously across frames).
    Returns {"is_real": bool, "reason": str, "best_frame_bytes": bytes}
    """
    if not video_bytes or len(video_bytes) < 1000:
        return {"is_real": False, "reason": "Video too small or missing"}

    # Write to a temp file so OpenCV can read it
    fd, temp_path = tempfile.mkstemp(suffix=".webm")
    try:
        with os.fdopen(fd, 'wb') as f:
            f.write(video_bytes)
        
        cap = cv2.VideoCapture(temp_path)
        if not cap.isOpened():
            return {"is_real": False, "reason": "Could not read video"}

        ears = []
        nose_positions = []
        frames = []

        while True:
            ret, frame = cap.read()
            if not ret:
                break
                
            frames.append(frame)
            
            # Convert to RGB for MediaPipe
            rgb_frame = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
            results = face_mesh.process(rgb_frame)

            if results.multi_face_landmarks:
                mesh = results.multi_face_landmarks[0].landmark
                h, w, _ = frame.shape
                
                # Convert normalized coordinates to pixel coords
                coords = [(int(pt.x * w), int(pt.y * h)) for pt in mesh]
                
                # Calculate EAR
                left_ear = _eye_aspect_ratio(LEFT_EYE, coords)
                right_ear = _eye_aspect_ratio(RIGHT_EYE, coords)
                avg_ear = (left_ear + right_ear) / 2.0
                ears.append(avg_ear)
                
                # Track Nose
                nose_positions.append(coords[NOSE_TIP])

        cap.release()

        if len(frames) < 10:
            return {"is_real": False, "reason": "Video too short. Keep camera steady for 2 seconds."}
            
        if not ears:
            return {"is_real": False, "reason": "No face detected in video."}

        # ── 1. Check if eyes are open ──
        # EAR usually drops below 0.22 during a blink.
        # If the max EAR over the 2.5s is below 0.23, the eyes were closed the whole time.
        min_ear = np.min(ears)
        max_ear = np.max(ears)
        ear_range = max_ear - min_ear
        
        if max_ear < 0.23:
            return {"is_real": False, "reason": "Please open your eyes.", "best_frame_bytes": None}

        # ── 2. Blink Detection ──
        # We need a clear drop indicating eye closure to prove it's not a photo.
        # If min_ear is high, they didn't close their eyes enough to count as a blink.
        blinked = (min_ear < 0.24 and ear_range > 0.05)

        # ── 3. Motion Detection ──
        # Check standard deviation of nose position
        nose_array = np.array(nose_positions)
        std_x = np.std(nose_array[:, 0])
        std_y = np.std(nose_array[:, 1])
        
        # A static photo will have ~0 std_x and std_y. A real person has micro-movements.
        moved = (std_x > 0.3) or (std_y > 0.3)
        
        # Determine best frame for face recognition (middle frame where eyes are open)
        best_frame_idx = len(frames) // 2
        # Try to find a frame where eyes are wide open
        for i, ear in enumerate(ears):
            if ear > 0.28:
                best_frame_idx = i
                break
                
        # Encode best frame
        _, buffer = cv2.imencode('.jpg', frames[best_frame_idx])
        best_frame_bytes = buffer.tobytes()

        # Final Decision
        if not blinked and not moved:
            return {"is_real": False, "reason": "Please blink your eyes. (Static Image detected)", "best_frame_bytes": None}
        if not blinked:
            return {"is_real": False, "reason": "Please blink your eyes.", "best_frame_bytes": None}
        if not moved:
            return {"is_real": False, "reason": "Please hold the phone naturally.", "best_frame_bytes": None}

        return {"is_real": True, "reason": "Liveness Passed", "best_frame_bytes": best_frame_bytes}
            
    finally:
        if os.path.exists(temp_path):
            os.remove(temp_path)
