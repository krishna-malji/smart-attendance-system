from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    db_user: str = "admin"
    db_password: str = "rootpassword"
    db_name: str = "smart_attendance"
    db_host: str = "localhost"
    db_port: int = 5432
    face_distance_threshold: float = 0.6
    ble_rssi_threshold: float = -75.0
    ble_scan_timeout: float = 5.0
    ble_enabled: bool = False
    photo_storage_path: str = "./storage/photos"

    class Config:
        env_file = ".env"


settings = Settings()
