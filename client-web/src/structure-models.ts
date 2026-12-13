import * as T from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { StructureType } from "./map-data";

const slate = 0x485863, steel = 0x98aaa9, wood = 0x965530, cream = 0xffdf9e;
const green = 0x348866, red = 0xba4036, gold = 0xffbc45;

// Собираем постройку в один меш с цветом вершин, чтобы детали не добавляли вызовов отрисовки.
function workshop() {
  const parts: T.BufferGeometry[] = [];
  function part(shape: T.BufferGeometry, color: number, x: number, y: number, z: number) {
    const geometry = shape.index ? shape.toNonIndexed() : shape;
    const count = geometry.getAttribute("position").count;
    const tint = new T.Color(color);
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) tint.toArray(colors, i * 3);
    geometry.setAttribute("color", new T.BufferAttribute(colors, 3));
    geometry.deleteAttribute("uv");
    geometry.translate(x, y, z);
    parts.push(geometry);
  }
  function box(color: number, x: number, y: number, z: number, w: number, h: number, d: number) {
    part(new T.BoxGeometry(w, h, d), color, x, y, z);
  }
  function drum(color: number, x: number, y: number, z: number, r: number, h: number, top = r) {
    part(new T.CylinderGeometry(top, r, h, 8), color, x, y, z);
  }
  function finish() {
    const mesh = new T.Mesh(mergeGeometries(parts), new T.MeshStandardMaterial({
      vertexColors: true, flatShading: true, roughness: 0.85,
    }));
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  }
  return { box, drum, part, finish };
}

type Workshop = ReturnType<typeof workshop>;

function quarry({ box, part, drum }: Workshop) {
  for (let step = 0; step < 3; step++) {
    box([0x897763, 0xbbae94, 0xe3c898][step], 0, 0.11 + step * 0.2, -0.2 - step * 0.14,
      1.4 - step * 0.18, 0.22, 0.86 - step * 0.22);
  }
  for (const x of [-0.5, 0, 0.46]) {
    part(new T.DodecahedronGeometry(0.24), x === 0 ? steel : slate, x, 0.18, 0.38);
  }
  drum(wood, -0.48, 0.72, -0.28, 0.07, 1.38);
  box(wood, -0.04, 1.31, -0.28, 1.26, 0.12, 0.14);
  part(new T.BoxGeometry(0.72, 0.08, 0.1).rotateZ(0.8), cream, -0.24, 1.05, -0.28);
  drum(slate, 0.45, 1.03, -0.28, 0.02, 0.55);
  box(gold, 0.45, 0.77, -0.28, 0.29, 0.18, 0.29);
}

function solar({ box, part }: Workshop) {
  for (const z of [-0.39, 0.39]) {
    for (const x of [-0.49, 0.49]) box(slate, x, 0.24, z, 0.1, 0.48, 0.12);
    const angle = 0.42;
    part(new T.BoxGeometry(1.45, 0.09, 0.77).rotateX(angle), steel, 0, 0.45, z);
    for (let col = -2; col <= 2; col++) {
      for (const offset of [-0.175, 0.175]) {
        part(new T.BoxGeometry(0.244, 0.03, 0.32).rotateX(angle),
          offset < 0 ? 0x214796 : 0x3679be, col * 0.28,
          0.51 - Math.sin(angle) * offset, z + Math.cos(angle) * offset);
      }
    }
  }
}

function battery({ box, drum }: Workshop) {
  box(slate, 0, 0.09, 0, 1.42, 0.18, 1.05);
  for (const x of [-0.34, 0.34]) {
    box(cream, x, 0.62, 0, 0.62, 0.9, 0.8);
    box(green, x, 1.07, 0, 0.65, 0.15, 0.83);
    for (const z of [-0.19, 0.19]) drum(z < 0 ? slate : red, x, 1.21, z, 0.09, 0.16);
    box(slate, x, 0.6, 0.41, 0.44, 0.65, 0.04);
    for (let i = 0; i < 3; i++) box(0x86de71, x, 0.41 + i * 0.19, 0.44, 0.31, 0.12, 0.04);
  }
}

function recycling({ box, part, drum }: Workshop) {
  box(cream, 0, 0.4, -0.26, 1.35, 0.8, 0.7);
  for (const side of [-1, 1]) {
    part(new T.BoxGeometry(1.52, 0.1, 0.52).rotateX(side * 0.46),
      green, 0, 0.92, -0.26 + side * 0.22);
  }
  box(slate, 0, 0.33, 0.11, 0.68, 0.66, 0.06);
  for (const x of [-0.46, 0, 0.46]) {
    box(x === 0 ? green : x < 0 ? 0x398bc3 : gold, x, 0.26, 0.44, 0.39, 0.5, 0.38);
    box(slate, x, 0.53, 0.44, 0.42, 0.08, 0.41);
    drum(cream, x, 0.6, 0.44, 0.08, 0.1);
  }
}

function park({ box, part, drum }: Workshop) {
  drum(0xcfad76, 0, 0.035, 0, 0.83, 0.07);
  drum(0xd9d5b9, 0.04, 0.15, 0.12, 0.38, 0.18);
  drum(0x42b8cc, 0.04, 0.25, 0.12, 0.32, 0.04);
  drum(cream, 0.04, 0.41, 0.12, 0.1, 0.34, 0.055);
  drum(0x68d6dc, 0.04, 0.61, 0.12, 0.19, 0.08);
  for (const [x, z, height] of [[-0.58, -0.16, 0.87], [0, -0.59, 1.08], [0.56, -0.27, 0.75]]) {
    drum(wood, x, height / 3, z, 0.07, height * 0.66);
    part(new T.DodecahedronGeometry(0.34), x > 0 ? 0x77ac39 : 0x358041, x, height, z);
  }
  box(wood, -0.23, 0.2, 0.63, 0.54, 0.1, 0.17);
  for (const x of [-0.41, -0.05]) box(slate, x, 0.1, 0.63, 0.06, 0.2, 0.14);
}

const builders: Partial<Record<StructureType, (tools: Workshop) => void>> = {
  quarry, solar, battery, recycling, park,
};

export function makeStructure(type: StructureType) {
  const build = builders[type];
  if (!build) return;
  const tools = workshop();
  build(tools);
  return tools.finish();
}
