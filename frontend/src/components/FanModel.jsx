import { useRef, useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import * as THREE from 'three'

export default function FanModel({ rpm, color }) {
    const wingsRef = useRef()
    const wingsMeshes = useRef([])
    const currentSpeed = useRef(0) // smooth RPM interpolation

    // Load the GLB model
    const { scene } = useGLTF('/models/cpu_fan.glb')

    // Clone the scene and store references
    const clonedScene = useMemo(() => {
        const clone = scene.clone(true)
        const bladeMeshes = []

        clone.traverse((child) => {
            // Hide the light switch part
            if (child.name === 'lightswitch') {
                child.visible = false
                return
            }

            if (child.isMesh) {
                child.material = child.material.clone()
                child.castShadow = true
                child.receiveShadow = true
            }

            // Grab a reference to the "wings" node (fan blades)
            if (child.name === 'wings') {
                wingsRef.current = child

                // Collect all meshes inside the wings group
                child.traverse((bladeChild) => {
                    if (bladeChild.isMesh) {
                        bladeMeshes.push(bladeChild)
                    }
                })
            }
        })

        // If "wings" is itself a mesh (no children), add it directly
        if (bladeMeshes.length === 0 && wingsRef.current && wingsRef.current.isMesh) {
            bladeMeshes.push(wingsRef.current)
        }

        wingsMeshes.current = bladeMeshes
        return clone
    }, [scene])

    // Apply color ONLY to the blade meshes, not the entire model
    useEffect(() => {
        if (!color || wingsMeshes.current.length === 0) return

        const bladeColor = new THREE.Color(color)

        wingsMeshes.current.forEach((mesh) => {
            mesh.material.color.set(bladeColor)
            mesh.material.emissive.set(bladeColor)
            mesh.material.emissiveIntensity = 0.3
            mesh.material.needsUpdate = true
        })
    }, [color])

    // Animate ONLY the wings based on RPM
    // Smooth interpolation: fan gradually speeds up / slows down
    useFrame((state, delta) => {
        if (!wingsRef.current) return

        // Target speed from RPM (radians per second)
        // Scale factor to make visual differences dramatic:
        //   250 RPM  -> barely visible crawl
        //   2000 RPM -> normal comfortable spin
        //   5000 RPM -> fast blur
        //   8000 RPM -> extremely fast
        const targetSpeed = rpm > 0 ? (rpm / 60) * Math.PI * 2 : 0

        // Smoothly interpolate current speed toward target (lerp)
        // 3.0 = transition speed — higher = faster response
        const lerpFactor = 1 - Math.pow(0.05, delta) // ~3x per second smoothing
        currentSpeed.current += (targetSpeed - currentSpeed.current) * lerpFactor

        // Apply rotation if spinning
        if (Math.abs(currentSpeed.current) > 0.01) {
            wingsRef.current.rotation.y -= currentSpeed.current * delta
        }
    })

    if (!clonedScene) return null

    return (
        <group dispose={null}>
            <primitive
                object={clonedScene}
                scale={1}
                position={[0, 0, 0]}
            />
        </group>
    )
}

// Preload the model aggressively
useGLTF.preload('/models/cpu_fan.glb')
