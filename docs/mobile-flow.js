// Both layouts share a single set of controls. On phones, fragment links
// double as navigation so Back and Forward keep all the user's edits.
export function mobileFlow({ form, billing, amount, copy, importBox, onPreviewChange }) {
  const get = id => document.getElementById(id);
  const root = document.documentElement;
  const narrow = matchMedia("(max-width: 749px)");
  const toggle = get("preview-toggle");
  const summary = get("mobile-summary");
  const controls = get("estimate-actions");
  const routes = ["#estimate", "#billing-title", "#billing-source"];
  const inBilling = () => root.dataset.view === "details";

  function setPreview(open) {
    billing.classList.toggle("previewing", open);
    toggle.setAttribute("aria-expanded", String(open));
    toggle.querySelector("span").textContent = open ? "返回编辑" : "预览";
    toggle.querySelector("use").setAttribute("href", "./assets/icons.svg?v=3#" + (open ? "file-pen-line" : "file-text"));
    onPreviewChange();
  }

  function openPreview() {
    setPreview(true);
    window.scrollTo({ top: 0, behavior: "instant" });
    get("preview-title").focus({ preventScroll: true });
  }

  function dock() {
    const fixed = narrow.matches && !inBilling() && !copy.disabled;
    const compact = fixed && get("bar-invoice").textContent.length <= 13 &&
      get("fee-row").getBoundingClientRect().top < 12;
    controls.classList.toggle("docked", fixed);
    controls.classList.toggle("with-prices", compact);
    if (summary.hidden === compact) summary.hidden = !compact;
  }

  function show(hash, { push = false, focus = false } = {}) {
    const details = hash === "#billing-title" || hash === "#billing-source";
    if (push && inBilling() !== details) history.pushState(null, "", hash);
    root.dataset.view = details ? "details" : "estimate";
    get("view-estimate").setAttribute("aria-current", details ? "false" : "page");
    get("view-details").setAttribute("aria-current", details ? "page" : "false");
    setPreview(false);
    dock();
    if (focus) {
      window.scrollTo({ top: 0, behavior: "instant" });
      if (hash === "#billing-source") importBox.expand();
      const target = hash === "#billing-source" ? get("billing-source") :
        details ? get("view-details") : get("view-estimate");
      target.focus({ preventScroll: true });
    }
  }

  function sync() {
    if (narrow.matches) show(location.hash);
    else {
      delete root.dataset.view;
      setPreview(false);
      dock();
    }
  }
  document.addEventListener("click", event => {
    const link = event.target.closest("a[href]");
    if (!link || !routes.includes(link.hash) || event.defaultPrevented || event.button !== 0 ||
        event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (!narrow.matches) {
      if (link.hash === "#billing-source") importBox.expand();
      return;
    }
    event.preventDefault();
    show(link.hash, { push: true, focus: true });
    if (link.id === "selected-terms" && !amount.value) amount.focus({ preventScroll: true });
  });
  window.addEventListener("popstate", () => {
    if (narrow.matches) show(location.hash, { focus: true });
  });
  window.addEventListener("hashchange", () => {
    if (narrow.matches && inBilling() !== location.hash.startsWith("#billing")) show(location.hash, { focus: true });
  });
  toggle.addEventListener("click", () => {
    if (!billing.classList.contains("previewing")) return openPreview();
    setPreview(false);
    window.scrollTo({ top: 0, behavior: "instant" });
  });
  narrow.addEventListener("change", sync);
  window.addEventListener("scroll", dock, { passive: true });
  window.addEventListener("resize", dock);
  sync();
  return {
    dock,
    openPreview,
    openDetails() {
      if (narrow.matches) show("#billing-title", { push: true, focus: true });
      else {
        get("billing-title").focus({ preventScroll: true });
        billing.scrollIntoView({ block: "start" });
      }
    },
    reveal(field) {
      if (!narrow.matches) return;
      const isQuote = form.contains(field);
      if (isQuote === inBilling()) show(isQuote ? "#estimate" : "#billing-title", { push: true });
      if (!isQuote) setPreview(false);
    }
  };
}
