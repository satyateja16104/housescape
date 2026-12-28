import { useEffect } from 'react'
import { OrbitControls } from '@react-three/drei'
import { useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { FLAT_SIZE, type RoomPlan } from '../data/flat'

/** Looks down at one room, or at the whole flat when no room is given. */
export function OverviewCamera({ room }: { room?: RoomPlan }) {
  const { camera, size, invalidate } = useThree()
  const x = room ? room.x + room.w / 2 : FLAT_SIZE.w / 2, z = room ? room.z + room.d / 2 : FLAT_SIZE.d / 2
  useEffect(() => {
    const cam = camera as THREE.PerspectiveCamera
    cam.fov = 32
    // step back on narrow screens so that everything fits
    const narrow = Math.max(1, 1.15 / (size.width / size.height))
    if (room) {
      const back = narrow * Math.max(0.75, Math.max(room.w, room.d) / 4.4)
      cam.position.set(x - 2.6 * back, 0.6 + 6.6 * back, z + 6.4 * back)
    } else cam.position.set(x - 2.5 * narrow, 16 * narrow, z + 8 * narrow)
    cam.updateProjectionMatrix()
    invalidate()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the view or the room changes
  }, [camera, room])
  return <OrbitControls makeDefault target={[x, room ? 0.6 : 0, z]} minDistance={3} maxDistance={room ? 18 : 34} maxPolarAngle={1.45} enablePan={false} />
}
