// VisualViewport reflects the part of the screen above the software keyboard.
const viewport = window.visualViewport;
const mobile = window.matchMedia("(max-width: 1023px)");
function syncViewport() {
  const root = document.documentElement;
  if (!mobile.matches || !viewport || viewport.scale !== 1) {
    root.style.removeProperty("--visible-height");
    root.style.removeProperty("--visible-top");
    root.classList.remove("keyboard-open");
    return;
  }
  root.style.setProperty("--visible-height", viewport.height + "px");
  root.style.setProperty("--visible-top", viewport.offsetTop + "px");
  root.classList.toggle("keyboard-open", innerHeight - viewport.height > 120);
}
viewport?.addEventListener("resize", syncViewport);
viewport?.addEventListener("scroll", syncViewport);
mobile.addEventListener("change", syncViewport);
syncViewport();
export {};
