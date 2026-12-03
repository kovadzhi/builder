class TuiCardMedium extends HTMLElement {
  static observedAttributes = ["data-skeleton"];

  #text = [];
  #frame = 0;
  #resizeObserver = new ResizeObserver(() => this.#queueMeasure());
  #contentObserver = new MutationObserver(() => this.#observeText());

  connectedCallback() {
    this.#contentObserver.observe(this, {
      childList: true,
      subtree: true,
      characterData: true,
      attributeFilter: ["data-lines"],
    });
    this.ownerDocument.fonts.addEventListener("loadingdone", this.#queueMeasure);
    this.#observeText();
    this.#syncLoading();
  }

  disconnectedCallback() {
    this.#contentObserver.disconnect();
    this.#resizeObserver.disconnect();
    this.ownerDocument.fonts.removeEventListener("loadingdone", this.#queueMeasure);
    cancelAnimationFrame(this.#frame);
    this.#frame = 0;
  }

  attributeChangedCallback() {
    if (this.isConnected) this.#syncLoading();
  }

  #syncLoading() {
    if (this.hasAttribute("data-skeleton")) this.setAttribute("aria-busy", "true");
    else this.removeAttribute("aria-busy");
  }

  #observeText() {
    this.#resizeObserver.disconnect();
    this.#text = [...this.querySelectorAll(".tui-card-medium__title, .tui-card-medium__subtitle, .tui-card-medium__badge-label")]
      .filter(label => label.closest("tui-card-medium") === this);
    for (const label of this.#text) {
      const maxLines = Number(label.getAttribute("data-lines"));
      if (Number.isInteger(maxLines) && maxLines > 0) label.style.setProperty("--tui-card-medium-lines", maxLines);
      else label.style.removeProperty("--tui-card-medium-lines");
      this.#resizeObserver.observe(label);
    }
    this.#queueMeasure();
  }

  #queueMeasure = () => {
    if (this.#frame) return;
    this.#frame = requestAnimationFrame(() => {
      this.#frame = 0;
      for (const label of this.#text) {
        const overflow = label.scrollWidth > label.clientWidth + 1 || label.scrollHeight > label.clientHeight + 1;
        label.toggleAttribute("data-overflow", overflow);
        if (!overflow) continue;

        const lineHeight = parseFloat(getComputedStyle(label).lineHeight);
        if (!lineHeight) {
          label.style.removeProperty("--tui-card-medium-fade-offset");
          label.style.removeProperty("--tui-card-medium-fade-line");
          continue;
        }
        const visibleLines = Math.floor((label.clientHeight + .5) / lineHeight);
        label.style.setProperty("--tui-card-medium-fade-offset", `${Math.max(0, visibleLines - 1) * lineHeight}px`);
        label.style.setProperty("--tui-card-medium-fade-line", `${visibleLines ? lineHeight : 0}px`);
      }
    });
  };
}

customElements.define("tui-card-medium", TuiCardMedium);
window.tuiAndroidRipple?.register(
  'tui-card-medium:not([data-skeleton]) > .tui-card-medium__surface:is(button, a[href], label:has(> .tui-card-medium__control))',
);
