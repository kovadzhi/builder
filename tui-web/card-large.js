const cardLargeReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

class TuiCardLarge extends HTMLElement {
  static observedAttributes = ["data-skeleton"];

  #listeners;
  #press;
  #skipPointerClick = false;
  #resizeObserver = new ResizeObserver((entries) => {
    for (const { target } of entries) this.#updateOverflow(target);
  });
  #contentObserver = new MutationObserver(() => this.#observeLabels());

  connectedCallback() {
    this.#listeners = new AbortController();
    const options = { signal: this.#listeners.signal };
    this.addEventListener("pointerdown", this.#pointerDown, options);
    this.addEventListener("pointermove", this.#pointerMove, options);
    this.addEventListener("pointerup", this.#pointerUp, options);
    this.addEventListener("pointercancel", this.#cancelPress, options);
    this.addEventListener("pointerleave", this.#cancelPress, options);
    this.addEventListener("keydown", this.#keyDown, options);
    this.addEventListener("keyup", this.#clearPress, options);
    this.addEventListener("focusout", this.#focusOut, options);
    this.addEventListener("click", this.#click, { ...options, capture: true });
    this.ownerDocument.fonts.addEventListener("loadingdone", this.#observeLabels, options);
    this.#contentObserver.observe(this, {
      childList: true, subtree: true, characterData: true, attributeFilter: ["data-lines"],
    });
    this.#observeLabels();
    this.#syncLoading();
  }

  disconnectedCallback() {
    this.#listeners.abort();
    this.#resizeObserver.disconnect();
    this.#contentObserver.disconnect();
    this.#clearPress();
  }

  attributeChangedCallback() {
    if (this.isConnected) this.#syncLoading();
  }

  #syncLoading() {
    if (this.hasAttribute("data-skeleton")) {
      this.#clearPress();
      this.setAttribute("aria-busy", "true");
    } else {
      this.removeAttribute("aria-busy");
    }
  }

  #observeLabels = () => {
    this.#resizeObserver.disconnect();
    const textSlots = '.tui-card-large__content[data-layout="single-cell"] .tui-cell__text[data-wrap]';
    for (const label of this.querySelectorAll(textSlots)) {
      if (label.closest("tui-card-large") !== this) continue;
      const maxLines = Number(label.getAttribute("data-lines"));
      if (Number.isInteger(maxLines) && maxLines > 0) label.style.setProperty("--tui-card-large-lines", maxLines);
      else label.style.removeProperty("--tui-card-large-lines");
      this.#resizeObserver.observe(label);
      this.#updateOverflow(label);
    }
  };

  #updateOverflow(label) {
    label.toggleAttribute("data-card-large-overflow", label.scrollWidth > label.clientWidth + 1
      || label.scrollHeight > label.clientHeight + 1);
  }

  #trigger(target) {
    const trigger = target instanceof Element ? target.closest(".tui-card-large__trigger") : null;
    if (trigger?.closest("tui-card-large") !== this || trigger.matches(":disabled, [aria-disabled=true]")) return null;
    return trigger;
  }

  #pointerDown = (event) => {
    if (!event.isPrimary || event.button !== 0) return;
    const trigger = this.#trigger(event.target);
    if (!trigger) return;
    this.#skipPointerClick = false;
    this.#press = { trigger, id: event.pointerId, x: event.clientX, y: event.clientY };
    trigger.setAttribute("data-pressed", "");
  };

  #pointerMove = (event) => {
    const press = this.#press;
    if (press?.id !== event.pointerId) return;
    if (Math.hypot(event.clientX - press.x, event.clientY - press.y) > 8) this.#cancelPress();
  };

  #pointerUp = (event) => {
    if (this.#press?.id === event.pointerId) this.#clearPress();
  };

  #focusOut = (event) => {
    if (event.target === this.#press?.trigger) this.#clearPress();
  };

  #keyDown = (event) => {
    const trigger = this.#trigger(event.target);
    if (!trigger || event.repeat || (event.key !== "Enter" && (event.key !== " " || trigger.tagName !== "BUTTON"))) return;
    this.#press = { trigger };
    trigger.setAttribute("data-pressed", "");
  };

  #clearPress = () => {
    this.#press?.trigger.removeAttribute("data-pressed");
    this.#press = null;
  };

  #cancelPress = () => {
    if (this.#press?.id !== undefined) this.#skipPointerClick = true;
    this.#clearPress();
  };

  #click = (event) => {
    if (this.#skipPointerClick && event.detail && this.#trigger(event.target)) {
      event.preventDefault();
      event.stopImmediatePropagation();
      this.#skipPointerClick = false;
      return;
    }
    const close = event.target.closest(".tui-card-large__close");
    if (close?.closest("tui-card-large") !== this || close.disabled) return;
    const dismiss = new CustomEvent("tui-card-large-dismiss", { bubbles: true, cancelable: true });
    if (!this.dispatchEvent(dismiss)) return;
    if (this.parentElement instanceof TuiCardLargeStack) this.parentElement.removeCard(this);
    else this.remove();
  };
}

class TuiCardLargeStack extends HTMLElement {
  #moves = new WeakMap();

  #cards() {
    return [...this.querySelectorAll(":scope > tui-card-large:not([data-leaving], [hidden])")];
  }

  #positions() {
    return new Map(this.#cards().map(card => [card, card.getBoundingClientRect()]));
  }

  #timing() {
    const style = getComputedStyle(this);
    return {
      duration: parseFloat(style.getPropertyValue("--tui-duration-moderate")),
      easing: style.getPropertyValue("--tui-curve-productive-standard").trim(),
    };
  }

  #moveCards(before, timing) {
    for (const card of this.#cards()) {
      const from = before.get(card);
      if (!from) continue;
      this.#moves.get(card)?.cancel();
      const to = card.getBoundingClientRect();
      const dx = from.left - to.left;
      const dy = from.top - to.top;
      if (dx || dy) this.#moves.set(card, card.animate({ translate: [`${dx}px ${dy}px`, "0px 0px"] }, timing));
    }
  }

  insertCard(card, beforeCard = null) {
    const before = this.#positions();
    this.insertBefore(card, beforeCard);
    if (cardLargeReducedMotion.matches) return;
    const timing = this.#timing();
    this.#moveCards(before, timing);
    card.animate({ opacity: [0, 1], scale: [.8, 1], zIndex: [-1, -1] }, timing);
  }

  async removeCard(card) {
    if (card.parentElement !== this || card.hasAttribute("data-leaving")) return;
    const active = card.contains(this.ownerDocument.activeElement);
    const cards = this.#cards();
    const index = cards.indexOf(card);
    if (index < 0) {
      card.remove();
      return;
    }
    const neighbor = cards[index + 1] ?? cards[index - 1];
    if (active) neighbor?.querySelector("button:enabled, a[href], input:enabled")?.focus({ preventScroll: true });
    if (cardLargeReducedMotion.matches) {
      card.remove();
      return;
    }

    const before = this.#positions();
    const { left, top, width } = before.get(card);
    const stack = this.getBoundingClientRect();
    const exit = {
      "--tui-card-large-exit-left": `${left - stack.left}px`,
      "--tui-card-large-exit-top": `${top - stack.top}px`,
      "--tui-card-large-exit-width": `${width}px`,
    };
    this.#moves.get(card)?.cancel();
    for (const [property, value] of Object.entries(exit)) card.style.setProperty(property, value);
    card.setAttribute("data-leaving", "");
    card.inert = true;
    const timing = this.#timing();
    this.#moveCards(before, timing);
    const animation = card.animate({ opacity: [1, 0], scale: [1, .8], zIndex: [-1, -1] }, timing);
    await animation.finished.catch(() => {});
    card.remove();
    card.removeAttribute("data-leaving");
    card.inert = false;
    for (const property of Object.keys(exit)) card.style.removeProperty(property);
  }
}

customElements.define("tui-card-large", TuiCardLarge);
customElements.define("tui-card-large-stack", TuiCardLargeStack);
window.tuiAndroidRipple?.register(
  ".tui-card-large__trigger, .tui-card-large__button, .tui-card-large__link, .tui-card-large__close",
);
