import { useEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { entries, isFurnished } from '../data/flat'
import { canStand, roomAt } from '../lib/walking'
import { currentRoom, useStore } from '../store'

const EYE = 1.55, SPEED = 1.7 // metres, metres per second
const KEYS: Record<string, [number, number]> = {
  KeyW: [0, 1], ArrowUp: [0, 1], KeyS: [0, -1], ArrowDown: [0, -1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0],
}

/** Walk with the keys, look around by dragging. */
export function WalkCamera() {
  const { camera, gl, invalidate } = useThree()
  const visits = useStore((s) => s.visits), rooms = useStore((s) => s.design.rooms)
  const keys = useRef(new Set<string>())
  const look = useRef({ yaw: 0, pitch: -0.12 })

  // Start at the way into the picked room, facing its middle.
  useEffect(() => {
    const room = currentRoom(useStore.getState()), [way] = entries(room, rooms)
    const x = (way.x0 + way.x1) / 2, z = (way.z0 + way.z1) / 2
    camera.position.set(room.x + x, EYE, room.z + z)
    look.current = { yaw: Math.atan2(x - room.w / 2, z - room.d / 2), pitch: -0.12 }
    invalidate()
  }, [camera, invalidate, visits, rooms])

  useEffect(() => {
    const cam = camera as THREE.PerspectiveCamera, el = gl.domElement, held = keys.current
    cam.fov = 66
    cam.updateProjectionMatrix()
    let last: [number, number] | null = null
    const down = (e: PointerEvent) => { last = [e.clientX, e.clientY] }
    const move = (e: PointerEvent) => {
      if (!last) return
      look.current.yaw += (e.clientX - last[0]) * 0.0045
      look.current.pitch = THREE.MathUtils.clamp(look.current.pitch + (e.clientY - last[1]) * 0.0045, -1.2, 1.2)
      last = [e.clientX, e.clientY]
      invalidate()
    }
    const up = () => { last = null }
    const typing = (e: KeyboardEvent) => (e.target as HTMLElement).matches?.('input, select, textarea')
    const key = (e: KeyboardEvent) => {
      if (!KEYS[e.code] || typing(e) || e.ctrlKey || e.metaKey) return
      e.preventDefault(); held.add(e.code); invalidate()
    }
    const release = (e: KeyboardEvent) => held.delete(e.code)
    const clear = () => held.clear()
    el.addEventListener('pointerdown', down)
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up)
    window.addEventListener('keydown', key); window.addEventListener('keyup', release); window.addEventListener('blur', clear)
    return () => {
      el.removeEventListener('pointerdown', down)
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up)
      window.removeEventListener('keydown', key); window.removeEventListener('keyup', release); window.removeEventListener('blur', clear)
      held.clear()
    }
  }, [camera, gl, invalidate])

  useFrame((_, delta) => {
    let x = 0, y = 0
    for (const k of keys.current) { x += KEYS[k][0]; y += KEYS[k][1] }
    const { yaw, pitch } = look.current
    if (x || y) {
      const { design, room, set } = useStore.getState()
      const v = (SPEED * Math.min(delta, 0.05)) / Math.hypot(x, y), p = camera.position
      const dx = (Math.cos(yaw) * x - Math.sin(yaw) * y) * v, dz = (-Math.sin(yaw) * x - Math.cos(yaw) * y) * v
      // try each direction on its own, so you slide along furniture
      if (canStand(p.x + dx, p.z, p.x, p.z, design)) p.x += dx
      if (canStand(p.x, p.z + dz, p.x, p.z, design)) p.z += dz
      const here = roomAt(design.rooms, p.x, p.z)
      if (here && isFurnished(here) && here.id !== room) set({ room: here.id }) // the panel follows you
      invalidate()
    }
    camera.rotation.set(pitch, yaw, 0, 'YXZ')
  })
  return null
}
