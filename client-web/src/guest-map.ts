import * as T from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { createAtmosphere } from "./atmosphere";
import { fitIslandCamera } from "./camera";
import { axialToWorld, islandSouthBoundary } from "./hex";
import { createIsland, HEX_RADIUS } from "./island";
import type { IslandVisit } from "./island-api";
import { renderCells } from "./world-api";

// У гостя отдельная сцена. У неё есть только управление камерой.
export async function guestMap(visit: IslandVisit) {
  const cells = renderCells(visit);
  const island = await createIsland(cells);
  const renderer = new T.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  const canvas = renderer.domElement;
  canvas.className = "guest-canvas";
  canvas.setAttribute("aria-label", "Карта острова " + visit.island.name);
  const scene = new T.Scene();
  const center = island.visualBounds.getCenter(new T.Vector3());
  const span = island.visualBounds.getSize(new T.Vector3()).length();
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, span * 12);
  const sky = new T.HemisphereLight(0xe1f2ff, 0xb5a576, 1.6);
  const sun = new T.DirectionalLight(0xffe4ad, 3.2);
  sun.position.set(-6, 9, -4);
  const sea = createAtmosphere(cells, center, span, camera, renderer, { southRow: islandSouthBoundary });
  scene.add(island.root, sky, sun, sea.root);
  const controls = new OrbitControls(camera, canvas);
  controls.enableRotate = false;
  controls.mouseButtons.LEFT = T.MOUSE.PAN;
  controls.touches.ONE = T.TOUCH.PAN;
  controls.touches.TWO = T.TOUCH.DOLLY_PAN;
  controls.minZoom = 0.85;
  controls.maxZoom = 5;
  controls.screenSpacePanning = false;

  const visible = cells.filter(cell => cell.type !== "water");
  const town = visible.find(cell => cell.building === "townHall") ?? visible[0];
  const coast = visible.reduce((left, cell) =>
    axialToWorld(cell, HEX_RADIUS).x < axialToWorld(left, HEX_RADIUS).x ? cell : left, town);
  let view: "overview" | "visit" | "visit-west" = "overview";
  let frame = 0;
  function render() {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      const night = document.body.classList.contains("night");
      scene.background = new T.Color(night ? 0x172d49 : 0x9bbdb4);
      sun.intensity = night ? 1.25 : 3.2;
      sky.intensity = night ? 0.75 : 1.6;
      island.updateFloodColors(Number(night));
      sea.update(0, Number(night));
      sea.fog.render(scene);
    });
  }
  function fit() {
    const width = canvas.clientWidth, height = canvas.clientHeight;
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    fitIslandCamera(camera, island.visualBounds, width, height, island.framingPoints);
    controls.target.copy(center);
    controls.enabled = view !== "overview";
    canvas.style.touchAction = controls.enabled ? "none" : "pan-y";
    if (controls.enabled) {
      const point = axialToWorld(view === "visit-west" ? coast : town, HEX_RADIUS);
      const offset = new T.Vector3(point.x - center.x, 0, point.z - center.z);
      controls.target.add(offset);
      camera.position.add(offset);
      camera.zoom = view === "visit-west" ? 2 : 1.45;
      camera.updateProjectionMatrix();
    }
    controls.update();
    sea.fog.resize();
    render();
  }
  controls.addEventListener("change", () => {
    const target = controls.target;
    const x = T.MathUtils.clamp(target.x, island.visualBounds.min.x, island.visualBounds.max.x);
    const z = T.MathUtils.clamp(target.z, island.visualBounds.min.z, island.visualBounds.max.z);
    camera.position.x += x - target.x;
    camera.position.z += z - target.z;
    target.set(x, target.y, z);
    render();
  });
  const resize = new ResizeObserver(fit);
  resize.observe(canvas);
  const theme = new MutationObserver(render);
  theme.observe(document.body, { attributes: true, attributeFilter: ["class"] });
  return {
    attach(container: HTMLElement, next: typeof view) {
      view = next;
      container.replaceChildren(canvas);
      fit();
    },
    dispose() {
      resize.disconnect();
      theme.disconnect();
      cancelAnimationFrame(frame);
      controls.dispose();
      sea.dispose();
      island.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}
