import asyncio
from config import settings

try:
    from bleak import BleakScanner
    BLEAK_AVAILABLE = True
except ImportError:
    BLEAK_AVAILABLE = False


async def check_bluetooth_proximity(target_mac: str) -> bool:
    """
    Check if a target Bluetooth device (by MAC address) is in proximity.
    Returns True if the device is found within RSSI threshold.
    Gracefully skips if BLE is disabled or bleak is not available.
    """
    if not settings.ble_enabled or not BLEAK_AVAILABLE:
        return True  # Graceful fallback — skip BLE check

    if not target_mac or target_mac.strip() == "":
        return True  # No MAC/Name registered, skip BLE

    try:
        devices = await asyncio.wait_for(
            BleakScanner.discover(timeout=settings.ble_scan_timeout),
            timeout=settings.ble_scan_timeout + 2.0,
        )
        for device in devices:
            is_mac_match = device.address and device.address.upper() == target_mac.upper()
            is_name_match = device.name and device.name.lower() == target_mac.lower()
            
            if is_mac_match or is_name_match:
                rssi = getattr(device, "rssi", None)
                if rssi is None or rssi >= settings.ble_rssi_threshold:
                    return True
        return False
    except asyncio.TimeoutError:
        print("[BluetoothService] BLE scan timed out")
        return False
    except Exception as e:
        print(f"[BluetoothService] BLE error: {e}")
        return True  # Don't block attendance on BLE errors
