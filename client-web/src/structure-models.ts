import * as T from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { StructureType } from "./map-data";

const iron = 0x3e4750, steel = 0x8d9fa6, stone = 0xadbbbd, limestone = 0xe4d6bd;
const oak = 0x9d5436, timber = 0x673328, plank = 0xc17c50, brass = 0xf5ad42;
const tile = 0xd32632, ridge = 0x941a2a, plaster = 0xffeac8, jade = 0x008257;
const sides = [-1, 1];
type Point = [number, number, number];

// Как на палитре KayKit, низ каждой детали темнее верхней кромки.
// Цвет запекаем в вершины, все части постройки используют один материал.
function workshop() {
  const parts: T.BufferGeometry[] = [];
  function part(shape: T.BufferGeometry, color: number, x: number, y: number, z: number, shade = 0.64) {
    const geometry = shape.index ? shape.toNonIndexed() : shape;
    const positions = geometry.getAttribute("position");
    const colors = new Float32Array(positions.count * 3);
    const tint = new T.Color(color);
    geometry.computeBoundingBox();
    const { min, max } = geometry.boundingBox!;
    for (let i = 0; i < positions.count; i++) {
      const t = (positions.getY(i) - min.y) / (max.y - min.y || 1);
      const light = T.MathUtils.lerp(shade, 1, t);
      colors[i * 3] = tint.r * light;
      colors[i * 3 + 1] = tint.g * light;
      colors[i * 3 + 2] = tint.b * light;
    }
    geometry.setAttribute("color", new T.BufferAttribute(colors, 3));
    geometry.deleteAttribute("uv");
    geometry.translate(x, y, z);
    parts.push(geometry);
  }
  function box(color: number, x: number, y: number, z: number, w: number, h: number, d: number) {
    part(new T.BoxGeometry(w, h, d), color, x, y, z);
  }
  function drum(color: number, x: number, y: number, z: number, r: number, h: number, top = r, n = 8) {
    part(new T.CylinderGeometry(top, r, h, n).rotateY(Math.PI / n), color, x, y, z);
  }
  function beam(color: number, from: Point, to: Point, width: number, depth = width) {
    const a = new T.Vector3(...from), b = new T.Vector3(...to);
    const direction = b.clone().sub(a);
    const length = direction.length();
    const rotation = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), direction.normalize());
    const center = a.lerp(b, 0.5);
    part(new T.BoxGeometry(width, length, depth).applyQuaternion(rotation),
      color, center.x, center.y, center.z);
  }
  function pin(color: number, x: number, y: number, z: number, r: number, length: number) {
    part(new T.CylinderGeometry(r, r, length, 8).rotateX(Math.PI / 2), color, x, y, z);
  }
  function slab(color: number, x: number, y: number, z: number, w: number, h: number, d: number, cut = 0.08) {
    const a = w / 2, b = d / 2;
    const profile = new T.Shape([
      [-a + cut, -b], [a - cut, -b], [a, cut - b], [a, b - cut],
      [a - cut, b], [cut - a, b], [-a, b - cut], [-a, cut - b],
    ].map(([u, v]) => new T.Vector2(u, v)));
    const shape = new T.ExtrudeGeometry(profile, { depth: h, bevelEnabled: false });
    part(shape.rotateX(-Math.PI / 2), color, x, y - h / 2, z);
  }
  function finish() {
    const mesh = new T.Mesh(mergeGeometries(parts), new T.MeshStandardMaterial({
      vertexColors: true, flatShading: true, roughness: 0.85,
    }));
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  }
  return { box, drum, part, beam, pin, slab, finish };
}

type Workshop = ReturnType<typeof workshop>;

function barrel({ drum }: Workshop, x: number, z: number) {
  drum(oak, x, 0.09, z, 0.12, 0.18, 0.145);
  drum(plank, x, 0.26, z, 0.145, 0.16, 0.12);
  for (const y of [0.07, 0.27]) drum(iron, x, y, z, 0.137, 0.04);
  drum(timber, x, 0.344, z, 0.104, 0.014);
  drum(oak, x, 0.352, z, 0.09, 0.01);
}

function quarry(tools: Workshop) {
  const { slab, drum, box, beam, pin, part } = tools;
  // Ступени выработки и сколы породы за подъёмником.
  for (const [x, z, r, h] of [
    [-0.6, -0.31, 0.34, 0.61], [-0.24, -0.46, 0.38, 0.91],
    [0.18, -0.44, 0.32, 0.68], [0.53, -0.38, 0.31, 0.46],
    [0.71, -0.16, 0.21, 0.27], [0.08, -0.15, 0.29, 0.38],
  ]) {
    drum(0x7a858a, x, h * 0.45, z, r, h * 0.9, r * 0.91, 6);
    drum(stone, x, h * 0.95, z, r * 0.91, h * 0.1, r * 0.68, 6);
  }
  for (const [x, z, r] of [[-0.67, 0, 0.16], [0.76, 0.12, 0.13], [0.62, 0, 0.19], [0.1, 0.2, 0.1]]) {
    part(new T.DodecahedronGeometry(r), steel, x, r * 0.6, z);
  }
  // Деревянная стрела, ворот с рукояткой и подвешенный блок.
  slab(steel, -0.38, 0.12, 0.15, 0.48, 0.24, 0.44);
  box(oak, -0.38, 0.96, 0.15, 0.17, 1.53, 0.17);
  beam(plank, [-0.64, 1.48, 0.15], [0.73, 1.67, 0.15], 0.15);
  beam(oak, [-0.38, 0.86, 0.15], [0.28, 1.59, 0.15], 0.12);
  for (const y of [0.31, 1.43, 1.68]) box(iron, -0.38, y, 0.15, 0.2, 0.074, 0.2);
  pin(iron, -0.38, 0.68, 0.27, 0.155, 0.26);
  pin(plank, -0.38, 0.68, 0.41, 0.115, 0.04);
  beam(iron, [-0.38, 0.68, 0.44], [-0.49, 0.56, 0.44], 0.05);
  pin(brass, -0.49, 0.56, 0.49, 0.038, 0.12);
  beam(timber, [-0.38, 0.68, 0.28], [-0.38, 1.59, 0.28], 0.03);
  beam(timber, [-0.38, 1.59, 0.28], [0.52, 1.75, 0.28], 0.03);
  pin(iron, 0.52, 1.63, 0.23, 0.126, 0.15);
  pin(brass, 0.52, 1.63, 0.315, 0.052, 0.035);
  beam(timber, [0.63, 1.65, 0.28], [0.63, 1.01, 0.28], 0.035);
  pin(iron, 0.63, 1, 0.28, 0.06, 0.07);
  slab(limestone, 0.63, 0.68, 0.28, 0.43, 0.25, 0.36, 0.045);
  for (const s of sides) {
    const x = 0.63 + s * 0.13;
    beam(timber, [0.63, 1, 0.28], [x, 0.81, 0.28], 0.028);
    box(oak, x, 0.68, 0.28, 0.04, 0.27, 0.38);
    slab(stone, 0.28 + s * 0.19, 0.095, 0.52, 0.36, 0.19, 0.31, 0.035);
  }
  slab(limestone, 0.26, 0.275, 0.5, 0.36, 0.17, 0.32, 0.035);
  barrel(tools, -0.62, 0.42);
}

function solar({ slab, part, box, beam, pin }: Workshop) {
  // Два ряда на разной высоте, у каждого своя наклонная рама.
  const angle = 0.55, sin = Math.sin(angle), cos = Math.cos(angle);
  for (const row of sides) {
    const z = row * 0.37, y = row < 0 ? 0.86 : 0.54;
    for (const s of sides) {
      const x = s * 0.58;
      slab(steel, x, 0.08, z, 0.32, 0.16, 0.5, 0.055);
      box(oak, x, (y + 0.1) / 2, z, 0.12, y - 0.1, 0.14);
      box(iron, x, 0.21, z, 0.144, 0.08, 0.16);
      beam(plank, [x, 0.24, z], [x, y + 0.07, z - 0.245], 0.075);
      beam(timber, [x, 0.23, z], [x - s * 0.27, y - 0.06, z], 0.075);
    }
    box(iron, 0, y - 0.1, z, 1.46, 0.1, 0.14);
    function panel(color: number, x: number, v: number, offset: number, w: number, d: number, h: number) {
      part(new T.BoxGeometry(w, h, d).rotateX(angle), color, x,
        y - sin * v + cos * offset, z + cos * v + sin * offset, 0.47);
    }
    panel(iron, 0, 0, 0, 1.72, 0.79, 0.1);
    panel(stone, 0, 0, 0.053, 1.68, 0.75, 0.035);
    for (const s of sides) {
      for (let i = -2; i <= 2; i++) {
        const blue = s < 0 ? 0x4298c8 : 0x295ca8;
        panel(blue, i * 0.32, s * 0.17, 0.077, 0.3, 0.318, 0.025);
      }
      panel(brass, s * 0.823, 0, 0.074, 0.048, 0.76, 0.048);
    }
  }
  // Латунная ступица в виде солнца на распределительной коробке.
  slab(timber, 0, 0.17, 0.58, 0.44, 0.34, 0.28, 0.04);
  box(oak, 0, 0.17, 0.729, 0.38, 0.28, 0.03);
  for (let i = 0; i < 4; i++) {
    part(new T.BoxGeometry(0.245, 0.034, 0.022).rotateZ(i * Math.PI / 4), brass, 0, 0.17, 0.75);
  }
  pin(brass, 0, 0.17, 0.77, 0.078, 0.048);
}

function battery({ slab, box, drum, part, beam, pin }: Workshop) {
  slab(iron, 0, 0.09, 0, 1.78, 0.18, 1.16, 0.18);
  slab(steel, 0, 0.2, 0, 1.7, 0.08, 1.1, 0.16);
  // Парные накопители в медных обоймах с перемычкой и изоляторами.
  for (const s of sides) {
    const x = s * 0.408;
    drum(iron, x, 0.32, 0, 0.42, 0.16, 0.39, 12);
    drum(0x468d85, x, 0.74, 0, 0.359, 0.78, 0.359, 12);
    for (const y of [0.42, 1.055]) {
      drum(oak, x, y, 0, 0.396, 0.095, 0.396, 12);
      drum(0xee9a4a, x, y + 0.035, 0, 0.401, 0.045, 0.401, 12);
    }
    for (const side of sides) {
      box(iron, x + side * 0.208, 0.74, 0.28, 0.044, 0.59, 0.062);
      box(iron, x + side * 0.208, 0.74, -0.28, 0.044, 0.59, 0.062);
    }
    drum(iron, x, 1.145, 0, 0.385, 0.1, 0.36, 12);
    drum(0xd5783c, x, 1.25, 0, 0.36, 0.12, 0.24, 12);
    drum(brass, x, 1.315, 0, 0.24, 0.032, 0.215, 12);
    drum(plaster, x, 1.38, 0, 0.128, 0.12);
    drum(s < 0 ? tile : iron, x, 1.485, 0, 0.145, 0.112, 0.124);
    drum(steel, x, 1.555, 0, 0.08, 0.04);
    beam(iron, [x, 1.48, 0], [x * 0.53, 1.66, 0], 0.072);
    pin(iron, x, 0.745, 0.352, 0.205, 0.049);
    pin(0x193c3d, x, 0.745, 0.38, 0.165, 0.023);
    const bolt = new T.Shape([
      [0.031, 0.15], [-0.104, -0.012], [-0.016, -0.012],
      [-0.04, -0.15], [0.107, 0.029], [0.019, 0.029],
    ].map(([u, v]) => new T.Vector2(u, v)));
    part(new T.ExtrudeGeometry(bolt, { depth: 0.027, bevelEnabled: false }), brass, x, 0.745, 0.392);
    for (let i = 0; i < 3; i++) box(0xa5db51, x + (i - 1) * 0.11, 0.135, 0.587, 0.08, 0.052, 0.028);
  }
  box(iron, 0, 1.66, 0, 0.464, 0.072, 0.072);
  box(brass, 0, 1.66, 0, 0.146, 0.098, 0.098);
}

function recycling(tools: Workshop) {
  const { slab, box, beam, part, pin } = tools;
  slab(steel, 0, 0.105, -0.23, 1.52, 0.21, 0.96);
  box(plaster, 0, 0.59, -0.23, 1.34, 0.82, 0.8);
  const gable = new T.Shape([new T.Vector2(-0.68, 0), new T.Vector2(0, 0.51), new T.Vector2(0.68, 0)]);
  part(new T.ExtrudeGeometry(gable, { depth: 0.8, bevelEnabled: false }), plaster, 0, 0.985, -0.63);
  for (const s of sides) {
    const x = 0.67 * s;
    for (const z of [-0.63, 0.17]) box(oak, x, 0.6, z, 0.095, 0.88, 0.095);
    box(timber, x, 0.96, -0.23, 0.14, 0.12, 1);
    box(oak, x, 0.29, -0.23, 0.09, 0.11, 0.83);
    box(timber, x, 0.64, -0.23, 0.077, 0.4, 0.4);
    for (const offset of sides) {
      box(brass, x + 0.04 * s, 0.64, -0.23 + offset * 0.078, 0.02, 0.28, 0.115);
    }
    box(plank, x, 0.43, -0.23, 0.2, 0.065, 0.48);
    // Красная черепица с нахлёстом, конёк и резные торцы стропил.
    for (let i = 0; i < 3; i++) {
      const dx = 0.146 + i * 0.269;
      part(new T.BoxGeometry(0.384, 0.083, 1.144).rotateZ(-s * 0.635),
        [0xe73836, tile, 0xc51c2e][i], s * dx, 1.56 - dx * 0.737 - i * 0.013, -0.23);
    }
    for (const z of [-0.795, 0.335]) {
      beam(oak, [0, 1.5, z], [s * 0.862, 0.86, z], 0.096, 0.11);
    }
    box(timber, s * 0.8, 0.88, -0.23, 0.096, 0.112, 1.25);
  }
  box(ridge, 0, 1.56, -0.23, 0.156, 0.112, 1.2);
  box(tile, 0, 1.612, -0.23, 0.128, 0.05, 1.23);
  box(steel, -0.49, 1.35, -0.48, 0.238, 0.7, 0.245);
  box(stone, -0.49, 1.7, -0.48, 0.31, 0.105, 0.31);
  box(iron, -0.49, 1.756, -0.48, 0.186, 0.015, 0.186);

  box(oak, 0, 0.96, 0.198, 1.37, 0.1, 0.11);
  box(oak, 0, 1.21, 0.2, 0.108, 0.47, 0.1);
  box(timber, 0, 0.48, 0.194, 0.84, 0.83, 0.08);
  for (let i = -2; i <= 2; i++) box(oak, i * 0.147, 0.48, 0.242, 0.135, 0.704, 0.043);
  pin(timber, 0, 1.046, 0.315, 0.293, 0.16);
  pin(jade, 0, 1.046, 0.404, 0.256, 0.036);
  for (let i = 0; i < 3; i++) {
    const angle = i * Math.PI * 2 / 3;
    const arrow = new T.Shape([
      [-0.105, -0.081], [0.044, -0.081], [0.044, -0.041],
      [0.138, -0.108], [0.044, -0.176], [0.044, -0.137], [-0.105, -0.137],
    ].map(([u, v]) => new T.Vector2(u, v)));
    part(new T.ExtrudeGeometry(arrow, { depth: 0.02, bevelEnabled: false }).rotateZ(angle),
      plaster, 0, 1.046, 0.423);
  }
  // Открытые баки с цветными бортами и отсортированным сырьём.
  for (const [i, paint] of [0x287fc3, jade, brass].entries()) {
    const x = (i - 1) * 0.49;
    slab(iron, x, 0.067, 0.51, 0.411, 0.134, 0.39, 0.04);
    slab(paint, x, 0.263, 0.51, 0.38, 0.335, 0.356, 0.04);
    slab(paint, x, 0.441, 0.51, 0.438, 0.065, 0.422, 0.055);
    slab(iron, x, 0.475, 0.51, 0.348, 0.012, 0.332, 0.044);
    box(plaster, x, 0.283, 0.692, 0.159, 0.062, 0.02);
    const scrap = [stone, 0x96cc99, plank][i];
    part(new T.BoxGeometry(0.155, 0.14, 0.13).rotateZ(0.4), scrap, x - 0.055, 0.5, 0.5);
    part(new T.BoxGeometry(0.11, 0.1, 0.145).rotateX(-0.3), scrap, x + 0.085, 0.49, 0.55);
  }
}

function park({ box, part, drum }: Workshop) {
  // Мощёная площадь, каскадный фонтан и четыре струи.
  drum(0xb09874, 0, 0.028, 0, 0.89, 0.056, 0.85, 12);
  drum(limestone, 0, 0.08, 0.094, 0.56, 0.067, 0.52, 12);
  drum(steel, 0, 0.162, 0.094, 0.463, 0.118, 0.506, 12);
  drum(stone, 0, 0.244, 0.094, 0.535, 0.063, 0.535, 12);
  drum(0x28bcd3, 0, 0.272, 0.094, 0.465, 0.02, 0.46, 12);
  drum(limestone, 0, 0.427, 0.094, 0.124, 0.29, 0.078);
  drum(stone, 0, 0.568, 0.094, 0.118, 0.116, 0.253);
  drum(limestone, 0, 0.641, 0.094, 0.27, 0.048);
  drum(0x56cfe3, 0, 0.667, 0.094, 0.224, 0.02);
  drum(0x76dcf3, 0, 0.762, 0.094, 0.068, 0.19, 0.025);
  part(new T.IcosahedronGeometry(0.064), 0xa8eeff, 0, 0.87, 0.094);
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2 + 0.39;
    const x = Math.sin(a), z = Math.cos(a);
    part(new T.BoxGeometry(0.06, 0.056, 0.109).rotateY(a), 0x69dbed, x * 0.246, 0.656, 0.094 + z * 0.246);
    drum(0x69dbed, x * 0.28, 0.473, 0.094 + z * 0.28, 0.022, 0.39, 0.035, 6);
    drum(0xb0edee, x * 0.28, 0.285, 0.094 + z * 0.28, 0.068, 0.018, 0.049, 6);
  }
  for (const [x, z, h] of [[-0.58, -0.27, 0.97], [-0.12, -0.59, 1.35], [0.41, -0.51, 1.09]]) {
    drum(oak, x, 0.23, z, 0.088, 0.46, 0.05);
    for (const [i, color] of [0x006545, jade, 0x13a461].entries()) {
      drum(color, x, h * (0.445 + i * 0.177), z, 0.316 - i * 0.046, h * 0.41, 0.018, 7);
    }
  }
  for (const s of sides) {
    const x = s * 0.636;
    for (let i = 0; i < 3; i++) {
      const z = 0.056 + i * 0.172;
      part(new T.DodecahedronGeometry(0.16), i % 2 ? 0x6ea431 : 0x519530, x, 0.153, z);
      part(new T.IcosahedronGeometry(0.062), [tile, brass, plaster][i], x, 0.313, z);
    }
    box(iron, 0.218 * s, 0.134, 0.69, 0.053, 0.238, 0.189);
    box(iron, 0.218 * s, 0.28, 0.772, 0.04, 0.26, 0.045);
  }
  for (const z of [0.65, 0.738]) box(plank, 0, 0.242, z, 0.58, 0.05, 0.079);
  box(oak, 0, 0.368, 0.778, 0.593, 0.105, 0.046);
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

export function fitStructure(model: T.Group | T.Mesh, hexRadius: number) {
  const bounds = new T.Box3().setFromObject(model);
  const size = bounds.getSize(new T.Vector3());
  const center = bounds.getCenter(new T.Vector3());
  let factor = Math.min(1.82 / Math.max(size.x, size.z), 2.65 / size.y);

  // Для собственных мешей ограничиваем и диагональ. Углы крыши и рам
  // должны оставаться во вписанной окружности при любом повороте клетки.
  if (model instanceof T.Mesh) {
    const positions = model.geometry.getAttribute("position");
    let radiusSq = 0;
    for (let i = 0; i < positions.count; i++) {
      const x = positions.getX(i) - center.x, z = positions.getZ(i) - center.z;
      radiusSq = Math.max(radiusSq, x * x + z * z);
    }
    factor = Math.min(factor, hexRadius * Math.cos(Math.PI / 6) * 0.98 / Math.sqrt(radiusSq));
  }
  const group = new T.Group();
  group.scale.setScalar(factor);
  model.position.sub(new T.Vector3(center.x, bounds.min.y, center.z));
  group.add(model);
  return group;
}
