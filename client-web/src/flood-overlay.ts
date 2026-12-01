import * as T from "three";
import { axialToWorld, hexDirections, hexKey, hexNeighbors } from "./hex";
import type { Cell } from "./map-data";

/** Слои «Подтопление · Вода, пена и швы» в Penpot. */
const layers = {
  water: { day: 0x209da8, night: 0x226f84, opacity: 0.79 },
  foam: { day: 0xdaffec, night: 0xa8eee3, opacity: 0.92, stroke: 1.55 },
  seam: { day: 0x1b6574, night: 0x103b50, opacity: 0.78, stroke: 1.25 },
} as const;
// Ширина одиночного гекса на макете используется для пересчёта обводки.
const designHexWidth = 56;
const waterDepth = 0.12;

export function createFloodOverlay(cells: Cell[], radius: number, root: T.Group) {
  const flooded = new Map(cells.filter((cell) => cell.flooded).map((cell) => [hexKey(cell), cell]));
  if (!flooded.size) return;
  const levels = new Map<string, number>();
  const walked = new Set<string>();
  for (const [key, start] of flooded) {
    if (walked.has(key)) continue;
    const connected = [start];
    walked.add(key);
    let top = start.height;
    for (const cell of connected) {
      for (const neighbor of hexNeighbors(cell)) {
        const neighborKey = hexKey(neighbor);
        const next = flooded.get(neighborKey);
        if (!next || walked.has(neighborKey)) continue;
        connected.push(next);
        walked.add(neighborKey);
        top = Math.max(top, next.height);
      }
    }
    for (const cell of connected) levels.set(hexKey(cell), top + waterDepth);
  }

  const materials = Object.values(layers).map(({ day, night, opacity }) => ({
    day: new T.Color(day),
    night: new T.Color(night),
    mesh: new T.MeshBasicMaterial({ color: day, transparent: true, opacity, depthWrite: false, toneMapped: false, side: T.DoubleSide }),
  }));
  const surface = new T.CircleGeometry(radius, 6).rotateZ(Math.PI / 2).rotateX(-Math.PI / 2);
  const foam: number[] = [], seams: number[] = [];
  for (const [key, cell] of flooded) {
    const { x, z } = axialToWorld(cell, radius);
    const y = levels.get(key)! + 0.003;
    hexDirections.forEach(([q, r], edge) => {
      const shared = flooded.has(hexKey({ q: cell.q + q, r: cell.r + r }));
      if (shared && edge >= 3) return;
      const direction = axialToWorld({ q, r });
      const heading = Math.atan2(direction.x, direction.z);
      const offset = (shared ? layers.seam.stroke : layers.foam.stroke) / designHexWidth;
      const point = (angle: number, scale: number) => [
        x + Math.sin(angle) * radius * scale, y, z + Math.cos(angle) * radius * scale,
      ];
      const start = heading - Math.PI / 6, end = heading + Math.PI / 6;
      const a = point(start, 1 - offset), b = point(end, 1 - offset);
      const c = point(end, 1 + offset), d = point(start, 1 + offset);
      (shared ? seams : foam).push(...a, ...b, ...c, ...a, ...c, ...d);
    });
  }
  [foam, seams].forEach((vertices, index) => {
    const geometry = new T.BufferGeometry();
    geometry.setAttribute("position", new T.Float32BufferAttribute(vertices, 3));
    const mesh = new T.Mesh(geometry, materials[index + 1].mesh);
    mesh.renderOrder = 4;
    root.add(mesh);
  });

  return {
    addSurface(cell: Cell, tile: T.Group, props: T.Group) {
      const level = levels.get(hexKey(cell))! - cell.height;
      if (props.children.length) {
        props.updateWorldMatrix(true, true);
        const bounds = new T.Box3().setFromObject(props);
        const center = tile.getWorldPosition(new T.Vector3());
        const reachX = Math.max(center.x - bounds.min.x, bounds.max.x - center.x);
        const reachZ = Math.max(center.z - bounds.min.z, bounds.max.z - center.z);
        const footprint = Math.hypot(reachX, reachZ);
        const inset = footprint > 0 ? Math.min(1, radius * 0.77 / footprint) : 1;
        props.scale.x = inset;
        props.scale.z = inset;
        const base = bounds.min.y - center.y, top = bounds.max.y - center.y;
        if (top > level - 0.02 && top > base) {
          const compression = Math.max(0.01, level - 0.02 - base) / (top - base);
          props.scale.y = compression;
          props.position.y = base * (1 - compression);
        }
      }
      const mesh = new T.Mesh(surface, materials[0].mesh);
      mesh.position.y = level;
      mesh.renderOrder = 3;
      tile.add(mesh);
    },
    setTheme(night: number) {
      for (const material of materials) material.mesh.color.copy(material.day).lerp(material.night, night);
    },
  };
}
