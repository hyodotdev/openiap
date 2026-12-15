// @vitest-environment jsdom
import { expect, test } from "vitest";

import { guardDomAgainstTranslation } from "./translation-safe-dom";

interface TranslatedButton {
  button: HTMLButtonElement;
  icon: HTMLElement;
  label: Text;
  font: HTMLElement;
}

// A button as React renders it, after translation moved its label into a
// <font> the way Chrome's translation does.
function translatedButton(): TranslatedButton {
  const button = document.createElement("button");
  const icon = button.appendChild(document.createElement("svg"));
  const label = button.appendChild(
    document.createTextNode("Continue with GitHub"),
  );
  const font = document.createElement("font");
  button.insertBefore(font, label);
  font.appendChild(label);
  return { button, icon, label, font };
}

const names = (parent: Node): string[] =>
  [...parent.childNodes].map((node) => node.nodeName.toLowerCase());

test("React's moves on a translated button no longer throw", () => {
  const before = translatedButton();
  expect(() =>
    before.button.insertBefore(document.createElement("span"), before.label),
  ).toThrow();
  expect(() => before.button.removeChild(before.label)).toThrow();

  const intercepted: string[] = [];
  guardDomAgainstTranslation(Node.prototype, (method) =>
    intercepted.push(method),
  );
  const { button, icon, label, font } = translatedButton();

  // The spinner goes where React meant it: before the (translated) label.
  const spinner = document.createElement("span");
  expect(button.insertBefore(spinner, label)).toBe(spinner);
  expect(names(button)).toEqual(["svg", "span", "font"]);

  // Removing the moved label leaves the translated copy in place.
  expect(button.removeChild(label)).toBe(label);
  expect(font.childNodes[0]).toBe(label);

  // A reference that is gone entirely appends instead of throwing.
  const detached = document.createTextNode("gone");
  const tail = document.createElement("i");
  expect(button.insertBefore(tail, detached)).toBe(tail);
  expect(names(button).at(-1)).toBe("i");

  expect(intercepted).toEqual(["insertBefore", "removeChild", "insertBefore"]);

  // Nodes still where React put them behave as before, without a report.
  button.insertBefore(document.createElement("b"), icon);
  expect(names(button)[0]).toBe("b");
  button.removeChild(icon);
  expect(names(button)).not.toContain("svg");
  expect(intercepted).toHaveLength(3);
});
