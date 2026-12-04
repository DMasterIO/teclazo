import "./style.css";
import { TypingEngine } from "./engine";
import { LANG_LABEL, randomText, type Lang } from "./texts";

const app = document.querySelector<HTMLDivElement>("#app")!;

let lang: Lang = (localStorage.getItem("teclazo-lang") as Lang) || (navigator.language.startsWith("en") ? "en" : "es");
let engine: TypingEngine;
let timer: number | undefined;
let lastText: string | undefined;

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
}

function render(): void {
  app.innerHTML = `
    <main class="game">
      <header>
        <h1>Teclazo</h1>
        <div class="langs">${(Object.keys(LANG_LABEL) as Lang[])
          .map((l) => `<button data-lang="${l}" class="${l === lang ? "active" : ""}">${LANG_LABEL[l]}</button>`)
          .join("")}</div>
      </header>
      <div class="hud">
        <span><b id="wpm">0</b> ppm</span>
        <span><b id="acc">100</b>% precisión</span>
        <span><b id="err">0</b> errores</span>
        <span><b id="time">0.0</b> s</span>
      </div>
      <div class="bar"><div id="progress"></div></div>
      <div id="text" class="text" tabindex="0">${[...engine.target].map((c) => `<span>${esc(c)}</span>`).join("")}</div>
      <input id="input" class="hidden-input" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" />
      <p class="hint" id="hint">Haz clic y empieza a escribir. El cronómetro arranca con la primera tecla.</p>
      <div id="result" class="result" hidden></div>
      <button id="restart" class="primary">Nuevo texto</button>
    </main>`;
  bind();
  paint();
}

function bind(): void {
  const input = document.querySelector<HTMLInputElement>("#input")!;
  const text = document.querySelector<HTMLDivElement>("#text")!;
  const focus = () => input.focus();
  text.addEventListener("click", focus);
  focus();

  let composing = false;
  const consume = () => {
    const chars = [...input.value];
    input.value = "";
    for (const ch of chars) press(ch);
  };
  input.addEventListener("compositionstart", () => (composing = true));
  input.addEventListener("compositionend", () => {
    composing = false;
    consume();
  });
  input.addEventListener("input", () => {
    if (!composing) consume();
  });

  document.querySelectorAll<HTMLButtonElement>("[data-lang]").forEach((b) =>
    b.addEventListener("click", () => {
      lang = b.dataset.lang as Lang;
      localStorage.setItem("teclazo-lang", lang);
      newGame();
    }),
  );
  document.querySelector("#restart")!.addEventListener("click", newGame);
}

function press(ch: string): void {
  const wasStarted = engine.started;
  const ok = engine.type(ch);
  if (!wasStarted) timer = window.setInterval(paint, 100);
  const s = engine.stats();
  if (!ok && !s.finished) flashError();
  paint();
  if (s.finished) finish();
}

function flashError(): void {
  const cur = document.querySelectorAll<HTMLSpanElement>("#text span")[engine.stats().position];
  cur?.classList.add("error");
  setTimeout(() => cur?.classList.remove("error"), 150);
}

function paint(): void {
  const s = engine.stats();
  const set = (id: string, v: string) => (document.getElementById(id)!.textContent = v);
  set("wpm", String(Math.round(s.wpm)));
  set("acc", String(Math.round(s.accuracy)));
  set("err", String(s.errors));
  set("time", (s.elapsedMs / 1000).toFixed(1));
  (document.getElementById("progress") as HTMLDivElement).style.width = `${(s.position / s.total) * 100}%`;
  document.querySelectorAll<HTMLSpanElement>("#text span").forEach((el, i) => {
    el.classList.toggle("done", i < s.position);
    el.classList.toggle("current", i === s.position);
  });
}

function finish(): void {
  clearInterval(timer);
  const s = engine.stats();
  const r = document.getElementById("result")!;
  r.hidden = false;
  r.innerHTML = `¡Listo! <b>${Math.round(s.wpm)}</b> ppm · <b>${Math.round(s.accuracy)}%</b> de precisión · <b>${s.errors}</b> errores · <b>${(s.elapsedMs / 1000).toFixed(1)}</b> s`;
  document.getElementById("hint")!.hidden = true;
  document.querySelector<HTMLInputElement>("#input")!.blur();
}

function newGame(): void {
  clearInterval(timer);
  lastText = randomText(lang, lastText);
  engine = new TypingEngine(lastText);
  render();
}

newGame();
