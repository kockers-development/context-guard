/* Kockers — поведение каркаса. Классический скрипт без зависимостей: window.Kockers. */
(function () {
  "use strict";
  var root = document.documentElement;
  var ICONS = {
"search": "<g fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.5\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><circle cx=\"11\" cy=\"11\" r=\"7\"/><path d=\"m20 20-3.6-3.6\"/></g>",
"inbox": "<g fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.5\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M22 12h-6l-2 3h-4l-2-3H2\"/><path d=\"M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z\"/></g>",
"book": "<g fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.5\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20\"/></g>",
"send": "<g fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.5\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"m22 2-7 20-4-9-9-4z\"/><path d=\"M22 2 11 13\"/></g>",
"tag": "<g fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.5\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M12.59 2.59A2 2 0 0 0 11.17 2H4a2 2 0 0 0-2 2v7.17a2 2 0 0 0 .59 1.42l8.7 8.7a2.43 2.43 0 0 0 3.42 0l6.58-6.58a2.43 2.43 0 0 0 0-3.42z\"/><circle cx=\"7.5\" cy=\"7.5\" r=\"1\"/></g>",
"activity": "<path d=\"M22 12h-4l-3 9L9 3l-3 9H2\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.5\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>",
"settings": "<g fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.5\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M20 7h-9\"/><path d=\"M14 17H5\"/><circle cx=\"17\" cy=\"17\" r=\"3\"/><circle cx=\"7\" cy=\"7\" r=\"3\"/></g>",
"copy": "<g fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.5\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><rect width=\"14\" height=\"14\" x=\"8\" y=\"8\" rx=\"2\"/><path d=\"M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2\"/></g>",
"trash": "<g fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.5\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M3 6h18\"/><path d=\"M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6\"/><path d=\"M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2\"/></g>",
"x": "<path d=\"M18 6 6 18M6 6l12 12\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.5\" stroke-linecap=\"round\"/>",
"check": "<path d=\"M20 6 9 17l-5-5\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.25\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>",
"check-thin": "<path d=\"M20 6 9 17l-5-5\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.75\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>",
"plus": "<path d=\"M12 5v14M5 12h14\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.5\" stroke-linecap=\"round\"/>",
"minus": "<path d=\"M5 12h14\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.25\" stroke-linecap=\"round\"/>",
"square": "<rect x=\"5\" y=\"5\" width=\"14\" height=\"14\" rx=\"2\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.25\"/>",
"close": "<path d=\"M18 6 6 18M6 6l12 12\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.25\" stroke-linecap=\"round\"/>",
"up": "<g fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.75\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"m5 12 7-7 7 7\"/><path d=\"M12 19V5\"/></g>",
"sliders": "<g fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.5\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6\"/></g>",
"image": "<g fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.5\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><rect width=\"18\" height=\"18\" x=\"3\" y=\"3\" rx=\"2\"/><circle cx=\"9\" cy=\"9\" r=\"2\"/><path d=\"m21 15-3.09-3.09a2 2 0 0 0-2.82 0L6 21\"/></g>",
"sun": "<g fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.5\" stroke-linecap=\"round\"><circle cx=\"12\" cy=\"12\" r=\"4\"/><path d=\"M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41\"/></g>",
"moon": "<path d=\"M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9z\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.5\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>",
"keyboard": "<g fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.5\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><rect width=\"20\" height=\"14\" x=\"2\" y=\"5\" rx=\"2\"/><path d=\"M6 9h.01M10 9h.01M14 9h.01M18 9h.01M8 13h.01M12 13h.01M16 13h.01M7 16h10\"/></g>",
"folder": "<path d=\"M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.5\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>",
"alert": "<g fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.5\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><circle cx=\"12\" cy=\"12\" r=\"10\"/><path d=\"M12 8v4M12 16h.01\"/></g>",
"undo": "<g fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.5\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M9 14 4 9l5-5\"/><path d=\"M4 9h10.5a5.5 5.5 0 0 1 0 11H11\"/></g>",
"chevron": "<path d=\"m9 18 6-6-6-6\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.5\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>",
"more": "<g fill=\"currentColor\"><circle cx=\"5\" cy=\"12\" r=\"1.6\"/><circle cx=\"12\" cy=\"12\" r=\"1.6\"/><circle cx=\"19\" cy=\"12\" r=\"1.6\"/></g>",
"bell": "<g fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.5\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9\"/><path d=\"M10.3 21a1.94 1.94 0 0 0 3.4 0\"/></g>"
};
  var css = function (name, fallback) {
    var v = getComputedStyle(root).getPropertyValue(name).trim();
    return v || fallback;
  };
  var ms = function (name, fallback) { var v = parseFloat(css(name, "")); return isNaN(v) ? fallback : v; };
  var still = function () { return matchMedia("(prefers-reduced-motion: reduce)").matches; };

  /* Иконка: строка SVG с currentColor. size — 16 / 14 / 12 / 20. */
  function icon(name, size, label) {
    var body = ICONS[name];
    if (!body) return "";
    var s = size || 16;
    var a11y = label ? ' role="img" aria-label="' + label + '"' : ' aria-hidden="true"';
    return '<svg class="t-ic" width="' + s + '" height="' + s + '" viewBox="0 0 24 24"' + a11y + ">" + body + "</svg>";
  }
  /* Заменяет <i data-icon="search" data-size="14"></i> на SVG внутри scope. */
  function mountIcons(scope) {
    (scope || document).querySelectorAll("i[data-icon]").forEach(function (el) {
      var tmp = document.createElement("span");
      tmp.innerHTML = icon(el.dataset.icon, +el.dataset.size || 16, el.getAttribute("aria-label"));
      var svg = tmp.firstChild;
      if (!svg) return;
      if (el.className) svg.setAttribute("class", "t-ic " + el.className);
      el.replaceWith(svg);
    });
  }

  /* 1. Режим клавиатуры */
  var NAV = { Tab: 1, ArrowUp: 1, ArrowDown: 1, ArrowLeft: 1, ArrowRight: 1, Home: 1, End: 1, PageUp: 1, PageDown: 1 };
  var keysOn = false;
  function keys() {
    if (keysOn) return;
    keysOn = true;
    addEventListener("keydown", function (e) { if (NAV[e.key]) root.setAttribute("data-keys", ""); }, true);
    addEventListener("pointerdown", function () { root.removeAttribute("data-keys"); }, true);
  }

  /* Тема: system | light | dark */
  var mq = matchMedia("(prefers-color-scheme: light)");
  var mode = "system";
  function apply() { root.dataset.theme = mode === "system" ? (mq.matches ? "light" : "dark") : mode; }
  var theme = {
    follow: function () { mode = "system"; apply(); mq.addEventListener("change", function () { if (mode === "system") apply(); }); },
    set: function (m) { mode = m; apply(); },
    get: function () { return root.dataset.theme || "dark"; }
  };

  /* Пары вход/выход */
  var PRESETS = {
    menu:   { inn: [{ opacity: 0, transform: "translateY(-4px) scale(.96)" }, { opacity: 1, transform: "none" }], i: "--dur-hover", o: "--dur-out-menu" },
    dialog: { inn: [{ opacity: 0, transform: "translateY(8px) scale(.98)" }, { opacity: 1, transform: "none" }], out: [{ opacity: 1, transform: "none" }, { opacity: 0, transform: "translateY(4px) scale(.98)" }], i: "--dur-in", o: "--dur-out" },
    scrim:  { inn: [{ opacity: 0 }, { opacity: 1 }], i: "--dur-in", o: "--dur-out" },
    toast:  { inn: [{ opacity: 0, transform: "translateY(14px) scale(.94)" }, { opacity: 1, transform: "none" }], i: "--dur-in", o: "--dur-out" },
    sheet:  { inn: [{ transform: "translateX(calc(100% + 24px))" }, { transform: "none" }], i: "--dur-sheet", o: "--dur-out-sheet", ei: "--ease-sheet", eo: "--ease-sheet-out" },
    fade:   { inn: [{ opacity: 0 }, { opacity: 1 }], i: "--dur-hover", o: "--dur-out-menu" }
  };
  if (matchMedia("(max-width: 599px)").matches) PRESETS.sheet.inn = [{ transform: "translateY(100%)" }, { transform: "none" }];
  function preset(p) { return typeof p === "string" ? PRESETS[p] : p; }
  function show(el, p) {
    p = preset(p || "fade");
    el.hidden = false;
    if (still()) return Promise.resolve();
    return el.animate(p.inn, { duration: ms(p.i, 200), easing: css(p.ei || "--ease", "cubic-bezier(0.2, 0, 0, 1)") }).finished;
  }
  function hide(el, p) {
    p = preset(p || "fade");
    if (still() || el.hidden) { el.hidden = true; return Promise.resolve(); }
    var frames = p.out || p.inn.slice().reverse();
    var a = el.animate(frames, { duration: ms(p.o, 150), easing: css(p.eo || "--ease", "cubic-bezier(0.2, 0, 0, 1)"), fill: "forwards" });
    return a.finished.then(function () { el.hidden = true; a.cancel(); });
  }

  /* 10. Подложка закрывает, только если нажатие и отпускание — на ней */
  function guardScrim(scrim, onClose) {
    var down = false;
    scrim.addEventListener("pointerdown", function (e) { down = e.target === scrim; });
    scrim.addEventListener("pointerup", function (e) { if (down && e.target === scrim) onClose(); down = false; });
  }

  /* Диалог: Esc отменяет, Enter подтверждает */
  function dialog(scrim, opts) {
    opts = opts || {};
    var box = scrim.querySelector(".t-dlg");
    var api = {
      open: function () { show(scrim, "scrim"); if (box) show(box, "dialog"); addEventListener("keydown", onKey, true); },
      close: function () { removeEventListener("keydown", onKey, true); if (box) hide(box, "dialog"); return hide(scrim, "scrim"); }
    };
    function onKey(e) {
      if (e.key === "Escape") { e.preventDefault(); api.close(); opts.onCancel && opts.onCancel(); }
      if (e.key === "Enter" && opts.onConfirm && !(e.target && e.target.tagName === "TEXTAREA")) { e.preventDefault(); opts.onConfirm(); }
    }
    guardScrim(scrim, function () { api.close(); opts.onCancel && opts.onCancel(); });
    return api;
  }

  /* Тост: капсула внизу по центру, живёт dur-toast, отмена внутри */
  var dock, current, timer;
  function toast(text, opts) {
    opts = opts || {};
    if (!dock) { dock = document.createElement("div"); dock.className = "t-toast-dock"; document.body.appendChild(dock); }
    if (current) { var old = current; hide(old, "toast").then(function () { old.remove(); }); }
    clearTimeout(timer);
    var t = document.createElement("div");
    t.className = "t-toast"; t.setAttribute("role", "status"); t.hidden = true;
    t.innerHTML = (opts.icon ? icon(opts.icon) : "") + "<span></span>";
    t.querySelector("span").textContent = text;
    if (opts.action) {
      var b = document.createElement("button");
      b.type = "button"; b.className = "act"; b.textContent = opts.action;
      b.addEventListener("click", function () { opts.onAction && opts.onAction(); close(); });
      t.appendChild(b);
    }
    dock.appendChild(t); current = t; show(t, "toast");
    function close() { clearTimeout(timer); if (current === t) current = null; hide(t, "toast").then(function () { t.remove(); }); }
    timer = setTimeout(close, opts.life || ms("--dur-toast", 6000));
    return { close: close };
  }

  /* 12. Ожидание: индикатор только если дольше dur-wait */
  function wait(promise, onShow, onHide) {
    var shown = false;
    var t = setTimeout(function () { shown = true; onShow && onShow(); }, ms("--dur-wait", 300));
    var done = function () { clearTimeout(t); if (shown && onHide) onHide(); };
    promise.then(done, done);
    return promise;
  }
  /* Проявление списка после загрузки с шагом dur-stagger */
  function stagger(nodes) {
    if (still()) return;
    var step = ms("--dur-stagger", 40), d = ms("--dur-page", 320);
    Array.prototype.forEach.call(nodes, function (n, i) {
      n.animate([{ opacity: 0, transform: "translateY(6px)" }, { opacity: 1, transform: "none" }], { duration: d, delay: i * step, easing: css("--ease", "ease"), fill: "backwards" });
    });
  }

  /* Текст по-русски */
  var nf = new Intl.NumberFormat("ru-RU");
  var pr = new Intl.PluralRules("ru-RU");
  function num(n) { return nf.format(n); }
  function plural(n, forms) {
    var k = pr.select(n);
    var w = k === "one" ? forms[0] : k === "few" ? forms[1] : forms[2];
    return num(n) + " " + w;
  }
  var MON = ["янв", "февр", "марта", "апр", "мая", "июня", "июля", "авг", "сент", "окт", "нояб", "дек"];
  function ago(date, now) {
    var d = date instanceof Date ? date : new Date(date);
    now = now || new Date();
    var s = (now - d) / 1000;
    if (s < 60) return "только что";
    if (s < 3600) return Math.floor(s / 60) + " мин назад";
    var startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    if (d >= startToday) return Math.floor(s / 3600) + " ч назад";
    if (d >= new Date(startToday - 86400000)) return "вчера";
    var out = d.getDate() + " " + MON[d.getMonth()];
    return d.getFullYear() === now.getFullYear() ? out : out + " " + d.getFullYear();
  }

  window.Kockers = {
    version: 1,
    icon: icon, icons: Object.keys(ICONS), mountIcons: mountIcons,
    keys: keys, theme: theme,
    show: show, hide: hide, presets: PRESETS,
    guardScrim: guardScrim, dialog: dialog, toast: toast,
    wait: wait, stagger: stagger,
    num: num, plural: plural, ago: ago
  };
})();
