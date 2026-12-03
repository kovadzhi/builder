class TuiSelection extends HTMLElement {
  connectedCallback() {
    const input = this.querySelector(':scope > input:is([type="checkbox"], [type="radio"])');
    if (!input || input.nextElementSibling?.classList.contains("tui-selection__indicator")) return;

    const indicator = document.createElement("span");
    indicator.className = "tui-selection__indicator";
    indicator.setAttribute("aria-hidden", "true");

    if (input.getAttribute("role") !== "switch") {
      indicator.append(this.#glyph("check", "check"));
      if (input.type === "checkbox") {
        indicator.append(this.#glyph("mixed", "indeterminate"));
        if (input.hasAttribute("data-indeterminate")) input.indeterminate = true;
      }
    }

    input.after(indicator);
  }

  #glyph(state, symbol) {
    const svgNamespace = "http://www.w3.org/2000/svg";
    const glyph = document.createElementNS(svgNamespace, "svg");
    glyph.setAttribute("class", `tui-selection__glyph tui-selection__glyph--${state}`);
    glyph.setAttribute("width", "16");
    glyph.setAttribute("height", "16");
    glyph.setAttribute("focusable", "false");
    for (const platform of ["ios", "android"]) {
      const use = document.createElementNS(svgNamespace, "use");
      use.setAttribute("data-glyph-platform", platform);
      use.setAttribute("href", `#tui-button-icon-${symbol}-${platform}`);
      glyph.append(use);
    }
    return glyph;
  }
}

customElements.define("tui-selection", TuiSelection);
