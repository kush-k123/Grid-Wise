import { BoxGeometry, ExtrudeGeometry, Shape, type BufferGeometry } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

const prepare = (g: BufferGeometry) => {
  g.deleteAttribute("uv");
  return g.index ? g.toNonIndexed() : g;
};

// A unit house: x and z span -0.5..0.5, y spans 0..1 (box body plus a gabled roof).
export function createHouseGeometry(): BufferGeometry {
  const body = prepare(new BoxGeometry(1, 0.62, 1));
  body.translate(0, 0.31, 0);
  const profile = new Shape();
  profile.moveTo(-0.5, 0);
  profile.lineTo(0.5, 0);
  profile.lineTo(0, 0.38);
  profile.closePath();
  const roof = prepare(new ExtrudeGeometry(profile, { depth: 1, bevelEnabled: false }));
  roof.translate(0, 0.62, -0.5);
  return mergeGeometries([body, roof]) ?? body;
}
