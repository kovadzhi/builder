{
  const action = "tui-notification .tui-notification__surface:is(button:enabled, a[href])";
  window.tuiAndroidRipple?.register(action);

  class TuiNotification extends HTMLElement {
    #label;
    #resize = new ResizeObserver(([entry]) => {
      if (!entry || entry.target !== this.#label) return;
      const lineHeight = parseFloat(getComputedStyle(entry.target).lineHeight);
      this.toggleAttribute("data-notification-multiline", entry.contentRect.height > lineHeight * 2.5);
    });
    #children = new MutationObserver(() => this.#observeLabel());

    connectedCallback() {
      this.#children.observe(this, { childList: true, subtree: true });
      this.#observeLabel();
    }

    disconnectedCallback() {
      this.#children.disconnect();
      this.#resize.disconnect();
      this.#label = undefined;
    }

    #observeLabel() {
      const label = this.querySelector(":scope > .tui-notification__surface > .tui-notification__label");
      if (label === this.#label) return;
      this.#label = label;
      this.#resize.disconnect();
      this.removeAttribute("data-notification-multiline");
      if (label) this.#resize.observe(label);
    }
  }

  customElements.define("tui-notification", TuiNotification);
}
