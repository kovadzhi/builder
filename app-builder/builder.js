{
  const storageKey = "tui-app-builder-v1";
  const presets = {
    ios: { width: 375, height: 812, device: "iphone-11-pro", radius: 38 },
    android: { width: 360, height: 800, device: "pixel", radius: 24 },
  };
  const themes = ["day", "night"];
  const surfaces = { base: "Основной", alt: "Альтернативный" };
  const presentations = { fullscreen: "Фулскрин", modal: "Модальное окно" };
  const contextualCellDefaults = {
    avatar: "context", avatarBackground: "status-info-pale", avatarIconColor: "status-info", value: "", valueDescription: "",
  };
  const screenFields = {
    name: { label: "Название", required: true, maxLength: 60 },
    presentation: { label: "Форма открытия", choices: presentations },
    surface: { label: "Фон экрана", choices: surfaces },
  };
  const byId = (id) => document.getElementById(id);
  const library = byId("library");
  const catalogPanel = byId("catalog-panel");
  const catalog = byId("catalog");
  const blockProperties = byId("block-properties");
  const blockPropertiesTitle = byId("block-properties-title");
  const blockFields = byId("block-property-fields");
  const screens = byId("screens");
  const stage = byId("stage-view");
  const deviceView = byId("device");
  const screenLinksLayer = byId("screen-links");
  const incomingScreens = byId("incoming-screens");
  const linkedScreens = byId("linked-screens");
  const screenLinkLines = byId("screen-link-lines");
  const screenLinkPaths = byId("screen-link-paths");
  const screenSettings = byId("screen-settings");
  const stationaryScreenParts = [incomingScreens, linkedScreens, screenLinkLines, screenSettings];
  const screenName = byId("screen-name");
  const phoneElevation = byId("phone-elevation");
  const phone = byId("phone");
  const phoneViewport = byId("phone-viewport");
  const phoneScreens = byId("phone-screens");
  const phonePage = byId("phone-page");
  const phoneAppBar = byId("phone-appbar");
  const phoneScroll = byId("phone-scroll");
  const statusBar = byId("status-bar");
  const homeArea = byId("home-area");
  const blocks = byId("blocks");
  const dialog = byId("properties");
  const screenForm = byId("properties-form");
  const screenFieldArea = byId("property-fields");
  const removeScreenButton = byId("remove-screen");
  const blockToolbar = byId("block-toolbar");
  const duplicateBlockButton = byId("duplicate-block");
  const catalogToggle = byId("catalog-toggle");
  const previewToggle = byId("preview-toggle");
  const dropLine = Object.assign(document.createElement("span"), { className: "drop-line" });
  const state = readProject();
  const selectionObserver = new ResizeObserver(positionBlockToolbar);
  const scrollTitleObserver = new ResizeObserver(syncAppBarTitle);
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const compactLayout = matchMedia("(max-width: 700px)");
  const previewStack = [];
  const avatarImageRequests = new WeakMap();
  let previewMotion = null;
  let blockDeletions = [];
  let undoneBlockDeletions = [];
  let selectedBlock = null;
  let editingBlockId = null;
  let selectedElement = null;
  let titleTrigger = null;
  let preview = false;
  let zoom = null;
  let currentScale = 1;
  let screenLinks = [];
  let parentScreenLinks = [];
  let screenLinkFrame = 0;
  let screenLinksFade = null;
  let linkedScreenMotion = null;
  let dragged = null;
  let dialogMode = null;
  let dialogTrigger = null;

  function newId() {
    return typeof crypto.randomUUID === "function" ? crypto.randomUUID() : [...crypto.getRandomValues(new Uint32Array(2))].join("-");
  }

  function makeBlock(kind, values = {}) {
    return { id: newId(), kind, values: { ...componentCatalog[kind].defaults, ...values } };
  }

  function starterProject() {
    return { platform: "ios", theme: "day", current: "home", screens: [
      { id: "home", name: "Главная", presentation: "fullscreen", surface: "base", blocks: [
        makeBlock("navigation", { title: "Обзор" }),
        makeBlock("heading", { title: "Мои финансы", subtitle: "Счета, карты и настройки" }),
        makeBlock("card", { title: "128 450 ₽", subtitle: "Общий баланс", style: "accent" }),
        makeBlock("cell", { ...contextualCellDefaults, title: "Карты и счета", subtitle: "2 активные карты" }),
        makeBlock("cell", { ...contextualCellDefaults, title: "Профиль", subtitle: "Личные данные и уведомления", cellNavigationEnabled: true, destination: "profile" }),
        makeBlock("button", { title: "Открыть профиль", destination: "profile" }),
      ] },
      { id: "profile", name: "Профиль", presentation: "fullscreen", surface: "base", blocks: [
        makeBlock("navigation", { title: "Профиль" }),
        makeBlock("heading", { title: "Анна Смирнова", subtitle: "Настройки профиля" }),
        makeBlock("cell", { ...contextualCellDefaults, title: "Личные данные", subtitle: "Телефон и электронная почта" }),
        makeBlock("switch", { title: "Уведомления", subtitle: "Операции и входы в приложение", checked: true }),
        makeBlock("notice", { title: "О важных изменениях мы сообщим в приложении" }),
        makeBlock("button", { title: "На главную", style: "secondary", destination: "home" }),
      ] },
    ] };
  }

  function readBlocks(entries) {
    const result = [];
    let panel = null;
    for (const entry of entries) {
      if (typeof entry?.id !== "string" || !Object.hasOwn(componentCatalog, entry.kind)) continue;
      const kind = entry.kind === "navigation" && panel ? "heading" : entry.kind;
      const { fields, defaults } = componentCatalog[kind];
      const values = { ...defaults };
      if (kind === "cell" && (!Object.hasOwn(fields.avatar.choices, entry.values?.avatar) || entry.values.avatar === "context")) {
        Object.assign(values, contextualCellDefaults);
      }
      for (const [key, spec] of Object.entries(fields)) {
        const value = entry.values?.[key];
        if (spec.choices ? Object.hasOwn(spec.choices, value) : typeof value === typeof defaults[key]) values[key] = value;
        const visibility = entry.values?.[spec.visibilityField];
        if (spec.visibilityField && typeof visibility === "boolean") values[spec.visibilityField] = visibility;
      }
      if (kind === "cell" && typeof entry.values?.cellNavigationEnabled !== "boolean") {
        values.cellNavigationEnabled = Boolean(values.destination);
      }
      const block = { id: entry.id, kind, values };
      if (kind === "navigation") panel = block;
      else result.push(block);
    }
    if (panel) result.unshift(panel);
    return result;
  }

  function readProject() {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey));
      if (!Array.isArray(saved?.screens) || !saved.screens.length) return starterProject();
      const projectScreens = saved.screens.filter((entry) =>
        typeof entry?.id === "string" && typeof entry.name === "string" && Array.isArray(entry.blocks),
      ).map((entry) => ({
        id: entry.id,
        name: entry.name,
        presentation: Object.hasOwn(presentations, entry.presentation) ? entry.presentation : "fullscreen",
        surface: Object.hasOwn(surfaces, entry.surface) ? entry.surface : "base",
        blocks: readBlocks(entry.blocks),
      }));
      if (!projectScreens.length) return starterProject();
      return {
        platform: Object.hasOwn(presets, saved.platform) ? saved.platform : "ios",
        theme: themes.includes(saved.theme) ? saved.theme : "day",
        screens: projectScreens,
        current: projectScreens.some((entry) => entry.id === saved.current) ? saved.current : projectScreens[0].id,
      };
    } catch {
      return starterProject();
    }
  }

  function save() {
    let storageAvailable = true;
    try {
      localStorage.setItem(storageKey, JSON.stringify(state));
    } catch {
      storageAvailable = false;
    }
    byId("save-status").toggleAttribute("data-error", !storageAvailable);
    byId("save-label").textContent = storageAvailable ? "Сохранено локально" : "Хранилище недоступно";
  }

  const activeScreen = () => state.screens.find(({ id }) => id === state.current);
  const activeIndex = () => activeScreen().blocks.findIndex(({ id }) => id === selectedBlock);
  const hasAppBar = (screen) => screen.blocks[0]?.kind === "navigation";

  function screenDestinations(screen) {
    const destinations = screen.blocks.flatMap(({ kind, values }) => {
      if (kind === "navigation") return appBarActions(values).map(({ destination }) => destination);
      return [kind === "cell" ? cellDestination(values) : values.destination];
    });
    return new Set(destinations.filter(Boolean));
  }

  function parentScreen(screenId) {
    const screensById = new Map(state.screens.map((screen) => [screen.id, screen]));
    const routes = new Map(state.screens.map((screen) => [screen.id, [...screenDestinations(screen)]
      .filter((id) => id !== screen.id && screensById.has(id))]));
    const destinations = new Set([...routes.values()].flat());
    const roots = state.screens.filter(({ id }) => !destinations.has(id));
    const visited = new Set();
    // Follow the project entry point first, then walk any independent flows without revisiting screens.
    for (const entry of [state.screens[0], ...roots, ...state.screens]) {
      if (visited.has(entry.id)) continue;
      if (entry.id === screenId) return null;
      visited.add(entry.id);
      const queue = [entry];
      for (const parent of queue) {
        for (const id of routes.get(parent.id)) {
          if (visited.has(id)) continue;
          if (id === screenId) return parent;
          visited.add(id);
          queue.push(screensById.get(id));
        }
      }
    }
    return null;
  }

  function previousScreen(screenId) {
    const previousId = previewStack.at(-1)?.screenId;
    return state.screens.find(({ id }) => id === previousId) ?? parentScreen(screenId);
  }

  function announce(message) {
    byId("announcement").textContent = message;
  }

  function drawCatalog() {
    const search = byId("search").value.trim().toLocaleLowerCase("ru").replaceAll("ё", "е");
    const groups = new Map();
    for (const [kind, { name, label, group, tone, icon = kind }] of Object.entries(componentCatalog)) {
      if (!`${label} ${name}`.toLocaleLowerCase("ru").replaceAll("ё", "е").includes(search)) continue;
      if (!groups.has(group)) groups.set(group, []);
      groups.get(group).push(`<button class="catalog-item" type="button" data-component="${kind}" data-tone="${tone}" draggable="true" title="Добавить: ${label}">
        <span class="catalog-icon">${studioIcon(icon)}</span>
        <span class="catalog-text"><strong>${label}</strong><small>${name}</small></span>
        ${studioIcon("drag", "catalog-grip")}
      </button>`);
    }
    catalog.innerHTML = groups.size ? Array.from(groups, ([group, items]) =>
      `<section class="catalog-group"><h3>${group}</h3>${items.join("")}</section>`,
    ).join("") : '<p class="catalog-empty">Компоненты не найдены</p>';
    syncAppBarInCatalog(activeScreen());
  }

  function syncAppBarInCatalog(screen) {
    const item = catalog.querySelector('[data-component="navigation"]');
    if (!item) return;
    item.disabled = hasAppBar(screen);
    item.draggable = !item.disabled;
    item.title = item.disabled ? "Панель навигации уже на экране" : "Добавить панель навигации";
  }

  function drawScreens(focus = false) {
    const left = screens.scrollLeft;
    screens.replaceChildren(...state.screens.map(({ id, name }) => {
      const tab = document.createElement("button");
      tab.type = "button";
      tab.className = "screen-tab";
      tab.dataset.screen = id;
      tab.title = name;
      if (id === state.current) tab.setAttribute("aria-current", "page");
      tab.innerHTML = `${studioIcon("phone")}<span>${escapeText(name)}</span>`;
      return tab;
    }));
    screens.scrollLeft = left;
    if (focus) screens.querySelector('[aria-current="page"]')?.focus();
  }

  function drawPhone({ resetScroll = false } = {}) {
    const { width, height, device, radius } = presets[state.platform];
    const screen = activeScreen();
    const offset = resetScroll ? 0 : phoneScroll.scrollTop;
    screenName.textContent = screen.name;
    screenName.title = screen.name;
    stage.style.setProperty("--phone-width", `${width}px`);
    deviceView.style.setProperty("--phone-height", `${height}px`);
    deviceView.style.setProperty("--phone-radius", `${radius}px`);
    phone.dataset.tuiPlatform = state.platform;
    phone.dataset.tuiTheme = state.theme;
    phonePage.dataset.surface = screen.surface;
    phonePage.dataset.presentation = screen.presentation;
    phone.setAttribute("aria-label", `Экран «${screen.name}»`);
    if (statusBar.dataset.device !== device) statusBar.dataset.device = device;
    phone.style.setProperty("--screen-status-inset", `${statusBar.offsetHeight}px`);
    const backdrop = syncModalBackdrop();
    const statusSurface = state.platform === "ios" && screen.presentation === "modal"
      ? backdrop ?? phone
      : phonePage;
    statusBar.dataset.appearance = statusAppearance(statusSurface);
    const parents = preview ? [] : state.screens.filter((other) =>
      other.id !== screen.id && screenDestinations(other).has(screen.id),
    );
    const previous = previousScreen(screen.id);
    const isModalEntry = screen.presentation === "modal" && previous?.presentation !== "modal";
    const showLeading = previous || (!preview && isModalEntry);
    const leading = showLeading ? (isModalEntry ? "close" : "back") : null;
    const screenNames = new Map(state.screens.filter(({ id }) => id !== screen.id).map(({ id, name }) => [id, name]));
    const appBarValues = hasAppBar(screen) ? screen.blocks[0].values : null;
    const titleHeader = appBarValues?.titleOnScroll
      ? screen.blocks.find(({ kind, id }) => kind === "heading" && id === appBarValues.titleHeader)
        ?? screen.blocks.find(({ kind }) => kind === "heading")
      : null;
    const rendered = screen.blocks.map(({ id, kind, values }) => {
      const { label: name, fields, render } = componentCatalog[kind];
      const usable = { ...values };
      for (const [key, { type }] of Object.entries(fields)) {
        if (type === "destination" && !screenNames.has(usable[key])) usable[key] = "";
      }
      const appBar = kind === "navigation";
      const options = appBar ? {
        leading, subtitleId: `appbar-subtitle-${id}`, screenNames, titleOnScroll: Boolean(titleHeader),
      } : undefined;
      const moveAttributes = appBar ? "" : ' draggable="true" aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown"';
      return `<div class="block" data-block="${escapeText(id)}"${appBar ? " data-appbar" : ""}>
        <div class="block-render"${preview ? "" : " inert"}>${render(usable, state.platform, state.theme, options)}</div>
        ${preview ? "" : `<button type="button" class="block-hit"${moveAttributes} aria-pressed="false" aria-controls="block-properties" aria-label="${name}: ${escapeText(values.title)}" title="${name} · открыть свойства"></button>`}
      </div>`;
    });
    phoneAppBar.innerHTML = hasAppBar(screen) ? rendered.shift() : "";
    drawContentBlocks(rendered.join(""));
    if (!screen.blocks.length && !preview) {
      blocks.innerHTML = `<div class="empty-screen">${studioIcon("plus")}<strong>Пустой экран</strong><p>Добавьте компонент из библиотеки</p></div>`;
    }
    if (previous && !hasAppBar(screen)) {
      const appBar = componentCatalog.navigation.render({ title: screen.name }, state.platform, state.theme, { leading });
      phoneAppBar.innerHTML = `<div class="block" data-appbar><div class="block-render"${preview ? "" : " inert"}>${appBar}</div></div>`;
    }
    drawScreenLinks(screenNames, parents);
    syncAppBarInCatalog(screen);
    for (const control of document.querySelectorAll("[data-preset], [data-theme]")) {
      control.setAttribute("aria-pressed", String(control.dataset.preset === state.platform || control.dataset.theme === state.theme));
    }
    drawSelection();
    fitPhone();
    phoneScroll.scrollTop = offset;
    if (titleTrigger) scrollTitleObserver.unobserve(titleTrigger);
    titleTrigger = titleHeader ? renderedBlock(titleHeader.id)?.querySelector("tui-header") : null;
    if (titleTrigger) scrollTitleObserver.observe(titleTrigger);
    syncAppBarTitle();
  }

  function makeLinkedScreen({ id, name, surface, presentation }) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "linked-screen";
    button.dataset.linkedScreen = id;
    button.title = name;
    const label = Object.assign(document.createElement("span"), { className: "linked-screen-name", textContent: name });
    const frame = Object.assign(document.createElement("span"), { className: "linked-screen-frame" });
    frame.dataset.surface = surface;
    frame.dataset.presentation = presentation;
    frame.dataset.tuiPlatform = state.platform;
    frame.dataset.tuiTheme = state.theme;
    frame.setAttribute("aria-hidden", "true");
    button.append(label, frame);
    return { button, frame, label };
  }

  function makeScreenLink(id) {
    const link = document.createElementNS(screenLinkLines.namespaceURI, "g");
    link.setAttribute("class", "screen-link");
    link.innerHTML = `
      <mask id="screen-link-mask-${id}" maskUnits="userSpaceOnUse" mask-type="alpha">
        <path fill="none" stroke="white" stroke-width="3" stroke-linecap="butt"></path>
        <polygon fill="white"></polygon>
      </mask>
      <rect class="screen-link-paint" mask="url(#screen-link-mask-${id})"></rect>
    `;
    return {
      link, mask: link.querySelector("mask"), stem: link.querySelector("path"),
      head: link.querySelector("polygon"), paint: link.querySelector("rect"),
    };
  }

  function drawScreenLinks(screenNames, parents = []) {
    screenLinksLayer.inert = preview;
    if (preview && screenLinksFade) return;
    const destinations = new Map();
    const links = [];
    if (!preview) {
      for (const block of phonePage.querySelectorAll("[data-block]")) {
        const actions = [...block.querySelectorAll(".block-render [data-destination]:not(:disabled)")]
          .filter((action) => screenNames.has(action.dataset.destination));
        actions.forEach((action, index) => {
          const id = action.dataset.destination;
          let target = destinations.get(id);
          if (!target) {
            const screen = state.screens.find((candidate) => candidate.id === id);
            target = { ...makeLinkedScreen(screen), sources: [] };
            destinations.set(id, target);
          }
          const arrow = makeScreenLink(links.length);
          target.sources.push({ block, action, arrow, position: (index + 1) / (actions.length + 1) });
          links.push(arrow.link);
        });
      }
    }

    screenLinks = [...destinations.values()];
    parentScreenLinks = parents.map((parent) => {
      const arrow = makeScreenLink(links.length);
      links.push(arrow.link);
      return { ...makeLinkedScreen(parent), arrow };
    });
    linkedScreens.replaceChildren(...screenLinks.map(({ button }) => button));
    incomingScreens.replaceChildren(...parentScreenLinks.map(({ button }) => button));
    screenLinkPaths.replaceChildren(...links);
    linkedScreens.hidden = !screenLinks.length;
    incomingScreens.hidden = !parentScreenLinks.length;
    screenLinksLayer.hidden = !links.length;
  }

  function positionScreenLink(arrow, startX, startY, endX, endY, hiddenStart = 0) {
    const { link, mask, stem, head, paint } = arrow;
    arrow.geometry = { startX, startY, endX, endY, hiddenStart };
    const headBase = endX - 10;
    const bendX = (startX + headBase) / 2;
    stem.setAttribute("d", `M ${startX} ${startY} C ${bendX} ${startY} ${bendX} ${endY} ${headBase} ${endY} H ${headBase + 2}`);
    head.setAttribute("points", `${headBase},${endY - 5} ${endX},${endY} ${headBase},${endY + 5}`);
    const bounds = {
      x: startX, y: Math.min(startY, endY) - 5,
      width: endX - startX, height: Math.abs(endY - startY) + 10,
    };
    for (const [attribute, value] of Object.entries(bounds)) {
      mask.setAttribute(attribute, value);
      paint.setAttribute(attribute, value);
    }
    link.toggleAttribute("data-offscreen", hiddenStart === 1);
  }

  function scheduleScreenLinks() {
    if (preview || screenLinksLayer.hidden || screenLinkFrame) return;
    screenLinkFrame = requestAnimationFrame(() => {
      screenLinkFrame = 0;
      positionScreenLinks();
    });
  }

  function positionScreenLinks() {
    if (preview || screenLinksLayer.hidden) return;
    const { left, top } = screenLinkLines.getBoundingClientRect();
    const screen = phone.getBoundingClientRect();
    const startX = screen.right - left;
    for (const [index, { frame, label, arrow }] of parentScreenLinks.entries()) {
      label.toggleAttribute("data-overflow", label.scrollWidth > label.clientWidth);
      const source = frame.getBoundingClientRect();
      const endY = screen.top + screen.height * (index + 1) / (parentScreenLinks.length + 1);
      positionScreenLink(arrow, source.right - left, source.top + source.height / 2 - top, screen.left - left, endY - top);
    }
    for (const { frame, label, sources } of screenLinks) {
      label.toggleAttribute("data-overflow", label.scrollWidth > label.clientWidth);
      const target = frame.getBoundingClientRect();
      const endX = target.left - left;
      const endY = target.top + target.height / 2 - top;
      for (const { block, action, arrow, position } of sources) {
        const bounds = phoneContentBounds(block);
        const rect = action.getBoundingClientRect();
        const visibleTop = Math.max(bounds.top, rect.top);
        const visibleBottom = Math.min(bounds.bottom, rect.bottom);
        const offscreen = visibleTop >= visibleBottom;
        const sourceY = offscreen
          ? rect.bottom <= bounds.top ? bounds.top : bounds.bottom
          : visibleTop + (visibleBottom - visibleTop) * position;
        positionScreenLink(arrow, startX, sourceY - top, endX, endY, Number(offscreen));
      }
    }
  }

  function linkedScreenArrows(id, viewport) {
    const origin = screenLinkLines.getBoundingClientRect();
    const outgoing = screenLinks.find(({ button }) => button.dataset.linkedScreen === id);
    const incoming = parentScreenLinks.find(({ button }) => button.dataset.linkedScreen === id);
    return [outgoing?.sources.map(({ arrow }) => arrow) ?? [], incoming ? [incoming.arrow] : []]
      .map((arrows) => arrows.map(({ link, geometry }) => ({
        link,
        coords: [
          geometry.startX + origin.left - viewport.left, geometry.startY + origin.top - viewport.top,
          geometry.endX + origin.left - viewport.left, geometry.endY + origin.top - viewport.top,
          geometry.hiddenStart,
        ],
      })));
  }

  function makeMovingScreenLink(layer, index, from) {
    const arrow = makeScreenLink(`moving-${index}`);
    const gradient = document.createElementNS(layer.namespaceURI, "linearGradient");
    gradient.id = `moving-screen-link-gradient-${index}`;
    gradient.classList.add("screen-link-gradient");
    gradient.innerHTML = '<stop offset="0"></stop><stop offset="1"></stop>';
    arrow.link.prepend(gradient);
    arrow.paint.style.fill = `url(#${gradient.id})`;
    layer.append(arrow.link);
    const edge = { arrow, start: gradient.firstElementChild, from };
    positionMovingScreenLink(edge, from);
    return edge;
  }

  function positionMovingScreenLink({ arrow, start }, [startX, startY, endX, endY, hiddenStart]) {
    positionScreenLink(arrow, startX, startY, endX, endY, hiddenStart);
    start.setAttribute("stop-opacity", 1 - hiddenStart);
  }

  function moveScreenLinks(motion) {
    const phoneMotion = document.getAnimations().find(({ effect }) =>
      effect?.pseudoElement === "::view-transition-group(linked-screen)",
    );
    const style = getComputedStyle(stage);
    const clock = motion.layer.animate([], {
      duration: parseFloat(style.getPropertyValue("--studio-mode-duration")),
      delay: parseFloat(style.getPropertyValue("--studio-switch-exit")),
      easing: style.getPropertyValue("--studio-mode-easing").trim(),
      fill: "both",
    });
    if (phoneMotion?.startTime != null) clock.startTime = phoneMotion.startTime;
    const tick = () => {
      if (linkedScreenMotion !== motion) return;
      const progress = clock.effect.getComputedTiming().progress ?? 0;
      for (const edge of motion.arrows) {
        const { from, to } = edge;
        const coords = from.map((value, index) => value + (to[index] - value) * progress);
        positionMovingScreenLink(edge, coords);
      }
      if (progress < 1) motion.frame = requestAnimationFrame(tick);
    };
    tick();
  }

  function fadeScreenLinks() {
    if (screenLinksLayer.hidden || reducedMotion.matches || typeof screenLinksLayer.animate !== "function") return;
    const viewport = stage.getBoundingClientRect();
    const layer = screenLinksLayer.getBoundingClientRect();
    const container = document.createElement("div");
    container.className = "screen-links-fade";
    container.inert = true;
    Object.assign(container.style, {
      left: `${viewport.left}px`, top: `${viewport.top}px`, width: `${viewport.width}px`, height: `${viewport.height}px`,
    });
    const style = getComputedStyle(screenLinksLayer);
    for (const token of ["--screen-link-gap", "--linked-screen-scale", "--phone-width", "--phone-height", "--phone-radius", "--phone-scale"]) {
      container.style.setProperty(token, style.getPropertyValue(token));
    }
    Object.assign(screenLinksLayer.style, {
      left: `${layer.left - viewport.left}px`, top: `${layer.top - viewport.top}px`,
      width: `${layer.width}px`, height: `${layer.height}px`,
    });
    container.append(screenLinksLayer);
    document.body.append(container);
    const animation = container.animate([{ opacity: 1 }, { opacity: 0 }], {
      duration: parseFloat(style.getPropertyValue("--studio-mode-duration")),
      easing: style.getPropertyValue("--studio-mode-easing").trim(),
      fill: "both",
    });
    const fade = { animation, container };
    screenLinksFade = fade;
    animation.finished.then(() => {
      if (screenLinksFade === fade) finishScreenLinksFade();
    }, () => {});
  }

  function finishScreenLinksFade() {
    if (!screenLinksFade) return;
    const { animation, container } = screenLinksFade;
    screenLinksFade = null;
    animation.cancel();
    screenLinksLayer.removeAttribute("style");
    deviceView.append(screenLinksLayer);
    container.remove();
    if (preview) drawScreenLinks();
  }

  function drawContentBlocks(markup) {
    const template = document.createElement("template");
    template.innerHTML = markup;
    const children = [...template.content.children];
    const cellBlock = ":has(> .block-render > tui-cell)";
    let group = null;
    for (const [index, block] of children.entries()) {
      if (!block.matches(cellBlock)) {
        group = null;
        continue;
      }
      if (!group && children[index + 1]?.matches(cellBlock)) {
        group = document.createElement("div");
        group.className = "cell-group";
        block.before(group);
      }
      group?.append(block);
    }
    blocks.replaceChildren(template.content);
  }

  function syncAppBarTitle() {
    if (!titleTrigger) return;
    const passed = titleTrigger.getBoundingClientRect().bottom <= phoneScroll.getBoundingClientRect().top;
    phoneAppBar.querySelector("tui-appbar[data-title-on-scroll]").toggleAttribute("data-scrolled", passed);
  }

  function statusAppearance(surface) {
    const rgb = getComputedStyle(surface).backgroundColor.match(/[\d.]+/g)?.slice(0, 3).map(Number);
    if (rgb?.length !== 3) return state.theme === "night" ? "dark-bg" : "light-bg";
    const linear = rgb.map((channel) => {
      const normalized = channel / 255;
      return normalized <= 0.04045 ? normalized / 12.92 : ((normalized + 0.055) / 1.055) ** 2.4;
    });
    const luminance = linear[0] * 0.2126 + linear[1] * 0.7152 + linear[2] * 0.0722;
    return luminance <= 0.179 ? "dark-bg" : "light-bg";
  }

  function fitPhone() {
    const { width, height } = presets[state.platform];
    stage.style.setProperty("--linked-screen-reserve", zoom ?? 1);
    const style = getComputedStyle(stage);
    const inset = (start, end) => parseFloat(style[start]) + parseFloat(style[end]);
    const availableWidth = stage.clientWidth - inset("paddingLeft", "paddingRight");
    const availableHeight = stage.clientHeight - inset("paddingTop", "paddingBottom") - byId("device-caption").offsetHeight - 8;
    const minimumWidth = !preview && !incomingScreens.hidden ? width * .5 : 0;
    const fit = Math.min(Math.max(availableWidth, minimumWidth) / width, availableHeight / height, 1);
    currentScale = zoom ?? Math.max(0.25, fit);
    deviceView.style.setProperty("--phone-scale", currentScale);
    byId("zoom-value").textContent = `${Math.round(currentScale * 100)}%`;
    byId("zoom-out").disabled = currentScale <= 0.25;
    byId("zoom-in").disabled = currentScale >= 1.5;
    positionBlockToolbar();
    scheduleScreenLinks();
  }

  function drawSelection() {
    if (editingBlockId && editingBlockId !== selectedBlock) {
      if (selectedBlock) openBlockProperties();
      else closeBlockProperties();
    }
    selectionObserver.disconnect();
    selectedElement = null;
    for (const block of phonePage.querySelectorAll("[data-block]")) {
      const selected = block.dataset.block === selectedBlock;
      block.querySelector(".block-hit")?.setAttribute("aria-pressed", String(selected));
      if (selected) selectedElement = block;
    }
    if (selectedElement) selectionObserver.observe(selectedElement);
    duplicateBlockButton.disabled = selectedElement?.hasAttribute("data-appbar") ?? false;
    duplicateBlockButton.title = duplicateBlockButton.disabled
      ? "На экране может быть только одна панель навигации"
      : duplicateBlockButton.getAttribute("aria-label");
    positionBlockToolbar();
  }

  function positionBlockToolbar() {
    if (preview || dragged || !selectedElement) {
      blockToolbar.hidden = true;
      return;
    }
    const block = selectedElement.getBoundingClientRect();
    const viewport = phoneContentBounds(selectedElement);
    const top = Math.max(block.top, viewport.top);
    const bottom = Math.min(block.bottom, viewport.bottom);
    blockToolbar.hidden = top >= bottom;
    if (blockToolbar.hidden) return;
    const center = (top + bottom) / 2 - deviceView.getBoundingClientRect().top;
    blockToolbar.style.setProperty("--block-toolbar-top", `${center}px`);
  }

  function phoneContentBounds(block) {
    const top = block?.hasAttribute("data-appbar") ? statusBar.getBoundingClientRect().bottom : phoneScroll.getBoundingClientRect().top;
    return { top, bottom: homeArea.getBoundingClientRect().top };
  }

  function renderedBlock(id) {
    return [...phonePage.querySelectorAll("[data-block]")].find((block) => block.dataset.block === id);
  }

  function resetStageScroll() {
    stage.scrollTo(0, 0);
    if (preview || incomingScreens.hidden) return;
    const viewport = stage.getBoundingClientRect();
    const screen = phone.getBoundingClientRect();
    if (screen.right > viewport.right) {
      stage.scrollLeft = Math.max(0, (screen.left + screen.right - viewport.left - viewport.right) / 2);
    }
  }

  function switchScreen(id, focus = false, clickedThumbnail = null) {
    if (!state.screens.some((screen) => screen.id === id)) return;
    finishLinkedScreenMotion();
    finishPreviewMotion();
    previewStack.length = 0;
    const draw = () => {
      showScreen(id, focus);
      resetStageScroll();
      if (!preview) save();
    };
    const thumbnail = !preview && [...screenLinks, ...parentScreenLinks].find(({ button }) =>
      clickedThumbnail ? button === clickedThumbnail : button.dataset.linkedScreen === id,
    );
    if (!thumbnail || reducedMotion.matches || typeof document.startViewTransition !== "function") {
      draw();
      return;
    }

    const previousId = state.current;
    const viewport = stage.getBoundingClientRect();
    positionScreenLinks();
    const oldRoutes = linkedScreenArrows(id, viewport);
    const layer = document.createElementNS(screenLinkLines.namespaceURI, "svg");
    layer.classList.add("screen-link-motion");
    layer.setAttribute("aria-hidden", "true");
    Object.assign(layer.style, {
      left: `${viewport.left}px`, top: `${viewport.top}px`, width: `${viewport.width}px`, height: `${viewport.height}px`,
    });
    document.body.append(layer);
    const named = new Set();
    const nameForTransition = (element, name) => {
      element.style.viewTransitionName = name;
      named.add(element);
    };
    const hidden = new Set();
    const hideArrow = ({ link }) => {
      link.style.visibility = "hidden";
      hidden.add(link);
    };
    let arrowIndex = 0;
    // Keep the shared routes visible in their own live layer while everything else is captured for fading.
    const movingRoutes = oldRoutes.map((route) => route.map((edge) => {
      hideArrow(edge);
      return makeMovingScreenLink(layer, arrowIndex++, edge.coords);
    }));
    nameForTransition(layer, "moving-screen-links");
    nameForTransition(thumbnail.frame, "linked-screen");
    nameForTransition(thumbnail.label, "linked-screen-name");
    nameForTransition(phoneElevation, "previous-screen");
    nameForTransition(screenName, "previous-screen-name");
    screenSettings.inert = true;
    screenLinksLayer.inert = true;
    for (const part of stationaryScreenParts) nameForTransition(part, `leaving-${part.id}`);
    document.documentElement.classList.add("is-linked-screen-transition");
    const motion = { layer, named, hidden, frame: 0, arrows: [] };
    const transition = document.startViewTransition(() => {
      if (linkedScreenMotion !== motion) return;
      draw();
      nameForTransition(phoneElevation, "linked-screen");
      nameForTransition(screenName, "linked-screen-name");
      const previous = [...parentScreenLinks, ...screenLinks].find(({ button }) => button.dataset.linkedScreen === previousId);
      if (previous) {
        nameForTransition(previous.frame, "previous-screen");
        nameForTransition(previous.label, "previous-screen-name");
      }
      screenLinksLayer.inert = true;
      for (const part of stationaryScreenParts) nameForTransition(part, `entering-${part.id}`);
      positionScreenLinks();
      // Outgoing arrows contract to one incoming arrow, and an incoming arrow can fan out to several actions.
      const newRoutes = linkedScreenArrows(previousId, viewport).reverse();
      for (const [direction, from] of movingRoutes.entries()) {
        const to = newRoutes[direction];
        if (!from.length || !to.length) {
          for (const { arrow } of from) arrow.link.remove();
          continue;
        }
        for (const edge of to) hideArrow(edge);
        const count = Math.max(from.length, to.length);
        for (let index = 0; index < count; index++) {
          const edge = from[index] ?? makeMovingScreenLink(layer, arrowIndex++, from[0].from);
          motion.arrows.push({ ...edge, to: (to[index] ?? to[0]).coords });
        }
      }
    });
    motion.transition = transition;
    linkedScreenMotion = motion;
    const cleanup = () => {
      if (linkedScreenMotion === motion) finishLinkedScreenMotion();
    };
    transition.ready.then(() => {
      if (linkedScreenMotion === motion) moveScreenLinks(motion);
    }, () => {});
    transition.finished.then(cleanup, cleanup);
  }

  function finishLinkedScreenMotion() {
    if (!linkedScreenMotion) return;
    const { transition, layer, named, hidden, frame } = linkedScreenMotion;
    linkedScreenMotion = null;
    transition.skipTransition();
    cancelAnimationFrame(frame);
    layer.remove();
    for (const element of named) element.style.removeProperty("view-transition-name");
    for (const link of hidden) link.style.removeProperty("visibility");
    screenSettings.inert = false;
    screenLinksLayer.inert = preview;
    document.documentElement.classList.remove("is-linked-screen-transition");
  }

  function showScreen(id, focusTab = false) {
    state.current = id;
    selectedBlock = null;
    drawScreens(focusTab);
    drawPhone({ resetScroll: true });
  }

  function navigatePreview(action) {
    if (previewMotion) return;
    const history = previewStack.at(-1);
    const previous = previousScreen(state.current);
    const destination = action.dataset.destination;
    const back = action.hasAttribute("data-preview-back") || destination === previous?.id;
    const next = back ? previous : state.screens.find((screen) => screen.id === destination);
    if (!next || next.id === state.current) return;

    const fromModal = activeScreen().presentation === "modal";
    const toModal = next.presentation === "modal";
    const vertical = back ? fromModal && !toModal : !fromModal && toModal;
    const fromBlock = action.closest("[data-block]")?.dataset.block;
    const source = {
      screenId: state.current, scrollTop: phoneScroll.scrollTop,
      triggerBlock: fromBlock, triggerAction: action.dataset.appbarAction,
    };
    if (back) previewStack.pop();
    else previewStack.push(source);
    const modalOpener = !back && vertical ? source : null;
    animatePreviewNavigation({ back, vertical, insideModal: fromModal && toModal, modalOpener }, () => {
      showScreen(next.id);
      let focus = null;
      if (back && history) {
        phoneScroll.scrollTop = history.scrollTop;
        syncAppBarTitle();
        const trigger = renderedBlock(history.triggerBlock);
        if (trigger) focus = [...trigger.querySelectorAll("[data-destination]")]
          .find((button) => button.dataset.appbarAction === history.triggerAction);
      }
      if (!focus) {
        const shownTitle = phoneAppBar.querySelector(
          "tui-appbar:is(:not([data-title-on-scroll]), [data-scrolled]) .tui-appbar__title",
        );
        focus = shownTitle ?? blocks.querySelector("h2, h3") ?? phoneScroll;
        focus.tabIndex = -1;
      }
      focus.focus({ preventScroll: true });
      announce(`Открыт экран «${activeScreen().name}»`);
    });
  }

  function runScreenAction(button) {
    if (previewMotion) return;
    if (button.dataset.screenAction === "scroll-top") {
      phoneScroll.scrollTo({ top: 0, behavior: reducedMotion.matches ? "instant" : "smooth" });
      return;
    }
    const slot = button.dataset.appbarAction;
    drawPhone();
    phoneAppBar.querySelector(`[data-appbar-action="${slot}"]`)?.focus({ preventScroll: true });
    announce(`Экран «${activeScreen().name}» обновлён`);
  }

  function syncModalBackdrop() {
    const opener = preview && phonePage.dataset.presentation === "modal"
      ? previewStack.findLast((entry) => entry.backdrop)
      : null;
    const shown = phoneViewport.querySelector(":scope > .modal-backdrop");
    const backdrop = opener?.backdrop ?? null;
    if (shown !== backdrop) {
      shown?.remove();
      if (backdrop) attachPageSnapshot(backdrop, phoneViewport, opener.scrollTop, opener.titleVisible);
    }
    return backdrop;
  }

  function attachPageSnapshot(snapshot, container, scrollTop, titleVisible) {
    container.append(snapshot);
    snapshot.querySelector("tui-appbar[data-title-on-scroll]")?.toggleAttribute("data-scrolled", titleVisible);
    snapshot.querySelector(".phone-scroll").scrollTop = scrollTop;
  }

  function animatePreviewNavigation({ back, vertical, insideModal, modalOpener }, draw) {
    const animated = !reducedMotion.matches && typeof phonePage.animate === "function";
    if (!animated && !modalOpener) {
      draw();
      return;
    }
    // Keep the outgoing screen within the phone while its replacement is rendered.
    const outgoing = phonePage.cloneNode(true);
    outgoing.removeAttribute("id");
    for (const element of outgoing.querySelectorAll("[id]")) element.removeAttribute("id");
    outgoing.inert = true;
    outgoing.classList.toggle("is-outgoing", animated);
    const titleVisible = phoneAppBar.querySelector("tui-appbar[data-scrolled]") !== null;
    if (modalOpener) {
      outgoing.classList.add("modal-backdrop");
      Object.assign(modalOpener, { backdrop: outgoing, titleVisible });
    } else {
      attachPageSnapshot(outgoing, phoneScreens, phoneScroll.scrollTop, titleVisible);
    }
    const previousAppearance = statusBar.dataset.appearance;
    draw();
    if (!animated) return;

    const front = back ? outgoing : phonePage;
    const rear = back ? phonePage : outgoing;
    front.classList.add("is-front");
    phoneScreens.classList.toggle("is-sheet-transition", insideModal && state.platform === "ios");
    const axis = vertical ? "translateY" : "translateX";
    const childFrames = [{ transform: `${axis}(100%)` }, { transform: `${axis}(0)` }];
    const style = getComputedStyle(phone);
    const parentFrames = [
      { transform: vertical ? "none" : "translateX(0)", filter: "brightness(1)" },
      { transform: vertical ? "none" : "translateX(-100px)", filter: style.getPropertyValue("--screen-rear-filter").trim() },
    ];
    if (back) {
      childFrames.reverse();
      parentFrames.reverse();
    }
    const timing = {
      duration: parseFloat(style.getPropertyValue(back ? "--tui-duration-moderate" : "--tui-duration-slow")),
      easing: style.getPropertyValue(back ? "--tui-curve-expressive-exit" : "--tui-curve-expressive-standard").trim(),
      fill: "both",
    };
    const animations = [front.animate(childFrames, timing), rear.animate(parentFrames, timing)];

    let outgoingStatus = null;
    if (previousAppearance !== statusBar.dataset.appearance) {
      outgoingStatus = statusBar.cloneNode(false);
      outgoingStatus.removeAttribute("id");
      outgoingStatus.dataset.appearance = previousAppearance;
      statusBar.before(outgoingStatus);
      animations.push(outgoingStatus.animate([{ opacity: 1 }, { opacity: 0 }], timing));
      animations.push(statusBar.animate([{ opacity: 0 }, { opacity: 1 }], timing));
    }

    const motion = { outgoing, outgoingStatus, front, animations };
    previewMotion = motion;
    Promise.all(animations.map((animation) => animation.finished)).then(() => {
      if (previewMotion === motion) finishPreviewMotion();
    }, () => {});
  }

  function finishPreviewMotion() {
    if (!previewMotion) return;
    const { outgoing, outgoingStatus, front, animations } = previewMotion;
    previewMotion = null;
    for (const animation of animations) animation.cancel();
    front.classList.remove("is-front");
    phoneScreens.classList.remove("is-sheet-transition");
    if (outgoing.classList.contains("modal-backdrop")) outgoing.classList.remove("is-outgoing");
    else outgoing.remove();
    outgoingStatus?.remove();
  }

  function setPreview(next) {
    if (next === preview) return;
    finishLinkedScreenMotion();
    finishPreviewMotion();
    finishScreenLinksFade();
    if (next) fadeScreenLinks();
    previewStack.length = 0;
    preview = next;
    selectedBlock = null;
    document.body.toggleAttribute("data-preview", preview);
    syncLibraryInteractivity();
    previewToggle.setAttribute("aria-pressed", String(preview));
    const label = preview ? "В редактор" : "Предпросмотр";
    previewToggle.setAttribute("aria-label", label);
    previewToggle.title = label;
    byId("preview-label").textContent = label;
    previewToggle.querySelector(".tui-icon").dataset.icon = preview ? "edit" : "play";
    drawPhone();
    resetStageScroll();
    save();
  }

  function syncLibraryInteractivity() {
    library.inert = preview || (compactLayout.matches && !document.body.hasAttribute("data-library-open"));
  }

  function setLibraryOpen(open) {
    document.body.toggleAttribute("data-library-open", open);
    catalogToggle.setAttribute("aria-expanded", String(open));
    syncLibraryInteractivity();
  }

  function changeZoom(delta) {
    zoom = Math.min(1.5, Math.max(0.25, Math.round((currentScale + delta) * 100) / 100));
    fitPhone();
  }

  function revealBlock(id, focus = false) {
    const element = renderedBlock(id);
    if (!element) return;
    const target = element.getBoundingClientRect();
    const viewport = phoneContentBounds(element);
    if (target.top < viewport.top + 4) phoneScroll.scrollTop += (target.top - viewport.top - 4) / currentScale;
    else if (target.bottom > viewport.bottom - 4) phoneScroll.scrollTop += (target.bottom - viewport.bottom + 4) / currentScale;
    if (focus) element.querySelector(".block-hit")?.focus({ preventScroll: true });
  }

  function insertBlock(kind, index = activeScreen().blocks.length, values) {
    const screen = activeScreen();
    if (kind === "navigation" && hasAppBar(screen)) return;
    const position = kind === "navigation" ? 0 : Math.max(Number(hasAppBar(screen)), index);
    const block = makeBlock(kind, values);
    screen.blocks.splice(position, 0, block);
    selectedBlock = block.id;
    drawPhone();
    revealBlock(block.id);
    save();
    announce(`Добавлен компонент «${componentCatalog[kind].label}»`);
  }

  function moveBlock(from, to, focus = false) {
    const screen = activeScreen();
    const list = screen.blocks;
    const first = Number(hasAppBar(screen));
    if (from < first || from === to || to < first || to >= list.length) return;
    const [block] = list.splice(from, 1);
    list.splice(to, 0, block);
    selectedBlock = block.id;
    drawPhone();
    revealBlock(block.id, focus);
    save();
    announce(`Позиция компонента ${to + 1} из ${list.length}`);
  }

  function deleteSelectedBlock() {
    const index = activeIndex();
    if (index < 0) return;
    undoneBlockDeletions.length = 0;
    removeBlock(activeScreen(), index);
  }

  function removeBlock(screen, index) {
    const list = screen.blocks;
    const [removed] = list.splice(index, 1);
    blockDeletions.push({
      screenId: screen.id,
      block: removed,
      index,
      previousId: list[index - 1]?.id,
      nextId: list[index]?.id,
    });
    showBlockChange(screen, list[Math.min(index, list.length - 1)]?.id ?? null);
    announce(`Удалён компонент «${componentCatalog[removed.kind].label}»`);
  }

  function undoBlockDeletion() {
    const deletion = blockDeletions.at(-1);
    const screen = state.screens.find(({ id }) => id === deletion.screenId);
    const { block, previousId, nextId } = deletion;
    if (block.kind === "navigation" && hasAppBar(screen)) {
      announce("На экране уже есть панель навигации");
      return;
    }
    blockDeletions.pop();
    const next = screen.blocks.findIndex(({ id }) => id === nextId);
    const previous = screen.blocks.findIndex(({ id }) => id === previousId);
    let index = deletion.index;
    if (next !== -1) index = next;
    else if (previous !== -1) index = previous + 1;
    const position = block.kind === "navigation" ? 0 : Math.max(Number(hasAppBar(screen)), index);
    screen.blocks.splice(position, 0, block);
    undoneBlockDeletions.push({ screenId: screen.id, blockId: block.id });
    showBlockChange(screen, block.id);
    announce(`Восстановлен компонент «${componentCatalog[block.kind].label}»`);
  }

  function redoBlockDeletion() {
    const { screenId, blockId } = undoneBlockDeletions.pop();
    const screen = state.screens.find(({ id }) => id === screenId);
    const index = screen.blocks.findIndex(({ id }) => id === blockId);
    if (index >= 0) removeBlock(screen, index);
  }

  function showBlockChange(screen, blockId) {
    const screenChanged = state.current !== screen.id;
    state.current = screen.id;
    selectedBlock = blockId;
    if (screenChanged) drawScreens();
    drawPhone({ resetScroll: screenChanged });
    if (selectedBlock) revealBlock(selectedBlock, true);
    else byId("screen-settings").focus();
    save();
  }

  function createField(key, spec, value, isBlockField = false) {
    const label = document.createElement("label");
    const caption = document.createElement("span");
    caption.textContent = spec.label;
    label.append(caption);
    if (isBlockField) label.className = ["checkbox", "switch"].includes(spec.type) ? "block-toggle" : "block-field";
    if (spec.layouts) label.dataset.appbarLayouts = spec.layouts.join(" ");
    if (spec.forAction) label.dataset.appbarActionField = spec.forAction;
    if (spec.avatarContents) label.dataset.avatarContents = spec.avatarContents.join(" ");
    let input;
    if (spec.choices || ["destination", "header"].includes(spec.type)) {
      input = document.createElement("select");
      if (spec.type === "destination") {
        input.add(new Option(spec.emptyLabel ?? "Без перехода", ""));
        for (const screen of state.screens) {
          if (screen.id !== state.current) input.add(new Option(screen.name, screen.id));
        }
      } else if (spec.type === "header") {
        const headers = activeScreen().blocks.filter(({ kind }) => kind === "heading");
        input.add(new Option(headers.length ? "Верхний Header (автоматически)" : "Добавьте Header на экран", ""));
        headers.forEach(({ id, values }, index) => input.add(new Option(`${index + 1}. ${values.title}`, id)));
      } else {
        for (const [option, text] of Object.entries(spec.choices)) input.add(new Option(text, option));
      }
      input.value = value;
      if (input.selectedIndex < 0) input.selectedIndex = 0;
      label.insertAdjacentHTML("beforeend", studioIcon(isBlockField ? "property-chevron" : "select", "select-chevron"));
    } else {
      input = document.createElement("input");
      input.type = spec.type === "switch" ? "checkbox" : spec.type || "text";
      input.required = Boolean(spec.required);
      if (input.type === "checkbox") input.checked = value;
      else if (input.type === "file") {
        input.accept = spec.accept;
        if (isBlockField) {
          const status = document.createElement("span");
          status.className = "block-file-value";
          status.textContent = value ? "Выбрано" : "Не выбрано";
          status.toggleAttribute("data-empty", !value);
          label.append(status);
          label.insertAdjacentHTML("beforeend", studioIcon("property-pencil", "select-chevron"));
          input.setAttribute("aria-label", spec.label);
        }
      }
      else {
        input.maxLength = spec.maxLength ?? 220;
        input.value = value;
      }
    }
    input.name = key;
    if (spec.type === "switch") {
      input.setAttribute("role", "switch");
      const selection = document.createElement("tui-selection");
      selection.append(input);
      label.append(selection);
    } else label.append(input);
    return label;
  }

  function createBlockField(key, spec, values) {
    let field = createField(key, spec, values[key], true);
    if (spec.visibilityField) {
      const visible = values[spec.visibilityField];
      const toggle = createField(spec.visibilityField, { label: spec.label, type: "switch" }, visible, true);
      const input = field.querySelector("input");
      input.id = `block-field-${key}`;
      input.disabled = !visible;
      toggle.firstElementChild.className = "sr-only";
      toggle.querySelector("input").setAttribute("aria-controls", input.id);
      const text = field;
      text.className = "block-optional-text";
      field = document.createElement("div");
      field.className = "block-field block-optional-field";
      field.append(text, toggle);
    }
    if (spec.cellTypes) field.dataset.cellTypes = spec.cellTypes.join(" ");
    return field;
  }

  function syncAppBarFields() {
    const titleHeader = blockFields.querySelector('[name="titleHeader"]');
    if (titleHeader) {
      const enabled = blockFields.querySelector('[name="titleOnScroll"]').checked;
      titleHeader.closest("label").hidden = !enabled;
      titleHeader.disabled = !enabled || titleHeader.options.length < 2;
    }
    const layout = blockFields.querySelector('[name="rightLayout"]')?.value;
    for (const label of blockFields.querySelectorAll("[data-appbar-layouts]")) {
      const { appbarLayouts, appbarActionField } = label.dataset;
      const action = appbarActionField && blockFields.querySelector(`[name="${appbarActionField}"]`)?.value;
      const visible = appbarLayouts.split(" ").includes(layout) && (!appbarActionField || action === "navigate");
      label.hidden = !visible;
      label.querySelector("input, select").disabled = !visible;
    }
  }

  function createPropertyGroup({ title, toggle, fields: keys }, fields, values) {
    const group = document.createElement("div");
    group.className = "block-property-group";
    const content = document.createElement("div");
    content.className = "block-property-group-fields";
    if (toggle || title) {
      group.setAttribute("role", "group");
      const heading = toggle ? createBlockField(toggle, fields[toggle], values) : document.createElement("h3");
      heading.classList.add("block-property-group-heading");
      const caption = toggle ? heading.firstElementChild : heading;
      if (title) caption.textContent = title;
      caption.id = `block-property-group-${toggle ?? "text"}`;
      group.setAttribute("aria-labelledby", caption.id);
      group.append(heading);
    }
    if (toggle === "cellNavigationEnabled") group.dataset.cellNavigation = "";
    content.replaceChildren(...keys.map((key) => createBlockField(key, fields[key], values)));
    if (toggle) {
      const body = document.createElement("div");
      body.className = "block-property-group-body";
      body.id = `block-property-fields-${toggle}`;
      body.inert = !values[toggle];
      group.querySelector(".block-property-group-heading input").setAttribute("aria-controls", body.id);
      const clip = document.createElement("div");
      clip.className = "block-property-group-clip";
      clip.append(content);
      body.append(clip);
      group.append(body);
    } else {
      group.append(content);
    }
    return group;
  }

  function syncCellTypeFields({ cellType, showCellRight }) {
    for (const field of blockFields.querySelectorAll("[data-cell-types]")) {
      field.hidden = !field.dataset.cellTypes.split(" ").includes(cellType);
    }
    const navigation = blockFields.querySelector("[data-cell-navigation]");
    if (navigation) {
      navigation.hidden = !cellDestinationTypes.includes(cellType) || (cellType === "button" && !showCellRight);
    }
  }

  function syncCellAvatarFields() {
    const content = blockFields.querySelector('[name="avatarContent"]')?.value;
    for (const label of blockFields.querySelectorAll("[data-avatar-contents]")) {
      const field = label.querySelector("input, select");
      const modes = label.dataset.avatarContents;
      const visible = modes.split(" ").includes(content);
      label.hidden = field.disabled = !visible;
      if (field.name === "avatarIconColor") label.firstElementChild.textContent = content === "icon" ? "Цвет иконки" : "Цвет текста";
    }
  }

  function showBlockProperties(visible) {
    catalogPanel.hidden = visible;
    blockProperties.hidden = !visible;
    library.setAttribute("aria-labelledby", visible ? blockPropertiesTitle.id : "library-title");
  }

  function openBlockProperties(focus = false) {
    const block = activeScreen().blocks[activeIndex()];
    if (!block) return;
    if (editingBlockId !== block.id) {
      editingBlockId = block.id;
      const { fields, label, name, propertyGroups = [{ fields: Object.keys(fields) }] } = componentCatalog[block.kind];
      blockPropertiesTitle.textContent = label;
      byId("block-properties-subtitle").textContent = name;
      blockFields.replaceChildren(...propertyGroups.map((group) => createPropertyGroup(group, fields, block.values)));
      syncAppBarFields();
      syncCellTypeFields(block.values);
      syncCellAvatarFields();
      showBlockProperties(true);
      blockFields.scrollTop = 0;
    }
    if (compactLayout.matches) setLibraryOpen(true);
    if (focus) blockFields.querySelector('input:not(:disabled), select:not(:disabled)')?.focus({ preventScroll: true });
  }

  function closeBlockProperties(restoreFocus = false) {
    if (!editingBlockId) return;
    editingBlockId = null;
    showBlockProperties(false);
    if (restoreFocus) revealBlock(selectedBlock, true);
  }

  async function readAvatarImage(file) {
    const source = URL.createObjectURL(file);
    try {
      const image = new Image();
      image.src = source;
      await image.decode();
      const side = Math.min(image.naturalWidth, image.naturalHeight);
      const size = Math.min(side, 224);
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = size;
      const x = (image.naturalWidth - side) / 2;
      const y = (image.naturalHeight - side) / 2;
      canvas.getContext("2d").drawImage(image, x, y, side, side, 0, 0, size, size);
      return canvas.toDataURL("image/webp", .9);
    } finally {
      URL.revokeObjectURL(source);
    }
  }

  async function updateAvatarImage(input, screen, block) {
    const file = input.files[0];
    if (!file) return;
    avatarImageRequests.set(block, file);
    input.setCustomValidity("");
    try {
      const image = await readAvatarImage(file);
      if (avatarImageRequests.get(block) !== file || !state.screens.includes(screen) || !screen.blocks.includes(block)) return;
      block.values.avatarImage = image;
      if (screen === activeScreen() && editingBlockId === block.id) {
        const status = blockFields.querySelector(".block-file-value");
        status.textContent = file.name;
        status.removeAttribute("data-empty");
      }
      if (screen === activeScreen()) drawPhone();
      save();
    } catch {
      if (avatarImageRequests.get(block) !== file || !input.isConnected || input.disabled) return;
      input.value = "";
      input.setCustomValidity("Не удалось открыть изображение");
      input.reportValidity();
    } finally {
      if (avatarImageRequests.get(block) === file) avatarImageRequests.delete(block);
    }
  }

  function updateBlockProperty({ target, isComposing }) {
    if (isComposing) return;
    const screen = activeScreen();
    const block = screen.blocks[activeIndex()];
    if (!block || block.id !== editingBlockId) return;
    const { name, type, required } = target;
    if (type === "file") {
      updateAvatarImage(target, screen, block);
      return;
    }
    const value = type === "checkbox" ? target.checked : target.value.trim();
    if (required && value === "") {
      target.setAttribute("aria-invalid", "true");
      return;
    }
    target.removeAttribute("aria-invalid");
    if (block.values[name] === value) return;
    block.values[name] = value;
    if (["titleOnScroll", "rightLayout", "rightAction", "secondAction"].includes(name)) syncAppBarFields();
    if (name === "cellType" || name === "showCellRight") syncCellTypeFields(block.values);
    if (name === "avatarContent") syncCellAvatarFields();
    const controlledField = target.getAttribute("aria-controls");
    if (controlledField) {
      const controlled = byId(controlledField);
      if (controlled instanceof HTMLInputElement) controlled.disabled = !value;
      else if (controlled) controlled.inert = !value;
    }
    drawPhone();
    save();
  }

  function openScreenProperties(mode) {
    const values = mode === "add" ? {
      name: `Экран ${state.screens.length + 1}`, presentation: "fullscreen", surface: "base",
    } : activeScreen();
    dialogMode = mode;
    dialogTrigger = document.activeElement;
    byId("properties-title").textContent = mode === "add" ? "Новый экран" : "Настройки экрана";
    byId("dialog-submit").textContent = mode === "add" ? "Добавить экран" : "Сохранить";
    removeScreenButton.hidden = mode !== "screen" || state.screens.length < 2;
    removeScreenButton.textContent = "Удалить экран";
    delete removeScreenButton.dataset.confirm;
    screenFieldArea.replaceChildren(...Object.entries(screenFields).map(([key, spec]) => createField(key, spec, values[key])));
    dialog.showModal();
    const first = screenFieldArea.querySelector("input[type=text]");
    first?.focus();
    if (mode === "add") first?.select();
  }

  function readPropertyValues(fields) {
    const inputs = Array.from(fields.querySelectorAll("input, select"));
    const invalid = inputs.find((input) => !input.disabled && input.required && !input.value.trim());
    if (invalid) {
      invalid.value = "";
      invalid.reportValidity();
      return null;
    }
    return Object.fromEntries(inputs.map((input) => [input.name, input.type === "checkbox" ? input.checked : input.value.trim()]));
  }

  function startDrag(event, payload) {
    dragged = payload;
    event.dataTransfer.effectAllowed = payload.kind ? "copy" : "move";
    event.dataTransfer.setData("application/x-tui-component", payload.kind || payload.id);
    if (payload.id) event.target.closest(".block").classList.add("is-dragging");
    positionBlockToolbar();
  }

  function clearDropMark() {
    dropLine.remove();
    phonePage.removeAttribute("data-dropping");
  }

  function finishDrag() {
    dragged = null;
    clearDropMark();
    blocks.querySelector(".is-dragging")?.classList.remove("is-dragging");
    positionBlockToolbar();
  }

  function dropSlot(clientY) {
    const content = [...blocks.querySelectorAll("[data-block]")];
    const appBar = phoneAppBar.firstElementChild;
    if (dragged.kind === "navigation") return { index: 0, anchor: content[0], after: false };
    const index = content.findIndex((entry) => {
      const rect = entry.getBoundingClientRect();
      return clientY < rect.top + rect.height / 2;
    });
    const after = index === -1;
    const anchor = after ? content.at(-1) ?? appBar : content[index];
    const previous = after ? null : content[index - 1] ?? appBar;
    return { index: Number(hasAppBar(activeScreen())) + (after ? content.length : index), anchor, previous, after };
  }

  byId("search").addEventListener("input", drawCatalog);
  catalog.addEventListener("click", ({ target }) => {
    const item = target.closest("[data-component]");
    if (!item) return;
    const index = activeIndex();
    insertBlock(item.dataset.component, index === -1 ? undefined : index + 1);
    if (compactLayout.matches && document.body.hasAttribute("data-library-open")) {
      setLibraryOpen(false);
      catalogToggle.focus();
    }
  });
  catalog.addEventListener("dragstart", (event) => {
    const item = event.target.closest("[data-component]");
    if (item && !item.disabled) startDrag(event, { kind: item.dataset.component });
  });
  phone.addEventListener("dragstart", (event) => {
    const block = event.target.closest('.block-hit[draggable="true"]')?.closest(".block");
    if (block) startDrag(event, { id: block.dataset.block });
  });
  phone.addEventListener("dragover", (event) => {
    if (!dragged || preview) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = dragged.kind ? "copy" : "move";
    const scroll = phoneContentBounds();
    if (event.clientY < scroll.top + 24) phoneScroll.scrollTop -= 12;
    else if (event.clientY > scroll.bottom - 24) phoneScroll.scrollTop += 12;
    const { anchor, previous, after } = dropSlot(event.clientY);
    phonePage.setAttribute("data-dropping", "");
    if (anchor) {
      const gap = previous ? anchor.getBoundingClientRect().top - previous.getBoundingClientRect().bottom : 0;
      dropLine.style.insetBlockStart = after ? "auto" : `${-Math.max(0, gap) / (2 * currentScale)}px`;
      dropLine.toggleAttribute("data-after", after);
      if (dropLine.parentElement !== anchor) anchor.append(dropLine);
    }
  });
  phone.addEventListener("dragleave", (event) => {
    if (!phone.contains(event.relatedTarget)) clearDropMark();
  });
  phone.addEventListener("drop", (event) => {
    if (!dragged || preview) return;
    event.preventDefault();
    const { index } = dropSlot(event.clientY);
    if (dragged.kind) insertBlock(dragged.kind, index);
    else {
      const from = activeScreen().blocks.findIndex(({ id }) => id === dragged.id);
      moveBlock(from, index > from ? index - 1 : index);
    }
    finishDrag();
  });
  document.addEventListener("dragend", finishDrag);
  phoneScroll.addEventListener("scroll", () => {
    syncAppBarTitle();
    positionBlockToolbar();
    scheduleScreenLinks();
  }, { passive: true });

  stage.addEventListener("click", ({ target }) => {
    if ((target !== stage && target !== linkedScreens && target !== incomingScreens) || !selectedBlock) return;
    selectedBlock = null;
    drawSelection();
  });
  phonePage.addEventListener("click", ({ target, detail }) => {
    if (preview) {
      const action = target.closest("[data-destination], [data-preview-back]");
      if (action) {
        navigatePreview(action);
        return;
      }
      const screenAction = target.closest("[data-screen-action]");
      if (screenAction) {
        runScreenAction(screenAction);
        return;
      }
      const chip = target.closest(".tui-chip__action");
      if (chip) chip.setAttribute("aria-pressed", String(chip.getAttribute("aria-pressed") !== "true"));
    } else {
      const hit = target.closest(".block-hit");
      selectedBlock = hit?.closest(".block").dataset.block ?? null;
      drawSelection();
      if (hit) openBlockProperties(detail === 0);
    }
  });
  phonePage.addEventListener("keydown", (event) => {
    if (!event.altKey || !["ArrowUp", "ArrowDown"].includes(event.key)) return;
    if (!event.target.matches('.block-hit[draggable="true"][aria-pressed="true"]')) return;
    event.preventDefault();
    const index = activeIndex();
    moveBlock(index, index + (event.key === "ArrowUp" ? -1 : 1), true);
  });
  blockFields.addEventListener("input", updateBlockProperty);
  blockFields.addEventListener("compositionend", updateBlockProperty);
  byId("back-to-catalog").addEventListener("click", () => {
    closeBlockProperties();
    byId("search").focus();
  });
  duplicateBlockButton.addEventListener("click", () => {
    const index = activeIndex();
    const block = activeScreen().blocks[index];
    if (block) insertBlock(block.kind, index + 1, block.values);
  });
  byId("delete-block").addEventListener("click", deleteSelectedBlock);
  screens.addEventListener("click", ({ target }) => {
    const tab = target.closest("[data-screen]");
    if (tab && (tab.dataset.screen !== state.current || previewStack.length)) switchScreen(tab.dataset.screen, true);
  });
  screenLinksLayer.addEventListener("click", ({ target }) => {
    const button = target.closest("[data-linked-screen]");
    if (button) switchScreen(button.dataset.linkedScreen, true, button);
  });
  byId("add-screen").addEventListener("click", () => openScreenProperties("add"));
  byId("screen-settings").addEventListener("click", () => openScreenProperties("screen"));
  document.querySelector(".device-tools").addEventListener("click", ({ target }) => {
    const control = target.closest("[data-preset], [data-theme]");
    if (!control || control.getAttribute("aria-pressed") === "true") return;
    finishLinkedScreenMotion();
    finishPreviewMotion();
    if (control.dataset.preset) state.platform = control.dataset.preset;
    if (control.dataset.theme) state.theme = control.dataset.theme;
    drawPhone();
    save();
  });
  for (const id of ["close-dialog", "cancel-dialog"]) byId(id).addEventListener("click", () => dialog.close());
  dialog.addEventListener("close", () => {
    if (dialogTrigger?.isConnected) dialogTrigger.focus({ preventScroll: true });
    else if (selectedBlock) revealBlock(selectedBlock, true);
  });
  removeScreenButton.addEventListener("click", () => {
    if (state.screens.length < 2) return;
    if (!removeScreenButton.hasAttribute("data-confirm")) {
      removeScreenButton.setAttribute("data-confirm", "");
      removeScreenButton.textContent = "Подтвердить удаление";
      return;
    }
    const index = state.screens.indexOf(activeScreen());
    const [removed] = state.screens.splice(index, 1);
    blockDeletions = blockDeletions.filter(({ screenId }) => screenId !== removed.id);
    undoneBlockDeletions = undoneBlockDeletions.filter(({ screenId }) => screenId !== removed.id);
    const remainingBlocks = [...state.screens.flatMap(({ blocks }) => blocks), ...blockDeletions.map(({ block }) => block)];
    for (const { kind, values } of remainingBlocks) {
      for (const [key, { type }] of Object.entries(componentCatalog[kind].fields)) {
        if (type === "destination" && values[key] === removed.id) values[key] = "";
      }
    }
    dialog.close();
    switchScreen(state.screens[Math.min(index, state.screens.length - 1)].id);
    announce(`Удалён экран «${removed.name}»`);
  });
  screenForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const values = readPropertyValues(screenFieldArea);
    if (!values) return;
    dialog.close();
    if (dialogMode === "add") {
      const id = newId();
      state.screens.push({ ...values, id, blocks: [] });
      switchScreen(id);
      screens.querySelector('[aria-current="page"]').scrollIntoView({ block: "nearest", inline: "nearest" });
      announce(`Добавлен экран «${values.name}»`);
    } else {
      Object.assign(activeScreen(), values);
      drawScreens();
      drawPhone();
      save();
      announce("Изменения сохранены");
    }
  });
  previewToggle.addEventListener("click", () => setPreview(!preview));
  catalogToggle.addEventListener("click", () => {
    const open = !document.body.hasAttribute("data-library-open");
    if (!open) closeBlockProperties();
    setLibraryOpen(open);
    if (open) byId("search").focus();
  });
  document.addEventListener("keydown", (event) => {
    if (byId("screen-editor").hidden || dialog.open || event.defaultPrevented || event.isComposing) return;
    const deletionShortcut = event.metaKey && !event.altKey && !event.ctrlKey &&
      (event.code === "KeyZ" || event.key.toLowerCase() === "z");
    const canApply = event.shiftKey ? undoneBlockDeletions.length : blockDeletions.length;
    if (deletionShortcut && !preview && canApply) {
      const { target } = event;
      if (target instanceof HTMLElement && (target.isContentEditable || target.matches("input, textarea, select"))) return;
      event.preventDefault();
      if (event.shiftKey) redoBlockDeletion();
      else undoBlockDeletion();
      return;
    }
    if (event.key !== "Escape") return;
    if (preview) {
      setPreview(false);
      previewToggle.focus();
    } else if (editingBlockId) {
      closeBlockProperties(true);
    } else if (selectedBlock) {
      selectedBlock = null;
      drawSelection();
    }
  });
  byId("zoom-in").addEventListener("click", () => changeZoom(0.10));
  byId("zoom-out").addEventListener("click", () => changeZoom(-0.10));
  byId("zoom-fit").addEventListener("click", () => {
    zoom = null;
    fitPhone();
    resetStageScroll();
  });
  reducedMotion.addEventListener("change", (event) => {
    if (!event.matches) return;
    finishPreviewMotion();
    finishScreenLinksFade();
    linkedScreenMotion?.transition.skipTransition();
  });
  compactLayout.addEventListener("change", () => {
    if (compactLayout.matches && editingBlockId) setLibraryOpen(true);
    else syncLibraryInteractivity();
  });
  new ResizeObserver(fitPhone).observe(stage);
  const screenLinkObserver = new ResizeObserver(scheduleScreenLinks);
  for (const element of [deviceView, phoneAppBar, blocks]) screenLinkObserver.observe(element);
  scrollTitleObserver.observe(phoneScroll);
  scrollTitleObserver.observe(blocks);
  syncLibraryInteractivity();
  drawCatalog();
  drawScreens();
  drawPhone();
  resetStageScroll();
  save();
}
