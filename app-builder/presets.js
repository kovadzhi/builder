{
  const offerTypes = { partner: "Партнёрский", product: "Товарный" };
  const partnerTypes = { promo: "Промокод", cashback: "Кэшбэк" };
  const imageSlots = {
    card: "Карточка",
    smallCard: "Карточка малая",
    details: "Детали",
    product: "Товар",
  };
  const presetTypes = { partners: "Партнеры и офферы", benefits: "Категории Выгоды" };
  const benefitPresetId = "benefit-categories";
  const benefitCategoryNames = {
    "crown-circle": "Новые",
    "fork-knife": "Еда",
    airplane: "Путешествия",
    "transport-auto": "Авто",
    scissors: "Красота и уход",
    "briefcase-medicine": "Здоровье",
    roller: "Дом и ремонт",
    "t-shirt": "Одежда",
    "device-phone": "Электроника",
    duck: "Детям",
    "washing-machine": "Бытовая техника",
    diamond: "Аксессуары",
    animals: "Питомцам",
    dumbell: "Спорт",
    shoes: "Обувь",
    "device-phone-cloud": "Онлайн-сервисы",
    box: "Услуги и сервис",
    flower: "Цветы и подарки",
    "cap-academic": "Образование",
    "crane-hook": "Недвижимость",
    gamepad: "Хобби и развлечение",
    taxi: "Транспорт",
    "shopping-bag": "Маркетплейсы",
  };
  const archiveFormat = "tui-app-builder-preset";
  const blockedMessage = "Закройте другие вкладки конструктора и повторите попытку.";
  const byId = (id) => document.getElementById(id);
  const editor = byId("screen-editor");
  const workspace = byId("preset-workspace");
  const page = byId("preset-page");
  const tabs = [byId("screens-tab"), byId("presets-tab")];
  const dialog = byId("preset-dialog");
  const dialogForm = byId("preset-dialog-form");
  const dialogTitle = byId("preset-dialog-title");
  const dialogBack = byId("preset-dialog-back");
  const dialogClose = byId("preset-dialog-close");
  const dialogContent = byId("preset-dialog-content");
  const dialogActions = byId("preset-dialog-actions");
  const numberFormat = new Intl.NumberFormat("ru-RU");
  const pageFiles = new Set();
  const dialogFiles = new Set();
  let database;
  let presets;
  let loading = false;
  let listScroll = 0;
  let folderScroll = 0;
  let dialogTrigger;
  let dialogSubmit;
  let busy = false;

  function makePreset(name, id = newId(), createdAt = Date.now()) {
    return { id, name, createdAt, categories: [], partners: [
      { id: "pyaterochka", name: "Пятёрочка", logo: null, offers: [] },
      { id: "magnit", name: "Магнит", logo: null, offers: [] },
    ] };
  }

  function makeBenefitsPreset(name, id = newId(), createdAt = Date.now(), categories = []) {
    return { id, name, createdAt, type: "benefits", categories };
  }

  function newId() {
    return crypto.randomUUID?.() ?? [...crypto.getRandomValues(new Uint32Array(2))].join("-");
  }

  function openDatabase() {
    database ??= new Promise((resolve, reject) => {
      let blocked = false;
      const request = indexedDB.open("tui-app-builder-presets", 2);
      request.onupgradeneeded = ({ oldVersion }) => {
        const store = oldVersion === 0
          ? request.result.createObjectStore("presets", { keyPath: "id" })
          : request.transaction.objectStore("presets");
        if (oldVersion === 0) store.add(makePreset(presetTypes.partners, "partners-and-offers", 0));
        if (oldVersion < 2) {
          const categories = Object.entries(benefitCategoryNames).map(([icon, name]) => ({ name, icon }));
          store.add(makeBenefitsPreset(presetTypes.benefits, benefitPresetId, 1, categories));
        }
      };
      request.onblocked = () => {
        blocked = true;
        reject(new Error(blockedMessage));
      };
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const db = request.result;
        if (blocked) {
          db.close();
          return;
        }
        db.onversionchange = () => {
          db.close();
          database = undefined;
        };
        resolve(db);
      };
    }).catch((error) => {
      database = undefined;
      throw error;
    });
    return database;
  }

  async function accessPresets(mode, operation) {
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction("presets", mode);
      transaction.onabort = () => reject(transaction.error);
      const request = operation(transaction.objectStore("presets"));
      transaction.oncomplete = () => resolve(request.result);
    });
  }

  async function updatePreset(id, edit) {
    const updated = await accessPresets("readwrite", (store) => {
      const request = store.get(id);
      request.onsuccess = () => {
        if (!request.result) {
          store.transaction.abort();
          return;
        }
        if (edit(request.result) !== false) store.put(request.result);
      };
      return request;
    });
    presets = presets.map((preset) => preset.id === id ? updated : preset);
    return updated;
  }

  async function mapPresetImages(preset, convert) {
    const partners = [];
    for (const partner of preset.partners) {
      const logo = await convert(partner.logo ?? null, true);
      const offers = [];
      for (const offer of partner.offers) {
        const images = await Promise.all(Object.entries(offer.images ?? {}).map(async ([slot, file]) =>
          [slot, await convert(file, false)]));
        offers.push({ ...offer, images: Object.fromEntries(images) });
      }
      partners.push({ ...partner, logo, offers });
    }
    return { ...preset, partners };
  }

  async function packImage(file) {
    if (file === null) return null;
    const dataUrl = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(file);
    });
    return {
      name: file.name ?? "Изображение",
      type: file.type,
      lastModified: file.lastModified ?? 0,
      data: dataUrl.slice(dataUrl.indexOf(",") + 1),
    };
  }

  async function unpackImage(image, square) {
    if (image === null) return null;
    if (typeof image?.name !== "string" || typeof image.type !== "string" ||
        !Number.isSafeInteger(image.lastModified) || typeof image.data !== "string") {
      throw new Error("Invalid image record");
    }
    const bytes = Uint8Array.from(atob(image.data), (character) => character.charCodeAt(0));
    const file = new File([bytes], image.name, { type: image.type, lastModified: image.lastModified });
    const error = await checkImage(file, square);
    if (error) throw new Error(error);
    return file;
  }

  async function readArchive(file) {
    const archive = JSON.parse(await file.text());
    const preset = archive?.preset;
    const validId = (id) => typeof id === "string" && /^[a-z0-9-]+$/i.test(id);
    const nonemptyText = (value) => typeof value === "string" && value.trim().length > 0;
    if (archive?.format !== archiveFormat || !nonemptyText(preset?.name)) throw new Error("Invalid preset archive");
    if (archive.version === 2 && preset.type === "benefits" && Array.isArray(preset.categories) &&
        preset.categories.every((category) => nonemptyText(category?.name) && typeof category.icon === "string" &&
          Object.hasOwn(benefitCategoryNames, category.icon))) {
      const categories = preset.categories.map(({ name, icon }) => ({ name: name.trim(), icon }));
      if (categories.some(({ name }, index) => categories.slice(0, index).some((entry) => sameCategory(name, entry.name)))) {
        throw new Error("Duplicate category names");
      }
      return makeBenefitsPreset(preset.name, newId(), Date.now(), categories);
    }
    const optionalNumber = (value) => value === null || (Number.isFinite(value) && value >= 0);
    const validOffer = (offer) => offer && validId(offer.id) && Object.hasOwn(offerTypes, offer.type) &&
      (offer.type === "partner" ? Object.hasOwn(partnerTypes, offer.partnerType) : offer.partnerType === null) &&
      [offer.starts, offer.ends, offer.category].every((value) => typeof value === "string") &&
      ["exact", "upTo"].includes(offer.cashbackMode) && optionalNumber(offer.cashback) && optionalNumber(offer.minimum) &&
      offer.images && typeof offer.images === "object" && !Array.isArray(offer.images);
    const validRecords = (list, validate) => Array.isArray(list) && list.every(validate) &&
      new Set(list.map(({ id }) => id)).size === list.length;
    const validPartner = (partner) => partner && validId(partner.id) && nonemptyText(partner.name) &&
      validRecords(partner.offers, validOffer);
    if (archive.version !== 1 || preset.type === "benefits" ||
        !Array.isArray(preset.categories) || !preset.categories.every(nonemptyText) ||
        !validRecords(preset.partners, validPartner)) {
      throw new Error("Invalid preset archive");
    }
    const restored = await mapPresetImages(preset, unpackImage);
    return { ...restored, id: newId(), createdAt: Date.now() };
  }

  async function downloadPreset(id) {
    const preset = await accessPresets("readonly", (store) => store.get(id));
    const benefits = preset.type === "benefits";
    const content = { format: archiveFormat, version: benefits ? 2 : 1, preset: benefits ? preset : await mapPresetImages(preset, packImage) };
    const url = URL.createObjectURL(new Blob([JSON.stringify(content)], { type: "application/json" }));
    const link = element("a");
    link.href = url;
    link.download = `${preset.name.replace(/[<>:"/\\|?*\x00-\x1f]/g, "_").slice(0, 100)}.preset.json`;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    announce("Файл пресета подготовлен");
  }

  function element(tag, className, content) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (content !== undefined) node.textContent = content;
    return node;
  }

  function icon(name, className = "") {
    const node = element("span", `tui-icon ${className}`.trim());
    node.dataset.icon = name;
    node.setAttribute("aria-hidden", "true");
    return node;
  }

  function action(label, { appearance = "secondary", glyph, type = "button", run } = {}) {
    const host = element("tui-button");
    host.dataset.size = "medium";
    host.dataset.appearance = appearance;
    const button = element("button", "tui-button__control");
    button.type = type;
    const content = element("span", "tui-button__content");
    if (glyph) content.append(icon(glyph, "tui-button__icon"));
    content.append(element("span", "tui-button__label", label));
    button.append(content);
    if (run) button.addEventListener("click", run);
    host.append(button);
    return host;
  }

  function announce(message) {
    byId("announcement").textContent = message;
  }

  function errorMessage() {
    const message = element("p", "preset-error");
    message.setAttribute("role", "alert");
    return message;
  }

  function moveContent(node, direction) {
    if (direction) node.dataset.presetMotion = direction > 0 ? "forward" : "back";
  }

  function releaseFiles(urls) {
    for (const url of urls) URL.revokeObjectURL(url);
    urls.clear();
  }

  function fileUrl(file, urls) {
    const url = URL.createObjectURL(file);
    urls.add(url);
    return url;
  }

  function squareAvatar(size, appearance, content) {
    const node = element("tui-avatar");
    node.dataset.shape = "square";
    node.dataset.size = size;
    node.dataset.appearance = appearance;
    node.dataset.content = content;
    node.setAttribute("aria-hidden", "true");
    const surface = element("span", "tui-avatar__surface");
    node.append(surface);
    return { node, surface };
  }

  function avatar(name, logo, urls, size = "small") {
    const { node, surface } = squareAvatar(size, "info", logo ? "image" : "initials");
    node.dataset.initials = name.trim().slice(0, 1).toLocaleUpperCase("ru");
    surface.append(element("span", "tui-avatar__initials"));
    if (logo) {
      const image = element("img", "tui-avatar__image");
      image.alt = "";
      image.src = fileUrl(logo, urls);
      surface.append(image);
    }
    return node;
  }

  function benefitAvatar(glyph) {
    const { node, surface } = squareAvatar("small", "neutral", "icon");
    node.className = "preset-category-icon";
    surface.append(icon(glyph ? `benefit-${glyph}` : "preset-offer", "tui-avatar__icon"));
    return node;
  }

  function folderIcon(name) {
    const tile = element("span", "preset-row-icon");
    tile.append(icon(name));
    return tile;
  }

  function recordList() {
    return element("ul", "preset-records");
  }

  function record(id, title, thumbnail, open, summary = "", trailingIcon = "chevron") {
    const item = element("li");
    const button = element("button", "preset-row");
    button.type = "button";
    button.id = id;
    const copy = element("span", "preset-row-copy");
    copy.append(element("strong", "", title));
    if (summary) copy.append(element("span", "", summary));
    button.append(thumbnail, copy);
    if (trailingIcon) button.append(icon(trailingIcon, "preset-row-chevron"));
    item.append(button);
    button.addEventListener("click", () => open(button));
    return item;
  }

  function showPage(title, { back, actions = [] } = {}) {
    releaseFiles(pageFiles);
    const header = element("header", "preset-page-head");
    if (back) {
      const previous = action(back.label, { appearance: "flat", glyph: "property-back", run: back.run });
      previous.className = "preset-page-back";
      header.append(previous);
    }
    const line = element("div", "preset-page-title");
    const heading = element("h2", "", title);
    heading.tabIndex = -1;
    line.append(heading);
    if (actions.length) {
      const controls = element("div", "preset-page-actions");
      controls.append(...actions);
      line.append(controls);
    }
    header.append(line);
    const body = element("div", "preset-page-body");
    page.replaceChildren(header, body);
    return { heading, body };
  }

  function showList(focusId) {
    const add = action("Создать пресет", { appearance: "primary-grayscale", glyph: "plus", run: () => createPreset(add.querySelector("button")) });
    const upload = action("Импортировать", { run: () => importPreset(upload.querySelector("button")) });
    const { heading, body } = showPage("Пресеты", { actions: [upload, add] });
    if (presets.length) {
      const list = recordList();
      for (const preset of presets) {
        list.append(record(`preset-${preset.id}`, preset.name, folderIcon("preset-folder"), () => {
          listScroll = workspace.scrollTop;
          showFolder(preset.id, 1);
        }));
      }
      body.append(list);
    } else {
      body.append(element("p", "preset-empty", "Пресетов пока нет"));
    }
    workspace.scrollTop = listScroll;
    if (focusId) (byId(`preset-${focusId}`) ?? add.querySelector("button")).focus({ preventScroll: true });
    return { heading, body };
  }

  function showFolder(id, direction = 0, returnTo) {
    const preset = presets.find((entry) => entry.id === id);
    const error = errorMessage();
    const download = action("Скачать пресет", { run: async (event) => {
      const button = event.currentTarget;
      button.disabled = true;
      error.textContent = "";
      try {
        await downloadPreset(id);
      } catch {
        error.textContent = "Не удалось скачать пресет. Повторите попытку.";
      } finally {
        button.disabled = false;
      }
    } });
    const remove = action("Удалить пресет", { appearance: "flat-destructive", run: () => deletePreset(preset, remove.querySelector("button")) });
    const back = { label: "Пресеты", run: () => moveContent(showList(id).body, -1) };
    const actions = [download, remove];
    const entries = element("div");
    if (preset.type === "benefits") {
      const add = action("Добавить категорию", { appearance: "primary-grayscale", glyph: "plus",
        run: (event) => editBenefitCategory(id, entries, event.currentTarget) });
      actions.push(add);
    }
    const { heading, body } = showPage(preset.name, { actions, back });
    body.append(error);
    if (preset.type === "benefits") {
      drawBenefitCategories(entries, preset);
      body.append(entries);
    } else {
      const list = recordList();
      body.append(element("h3", "preset-section-title", "Партнёры"), list);
      for (const partner of preset.partners) {
        list.append(record(`preset-partner-${partner.id}`, partner.name, avatar(partner.name, partner.logo, pageFiles), () => {
          folderScroll = workspace.scrollTop;
          showPartner(preset.id, partner.id);
        }));
      }
    }
    workspace.scrollTop = returnTo ? folderScroll : 0;
    (byId(`preset-partner-${returnTo}`) ?? heading).focus({ preventScroll: true });
    moveContent(body, direction);
  }

  function field(label, control) {
    const node = element("label", "preset-field");
    node.append(element("span", "", label), control);
    return node;
  }

  function input(name, type, value = "") {
    const control = element("input");
    Object.assign(control, { name, type, value });
    return control;
  }

  function select(name, choices, value) {
    const control = element("select");
    control.name = name;
    for (const [key, label] of Object.entries(choices)) control.add(new Option(label, key));
    control.value = value;
    return control;
  }

  function namedField(name, label, value = "") {
    const control = input(name, "text", value);
    control.required = true;
    control.addEventListener("input", () => control.setCustomValidity(""));
    return { control, field: field(label, control) };
  }

  function readName(control) {
    const name = control.value.trim();
    if (!name) {
      control.setCustomValidity("Введите название.");
      control.reportValidity();
    }
    return name;
  }

  async function checkImage(file, square) {
    const url = URL.createObjectURL(file);
    try {
      if (file.type && !file.type.startsWith("image/")) return "Выберите файл изображения.";
      const image = new Image();
      image.src = url;
      await image.decode();
      if (square && image.naturalWidth !== image.naturalHeight) return "Выберите квадратное изображение.";
      return "";
    } catch {
      return "Не удалось открыть изображение. Выберите другой файл.";
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  function imagePicker(label, initial, urls, logoName) {
    let file = initial;
    let ready = Promise.resolve();
    let revision = 0;
    let previewUrl;
    const root = element("div", "preset-upload");
    const title = element("span", "preset-upload-title", label);
    const line = element("div", "preset-upload-line");
    const preview = element("span", "preset-upload-preview");
    const details = element("div", "preset-upload-details");
    const choose = element("label", "preset-upload-choose");
    const chooseText = element("span");
    const control = input("", "file");
    control.accept = "image/*";
    const caption = element("span", "preset-upload-caption");
    caption.setAttribute("role", "status");
    const error = errorMessage();
    const clear = element("button", "tool preset-upload-clear");
    clear.type = "button";
    clear.append(icon("close"));
    choose.append(chooseText, control);
    details.append(choose, caption);
    line.append(preview, details, clear);
    root.append(title, line, error);

    function render() {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
        urls.delete(previewUrl);
        previewUrl = undefined;
      }
      if (logoName) {
        const node = avatar(logoName, file, urls, "medium");
        previewUrl = node.querySelector("img")?.src;
        preview.replaceChildren(node);
      } else if (file) {
        const image = element("img");
        image.alt = "";
        image.src = previewUrl = fileUrl(file, urls);
        preview.replaceChildren(image);
      } else {
        preview.replaceChildren(icon("preset-image"));
      }
      chooseText.textContent = file ? "Заменить" : "Загрузить";
      control.setAttribute("aria-label", `${chooseText.textContent} изображение «${label}»`);
      caption.textContent = file?.name ?? (logoName ? "Квадратное изображение" : "");
      clear.hidden = !file && !error.textContent;
      clear.setAttribute("aria-label", `${error.textContent ? "Сбросить выбор" : "Удалить изображение"} «${label}»`);
      clear.title = clear.getAttribute("aria-label");
    }

    control.addEventListener("change", () => {
      const next = control.files[0];
      if (!next) return;
      control.value = "";
      control.setCustomValidity("");
      error.textContent = "";
      const current = ++revision;
      let indicatorAt;
      const timer = setTimeout(() => {
        if (current !== revision || !root.isConnected) return;
        caption.textContent = "Проверяем изображение…";
        indicatorAt = performance.now();
      }, 300);
      ready = checkImage(next, Boolean(logoName)).then(async (message) => {
        clearTimeout(timer);
        if (indicatorAt !== undefined) await new Promise((resolve) => setTimeout(resolve, Math.max(0, 500 - (performance.now() - indicatorAt))));
        if (current !== revision || !root.isConnected) return;
        if (message) {
          control.setCustomValidity(message);
          error.textContent = message;
        } else {
          file = next;
        }
        render();
      });
    });
    clear.addEventListener("click", () => {
      if (!error.textContent) file = null;
      revision++;
      ready = Promise.resolve();
      control.setCustomValidity("");
      error.textContent = "";
      render();
      control.focus();
    });
    render();
    return {
      root,
      get file() { return file; },
      async wait() {
        let current;
        do {
          current = ready;
          await current;
        } while (current !== ready);
      },
    };
  }

  function offerLabel(offer) {
    const type = offerTypes[offer.type];
    return offer.partnerType ? `${type} · ${partnerTypes[offer.partnerType]}` : type;
  }

  function offerSummary(offer) {
    const { category, starts, ends, cashback, cashbackMode } = offer;
    const rate = cashback === null ? "" : `${cashbackMode === "upTo" ? "До " : ""}${numberFormat.format(cashback)}%`;
    const date = (value) => value.split("-").reverse().join(".");
    const period = starts && ends ? `${date(starts)}–${date(ends)}` : starts ? `С ${date(starts)}` : ends ? `До ${date(ends)}` : "";
    return [category, rate, period].filter(Boolean).join(" · ");
  }

  function drawOffers(container, preset, partner) {
    const list = recordList();
    for (const offer of partner.offers) {
      list.append(record(`preset-offer-${offer.id}`, offerLabel(offer), folderIcon("preset-offer"),
        (trigger) => openOffer(preset.id, partner.id, container, trigger, offer.id), offerSummary(offer)));
    }
    container.replaceChildren(partner.offers.length ? list : element("p", "preset-empty", "У партнёра пока нет офферов"));
  }

  function showPartner(id, key) {
    const preset = presets.find((entry) => entry.id === id);
    const partner = preset.partners.find((entry) => entry.id === key);
    const back = { label: preset.name, run: () => showFolder(id, -1, key) };
    const { heading, body } = showPage(partner.name, { back });
    const form = element("form", "preset-card preset-partner-form");
    const name = namedField("name", "Название партнёра", partner.name);
    const logo = imagePicker("Логотип", partner.logo, pageFiles, partner.name);
    const error = errorMessage();
    const actions = element("div", "preset-form-actions");
    const save = action("Сохранить партнёра", { appearance: "primary-grayscale", type: "submit" });
    actions.append(save);
    form.append(name.field, logo.root, error, actions);
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      const button = save.querySelector("button");
      if (button.hasAttribute("aria-disabled")) return;
      button.setAttribute("aria-disabled", "true");
      error.textContent = "";
      try {
        await logo.wait();
        if (!form.isConnected || !form.reportValidity()) return;
        const partnerName = readName(name.control);
        if (!partnerName) return;
        await updatePreset(id, (entry) => {
          const current = entry.partners.find((item) => item.id === key);
          Object.assign(current, { name: partnerName, logo: logo.file });
        });
        if (form.isConnected) {
          heading.textContent = partnerName;
          logo.root.querySelector("tui-avatar").dataset.initials = partnerName.slice(0, 1).toLocaleUpperCase("ru");
        }
        announce("Партнёр сохранён");
      } catch {
        error.textContent = "Не удалось сохранить партнёра. Проверьте доступность хранилища и повторите попытку.";
      } finally {
        button.removeAttribute("aria-disabled");
      }
    });

    const offers = element("section", "preset-offers");
    offers.setAttribute("aria-labelledby", "preset-offers-title");
    const line = element("header", "preset-section-head");
    const title = element("h3", "preset-section-title", "Офферы");
    title.id = "preset-offers-title";
    const list = element("div");
    const add = action("Добавить оффер", { glyph: "plus", run: () => openOffer(id, key, list, add.querySelector("button")) });
    line.append(title, add);
    offers.append(line, list);
    body.append(form, offers);
    drawOffers(list, preset, partner);
    workspace.scrollTop = 0;
    heading.focus({ preventScroll: true });
    moveContent(body, 1);
  }

  function openDialog(title, trigger) {
    releaseFiles(dialogFiles);
    dialogTrigger = trigger;
    dialogTitle.textContent = title;
    dialogBack.hidden = true;
    dialogBack.onclick = null;
    dialogContent.replaceChildren();
    dialogActions.replaceChildren();
    dialog.classList.remove("preset-offer-dialog");
  }

  function setDialogActions(label, submit, appearance = "primary-grayscale") {
    dialogSubmit = submit;
    const cancel = action("Отмена", { run: () => dialog.close() });
    const commit = action(label, { appearance, type: "submit" });
    dialogActions.replaceChildren(errorMessage(), cancel, commit);
    return commit.querySelector("button");
  }

  function createPreset(trigger) {
    openDialog("Новый пресет", trigger);
    const name = namedField("name", "Название пресета");
    const type = select("preset-type", presetTypes, "partners");
    const fields = element("div", "preset-simple-fields");
    fields.append(field("Тип пресета", type), name.field);
    dialogContent.append(fields);
    setDialogActions("Создать", async () => {
      const title = readName(name.control);
      if (!title) return;
      const preset = type.value === "benefits" ? makeBenefitsPreset(title) : makePreset(title);
      await accessPresets("readwrite", (store) => store.add(preset));
      presets.push(preset);
      listScroll = workspace.scrollTop;
      dialog.close();
      showFolder(preset.id, 1);
      announce(`Создан пресет «${title}»`);
    });
    dialog.showModal();
    name.control.focus();
  }

  function drawBenefitCategories(container, preset) {
    const list = recordList();
    preset.categories.forEach((category, index) => {
      list.append(record(`preset-benefit-${index}`, category.name, benefitAvatar(category.icon),
        (trigger) => editBenefitCategory(preset.id, container, trigger, category), "", null));
    });
    container.replaceChildren(preset.categories.length ? list : element("p", "preset-empty", "Категорий пока нет"));
  }

  function finishBenefitEdit(container, preset, index, message) {
    drawBenefitCategories(container, preset);
    const target = byId(`preset-benefit-${index}`);
    if (target) {
      target.scrollIntoView({ block: "nearest" });
      dialogTrigger = target;
    } else if (!dialogTrigger?.isConnected) {
      dialogTrigger = page.querySelector('.preset-page-actions [data-appearance="primary-grayscale"] button');
    }
    dialog.close();
    announce(message);
  }

  function editBenefitCategory(id, container, trigger, category) {
    openDialog(category ? "Редактировать категорию" : "Новая категория", trigger);
    const name = namedField("benefit-name", "Название категории", category?.name);
    const glyph = select("benefit-icon", { "": "Выберите иконку", ...benefitCategoryNames }, category?.icon ?? "");
    glyph.required = true;
    const preview = element("div", "preset-category-preview");
    const showIcon = () => preview.replaceChildren(benefitAvatar(glyph.value));
    glyph.addEventListener("change", showIcon);
    showIcon();
    const fields = element("div", "preset-simple-fields");
    const iconField = element("div", "preset-category-icon-field");
    iconField.append(field("Иконка", glyph), preview);
    fields.append(name.field, iconField);
    dialogContent.append(fields);

    setDialogActions(category ? "Сохранить" : "Добавить", async () => {
      const title = readName(name.control);
      if (!title) return;
      const next = { name: title, icon: glyph.value };
      let index;
      let message;
      const updated = await updatePreset(id, ({ categories }) => {
        index = category ? categories.findIndex((entry) => entry.name === category.name && entry.icon === category.icon) : categories.length;
        if (index === -1) message = "Категория уже изменилась в другой вкладке.";
        else if (categories.some((entry, position) => position !== index && sameCategory(entry.name, title))) {
          message = "Категория с таким названием уже есть.";
        }
        if (message) return false;
        categories[index] = next;
      });
      if (message) {
        dialogActions.querySelector(".preset-error").textContent = message;
        return;
      }
      finishBenefitEdit(container, updated, index, category ? "Категория сохранена" : "Категория добавлена");
    });
    if (category) {
      const remove = action("Удалить", { appearance: "flat-destructive",
        run: () => deleteBenefitCategory(id, container, trigger, category) });
      remove.className = "preset-dialog-extra";
      dialogActions.querySelector(".preset-error").after(remove);
    }
    dialog.showModal();
    name.control.focus();
  }

  function deleteBenefitCategory(id, container, trigger, category) {
    openDialog("Удалить категорию?", trigger);
    dialogContent.append(element("p", "", `«${category.name}» будет удалена из пресета.`));
    setDialogActions("Удалить", async () => {
      let index;
      const updated = await updatePreset(id, ({ categories }) => {
        index = categories.findIndex((entry) => entry.name === category.name && entry.icon === category.icon);
        if (index === -1) return false;
        categories.splice(index, 1);
      });
      if (index === -1) {
        dialogActions.querySelector(".preset-error").textContent = "Категория уже изменилась в другой вкладке.";
        return;
      }
      finishBenefitEdit(container, updated, Math.min(index, updated.categories.length - 1), "Категория удалена");
    }, "primary-destructive");
    dialogActions.querySelector('button[type="button"]').focus();
  }

  function importPreset(trigger) {
    openDialog("Импорт пресета", trigger);
    const control = input("preset-file", "file");
    control.accept = ".json,application/json";
    control.required = true;
    dialogContent.append(field("Файл пресета", control));
    setDialogActions("Импортировать", async () => {
      const source = control.files[0];
      control.disabled = true;
      let preset;
      try {
        preset = await readArchive(source);
      } catch {
        dialogActions.querySelector(".preset-error").textContent = "Файл пресета повреждён или его формат не поддерживается.";
        return;
      } finally {
        control.disabled = false;
      }
      await accessPresets("readwrite", (store) => store.add(preset));
      presets.push(preset);
      listScroll = workspace.scrollTop;
      dialog.close();
      showFolder(preset.id, 1);
      announce(`Импортирован пресет «${preset.name}»`);
    });
    control.addEventListener("change", () => { dialogActions.querySelector(".preset-error").textContent = ""; });
    dialog.showModal();
    control.focus();
  }

  function deletePreset(preset, trigger) {
    openDialog("Удалить пресет?", trigger);
    const contents = preset.type === "benefits" ? "категориями" : "партнёрами, офферами и изображениями";
    dialogContent.append(element("p", "", `«${preset.name}» будет удалён вместе с ${contents}.`));
    setDialogActions("Удалить", async () => {
      await accessPresets("readwrite", (store) => store.delete(preset.id));
      presets = presets.filter(({ id }) => id !== preset.id);
      dialog.close();
      showList(preset.id);
      announce(`Удалён пресет «${preset.name}»`);
    }, "primary-destructive");
    dialog.showModal();
    dialogActions.querySelector('button[type="button"]').focus();
  }

  async function readOfferCategories() {
    let source = await accessPresets("readonly", (store) => store.get(benefitPresetId));
    if (!source) {
      const rows = await accessPresets("readonly", (store) => store.getAll());
      source = rows.find((preset) => preset.type === "benefits" && preset.name === presetTypes.benefits);
    }
    return source?.categories.map(({ name }) => name) ?? [];
  }

  function categoryField(categories, offer) {
    const current = offer?.category ?? "";
    const choices = categories ?? [];
    const previous = current && !choices.includes(current) ? current : "";
    const placeholder = previous ? "Оставить текущую категорию" : "Выберите категорию";
    const control = select("category-choice", { "": placeholder }, "");
    for (const name of choices) control.add(new Option(name, name));
    control.value = previous ? "" : current;
    control.required = !offer || (Boolean(current) && !previous);
    control.options[0].disabled = control.required;

    const root = element("div", "preset-category");
    root.append(field("Категория оффера", control));
    const hint = [];
    if (previous) hint.push(`Текущая категория «${previous}».`);
    if (!categories) hint.push("Не удалось загрузить категории. Откройте оффер заново.");
    else if (!choices.length) hint.push(`В пресете «${presetTypes.benefits}» пока нет категорий.`);
    if (hint.length) {
      const message = element("p", "preset-category-hint", hint.join(" "));
      message.id = "offer-category-hint";
      control.setAttribute("aria-describedby", message.id);
      root.append(message);
    }
    return { root, read: () => control.value || previous };
  }

  function group(title) {
    const node = element("fieldset", "preset-form-group");
    node.append(element("legend", "preset-section-title", title));
    return node;
  }

  function buildOfferFields(offer, categories) {
    const root = element("fieldset", "preset-offer-fields");
    const type = select("type", offerTypes, offer?.type ?? "");
    if (offer) root.append(field("Тип оффера", type));
    const subtype = select("partnerType", { "": "Выберите вариант", ...partnerTypes }, offer?.partnerType ?? "");
    const subtypeField = field("Вариант партнёрского оффера", subtype);
    root.append(subtypeField);
    function syncType(value) {
      type.value = value;
      subtypeField.hidden = value !== "partner";
      subtype.disabled = subtypeField.hidden;
      subtype.required = !subtypeField.hidden;
    }
    type.addEventListener("change", () => syncType(type.value));
    syncType(type.value);

    const images = group("Изображения");
    const imageGrid = element("div", "preset-image-grid");
    const pickers = Object.entries(imageSlots).map(([key, label]) => {
      const picker = imagePicker(label, offer?.images?.[key] ?? null, dialogFiles);
      imageGrid.append(picker.root);
      return [key, picker];
    });
    images.append(imageGrid);

    const terms = group("Условия оффера");
    const termGrid = element("div", "preset-fields-grid");
    const starts = input("starts", "date", offer?.starts ?? "");
    const ends = input("ends", "date", offer?.ends ?? "");
    function validateDates() {
      ends.setCustomValidity(ends.valueAsNumber < starts.valueAsNumber ? "Дата окончания должна быть не раньше даты начала." : "");
    }
    starts.addEventListener("input", validateDates);
    ends.addEventListener("input", validateDates);

    const cashback = input("cashback", "number", offer?.cashback ?? "");
    const minimum = input("minimum", "number", offer?.minimum ?? "");
    for (const control of [cashback, minimum]) Object.assign(control, { min: "0", step: "any", inputMode: "decimal" });
    const cashbackMode = select("cashbackMode", { exact: "N%", upTo: "До N%" }, offer?.cashbackMode ?? "exact");
    const category = categoryField(categories, offer);
    termGrid.append(field("Дата начала", starts), field("Дата окончания", ends), field("Формат кэшбэка", cashbackMode),
      field("Размер кэшбэка, %", cashback), field("Минимальная сумма покупки", minimum), category.root);
    terms.append(termGrid);
    root.append(images, terms);
    return {
      root,
      syncType,
      wait: () => Promise.all(pickers.map(([, picker]) => picker.wait())),
      read: () => ({
        id: offer?.id ?? newId(),
        type: type.value,
        partnerType: type.value === "partner" ? subtype.value : null,
        images: Object.fromEntries(pickers.map(([key, picker]) => [key, picker.file])),
        starts: starts.value,
        ends: ends.value,
        cashbackMode: cashbackMode.value,
        cashback: cashback.value === "" ? null : cashback.valueAsNumber,
        minimum: minimum.value === "" ? null : minimum.valueAsNumber,
        category: category.read(),
      }),
    };
  }

  function sameCategory(left, right) {
    return left.localeCompare(right, "ru", { sensitivity: "accent" }) === 0;
  }

  async function openOffer(id, key, offerList, trigger, offerId) {
    const categories = await readOfferCategories().catch(() => null);
    if (!trigger.isConnected || workspace.hidden || dialog.open) return;
    const preset = presets.find((entry) => entry.id === id);
    const partner = preset.partners.find((entry) => entry.id === key);
    const offer = partner.offers.find((entry) => entry.id === offerId);
    const title = offer ? "Редактировать оффер" : "Новый оффер";
    openDialog(title, trigger);
    dialog.classList.add("preset-offer-dialog");
    const details = buildOfferFields(offer, categories);
    const typeStep = group("Тип оффера");
    typeStep.classList.add("preset-type-step");
    if (!offer) {
      for (const [value, label] of Object.entries(offerTypes)) {
        const radio = input("offer-type", "radio", value);
        radio.required = true;
        const choice = element("label", "preset-type-choice");
        choice.append(radio, element("span", "", label));
        typeStep.append(choice);
      }
      dialogContent.append(typeStep);
    }
    dialogContent.append(details.root);

    async function saveOffer() {
      await details.wait();
      if (!dialogForm.reportValidity()) return;
      const values = details.read();
      const updated = await updatePreset(id, (entry) => {
        const { offers } = entry.partners.find((item) => item.id === key);
        const index = offers.findIndex((item) => item.id === values.id);
        if (index === -1) offers.push(values);
        else offers[index] = values;
      });
      if (offerList.isConnected) {
        drawOffers(offerList, updated, updated.partners.find((item) => item.id === key));
        dialogTrigger = byId(`preset-offer-${values.id}`);
      }
      dialog.close();
      announce(offer ? "Оффер сохранён" : "Оффер добавлен");
    }

    function showStep(detailsVisible, direction = 0) {
      const selected = typeStep.querySelector(":checked");
      typeStep.hidden = typeStep.disabled = detailsVisible;
      details.root.hidden = details.root.disabled = !detailsVisible;
      dialogBack.hidden = !detailsVisible || Boolean(offer);
      dialogTitle.textContent = detailsVisible && selected ? `${offerTypes[selected.value]} оффер` : title;
      if (detailsVisible) {
        if (selected) details.syncType(selected.value);
        setDialogActions("Сохранить", saveOffer);
      } else {
        setDialogActions("Далее", () => showStep(true, 1));
      }
      dialogContent.scrollTop = 0;
      if (dialog.open) {
        const focus = detailsVisible ? dialogTitle : selected ?? typeStep.querySelector("input");
        focus.focus({ preventScroll: true });
      }
      moveContent(detailsVisible ? details.root : typeStep, direction);
    }

    dialogBack.onclick = () => showStep(false, -1);
    showStep(Boolean(offer));
    dialog.showModal();
    (offer ? dialogTitle : typeStep.querySelector("input")).focus();
  }

  async function loadPresets() {
    if (presets || loading) return;
    loading = true;
    const { body } = showPage("Пресеты");
    const status = element("p", "preset-empty");
    status.setAttribute("role", "status");
    body.append(status);
    let indicatorAt;
    const timer = setTimeout(() => {
      indicatorAt = performance.now();
      status.textContent = "Загружаем пресеты…";
    }, 300);
    try {
      const rows = await accessPresets("readonly", (store) => store.getAll());
      clearTimeout(timer);
      if (indicatorAt !== undefined) await new Promise((resolve) => setTimeout(resolve, Math.max(0, 500 - (performance.now() - indicatorAt))));
      presets = rows.sort((a, b) => a.createdAt - b.createdAt);
      showList();
    } catch (cause) {
      const error = errorMessage();
      error.textContent = cause?.message === blockedMessage ? blockedMessage : "Не удалось открыть хранилище пресетов.";
      body.replaceChildren(error, action("Повторить", { run: loadPresets }));
    } finally {
      clearTimeout(timer);
      loading = false;
    }
  }

  function selectTab(tab) {
    for (const item of tabs) {
      item.setAttribute("aria-selected", String(item === tab));
      item.tabIndex = item === tab ? 0 : -1;
    }
    const showPresets = tab === tabs[1];
    editor.hidden = byId("screen-editor-tools").hidden = showPresets;
    workspace.hidden = !showPresets;
    if (showPresets) loadPresets();
  }

  for (const tab of tabs) tab.addEventListener("click", () => selectTab(tab));
  tabs[0].parentElement.addEventListener("keydown", (event) => {
    const index = tabs.indexOf(event.target);
    if (index === -1) return;
    const next = { ArrowLeft: 1 - index, ArrowRight: 1 - index, Home: 0, End: 1 }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    selectTab(tabs[next]);
    tabs[next].focus();
  });

  dialogClose.addEventListener("click", () => dialog.close());
  dialog.addEventListener("cancel", (event) => { if (busy) event.preventDefault(); });
  dialog.addEventListener("close", () => {
    if (dialog.open) return;
    releaseFiles(dialogFiles);
    dialogContent.replaceChildren();
    dialogBack.onclick = null;
    if (dialogTrigger?.isConnected) dialogTrigger.focus({ preventScroll: true });
  });
  dialogForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (busy) return;
    busy = true;
    const error = dialogActions.querySelector(".preset-error");
    const buttons = [...dialogActions.querySelectorAll("button"), dialogBack, dialogClose];
    error.textContent = "";
    buttons.forEach((button) => { button.disabled = true; });
    try {
      await dialogSubmit();
    } catch {
      error.textContent = "Не удалось сохранить изменение. Проверьте доступность хранилища и повторите попытку.";
    } finally {
      buttons.forEach((button) => { button.disabled = false; });
      busy = false;
    }
  });
}
