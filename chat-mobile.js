(() => {
  const mobile = window.matchMedia("(max-width: 760px)");
  const viewport = window.visualViewport;
  function resize() {
    if (!mobile.matches) {
      document.body.style.removeProperty("--chat-visible-height");
      document.body.classList.remove("chat-typing");
      return;
    }
    const height = viewport ? viewport.height : window.innerHeight;
    document.body.style.setProperty("--chat-visible-height", height + "px");
    const active = document.activeElement;
    document.body.classList.toggle("chat-typing", !!(active && active.closest("#chatForm") && active.type !== "file"));
  }
  window.addEventListener("resize", resize);
  if (viewport) viewport.addEventListener("resize", resize);
  document.addEventListener("focusin", resize);
  document.addEventListener("focusout", () => setTimeout(resize, 0));
  resize();
})();