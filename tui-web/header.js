{
  const headingText = [
    ".tui-header__caption", ".tui-header__title", ".tui-header__subtitle", ".tui-header__description",
    ".tui-card-large__caption", ".tui-card-large__title", ".tui-card-large__subtitle", ".tui-card-large__description",
    ".tui-card-large__copy > [data-lines]",
  ].join(", ");
  const captions = ".tui-header__caption, .tui-card-large__caption";
  const cardLabels = ".tui-card-large__title, .tui-card-large__subtitle";
  const subtitles = ".tui-header__subtitle";

  class TuiHeader extends HTMLElement {
    static observedAttributes = ["data-skeleton"];

    #labels = new Set();
    #resize = new ResizeObserver((entries) => {
      for (const { target } of entries) this.#checkOverflow(target);
    });
    #content = new MutationObserver(() => this.#observeLabels());
    #listeners;

    connectedCallback() {
      this.#listeners = new AbortController();
      this.ownerDocument.fonts.addEventListener("loadingdone", this.#observeLabels, { signal: this.#listeners.signal });
      this.#content.observe(this, {
        childList: true, subtree: true, characterData: true, attributeFilter: ["data-lines", "hidden"],
      });
      this.#observeLabels();
      this.#syncLoading();
    }

    disconnectedCallback() {
      this.#listeners.abort();
      this.#resize.disconnect();
      this.#content.disconnect();
    }

    attributeChangedCallback() {
      if (this.isConnected) this.#syncLoading();
    }

    #syncLoading() {
      if (this.hasAttribute("data-skeleton")) this.setAttribute("aria-busy", "true");
      else this.removeAttribute("aria-busy");
    }

    #observeLabels = () => {
      this.#resize.disconnect();
      for (const label of this.#labels) {
        label.removeAttribute("data-tui-header-clamp");
        label.removeAttribute("data-tui-header-single");
        label.removeAttribute("data-tui-header-overflow");
        label.style.removeProperty("--tui-header-max-lines");
      }
      this.#labels.clear();
      for (const block of this.querySelectorAll(headingText)) {
        if (block.closest("tui-header") !== this) continue;
        const label = block.querySelector(":scope > .tui-header__label") ?? block;
        const explicitLines = Number(block.dataset.lines);
        const defaultLines = block.matches(`${cardLabels}, ${subtitles}`) ? 2 : 0;
        const lines = block.matches(captions) ? 1
          : block.dataset.lines === "auto" ? 0
          : Number.isInteger(explicitLines) && explicitLines > 0 ? explicitLines
          : defaultLines;
        if (!lines) continue;
        this.#labels.add(label);
        label.style.setProperty("--tui-header-max-lines", lines);
        label.setAttribute("data-tui-header-clamp", "");
        label.toggleAttribute("data-tui-header-single", lines === 1);
        this.#resize.observe(label);
        this.#checkOverflow(label);
      }
    };

    #checkOverflow(label) {
      label.toggleAttribute("data-tui-header-overflow", label.scrollWidth > label.clientWidth + 1
        || label.scrollHeight > label.clientHeight + 1);
    }
  }

  customElements.define("tui-header", TuiHeader);
}
