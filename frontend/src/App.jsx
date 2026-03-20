import { useState, useEffect } from 'react'
import io from 'socket.io-client'
import Dashboard from './components/Dashboard'
import LiveTwinView from './components/LiveTwinView'

// ─── Environment-based backend URL ───────────────────────────
const BACKEND_URL = import.meta.env.VITE_BACKEND_URL || 'http://localhost:5000'

// Global socket — used ONLY for real-time (live) fan data
const socket = io(BACKEND_URL, {
    transports: ['websocket', 'polling'],
    autoConnect: true
})

function App() {
    // Navigation: 'live' = Real-Time Twin (default), 'scenario' = Scenario Lab
    const [currentView, setCurrentView] = useState('live')

    // Live fan data from ESP32 — GLOBAL (synced across all visitors)
    const [liveFanData, setLiveFanData] = useState(null)

    useEffect(() => {
        socket.on('connect', () => {
            console.log('Connected to WebSocket server')
        })

        socket.on('connect_error', (err) => {
            console.log('WebSocket connection error:', err.message)
        })

        // Global listener — every visitor receives the same live data
        socket.on('live_fan_data', (data) => {
            console.log('Received live fan data:', data)
            setLiveFanData(data)
        })

        return () => {
            socket.off('connect')
            socket.off('connect_error')
            socket.off('live_fan_data')
        }
    }, [])

    return (
        <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column' }}>
            {currentView === 'live' ? (
                <LiveTwinView
                    liveFanData={liveFanData}
                    onSwitchView={() => setCurrentView('scenario')}
                />
            ) : (
                <Dashboard
                    backendUrl={BACKEND_URL}
                    onSwitchView={() => setCurrentView('live')}
                />
            )}
        </div>
    )
}

export default App
