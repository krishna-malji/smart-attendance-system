import os
import uuid
import aiofiles
from fastapi import APIRouter, UploadFile, File, Form
from services.face_service import get_embedding
from db import get_db_connection
from config import settings

router = APIRouter(tags=["Registration"])


@router.post("/register")
async def register(
    frame: UploadFile = File(...),
    name: str = Form(...),
    employee_id: str = Form(...),
    department: str = Form(...),
    bluetooth_mac: str = Form(""),
):
    """
    Register a new employee:
    1. Extract face embedding from uploaded photo
    2. Save photo to disk for dashboard display
    3. Insert user record with embedding into pgvector
    """
    image_bytes = await frame.read()

    # Extract face embedding
    embedding = get_embedding(image_bytes)
    if embedding is None:
        return {"status": "ERROR", "reason": "No face detected in capture. Please try again."}

    # Save photo to disk
    os.makedirs(settings.photo_storage_path, exist_ok=True)
    photo_filename = f"{uuid.uuid4()}.jpg"
    photo_full_path = os.path.join(settings.photo_storage_path, photo_filename)
    async with aiofiles.open(photo_full_path, "wb") as f:
        await f.write(image_bytes)

    # Insert into database
    conn = get_db_connection()
    cur = conn.cursor()
    try:
        cur.execute(
            """INSERT INTO users (name, employee_id, department, face_embedding, bluetooth_mac, photo_path)
               VALUES (%s, %s, %s, %s::vector, %s, %s)""",
            (
                name,
                employee_id,
                department,
                embedding.tolist(),
                bluetooth_mac if bluetooth_mac else None,
                f"/photos/{photo_filename}",
            ),
        )
        conn.commit()
        return {"status": "OK", "message": f"{name} registered successfully."}
    except Exception as e:
        conn.rollback()
        error_msg = str(e)
        if "unique" in error_msg.lower():
            return {"status": "ERROR", "reason": f"Employee ID '{employee_id}' already exists."}
        return {"status": "ERROR", "reason": error_msg}
    finally:
        cur.close()
        conn.close()
