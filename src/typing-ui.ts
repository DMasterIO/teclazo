import type { Stats, TypingEngine } from "./engine";

export function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

export function hudHtml(): string {
  return `
    <div class="hud">
      <div><b id="wpm">0</b><span>palabras por minuto</span></div>
      <div><b><span id="acc">100</span>%</b><span>precisión</span></div>
      <div><b id="err">0</b><span>errores</span></div>
      <div><b><span id="time">0.0</span> s</b><span>tiempo</span></div>
    </div>
    <div class="bar"><div id="progress"></div></div>`;
}

export function paintHud(s: Stats): void {
  const set = (id: string, v: string) => {
    const el = document.getElementById(id);
    if (el) el.textContent = v;
  };
  set("wpm", String(Math.round(s.wpm)));
  set("acc", String(Math.round(s.accuracy)));
  set("err", String(s.errors));
  set("time", (s.elapsedMs / 1000).toFixed(1));
  const bar = document.getElementById("progress");
  if (bar) bar.style.width = `${(s.position / s.total) * 100}%`;
}

export interface TypingHandle {
  /** Habilita el teclado y arranca el cronómetro (fin de la cuenta regresiva). */
  begin(): void;
  focus(): void;
  destroy(): void;
}

interface Callbacks {
  onUpdate: (s: Stats) => void;
  onFinish: (s: Stats) => void;
}

/**
 * Pinta el texto en `root` y conecta el teclado (input oculto, compatible con
 * móviles y teclas muertas/tildes). Con `startEnabled=false` ignora el teclado
 * hasta llamar a `begin()`.
 */
export function mountTyping(
  root: HTMLElement,
  engine: TypingEngine,
  cb: Callbacks,
  startEnabled: boolean,
): TypingHandle {
  root.innerHTML = `
    <div class="text" tabindex="0">${[...engine.target].map((c) => `<span>${esc(c)}</span>`).join("")}</div>
    <input class="hidden-input" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" />`;
  const text = root.querySelector<HTMLDivElement>(".text")!;
  const input = root.querySelector<HTMLInputElement>(".hidden-input")!;
  const spans = [...text.querySelectorAll<HTMLSpanElement>("span")];

  let enabled = startEnabled;
  let composing = false;
  let ticker: number | undefined;
  let destroyed = false;

  const paintText = (pos: number) => {
    spans.forEach((el, i) => {
      el.classList.toggle("done", i < pos);
      el.classList.toggle("current", i === pos);
    });
  };

  const update = () => {
    const s = engine.stats();
    paintText(s.position);
    cb.onUpdate(s);
    return s;
  };

  const ensureTicker = () => {
    if (ticker === undefined) ticker = window.setInterval(update, 100);
  };

  const press = (ch: string) => {
    if (!enabled || destroyed) return;
    const ok = engine.type(ch);
    ensureTicker();
    const s = update();
    if (!ok && !s.finished) {
      const cur = spans[s.position];
      cur?.classList.add("error");
      setTimeout(() => cur?.classList.remove("error"), 150);
    }
    if (s.finished) {
      clearInterval(ticker);
      enabled = false;
      input.blur();
      cb.onFinish(s);
    }
  };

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
  text.addEventListener("click", () => input.focus());

  paintText(0);
  cb.onUpdate(engine.stats());
  if (startEnabled) input.focus();

  return {
    begin() {
      enabled = true;
      engine.start();
      ensureTicker();
      input.focus();
      update();
    },
    focus: () => input.focus(),
    destroy() {
      destroyed = true;
      clearInterval(ticker);
    },
  };
}
