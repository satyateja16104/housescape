import { memo, useEffect } from 'react'
import { useThree, type ThreeEvent } from '@react-three/fiber'
import * as THREE from 'three'
import { CATALOGUE } from '../data/catalogue'
import { SHARED_CODE } from '../lib/share'
import { useStore, type Item } from '../store'
import { HitBox, Model } from './Furniture'

const RAD = Math.PI / 180
const grab = new THREE.Vector2() // from the pointer to the item's position in its room
let grabHeight = 0

export const FurnitureItem = memo(function FurnitureItem({ item, problem }: { item: Item; problem: boolean }) {
  const { select, startDrag } = useStore.getState()
  const selected = useStore((s) => s.selected === item.id)
  const get = useThree((s) => s.get)
  const [w, d] = CATALOGUE[item.type].size, m = 0.05

  const down = (e: ThreeEvent<PointerEvent>) => {
    if (e.button !== 0) return
    e.stopPropagation()
    if (useStore.getState().view === 'walk') return
    const controls = get().controls as { enabled: boolean } | null
    if (controls) controls.enabled = false
    grab.set(item.x - e.point.x, item.z - e.point.z)
    grabHeight = e.point.y
    startDrag(item.id)
  }
  const click = (e: ThreeEvent<MouseEvent>) => { e.stopPropagation(); if (e.delta < 5) select(item.id) }
  const handlers = SHARED_CODE ? {} : {
    onPointerDown: down, onClick: click,
    onPointerOver: (e: ThreeEvent<PointerEvent>) => { e.stopPropagation(); document.body.style.cursor = 'grab' },
    onPointerOut: () => { document.body.style.cursor = '' },
  }

  return (
    <group position={[item.x, 0, item.z]} rotation-y={item.rot * RAD} {...handlers}>
      <Model type={item.type} level={item.level} color={item.color} />
      <HitBox type={item.type} />
      {(selected || problem) && (
        <lineSegments position-y={0.03} renderOrder={5}>
          <edgesGeometry args={[new THREE.PlaneGeometry(w + m, d + m).rotateX(-Math.PI / 2)]} key={item.type} />
          <lineBasicMaterial color={problem ? '#d2311f' : '#0b7a6c'} depthTest={false} transparent toneMapped={false} />
        </lineSegments>
      )}
      {(selected || problem) && (
        <mesh position-y={0.022} rotation-x={-Math.PI / 2}>
          <planeGeometry args={[w + 0.16, d + 0.16]} />
          <meshBasicMaterial color={problem ? '#d2311f' : '#12a08d'} transparent opacity={0.42} depthWrite={false} />
        </mesh>
      )}
    </group>
  )
})

/** Moves the held item with the pointer, at the height where it was grabbed. */
export function DragHandler() {
  const { gl, camera, invalidate, get } = useThree()
  const dragging = useStore((s) => s.dragging)
  useEffect(() => {
    if (!dragging) return
    const ray = new THREE.Raycaster(), hit = new THREE.Vector3()
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -grabHeight)
    const move = (e: PointerEvent) => {
      const b = gl.domElement.getBoundingClientRect()
      ray.setFromCamera(new THREE.Vector2(((e.clientX - b.left) / b.width) * 2 - 1, 1 - ((e.clientY - b.top) / b.height) * 2), camera)
      if (ray.ray.intersectPlane(plane, hit)) useStore.getState().dragTo(hit.x + grab.x, hit.z + grab.y)
      invalidate()
    }
    const up = () => {
      useStore.getState().endDrag()
      const controls = get().controls as { enabled: boolean } | null
      if (controls) controls.enabled = true
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
    return () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
    }
  }, [dragging, gl, camera, invalidate, get])
  return null
}
