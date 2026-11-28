import { Canvas } from "@react-three/fiber";
import { Grid, Line, OrbitControls, useGLTF } from "@react-three/drei";
import { Box3, Vector3, type Vector3Tuple } from "three";
import { Suspense, useMemo } from "react";
import houseModel from "@/assets/models/residential-house.glb.asset.json";
import type { WorkspaceEntry } from "@/data/workspace";
function color(token: string) {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";
  ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue(token).trim();
  ctx.fillRect(0, 0, 1, 1);
  const [r = 0, g = 0, b = 0] = ctx.getImageData(0, 0, 1, 1).data;
  return `rgb(${r},${g},${b})`;
}
export default function UserGridScene({
  assets,
  connections,
  onSelect,
}: {
  assets: WorkspaceEntry[];
  connections: WorkspaceEntry[];
  onSelect: (e: WorkspaceEntry) => void;
}) {
  const primary = color("--primary");
  const line = color("--hero-line");
  const columns = Math.ceil(Math.sqrt(assets.length));
  const rows = Math.ceil(assets.length / columns);
  const position = (i: number): Vector3Tuple => [
    ((i % columns) - (columns - 1) / 2) * 4,
    0.5,
    (Math.floor(i / columns) - (rows - 1) / 2) * 4,
  ];
  return (
    <div className="three-canvas">
      <Canvas camera={{ position: [13, 17, 20], fov: 45 }}>
        <ambientLight intensity={2} />
        <directionalLight position={[8, 12, 5]} intensity={2} />
        <Grid
          args={[45, 45]}
          cellSize={1}
          sectionSize={5}
          cellColor={line}
          sectionColor={line}
          fadeDistance={55}
        />
        {connections.map((c) => {
          const from = assets.findIndex((a) => a.id === c.fields["from"]);
          const to = assets.findIndex((a) => a.id === c.fields["to"]);
          return from >= 0 && to >= 0 ? (
            <Line
              key={c.id}
              points={[position(from), position(to)]}
              color={primary}
              lineWidth={2}
            />
          ) : null;
        })}
        {assets.map((a, i) => (
          <group
            key={a.id}
            position={position(i)}
            onClick={(e) => {
              e.stopPropagation();
              onSelect(a);
            }}
          >
            {a.fields["type"] === "Residential" ? (
              <Suspense fallback={null}>
                <ResidentialHouse />
              </Suspense>
            ) : (
              <mesh>
                <boxGeometry args={[1, 1, 1]} />
                <meshStandardMaterial color={primary} emissive={primary} emissiveIntensity={0.15} />
              </mesh>
            )}
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.49, 0]}>
              <ringGeometry args={[0.8, 0.85, 32]} />
              <meshBasicMaterial color={primary} />
            </mesh>
          </group>
        ))}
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
function ResidentialHouse() {
  const { scene } = useGLTF(houseModel.url);
  const house = useMemo(() => {
    const clone = scene.clone(true);
    const bounds = new Box3().setFromObject(clone);
    const size = bounds.getSize(new Vector3());
    const center = bounds.getCenter(new Vector3());
    const scale = 1.8 / Math.max(size.x, size.z);
    clone.scale.setScalar(scale);
    clone.position.set(-center.x * scale, -bounds.min.y * scale - 0.5, -center.z * scale);
    return clone;
  }, [scene]);
  return <primitive object={house} />;
}
