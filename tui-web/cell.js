class TuiCell extends HTMLElement {
  #resizeObserver = new ResizeObserver((entries) => {
    for (const { target } of entries) this.#updateOverflow(target);
  });
  #contentObserver = new MutationObserver(() => this.#observeLabels());

  connectedCallback() {
    this.#contentObserver.observe(this, { childList: true, subtree: true, characterData: true });
    this.#observeLabels();
    document.fonts.ready.then(() => {
      if (this.isConnected) this.#observeLabels();
    });
  }

  disconnectedCallback() {
    this.#contentObserver.disconnect();
    this.#resizeObserver.disconnect();
  }

  #observeLabels() {
    this.#resizeObserver.disconnect();
    for (const label of this.querySelectorAll(".tui-cell__text")) {
      this.#resizeObserver.observe(label);
      this.#updateOverflow(label);
    }
  }

  #updateOverflow(label) {
    label.toggleAttribute("data-overflow", label.scrollWidth > label.clientWidth);
  }
}

customElements.define("tui-cell", TuiCell);

window.tuiAndroidRipple?.register(
  "tui-cell:not([data-disabled]) > .tui-cell__row:is(button, a[href], label:has(tui-selection > input:enabled))",
);
