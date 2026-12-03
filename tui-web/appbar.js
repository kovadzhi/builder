class TuiAppBar extends HTMLElement {
  static observedAttributes = [
    "data-tui-platform", "data-title-centered", "data-scroll-target", "data-scroll-effect",
  ];

  #scrollSource = null;
  #scrollLayer = null;
  #resizeObserver = new ResizeObserver(() => this.#updateLayout());
  #contentObserver = new MutationObserver(() => this.#observeLayout());

  connectedCallback() {
    this.#contentObserver.observe(this, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: ["hidden", "data-layout"],
    });
    this.#observeLayout();
    this.#connectScroll();
    document.fonts.ready.then(() => {
      if (this.isConnected) this.#updateLayout();
    });
  }

  disconnectedCallback() {
    this.#resizeObserver.disconnect();
    this.#contentObserver.disconnect();
    this.#scrollSource?.removeEventListener("scroll", this.#updateScroll);
    this.#scrollSource = null;
  }

  attributeChangedCallback(name, previous, next) {
    if (!this.isConnected || previous === next) return;
    if (name !== "data-title-centered") this.#connectScroll();
    this.#updateLayout();
  }

  #labels() {
    return [...this.querySelectorAll(".tui-appbar__title, .tui-appbar__subtitle")];
  }

  #observeLayout() {
    this.#resizeObserver.disconnect();
    const parts = this.querySelectorAll(".tui-appbar__row, .tui-appbar__leading, .tui-appbar__actions");
    for (const part of [...parts, ...this.#labels()]) this.#resizeObserver.observe(part);
    this.#updateLayout();
  }

  #updateLayout() {
    const row = this.querySelector(".tui-appbar__row");
    if (!row?.clientWidth) return;

    const labels = this.#labels().filter(label => !label.hidden);
    const leading = row.querySelector(".tui-appbar__leading")?.offsetWidth || 0;
    const trailing = row.querySelector(".tui-appbar__actions")?.offsetWidth || 0;
    const isIOS = this.dataset.tuiPlatform === "ios";
    const style = getComputedStyle(row);
    const available = row.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    const edge = Math.max(leading, trailing);
    const symmetry = edge + (isIOS && edge > 0 ? 16 : 0);
    const range = document.createRange();
    const intrinsic = Math.max(0, ...labels.map(label => {
      range.selectNodeContents(label);
      return range.getBoundingClientRect().width;
    }));
    const centered = isIOS
      ? intrinsic <= Math.max(0, available - symmetry * 2)
      : this.hasAttribute("data-title-centered");

    this.style.setProperty("--tui-appbar-side-space", `${Math.min(symmetry, Math.max(0, available / 2))}px`);
    this.toggleAttribute("data-content-centered", centered);
    for (const label of labels) {
      label.toggleAttribute("data-overflow", label.scrollWidth > label.clientWidth);
    }
  }

  #connectScroll() {
    const target = this.getAttribute("data-scroll-target");
    const source = target === "" ? window : target ? document.getElementById(target) : null;
    if (source !== this.#scrollSource) {
      this.#scrollSource?.removeEventListener("scroll", this.#updateScroll);
      this.#scrollSource = source;
      source?.addEventListener("scroll", this.#updateScroll, { passive: true });
    }

    const showLayer = this.dataset.tuiPlatform === "ios" && ["always", "auto"].includes(this.dataset.scrollEffect);
    if (showLayer && !this.#scrollLayer) {
      const layer = document.createElement("div");
      layer.className = "tui-appbar__scroll-effect";
      layer.setAttribute("aria-hidden", "true");
      for (let index = 0; index < 20; index += 1) {
        const step = document.createElement("span");
        step.style.setProperty("--tui-appbar-blur-step", String(index));
        layer.append(step);
      }
      this.prepend(layer);
      this.#scrollLayer = layer;
    } else if (!showLayer && this.#scrollLayer) {
      this.#scrollLayer.remove();
      this.#scrollLayer = null;
    }
    this.#updateScroll();
  }

  #updateScroll = () => {
    const offset = this.#scrollSource === window ? window.scrollY : this.#scrollSource?.scrollTop || 0;
    this.toggleAttribute("data-scrolled", offset > 0);
    this.style.setProperty("--tui-appbar-scroll-progress", `${Math.max(0, Math.min(1, offset / 32)) * 100}%`);
  };
}

customElements.define("tui-appbar", TuiAppBar);
