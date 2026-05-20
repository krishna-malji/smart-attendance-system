"""
Smart Attendance System — High Security Backend
===============================================
- SQLite persistence built-in.
- Face Recognition + Liveness (Video Blink & Motion).
- Strict Voice Biometrics using DTW.
- Strict Bluetooth MAC verification.
"""

from fastapi import FastAPI, UploadFile, File, Form, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel
from datetime import datetime
import os
import uuid
import numpy as np

from config import settings
from db import get_db_connection, array_to_blob, blob_to_array

# ── App Setup ───────────────────────────────────────────────────────────────

app = FastAPI(title="Smart Attendance System - High Security")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

os.makedirs(settings.photo_storage_path, exist_ok=True)
app.mount("/photos", StaticFiles(directory=settings.photo_storage_path), name="photos")

# ── Service Loaders ─────────────────────────────────────────────────────────

from services.face_service import get_embedding
from services.liveness_service import check_liveness_video
from services.voice_service import analyze_voice_multi_factor, get_voice_embedding
from services.bluetooth_service import check_bluetooth_proximity

def cosine_distance(a: np.ndarray, b: np.ndarray) -> float:
    a_norm = np.linalg.norm(a)
    b_norm = np.linalg.norm(b)
    if a_norm == 0 or b_norm == 0: return 2.0
    return 1.0 - np.dot(a, b) / (a_norm * b_norm)

def save_photo(image_bytes: bytes) -> str:
    photo_filename = f"{uuid.uuid4()}.jpg"
    photo_path = os.path.join(settings.photo_storage_path, photo_filename)
    with open(photo_path, "wb") as f:
        f.write(image_bytes)
    return f"/photos/{photo_filename}"

# ── General Routes ──────────────────────────────────────────────────────────

@app.get("/health")
async def health():
    conn = get_db_connection()
    c = conn.cursor()
    c.execute("SELECT COUNT(*) as c FROM users")
    count = c.fetchone()["c"]
    conn.close()
    return {"status": "healthy", "database": "sqlite", "registered_users": count}

# ── Registration ────────────────────────────────────────────────────────────

@app.post("/register")
async def register(
    frame: UploadFile = File(...),
    name: str = Form(...),
    employee_id: str = Form(...),
    department: str = Form(""),
    bluetooth_mac: str = Form(""),
    voice_required: str = Form("false"),
):
    image_bytes = await frame.read()
    embedding = get_embedding(image_bytes)
    if embedding is None:
        return {"status": "ERROR", "reason": "No face detected in photo"}

    photo_url = save_photo(image_bytes)
    has_voice = voice_required.lower() == 'true'

    conn = get_db_connection()
    c = conn.cursor()
    try:
        # Delete existing if employee_id matches
        c.execute("DELETE FROM attendance_logs WHERE user_id IN (SELECT id FROM users WHERE employee_id = ?)", (employee_id,))
        c.execute("DELETE FROM users WHERE employee_id = ?", (employee_id,))
        
        user_id = str(uuid.uuid4())
        c.execute('''
            INSERT INTO users (id, name, employee_id, department, bluetooth_mac, has_voice, voice_features, face_embedding, photo_path, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ''', (
            user_id, name, employee_id, department, bluetooth_mac, has_voice, None,
            array_to_blob(embedding), photo_url, datetime.now().isoformat()
        ))
        conn.commit()
        return {"status": "OK", "message": f"{name} registered successfully."}
    except Exception as e:
        conn.rollback()
        return {"status": "ERROR", "reason": str(e)}
    finally:
        conn.close()


@app.post("/voice/register")
async def register_voice(employee_id: str = Form(...), audio: UploadFile = File(...), expected_phrase: str = Form(None)):
    audio_bytes = await audio.read()
    try:
        from services.voice_service import analyze_voice_multi_factor
        result = analyze_voice_multi_factor(audio_bytes, expected_phrase=expected_phrase)
        if not result["keyword_present"]:
            return {"status": "ERROR", "reason": "You did not read the required phrase clearly."}
        embedding = result["embedding"]
    except Exception as e:
        return {"status": "ERROR", "reason": f"Voice processing failed: {str(e)}"}

    conn = get_db_connection()
    c = conn.cursor()
    c.execute('SELECT voice_features FROM users WHERE employee_id = ?', (employee_id,))
    row = c.fetchone()
    if not row:
        conn.close()
        return {"status": "ERROR", "reason": "User not found"}
        
    existing_blob = row['voice_features']
    if existing_blob:
        existing_embeddings = blob_to_array(existing_blob)
        if len(existing_embeddings.shape) == 1:
            existing_embeddings = existing_embeddings.reshape(1, -1)
            
        if existing_embeddings.shape[-1] != 256:
            # Overwrite legacy profile
            new_embeddings = embedding.reshape(1, -1)
        else:
            new_embeddings = np.vstack([existing_embeddings, embedding])
    else:
        new_embeddings = embedding.reshape(1, -1)
        
    c.execute('UPDATE users SET voice_features = ?, has_voice = 1 WHERE employee_id = ?', 
              (array_to_blob(new_embeddings), employee_id))
    conn.commit()
    conn.close()
    return {"status": "OK", "message": f"Voice Profile registered. ({new_embeddings.shape[0]} samples stored)"}

# ── Step 1: Face + Liveness (Video) ─────────────────────────────────────────

@app.post("/authenticate/video")
async def authenticate_video(video: UploadFile = File(...)):
    video_bytes = await video.read()
    if not video_bytes or len(video_bytes) < 1000:
        return {"status": "ERROR", "reason": "No video received"}

    # 1. Strict Liveness (Blink + Motion)
    liveness = check_liveness_video(video_bytes)
    if not liveness["is_real"]:
        return {"status": "SPOOF", "reason": liveness["reason"]}
        
    # 2. Extract best frame and get face embedding
    embedding = get_embedding(liveness["best_frame_bytes"])
    if embedding is None:
        return {"status": "ERROR", "reason": "Liveness passed, but no face detected clearly."}

    conn = get_db_connection()
    c = conn.cursor()
    c.execute('SELECT * FROM users')
    users = c.fetchall()
    
    best_match = None
    best_distance = float('inf')
    
    for u in users:
        stored_emb = blob_to_array(u["face_embedding"])
        if stored_emb is not None:
            dist = cosine_distance(embedding, stored_emb)
            if dist < best_distance:
                best_distance = dist
                best_match = u

    conn.close()

    if best_match is None or best_distance > settings.face_distance_threshold:
        return {"status": "ERROR", "reason": "Face not recognized. Register first."}

    return {
        "status": "OK",
        "name": best_match["name"],
        "employee_id": best_match["employee_id"],
        "has_voice": bool(best_match["has_voice"]) and best_match["voice_features"] is not None,
        "has_bluetooth": bool(best_match["bluetooth_mac"]),
        "distance": float(round(best_distance, 4)),
    }

# ── Step 2: Multi-Factor Authentication ─────────────────────────────────────

@app.post("/authenticate/multi_factor")
async def authenticate_multi_factor(
    employee_id: str = Form(...), 
    audio: UploadFile = File(None),
    expected_phrase: str = Form(None)
):
    """
    Evaluates Voice (Resemblyzer), Keyword (Whisper), and Bluetooth Proximity.
    Returns: { status, message, name, similarity, device_found, decision }
    """
    conn = get_db_connection()
    c = conn.cursor()
    c.execute('SELECT * FROM users WHERE employee_id = ?', (employee_id,))
    user = c.fetchone()
    
    if not user:
        conn.close()
        return {"status": "ERROR", "reason": "User not found"}
        
    # Variables for response
    similarity = 0.0
    keyword_present = True
    device_found = False
    
    # 1. Device Proximity Check
    mac = user["bluetooth_mac"]
    if mac:
        device_found = await check_bluetooth_proximity(mac)
    else:
        device_found = True # If no MAC registered, don't penalize

    # 2. Audio Processing (Voice + Keyword)
    if user["has_voice"] and user["voice_features"] and audio:
        audio_bytes = await audio.read()
        stored_features = blob_to_array(user["voice_features"])
        
        try:
            voice_result = analyze_voice_multi_factor(audio_bytes, stored_features, expected_phrase=expected_phrase)
            similarity = voice_result["similarity"]
            keyword_present = voice_result["keyword_present"]
        except Exception as e:
            conn.close()
            return {"status": "ERROR", "reason": f"Audio processing error: {e}"}
            
    # 3. Multi-Factor Decision Logic
    # Thresholds
    base_voice_threshold = 0.75
    boosted_voice_threshold = 0.65 # Allow lower voice match if device is present
    
    decision = "Rejected"
    reason = "Identity verification failed."
    
    if not keyword_present:
        reason = f"You did not speak the requested phrase clearly."
    elif user["has_voice"]:
        if device_found and similarity >= boosted_voice_threshold:
            decision = "Marked"
        elif not device_found and similarity >= base_voice_threshold:
            decision = "Marked"
        else:
            reason = f"Voice match too low (Score: {similarity:.2f})."
    else:
        # If no voice registered, rely on Face + BT
        if device_found:
            decision = "Marked"
        else:
            reason = "Bluetooth device not found."

    # 4. Record Attendance if Marked
    new_action = ""
    if decision == "Marked":
        c.execute('''
            SELECT action FROM attendance_logs 
            WHERE user_id = ? AND spoof_blocked = 0 
            ORDER BY timestamp DESC LIMIT 1
        ''', (user["id"],))
        last_log = c.fetchone()
        new_action = "OUT" if last_log and last_log["action"] == "IN" else "IN"
        
        c.execute('''
            INSERT INTO attendance_logs (user_id, action, timestamp, liveness_passed, bluetooth_passed, spoof_blocked)
            VALUES (?, ?, ?, 1, ?, 0)
        ''', (user["id"], new_action, datetime.now().isoformat(), int(device_found)))
        conn.commit()
        
    conn.close()
    
    if decision == "Marked":
        return {
            "status": "OK", 
            "message": f"Attendance Marked ({new_action})",
            "name": user["name"],
            "similarity": float(round(similarity, 2)),
            "device_found": device_found,
            "decision": decision
        }
    else:
        return {
            "status": "ERROR",
            "reason": reason,
            "name": user["name"],
            "similarity": float(round(similarity, 2)),
            "device_found": device_found,
            "decision": decision
        }


# ── Dashboard & Admin ───────────────────────────────────────────────────────

@app.get("/dashboard/stats")
async def get_stats():
    conn = get_db_connection()
    c = conn.cursor()
    c.execute("SELECT COUNT(*) AS total FROM users")
    total = c.fetchone()["total"]
    
    # Today's unique check-ins
    c.execute("""
        SELECT COUNT(DISTINCT user_id) FROM attendance_logs 
        WHERE date(timestamp) = date('now', 'localtime') AND action = 'IN' AND spoof_blocked = 0
    """)
    present = c.fetchone()[0]
    
    # Spoof attempts today
    c.execute("""
        SELECT COUNT(*) FROM attendance_logs 
        WHERE date(timestamp) = date('now', 'localtime') AND spoof_blocked = 1
    """)
    spoofs = c.fetchone()[0]
    
    absent = max(0, total - present)
    conn.close()
    return {
        "total_employees": total,
        "present_today": present,
        "absent_today": absent,
        "today_attendance": present,
        "spoof_attempts": spoofs,
        "alerts": spoofs,
    }

@app.get("/dashboard/employees")
async def get_employees():
    conn = get_db_connection()
    c = conn.cursor()
    c.execute('''
        SELECT u.id, u.name, u.employee_id, u.department, u.photo_path, u.bluetooth_mac, u.created_at,
               (SELECT action FROM attendance_logs WHERE user_id = u.id AND spoof_blocked = 0 ORDER BY timestamp DESC LIMIT 1) as last_action,
               (SELECT timestamp FROM attendance_logs WHERE user_id = u.id AND spoof_blocked = 0 ORDER BY timestamp DESC LIMIT 1) as last_timestamp
        FROM users u ORDER BY u.name ASC
    ''')
    res = [dict(row) for row in c.fetchall()]
    conn.close()
    return res

@app.get("/dashboard/employee/{employee_id}/logs")
async def get_employee_logs(employee_id: str):
    conn = get_db_connection()
    c = conn.cursor()
    c.execute('''
        SELECT action, timestamp, liveness_passed, bluetooth_passed, spoof_blocked
        FROM attendance_logs WHERE user_id = ? ORDER BY timestamp DESC LIMIT 50
    ''', (employee_id,))
    res = [dict(row) for row in c.fetchall()]
    conn.close()
    return res

@app.delete("/admin/employee/{employee_db_id}")
async def delete_employee(employee_db_id: str):
    conn = get_db_connection()
    c = conn.cursor()
    try:
        # First check if the user exists
        c.execute('SELECT id, photo_path FROM users WHERE id = ?', (employee_db_id,))
        user = c.fetchone()
        
        if not user:
            return {"status": "ERROR", "reason": "Employee not found"}
            
        # Delete attendance logs
        c.execute('DELETE FROM attendance_logs WHERE user_id = ?', (employee_db_id,))
        
        # Delete user
        c.execute('DELETE FROM users WHERE id = ?', (employee_db_id,))
        
        conn.commit()
        return {"status": "OK", "message": "Employee and all records deleted successfully."}
    except Exception as e:
        conn.rollback()
        return {"status": "ERROR", "reason": str(e)}
    finally:
        conn.close()

# ── Reports ─────────────────────────────────────────────────────────────────

@app.get("/reports/attendance")
async def get_attendance_report(year: int = 2026, month: int = None):
    conn = get_db_connection()
    c = conn.cursor()
    
    if month:
        date_filter = f"{year}-{month:02d}"
        c.execute('''
            SELECT al.action, al.timestamp, al.liveness_passed, al.bluetooth_passed, al.spoof_blocked,
                   u.name, u.employee_id, u.department
            FROM attendance_logs al
            JOIN users u ON al.user_id = u.id
            WHERE substr(al.timestamp, 1, 7) = ?
            ORDER BY al.timestamp DESC
        ''', (date_filter,))
    else:
        date_filter = str(year)
        c.execute('''
            SELECT al.action, al.timestamp, al.liveness_passed, al.bluetooth_passed, al.spoof_blocked,
                   u.name, u.employee_id, u.department
            FROM attendance_logs al
            JOIN users u ON al.user_id = u.id
            WHERE substr(al.timestamp, 1, 4) = ?
            ORDER BY al.timestamp DESC
        ''', (date_filter,))
    
    records = [dict(row) for row in c.fetchall()]
    conn.close()
    
    return {
        "year": year,
        "month": month,
        "total_records": len(records),
        "records": records,
    }

# ── Admin Auth ──────────────────────────────────────────────────────────────

class AdminLoginRequest(BaseModel):
    username: str
    password: str

@app.post("/admin/login")
async def admin_login(req: AdminLoginRequest):
    # Check hardcoded default admin first
    if req.username == "admin" and req.password == "admin123":
        return {"status": "OK", "token": f"admin-{uuid.uuid4().hex[:16]}", "username": "Admin", "role": "admin"}
    # Check dynamic admins table
    conn = get_db_connection()
    c = conn.cursor()
    c.execute('''CREATE TABLE IF NOT EXISTS admins (
        id TEXT PRIMARY KEY,
        username TEXT UNIQUE NOT NULL,
        password TEXT NOT NULL,
        created_at TEXT
    )''')
    c.execute('SELECT username, password FROM admins WHERE username = ?', (req.username,))
    admin = c.fetchone()
    conn.close()
    if admin and admin["password"] == req.password:
        return {"status": "OK", "token": f"admin-{uuid.uuid4().hex[:16]}", "username": admin["username"], "role": "admin"}
    raise HTTPException(status_code=401, detail="Invalid credentials")

class UserLoginRequest(BaseModel):
    employee_id: str
    password: str

@app.post("/user/login")
async def user_login(req: UserLoginRequest):
    conn = get_db_connection()
    c = conn.cursor()
    c.execute('SELECT * FROM users WHERE employee_id = ?', (req.employee_id,))
    user = c.fetchone()
    conn.close()
    
    # Simple login check: if user exists, allow them in.
    if user:
        return {"status": "OK", "token": f"user-{uuid.uuid4().hex[:16]}", "employee_id": user["employee_id"], "name": user["name"], "role": "user"}
    raise HTTPException(status_code=401, detail="Employee not found")

class AdminCreateRequest(BaseModel):
    username: str
    password: str

@app.post("/admin/create")
async def admin_create(req: AdminCreateRequest):
    """Create a new admin account (stored in admins table)."""
    conn = get_db_connection()
    c = conn.cursor()
    # Create admins table if it doesn't exist
    c.execute('''CREATE TABLE IF NOT EXISTS admins (
        id TEXT PRIMARY KEY,
        username TEXT UNIQUE NOT NULL,
        password TEXT NOT NULL,
        created_at TEXT
    )''')
    # Check if username already exists
    c.execute('SELECT id FROM admins WHERE username = ?', (req.username,))
    if c.fetchone():
        conn.close()
        raise HTTPException(status_code=400, detail="Username already exists")
    admin_id = str(uuid.uuid4())
    c.execute('INSERT INTO admins (id, username, password, created_at) VALUES (?, ?, ?, ?)',
              (admin_id, req.username, req.password, datetime.now().isoformat()))
    conn.commit()
    conn.close()
    return {"status": "OK", "message": f"Admin '{req.username}' created successfully"}

@app.get("/admin/list")
async def admin_list():
    """List all admin accounts."""
    conn = get_db_connection()
    c = conn.cursor()
    c.execute('''CREATE TABLE IF NOT EXISTS admins (
        id TEXT PRIMARY KEY,
        username TEXT UNIQUE NOT NULL,
        password TEXT NOT NULL,
        created_at TEXT
    )''')
    c.execute('SELECT id, username, created_at FROM admins')
    admins = [dict(row) for row in c.fetchall()]
    conn.close()
    # Always include the default hardcoded admin
    return [{"id": "default", "username": "admin", "created_at": "built-in"}] + admins

@app.delete("/admin/employee/{employee_id}")
async def delete_employee(employee_id: str):
    conn = get_db_connection()
    c = conn.cursor()
    c.execute("DELETE FROM attendance_logs WHERE user_id = ?", (employee_id,))
    c.execute("DELETE FROM users WHERE id = ?", (employee_id,))
    conn.commit()
    conn.close()
    return {"status": "OK", "message": "Employee deleted"}

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)

