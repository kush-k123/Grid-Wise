import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Environment, Lightformer, OrbitControls } from "@react-three/drei";
import {
  BufferGeometry,
  CanvasTexture,
  Color,
  ExtrudeGeometry,
  Float32BufferAttribute,
  MeshStandardMaterial,
  Shape,
  PerspectiveCamera,
  SRGBColorSpace,
  type Group,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import { projectPoint, type CityDataset, type CityFeature } from "@/data/city";
import type { IllustrativeFlow } from "@/data/power-network";
import { ElectricityPaths, HouseModels } from "./electricity-scene";
function readColor(token: string) {
  const ctx = document.createElement("canvas").getContext("2d");
  if (!ctx) return new Color();
  ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue(token).trim();
  ctx.fillRect(0, 0, 1, 1);
  const [r = 0, g = 0, b = 0] = ctx.getImageData(0, 0, 1, 1).data;
  return new Color(`rgb(${r},${g},${b})`);
}
function palette() {
  return {
    ground: readColor("--city-ground"),
    wall: readColor("--city-building"),
    roof: readColor("--city-roof"),
    road: readColor("--city-road"),
    power: readColor("--city-power"),
    window: readColor("--city-window"),
    park: readColor("--city-park"),
    water: readColor("--city-water"),
  };
}
function MapMeshes({
  data,
  colors,
  onSelect,
  layers,
  homeIds,
}: {
  data: CityDataset;
  colors: ReturnType<typeof palette>;
  onSelect: (f: CityFeature) => void;
  layers: Record<string, boolean>;
  homeIds: Set<string>;
}) {
  const group = useRef<Group>(null);
  const geometry = useMemo(() => {
    const buildings: BufferGeometry[] = [];
    const roofs: BufferGeometry[] = [];
    const groundShapes: BufferGeometry[] = [];
    const waterShapes: BufferGeometry[] = [];
    const lines: number[] = [];
    const power: number[] = [];
    for (const feature of data.features) {
      if (homeIds.has(feature.id)) continue;
      const pts = feature.points.map((p) => projectPoint(p, data.center));
      const first = pts[0];
      if (!first) continue;
      if (
        (feature.kind === "building" && layers["buildings"]) ||
        feature.kind === "park" ||
        feature.kind === "water"
      ) {
        const shape = new Shape();
        shape.moveTo(first[0] / 10, first[1] / 10);
        for (const p of pts.slice(1)) shape.lineTo(p[0] / 10, p[1] / 10);
        const g = new ExtrudeGeometry(shape, {
          depth: feature.kind === "building" ? feature.height / 10 : 0.02,
          bevelEnabled: false,
          steps: 1,
        });
        g.rotateX(-Math.PI / 2);
        if (feature.kind === "building") {
          buildings.push(g);
          const house = ["house", "detached", "bungalow", "terrace"].includes(
            feature.tags["building"] ?? "",
          );
          if (house) {
            const xs = pts.map((p) => p[0] / 10);
            const zs = pts.map((p) => p[1] / 10);
            const minX = Math.min(...xs),
              maxX = Math.max(...xs),
              minZ = Math.min(...zs),
              maxZ = Math.max(...zs);
            const y = feature.height / 10;
            const midX = (minX + maxX) / 2;
            const ry = y + Math.min((maxX - minX) / 2, 1);
            const v = [
              minX,
              y,
              -minZ,
              midX,
              ry,
              -minZ,
              midX,
              ry,
              -maxZ,
              minX,
              y,
              -minZ,
              midX,
              ry,
              -maxZ,
              minX,
              y,
              -maxZ,
              midX,
              ry,
              -minZ,
              maxX,
              y,
              -minZ,
              maxX,
              y,
              -maxZ,
              midX,
              ry,
              -minZ,
              maxX,
              y,
              -maxZ,
              midX,
              ry,
              -maxZ,
              minX,
              y,
              -minZ,
              maxX,
              y,
              -minZ,
              midX,
              ry,
              -minZ,
              minX,
              y,
              -maxZ,
              midX,
              ry,
              -maxZ,
              maxX,
              y,
              -maxZ,
            ];
            const roof = new BufferGeometry();
            roof.setAttribute("position", new Float32BufferAttribute(v, 3));
            roof.computeVertexNormals();
            roofs.push(roof);
          }
        } else if (feature.kind === "water") waterShapes.push(g);
        else groundShapes.push(g);
      } else if (
        (feature.kind === "road" && layers["roads"]) ||
        (feature.kind === "power" && layers["power"])
      ) {
        for (let i = 1; i < pts.length; i++) {
          const a = pts[i - 1],
            b = pts[i];
          if (a && b)
            (feature.kind === "power" ? power : lines).push(
              a[0] / 10,
              feature.kind === "power" ? 0.025 : 0.04,
              -a[1] / 10,
              b[0] / 10,
              feature.kind === "power" ? 0.025 : 0.04,
              -b[1] / 10,
            );
        }
      }
    }
    const merged = (list: BufferGeometry[]) => {
      if (!list.length) return null;
      const combined = mergeGeometries(list);
      list.forEach((g) => g.dispose());
      return combined;
    };
    const road = new BufferGeometry();
    road.setAttribute("position", new Float32BufferAttribute(lines, 3));
    const grid = new BufferGeometry();
    grid.setAttribute("position", new Float32BufferAttribute(power, 3));
    return {
      buildings: merged(buildings),
      roofs: merged(roofs),
      ground: merged(groundShapes),
      water: merged(waterShapes),
      road,
      grid,
    };
  }, [data, layers, homeIds]);
  useEffect(() => () => Object.values(geometry).forEach((g) => g?.dispose()), [geometry]);
  return (
    <group ref={group}>
      {geometry.ground && (
        <mesh geometry={geometry.ground}>
          <meshStandardMaterial color={colors.park} roughness={1} />
        </mesh>
      )}
      {geometry.water && (
        <mesh geometry={geometry.water}>
          <meshStandardMaterial color={colors.water} roughness={0.45} />
        </mesh>
      )}
      {geometry.buildings && (
        <mesh
          geometry={geometry.buildings}
          castShadow
          receiveShadow
          onClick={(e) => {
            e.stopPropagation();
            const x = e.point.x * 10,
              y = -e.point.z * 10;
            const building = data.features.find((f) => {
              if (f.kind !== "building" || homeIds.has(f.id)) return false;
              const pts = f.points.map((p) => projectPoint(p, data.center));
              let inside = false;
              for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
                const a = pts[i],
                  b = pts[j];
                if (
                  a &&
                  b &&
                  a[1] > y !== b[1] > y &&
                  x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]
                )
                  inside = !inside;
              }
              return inside;
            });
            if (building) onSelect(building);
          }}
        >
          <meshStandardMaterial color={colors.wall} roughness={0.8} />
        </mesh>
      )}
      {geometry.roofs && (
        <mesh geometry={geometry.roofs} castShadow>
          <meshStandardMaterial color={colors.roof} roughness={0.85} side={2} />
        </mesh>
      )}
      <lineSegments geometry={geometry.road}>
        <lineBasicMaterial color={colors.road} />
      </lineSegments>
      <lineSegments geometry={geometry.grid}>
        <lineBasicMaterial color={colors.power} transparent opacity={0.24} />
      </lineSegments>
      {layers["power"] &&
        data.features
          .filter((f) => f.kind === "power" && f.points.length === 1)
          .map((f) => {
            const point = f.points[0];
            if (!point) return null;
            const [x, z] = projectPoint(point, data.center);
            return (
              <mesh
                key={f.id}
                position={[x / 10, 0.7, -z / 10]}
                onClick={(e) => {
                  e.stopPropagation();
                  onSelect(f);
                }}
              >
                <sphereGeometry args={[0.35, 10, 8]} />
                <meshStandardMaterial
                  color={colors.power}
                  emissive={colors.power}
                  emissiveIntensity={0.25}
                />
              </mesh>
            );
          })}
    </group>
  );
}
function Ready({ onReady }: { onReady: () => void }) {
  const done = useRef(false);
  useFrame(() => {
    if (!done.current) {
      done.current = true;
      onReady();
    }
  });
  return null;
}
function FrameCity({ size }: { size: number }) {
  const { camera, size: viewport } = useThree();
  useEffect(() => {
    if (!(camera instanceof PerspectiveCamera)) return;
    const vertical = (camera.fov * Math.PI) / 360;
    const horizontal = Math.atan((Math.tan(vertical) * viewport.width) / viewport.height);
    const distance = (size * Math.SQRT2 * 1.05) / Math.sin(Math.min(vertical, horizontal));
    camera.position.set(0.9, 1.6, 1.4).normalize().multiplyScalar(distance);
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();
  }, [camera, size, viewport.width, viewport.height]);
  return null;
}
function ZoomCity({ step }: { step: number }) {
  const { camera, controls, invalidate } = useThree();
  const previous = useRef(step);
  useEffect(() => {
    const delta = step - previous.current;
    previous.current = step;
    if (!delta) return;
    if (controls instanceof OrbitControlsImpl) {
      camera.position
        .sub(controls.target)
        .multiplyScalar(Math.pow(0.8, delta))
        .add(controls.target);
      controls.update();
    } else camera.position.multiplyScalar(Math.pow(0.8, delta));
    invalidate();
  }, [step, camera, controls, invalidate]);
  return null;
}
export default function CityMapScene({
  data,
  onSelect,
  layers,
  flow,
  playing,
  cameraZoom = 0,
}: {
  data: CityDataset;
  onSelect: (f: CityFeature) => void;
  layers: Record<string, boolean>;
  flow: IllustrativeFlow;
  playing: boolean;
  cameraZoom?: number;
}) {
  const homeIds = useMemo(() => new Set(flow.homes.map((f) => f.id)), [flow]);
  const [colors, setColors] = useState<ReturnType<typeof palette> | null>(null);
  const [texture, setTexture] = useState<CanvasTexture | null>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const p = palette();
    setColors(p);
    const canvas = document.createElement("canvas");
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.fillStyle = `#${p.ground.getHexString()}`;
      ctx.fillRect(0, 0, 256, 256);
      ctx.strokeStyle = `#${p.road.clone().multiplyScalar(0.45).getHexString()}`;
      ctx.lineWidth = 0.6;
      for (let i = 0; i < 256; i += 16) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i, 256);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, i);
        ctx.lineTo(256, i);
        ctx.stroke();
      }
      const t = new CanvasTexture(canvas);
      t.colorSpace = SRGBColorSpace;
      setTexture(t);
      return () => t.dispose();
    }
    return undefined;
  }, []);
  if (!colors) return <div className="p-10 text-muted-foreground">Preparing city geometry…</div>;
  const size = data.radius / 10;
  return (
    <div className="three-canvas" data-scene-ready={ready ? "true" : undefined}>
      <Canvas
        shadows
        camera={{ position: [size * 0.8, size * 1.35, size * 1.25], fov: 45, near: 0.1, far: 2000 }}
      >
        <color attach="background" args={[colors.ground]} />
        <FrameCity size={size} />
        <ambientLight intensity={1.2} />
        <directionalLight
          position={[size, size * 2, size]}
          intensity={2.5}
          castShadow
          shadow-mapSize={[1024, 1024]}
        />
        <Environment>
          <Lightformer intensity={1} position={[0, 50, 0]} scale={[100, 100, 1]} />
        </Environment>
        <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <planeGeometry args={[size * 2.1, size * 2.1]} />
          <meshStandardMaterial color={colors.ground} map={texture} roughness={1} />
        </mesh>
        <MapMeshes
          data={data}
          colors={colors}
          layers={layers}
          onSelect={onSelect}
          homeIds={homeIds}
        />
        {layers["buildings"] && flow.homes.length > 0 && (
          <Suspense fallback={null}>
            <HouseModels data={data} flow={flow} color={colors.wall} onSelect={onSelect} />
            <Ready onReady={() => setReady(true)} />
          </Suspense>
        )}
        {layers["power"] && (
          <ElectricityPaths
            flow={flow}
            color={colors.power}
            highlight={colors.window}
            playing={playing}
          />
        )}
        <OrbitControls
          makeDefault
          minDistance={3}
          maxDistance={size * 4}
          maxPolarAngle={Math.PI / 2.05}
          enableDamping
        />
        <ZoomCity step={cameraZoom} />
        {(!layers["buildings"] || flow.homes.length === 0) && (
          <Ready onReady={() => setReady(true)} />
        )}
      </Canvas>
    </div>
  );
}
