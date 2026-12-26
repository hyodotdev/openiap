import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';

// Commerce links that swap a step in place pass this state to keep the scroll.
export function keepsScroll(state: unknown): boolean {
  return (
    typeof state === 'object' &&
    state !== null &&
    'commerceKeepScroll' in state &&
    state.commerceKeepScroll === true
  );
}

export function useScrollToHash(offset = 80) {
  const location = useLocation();
  const grownPage = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (keepsScroll(location.state)) return;

    // The height a hash target needed must not outlive its hash.
    if (grownPage.current) grownPage.current.style.minHeight = '';
    grownPage.current = null;

    // Always scroll to top first when route changes
    if (!location.hash) {
      window.scrollTo({ top: 0, behavior: 'instant' });
    } else {
      // Wait for DOM to be ready
      const timeoutId = setTimeout(() => {
        const id = location.hash.slice(1); // Remove the #
        const element = document.getElementById(id);
        if (element) {
          let ancestor = element.parentElement;
          while (ancestor) {
            if (ancestor instanceof HTMLDetailsElement) ancestor.open = true;
            ancestor = ancestor.parentElement;
          }
          const menu = document.querySelector('.docs-sidebar-toggle');
          const menuBounds = menu?.getBoundingClientRect();
          const visibleOffset = menuBounds?.height
            ? Math.max(offset, menuBounds.bottom + 16)
            : offset;
          const page = element.closest<HTMLElement>('.doc-page');
          const y =
            element.getBoundingClientRect().top +
            window.pageYOffset -
            visibleOffset;
          // A target near the end of a short page cannot reach the top, so the page grows by what is missing.
          const missing =
            y - (document.documentElement.scrollHeight - window.innerHeight);
          if (page && missing > 0) {
            page.style.minHeight = `${page.offsetHeight + missing}px`;
            grownPage.current = page;
          }
          window.scrollTo({ top: y, behavior: 'instant' });
        }
      }, 100);

      return () => clearTimeout(timeoutId);
    }
  }, [location, offset]);
}
