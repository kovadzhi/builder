window.tuiAndroidRipple = (() => {
  // Bounded ripple timings from AndroidX Compose Material 3.
  const enterDuration = 225;
  const fadeInDuration = 75;
  const fadeOutDuration = 150;
  const radiusEasing = "cubic-bezier(0.4, 0, 0.2, 1)";
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const activePointers = new Map();
  const latestRipple = new WeakMap();
  const disabled = ':disabled, [aria-disabled="true"]';
  const actionSelector = 'button, a[href], input, select, textarea, [role="button"], [role="link"]';
  let surfaceSelector = "[data-tui-android-ripple]";

  function findSurface(target) {
    if (reducedMotion.matches || !(target instanceof Element)) return null;
    const surface = target.closest(surfaceSelector);
    if (!surface || surface.closest("[data-tui-platform]")?.dataset.tuiPlatform !== "android") return null;

    const control = surface instanceof HTMLLabelElement ? surface.control : null;
    if (surface.matches(disabled) || control?.matches(disabled)) return null;
    const action = target.closest(actionSelector);
    if (action && action !== surface && action !== control && surface.contains(action)) return null;
    return surface;
  }

  function startRipple(surface, pointer) {
    const bounds = surface.getBoundingClientRect();
    const { clientWidth: width, clientHeight: height } = surface;
    if (!width || !height || !bounds.width || !bounds.height) return null;
    latestRipple.get(surface)?.dispose();

    const x = pointer ? (pointer.clientX - bounds.left) * width / bounds.width : width / 2;
    const y = pointer ? (pointer.clientY - bounds.top) * height / bounds.height : height / 2;
    const radius = Math.hypot(width, height) / 2 + 10;
    const offset = (centerX, centerY) => `${centerX - radius}px ${centerY - radius}px`;
    const layer = document.createElement("span");
    const disc = document.createElement("span");
    layer.className = "tui-android-ripple";
    layer.setAttribute("aria-hidden", "true");
    disc.className = "tui-android-ripple__disc";
    disc.style.setProperty("--tui-android-ripple-diameter", `${radius * 2}px`);
    layer.append(disc);
    surface.classList.add("tui-android-ripple-surface");
    surface.prepend(layer);

    const movement = disc.animate({ translate: [offset(x, y), offset(width / 2, height / 2)] },
      { duration: enterDuration, fill: "both" });
    disc.animate({ scale: [Math.max(width, height) * 0.3 / radius, 1] },
      { duration: enterDuration, easing: radiusEasing, fill: "both" });
    const fadeIn = layer.animate({ opacity: [0, 1] }, { duration: fadeInDuration, fill: "both" });

    function dispose() {
      for (const animation of layer.getAnimations({ subtree: true })) animation.cancel();
      layer.remove();
      if (latestRipple.get(surface) === ripple) latestRipple.delete(surface);
    }

    function release() {
      if (!layer.isConnected) return;
      fadeIn.finish();
      const delay = Math.max(0, enterDuration - (movement.currentTime ?? 0));
      const fadeOut = layer.animate({ opacity: [1, 0] }, { delay, duration: fadeOutDuration, fill: "forwards" });
      fadeOut.onfinish = dispose;
    }

    const ripple = { dispose, release, pointer: Boolean(pointer) };
    latestRipple.set(surface, ripple);
    return ripple;
  }

  document.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 || !event.isPrimary) return;
    const surface = findSurface(event.target);
    const ripple = surface && startRipple(surface, event);
    if (ripple) activePointers.set(event.pointerId, ripple);
  }, true);

  window.addEventListener("pointerup", (event) => {
    activePointers.get(event.pointerId)?.release();
    activePointers.delete(event.pointerId);
  }, true);

  window.addEventListener("pointercancel", (event) => {
    activePointers.get(event.pointerId)?.dispose();
    activePointers.delete(event.pointerId);
  }, true);

  window.addEventListener("blur", () => {
    for (const ripple of activePointers.values()) ripple.dispose();
    activePointers.clear();
  });

  document.addEventListener("click", (event) => {
    if (event.detail !== 0 || event.pointerType) return;
    const surface = findSurface(event.target);
    if (surface && !latestRipple.get(surface)?.pointer) startRipple(surface)?.release();
  }, true);

  return {
    register(selector) { surfaceSelector += `, ${selector}`; },
  };
})();
