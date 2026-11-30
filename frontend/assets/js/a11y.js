/**
 * ContextShield · recurso de acessibilidade compartilhado pelas quatro áreas
 * (início, loja NEXA, app Aureon e painel de operações).
 *
 * O que entrega:
 *   - botão flutuante "Acessibilidade" e painel com preferências que valem para todas as áreas:
 *     tamanho do texto, alto contraste, reduzir animações, fonte de leitura fácil,
 *     espaçamento de leitura (WCAG 1.4.12), sublinhar links, foco reforçado e régua de leitura;
 *   - preferências salvas no navegador (localStorage), aplicadas como atributos em <html>;
 *   - atalhos de teclado no padrão eMAG: Alt+1 conteúdo, Alt+2 menu, Alt+3 busca, Alt+Shift+A painel;
 *   - link "Pular para o conteúdo" nas áreas que ainda não tinham;
 *   - anúncio da troca de tela para leitores de tela (as áreas trocam de tela sem recarregar);
 *   - VLibras (tradução para Libras, do Governo Federal) inicializado de verdade.
 *
 * Carregue antes do módulo da área para aplicar as preferências sem piscar:
 *   <link rel="stylesheet" href="/assets/css/a11y.css" />
 *   <script type="module" src="/assets/js/a11y.js"></script>
 */

const KEY = "contextshield.acessibilidade";
const VLIBRAS_SRC = "https://vlibras.gov.br/app/vlibras-plugin.js";
const VLIBRAS_APP = "https://vlibras.gov.br/app";
const FONT_HREF = "/assets/css/a11y-font.css";

const SIZES = [
  { value: "100", label: "Padrão" },
  { value: "115", label: "Grande" },
  { value: "130", label: "Maior" },
  { value: "150", label: "Máximo" },
];

const TOGGLES = [
  { key: "contrast", label: "Alto contraste", hint: "Fundo preto, texto branco e links em amarelo." },
  { key: "motion", label: "Reduzir animações", hint: "Desliga transições e movimentos da tela." },
  { key: "font", label: "Fonte de leitura fácil", hint: "Atkinson Hyperlegible, feita para baixa visão." },
  { key: "spacing", label: "Espaçamento de leitura", hint: "Mais espaço entre linhas, letras e palavras." },
  { key: "links", label: "Sublinhar links", hint: "Links ficam identificáveis sem depender da cor." },
  { key: "focus", label: "Foco reforçado", hint: "Contorno amarelo e preto bem visível no teclado." },
  { key: "ruler", label: "Régua de leitura", hint: "Destaca a linha sob o ponteiro e escurece o resto." },
];

const DEFAULTS = { size: "100", contrast: false, motion: false, font: false, spacing: false, links: false, focus: false, ruler: false };

const root = document.documentElement;
let prefs = load();
let dialog = null;
let trigger = null;
let live = null;
let ruler = null;

/* ------------------------------------------------------------------ preferências */

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    const merged = { ...DEFAULTS, ...saved };
    if (!SIZES.some((s) => s.value === merged.size)) merged.size = DEFAULTS.size;
    return merged;
  } catch {
    return { ...DEFAULTS };
  }
}

function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(prefs));
  } catch {
    /* navegação privada ou armazenamento bloqueado: a preferência vale só nesta visita */
  }
}

/** Aplica as preferências em <html>; o CSS em a11y.css faz o resto. */
function apply() {
  if (prefs.size === "100") delete root.dataset.a11yText;
  else root.dataset.a11yText = prefs.size;
  root.style.setProperty("--a11y-zoom", String(Number(prefs.size) / 100));
  for (const t of TOGGLES) {
    const attr = `a11y${t.key[0].toUpperCase()}${t.key.slice(1)}`;
    if (prefs[t.key]) root.dataset[attr] = "on";
    else delete root.dataset[attr];
  }
  if (prefs.font) ensureFont();
  syncRuler();
  syncPanel();
}

function ensureFont() {
  if (document.querySelector(`link[href="${FONT_HREF}"]`)) return;
  document.head.append(Object.assign(document.createElement("link"), { rel: "stylesheet", href: FONT_HREF }));
}

function set(key, value, message) {
  prefs = { ...prefs, [key]: value };
  save();
  apply();
  if (message) announce(message);
}

function reset() {
  prefs = { ...DEFAULTS };
  save();
  apply();
  announce("Preferências de acessibilidade restauradas");
}

/** Usado pelos módulos das áreas (utils/dom.js e router.js) junto com a preferência do sistema. */
export function prefersReducedMotion() {
  return root.dataset.a11yMotion === "on" || (typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches);
}

/* ------------------------------------------------------------------ utilitários de DOM */

function h(tag, props = {}, ...kids) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k === "class") node.className = v;
    else if (k.startsWith("on")) node.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === "html") node.innerHTML = v;
    else node.setAttribute(k, v === true ? "" : String(v));
  }
  for (const kid of kids.flat()) if (kid != null && kid !== false) node.append(kid);
  return node;
}

/** Ícone de acessibilidade universal (pessoa de braços abertos dentro do círculo). */
const ICON_ACCESS =
  '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="7.2" r="1.4" fill="currentColor" stroke="none"/><path d="M7 9.6c1.7.5 3.3.7 5 .7s3.3-.2 5-.7"/><path d="M12 10.3v3.6"/><path d="M9.6 18.2 12 13.9l2.4 4.3"/></svg>';
const ICON_CLOSE =
  '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true" focusable="false"><path d="M6 6l12 12M18 6 6 18"/></svg>';
const ICON_HANDS =
  '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M8 13V6.5a1.5 1.5 0 0 1 3 0V12"/><path d="M11 11V5a1.5 1.5 0 0 1 3 0v6"/><path d="M14 11V6.5a1.5 1.5 0 0 1 3 0V14a6 6 0 0 1-6 6h-.6a5 5 0 0 1-4-2l-2.6-3.6a1.5 1.5 0 0 1 2.3-1.9L8 14"/></svg>';

/* ------------------------------------------------------------------ anúncios para leitor de tela */

function announce(text) {
  if (!live) return;
  live.textContent = "";
  // o atraso garante que leitores de tela percebam a troca mesmo quando o texto se repete
  setTimeout(() => {
    live.textContent = text;
  }, 60);
}

/** As áreas trocam de tela sem recarregar; o título muda a cada tela e é anunciado. */
function watchTitle() {
  let last = document.title;
  const observer = new MutationObserver(() => {
    if (document.title === last) return;
    last = document.title;
    announce(`Tela: ${document.title.replace(/\s*[·—-]\s*(ContextShield|Aureon)$/, "")}`);
  });
  const title = document.querySelector("title");
  if (title) observer.observe(title, { childList: true, characterData: true, subtree: true });
}

/* ------------------------------------------------------------------ navegação por teclado */

function focusTarget(node) {
  if (!node) return false;
  if (!node.matches("a[href], button, input, select, textarea, [tabindex]")) node.setAttribute("tabindex", "-1");
  node.focus({ preventScroll: false });
  node.scrollIntoView?.({ block: "start", behavior: prefersReducedMotion() ? "auto" : "smooth" });
  return true;
}

function mainContent() {
  return document.getElementById("conteudo") ?? document.querySelector("main") ?? document.querySelector("h1");
}

function mainMenu() {
  const nav = document.querySelector("nav:not(.cs-a11y *)");
  return nav?.querySelector("a[href], button") ?? nav;
}

function searchField() {
  return document.querySelector('input[type="search"], [role="search"] input, input[name="q"], input[aria-label*="Buscar" i], input[placeholder*="Buscar" i]');
}

function onKey(e) {
  if (!e.altKey || e.ctrlKey || e.metaKey) return;
  // e.code ignora o caractere especial que Option+tecla gera no macOS
  if (e.shiftKey && e.code === "KeyA") {
    e.preventDefault();
    toggle();
    return;
  }
  if (e.shiftKey) return;
  const action = { Digit1: [mainContent, "Conteúdo principal"], Digit2: [mainMenu, "Menu"], Digit3: [searchField, "Busca"] }[e.code];
  if (!action) return;
  e.preventDefault();
  if (focusTarget(action[0]())) announce(action[1]);
  else announce(`${action[1]} indisponível nesta tela`);
}

/** Algumas áreas já têm o link de pular (loja e painel); nas outras, ele é criado aqui. */
function ensureSkipLink() {
  if (document.querySelector(".skip-link")) return;
  const link = h(
    "a",
    {
      class: "skip-link cs-skip",
      href: "#conteudo",
      onClick: (e) => {
        e.preventDefault();
        focusTarget(mainContent());
      },
    },
    "Pular para o conteúdo",
  );
  document.body.prepend(link);
}

/* ------------------------------------------------------------------ régua de leitura */

function syncRuler() {
  if (prefs.ruler && !ruler) {
    ruler = h("div", { class: "cs-ruler", "aria-hidden": "true" }, h("div", { class: "cs-ruler-top" }), h("div", { class: "cs-ruler-bottom" }));
    document.body.append(ruler);
    moveRuler(window.innerHeight / 3);
    window.addEventListener("pointermove", onPointer, { passive: true });
    document.addEventListener("focusin", onFocusRuler);
  } else if (!prefs.ruler && ruler) {
    ruler.remove();
    ruler = null;
    window.removeEventListener("pointermove", onPointer);
    document.removeEventListener("focusin", onFocusRuler);
  }
}

function moveRuler(y) {
  ruler?.style.setProperty("--y", `${Math.round(y)}px`);
}

function onPointer(e) {
  if (e.pointerType === "mouse" || e.pointerType === "pen") moveRuler(e.clientY);
}

function onFocusRuler(e) {
  if (dialog?.contains(e.target)) return;
  const r = e.target.getBoundingClientRect?.();
  if (r) moveRuler(r.top + r.height / 2);
}

/* ------------------------------------------------------------------ VLibras */

/** O script do VLibras só mostra o widget com a marcação abaixo e um `new VLibras.Widget()`.
 *  Ele se inicializa no evento load da janela; se a página já carregou, chamamos o onload que ele registrou. */
function setupVLibras() {
  if (document.querySelector("[vw]")) return;
  document.body.append(
    h("div", { vw: true, class: "enabled" }, h("div", { "vw-access-button": true, class: "active" }), h("div", { "vw-plugin-wrapper": true }, h("div", { class: "vw-plugin-top-wrapper" }))),
  );
  const start = () => {
    if (!window.VLibras?.Widget) return;
    new window.VLibras.Widget(VLIBRAS_APP);
    if (document.readyState === "complete" && typeof window.onload === "function") window.onload();
  };
  const existing = document.querySelector(`script[src="${VLIBRAS_SRC}"]`);
  if (existing) {
    if (window.VLibras) start();
    else existing.addEventListener("load", start, { once: true });
    return;
  }
  const script = h("script", { src: VLIBRAS_SRC, async: true });
  script.addEventListener("load", start, { once: true });
  document.body.append(script);
}

function openVLibras() {
  const button = document.querySelector("[vw-access-button]");
  if (!button || !window.VLibras) {
    announce("O tradutor de Libras ainda está carregando ou está indisponível sem internet.");
    return;
  }
  close();
  button.click();
}

/* ------------------------------------------------------------------ painel */

function syncPanel() {
  if (!dialog) return;
  for (const input of dialog.querySelectorAll("input[name='cs-a11y-size']")) input.checked = input.value === prefs.size;
  for (const t of TOGGLES) {
    const input = dialog.querySelector(`#cs-a11y-${t.key}`);
    if (input) input.checked = !!prefs[t.key];
  }
}

function buildPanel() {
  const sizeGroup = h(
    "fieldset",
    { class: "cs-a11y-sizes" },
    h("legend", {}, "Tamanho do texto"),
    h(
      "div",
      { class: "cs-a11y-seg" },
      SIZES.map((s, i) =>
        h(
          "label",
          { class: "cs-a11y-seg-opt" },
          h("input", {
            type: "radio",
            name: "cs-a11y-size",
            value: s.value,
            onChange: () => set("size", s.value, `Tamanho do texto: ${s.label}`),
          }),
          h("span", { class: "cs-a11y-seg-a", "aria-hidden": "true", style: `font-size:${13 + i * 2.5}px` }, "A"),
          h("span", { class: "cs-a11y-seg-l" }, s.label),
        ),
      ),
    ),
  );

  const toggles = h(
    "ul",
    { class: "cs-a11y-list", role: "list" },
    TOGGLES.map((t) =>
      h(
        "li",
        {},
        h(
          "label",
          { class: "cs-a11y-row", for: `cs-a11y-${t.key}` },
          h("span", { class: "cs-a11y-row-text" }, h("span", { class: "cs-a11y-row-title" }, t.label), h("span", { class: "cs-a11y-row-hint", id: `cs-a11y-${t.key}-hint` }, t.hint)),
          h("input", {
            type: "checkbox",
            role: "switch",
            id: `cs-a11y-${t.key}`,
            class: "cs-a11y-switch",
            "aria-describedby": `cs-a11y-${t.key}-hint`,
            onChange: (e) => set(t.key, e.target.checked, `${t.label} ${e.target.checked ? "ativado" : "desativado"}`),
          }),
        ),
      ),
    ),
  );

  const keys = h(
    "details",
    { class: "cs-a11y-keys" },
    h("summary", {}, "Atalhos de teclado"),
    h(
      "dl",
      {},
      [
        ["Alt + 1", "Ir para o conteúdo"],
        ["Alt + 2", "Ir para o menu"],
        ["Alt + 3", "Ir para a busca"],
        ["Alt + Shift + A", "Abrir ou fechar este painel"],
        ["Tab / Shift + Tab", "Avançar ou voltar entre links e botões"],
        ["Esc", "Fechar painéis e janelas"],
      ].map(([k, d]) => h("div", {}, h("dt", {}, ...k.split(" + ").flatMap((p, i) => (i ? [" + ", h("kbd", {}, p)] : [h("kbd", {}, p)]))), h("dd", {}, d))),
    ),
    h("p", { class: "cs-a11y-note" }, "No Mac, Alt é a tecla Option (⌥)."),
  );

  dialog = h(
    "dialog",
    {
      class: "cs-a11y cs-a11y-panel",
      id: "cs-a11y-panel",
      "aria-labelledby": "cs-a11y-title",
      "aria-describedby": "cs-a11y-desc",
      onClick: (e) => {
        if (e.target === dialog) close();
      },
      onClose: () => {
        trigger?.setAttribute("aria-expanded", "false");
        trigger?.focus();
      },
    },
    h(
      "div",
      { class: "cs-a11y-inner" },
      h(
        "header",
        { class: "cs-a11y-head" },
        h("span", { class: "cs-a11y-badge", html: ICON_ACCESS }),
        h("div", {}, h("h2", { id: "cs-a11y-title" }, "Acessibilidade"), h("p", { id: "cs-a11y-desc" }, "Ajuste a leitura do seu jeito. Vale para a loja, o app do banco e o painel.")),
        h("button", { type: "button", class: "cs-a11y-close", "aria-label": "Fechar painel de acessibilidade", html: ICON_CLOSE, onClick: () => close() }),
      ),
      h(
        "div",
        { class: "cs-a11y-body" },
        sizeGroup,
        toggles,
        h("button", { type: "button", class: "cs-a11y-libras", onClick: openVLibras }, h("span", { html: ICON_HANDS }), h("span", {}, h("strong", {}, "Traduzir para Libras"), h("span", {}, "VLibras, do Governo Federal"))),
        keys,
      ),
      h("footer", { class: "cs-a11y-foot" }, h("button", { type: "button", class: "cs-a11y-reset", onClick: reset }, "Restaurar padrão"), h("button", { type: "button", class: "cs-a11y-done", onClick: () => close() }, "Pronto")),
    ),
  );
  document.body.append(dialog);
  syncPanel();
}

function open() {
  if (!dialog) buildPanel();
  if (dialog.open) return;
  dialog.showModal();
  trigger?.setAttribute("aria-expanded", "true");
  dialog.querySelector("input[name='cs-a11y-size']:checked")?.focus();
}

function close() {
  if (dialog?.open) dialog.close();
}

function toggle() {
  if (dialog?.open) close();
  else open();
}

/* ------------------------------------------------------------------ montagem */

function mount() {
  live = h("div", { class: "cs-a11y sr-only cs-a11y-live", role: "status", "aria-live": "polite", "aria-atomic": "true" });
  trigger = h("button", {
    type: "button",
    class: "cs-a11y cs-a11y-fab",
    "aria-label": "Acessibilidade",
    title: "Acessibilidade (Alt+Shift+A)",
    "aria-haspopup": "dialog",
    "aria-expanded": "false",
    "aria-controls": "cs-a11y-panel",
    "aria-keyshortcuts": "Alt+Shift+A",
    html: ICON_ACCESS,
    onClick: toggle,
  });
  document.body.append(trigger, live);
  ensureSkipLink();
  watchTitle();
  setupVLibras();
  document.addEventListener("keydown", onKey);
}

apply();
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount, { once: true });
else mount();
