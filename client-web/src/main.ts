import { renderArt } from "./ui-art";
import { watchAccount } from "./game-account";
import * as T from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { createIsland, HEX_RADIUS } from "./island";
import {
  fitIslandCamera,
  cameraPanBounds,
  openIslandNavigation,
} from "./camera";
import { createAtmosphere } from "./atmosphere";
import { demoMapSource, isWaterTerrain, type Cell } from "./map-data";
import { axialToWorld, hexKey, hexNeighbors, islandSouthBoundary, type Axial } from "./hex";
import { forestAction, renderCells, worldApi, type ForestAction, type IslandSnapshot } from "./world-api";
import { showForestDialog } from "./forest";
import { mountMatchThree } from "./match3-ui";
import type { Warehouse } from "./match3-api";
import { mountSystemTheme } from "./theme";
import { mountHomeNavigation } from "./home-navigation";
import { penpotHomeIcons, penpotResourceIcons } from "./penpot-home-icons";
import { floodedTitle } from "./drainage";
import "@fontsource-variable/inter-tight";
import "@fontsource-variable/onest";
import "@fontsource/pt-serif/700.css";
import "./style.css";
import "./penpot-layout.css";
import "./settlement.css";
import "./technology.css";
import "./statistics.css";
import { islandApi, type Metrics } from "./island-api";

const canvas = document.querySelector<HTMLCanvasElement>("#scene")!;
const $ = (id: string) => document.getElementById(id)!;
function mountHomeHud() {
  document.querySelectorAll<HTMLImageElement>("[data-home-icon]").forEach((image) => {
    const name = image.dataset.homeIcon as keyof typeof penpotHomeIcons;
    const className = `home-art home-icon--${name}`;
    const resource = penpotResourceIcons.get(name);
    image.outerHTML = resource
      ? `<span class="${className} home-resource-art" aria-hidden="true"
          style="--art-day: url('${resource}-day.svg'); --art-night: url('${resource}-night.svg')"></span>`
      : renderArt(penpotHomeIcons[name], className);
  });
  function showWarehouse(detail: Warehouse) {
    Object.entries(detail).forEach(([resource, stock]) => {
      const element = document.querySelector<HTMLElement>(`[data-home-resource="${resource}"]`);
      if (!element) return;
      element.textContent = String(stock.amount);
      if (element.nextElementSibling) element.nextElementSibling.textContent = `/ ${stock.limit}`;
    });
  }
  window.addEventListener("match3:warehouse", event => showWarehouse((event as CustomEvent<Warehouse>).detail));
  window.addEventListener("island:statistics-unread", event => {
    const unread = typeof (event as CustomEvent<unknown>).detail === "number";
    const badge = document.querySelector<HTMLElement>(".statistics-notification");
    if (badge) badge.hidden = !unread;
    document.body.classList.toggle("statistics-alert-unread", unread);
  });
  window.addEventListener("island:economy", event => {
    const { warehouse, metrics } = (event as CustomEvent<{ warehouse?: Warehouse; metrics?: Metrics }>).detail;
    if (warehouse) showWarehouse(warehouse);
    if (metrics) {
      const happiness = document.querySelector(".home-happiness");
      const score = happiness?.querySelector("b");
      const label = happiness?.querySelector("span:not(.home-art) small");
      const meter = happiness?.querySelector<HTMLElement>("i em");
      if (score?.firstChild) score.firstChild.textContent = metrics.happiness + " ";
      if (label) label.textContent = metrics.happiness >= 75 ? "Жителям хорошо" : metrics.happiness >= 45 ? "Есть трудности" : "Жителям нужна помощь";
      if (meter) meter.style.width = metrics.happiness + "%";
    }
  });
}

function updateFloodHud(count: number) {
  const button = $("open-drain");
  button.hidden = count === 0;
  button.querySelector("[data-flood-title]")!.textContent = floodedTitle(count);
  button.querySelector("[data-flood-action]")!.textContent = count === 1
    ? "Осушить оставшуюся клетку"
    : "Начать смену по осушению";
  $("open-shifts").querySelector("[data-shifts-caption]")!.textContent = count
    ? "Добыча и осушение до 1 клетки"
    : "Добывай ресурсы в «3 в ряд»";
}

async function start() {
  mountSystemTheme();
  if (!watchAccount()) return;
  mountHomeHud();
  const preview = import.meta.env.DEV && new URLSearchParams(location.search).has("match3-preview");
  let snapshot: IslandSnapshot | undefined;
  if (!preview) {
    try {
      snapshot = await worldApi.open();
    } catch (error) {
      console.error(error);
      showError("Не удалось загрузить остров с сервера. Проверьте соединение и обновите страницу.");
      return;
    }
  }
  const openShift = mountMatchThree();
  let cells = snapshot ? renderCells(snapshot) : await demoMapSource.load();
  updateFloodHud(snapshot?.floodedCells?.length ?? 0);
  if (!snapshot) {
    const visible = new Set(cells.filter((cell) => cell.state === "visible").map(hexKey));
    cells = cells.filter((cell) => cell.state === "visible" ||
      hexNeighbors(cell).some((neighbor) => visible.has(hexKey(neighbor))));
  }
  let island = await createIsland(cells);
  let openIsland = openIslandNavigation(cells, HEX_RADIUS);
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: "high-performance",
  });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  const scene = new T.Scene();
  scene.background = new T.Color(0x9bbdb4);
  scene.add(island.root);
  const b = island.bounds;
  let span = Math.max(b.width, b.depth, b.maxHeight + 4);
  const center = island.visualBounds.getCenter(new T.Vector3());
  const camera = new T.OrthographicCamera(-10, 10, 10, -10, 0.1, span * 15);
  scene.fog = new T.Fog(0x9bbdb4, span * 4.5, span * 9);
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.12;
  controls.enableRotate = false;
  controls.screenSpacePanning = false;
  controls.mouseButtons.LEFT = T.MOUSE.PAN;
  controls.mouseButtons.RIGHT = T.MOUSE.PAN;
  controls.touches.ONE = T.TOUCH.PAN;
  controls.touches.TWO = T.TOUCH.DOLLY_PAN;
  controls.minZoom = 0.5;
  controls.maxZoom = 3;
  const raycaster = new T.Raycaster();
  const pointer = new T.Vector2();
  const placementMarker = $("placement-marker");
  const markerPoint = new T.Vector3();
  let markerCell: Cell | undefined;

  function pickCell(x: number, y: number) {
    const rect = canvas.getBoundingClientRect();
    pointer.set((x - rect.left) / rect.width * 2 - 1, 1 - (y - rect.top) / rect.height * 2);
    camera.updateMatrixWorld();
    raycaster.setFromCamera(pointer, camera);
    const hit = raycaster.intersectObjects(island.picking, false)[0];
    return hit && cells[hit.object.userData.cellIndex];
  }

  function pickPlacement(x: number, y: number) {
    const cell = pickCell(x, y);
    window.dispatchEvent(new CustomEvent("settlement:cell", { detail: cell && { q: cell.q, r: cell.r } }));
  }

  let refreshForestDialog: (() => void) | undefined;

  function inspectCell(x: number, y: number) {
    const cell = pickCell(x, y);
    if (!cell || cell.state !== "visible" || !snapshot) return;
    if (cell.flooded) return $("open-drain").click();
    if (!forestAction(cell) && !cell.sapling) return;
    if (!island.select(cells.indexOf(cell))) return;
    const position = { q: cell.q, r: cell.r };
    const refresh = showForestDialog(cell, action => changeForest(position, action), () => {
      refreshForestDialog = undefined;
      island.clearSelection();
    });
    refreshForestDialog = () => refresh(cells.find(item => item.q === position.q && item.r === position.r));
  }

  function drawPlacementMarker() {
    if (!markerCell) return;
    const { x, z } = axialToWorld(markerCell, HEX_RADIUS);
    markerPoint.set(x, markerCell.height + 0.04, z).project(camera);
    const left = (markerPoint.x + 1) * canvas.clientWidth / 2;
    const top = (1 - markerPoint.y) * canvas.clientHeight / 2;
    placementMarker.style.transform = `translate(${left}px, ${top}px) translate(-50%, -50%)`;
  }

  let tap: { id: number; x: number; y: number } | undefined;
  canvas.addEventListener("pointerdown", (event) => {
    tap = event.isPrimary && event.button === 0
      ? { id: event.pointerId, x: event.clientX, y: event.clientY }
      : undefined;
  });
  canvas.addEventListener("pointercancel", () => { tap = undefined; });
  canvas.addEventListener("pointermove", (event) => {
    if (tap && event.pointerId === tap.id && Math.hypot(event.clientX - tap.x, event.clientY - tap.y) > 8) tap = undefined;
  });
  canvas.addEventListener("pointerup", (event) => {
    const started = tap;
    tap = undefined;
    const placing = document.body.classList.contains("settlement-live-placement");
    if (!started || event.pointerId !== started.id || (!placing && !snapshot) ||
        Math.hypot(event.clientX - started.x, event.clientY - started.y) > 8) return;
    if (placing) {
      pickPlacement(event.clientX, event.clientY);
    } else inspectCell(event.clientX, event.clientY);
  });
  let navigationRevision = 0;
  function reset() {
    navigationRevision++;
    // Убираем остаточную инерцию перед восстановлением ракурса.
    controls.enableDamping = false;
    controls.update();
    const target = fitIslandCamera(
      camera,
      island.visualBounds,
      document.body.clientWidth,
      document.body.clientHeight,
      island.framingPoints,
    );
    controls.target.copy(target);
    controls.update();
    controls.enableDamping = true;
  }
  $("reset").addEventListener("click", reset);
  $("zoom-in").addEventListener("click", () => zoom(1.2));
  $("zoom-out").addEventListener("click", () => zoom(1 / 1.2));
  function zoom(factor: number) {
    camera.zoom = T.MathUtils.clamp(
      camera.zoom * factor,
      controls.minZoom,
      controls.maxZoom,
    );
    camera.updateProjectionMatrix();
  }
  canvas.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && document.body.classList.contains("settlement-live-placement")) {
      const field = document.querySelector(".settle-live .settle-spacer")?.getBoundingClientRect();
      if (field) pickPlacement(field.x + field.width / 2, field.y + field.height / 2);
    } else if (e.key === "Enter") inspectCell(canvas.clientWidth / 2, canvas.clientHeight / 2);
    else if (e.key === "+" || e.key === "=") zoom(1.2);
    else if (e.key === "-") zoom(1 / 1.2);
    else if (e.key === "Home") reset();
    else if (
      ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key)
    ) {
      const offset = new T.Vector3(
        e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : 0,
        0,
        e.key === "ArrowUp" ? -1 : e.key === "ArrowDown" ? 1 : 0,
      );
      controls.target.add(offset);
      camera.position.add(offset);
    } else return;
    e.preventDefault();
  });
  const sky = new T.HemisphereLight(0xbad9db, 0x817650, 1.45);
  scene.add(sky);
  const shoreFill = new T.DirectionalLight(0xc2d3d1, 0.65);
  shoreFill.position
    .copy(center)
    .add(new T.Vector3(span * 0.2, span * 0.12, span));
  shoreFill.target.position.copy(center);
  scene.add(shoreFill, shoreFill.target);
  const sun = new T.DirectionalLight(0xffe4ad, 3.4);
  sun.position
    .copy(center)
    .add(new T.Vector3(-span * 0.65, span * 0.85, -span * 0.45));
  sun.castShadow = true;
  sun.target.position.copy(center);
  scene.add(sun, sun.target);
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, {
    left: -span * 0.65,
    right: span * 0.65,
    top: span * 0.65,
    bottom: -span * 0.65,
    far: span * 5,
  });
  sun.shadow.normalBias = 0.025;
  sun.shadow.bias = -0.00015;
  function fogSettings(world?: IslandSnapshot) {
    return {
      southRow: world ? islandSouthBoundary : Math.max(...cells.map((cell) => cell.r)),
      exhausted: world?.generatorVersion === 2 && world.fogPreview?.length === 0,
    };
  }
  let atmosphere = createAtmosphere(cells, center, span, camera, renderer, fogSettings(snapshot));
  scene.add(atmosphere.root);
  let nightBlend = document.body.classList.contains("night") ? 1 : 0;
  let revealedCell: Axial | undefined;
  let refreshTimer: number | undefined;
  let worldQueue = Promise.resolve(true);

  function scheduleGrowth() {
    window.clearTimeout(refreshTimer);
    if (!snapshot?.saplings.length) return;
    const next = Math.min(...snapshot.saplings.map((sapling) => sapling.plantedAt + sapling.growthDurationMs));
    refreshTimer = window.setTimeout(() => updateWorld(), Math.max(4000, next - Date.now()));
  }

  function footprint(cell: Cell) {
    const terrain = isWaterTerrain(cell.type) || cell.type === "fog" ? cell.type : "land";
    return [cell.q, cell.r, terrain, cell.height, cell.state];
  }

  async function applySnapshot(next: IslandSnapshot, focus?: Axial) {
    const forestChanged = snapshot && snapshot.cells.filter(c => c.type === "forest").length
      !== next.cells.filter(c => c.type === "forest").length;
    const updated = renderCells(next);
    if (JSON.stringify(cells) !== JSON.stringify(updated)) {
      const expanded = JSON.stringify(cells.map(footprint)) !== JSON.stringify(updated.map(footprint));
      const newIsland = await createIsland(updated);
      scene.remove(island.root);
      island.dispose();
      island = newIsland;
      scene.add(island.root);
      cells = updated;

      if (expanded) {
        const { width, depth, maxHeight } = island.bounds;
        span = Math.max(width, depth, maxHeight + 4);
        island.visualBounds.getCenter(center);
        camera.far = span * 15;
        (scene.fog as T.Fog).near = span * 4.5;
        (scene.fog as T.Fog).far = span * 9;
        shoreFill.position.set(span * 0.2, span * 0.12, span).add(center);
        shoreFill.target.position.copy(center);
        sun.position.set(-span * 0.65, span * 0.85, -span * 0.45).add(center);
        sun.target.position.copy(center);
        Object.assign(sun.shadow.camera, { left: -span * 0.65, right: span * 0.65, top: span * 0.65, bottom: -span * 0.65, far: span * 5 });
        sun.shadow.camera.updateProjectionMatrix();
        scene.remove(atmosphere.root);
        atmosphere.dispose();
        atmosphere = createAtmosphere(cells, center, span, camera, renderer, fogSettings(next));
        scene.add(atmosphere.root);
        openIsland = openIslandNavigation(cells, HEX_RADIUS);
        resize();
      }
    }

    snapshot = next;
    refreshForestDialog?.();
    if (forestChanged) {
      // Счастье зависит от числа открытых лесов. Посадка до созревания его не меняет.
      void islandApi.settlement().then(detail => {
        if (snapshot === next) window.dispatchEvent(new CustomEvent("island:economy", { detail }));
      }).catch(() => { /* Следующее открытие поселения обновит показатели. */ });
    }
    updateFloodHud(next.floodedCells?.length ?? 0);
    window.dispatchEvent(new Event("settlement:map-updated"));
    const destination = focus ?? revealedCell;
    if (destination) {
      const index = cells.findIndex((cell) => hexKey(cell) === hexKey(destination));
      if (index >= 0 && island.select(index)) revealedCell = destination;
    }
  }

  function changeForest(position: Axial, action: ForestAction) {
    const task = worldQueue.then(async () => {
      if (!snapshot) return false;
      const { world, changed } = await worldApi.changeForest(snapshot, position, action);
      await applySnapshot(world);
      return changed;
    });
    worldQueue = task.catch(() => false).finally(scheduleGrowth);
    return task;
  }

  function updateWorld(focus?: Axial) {
    if (!snapshot) return Promise.resolve(false);
    worldQueue = worldQueue.then(async () => {
      try {
        await applySnapshot(await worldApi.load(), focus);
        return true;
      } catch (error) {
        console.error("Не удалось обновить карту острова", error);
        return false;
      } finally {
        scheduleGrowth();
      }
    });
    return worldQueue;
  }

  mountHomeNavigation(openShift, {
    cells: () => cells,
    preview(position, status) {
      island.clearSelection();
      markerCell = position && cells.find(cell => hexKey(cell) === hexKey(position));
      placementMarker.hidden = !markerCell;
      placementMarker.dataset.status = status ?? "ready";
      drawPlacementMarker();
    },
    refresh: () => updateWorld(),
  });
  window.addEventListener("island:world-changed", event => updateWorld((event as CustomEvent<Axial>).detail));
  scheduleGrowth();
  window.addEventListener("match3:cell-revealed", (event) => {
    revealedCell = (event as CustomEvent<Axial>).detail;
    updateWorld(revealedCell);
  });
  window.addEventListener("match3:world-changed", () => updateWorld());
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) updateWorld();
  });

  let viewWidth = 0, viewHeight = 0;
  function resize(force = true) {
    const { clientWidth: width, clientHeight: height } = document.body;
    if (!width || !height || (!force && width === viewWidth && height === viewHeight)) return;
    viewWidth = width;
    viewHeight = height;
    // CSS задаёт общий размер карты и интерфейса. Меняем только буфер WebGL.
    renderer.setSize(width, height, false);
    reset();
    atmosphere.fog.resize();
  }
  let resizeFrame = 0;
  function scheduleResize() {
    tap = undefined;
    if (resizeFrame) return;
    resizeFrame = requestAnimationFrame(() => {
      resizeFrame = 0;
      resize(false);
    });
  }
  new ResizeObserver(scheduleResize).observe(document.body);
  window.addEventListener("resize", scheduleResize);
  window.visualViewport?.addEventListener("resize", scheduleResize);
  screen.orientation?.addEventListener("change", scheduleResize);
  resize();
  const dayBackground = new T.Color(0x9bbdb4),
    nightBackground = new T.Color(0x172d49);
  const daySun = new T.Color(0xffe4ad),
    nightSun = new T.Color(0xa3c5ff);
  const previousTarget = new T.Vector3(),
    targetCorrection = new T.Vector3();
  const clock = new T.Clock();
  let panCache:
    | {
        revision: number;
        zoom: number;
        aspect: number;
        targetX: number;
        limits: ReturnType<typeof cameraPanBounds>;
      }
    | undefined;
  renderer.setAnimationLoop(() => {
    const dt = Math.min(clock.getDelta(), 0.1);
    const { classList } = document.body;
    if (classList.contains("match3-open") ||
        (classList.contains("home-section-open") && !classList.contains("settlement-live-placement"))) return;
    const night = document.body.classList.contains("night");
    nightBlend = T.MathUtils.damp(nightBlend, night ? 1 : 0, 2, dt);
    (scene.background as T.Color)
      .copy(dayBackground)
      .lerp(nightBackground, nightBlend);
    (scene.fog as T.Fog).color.copy(scene.background as T.Color);
    sun.color.copy(daySun).lerp(nightSun, nightBlend);
    sun.intensity = T.MathUtils.lerp(3.4, 1.2, nightBlend);
    shoreFill.intensity = T.MathUtils.lerp(0.65, 0.2, nightBlend);
    sky.intensity = T.MathUtils.lerp(1.45, 0.6, nightBlend);
    renderer.toneMappingExposure = T.MathUtils.lerp(1.08, 0.95, nightBlend);
    atmosphere.update(clock.elapsedTime, nightBlend);
    island.updateFloodColors(nightBlend);
    controls.update();
    previousTarget.copy(controls.target);
    const aspect = camera.right - camera.left;
    if (
      !panCache ||
      panCache.revision !== navigationRevision ||
      panCache.zoom !== camera.zoom ||
      panCache.aspect !== aspect ||
      Math.abs(panCache.targetX - controls.target.x) > 0.5
    ) {
      panCache = {
        revision: navigationRevision,
        zoom: camera.zoom,
        aspect,
        targetX: controls.target.x,
        limits: cameraPanBounds(
          camera,
          controls.target,
          openIsland,
          atmosphere.fog.region,
        ),
      };
    }
    const limits = panCache.limits;
    controls.target.x = T.MathUtils.clamp(
      controls.target.x,
      limits.minX,
      limits.maxX,
    );
    controls.target.z = T.MathUtils.clamp(
      controls.target.z,
      limits.minZ,
      limits.maxZ,
    );
    controls.target.y = center.y;
    camera.position.add(
      targetCorrection.copy(controls.target).sub(previousTarget),
    );
    if (markerCell) {
      camera.updateMatrixWorld();
      drawPlacementMarker();
    }
    atmosphere.fog.render(scene);
  });
  $("loading").hidden = true;
  canvas.dataset.ready = "true";
  canvas.addEventListener("webglcontextlost", (e) => {
    e.preventDefault();
    renderer.setAnimationLoop(null);
    showError(
      "Графика приостановлена. Перезагрузите страницу, чтобы вернуться на остров.",
    );
  });
}
function showError(message: string) {
  $("loading").hidden = true;
  $("error").textContent = message;
  $("error").hidden = false;
}
start().catch((error) => {
  console.error(error);
  showError(
    "Не удалось открыть остров. Проверьте соединение и поддержку WebGL 2, затем перезагрузите страницу.",
  );
});
