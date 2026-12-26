// The few DOM helpers the screens are built from.

export type Child = Node | string | null | false | undefined;

export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attributes: Record<string, string> = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  for (const [key, value] of Object.entries(attributes))
    element.setAttribute(key, value);
  for (const child of children) if (child) element.append(child);
  return element;
}

export function button(
  label: string,
  attributes: Record<string, string>,
  onClick: () => void,
): HTMLButtonElement {
  const element = h("button", attributes, label);
  element.addEventListener("click", () => {
    if (element.getAttribute("aria-disabled") !== "true") onClick();
  });
  return element;
}

/** Turns a `button` off while its own work runs; `disabled` would drop the keyboard focus. */
export function setBusy(control: HTMLButtonElement, busy: boolean): void {
  control.setAttribute("aria-disabled", String(busy));
}

export function header(
  title: string,
  subtitle: string,
  ...extra: Child[]
): HTMLElement {
  return h(
    "header",
    { class: "header" },
    h("a", { class: "back", href: "#/" }, "‹ Choose a flow"),
    h("h1", {}, title),
    h("p", { class: "subtitle" }, subtitle),
    ...extra,
  );
}

export function section(title: string, ...children: Child[]): HTMLElement {
  return h("section", { class: "section" }, h("h2", {}, title), ...children);
}

/** Label and value pairs; a `false` entry is left out. */
export function rows(entries: Array<[string, string] | false>): HTMLElement {
  return h(
    "dl",
    { class: "rows" },
    ...entries.flatMap((entry) =>
      entry ? [h("dt", {}, entry[0]), h("dd", {}, entry[1])] : [],
    ),
  );
}

export function formatDate(ms: number | undefined): string {
  return ms === undefined ? "—" : new Date(ms).toLocaleDateString();
}

/** What tells a control apart from the others in its list, before and after the list is drawn again. */
function nameOf(control: Element): string {
  const card = control.closest<HTMLElement>(
    "[data-product], [data-subscription], [data-purchase]",
  );
  return JSON.stringify([
    control.id,
    control.getAttribute("data-action"),
    control.getAttribute("aria-label"),
    { ...card?.dataset },
  ]);
}

const focusedControl = new WeakMap<HTMLElement, string>();

/** Replaces a list's children and keeps the keyboard focus on the same control; the list itself holds it while that control is disabled or gone. */
export function redraw(list: HTMLElement, ...children: Child[]): void {
  const focused = document.activeElement;
  const hadFocus = list.contains(focused);
  if (focused && hadFocus && focused !== list)
    focusedControl.set(list, nameOf(focused));
  list.replaceChildren(
    ...children.filter((child): child is Node | string => Boolean(child)),
  );
  if (!hadFocus) return;
  const name = focusedControl.get(list);
  const control = Array.from(list.querySelectorAll("button")).find(
    (candidate) => !candidate.disabled && nameOf(candidate) === name,
  );
  list.tabIndex = -1;
  (control ?? list).focus({ preventScroll: true });
}

export function showDialog(title: string, ...body: Child[]): void {
  const dialog = h(
    "dialog",
    { class: "modal", "aria-label": title },
    h(
      "div",
      { class: "modal-header" },
      h("h3", {}, title),
      button("✕", { class: "close", "aria-label": "Close" }, () =>
        dialog.close(),
      ),
    ),
    ...body,
  );
  dialog.addEventListener("close", () => dialog.remove());
  document.body.append(dialog);
  dialog.showModal();
}

export function confirmDialog(
  title: string,
  message: string,
  confirmLabel: string,
): Promise<boolean> {
  return new Promise((resolve) => {
    let confirmed = false;
    const dialog = h(
      "dialog",
      { class: "modal", "aria-label": title },
      h("h3", {}, title),
      h("p", { class: "pre" }, message),
      h(
        "div",
        { class: "actions" },
        button("Cancel", { id: "confirm-cancel" }, () => dialog.close()),
        button(confirmLabel, { id: "confirm-ok", class: "primary" }, () => {
          confirmed = true;
          dialog.close();
        }),
      ),
    );
    dialog.addEventListener("close", () => {
      dialog.remove();
      resolve(confirmed);
    });
    document.body.append(dialog);
    dialog.showModal();
  });
}
