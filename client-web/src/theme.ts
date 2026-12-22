/** Цвет страницы и системных зон браузера соответствует текущему экрану. */
export function syncBrowserTheme() {
  const night = document.body.classList.contains("night");
  const inSection = document.body.classList.contains("match3-open")
    || document.body.classList.contains("home-section-open");
  const inRating = document.body.classList.contains("statistics-open")
    && document.querySelector("#statistics")?.getAttribute("data-view") === "rating";
  // У верхней кромки карты виден туман после цветокоррекции WebGL.
  const fogColor = night ? "#8fa5b1" : "#d4dbd8";
  const sectionColor = night ? "#0d202b" : "#f1f5ef";
  const color = inRating
    ? getComputedStyle(document.body).getPropertyValue("--rating-ocean-top").trim() || sectionColor
    : inSection
    ? sectionColor
    : fogColor;
  const scheme = night ? "dark" : "light";
  document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')?.setAttribute("content", color);
  document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]')?.setAttribute("content", scheme);
  document.documentElement.style.backgroundColor = color;
  document.body.style.backgroundColor = color;
  document.documentElement.style.colorScheme = scheme;
}

function mountStatusBar() {
  const edge = document.getElementById("app-status-bar");
  if (!edge) return;
  // При запуске с домашнего экрана iOS может не сообщать display-mode.
  const ios = navigator as Navigator & { standalone?: boolean };
  const installed = window.matchMedia("(display-mode: standalone), (display-mode: fullscreen)");
  let frame = 0;
  const syncAppMode = () => {
    cancelAnimationFrame(frame);
    const iosApp = ios.standalone === true || (installed.matches && CSS.supports("-webkit-touch-callout", "none"));
    document.documentElement.classList.toggle("ios-web-app", iosApp);
    if (!iosApp || document.hidden) return;
    // При запуске и возврате из фона WebKit иногда пропускает уже закреплённый
    // элемент. Подводим к краю только невидимый слой после первого кадра.
    edge.classList.add("refresh-edge");
    frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => edge.classList.remove("refresh-edge"));
    });
  };
  syncAppMode();
  installed.addEventListener("change", syncAppMode);
  document.addEventListener("visibilitychange", syncAppMode);
  window.addEventListener("pageshow", syncAppMode);
}

export function mountSystemTheme() {
  mountStatusBar();
  const preference = window.matchMedia("(prefers-color-scheme: dark)");
  const apply = () => {
    document.body.classList.toggle("night", preference.matches);
    // Меняем оформление на месте, сохраняя поле, модальное окно и анимации.
    document.querySelector("#match3 .m3-screen")?.classList.toggle("m3-screen--night", preference.matches);
    syncBrowserTheme();
  };
  apply();
  preference.addEventListener("change", apply);
}
