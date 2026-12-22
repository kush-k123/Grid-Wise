import { Canvas, useFrame } from "@react-three/fiber";
import { Grid, Line, OrbitControls } from "@react-three/drei";
import { Color, InstancedMesh, Object3D, Quaternion, Vector3, type Vector3Tuple } from "three";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { createHouseGeometry } from "./house-geometry";
import type { WorkspaceEntry } from "@/data/workspace";
import {
  FLOW_ANIMATION_BASE_SECONDS,
  gridLinePresentation,
  orientedFlowEndpoints,
  type GridLineTone,
  type GridNodeVisualStatus,
  type GridVisualState,
} from "@/data/grid-visuals";

function color(token: string) {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";
  ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue(token).trim();
  ctx.fillRect(0, 0, 1, 1);
  const [r = 0, g = 0, b = 0] = ctx.getImageData(0, 0, 1, 1).data;
  return `rgb(${r},${g},${b})`;
}

function gridPosition(index: number, columns: number, rows: number): Vector3Tuple {
  return [
    ((index % columns) - (columns - 1) / 2) * 4,
    0.5,
    (Math.floor(index / columns) - (rows - 1) / 2) * 4,
  ];
}

function usePrefersReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const media = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    if (!media) return;
    const update = () => setReduced(media.matches);
    update();
    media.addEventListener?.("change", update);
    return () => media.removeEventListener?.("change", update);
  }, []);
  return reduced;
}

type FlowSegment = {
  id: string;
  start: Vector3Tuple;
  end: Vector3Tuple;
  durationSec: number;
  quaternion: [number, number, number, number];
  color: string;
};

function FlowParticles({
  connections,
  visualState,
  positions,
  toneColors,
}: {
  connections: WorkspaceEntry[];
  visualState: GridVisualState;
  positions: Map<string, Vector3Tuple>;
  toneColors: Record<GridLineTone, string>;
}) {
  const particles = useRef<InstancedMesh>(null);
  const elapsed = useRef(0);
  const helper = useRef(new Object3D());
  const reduced = usePrefersReducedMotion();

  const segments = useMemo<FlowSegment[]>(() => {
    const result: FlowSegment[] = [];
    for (const connection of connections) {
      const line = visualState.lines[connection.id];
      if (!line || gridLinePresentation(line).effect !== "flow") continue;
      if (!line.flowFromId || !line.flowToId) continue;
      const from = positions.get(line.fromId);
      const to = positions.get(line.toId);
      if (!from || !to) continue;
      const { start, end } = orientedFlowEndpoints(line, from, to);
      const dx = end[0] - start[0];
      const dz = end[2] - start[2];
      if (Math.hypot(dx, dz) <= 1e-6) continue;
      const direction = new Vector3(dx, 0, dz).normalize();
      const quaternion = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), direction);
      result.push({
        id: connection.id,
        start: [start[0], 0.65, start[2]],
        end: [end[0], 0.65, end[2]],
        durationSec: line.animationDurationSec ?? FLOW_ANIMATION_BASE_SECONDS,
        quaternion: [quaternion.x, quaternion.y, quaternion.z, quaternion.w],
        color: toneColors[gridLinePresentation(line).tone],
      });
    }
    return result;
  }, [connections, visualState, positions, toneColors]);

  useEffect(() => {
    const mesh = particles.current;
    if (!mesh || segments.length === 0) return;
    const colorValue = new Color();
    segments.forEach((segment, index) => {
      colorValue.set(segment.color);
      mesh.setColorAt(index, colorValue);
    });
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [segments, reduced]);

  useFrame((_, delta) => {
    if (reduced) return;
    const mesh = particles.current;
    if (!mesh || segments.length === 0) return;
    elapsed.current += Math.min(delta, 0.05);
    segments.forEach((segment, index) => {
      const progress = (((elapsed.current / segment.durationSec + index * 0.31) % 1) + 1) % 1;
      const object = helper.current;
      object.position.set(
        segment.start[0] + (segment.end[0] - segment.start[0]) * progress,
        segment.start[1],
        segment.start[2] + (segment.end[2] - segment.start[2]) * progress,
      );
      object.updateMatrix();
      mesh.setMatrixAt(index, object.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  });

  if (segments.length === 0) return null;

  return (
    <group>
      {segments.map((segment) => (
        <mesh
          key={`arrow-${segment.id}`}
          position={[
            (segment.start[0] + segment.end[0]) / 2,
            0.58,
            (segment.start[2] + segment.end[2]) / 2,
          ]}
          quaternion={segment.quaternion}
        >
          <coneGeometry args={[0.15, 0.45, 6]} />
          <meshBasicMaterial color={segment.color} />
        </mesh>
      ))}
      {!reduced && (
        <instancedMesh
          key={`flow-particles-${segments.length}`}
          ref={particles}
          args={[undefined, undefined, segments.length]}
        >
          <sphereGeometry args={[0.1, 8, 6]} />
          <meshBasicMaterial color="#ffffff" />
        </instancedMesh>
      )}
    </group>
  );
}

export default function UserGridScene({
  assets,
  connections,
  visualState,
  onSelect,
}: {
  assets: WorkspaceEntry[];
  connections: WorkspaceEntry[];
  visualState: GridVisualState;
  onSelect: (e: WorkspaceEntry) => void;
}) {
  const colors = {
    primary: color("--primary"),
    line: color("--hero-line"),
    warning: color("--warning"),
    destructive: color("--destructive"),
    muted: color("--muted-foreground"),
  };
  const toneColors: Record<GridLineTone, string> = {
    primary: colors.primary,
    warning: colors.warning,
    destructive: colors.destructive,
    muted: colors.muted,
  };
  const nodeColors: Record<GridNodeVisualStatus, string> = {
    ok: colors.primary,
    warning: colors.warning,
    overload: colors.destructive,
    unserved: colors.destructive,
    outage: colors.muted,
    idle: colors.muted,
  };
  const columns = Math.ceil(Math.sqrt(assets.length));
  const rows = Math.ceil(assets.length / columns);
  const positions = useMemo(
    () =>
      new Map(
        assets.map((asset, index) => [asset.id, gridPosition(index, columns, rows)] as const),
      ),
    [assets, columns, rows],
  );
  return (
    <div className="three-canvas">
      <Canvas camera={{ position: [13, 17, 20], fov: 45 }}>
        <ambientLight intensity={2} />
        <directionalLight position={[8, 12, 5]} intensity={2} />
        <Grid
          args={[45, 45]}
          cellSize={1}
          sectionSize={5}
          cellColor={colors.line}
          sectionColor={colors.line}
          fadeDistance={55}
        />
        {connections.map((connection) => {
          const from = positions.get(connection.fields["from"] ?? "");
          const to = positions.get(connection.fields["to"] ?? "");
          if (!from || !to) return null;
          const line = visualState.lines[connection.id];
          const presentation = line ? gridLinePresentation(line) : null;
          const baseline = {
            tone: "muted" as const,
            effect: "no-flow" as const,
            animated: false,
            opacity: 0.45,
          };
          const view = presentation ?? baseline;
          return (
            <Line
              key={connection.id}
              points={[from, to]}
              color={toneColors[view.tone]}
              lineWidth={line?.strokeWidth ?? 2}
              dashed={view.effect === "outage"}
              dashSize={0.35}
              gapSize={0.25}
              opacity={view.opacity}
              transparent
            />
          );
        })}
        <FlowParticles
          connections={connections}
          visualState={visualState}
          positions={positions}
          toneColors={toneColors}
        />
        {assets.map((asset, index) => {
          const status = visualState.nodes[asset.id]?.status ?? "idle";
          const statusColor = nodeColors[status];
          return (
            <group
              key={asset.id}
              position={gridPosition(index, columns, rows)}
              onClick={(event) => {
                event.stopPropagation();
                onSelect(asset);
              }}
            >
              {asset.fields["type"] === "Residential" ? (
                <Suspense fallback={null}>
                  <ResidentialHouse tint={status === "ok" ? undefined : statusColor} />
                </Suspense>
              ) : (
                <mesh>
                  <boxGeometry args={[1, 1, 1]} />
                  <meshStandardMaterial
                    color={statusColor}
                    emissive={statusColor}
                    emissiveIntensity={0.15}
                  />
                </mesh>
              )}
              <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.49, 0]}>
                <ringGeometry args={[0.8, 0.92, 32]} />
                <meshBasicMaterial color={statusColor} />
              </mesh>
            </group>
          );
        })}
        <OrbitControls
          makeDefault
          minDistance={5}
          maxDistance={70}
          maxPolarAngle={Math.PI / 2.1}
          enableDamping
        />
      </Canvas>
    </div>
  );
}

function ResidentialHouse({ tint }: { tint?: string | undefined }) {
  const geometry = useMemo(() => createHouseGeometry(), []);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <mesh geometry={geometry} position={[0, -0.5, 0]} scale={[1.8, 1.4, 1.8]} castShadow>
      <meshStandardMaterial color={tint ?? "#c8d0d8"} roughness={0.8} />
    </mesh>
  );
}
