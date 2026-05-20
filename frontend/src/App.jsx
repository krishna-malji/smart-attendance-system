import React, { useState, useEffect } from 'react'
import { BrowserRouter as Router, Routes, Route, NavLink, Navigate, useLocation } from 'react-router-dom'
import { ScanFace, LayoutDashboard, UserPlus, FileText, ShieldCheck, LogOut } from 'lucide-react'
import Kiosk from './pages/Kiosk'
import Dashboard from './pages/Dashboard'
import Register from './pages/Register'
import Reports from './pages/Reports'
import AdminLogin from './pages/AdminLogin'
import SecurityInfo from './pages/SecurityInfo'
import Support from './pages/Support'

function NavBar({ admin, onLogout }) {
  const location = useLocation()
  
  // Don't show nav on login page to keep it clean, the login page has its own MiniNavbar
  if (location.pathname === '/admin') return null;

  return (
    <nav className="nav">
      <NavLink to="/" className="nav-logo" style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
        <img src="/logo.svg" alt="Orevo.io logo" style={{ width: '24px', height: '24px' }} />
        <span className="nav-logo-text" style={{ fontWeight: '700', letterSpacing: '0.5px' }}>Orevo.io</span>
      </NavLink>
      <div className="nav-links">
        <NavLink to="/" end className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
          <ScanFace size={18} /> Kiosk
        </NavLink>
        {admin && (
          <>
            <NavLink to="/dashboard" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
              <LayoutDashboard size={18} /> Dashboard
            </NavLink>
            {admin.role === 'admin' && (
              <>
                <NavLink to="/register" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
                  <UserPlus size={18} /> Register
                </NavLink>
                <NavLink to="/reports" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
                  <FileText size={18} /> Reports
                </NavLink>
              </>
            )}
            <div style={{ width: '1px', height: '20px', background: 'var(--border-color, #333)', margin: '0 8px' }}></div>
            <NavLink to="/security" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
              <ShieldCheck size={18} /> Security Info
            </NavLink>
            <NavLink to="/support" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
              <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"></circle><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"></path><line x1="12" y1="17" x2="12.01" y2="17"></line></svg> 
              Support
            </NavLink>
          </>
        )}
        {admin ? (
          <button onClick={onLogout} className="nav-link" style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'inherit', font: 'inherit', display: 'flex', alignItems: 'center', gap: 6, padding: '8px 14px' }}>
            <LogOut size={16} /> <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>{admin.username}</span>
          </button>
        ) : (
          <NavLink to="/admin" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
            <ShieldCheck size={18} /> Login
          </NavLink>
        )}
      </div>
    </nav>
  )
}

function ProtectedRoute({ admin, allowedRoles, children }) {
  if (!admin) return <Navigate to="/admin" replace />
  if (allowedRoles && !allowedRoles.includes(admin.role)) return <Navigate to="/dashboard" replace />
  return children
}

function App() {
  const [admin, setAdmin] = useState(() => {
    try {
      const saved = localStorage.getItem('orevo_admin')
      return saved ? JSON.parse(saved) : null
    } catch { return null }
  })

  const handleLogin = (adminData) => {
    setAdmin(adminData)
    localStorage.setItem('orevo_admin', JSON.stringify(adminData))
  }

  const handleLogout = () => {
    setAdmin(null)
    localStorage.removeItem('orevo_admin')
  }

  return (
    <Router>
      <div className="app-container">
        <NavBar admin={admin} onLogout={handleLogout} />

        <audio id="audio-in" src="/sounds/welcome.mp3" preload="auto" />
        <audio id="audio-out" src="/sounds/goodbye.mp3" preload="auto" />
        <audio id="audio-error" src="/sounds/error.mp3" preload="auto" />

        <Routes>
          <Route path="/" element={<Kiosk />} />
          <Route path="/admin" element={
            admin ? <Navigate to="/dashboard" replace /> : <AdminLogin onLogin={handleLogin} />
          } />
          <Route path="/dashboard" element={
            <ProtectedRoute admin={admin} allowedRoles={['admin', 'user']}><Dashboard user={admin} /></ProtectedRoute>
          } />
          <Route path="/register" element={
            <ProtectedRoute admin={admin} allowedRoles={['admin']}><Register /></ProtectedRoute>
          } />
          <Route path="/reports" element={
            <ProtectedRoute admin={admin} allowedRoles={['admin']}><Reports /></ProtectedRoute>
          } />
          <Route path="/security" element={<SecurityInfo />} />
          <Route path="/support" element={<Support />} />
        </Routes>
      </div>
    </Router>
  )
}

export default App
