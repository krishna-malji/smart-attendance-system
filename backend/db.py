import sqlite3
import numpy as np
import io
import os

DB_FILE = "smart_attendance.db"

def get_db_connection():
    conn = sqlite3.connect(DB_FILE, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    return conn

def init_db():
    conn = get_db_connection()
    c = conn.cursor()
    
    c.execute('''
        CREATE TABLE IF NOT EXISTS users (
            id TEXT PRIMARY KEY,
            name TEXT,
            employee_id TEXT UNIQUE,
            department TEXT,
            bluetooth_mac TEXT,
            has_voice BOOLEAN,
            voice_features BLOB,
            face_embedding BLOB,
            photo_path TEXT,
            created_at TEXT
        )
    ''')
    
    c.execute('''
        CREATE TABLE IF NOT EXISTS attendance_logs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id TEXT,
            action TEXT,
            timestamp TEXT,
            liveness_passed BOOLEAN,
            bluetooth_passed BOOLEAN,
            spoof_blocked BOOLEAN,
            FOREIGN KEY(user_id) REFERENCES users(id)
        )
    ''')
    
    conn.commit()
    conn.close()

def array_to_blob(arr: np.ndarray) -> bytes:
    if arr is None:
        return None
    out = io.BytesIO()
    np.save(out, arr)
    return out.getvalue()

def blob_to_array(blob: bytes) -> np.ndarray:
    if blob is None:
        return None
    out = io.BytesIO(blob)
    return np.load(out)

# Initialize on import
init_db()
