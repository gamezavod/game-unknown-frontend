import * as T from "three";
import { expect, test } from "vitest";
import { HEX_RADIUS } from "./island";
import { fitStructure, makeStructure } from "./structure-models";
import { structureNames } from "./map-data";

for (const type of ["quarry", "solar", "battery", "recycling", "park"] as const) {
  test(`${structureNames[type]} помещается на клетке при любом повороте`, () => {
    const mesh = makeStructure(type)!;
    const group = fitStructure(mesh, HEX_RADIUS);
    group.updateMatrixWorld(true);

    const positions = mesh.geometry.getAttribute("position");
    const vertex = new T.Vector3();
    let maxRadius = 0, base = Infinity;
    for (let i = 0; i < positions.count; i++) {
      vertex.fromBufferAttribute(positions, i).applyMatrix4(mesh.matrixWorld);
      maxRadius = Math.max(maxRadius, Math.hypot(vertex.x, vertex.z));
      base = Math.min(base, vertex.y);
    }
    expect(base).toBeCloseTo(0);
    expect(maxRadius).toBeLessThan(HEX_RADIUS * Math.cos(Math.PI / 6));
    expect(mesh.geometry.getAttribute("color").count).toBe(positions.count);
    expect(mesh.geometry.groups).toHaveLength(0);
  });
}
