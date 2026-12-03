const chipReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

function chipTiming(element, duration, curve) {
  const style = getComputedStyle(element);
  return {
    duration: parseFloat(style.getPropertyValue(`--tui-duration-${duration}`)),
    easing: style.getPropertyValue(`--tui-curve-${curve}`).trim(),
  };
}

class TuiChip extends HTMLElement {
  #resizeObserver = new ResizeObserver((entries) => {
    for (const { target } of entries) this.#updateOverflow(target);
  });
  #contentObserver = new MutationObserver(() => this.#observeLabels());

  connectedCallback() {
    this.#contentObserver.observe(this, { childList: true, subtree: true, characterData: true });
    this.addEventListener("click", this.#onRemove);
    this.#observeLabels();
  }

  disconnectedCallback() {
    this.#contentObserver.disconnect();
    this.#resizeObserver.disconnect();
    this.removeEventListener("click", this.#onRemove);
  }

  #observeLabels() {
    this.#resizeObserver.disconnect();
    for (const label of this.querySelectorAll(".tui-chip__label")) {
      this.#resizeObserver.observe(label);
      this.#updateOverflow(label);
    }
  }

  #updateOverflow(label) {
    label.toggleAttribute("data-overflow", label.scrollWidth > label.clientWidth);
  }

  #onRemove = (event) => {
    const button = event.target.closest(".tui-chip__remove");
    if (!button || button.parentElement !== this || button.disabled) return;
    if (!this.dispatchEvent(new CustomEvent("tui-chip-remove", { bubbles: true, cancelable: true }))) return;

    const group = this.closest("tui-chip-group");
    if (group) group.removeChip(this);
    else this.dismiss();
  };

  async dismiss() {
    if (this.inert) return;
    this.inert = true;
    if (!chipReducedMotion.matches) {
      const animation = this.animate([{ opacity: 1, scale: 1 }, { opacity: 0, scale: .9 }],
        { ...chipTiming(this, "fast", "productive-standard"), fill: "forwards" });
      await animation.finished.catch(() => {});
    }
    this.remove();
  }
}

customElements.define("tui-chip", TuiChip);

window.tuiAndroidRipple?.register(
  'tui-chip:not([data-press="scale"], [data-skeleton]) > .tui-chip__action:is(button, a[href], label:has(.tui-chip__control:enabled))',
);
