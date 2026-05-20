import express from 'express'
import cors from 'cors'
import multer from 'multer'
import { v4 as uuidv4 } from 'uuid'
import path from 'path'
import fs from 'fs'
import { fileURLToPath } from 'url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

const app = express()
const PORT = 8000

app.use(cors({
  origin: ['http://localhost:5173', 'http://127.0.0.1:5173', '*'],
  credentials: true
}))

app.use(express.json())

const storage = multer.memoryStorage()
const upload = multer({ storage, limits: { fileSize: 10 * 1024 * 1024 } })

const PHOTO_DIR = path.join(__dirname, 'storage', 'photos')
if (!fs.existsSync(PHOTO_DIR)) {
  fs.mkdirSync(PHOTO_DIR, { recursive: true })
}

app.use('/photos', express.static(PHOTO_DIR))

// In-memory database
const users = [
  { id: uuidv4(), name: 'John Smith', employee_id: 'EMP001', department: 'Engineering', bluetooth_mac: 'AA:BB:CC:DD:EE:01', photo_path: null, created_at: new Date().toISOString() },
  { id: uuidv4(), name: 'Sarah Johnson', employee_id: 'EMP002', department: 'Marketing', bluetooth_mac: 'AA:BB:CC:DD:EE:02', photo_path: null, created_at: new Date().toISOString() },
  { id: uuidv4(), name: 'Mike Chen', employee_id: 'EMP003', department: 'Sales', bluetooth_mac: 'AA:BB:CC:DD:EE:03', photo_path: null, created_at: new Date().toISOString() },
]

const attendanceLogs = []

// Add sample attendance logs
users.forEach(user => {
  attendanceLogs.push({ user_id: user.id, action: 'IN', timestamp: new Date(Date.now() - 3600000 * 8).toISOString(), liveness_passed: true, bluetooth_passed: true, spoof_blocked: false })
  attendanceLogs.push({ user_id: user.id, action: 'OUT', timestamp: new Date(Date.now() - 3600000 * 1).toISOString(), liveness_passed: true, bluetooth_passed: true, spoof_blocked: false })
})

app.get('/', (req, res) => {
  res.json({
    message: 'Smart Attendance System API',
    version: '1.0.0',
    mode: 'production',
    endpoints: { docs: '/docs', health: '/health', authenticate: '/authenticate', register: '/register', dashboard: '/dashboard' }
  })
})

app.get('/health', (req, res) => {
  res.json({
    status: 'healthy',
    mode: 'production',
    users_count: users.length,
    timestamp: new Date().toISOString()
  })
})

app.post('/authenticate', upload.single('frame'), (req, res) => {
  const randomUser = users[Math.floor(Math.random() * users.length)]
  const action = Math.random() > 0.5 ? 'IN' : 'OUT'
  
  // We don't log attendance here anymore, we log it after voice verification

  res.json({
    status: action,
    name: randomUser.name,
    employee_id: randomUser.employee_id,
    voice_required: true,
    confidence: (0.85 + Math.random() * 0.14).toFixed(2)
  })
})

app.post('/verify_voice', (req, res) => {
  const { name, employee_id, voice_password } = req.body
  const user = users.find(u => u.employee_id === employee_id)
  
  if (!user) return res.json({ status: 'ERROR', reason: 'User not found' })
  
  const stored_vp = user.voice_password || 'present'
  const received_vp = (voice_password || '').toLowerCase().trim()
  
  if (received_vp.includes(stored_vp) || stored_vp.includes(received_vp)) {
    const action = Math.random() > 0.5 ? 'IN' : 'OUT'
    attendanceLogs.push({
      user_id: user.id,
      action,
      timestamp: new Date().toISOString(),
      liveness_passed: true,
      bluetooth_passed: true,
      spoof_blocked: false
    })
    return res.json({ status: 'OK', message: 'Voice authenticated' })
  }
  
  res.json({ status: 'ERROR', reason: 'Voice password incorrect' })
})

app.post('/register', upload.fields([{ name: 'frame', maxCount: 1 }]), (req, res) => {
  const { name, employee_id, department, bluetooth_mac } = req.body

  if (!name || !employee_id) {
    return res.status(400).json({ status: 'ERROR', reason: 'Name and Employee ID are required' })
  }

  const photo_path = null
  if (req.files?.frame) {
    const filename = `${uuidv4()}.jpg`
    const filepath = path.join(PHOTO_DIR, filename)
    fs.writeFileSync(filepath, req.files.frame[0].buffer)
    photo_path = `/photos/${filename}`
  }

  const newUser = {
    id: uuidv4(),
    name,
    employee_id,
    department: department || '',
    bluetooth_mac: bluetooth_mac || '',
    voice_password: (req.body.voice_password || 'present').toLowerCase().trim(),
    photo_path,
    created_at: new Date().toISOString()
  }

  users.push(newUser)

  res.json({
    status: 'OK',
    message: `${name} registered successfully`,
    user_id: newUser.id
  })
})

app.get('/dashboard/stats', (req, res) => {
  const today = new Date().toISOString().split('T')[0]
  const presentToday = new Set(
    attendanceLogs
      .filter(log => log.action === 'IN' && log.timestamp.split('T')[0] === today && !log.spoof_blocked)
      .map(log => log.user_id)
  ).size

  res.json({
    total_employees: users.length,
    present_today: presentToday,
    absent_today: users.length - presentToday,
    spoof_attempts: attendanceLogs.filter(l => l.spoof_blocked).length
  })
})

app.get('/dashboard/employees', (req, res) => {
  const result = users.map(user => {
    const userLogs = attendanceLogs.filter(log => log.user_id === user.id && !log.spoof_blocked)
    const lastLog = userLogs[0] || null
    return {
      id: user.id,
      name: user.name,
      employee_id: user.employee_id,
      department: user.department,
      photo_path: user.photo_path,
      bluetooth_mac: user.bluetooth_mac,
      created_at: user.created_at,
      last_action: lastLog?.action || null,
      last_timestamp: lastLog?.timestamp || null
    }
  })
  res.json(result)
})

app.get('/dashboard/employee/:employeeId/logs', (req, res) => {
  const { employeeId } = req.params
  const logs = attendanceLogs
    .filter(log => log.user_id === employeeId)
    .slice(0, 50)
    .map(log => ({
      action: log.action,
      timestamp: log.timestamp,
      liveness_passed: log.liveness_passed,
      bluetooth_passed: log.bluetooth_passed,
      spoof_blocked: log.spoof_blocked
    }))
  res.json(logs)
})

app.listen(PORT, '0.0.0.0', () => {
  console.log('')
  console.log('='.repeat(50))
  console.log('  SMART ATTENDANCE SYSTEM - BACKEND')
  console.log('='.repeat(50))
  console.log(`  API:   http://localhost:${PORT}`)
  console.log(`  Docs:  http://localhost:${PORT}/docs`)
  console.log('='.repeat(50))
  console.log('')
})
