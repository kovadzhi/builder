const escapeText = (value) => String(value).replace(/[&<>"']/g, (char) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
})[char]);

const studioIcon = (name, className = "") =>
  `<span class="tui-icon ${className}" data-icon="${name}" aria-hidden="true"></span>`;

function renderAvatar(markup, { appearance = "info", className = "", size = "small", shape = "round", content = "icon", initials = "", colors } = {}) {
  const style = [
    colors?.background && `--tui-avatar-background: var(--tui-${colors.background})`,
    colors?.ink && `--tui-avatar-ink: var(--tui-${colors.ink})`,
  ].filter(Boolean).join("; ");
  return `<tui-avatar data-size="${size}" data-shape="${shape}" data-content="${content}" data-initials="${escapeText(initials)}" data-appearance="${appearance}" class="${className}"${style ? ` style="${style}"` : ""} aria-hidden="true">
    <span class="tui-avatar__surface">${markup}</span>
  </tui-avatar>`;
}

function renderCellAvatar({
  avatar, avatarSize, avatarShape, avatarContent, avatarText, avatarInitials, avatarImage,
  avatarBackground, avatarIconColor, destination,
}) {
  let markup;
  switch (avatarContent) {
    case "text":
      markup = `<span class="tui-avatar__label">${escapeText(avatarText)}</span>`;
      break;
    case "initials":
      markup = '<span class="tui-avatar__initials"></span>';
      break;
    case "image":
      markup = avatarImage.startsWith("data:image/")
        ? `<img class="tui-avatar__image" src="${escapeText(avatarImage)}" alt="">`
        : "";
      break;
    default: {
      const icon = avatar === "context" ? (destination ? "profile" : "card") : avatar;
      markup = studioIcon(icon, "tui-avatar__icon");
    }
  }
  return renderAvatar(markup, {
    appearance: "accent", size: avatarSize, shape: avatarShape, content: avatarContent,
    initials: avatarContent === "initials" ? avatarInitials.toUpperCase() : "",
    colors: avatarContent === "image"
      ? { background: "background-neutral-1" }
      : { background: avatarBackground, ink: avatarIconColor },
  });
}

const titleField = { label: "Текст", required: true };
const subtitleField = { label: "Подпись" };
const destinationField = { label: "Переход в предпросмотре", type: "destination" };
const displayField = (choices) => ({ label: "Оформление", choices });
const appBarIcons = {
  "settings-3": "Настройки", profile: "Профиль", search: "Поиск", plus: "Добавить",
  edit: "Редактировать", notice: "Информация", wallet: "Кошелёк",
  "arrow-up": "Стрелка вверх", "arrow-repeat": "Обновить",
};
const cellAvatarIcons = { context: "По назначению ячейки", star: "Звезда", card: "Карта", ...appBarIcons, phone: "Телефон", check: "Галочка" };
const cellAvatarBackgrounds = {
  "background-accent-2": "Background/Accent 2",
  "background-accent-1": "Background/Accent 1",
  "background-base": "Background/Base",
  "background-elevation-1": "Background/Elevation 1",
  "background-neutral-1": "Background/Neutral 1",
  "background-neutral-4": "Background/Neutral 4",
  "status-info-pale": "Status/Info Pale",
  "status-positive-pale": "Status/Positive Pale",
  "status-negative-pale": "Status/Negative Pale",
  "status-warning-pale": "Status/Warning Pale",
};
const cellAvatarIconColors = {
  "text-primary-on-dark": "Text/Primary On Dark",
  "text-primary-on-light": "Text/Primary On Light",
  "text-primary": "Text/Primary",
  "text-secondary": "Text/Secondary",
  "text-action": "Text/Action",
  "status-info": "Status/Info",
  "status-positive": "Status/Positive",
  "status-negative": "Status/Negative",
  "status-warning": "Status/Warning",
};
const cellTypes = {
  text: "Текст", switch: "Switch", disclosure: "Disclosure", action: "Action",
  checkbox: "Checkbox", button: "Button", checkicon: "Checkicon",
};
const cellDestinationTypes = ["text", "disclosure", "action", "button"];

function cellDestination({ cellType, destination, cellNavigationEnabled, showCellRight }) {
  const canNavigate = cellDestinationTypes.includes(cellType) && (cellType !== "button" || showCellRight);
  return cellNavigationEnabled && canNavigate ? destination : "";
}

function renderCellAccessory(values, platform, destination) {
  const { cellType, disclosureLabel, actionLabel, buttonLabel } = values;
  const route = destination ? ` data-destination="${escapeText(destination)}"` : "";
  let content;
  switch (cellType) {
    case "disclosure":
      content = `<span class="tui-cell__accessory-text tui-cell__text">${escapeText(disclosureLabel)}</span>
        ${studioIcon("chevron", "tui-cell__disclosure")}`;
      break;
    case "action":
      content = `<span class="tui-cell__accessory-text tui-cell__text">${escapeText(actionLabel)}</span>`;
      break;
    case "button":
      content = `<tui-button data-appearance="primary" data-size="small">
        <button type="button" class="tui-button__control"${route}>
          <span class="tui-button__content"><span class="tui-button__label">${escapeText(buttonLabel)}</span></span>
        </button>
      </tui-button>`;
      break;
    case "switch":
    case "checkbox":
    case "checkicon": {
      const checked = values[`${cellType}Checked`] ? " checked" : "";
      const mode = cellType === "switch" ? ' role="switch"' : "";
      const glyph = mode ? "" : ` data-icon="check-${platform}"`;
      content = `<tui-selection${glyph}><input type="checkbox"${mode}${checked}></tui-selection>`;
      break;
    }
    default:
      return "";
  }
  return `<span class="tui-cell__accessory">${content}</span>`;
}

const appBarActionChoices = {
  navigate: "Открыть экран", "scroll-top": "Прокрутить наверх", refresh: "Обновить экран", none: "Без действия",
};
const appBarPairLayouts = ["icons", "icons-separate"];
const appBarIconLayouts = ["icon", ...appBarPairLayouts];
const appBarActiveLayouts = ["text", ...appBarIconLayouts];

function appBarActions(values) {
  const { rightLayout, rightLabel, rightIcon, rightAction, rightDestination, secondIcon, secondAction, secondDestination } = values;
  if (!rightLayout || rightLayout === "none") return [];
  const pair = appBarPairLayouts.includes(rightLayout);
  const first = {
    label: pair ? "" : rightLabel,
    icon: rightLayout === "text" ? "" : rightIcon,
    action: rightAction,
    destination: rightAction === "navigate" ? rightDestination : "",
  };
  if (pair) return [first, { icon: secondIcon, action: secondAction, destination: secondAction === "navigate" ? secondDestination : "" }];
  return [first];
}

function renderAppBarAction({ label, icon, action, destination }, index, screenNames) {
  const screenAction = action === "scroll-top" || action === "refresh";
  const screenName = screenNames?.get(destination);
  let accessibleName = label || appBarIcons[icon];
  if (!label && screenName) accessibleName = `Открыть экран «${screenName}»`;
  if (!label && screenAction) accessibleName = appBarActionChoices[action];

  let binding = " disabled";
  if (destination) binding = ` data-destination="${escapeText(destination)}"`;
  if (screenAction) binding = ` data-screen-action="${action}"`;
  const content = icon ? studioIcon(icon, "tui-appbar__icon") : `<span class="tui-appbar__action-text">${escapeText(label)}</span>`;
  return `<button type="button" class="tui-appbar__action" data-appbar-action="${index}" aria-label="${escapeText(accessibleName)}"${binding}>${content}</button>`;
}

const componentCatalog = {
  navigation: {
    label: "Панель навигации", name: "AppBar", group: "Структура", tone: "blue",
    defaults: {
      title: "Заголовок экрана", subtitle: "", titleOnScroll: false, titleHeader: "", rightLayout: "none",
      rightLabel: "Настройки", rightIcon: "settings-3", rightAction: "navigate", rightDestination: "",
      secondIcon: "profile", secondAction: "navigate", secondDestination: "",
    },
    fields: {
      title: { ...titleField, label: "Заголовок" },
      subtitle: { label: "Подзаголовок" },
      titleOnScroll: { label: "Показывать текст после прокрутки Header", type: "checkbox" },
      titleHeader: { label: "Header для появления текста", type: "header" },
      rightLayout: { label: "Кнопки справа", choices: { none: "Без кнопок", icon: "Одна иконка", icons: "Две иконки вместе", "icons-separate": "Две отдельные иконки", text: "Текстовая кнопка" } },
      rightLabel: { label: "Название кнопки", required: true, layouts: ["icon", "text"] },
      rightIcon: { label: "Иконка первой кнопки", choices: appBarIcons, layouts: appBarIconLayouts },
      rightAction: { label: "Действие первой кнопки", choices: appBarActionChoices, layouts: appBarActiveLayouts },
      rightDestination: { label: "Переход первой кнопки", type: "destination", layouts: appBarActiveLayouts, forAction: "rightAction" },
      secondIcon: { label: "Иконка второй кнопки", choices: appBarIcons, layouts: appBarPairLayouts },
      secondAction: { label: "Действие второй кнопки", choices: appBarActionChoices, layouts: appBarPairLayouts },
      secondDestination: { label: "Переход второй кнопки", type: "destination", layouts: appBarPairLayouts, forAction: "secondAction" },
    },
    render(values, preset, theme, { leading, subtitleId = "", screenNames, titleOnScroll = false } = {}) {
      const actions = appBarActions(values);
      let layout = "icons";
      if (values.rightLayout === "text") layout = "text";
      else if (preset === "ios" && values.rightLayout === "icons") layout = "grouped";
      const description = values.subtitle ? ` aria-describedby="${escapeText(subtitleId)}"` : "";
      return `<tui-appbar data-tui-platform="${preset}" data-tui-theme="${theme}" data-top-indent="off"${titleOnScroll ? " data-title-on-scroll" : ""}>
        <div class="tui-appbar__row">
          <div class="tui-appbar__leading">${leading ? `<button type="button" class="tui-appbar__action" aria-label="${leading === "close" ? "Закрыть" : "Назад"}" data-preview-back>${studioIcon(`${leading}-${preset}`, "tui-appbar__icon")}</button>` : ""}</div>
          <div class="tui-appbar__heading">
            <h2 class="tui-appbar__title"${description}>${escapeText(values.title)}</h2>
            ${values.subtitle ? `<p class="tui-appbar__subtitle" id="${escapeText(subtitleId)}">${escapeText(values.subtitle)}</p>` : ""}
          </div>
          <div class="tui-appbar__actions" data-layout="${layout}">${actions.map((action, index) => renderAppBarAction(action, index, screenNames)).join("")}</div>
        </div>
      </tui-appbar>`;
    },
  },
  heading: {
    label: "Заголовок", name: "Header", group: "Структура", tone: "violet",
    defaults: { title: "Заголовок", subtitle: "", size: "large" },
    fields: {
      title: titleField, subtitle: subtitleField,
      size: { label: "Размер", choices: { large: "Большой", medium: "Средний", small: "Малый" } },
    },
    render({ title, subtitle, size }) {
      const heading = size === "large" ? "h2" : "h3";
      return `<tui-header data-size="${size}">
        <div class="tui-header__copy">
          <${heading} class="tui-header__title" data-lines="2">${escapeText(title)}</${heading}>
          ${subtitle ? `<p class="tui-header__subtitle" data-lines="2">${escapeText(subtitle)}</p>` : ""}
        </div>
      </tui-header>`;
    },
  },
  card: {
    label: "Карточка", name: "CardMedium", group: "Контент", tone: "violet",
    defaults: { title: "Заголовок карточки", subtitle: "Описание", style: "neutral" },
    fields: { title: titleField, subtitle: subtitleField, style: displayField({ neutral: "Нейтральное", accent: "Акцентное" }) },
    render({ title, subtitle, style }) {
      const typography = style === "accent" ? ' data-tui-typography="heading-mobile-l"' : "";
      return `<tui-card-medium data-card-style="${style}">
        <div class="tui-card-medium__surface">
          ${renderAvatar(studioIcon("wallet", "tui-avatar__icon"), { className: "builder-card-icon" })}
          <div class="tui-card-medium__text"><div class="tui-card-medium__copy">
            <div class="tui-card-medium__title" data-lines="1"${typography}>${escapeText(title)}</div>
            ${subtitle ? `<div class="tui-card-medium__subtitle" data-lines="1">${escapeText(subtitle)}</div>` : ""}
          </div></div>
        </div>
      </tui-card-medium>`;
    },
  },
  "card-large": {
    label: "Большая карточка", name: "CardLarge", group: "Контент", tone: "violet", icon: "card",
    defaults: { title: "Заголовок карточки", subtitle: "Описание" },
    fields: { title: titleField, subtitle: subtitleField },
    render({ title, subtitle }) {
      return `<tui-card-large>
        <div class="tui-card-large__surface">
          <tui-header class="tui-card-large__header">
            <div class="tui-card-large__copy">
              <h3 class="tui-card-large__title" data-lines="2">${escapeText(title)}</h3>
              ${subtitle ? `<p class="tui-card-large__subtitle" data-lines="2">${escapeText(subtitle)}</p>` : ""}
            </div>
          </tui-header>
        </div>
      </tui-card-large>`;
    },
  },
  cell: {
    label: "Ячейка", name: "tui-cell", group: "Контент", tone: "blue",
    defaults: {
      cellType: "text", title: "Title", subtitle: "Description", value: "Value", valueDescription: "Description",
      cellNavigationEnabled: false, destination: "", showCellRight: true,
      showSubtitle: true, showValue: true, showValueDescription: true,
      disclosureLabel: "Text", actionLabel: "Action", buttonLabel: "Label",
      switchChecked: false, checkboxChecked: false, checkiconChecked: true,
      showAvatar: true, avatarType: "avatar", avatarSize: "small", avatar: "star", avatarBackground: "background-accent-2", avatarIconColor: "text-primary-on-dark",
      avatarShape: "round", avatarContent: "icon", avatarText: "Text", avatarInitials: "AB", avatarImage: "",
    },
    propertyGroups: [
      { toggle: "showAvatar", fields: ["avatarType", "avatarSize", "avatarShape", "avatarContent", "avatar", "avatarText", "avatarInitials", "avatarImage", "avatarIconColor", "avatarBackground"] },
      { title: "Текст по центру", fields: ["title", "subtitle"] },
      { toggle: "showCellRight", fields: ["cellType", "value", "valueDescription", "disclosureLabel", "actionLabel", "buttonLabel", "switchChecked", "checkboxChecked", "checkiconChecked"] },
      { toggle: "cellNavigationEnabled", fields: ["destination"] },
    ],
    fields: {
      cellType: { label: "Тип", choices: cellTypes },
      title: { ...titleField, label: "Заголовок" },
      subtitle: { label: "Подзаголовок", visibilityField: "showSubtitle" },
      value: { label: "Значение", visibilityField: "showValue", cellTypes: ["text"] },
      valueDescription: { label: "Описание", visibilityField: "showValueDescription", cellTypes: ["text"] },
      disclosureLabel: { label: "Текст", cellTypes: ["disclosure"] },
      actionLabel: { label: "Подпись действия", required: true, cellTypes: ["action"] },
      buttonLabel: { label: "Подпись кнопки", required: true, cellTypes: ["button"] },
      switchChecked: { label: "Включён по умолчанию", type: "switch", cellTypes: ["switch"] },
      checkboxChecked: { label: "Отмечен по умолчанию", type: "switch", cellTypes: ["checkbox"] },
      checkiconChecked: { label: "Отмечен по умолчанию", type: "switch", cellTypes: ["checkicon"] },
      showAvatar: { label: "Левая сторона", type: "switch" },
      avatarType: { label: "Тип", choices: { avatar: "Аватар" } },
      avatarSize: { label: "Размер", choices: { small: "Маленький", medium: "Средний" } },
      avatarShape: { label: "Форма", choices: { round: "Круглый", square: "Квадратный со скруглением" } },
      avatarContent: { label: "Контент", choices: { text: "Текст", image: "Изображение", icon: "Иконка", initials: "Инициалы" } },
      avatar: { label: "Иконка", choices: cellAvatarIcons, avatarContents: ["icon"] },
      avatarText: { label: "Текст", avatarContents: ["text"] },
      avatarInitials: { label: "Инициалы", maxLength: 32, avatarContents: ["initials"] },
      avatarImage: { label: "Изображение", type: "file", accept: "image/*", avatarContents: ["image"] },
      avatarIconColor: { label: "Цвет иконки", choices: cellAvatarIconColors, avatarContents: ["icon", "text", "initials"] },
      avatarBackground: { label: "Цвет фона", choices: cellAvatarBackgrounds, avatarContents: ["icon", "text", "initials"] },
      showCellRight: { label: "Правая сторона", type: "switch" },
      cellNavigationEnabled: { label: "Переход к экрану", type: "switch" },
      destination: { ...destinationField, label: "Экран для перехода", emptyLabel: "Не выбран" },
    },
    render(values, platform) {
      const { cellType, title, subtitle, value, valueDescription, showSubtitle, showValue, showValueDescription, showAvatar, showCellRight } = values;
      const destination = cellDestination(values);
      const selection = showCellRight && ["switch", "checkbox", "checkicon"].includes(cellType);
      const rowDestination = destination && cellType !== "button";
      const tag = selection ? "label" : rowDestination ? "button" : "div";
      const action = rowDestination ? ` type="button" data-destination="${escapeText(destination)}"` : "";
      const description = showSubtitle ? subtitle : "";
      const mainValue = showCellRight && cellType === "text" && showValue ? value : "";
      const detail = showCellRight && cellType === "text" && showValueDescription ? valueDescription : "";
      return `<tui-cell data-type="${cellType}"><${tag} class="tui-cell__row"${action}>
        ${showAvatar ? `<span class="tui-cell__leading">${renderCellAvatar({ ...values, destination })}</span>` : ""}
        <span class="tui-cell__content">
          <span class="tui-cell__line">
            <span class="tui-cell__title tui-cell__text">${escapeText(title)}</span>
            ${mainValue ? `<span class="tui-cell__title tui-cell__text tui-cell__value">${escapeText(mainValue)}</span>` : ""}
          </span>
          ${description || detail ? `<span class="tui-cell__line">
            <span class="tui-cell__description tui-cell__text">${escapeText(description)}</span>
            ${detail ? `<span class="tui-cell__description tui-cell__text tui-cell__value">${escapeText(detail)}</span>` : ""}
          </span>` : ""}
        </span>
        ${showCellRight ? renderCellAccessory(values, platform, destination) : ""}
      </${tag}></tui-cell>`;
    },
  },
  notice: {
    label: "Уведомление", name: "Notification", group: "Контент", tone: "green",
    defaults: { title: "Здесь появится важная информация", style: "info" },
    fields: { title: titleField, style: displayField({ info: "Информация", success: "Успех", warning: "Внимание", neutral: "Нейтральное" }) },
    render({ title, style }) {
      return `<tui-notification data-appearance="${style}" data-inset="flush">
        <div class="tui-notification__surface">
          <span class="tui-notification__leading" aria-hidden="true"></span>
          <p class="tui-notification__label">${escapeText(title)}</p>
        </div>
      </tui-notification>`;
    },
  },
  button: {
    label: "Кнопка", name: "Button", group: "Действия", tone: "yellow",
    defaults: { title: "Продолжить", style: "primary", destination: "" },
    fields: { title: titleField, style: displayField({ primary: "Primary", secondary: "Secondary", flat: "Flat" }), destination: destinationField },
    render({ title, style, destination }) {
      return `<tui-button data-appearance="${style}" data-size="large" data-width="fill">
        <button type="button" class="tui-button__control"${destination ? ` data-destination="${escapeText(destination)}"` : ""}>
          <span class="tui-button__content"><span class="tui-button__label">${escapeText(title)}</span></span>
        </button>
      </tui-button>`;
    },
  },
  chip: {
    label: "Чип", name: "Chip", group: "Действия", tone: "blue",
    defaults: { title: "Выбрать", checked: false },
    fields: { title: titleField, checked: { label: "Выбран по умолчанию", type: "checkbox" } },
    render({ title, checked }) {
      return `<tui-chip class="builder-chip" data-size="medium">
        <button type="button" class="tui-chip__action" aria-pressed="${checked}">
          <span class="tui-chip__labels"><span class="tui-chip__label">${escapeText(title)}</span></span>
        </button>
      </tui-chip>`;
    },
  },
  switch: {
    label: "Переключатель", name: "Selection / Switch", group: "Действия", tone: "neutral",
    defaults: { title: "Уведомления", subtitle: "", checked: false },
    fields: { title: titleField, subtitle: subtitleField, checked: { label: "Включён по умолчанию", type: "checkbox" } },
    render({ title, subtitle, checked }) {
      return `<tui-cell><label class="tui-cell__row">
        <span class="tui-cell__content">
          <span class="tui-cell__title tui-cell__text" data-wrap>${escapeText(title)}</span>
          ${subtitle ? `<span class="tui-cell__description tui-cell__text" data-wrap>${escapeText(subtitle)}</span>` : ""}
        </span>
        <span class="tui-cell__accessory"><tui-selection><input type="checkbox" role="switch"${checked ? " checked" : ""}></tui-selection></span>
      </label></tui-cell>`;
    },
  },
};
