import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import {
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  InstancedMesh,
  Object3D,
  Vector3,
} from "three";
import { createHouseGeometry } from "./house-geometry";
import { projectPoint, type CityDataset, type CityFeature } from "@/data/city";
import type { IllustrativeFlow } from "@/data/power-network";

function cssTokenToColor(token: string, fallback: string) {
  if (typeof document === "undefined") return fallback;
  const ctx = document.createElement("canvas").getContext("2d");
  if (!ctx) return fallback;
  ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue(token).trim();
  ctx.fillRect(0, 0, 1, 1);
  const [r = 0, g = 0, b = 0] = ctx.getImageData(0, 0, 1, 1).data;
  return `rgb(${r},${g},${b})`;
}

function ScenarioHighlights({
  overlay,
  playing,
  speed,
}: {
  overlay: NonNullable<IllustrativeFlow["scenarioOverlay"]>;
  playing: boolean;
  speed: number;
}) {
  const segmentsRef = useRef<InstancedMesh | null>(null);
  const pulsesRef = useRef<InstancedMesh | null>(null);
  const elapsed = useRef(0);
  const reduced = useRef(false);
  const scratch = useMemo(
    () => ({
      object: new Object3D(),
      position: new Vector3(),
      direction: new Vector3(),
      up: new Vector3(0, 1, 0),
    }),
    [],
  );
  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => {
      reduced.current = media.matches;
    };
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  const geometry = useMemo(() => {
    const segments: Object3D["matrix"][] = [];
    const routes: { points: Vector3[]; lengths: number[]; total: number }[] = [];
    const object = new Object3D();
    const up = new Vector3(0, 1, 0);
    for (const path of overlay.paths) {
      const points = path.points.map(([x, y]) => new Vector3(x / 10, 0.12, -y / 10));
      const lengths: number[] = [];
      let total = 0;
      for (let i = 1; i < points.length; i++) {
        const a = points[i - 1],
          b = points[i];
        if (!a || !b) continue;
        const direction = b.clone().sub(a);
        const length = direction.length();
        lengths.push(length);
        total += length;
        if (length < 0.001) continue;
        object.position.copy(a).add(b).multiplyScalar(0.5);
        object.quaternion.setFromUnitVectors(up, direction.normalize());
        object.scale.set(0.4, length, 0.4);
        object.updateMatrix();
        segments.push(object.matrix.clone());
      }
      if (total > 0) routes.push({ points, lengths, total });
    }
    return { segments, routes };
  }, [overlay]);
  const segmentCount = geometry.segments.length;
  const pulseCount = overlay.kind !== "outage" ? geometry.routes.length * 3 : 0;
  const pulseColor = useMemo(() => cssTokenToColor("--foreground", "#ffffff"), []);
  useEffect(() => {
    const mesh = segmentsRef.current;
    if (!mesh || segmentCount === 0) return;
    geometry.segments.forEach((matrix, index) => mesh.setMatrixAt(index, matrix));
    mesh.instanceMatrix.needsUpdate = true;
    mesh.frustumCulled = false;
  }, [geometry, segmentCount]);
  useFrame((_, delta) => {
    if (playing && !reduced.current) elapsed.current += Math.min(delta, 0.05);
    const mesh = pulsesRef.current;
    if (!mesh || pulseCount === 0) return;
    const { object, position, direction, up } = scratch;
    const placed = new Array<boolean>(pulseCount).fill(false);
    geometry.routes.forEach((route, routeIndex) => {
      for (let pulse = 0; pulse < 3; pulse++) {
        const index = routeIndex * 3 + pulse;
        let distance =
          ((elapsed.current * 0.28 * speed + pulse / 3 + routeIndex * 0.137) % 1) * route.total;
        for (let segment = 0; segment < route.lengths.length; segment++) {
          const length = route.lengths[segment] ?? 0;
          const a = route.points[segment],
            b = route.points[segment + 1];
          if (!a || !b || length < 0.001) continue;
          if (distance > length && segment < route.lengths.length - 1) {
            distance -= length;
            continue;
          }
          position.copy(a).lerp(b, Math.min(1, distance / length));
          direction.copy(b).sub(a).normalize();
          object.position.copy(position);
          object.position.y += 0.08;
          object.quaternion.setFromUnitVectors(up, direction);
          object.scale.setScalar(1);
          object.updateMatrix();
          mesh.setMatrixAt(index, object.matrix);
          placed[index] = true;
          break;
        }
      }
    });
    for (let index = 0; index < pulseCount; index++) {
      if (!placed[index]) {
        const identity = new Object3D();
        mesh.setMatrixAt(index, identity.matrix);
      }
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.frustumCulled = false;
  });
  if (segmentCount === 0 && pulseCount === 0) return null;
  return (
    <group>
      {segmentCount > 0 && (
        <instancedMesh
          key={`scenario-segments-${segmentCount}`}
          ref={segmentsRef}
          args={[undefined, undefined, segmentCount]}
          renderOrder={10}
        >
          <cylinderGeometry args={[1, 1, 1, 6]} />
          <meshBasicMaterial color={overlay.color} depthTest={false} />
        </instancedMesh>
      )}
      {pulseCount > 0 && (
        <instancedMesh
          key={`scenario-pulses-${pulseCount}`}
          ref={pulsesRef}
          args={[undefined, undefined, pulseCount]}
          renderOrder={11}
        >
          <coneGeometry args={[0.38, 1, 6]} />
          <meshBasicMaterial color={pulseColor} depthTest={false} />
        </instancedMesh>
      )}
    </group>
  );
}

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
  const ref = useRef<InstancedMesh>(null);
  const geometry = useMemo(() => createHouseGeometry(), []);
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
    if (playing && !reduced.current)
      elapsed.current += Math.min(delta, 0.05) * (flow.animationSpeed || 1);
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
      {flow.scenarioOverlay && (
        <ScenarioHighlights
          overlay={flow.scenarioOverlay}
          playing={playing}
          speed={flow.animationSpeed || 1}
        />
      )}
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
