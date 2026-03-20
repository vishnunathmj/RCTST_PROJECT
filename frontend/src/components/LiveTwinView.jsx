import { Suspense } from 'react'
import { Canvas } from '@react-three/fiber'
import { OrbitControls, Environment, ContactShadows } from '@react-three/drei'
import FanModel from './FanModel'

// ─── Loading Fallback for 3D Scene ───────────────────────────
function SceneLoader() {
    return (
        <mesh>
            <sphereGeometry args={[0.5, 16, 16]} />
            <meshStandardMaterial color="#22c55e" wireframe />
        </mesh>
    )
}

export default function LiveTwinView({ liveFanData, onSwitchView }) {
    const isActive = liveFanData && liveFanData.status === 'ACTIVE'
    const rpm = liveFanData ? liveFanData.rpm : 0
    const temp = liveFanData ? liveFanData.temp : 0
    const status = liveFanData ? liveFanData.status : 'OFFLINE'
    const lastUpdated = liveFanData && liveFanData.last_updated
        ? new Date(liveFanData.last_updated).toLocaleTimeString()
        : 'Waiting for data...'

    // Fan color based on status
    const fanColor = isActive ? '#22c55e' : '#64748b'

    return (
        <div style={{ display: 'flex', width: '100%', height: '100%' }}>

            {/* ========== Live Status Side Panel ========== */}
            <div className="glass-panel" style={{
                width: '340px', padding: '1.5rem',
                display: 'flex', flexDirection: 'column', zIndex: 10,
                overflow: 'hidden'
            }}>
                {/* Header */}
                <div style={{ marginBottom: '1.5rem' }}>
                    <h2 style={{
                        margin: '0 0 0.25rem 0',
                        background: 'linear-gradient(to right, #22c55e, #3b82f6)',
                        WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent',
                        fontSize: '1.4rem'
                    }}>
                        🔴 REAL-TIME TWIN
                    </h2>
                    <p style={{ margin: 0, color: '#64748b', fontSize: '0.75rem' }}>
                        Live hardware data from ESP32
                    </p>
                </div>

                {/* ---- Scrollable content ---- */}
                <div style={{ flex: 1, overflowY: 'auto', paddingRight: '4px' }}>

                    {/* Connection Status Card */}
                    <div className="live-status-card">
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '1rem' }}>
                            <div style={{
                                width: '12px', height: '12px', borderRadius: '50%',
                                background: isActive ? '#22c55e' : '#ef4444',
                                boxShadow: isActive ? '0 0 12px #22c55e' : '0 0 12px #ef4444',
                                animation: 'pulse 1.5s infinite'
                            }} />
                            <span style={{
                                fontSize: '0.9rem', fontWeight: 700,
                                color: isActive ? '#22c55e' : '#ef4444',
                                textTransform: 'uppercase', letterSpacing: '0.1em'
                            }}>
                                {isActive ? 'CONNECTED' : 'DISCONNECTED'}
                            </span>
                        </div>

                        <div className="status-item">
                            <span style={{ color: '#94a3b8' }}>Device</span>
                            <span className="status-value">ESP32</span>
                        </div>
                        <div className="status-item">
                            <span style={{ color: '#94a3b8' }}>Status</span>
                            <span className="status-value" style={{ color: isActive ? '#22c55e' : '#64748b' }}>
                                {status}
                            </span>
                        </div>
                        <div className="status-item">
                            <span style={{ color: '#94a3b8' }}>Last Update</span>
                            <span className="status-value" style={{ fontSize: '0.75rem' }}>
                                {lastUpdated}
                            </span>
                        </div>
                    </div>

                    {/* RPM Gauge */}
                    <div className="live-metric-card">
                        <div className="live-metric-header">
                            <span className="live-metric-icon">⚡</span>
                            <span className="control-label" style={{ margin: 0 }}>FAN SPEED</span>
                        </div>
                        <div className="live-metric-value">
                            <span style={{
                                fontSize: '2.5rem', fontWeight: 800,
                                background: 'linear-gradient(135deg, #22c55e, #3b82f6)',
                                WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent'
                            }}>
                                {rpm}
                            </span>
                            <span style={{ color: '#64748b', fontSize: '0.9rem', marginLeft: '0.5rem' }}>RPM</span>
                        </div>
                        <div className="live-metric-bar">
                            <div className="live-metric-bar-fill" style={{
                                width: `${Math.min((rpm / 5000) * 100, 100)}%`,
                                background: rpm > 3500 ? 'linear-gradient(90deg, #f97316, #ef4444)' :
                                    rpm > 1500 ? 'linear-gradient(90deg, #22c55e, #3b82f6)' :
                                        'linear-gradient(90deg, #3b82f6, #64748b)'
                            }} />
                        </div>
                    </div>

                    {/* Temperature Gauge */}
                    <div className="live-metric-card">
                        <div className="live-metric-header">
                            <span className="live-metric-icon">🌡️</span>
                            <span className="control-label" style={{ margin: 0 }}>TEMPERATURE</span>
                        </div>
                        <div className="live-metric-value">
                            <span style={{
                                fontSize: '2.5rem', fontWeight: 800,
                                background: temp > 60 ? 'linear-gradient(135deg, #f97316, #ef4444)' :
                                    temp > 40 ? 'linear-gradient(135deg, #eab308, #f97316)' :
                                        'linear-gradient(135deg, #3b82f6, #22c55e)',
                                WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent'
                            }}>
                                {temp}
                            </span>
                            <span style={{ color: '#64748b', fontSize: '0.9rem', marginLeft: '0.5rem' }}>°C</span>
                        </div>
                        <div className="live-metric-bar">
                            <div className="live-metric-bar-fill" style={{
                                width: `${Math.min((temp / 100) * 100, 100)}%`,
                                background: temp > 60 ? 'linear-gradient(90deg, #f97316, #ef4444)' :
                                    temp > 40 ? 'linear-gradient(90deg, #eab308, #f97316)' :
                                        'linear-gradient(90deg, #3b82f6, #22c55e)'
                            }} />
                        </div>
                    </div>

                    {/* Fan State Info */}
                    <div style={{
                        marginTop: '1.25rem', padding: '1rem',
                        background: 'rgba(34, 197, 94, 0.06)',
                        border: '1px solid rgba(34, 197, 94, 0.15)',
                        borderRadius: '10px'
                    }}>
                        <p style={{
                            margin: 0, fontSize: '0.8rem', color: '#94a3b8', lineHeight: 1.6
                        }}>
                            {isActive
                                ? `Fan spinning at ${rpm} RPM. Temperature reading: ${temp}°C. The 3D model is synchronized with the real hardware.`
                                : 'Waiting for ESP32 connection. Make sure the device is powered on and connected to the same network.'
                            }
                        </p>
                    </div>
                </div>

                {/* ---- Switch to Scenario View (pinned to bottom) ---- */}
                <div className="prompt-group">
                    <button
                        className="scenario-switch-btn"
                        onClick={onSwitchView}
                    >
                        🧪 Switch to Scenario Lab →
                    </button>
                </div>
            </div>

            {/* ========== Main 3D View ========== */}
            <div style={{ flex: 1, position: 'relative' }}>
                <Canvas camera={{ position: [5, 5, 8], fov: 45 }} shadows>
                    <Suspense fallback={<SceneLoader />}>
                        <fog attach="fog" args={['#0f172a', 10, 25]} />
                        <ambientLight intensity={0.5} />
                        <spotLight position={[10, 10, 10]} angle={0.15} penumbra={1} intensity={1} castShadow />
                        <pointLight position={[-10, -10, -10]} intensity={0.5} />

                        <FanModel
                            rpm={rpm}
                            color={fanColor}
                        />

                        <ContactShadows resolution={1024} scale={10} blur={4} opacity={0.5} far={10} color="#000000" />
                        <OrbitControls minPolarAngle={0} maxPolarAngle={Math.PI / 1.5} />
                        <Environment preset="city" />
                    </Suspense>
                </Canvas>

                {/* Live status overlay badges */}
                <div style={{ position: 'absolute', top: '20px', right: '20px', display: 'flex', gap: '10px', pointerEvents: 'none' }}>
                    <div className="overlay-badge" style={{
                        borderLeft: `3px solid ${isActive ? '#22c55e' : '#ef4444'}`
                    }}>
                        <div style={{
                            width: '8px', height: '8px', borderRadius: '50%',
                            background: isActive ? '#22c55e' : '#ef4444',
                            animation: isActive ? 'pulse 1.5s infinite' : 'none'
                        }} />
                        <span style={{ color: isActive ? '#22c55e' : '#ef4444' }}>
                            {isActive ? 'LIVE' : 'OFFLINE'}
                        </span>
                    </div>
                    {isActive && (
                        <div className="overlay-badge" style={{ borderLeft: '3px solid #3b82f6' }}>
                            <span style={{ color: '#94a3b8' }}>{rpm} RPM</span>
                        </div>
                    )}
                </div>

                {/* Mode label */}
                <div style={{
                    position: 'absolute', bottom: '20px', left: '50%', transform: 'translateX(-50%)',
                    pointerEvents: 'none'
                }}>
                    <div style={{
                        background: 'rgba(0,0,0,0.4)', padding: '8px 24px',
                        borderRadius: '20px', backdropFilter: 'blur(8px)',
                        color: '#94a3b8', fontSize: '0.75rem', letterSpacing: '0.15em',
                        textTransform: 'uppercase'
                    }}>
                        Real-Time Digital Twin
                    </div>
                </div>
            </div>
        </div>
    )
}
