import React, { useState, useEffect, useCallback } from 'react'
import axios from 'axios'
import { Users, UserCheck, UserX, ShieldAlert, X, RefreshCw, AlertCircle, Wifi, WifiOff, Bluetooth, Trash2 } from 'lucide-react'

function Dashboard({ user }) {
  const [stats, setStats] = useState({ total_employees: 0, present_today: 0, absent_today: 0, spoof_attempts: 0 })
  const [employees, setEmployees] = useState([])
  const [selectedEmployee, setSelectedEmployee] = useState(null)
  const [employeeLogs, setEmployeeLogs] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [isConnected, setIsConnected] = useState(false)
  const [lastUpdated, setLastUpdated] = useState(null)

  const fetchData = useCallback(async () => {
    try {
      const [statsRes, empRes] = await Promise.all([
        axios.get('/dashboard/stats', { timeout: 5000 }),
        axios.get('/dashboard/employees', { timeout: 5000 }),
      ])
      
      let empData = empRes.data || [];
      if (user && user.role === 'user') {
        empData = empData.filter(emp => emp.employee_id === user.employee_id);
      }
      
      setStats(statsRes.data)
      setEmployees(empData)
      setError(null)
      setIsConnected(true)
      setLastUpdated(new Date())
      
      // If regular user, auto-open their profile
      if (user && user.role === 'user' && empData.length > 0 && !selectedEmployee) {
        openProfile(empData[0]);
      }
    } catch (err) {
      console.error('Dashboard fetch error:', err)
      setIsConnected(false)
      if (err.code === 'ECONNABORTED' || err.code === 'ERR_NETWORK') {
        setError('Cannot connect to backend server. Please ensure the server is running on port 8000.')
      } else {
        setError(err.message || 'Connection failed. Start the backend server with START.bat')
      }
    } finally {
      setLoading(false)
    }
  }, [user, selectedEmployee])

  useEffect(() => {
    fetchData()
    const interval = setInterval(fetchData, 5000)
    return () => clearInterval(interval)
  }, [fetchData])

  const openProfile = async (employee) => {
    setSelectedEmployee(employee)
    try {
      const res = await axios.get(`/dashboard/employee/${employee.id}/logs`, { timeout: 5000 })
      setEmployeeLogs(res.data || [])
    } catch {
      setEmployeeLogs([])
    }
  }

  const closeProfile = () => {
    setSelectedEmployee(null)
    setEmployeeLogs([])
  }

  const deleteEmployee = async (emp) => {
    if (!window.confirm(`Delete ${emp.name}? This will remove all their attendance records.`)) return
    try {
      await axios.delete(`/admin/employee/${emp.id}`, { timeout: 5000 })
      setSelectedEmployee(null)
      setEmployeeLogs([])
      fetchData()
    } catch (err) {
      alert('Failed to delete employee')
    }
  }

  const formatTime = (isoString) => {
    if (!isoString) return '—'
    try {
      const d = new Date(isoString)
      return d.toLocaleString('en-US', {
        month: 'short', day: 'numeric',
        hour: '2-digit', minute: '2-digit', hour12: true,
      })
    } catch {
      return '—'
    }
  }

  const formatFullTime = (isoString) => {
    if (!isoString) return '—'
    try {
      const d = new Date(isoString)
      return d.toLocaleString('en-US', {
        year: 'numeric', month: 'short', day: 'numeric',
        hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true,
      })
    } catch {
      return '—'
    }
  }

  if (loading) {
    return (
      <div className="page">
        <div className="page-content">
          <div className="kpi-grid">
            {[1, 2, 3, 4].map(i => (
              <div key={i} className="kpi-card">
                <div className="loading-skeleton" style={{ width: 44, height: 44, marginBottom: 16 }} />
                <div className="loading-skeleton" style={{ width: 80, height: 32, marginBottom: 8 }} />
                <div className="loading-skeleton" style={{ width: 120, height: 16 }} />
              </div>
            ))}
          </div>
          <div className="table-container">
            <div className="table-header">
              <div className="loading-skeleton" style={{ width: 150, height: 20 }} />
            </div>
            {[1, 2, 3, 4].map(i => (
              <div key={i} style={{ padding: '14px 24px', borderBottom: '1px solid var(--border-color)' }}>
                <div className="loading-skeleton" style={{ width: '100%', height: 20 }} />
              </div>
            ))}
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="page">
      <div className="page-content">
        <div className="page-header" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div>
            <h1 className="page-title">Admin Dashboard</h1>
            <p className="page-subtitle">
              Real-time attendance monitoring
              <span style={{ 
                marginLeft: 12, 
                fontSize: 12, 
                color: isConnected ? 'var(--accent-success)' : 'var(--accent-danger)',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4
              }}>
                {isConnected ? <Wifi size={12} /> : <WifiOff size={12} />}
                {isConnected ? 'Connected' : 'Disconnected'}
              </span>
              {lastUpdated && (
                <span style={{ marginLeft: 12, fontSize: 11, color: 'var(--text-muted)' }}>
                  Updated {lastUpdated.toLocaleTimeString()}
                </span>
              )}
            </p>
          </div>
          <button className="btn btn-outline" onClick={fetchData}>
            <RefreshCw size={16} /> Refresh
          </button>
        </div>

        {error && (
          <div className="alert alert-error" style={{ marginBottom: 24 }}>
            <AlertCircle size={18} />
            <div>
              <strong>Backend Not Connected</strong>
              <p style={{ margin: '4px 0 0', fontSize: 13 }}>{error}</p>
            </div>
          </div>
        )}

        <div className="kpi-grid">
          <div className="kpi-card primary">
            <div className="kpi-icon primary"><Users size={22} /></div>
            <div className="kpi-value">{stats.total_employees}</div>
            <div className="kpi-label">Total Employees</div>
          </div>
          <div className="kpi-card success">
            <div className="kpi-icon success"><UserCheck size={22} /></div>
            <div className="kpi-value">{stats.present_today}</div>
            <div className="kpi-label">Present Today</div>
          </div>
          <div className="kpi-card warning">
            <div className="kpi-icon warning"><UserX size={22} /></div>
            <div className="kpi-value">{stats.absent_today}</div>
            <div className="kpi-label">Absent Today</div>
          </div>
          <div className="kpi-card danger">
            <div className="kpi-icon danger"><ShieldAlert size={22} /></div>
            <div className="kpi-value">{stats.spoof_attempts}</div>
            <div className="kpi-label">Spoof Attempts Blocked</div>
          </div>
        </div>

        <div className="table-container">
          <div className="table-header">
            <span className="table-title">Employee Roster</span>
            <span style={{ fontSize: 13, color: 'var(--text-muted)' }}>
              {employees.length} employee{employees.length !== 1 ? 's' : ''} registered
            </span>
          </div>
          {employees.length === 0 ? (
            <div style={{ padding: 48, textAlign: 'center', color: 'var(--text-muted)' }}>
              <Users size={48} style={{ opacity: 0.3, marginBottom: 16 }} />
              <p style={{ fontSize: 15, fontWeight: 500 }}>No employees registered yet</p>
              <p style={{ fontSize: 13, marginTop: 4 }}>Go to the <strong>Register</strong> page to add employees with face capture.</p>
            </div>
          ) : (
            <table className="table">
              <thead>
                <tr>
                  <th>Employee</th>
                  <th>Employee ID</th>
                  <th>Department</th>
                  <th>Bluetooth</th>
                  <th>Status</th>
                  <th>Last Activity</th>
                </tr>
              </thead>
              <tbody>
                {employees.map(emp => (
                  <tr key={emp.id} style={{ cursor: 'pointer' }} onClick={() => openProfile(emp)}>
                    <td>
                      <div className="table-employee">
                        {emp.photo_path ? (
                          <img
                            src={emp.photo_path}
                            alt={emp.name}
                            className="table-avatar"
                            onError={(e) => { e.target.style.display = 'none'; e.target.nextSibling.style.display = 'flex' }}
                          />
                        ) : null}
                        <div
                          className="table-avatar-placeholder"
                          style={emp.photo_path ? { display: 'none' } : {}}
                        >
                          {emp.name?.charAt(0)?.toUpperCase() || '?'}
                        </div>
                        <span style={{ fontWeight: 500 }}>{emp.name}</span>
                      </div>
                    </td>
                    <td style={{ color: 'var(--text-secondary)', fontFamily: 'monospace', fontSize: 13 }}>{emp.employee_id}</td>
                    <td style={{ color: 'var(--text-secondary)' }}>{emp.department || '—'}</td>
                    <td>
                      {emp.bluetooth_mac ? (
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 12, color: 'var(--accent-info)', fontFamily: 'monospace' }}>
                          <Bluetooth size={12} />
                          {emp.bluetooth_mac}
                        </span>
                      ) : (
                        <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>—</span>
                      )}
                    </td>
                    <td>
                      {emp.last_action === 'IN' ? (
                        <span className="badge badge-in"><span className="badge-dot" /> Present</span>
                      ) : emp.last_action === 'OUT' ? (
                        <span className="badge badge-out"><span className="badge-dot" /> Left</span>
                      ) : (
                        <span className="badge badge-absent"><span className="badge-dot" /> No Record</span>
                      )}
                    </td>
                    <td style={{ color: 'var(--text-muted)', fontSize: 13 }}>
                      {formatTime(emp.last_timestamp)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {selectedEmployee && (
        <>
          <div className="panel-overlay" onClick={closeProfile} />
          <div className="panel">
            <div className="panel-header">
              <span style={{ fontWeight: 700, fontSize: 16 }}>Employee Profile</span>
              <button className="panel-close" onClick={closeProfile}><X size={18} /></button>
            </div>
            <div className="panel-body">
              <div className="panel-profile">
                {selectedEmployee.photo_path ? (
                  <img
                    src={selectedEmployee.photo_path}
                    alt={selectedEmployee.name}
                    className="panel-avatar"
                    onError={(e) => { e.target.style.display = 'none'; e.target.nextSibling.style.display = 'flex' }}
                  />
                ) : null}
                <div
                  className="panel-avatar-placeholder"
                  style={selectedEmployee.photo_path ? { display: 'none' } : {}}
                >
                  {selectedEmployee.name?.charAt(0)?.toUpperCase() || '?'}
                </div>
                <div className="panel-name">{selectedEmployee.name}</div>
                {selectedEmployee.last_action === 'IN' ? (
                  <span className="badge badge-in"><span className="badge-dot" /> Currently Present</span>
                ) : selectedEmployee.last_action === 'OUT' ? (
                  <span className="badge badge-out"><span className="badge-dot" /> Left</span>
                ) : (
                  <span className="badge badge-absent"><span className="badge-dot" /> No Record</span>
                )}
              </div>

              <div className="panel-info">
                <div className="panel-info-row">
                  <span className="panel-info-label">Employee ID</span>
                  <span className="panel-info-value" style={{ fontFamily: 'monospace' }}>{selectedEmployee.employee_id}</span>
                </div>
                <div className="panel-info-row">
                  <span className="panel-info-label">Department</span>
                  <span className="panel-info-value">{selectedEmployee.department || '—'}</span>
                </div>
                <div className="panel-info-row">
                  <span className="panel-info-label" style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                    <Bluetooth size={13} /> Bluetooth MAC
                  </span>
                  <span className="panel-info-value" style={{ fontFamily: 'monospace', fontSize: 13, color: selectedEmployee.bluetooth_mac ? 'var(--accent-info)' : 'var(--text-muted)' }}>
                    {selectedEmployee.bluetooth_mac || 'Not registered'}
                  </span>
                </div>
                {selectedEmployee.created_at && (
                  <div className="panel-info-row">
                    <span className="panel-info-label">Registered</span>
                    <span className="panel-info-value" style={{ fontSize: 13 }}>
                      {formatFullTime(selectedEmployee.created_at)}
                    </span>
                  </div>
                )}
              </div>

              <div style={{ marginTop: 16, padding: '0 0 16px', borderBottom: '1px solid var(--border-color)' }}>
                <button
                  className="btn btn-outline"
                  style={{ width: '100%', color: '#ef4444', borderColor: '#ef4444' }}
                  onClick={() => deleteEmployee(selectedEmployee)}
                >
                  <Trash2 size={16} /> Delete Employee
                </button>
              </div>

              <div className="panel-logs">
                <div className="panel-logs-title">Recent Activity</div>
                {employeeLogs.length === 0 ? (
                  <p style={{ color: 'var(--text-muted)', fontSize: 13 }}>No attendance activity recorded yet.</p>
                ) : (
                  employeeLogs.map((log, i) => (
                    <div className="panel-log-item" key={i}>
                      <div className={`panel-log-dot ${log.action?.toLowerCase()}`} />
                      <span style={{ fontWeight: 500 }}>
                        {log.spoof_blocked ? '⚠️ Spoof Blocked' : log.action === 'IN' ? 'Checked In' : 'Checked Out'}
                      </span>
                      <span style={{ marginLeft: 'auto', color: 'var(--text-muted)', fontSize: 12 }}>
                        {formatFullTime(log.timestamp)}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  )
}

export default Dashboard
