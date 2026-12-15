// Page translation (Chrome, Google Translate) moves text nodes into its own
// <font> elements, so React's next insertBefore or removeChild on them throws
// NotFoundError. Workaround from facebook/react#11538, keeping React's order.

interface TreeNode<N> {
  parentNode: N | null;
  appendChild(node: N): N;
}

// Properties, not methods: the originals are saved and called with `this`.
interface ChildMethods<N> {
  insertBefore: (this: N, node: N, child: N | null) => N;
  removeChild: (this: N, child: N) => N;
}

export function guardDomAgainstTranslation<N extends TreeNode<N>>(
  prototype: ChildMethods<N>,
  onIntercept: (method: "insertBefore" | "removeChild") => void = () => {},
): void {
  const insertBefore = prototype.insertBefore;
  const removeChild = prototype.removeChild;

  prototype.insertBefore = function (node, child) {
    if (!child || child.parentNode === this)
      return insertBefore.call(this, node, child);
    onIntercept("insertBefore");
    // Insert before whatever now holds the moved node, such as its <font>.
    let holder: N | null = child;
    while (holder && holder.parentNode !== this) holder = holder.parentNode;
    return holder
      ? insertBefore.call(this, node, holder)
      : this.appendChild(node);
  };

  prototype.removeChild = function (child) {
    if (child.parentNode === this) return removeChild.call(this, child);
    onIntercept("removeChild");
    return child;
  };
}
