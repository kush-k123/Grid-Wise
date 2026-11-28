import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import {
  Box3,
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  InstancedMesh,
  Mesh,
  Object3D,
  Vector3,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import model from "@/assets/models/residential-house.glb.asset.json";
import { projectPoint, type CityDataset, type CityFeature } from "@/data/city";
import type { IllustrativeFlow } from "@/data/power-network";

export function HouseModels({
  data,
  flow,
  color,
  onSelect,
}: {
  data: CityDataset;
  flow: IllustrativeFlow;
  color: Color;
  onSelect?: (feature: CityFeature) => void;
}) {
  const { scene } = useGLTF(model.url);
  const ref = useRef<InstancedMesh>(null);
  const geometry = useMemo(() => {
    const geometries: BufferGeometry[] = [];
    scene.updateMatrixWorld(true);
    scene.traverse((o) => {
      if (o instanceof Mesh) {
        const g = o.geometry.clone();
        g.applyMatrix4(o.matrixWorld);
        g.deleteAttribute("uv");
        g.deleteAttribute("color");
        g.deleteAttribute("tangent");
        geometries.push(g.toNonIndexed());
        g.dispose();
      }
    });
    const merged = mergeGeometries(geometries);
    geometries.forEach((g) => g.dispose());
    if (!merged) return new BufferGeometry();
    merged.computeBoundingBox();
    const b = merged.boundingBox;
    if (!b) return merged;
    const size = b.getSize(new Vector3()),
      center = b.getCenter(new Vector3());
    merged.translate(-center.x, -b.min.y, -center.z);
    merged.scale(
      1 / Math.max(size.x, 0.001),
      1 / Math.max(size.y, 0.001),
      1 / Math.max(size.z, 0.001),
    );
    return merged;
  }, [scene]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  useEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const o = new Object3D();
    flow.homes.forEach((home, i) => {
      const points = home.points.map((p) => projectPoint(p, data.center));
      const xs = points.map((p) => p[0] / 10),
        zs = points.map((p) => -p[1] / 10);
      const minX = Math.min(...xs),
        maxX = Math.max(...xs),
        minZ = Math.min(...zs),
        maxZ = Math.max(...zs);
      o.position.set((minX + maxX) / 2, 0.25, (minZ + maxZ) / 2);
      o.scale.set(Math.max(maxX - minX, 0.3), home.height / 10, Math.max(maxZ - minZ, 0.3));
      o.updateMatrix();
      mesh.setMatrixAt(i, o.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [flow, data]);
  return (
    <instancedMesh
      ref={ref}
      args={[geometry, undefined, flow.homes.length]}
      castShadow
      receiveShadow
      onClick={(event) => {
        event.stopPropagation();
        const home = event.instanceId === undefined ? undefined : flow.homes[event.instanceId];
        if (home) onSelect?.(home);
      }}
    >
      <meshStandardMaterial color={color} roughness={0.75} />
    </instancedMesh>
  );
}

export function ElectricityPaths({
  flow,
  color,
  highlight,
  playing,
}: {
  flow: IllustrativeFlow;
  color: Color;
  highlight: Color;
  playing: boolean;
}) {
  const particles = useRef<InstancedMesh>(null),
    elapsed = useRef(0),
    reduced = useRef(false);
  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => {
      reduced.current = media.matches;
    };
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  const lines = useMemo(() => {
    const values: number[] = [];
    flow.paths.forEach((path) => {
      for (let i = 1; i < path.points.length; i++) {
        const a = path.points[i - 1],
          b = path.points[i];
        if (a && b) values.push(a[0] / 10, 0.025, -a[1] / 10, b[0] / 10, 0.025, -b[1] / 10);
      }
    });
    const g = new BufferGeometry();
    g.setAttribute("position", new Float32BufferAttribute(values, 3));
    return g;
  }, [flow]);
  useEffect(() => () => lines.dispose(), [lines]);
  useFrame((_, delta) => {
    if (playing && !reduced.current) elapsed.current += Math.min(delta, 0.05) * (flow.animationSpeed || 1);
    const mesh = particles.current;
    if (!mesh) return;
    const o = new Object3D();
    flow.paths.forEach((path, i) => {
      const a = path.points[0],
        b = path.points[1],
        c = path.points[2];
      if (!a || !b || !c) return;
      const d1 = Math.hypot(b[0] - a[0], b[1] - a[1]),
        d2 = Math.hypot(c[0] - b[0], c[1] - b[1]);
      const distance = ((elapsed.current * 0.18 + i * 0.618) % 1) * (d1 + d2);
      const start = distance < d1 ? a : b,
        end = distance < d1 ? b : c;
      const t =
        distance < d1 ? distance / Math.max(d1, 0.001) : (distance - d1) / Math.max(d2, 0.001);
      o.position.set(
        (start[0] + (end[0] - start[0]) * t) / 10,
        0.035,
        -(start[1] + (end[1] - start[1]) * t) / 10,
      );
      o.updateMatrix();
      mesh.setMatrixAt(i, o.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  });
  return (
    <group>
      <lineSegments geometry={lines}>
        <lineBasicMaterial color={color} transparent opacity={0.18} />
      </lineSegments>
      <instancedMesh ref={particles} args={[undefined, undefined, flow.paths.length]}>
        <sphereGeometry args={[0.08, 6, 4]} />
        <meshBasicMaterial color={highlight} transparent opacity={0.3} />
      </instancedMesh>
      <group position={[flow.source[0] / 10, 0.2, -flow.source[1] / 10]}>
        <mesh>
          <cylinderGeometry args={[0.9, 0.9, 0.35, 6]} />
          <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.7} />
        </mesh>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.21, 0]}>
          <ringGeometry args={[1.25, 1.4, 32]} />
          <meshBasicMaterial color={highlight} />
        </mesh>
      </group>
    </group>
  );
}
