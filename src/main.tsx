import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";

// Prevent pull-to-refresh / downward overscroll bounce on iOS Safari & Android browsers
// while preserving smooth scrolling inside the page, modals, and textareas.
function installPullToRefreshLock() {
  if (typeof window === "undefined") return;

  let startY = 0;
  let activeScrollParent: HTMLElement | null = null;

  const findScrollableParent = (target: EventTarget | null): HTMLElement | null => {
    let el = target instanceof HTMLElement ? target : null;
    while (el && el !== document.body && el !== document.documentElement) {
      const style = window.getComputedStyle(el);
      const overflowY = style.overflowY;
      const canScroll =
        (overflowY === "auto" || overflowY === "scroll" || el.tagName === "TEXTAREA") &&
        el.scrollHeight > el.clientHeight;
      if (canScroll) return el;
      el = el.parentElement;
    }
    return null;
  };

  window.addEventListener(
    "touchstart",
    (e) => {
      if (e.touches.length !== 1) return;
      startY = e.touches[0].clientY;
      activeScrollParent = findScrollableParent(e.target);
    },
    { passive: true }
  );

  window.addEventListener(
    "touchmove",
    (e) => {
      if (e.touches.length !== 1 || !e.cancelable) return;
      const target = e.target instanceof HTMLElement ? e.target : null;
      // Do not interfere with range sliders
      if (target && target.tagName === "INPUT" && (target as HTMLInputElement).type === "range") {
        return;
      }

      const deltaY = e.touches[0].clientY - startY;
      if (deltaY <= 0) return; // Scrolling down the content (finger moves up) is always allowed

      const scrollTop = activeScrollParent
        ? activeScrollParent.scrollTop
        : window.scrollY || document.documentElement.scrollTop || document.body.scrollTop || 0;

      if (scrollTop <= 0) {
        let parent = activeScrollParent?.parentElement ?? null;
        let canAncestorScrollUp = false;
        while (parent && parent !== document.body && parent !== document.documentElement) {
          if (parent.scrollHeight > parent.clientHeight && parent.scrollTop > 0) {
            canAncestorScrollUp = true;
            break;
          }
          parent = parent.parentElement;
        }
        const docScrollTop =
          window.scrollY || document.documentElement.scrollTop || document.body.scrollTop || 0;
        if (!canAncestorScrollUp && (!activeScrollParent || docScrollTop <= 0)) {
          e.preventDefault();
        }
      }
    },
    { passive: false }
  );
}

installPullToRefreshLock();

createRoot(document.getElementById("root")!).render(<App />);
