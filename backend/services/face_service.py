import numpy as np
import cv2
import os
from insightface.app import FaceAnalysis

# Initialize InsightFace with local models
MODEL_DIR = os.path.join(os.path.dirname(os.path.dirname(__file__)), "models")
os.makedirs(MODEL_DIR, exist_ok=True)

face_app = None


def _get_face_app():
    """Lazy-load the face analysis model to avoid slow startup."""
    global face_app
    if face_app is None:
        print("[FaceService] Loading face recognition model (first time may download ~100MB)...")
        try:
            # Try buffalo_l first (high accuracy, 512D embeddings)
            face_app = FaceAnalysis(
                name="buffalo_l",
                root=MODEL_DIR,
                providers=["CPUExecutionProvider"],
            )
            face_app.prepare(ctx_id=-1, det_size=(640, 640))
            print("[FaceService] Model loaded: buffalo_l (high accuracy)")
        except Exception as e1:
            print(f"[FaceService] buffalo_l unavailable ({e1}), trying buffalo_sc...")
            try:
                # Fallback to buffalo_sc (smaller, faster)
                face_app = FaceAnalysis(
                    name="buffalo_sc",
                    root=MODEL_DIR,
                    providers=["CPUExecutionProvider"],
                )
                face_app.prepare(ctx_id=-1, det_size=(640, 640))
                print("[FaceService] Model loaded: buffalo_sc (compact)")
            except Exception as e2:
                print(f"[FaceService] Failed to load any model: {e2}")
                raise RuntimeError("Could not initialize face recognition model") from e2
    return face_app


def get_embedding(image_bytes: bytes):
    """
    Extract a 512-dimensional face embedding from raw image bytes.
    Returns None if no face is detected.
    """
    try:
        nparr = np.frombuffer(image_bytes, np.uint8)
        img = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
        if img is None:
            return None

        app = _get_face_app()
        faces = app.get(img)

        if len(faces) == 0:
            return None

        # Return the embedding of the largest face (by bounding box area)
        largest_face = max(faces, key=lambda f: (f.bbox[2] - f.bbox[0]) * (f.bbox[3] - f.bbox[1]))
        embedding = largest_face.normed_embedding
        return np.array(embedding, dtype=np.float32)
    except Exception as e:
        print(f"[FaceService] Error extracting embedding: {e}")
        return None
