import { useState, Suspense } from 'react'
import { Canvas } from '@react-three/fiber'
import { OrbitControls, Environment, ContactShadows } from '@react-three/drei'
import FanModel from './FanModel'

// ─── Loading Fallback for 3D Scene ───────────────────────────
function SceneLoader() {
    return (
        <mesh>
            <sphereGeometry args={[0.5, 16, 16]} />
            <meshStandardMaterial color="#3b82f6" wireframe />
        </mesh>
    )
}

export default function Dashboard({ backendUrl, onSwitchView }) {
    // ─── Local / Session-Private State ───────────────────────
    const [voltage, setVoltage] = useState(12)
    const [temp, setTemp] = useState(45)
    const [prompt, setPrompt] = useState('')
    const [simulationData, setSimulationData] = useState({})
    const [aiResponse, setAiResponse] = useState('')
    const [isLoading, setIsLoading] = useState(false)

    // ─── Simulate via REST (session-local, no WebSocket) ─────
    const handleSimulate = () => {
        const v = parseFloat(voltage)
        const t = parseFloat(temp)
        console.log('Simulating:', { voltage: v, temp: t })
        setIsLoading(true)

        fetch(`${backendUrl}/simulate`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ voltage: v, temp: t })
        })
            .then(res => res.json())
            .then(data => {
                setSimulationData(data)
                setIsLoading(false)
            })
            .catch(err => {
                console.error('Simulate error:', err)
                setIsLoading(false)
            })
    }

    // ─── Ask AI via REST (session-local) ─────────────────────
    const handleAsk = () => {
        if (!prompt.trim()) return
        console.log('Asking:', prompt)
        setIsLoading(true)

        fetch(`${backendUrl}/ask`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ prompt: prompt.trim() })
        })
            .then(res => res.json())
            .then(data => {
                console.log('Ask response:', data)
                if (data.simulation_result) setSimulationData(data.simulation_result)
                if (data.ai_explanation) setAiResponse(data.ai_explanation)
                if (data.parsed_params) {
                    setVoltage(data.parsed_params.voltage)
                    setTemp(data.parsed_params.temp)
                }
                setIsLoading(false)
            })
            .catch(err => {
                console.error('Ask error:', err)
                setAiResponse('Error connecting to backend. Is the server running?')
                setIsLoading(false)
            })
    }

    // ─── Reset (session-local) ───────────────────────────────
    const handleReset = () => {
        setVoltage(12)
        setTemp(45)
        setPrompt('')
        setSimulationData({})
        setAiResponse('')
        setIsLoading(false)
    }

    const statusColor = simulationData.visual_color_hex || 'white'

    return (
        <div style={{ display: 'flex', width: '100%', height: '100%' }}>

            {/* ========== Side Panel ========== */}
            <div className="glass-panel" style={{
                width: '320px', padding: '1.5rem',
                display: 'flex', flexDirection: 'column', zIndex: 10,
                overflow: 'hidden'
            }}>
                {/* Header */}
                <div style={{ marginBottom: '1.5rem' }}>
                    <h2 style={{
                        margin: '0 0 0.25rem 0',
                        background: 'linear-gradient(to right, #a78bfa, #8b5cf6)',
                        WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent',
                        fontSize: '1.4rem'
                    }}>
                        🧪 SCENARIO LAB
                    </h2>
                    <p style={{ margin: 0, color: '#64748b', fontSize: '0.75rem' }}>
                        Simulate voltage &amp; temperature scenarios
                    </p>
                </div>

                {/* ---- Scrollable content ---- */}
                <div style={{ flex: 1, overflowY: 'auto', paddingRight: '4px' }}>

                    {/* Controls */}
                    <div className="control-group">
                        <label className="control-label">VOLTAGE (V)</label>
                        <input
                            className="control-input"
                            type="number"
                            value={voltage}
                            onChange={(e) => setVoltage(e.target.value)}
                        />
                    </div>

                    <div className="control-group">
                        <label className="control-label">TEMPERATURE (°C)</label>
                        <input
                            className="control-input"
                            type="number"
                            value={temp}
                            onChange={(e) => setTemp(e.target.value)}
                        />
                    </div>

                    {/* Action Buttons */}
                    <div style={{ display: 'flex', gap: '0.5rem' }}>
                        <button
                            className="simulate-btn"
                            onClick={handleSimulate}
                            disabled={isLoading}
                            style={{ flex: 1, marginTop: 0 }}
                        >
                            {isLoading ? '...' : '▶ Simulate'}
                        </button>
                        <button
                            className="reset-btn"
                            onClick={handleReset}
                            style={{ marginTop: 0 }}
                        >
                            ↺
                        </button>
                    </div>

                    {/* Status Panel */}
                    <div className="status-panel">
                        <h3 className="control-label" style={{ color: '#fff', marginBottom: '0.75rem' }}>
                            SYSTEM STATUS
                        </h3>

                        <div className="status-item">
                            <span style={{ color: '#94a3b8' }}>Scenario</span>
                            <span className="status-value">{simulationData.scenario_name || 'Idle'}</span>
                        </div>
                        <div className="status-item">
                            <span style={{ color: '#94a3b8' }}>Condition</span>
                            <span className="status-value" style={{ color: statusColor }}>
                                {simulationData.expected_status || 'Waiting...'}
                            </span>
                        </div>
                        <div className="status-item">
                            <span style={{ color: '#94a3b8' }}>RPM</span>
                            <span className="status-value">{simulationData.rpm_output ?? 0}</span>
                        </div>
                        <div className="status-item">
                            <span style={{ color: '#94a3b8' }}>Voltage</span>
                            <span className="status-value">{simulationData.voltage ?? '—'}V</span>
                        </div>
                        <div className="status-item">
                            <span style={{ color: '#94a3b8' }}>Temp</span>
                            <span className="status-value">{simulationData.temp ?? '—'}°C</span>
                        </div>
                    </div>

                    {/* AI Response */}
                    {aiResponse && (
                        <div className="ai-response">
                            <h3 className="control-label" style={{ color: '#a78bfa', marginBottom: '0.5rem' }}>
                                🤖 AI ANALYSIS
                            </h3>
                            <p style={{
                                margin: 0, fontSize: '0.85rem', lineHeight: '1.5',
                                color: '#cbd5e1', whiteSpace: 'pre-wrap'
                            }}>
                                {aiResponse}
                            </p>
                        </div>
                    )}
                </div>

                {/* ---- Prompt Input (pinned to bottom) ---- */}
                <div className="prompt-group">
                    <label className="control-label" style={{ color: '#a78bfa' }}>
                        💬 ASK THE DIGITAL TWIN
                    </label>
                    <textarea
                        className="prompt-input"
                        placeholder="e.g. What if voltage spikes to 15V?"
                        value={prompt}
                        onChange={(e) => setPrompt(e.target.value)}
                        onKeyDown={(e) => {
                            if (e.key === 'Enter' && !e.shiftKey) {
                                e.preventDefault()
                                handleAsk()
                            }
                        }}
                        rows={2}
                    />
                    <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.5rem' }}>
                        <button
                            className="ask-btn"
                            onClick={handleAsk}
                            disabled={isLoading || !prompt.trim()}
                            style={{ flex: 1, marginTop: 0 }}
                        >
                            {isLoading ? 'Thinking...' : 'Ask AI →'}
                        </button>
                    </div>
                    <button
                        className="live-switch-btn"
                        onClick={onSwitchView}
                    >
                        🔴 Switch to Live Twin →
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
                            rpm={simulationData.rpm_output || 0}
                            color={simulationData.visual_color_hex || '#3b82f6'}
                        />

                        <ContactShadows resolution={1024} scale={10} blur={4} opacity={0.5} far={10} color="#000000" />
                        <OrbitControls minPolarAngle={0} maxPolarAngle={Math.PI / 1.5} />
                        <Environment preset="city" />
                    </Suspense>
                </Canvas>

                {/* Status indicator overlay */}
                <div style={{ position: 'absolute', top: '20px', right: '20px', pointerEvents: 'none' }}>
                    <div className="overlay-badge" style={{
                        borderLeft: `3px solid ${statusColor}`
                    }}>
                        <span style={{ color: statusColor }}>
                            {simulationData.expected_status || 'Ready'}
                        </span>
                    </div>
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
                        Scenario Simulation Lab
                    </div>
                </div>
            </div>
        </div>
    )
}
