import asyncio
from fastapi import APIRouter, UploadFile, File
from services.face_service import get_embedding
from services.liveness_service import check_liveness
from services.bluetooth_service import check_bluetooth_proximity
from db import get_db_connection
from config import settings
import numpy as np

router = APIRouter(tags=["Authentication"])


def _log_spoof_attempt(cur, conn, user_id=None):
    """Logs a blocked spoof attempt for the Dashboard KPI card."""
    cur.execute(
        """INSERT INTO attendance_logs
           (user_id, action, liveness_passed, bluetooth_passed, spoof_blocked)
           VALUES (%s, 'IN', FALSE, FALSE, TRUE)""",
        (user_id,),
    )
    conn.commit()


@router.post("/authenticate")
async def authenticate(frame: UploadFile = File(...)):
    """
    Multi-factor authentication endpoint.
    1. Extract face embedding from uploaded frame
    2. Query pgvector for closest match
    3. Run liveness + BLE checks in parallel
    4. Toggle IN/OUT action and log
    """
    image_bytes = await frame.read()

    # Step 1: Get face embedding
    embedding = get_embedding(image_bytes)
    if embedding is None:
        return {"status": "ERROR", "reason": "No face detected"}

    # Step 2: Query DB for closest match using pgvector cosine distance
    conn = get_db_connection()
    cur = conn.cursor()
    try:
        cur.execute(
            """SELECT id, name, bluetooth_mac, face_embedding <-> %s::vector AS distance
               FROM users ORDER BY distance ASC LIMIT 1""",
            (embedding.tolist(),),
        )
        match = cur.fetchone()

        if not match or match["distance"] > settings.face_distance_threshold:
            _log_spoof_attempt(cur, conn)
            return {"status": "ERROR", "reason": "Face not recognized"}

        user_id = match["id"]
        name = match["name"]
        bluetooth_mac = match["bluetooth_mac"]

        # Step 3: Run liveness check and BLE scan IN PARALLEL
        liveness_result, ble_result = await asyncio.gather(
            asyncio.to_thread(check_liveness, image_bytes),
            check_bluetooth_proximity(bluetooth_mac),
        )

        if not liveness_result:
            _log_spoof_attempt(cur, conn, user_id=user_id)
            return {"status": "SPOOF", "reason": "Liveness check failed"}

        if not ble_result:
            return {"status": "ERROR", "reason": "Bluetooth proximity check failed"}

        # Step 4: IN/OUT toggle logic with NULL guard
        cur.execute(
            """SELECT action FROM attendance_logs
               WHERE user_id = %s AND spoof_blocked = FALSE
               ORDER BY timestamp DESC LIMIT 1""",
            (str(user_id),),
        )
        last_log = cur.fetchone()
        new_action = "OUT" if last_log and last_log["action"] == "IN" else "IN"

        cur.execute(
            """INSERT INTO attendance_logs (user_id, action, liveness_passed, bluetooth_passed)
               VALUES (%s, %s, %s, %s)""",
            (str(user_id), new_action, liveness_result, ble_result),
        )
        conn.commit()

        return {"status": new_action, "name": name}

    except Exception as e:
        conn.rollback()
        print(f"[Auth] Error: {e}")
        return {"status": "ERROR", "reason": str(e)}
    finally:
        cur.close()
        conn.close()
