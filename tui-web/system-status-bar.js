{
  const devices = {
    "iphone-11-pro": { time: "9:41", artwork: true, levels: ["connection", "battery"], cutout: true },
    "iphone-14-pro": { time: "9:41", levels: ["connection"], cutout: true, handle: true },
    "iphone-16-pro": { time: "9:41", levels: ["cellular", "wifi", "battery"], cutout: true },
    "iphone-duo": { time: "9:41", artwork: true, levels: ["connection"], camera: true },
    pixel: { time: "12:30", levels: ["connection"] },
    samsung: { time: "15:56", levels: ["cellular", "percentage", "battery"] },
  };

  class SystemStatusBar extends HTMLElement {
    static observedAttributes = ["data-device", "data-time"];

    connectedCallback() {
      this.setAttribute("aria-hidden", "true");
      this.#render();
    }

    attributeChangedCallback(name, previous, next) {
      if (this.isConnected && previous !== next) this.#render();
    }

    #render() {
      const name = Object.hasOwn(devices, this.dataset.device) ? this.dataset.device : "iphone-11-pro";
      const device = devices[name];
      this.dataset.layout = name;

      const clock = document.createElement("span");
      const time = this.dataset.time?.trim() || device.time;
      clock.className = "system-status-bar__clock";
      if (device.artwork && time === device.time) clock.setAttribute("data-artwork", "");
      else clock.textContent = time;

      const levels = document.createElement("span");
      levels.className = "system-status-bar__levels";
      for (const kind of device.levels) {
        const indicator = document.createElement("span");
        indicator.className = "system-status-bar__indicator";
        indicator.dataset.indicator = kind;
        if (kind === "percentage") indicator.textContent = "55%";
        levels.append(indicator);
      }
      this.replaceChildren(clock, levels);

      if (device.cutout) this.#decorate("cutout");
      if (device.handle) this.#decorate("handle");
      if (device.camera) this.#decorate("camera");
    }

    #decorate(name) {
      const layer = document.createElement("span");
      layer.className = `system-status-bar__${name}`;
      this.append(layer);
    }
  }

  customElements.define("system-status-bar", SystemStatusBar);
}
