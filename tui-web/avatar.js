class TuiAvatar extends HTMLElement {
  static observedAttributes = ["data-initials", "data-size"];
  static #graphemes = new Intl.Segmenter(undefined, { granularity: "grapheme" });

  #label = null;
  #resizeObserver = new ResizeObserver(() => this.#updateOverflow());
  #contentObserver = new MutationObserver(() => this.#updateContent());

  connectedCallback() {
    this.addEventListener("load", this.#updateImage, true);
    this.addEventListener("error", this.#updateImage, true);
    this.#contentObserver.observe(this, {
      childList: true,
      characterData: true,
      subtree: true,
      attributeFilter: ["src", "srcset"],
    });
    this.#updateContent();
    document.fonts.ready.then(() => {
      if (this.isConnected) this.#updateOverflow();
    });
  }

  disconnectedCallback() {
    this.removeEventListener("load", this.#updateImage, true);
    this.removeEventListener("error", this.#updateImage, true);
    this.#contentObserver.disconnect();
    this.#resizeObserver.disconnect();
    this.#label = null;
  }

  attributeChangedCallback() {
    if (this.isConnected) this.#updateInitials();
  }

  #updateContent() {
    const surface = this.querySelector(":scope > .tui-avatar__surface");
    if (surface && !surface.hasAttribute("aria-hidden")) surface.setAttribute("aria-hidden", "true");
    const label = surface?.querySelector(".tui-avatar__label") ?? null;
    if (label !== this.#label) {
      this.#resizeObserver.disconnect();
      this.#label = label;
      if (label) this.#resizeObserver.observe(label);
    }
    this.#updateInitials();
    this.#updateImage();
    this.#updateOverflow();
  }

  #updateInitials() {
    const slot = this.querySelector(".tui-avatar__initials");
    if (!slot) return;
    const value = (this.dataset.initials ?? "").replace(/\s/gu, "");
    const limit = this.dataset.size === "xx-small" ? 1 : 2;
    const initials = Array.from(TuiAvatar.#graphemes.segment(value), ({ segment }) => segment).slice(0, limit).join("");
    if (slot.textContent !== initials) slot.textContent = initials;
  }

  #updateImage = () => {
    const image = this.querySelector(".tui-avatar__image");
    this.toggleAttribute("data-image-ready", Boolean(image?.complete && image.naturalWidth));
  };

  #updateOverflow() {
    const label = this.#label;
    if (label) label.toggleAttribute("data-overflow", label.scrollWidth > label.clientWidth);
  }
}

customElements.define("tui-avatar", TuiAvatar);
