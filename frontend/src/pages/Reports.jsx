import React, { useState, useEffect, useCallback } from 'react'
import axios from 'axios'
import { FileText, Download, Calendar, ChevronLeft, ChevronRight, FileSpreadsheet, File, Filter, RefreshCw, AlertCircle } from 'lucide-react'

const MONTH_NAMES = ['', 'January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

function Reports() {
  const now = new Date()
  const [viewMode, setViewMode] = useState('month') // 'month' or 'year'
  const [selectedYear, setSelectedYear] = useState(now.getFullYear())
  const [selectedMonth, setSelectedMonth] = useState(now.getMonth() + 1)
  const [reportData, setReportData] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)

  const fetchReport = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const params = { year: selectedYear }
      if (viewMode === 'month') params.month = selectedMonth
      const res = await axios.get('/reports/attendance', { params, timeout: 10000 })
      setReportData(res.data)
    } catch (err) {
      setError('Failed to load report. Is the backend running?')
      setReportData(null)
    } finally {
      setLoading(false)
    }
  }, [selectedYear, selectedMonth, viewMode])

  useEffect(() => { fetchReport() }, [fetchReport])

  const navigatePrev = () => {
    if (viewMode === 'month') {
      if (selectedMonth === 1) { setSelectedMonth(12); setSelectedYear(y => y - 1) }
      else setSelectedMonth(m => m - 1)
    } else {
      setSelectedYear(y => y - 1)
    }
  }

  const navigateNext = () => {
    if (viewMode === 'month') {
      if (selectedMonth === 12) { setSelectedMonth(1); setSelectedYear(y => y + 1) }
      else setSelectedMonth(m => m + 1)
    } else {
      setSelectedYear(y => y + 1)
    }
  }

  // ── Export Functions ──

  const exportPDF = () => {
    if (!reportData?.records?.length) return
    const period = viewMode === 'month' ? `${MONTH_NAMES[selectedMonth]} ${selectedYear}` : `Year ${selectedYear}`
    // Use browser print to generate PDF
    const printWindow = window.open('', '_blank')
    let html = `<!DOCTYPE html><html><head><meta charset="UTF-8"><title>Attendance Report - ${period}</title>
    <style>body{font-family:Arial,sans-serif;padding:30px;color:#333}h1{color:#1a1a2e;border-bottom:3px solid #6366f1;padding-bottom:10px}
    table{width:100%;border-collapse:collapse;margin-top:20px;font-size:12px}
    th{background:#1a1a2e;color:white;padding:10px 8px;text-align:left}
    td{padding:8px;border-bottom:1px solid #ddd}tr:nth-child(even){background:#f8f8f8}
    .spoof{color:red;font-weight:bold}.in{color:green;font-weight:bold}.out{color:orange;font-weight:bold}
    .stats{display:flex;gap:20px;margin:15px 0}.stat{background:#f0f0f0;padding:12px 20px;border-radius:8px}
    .stat-val{font-size:24px;font-weight:bold;color:#6366f1}.stat-label{font-size:11px;color:#666;margin-top:2px}
    @media print{body{padding:15px}}</style></head><body>`
    html += `<h1>orevo.io</h1><h2>Attendance Report - ${period}</h2>`
    html += `<div class="stats"><div class="stat"><div class="stat-val">${reportData.total_records}</div><div class="stat-label">Total Records</div></div>`
    const spoofs = reportData.records.filter(r => r.spoof_blocked).length
    const checkIns = reportData.records.filter(r => r.action === 'IN' && !r.spoof_blocked).length
    html += `<div class="stat"><div class="stat-val">${checkIns}</div><div class="stat-label">Check-Ins</div></div>`
    html += `<div class="stat"><div class="stat-val">${spoofs}</div><div class="stat-label">Spoof Attempts</div></div></div>`
    html += `<p style="font-size:12px;color:#999">Generated: ${new Date().toLocaleString()}</p>`
    html += '<table><tr><th>Name</th><th>Employee ID</th><th>Dept</th><th>Action</th><th>Date & Time</th><th>Liveness</th><th>BLE</th><th>Spoof</th></tr>'
    reportData.records.forEach(r => {
      const cls = r.spoof_blocked ? 'spoof' : r.action === 'IN' ? 'in' : 'out'
      html += `<tr><td>${r.name}</td><td>${r.employee_id}</td><td>${r.department || '-'}</td><td class="${cls}">${r.spoof_blocked ? 'SPOOF' : r.action}</td><td>${r.timestamp ? new Date(r.timestamp).toLocaleString() : '-'}</td><td>${r.liveness_passed ? 'Pass' : 'Fail'}</td><td>${r.bluetooth_passed ? 'Pass' : 'Fail'}</td><td class="${r.spoof_blocked ? 'spoof' : ''}">${r.spoof_blocked ? 'BLOCKED' : 'Clean'}</td></tr>`
    })
    html += '</table></body></html>'
    printWindow.document.write(html)
    printWindow.document.close()
    setTimeout(() => { printWindow.print() }, 500)
  }

  const exportCSV = () => {
    if (!reportData || !reportData.records) return
    const headers = ['Employee Name', 'Employee ID', 'Department', 'Action', 'Date & Time', 'Status']
    const rows = reportData.records.map(r => [
      `"${r.name}"`,
      `"${r.employee_id}"`,
      `"${r.department || ''}"`,
      r.action,
      `"${formatTime(r.timestamp)}"`,
      r.spoof_blocked ? 'SPOOF BLOCKED' : 'VALID'
    ])
    const csvContent = "data:text/csv;charset=utf-8," + [headers.join(','), ...rows.map(e => e.join(','))].join("\n")
    const encodedUri = encodeURI(csvContent)
    const link = document.createElement("a")
    link.setAttribute("href", encodedUri)
    link.setAttribute("download", `orevo_attendance_report_${viewMode === 'month' ? `${selectedYear}_${selectedMonth}` : selectedYear}.csv`)
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
  }

  const formatTime = (ts) => {
    if (!ts) return '-'
    try { return new Date(ts).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: true }) }
    catch { return '-' }
  }

  return (
    <div className="page">
      <div className="page-content">
        <div className="page-header" style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', flexWrap: 'wrap', gap: 16 }}>
          <div>
            <h1 className="page-title">Attendance Reports</h1>
            <p className="page-subtitle">View, filter, and download attendance records</p>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button className="btn btn-outline" onClick={exportCSV} disabled={!reportData?.records?.length} title="Download CSV Sheet">
              <Download size={16} /> CSV
            </button>
            <button className="btn btn-primary" onClick={exportPDF} disabled={!reportData?.records?.length} title="Download PDF">
              <FileText size={16} /> PDF
            </button>
          </div>
        </div>

        {/* Controls */}
        <div className="card" style={{ padding: 16, marginBottom: 24, display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', gap: 4 }}>
            <button className={`btn ${viewMode === 'month' ? 'btn-primary' : 'btn-outline'}`}
              onClick={() => setViewMode('month')} style={{ padding: '8px 16px', fontSize: 13 }}>
              <Calendar size={14} /> Month
            </button>
            <button className={`btn ${viewMode === 'year' ? 'btn-primary' : 'btn-outline'}`}
              onClick={() => setViewMode('year')} style={{ padding: '8px 16px', fontSize: 13 }}>
              <Filter size={14} /> Year
            </button>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <button className="btn btn-outline" onClick={navigatePrev} style={{ padding: '8px 10px' }}>
              <ChevronLeft size={16} />
            </button>
            <span style={{ fontSize: 15, fontWeight: 700, minWidth: 160, textAlign: 'center' }}>
              {viewMode === 'month' ? `${MONTH_NAMES[selectedMonth]} ${selectedYear}` : `Year ${selectedYear}`}
            </span>
            <button className="btn btn-outline" onClick={navigateNext} style={{ padding: '8px 10px' }}>
              <ChevronRight size={16} />
            </button>
          </div>

          <button className="btn btn-outline" onClick={fetchReport} style={{ marginLeft: 'auto', padding: '8px 14px' }}>
            <RefreshCw size={14} /> Refresh
          </button>
        </div>

        {error && (
          <div className="alert alert-error" style={{ marginBottom: 20 }}>
            <AlertCircle size={16} /> {error}
          </div>
        )}

        {/* Summary cards */}
        {reportData && (
          <div className="kpi-grid" style={{ marginBottom: 24 }}>
            <div className="kpi-card primary">
              <div className="kpi-value">{reportData.total_records}</div>
              <div className="kpi-label">Total Records</div>
            </div>
            <div className="kpi-card success">
              <div className="kpi-value">{reportData.records?.filter(r => r.action === 'IN' && !r.spoof_blocked).length || 0}</div>
              <div className="kpi-label">Check-Ins</div>
            </div>
            <div className="kpi-card warning">
              <div className="kpi-value">{reportData.records?.filter(r => r.action === 'OUT' && !r.spoof_blocked).length || 0}</div>
              <div className="kpi-label">Check-Outs</div>
            </div>
            <div className="kpi-card danger">
              <div className="kpi-value">{reportData.records?.filter(r => r.spoof_blocked).length || 0}</div>
              <div className="kpi-label">Spoof Blocked</div>
            </div>
          </div>
        )}

        {/* Data Table */}
        <div className="table-container">
          <div className="table-header">
            <span className="table-title">
              {viewMode === 'month' ? `${MONTH_NAMES[selectedMonth]} ${selectedYear}` : `Year ${selectedYear}`} — Attendance Log
            </span>
            <span style={{ fontSize: 13, color: 'var(--text-muted)' }}>
              {reportData?.total_records || 0} records
            </span>
          </div>
          {loading ? (
            <div style={{ padding: 48, textAlign: 'center' }}>
              <div className="spinner" style={{ margin: '0 auto 12px', width: 28, height: 28 }} />
              <p style={{ color: 'var(--text-muted)' }}>Loading report...</p>
            </div>
          ) : !reportData?.records?.length ? (
            <div style={{ padding: 48, textAlign: 'center', color: 'var(--text-muted)' }}>
              <FileText size={48} style={{ opacity: 0.3, marginBottom: 16 }} />
              <p style={{ fontSize: 15, fontWeight: 500 }}>No attendance records found</p>
              <p style={{ fontSize: 13, marginTop: 4 }}>Records will appear after employees check in via the Kiosk.</p>
            </div>
          ) : (
            <table className="table">
              <thead>
                <tr>
                  <th>Employee</th>
                  <th>ID</th>
                  <th>Department</th>
                  <th>Action</th>
                  <th>Date & Time</th>
                  <th>Liveness</th>
                  <th>Bluetooth</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {reportData.records.map((r, i) => (
                  <tr key={i}>
                    <td style={{ fontWeight: 500 }}>{r.name}</td>
                    <td style={{ fontFamily: 'monospace', fontSize: 13, color: 'var(--text-secondary)' }}>{r.employee_id}</td>
                    <td style={{ color: 'var(--text-secondary)' }}>{r.department || '-'}</td>
                    <td>
                      {r.spoof_blocked ? (
                        <span className="badge badge-absent" style={{ background: 'rgba(239,68,68,0.15)', color: 'var(--accent-danger)' }}>SPOOF</span>
                      ) : r.action === 'IN' ? (
                        <span className="badge badge-in"><span className="badge-dot" /> IN</span>
                      ) : (
                        <span className="badge badge-out"><span className="badge-dot" /> OUT</span>
                      )}
                    </td>
                    <td style={{ fontSize: 13, color: 'var(--text-muted)' }}>{formatTime(r.timestamp)}</td>
                    <td style={{ fontSize: 13, color: r.liveness_passed ? 'var(--accent-success)' : 'var(--accent-danger)' }}>
                      {r.liveness_passed ? 'Pass' : 'Fail'}
                    </td>
                    <td style={{ fontSize: 13, color: r.bluetooth_passed ? 'var(--accent-success)' : 'var(--accent-danger)' }}>
                      {r.bluetooth_passed ? 'Pass' : 'Fail'}
                    </td>
                    <td>
                      {r.spoof_blocked ? (
                        <span style={{ color: 'var(--accent-danger)', fontWeight: 600, fontSize: 12 }}>BLOCKED</span>
                      ) : (
                        <span style={{ color: 'var(--accent-success)', fontSize: 12 }}>Clean</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  )
}

export default Reports
