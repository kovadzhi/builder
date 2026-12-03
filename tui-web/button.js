{
  const selector = "tui-button > .tui-button__control";
  window.tuiAndroidRipple?.register(selector);

  class TuiButton extends HTMLElement {
    static observedAttributes = ["data-state", "data-skeleton"];
    #control;
    #children = new MutationObserver(() => this.#watch());
    #resize = new ResizeObserver(() => this.#measure());
    #saved;

    connectedCallback() {
      this.addEventListener("click", this.#blockClick, true);
      this.#children.observe(this, { childList: true, subtree: true, characterData: true });
      this.#watch();
      document.fonts.ready.then(() => this.isConnected && this.#measure());
    }

    disconnectedCallback() {
      this.removeEventListener("click", this.#blockClick, true);
      this.#children.disconnect();
      this.#resize.disconnect();
    }

    attributeChangedCallback() {
      if (this.isConnected) this.#sync();
    }

    #blockClick = (event) => {
      if (!this.#control || !this.#control.contains(event.target) || this.#control.getAttribute("aria-disabled") !== "true") return;
      event.preventDefault();
      event.stopImmediatePropagation();
    };

    #watch() {
      const control = this.querySelector(":scope > .tui-button__control");
      if (control !== this.#control) {
        this.#restore();
        this.#syncLoader(false);
        this.#control = control;
      }
      this.#resize.disconnect();
      for (const label of this.querySelectorAll(".tui-button__label")) this.#resize.observe(label);
      this.#measure();
      this.#sync();
    }

    #measure() {
      for (const label of this.querySelectorAll(".tui-button__label")) {
        label.toggleAttribute("data-button-overflow", label.scrollWidth > label.clientWidth + 1);
      }
    }

    #sync() {
      const control = this.#control;
      if (!control) return;
      const busy = this.dataset.state === "loading";
      const skeleton = this.hasAttribute("data-skeleton");
      const disabled = this.dataset.state === "disabled" || skeleton;
      this.#syncLoader(busy && !skeleton);
      if (!busy && !disabled) {
        this.#restore();
        return;
      }
      this.#saved ??= {
        disabled: control.disabled,
        ariaDisabled: control.getAttribute("aria-disabled"),
        ariaBusy: control.getAttribute("aria-busy"),
      };
      if ("disabled" in control) control.disabled = this.#saved.disabled || disabled;
      this.#setAria("aria-disabled", "true");
      this.#setAria("aria-busy", busy ? "true" : this.#saved.ariaBusy);
    }

    #syncLoader(visible) {
      const loader = this.#control?.querySelector(":scope > tui-loader.tui-button__loader");
      if (!visible) {
        loader?.remove();
      } else if (!loader) {
        const indicator = document.createElement("tui-loader");
        indicator.className = "tui-button__loader";
        this.#control.append(indicator);
      }
    }

    #restore() {
      if (!this.#saved) return;
      if ("disabled" in this.#control) this.#control.disabled = this.#saved.disabled;
      this.#setAria("aria-disabled", this.#saved.ariaDisabled);
      this.#setAria("aria-busy", this.#saved.ariaBusy);
      this.#saved = undefined;
    }

    #setAria(name, value) {
      if (value === null) this.#control.removeAttribute(name);
      else this.#control.setAttribute(name, value);
    }
  }

  customElements.define("tui-button", TuiButton);
}
