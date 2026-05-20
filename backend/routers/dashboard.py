from fastapi import APIRouter
from db import get_db_connection
from datetime import date

router = APIRouter(prefix="/dashboard", tags=["Dashboard"])


@router.get("/stats")
async def get_stats():
    """
    Returns KPI data for the dashboard:
    - Total employees
    - Present today (clocked IN)
    - Absent today
    - Spoof attempts blocked (all time)
    """
    conn = get_db_connection()
    cur = conn.cursor()
    try:
        # Total employees
        cur.execute("SELECT COUNT(*) AS total FROM users")
        total = cur.fetchone()["total"]

        # Present today (users who have an IN log today)
        today = date.today()
        cur.execute(
            """SELECT COUNT(DISTINCT user_id) AS present
               FROM attendance_logs
               WHERE action = 'IN'
               AND spoof_blocked = FALSE
               AND timestamp::date = %s""",
            (today,),
        )
        present = cur.fetchone()["present"]

        # Absent = total - present
        absent = total - present

        # Spoof attempts blocked (all time)
        cur.execute(
            "SELECT COUNT(*) AS spoofs FROM attendance_logs WHERE spoof_blocked = TRUE"
        )
        spoofs = cur.fetchone()["spoofs"]

        return {
            "total_employees": total,
            "present_today": present,
            "absent_today": absent,
            "spoof_attempts": spoofs,
        }
    finally:
        cur.close()
        conn.close()


@router.get("/employees")
async def get_employees():
    """
    Returns list of all employees with their latest attendance status.
    """
    conn = get_db_connection()
    cur = conn.cursor()
    try:
        cur.execute(
            """SELECT
                u.id,
                u.name,
                u.employee_id,
                u.department,
                u.photo_path,
                u.bluetooth_mac,
                u.created_at,
                al.action AS last_action,
                al.timestamp AS last_timestamp
            FROM users u
            LEFT JOIN LATERAL (
                SELECT action, timestamp
                FROM attendance_logs
                WHERE user_id = u.id AND spoof_blocked = FALSE
                ORDER BY timestamp DESC
                LIMIT 1
            ) al ON TRUE
            ORDER BY u.name ASC"""
        )
        employees = cur.fetchall()

        result = []
        for emp in employees:
            result.append(
                {
                    "id": str(emp["id"]),
                    "name": emp["name"],
                    "employee_id": emp["employee_id"],
                    "department": emp["department"],
                    "photo_path": emp["photo_path"],
                    "bluetooth_mac": emp["bluetooth_mac"],
                    "created_at": emp["created_at"].isoformat() if emp["created_at"] else None,
                    "last_action": emp["last_action"],
                    "last_timestamp": emp["last_timestamp"].isoformat() if emp["last_timestamp"] else None,
                }
            )
        return result
    finally:
        cur.close()
        conn.close()


@router.get("/employee/{employee_id}/logs")
async def get_employee_logs(employee_id: str):
    """
    Returns full attendance log history for a specific employee.
    """
    conn = get_db_connection()
    cur = conn.cursor()
    try:
        cur.execute(
            """SELECT
                al.action,
                al.timestamp,
                al.liveness_passed,
                al.bluetooth_passed,
                al.spoof_blocked
            FROM attendance_logs al
            WHERE al.user_id = %s
            ORDER BY al.timestamp DESC
            LIMIT 50""",
            (employee_id,),
        )
        logs = cur.fetchall()

        result = []
        for log in logs:
            result.append(
                {
                    "action": log["action"],
                    "timestamp": log["timestamp"].isoformat() if log["timestamp"] else None,
                    "liveness_passed": log["liveness_passed"],
                    "bluetooth_passed": log["bluetooth_passed"],
                    "spoof_blocked": log["spoof_blocked"],
                }
            )
        return result
    finally:
        cur.close()
        conn.close()
