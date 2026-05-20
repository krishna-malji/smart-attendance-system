CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(255) NOT NULL,
    employee_id VARCHAR(100) UNIQUE NOT NULL,
    department VARCHAR(100),
    face_embedding VECTOR(512),
    bluetooth_mac VARCHAR(50),
    photo_path VARCHAR(500),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE attendance_logs (
    log_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES users(id),
    action VARCHAR(10) CHECK (action IN ('IN', 'OUT')),
    timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    liveness_passed BOOLEAN DEFAULT TRUE,
    bluetooth_passed BOOLEAN DEFAULT TRUE,
    spoof_blocked BOOLEAN DEFAULT FALSE
);
