// @vitest-environment jsdom
import { expect, test } from "vitest";

import { guardDomAgainstTranslation } from "./translation-safe-dom";

interface TranslatedButton {
  button: HTMLButtonElement;
  icon: HTMLElement;
  label: Text;
}

// A button as React renders it, after translation replaced its label with a
// <font> of translated text, leaving React's text node detached.
function translatedButton(): TranslatedButton {
  const button = document.createElement("button");
  const icon = button.appendChild(document.createElement("svg"));
  const label = button.appendChild(
    document.createTextNode("Continue with GitHub"),
  );
  const font = document.createElement("font");
  font.textContent = "使用 GitHub 继续";
  button.replaceChild(font, label);
  return { button, icon, label };
}

const names = (parent: Node): string[] =>
  [...parent.childNodes].map((node) => node.nodeName.toLowerCase());

test("React's updates on a translated button no longer throw", () => {
  const before = translatedButton();
  expect(() =>
    before.button.insertBefore(document.createElement("span"), before.label),
  ).toThrow();
  expect(() => before.button.removeChild(before.label)).toThrow();

  const intercepted: string[] = [];
  guardDomAgainstTranslation(Node.prototype, (method) =>
    intercepted.push(method),
  );
  const { button, icon, label } = translatedButton();

  // The spinner React inserts before the detached label is appended instead.
  const spinner = document.createElement("span");
  expect(button.insertBefore(spinner, label)).toBe(spinner);
  expect(names(button)).toEqual(["svg", "font", "span"]);

  // Removing the detached label is skipped; the translated text stays.
  expect(button.removeChild(label)).toBe(label);
  expect(names(button)).toEqual(["svg", "font", "span"]);

  expect(intercepted).toEqual(["insertBefore", "removeChild"]);

  // Nodes still where React put them behave as before, without a report.
  button.insertBefore(document.createElement("b"), icon);
  expect(names(button)[0]).toBe("b");
  button.removeChild(icon);
  expect(names(button)).not.toContain("svg");
  expect(intercepted).toHaveLength(2);
});
