import { Canvas } from "@react-three/fiber";
import { OrbitControls, Grid, Line } from "@react-three/drei";
import { gridEdges, gridNodes } from "@/data/gridwise";
import type { Vector3Tuple } from "three";
const theme = {
  background: "oklch(.155 .022 235)",
  building: "oklch(.27 .05 215)",
  edge: "oklch(.57 .07 210)",
  power: "oklch(.79 .15 175)",
  warning: "oklch(.75 .15 75)",
};
// Three.js expects sRGB colors rather than OKLCH; values are resolved from the CSS design tokens.
function resolvedColor(token: string, fallback: string) {
  const probe = document.createElement("canvas");
  const ctx = probe.getContext("2d");
  if (!ctx) return fallback;
  ctx.fillStyle =
    getComputedStyle(document.documentElement).getPropertyValue(token).trim() || fallback;
  ctx.fillRect(0, 0, 1, 1);
  const [r = 0, g = 0, b = 0] = ctx.getImageData(0, 0, 1, 1).data;
  return `rgb(${r},${g},${b})`;
}
export default function CityScene({
  onSelect,
  showFlow = true,
}: {
  onSelect: (id: string) => void;
  showFlow?: boolean;
}) {
  const power = resolvedColor("--primary", theme.power);
  const edge = resolvedColor("--hero-muted", theme.edge);
  const building = resolvedColor("--hero-line", theme.building);
  const position = (x: number, y: number): Vector3Tuple => [(x - 500) / 45, 0.35, (y - 380) / 45];
  return (
    <div className="three-canvas">
      <Canvas camera={{ position: [16, 19, 23], fov: 43 }}>
        <ambientLight intensity={1.6} />
        <directionalLight position={[10, 20, 10]} intensity={2} />
        <Grid
          args={[45, 45]}
          cellSize={1}
          sectionSize={5}
          cellColor={edge}
          sectionColor={edge}
          fadeDistance={65}
          position={[0, -0.02, 0]}
        />
        {Array.from({ length: 100 }, (_, i) => {
          const x = ((i % 10) - 5) * 2.2;
          const z = (Math.floor(i / 10) - 5) * 1.6;
          const h = 0.3 + ((i * 17) % 13) / 7;
          return (
            <mesh key={i} position={[x, h / 2, z]}>
              <boxGeometry args={[0.65 + (i % 3) * 0.15, h, 0.6]} />
              <meshStandardMaterial
                color={building}
                emissive={edge}
                emissiveIntensity={0.07}
                wireframe
              />
            </mesh>
          );
        })}
        {showFlow &&
          gridEdges.map(([a, b], i) => {
            const from = a === undefined ? undefined : gridNodes[a];
            const to = b === undefined ? undefined : gridNodes[b];
            if (!from || !to) return null;
            return (
              <Line
                key={i}
                points={[position(from.x, from.y), position(to.x, to.y)]}
                color={power}
                lineWidth={2}
              />
            );
          })}
        {gridNodes.map((n) => (
          <group
            key={n.id}
            position={position(n.x, n.y)}
            onClick={(e) => {
              e.stopPropagation();
              onSelect(n.id);
            }}
          >
            <mesh position={[0, 0.25, 0]}>
              <boxGeometry args={[0.7, 0.5, 0.7]} />
              <meshStandardMaterial color={power} emissive={power} emissiveIntensity={0.6} />
            </mesh>
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 0]}>
              <ringGeometry args={[0.55, 0.64, 32]} />
              <meshBasicMaterial color={power} transparent opacity={0.6} />
            </mesh>
          </group>
        ))}
        <OrbitControls
          makeDefault
          minDistance={12}
          maxDistance={48}
          maxPolarAngle={Math.PI / 2.15}
          enableDamping
          autoRotate
          autoRotateSpeed={0.15}
        />
      </Canvas>
    </div>
  );
}
