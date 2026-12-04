import "./style.css";
import { TypingEngine, type Stats } from "./engine";
import { AVATARS, makeCode, normalizeCode, type Player, type Progress, type StartMsg } from "./common";
import type { Room } from "./net";
import { LANG_LABEL, randomText, type Lang } from "./texts";
import { esc, hudHtml, mountTyping, paintHud, type TypingHandle } from "./typing-ui";

const app = document.querySelector<HTMLDivElement>("#app")!;

// ---------- estado ----------
const myId = sessionStorage.getItem("teclazo-id") ?? crypto.randomUUID();
sessionStorage.setItem("teclazo-id", myId);

let name = (localStorage.getItem("teclazo-name") ?? "").slice(0, 16);
let avatar = localStorage.getItem("teclazo-avatar") ?? "";
if (!AVATARS.includes(avatar)) avatar = AVATARS[Math.floor(Math.random() * AVATARS.length)];
let lang: Lang = (localStorage.getItem("teclazo-lang") as Lang) || (navigator.language.startsWith("en") ? "en" : "es");
if (lang !== "es" && lang !== "en") lang = "es";

let room: Room | null = null;
let typing: TypingHandle | null = null;
let engine: TypingEngine | null = null;
let lastText: string | undefined;
let countdownTimer: number | undefined;
let phase: "home" | "lobby" | "race" = "home";
const progress = new Map<string, Progress>();

function saveProfile(): void {
  localStorage.setItem("teclazo-name", name);
  localStorage.setItem("teclazo-avatar", avatar);
}

function langButtons(attr: string): string {
  return (Object.keys(LANG_LABEL) as Lang[])
    .map((l) => `<button ${attr}="${l}" class="${l === lang ? "active" : ""}">${LANG_LABEL[l]}</button>`)
    .join("");
}

const LINE_COLORS = ["#e8590c", "#0a8a50", "#0b5cff", "#7b3fe4", "#d62839", "#0e7490", "#a16207", "#be185d"];

function lineColor(i: number): string {
  return LINE_COLORS[((i % LINE_COLORS.length) + LINE_COLORS.length) % LINE_COLORS.length];
}

function badge(p: Player, i: number): string {
  return `<span class="bd" style="background:${lineColor(i)}" aria-hidden="true">${p.avatar}</span>`;
}

type Theme = "auto" | "light" | "dark";
const THEMES: Theme[] = ["auto", "light", "dark"];
const THEME_LABEL: Record<Theme, string> = { auto: "automático", light: "claro", dark: "oscuro" };
const THEME_ICON: Record<Theme, string> = {
  auto: '<circle cx="12" cy="12" r="8"/><path d="M12 4v16" /><path d="M12 4a8 8 0 0 1 0 16z" fill="currentColor"/>',
  light:
    '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  dark: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>',
};
let theme: Theme = (localStorage.getItem("teclazo-theme") as Theme) || "auto";
if (!THEMES.includes(theme)) theme = "auto";

function applyTheme(): void {
  if (theme === "auto") document.documentElement.removeAttribute("data-theme");
  else document.documentElement.dataset.theme = theme;
  localStorage.setItem("teclazo-theme", theme);
  document.querySelectorAll<HTMLButtonElement>("[data-theme-toggle]").forEach((b) => {
    b.innerHTML = themeIcon();
    b.title = themeTitle();
    b.setAttribute("aria-label", themeTitle());
  });
}

function themeIcon(): string {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${THEME_ICON[theme]}</svg>`;
}

function themeTitle(): string {
  return `Tema ${THEME_LABEL[theme]}. Toca para cambiar.`;
}

function themeButton(): string {
  return `<button type="button" class="theme-btn" data-theme-toggle title="${themeTitle()}" aria-label="${themeTitle()}">${themeIcon()}</button>`;
}

document.addEventListener("click", (e) => {
  if (!(e.target as HTMLElement).closest("[data-theme-toggle]")) return;
  theme = THEMES[(THEMES.indexOf(theme) + 1) % THEMES.length];
  applyTheme();
});
applyTheme();

// Isotipo "tecla veloz" (ver brand/). Se pinta siempre sobre fondo oscuro: la barra superior o un cuadro azul noche.
const MARK_PATHS = `<g transform="translate(4.2 0) skewX(-8)"><g transform="translate(14 4) scale(.8)"><rect x="6" y="10" width="52" height="50" rx="13" fill="#0b5cff"/><rect x="6" y="4" width="52" height="48" rx="13" fill="#ffffff"/><rect x="12" y="9" width="40" height="36" rx="8" fill="#e8edf6"/><rect x="22" y="17" width="20" height="6" rx="2" fill="#112240"/><rect x="29" y="17" width="6" height="20" rx="2" fill="#112240"/></g></g><g stroke="#3b76ff" stroke-width="3.6" stroke-linecap="round"><path d="M5 20H17"/><path d="M2.5 33H15"/><path d="M6 46H16"/></g>`;

function brand(): string {
  return `<span class="brand"><svg viewBox="0 0 64 64" aria-hidden="true">${MARK_PATHS}</svg><span>Teclazo</span></span>`;
}

function markTile(): string {
  return `<div class="mark-tile"><svg viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" rx="14" fill="#112240"/><g transform="translate(7 7) scale(.78)">${MARK_PATHS}</g></svg></div>`;
}

function sign(left: string, right = "", withTheme = true): string {
  return `<div class="sign"><span>${left}</span><div class="sign-actions">${right}${withTheme ? themeButton() : ""}</div></div>`;
}

function demoLines(): string {
  const rows: [string, string, number][] = [
    ["C", "#e8590c", 10],
    ["M", "#0a8a50", 8.6],
    ["D", "#0b5cff", 11.5],
    ["L", "#7b3fe4", 13],
  ];
  return rows
    .map(
      ([l, c, d]) =>
        `<div class="rl"><span class="bd" style="background:${c}">${l}</span><div class="ln" style="background:${c}"><i style="border-color:${c}"></i><i style="border-color:${c}"></i><i style="border-color:${c}"></i><div class="tr" style="background:${c};animation-duration:${d}s">${l}</div></div><span class="flag"></span></div>`,
    )
    .join("");
}

function setLang(l: Lang): void {
  lang = l;
  localStorage.setItem("teclazo-lang", l);
}

function cleanup(): void {
  typing?.destroy();
  typing = null;
  engine = null;
  clearInterval(countdownTimer);
}

function toProgress(s: Stats): Progress {
  return {
    id: myId,
    pos: s.position,
    total: s.total,
    wpm: Math.round(s.wpm * 10) / 10,
    accuracy: Math.round(s.accuracy * 10) / 10,
    errors: s.errors,
    elapsedMs: Math.round(s.elapsedMs),
    finished: s.finished,
  };
}

// ---------- inicio ----------
function showHome(error = ""): void {
  cleanup();
  room?.leave();
  room = null;
  phase = "home";
  const params = new URLSearchParams(location.search);
  const preset = normalizeCode(params.get("sala") ?? "");
  app.innerHTML = `
    ${sign(brand(), `<div class="langs">${langButtons("data-lang")}</div>`)}
    <section class="hero">
      <div class="wrap hero-in">
        <div class="hero-copy">
          ${markTile()}
          <h1>Carreras de mecanografía en tiempo real</h1>
          <p>Todos escriben el mismo texto. Gana quien llega primero a la última palabra.</p>
        </div>
        <div class="race-demo" aria-hidden="true">
          ${demoLines()}
          <div class="tx">El zorro marrón salta sobre el perro perezoso<span>El zorro marrón salta sobre el perro perezoso</span></div>
        </div>
      </div>
    </section>
    <main class="wrap home">
      <div class="who-row">
        <button id="avatar" class="bd big" title="Cambiar avatar" aria-label="Cambiar avatar">${avatar}</button>
        <div class="field"><label for="name">Tu nombre</label><input id="name" maxlength="16" placeholder="Tu nombre" value="${esc(name)}" /></div>
      </div>
      <div class="paths">
        <section class="pn">
          <h2>Crear una sala</h2>
          <p>Eres el host: eliges el idioma y das la salida cuando todos estén.</p>
          <button id="create" class="bt bo">Crear sala</button>
        </section>
        <section class="pn">
          <h2>Unirme con código</h2>
          <p>Pídele a tu host el código de 5 caracteres.</p>
          <input id="code" class="code-input" maxlength="5" placeholder="K7P2X" autocomplete="off" aria-label="Código de la sala" value="${preset}" />
          <button id="join" class="bt bw">Unirme</button>
        </section>
      </div>
      <p class="solo">¿Quieres calentar antes? <button id="solo" class="lk">Jugar solo</button></p>
      <p class="error" id="error" role="alert">${esc(error)}</p>
    </main>`;

  const nameInput = document.querySelector<HTMLInputElement>("#name")!;
  const codeInput = document.querySelector<HTMLInputElement>("#code")!;
  const errorEl = document.querySelector<HTMLParagraphElement>("#error")!;
  const syncName = () => {
    name = nameInput.value.trim().slice(0, 16);
    saveProfile();
  };
  const needName = (): boolean => {
    syncName();
    if (!name) {
      errorEl.textContent = "Escribe tu nombre primero.";
      nameInput.focus();
      return false;
    }
    return true;
  };

  document.querySelectorAll<HTMLButtonElement>("[data-lang]").forEach((b) =>
    b.addEventListener("click", () => {
      setLang(b.dataset.lang as Lang);
      syncName();
      showHome();
    }),
  );
  document.querySelector("#avatar")!.addEventListener("click", () => {
    avatar = AVATARS[(AVATARS.indexOf(avatar) + 1) % AVATARS.length];
    document.querySelector("#avatar")!.textContent = avatar;
    saveProfile();
  });
  nameInput.addEventListener("input", syncName);
  codeInput.addEventListener("input", () => (codeInput.value = normalizeCode(codeInput.value)));
  document.querySelector("#solo")!.addEventListener("click", () => {
    syncName();
    showSolo();
  });
  document.querySelector("#create")!.addEventListener("click", async () => {
    if (needName()) await enterRoom(null, errorEl);
  });
  document.querySelector("#join")!.addEventListener("click", async () => {
    if (!needName()) return;
    const code = normalizeCode(codeInput.value);
    if (code.length !== 5) {
      errorEl.textContent = "El código tiene 5 caracteres.";
      return;
    }
    await enterRoom(code, errorEl);
  });
}

// Supabase pesa ~55 KiB: se descarga solo al entrar a una sala.
const loadNet = () => import("./net");

async function enterRoom(code: string | null, errorEl: HTMLElement): Promise<void> {
  errorEl.textContent = "Conectando…";
  document.querySelectorAll<HTMLButtonElement>(".home button").forEach((b) => (b.disabled = true));
  const me = (): Player => ({ id: myId, name, avatar, joinedAt: Date.now() });
  try {
    let r: Room | null = null;
    if (code) {
      r = await (await loadNet()).Room.join(code, me());
      if (r.players.length < 2) {
        r.leave();
        throw new Error("No existe una sala con ese código.");
      }
    } else {
      // Crear: busca un código que nadie esté usando.
      for (let i = 0; i < 5 && !r; i++) {
        const candidate = await (await loadNet()).Room.join(makeCode(), me());
        if (candidate.players.length === 1) r = candidate;
        else candidate.leave();
      }
      if (!r) throw new Error("No se pudo crear la sala, intenta de nuevo.");
    }
    attachRoom(r);
  } catch (e) {
    showHome(e instanceof Error ? e.message : "Error de conexión.");
  }
}

function attachRoom(r: Room): void {
  room = r;
  r.onPlayers = () => {
    if (phase === "lobby") showLobby();
    else if (phase === "race") renderBoard();
  };
  r.onStart = (m) => startRace(m);
  r.onProgress = (p) => {
    progress.set(p.id, p);
    if (phase === "race") renderBoard();
  };
  r.onReset = () => showLobby();
  history.replaceState(null, "", `${location.pathname}?sala=${r.code}`);
  showLobby();
}

// ---------- lobby ----------
function showLobby(): void {
  if (!room) return showHome();
  cleanup();
  phase = "lobby";
  const r = room;
  const link = `${location.origin}${location.pathname}?sala=${r.code}`;
  app.innerHTML = `
    ${sign(`${brand()}<span class="room">Sala <span class="mono code">${esc(r.code)}</span></span>`, '<button id="copy">Copiar enlace</button><button id="leave">Salir</button>')}
    <main class="wrap lobby">
      <section class="lobby-players">
        <h2>Jugadores en la sala (${r.players.length})</h2>
        <ul class="players">${r.players
          .map(
            (p, i) =>
              `<li>${badge(p, i)}<span>${esc(p.name)}</span>${p.id === r.hostId ? '<em class="tag">host</em>' : ""}${p.id === myId ? '<em class="tag me">tú</em>' : ""}</li>`,
          )
          .join("")}</ul>
      </section>
      <section class="lobby-side">
        ${
          r.isHost
            ? `<h2>Idioma del texto</h2><div class="langs light">${langButtons("data-lang")}</div>
               <p>Todos reciben el mismo texto. Inicia cuando estén todos.</p>
               <button id="start" class="bt bo">Iniciar partida</button>`
            : `<h2>Esperando al host</h2><p>La partida empieza cuando el host la inicie. Todos reciben el mismo texto.</p>`
        }
      </section>
    </main>`;
  document.querySelector("#leave")!.addEventListener("click", () => {
    history.replaceState(null, "", location.pathname);
    showHome();
  });
  document.querySelector("#copy")!.addEventListener("click", async (e) => {
    const btn = e.currentTarget as HTMLButtonElement;
    try {
      await navigator.clipboard.writeText(link);
      btn.textContent = "¡Copiado!";
    } catch {
      btn.textContent = link;
    }
  });
  document.querySelectorAll<HTMLButtonElement>("[data-lang]").forEach((b) =>
    b.addEventListener("click", () => {
      setLang(b.dataset.lang as Lang);
      showLobby();
    }),
  );
  document.querySelector("#start")?.addEventListener("click", () => {
    lastText = randomText(lang, lastText);
    r.start(lastText, lang);
  });
}

// ---------- carrera multijugador ----------
function startRace(m: StartMsg): void {
  if (!room || phase === "home") return;
  cleanup();
  phase = "race";
  progress.clear();
  const r = room;
  engine = new TypingEngine(m.text);
  app.innerHTML = `
    ${sign(`${brand()}<span class="room">Sala <span class="mono code">${esc(r.code)}</span></span>`)}
    <main class="wrap game">
      ${hudHtml()}
      <div class="typing-wrap"><div id="typing"></div><div id="count" class="count"></div></div>
      <div id="board" class="board"></div>
      <div id="banner" class="result" hidden></div>
    </main>`;
  let lastPos = -1;
  let lastErr = -1;
  let lastSent = 0;
  typing = mountTyping(
    document.getElementById("typing")!,
    engine,
    {
      onUpdate: (s) => {
        paintHud(s);
        const p = toProgress(s);
        progress.set(myId, p);
        const changed = s.position !== lastPos || s.errors !== lastErr;
        const now = performance.now();
        if (s.finished || (changed && now - lastSent > 120)) {
          lastPos = s.position;
          lastErr = s.errors;
          lastSent = now;
          r.sendProgress(p);
        }
        renderBoard();
      },
      onFinish: () => renderBoard(),
    },
    false,
  );
  renderBoard();

  const count = document.getElementById("count")!;
  let n = 3;
  count.textContent = String(n);
  countdownTimer = window.setInterval(() => {
    n--;
    if (n > 0) {
      count.textContent = String(n);
      return;
    }
    clearInterval(countdownTimer);
    count.textContent = "¡YA!";
    typing?.begin();
    setTimeout(() => (count.hidden = true), 600);
  }, 1000);
}

function ranking(): { player: Player; p: Progress | undefined }[] {
  const rows = (room?.players ?? []).map((player) => ({ player, p: progress.get(player.id) }));
  return rows.sort((a, b) => {
    const af = a.p?.finished ? 0 : 1;
    const bf = b.p?.finished ? 0 : 1;
    if (af !== bf) return af - bf;
    if (af === 0) return a.p!.elapsedMs - b.p!.elapsedMs;
    return (b.p?.pos ?? 0) - (a.p?.pos ?? 0);
  });
}

function renderBoard(): void {
  const board = document.getElementById("board");
  if (!board || !room) return;
  const rows = ranking();
  const order = new Map(room.players.map((p, i) => [p.id, i]));
  board.innerHTML = rows
    .map(({ player, p }, i) => {
      const pct = p && p.total ? (p.pos / p.total) * 100 : 0;
      const done = p?.finished;
      const col = lineColor(order.get(player.id) ?? i);
      const left = 2 + pct * 0.95;
      return `<div class="row ${player.id === myId ? "me" : ""}">
        ${badge(player, order.get(player.id) ?? i)}
        <span class="who">${done ? `${i + 1}º ` : ""}${esc(player.name)}</span>
        <div class="ln" style="background:${col}"><i style="border-color:${col}"></i><i style="border-color:${col}"></i><i style="border-color:${col}"></i><div class="tr" style="left:${left}%;background:${col}">${p ? Math.round(p.wpm) : 0}</div></div>
        <span class="num">${p ? Math.round(p.wpm) : 0} ppm · ${p ? Math.round(p.accuracy) : 100}%${done ? ` · ${(p.elapsedMs / 1000).toFixed(1)} s` : ""}</span>
      </div>`;
    })
    .join("");

  const mine = progress.get(myId);
  const banner = document.getElementById("banner");
  if (banner && mine?.finished) {
    const allDone = rows.length > 0 && rows.every((x) => x.p?.finished);
    const pos = rows.findIndex((x) => x.player.id === myId) + 1;
    const table = rows
      .map(({ player, p }, i) => {
        const done = p?.finished;
        return `<tr class="${done && i === 0 ? "win" : ""}"><td>${i + 1}</td><td>${esc(player.name)}</td>
          <td class="n">${p ? Math.round(p.wpm) : "—"}</td><td class="n">${p ? Math.round(p.accuracy) + "%" : "—"}</td>
          <td class="n">${p ? p.errors : "—"}</td><td class="n">${done ? (p.elapsedMs / 1000).toFixed(1) + " s" : "—"}</td></tr>`;
      })
      .join("");
    banner.hidden = false;
    banner.innerHTML = `${sign(allDone ? "Resultados" : `Terminaste en el puesto ${pos}`, allDone ? `Quedaste en el puesto ${pos}` : "Esperando al resto…", false)}
      <div class="result-body">
        <table><thead><tr><th>#</th><th>Jugador</th><th class="n">ppm</th><th class="n">prec.</th><th class="n">errores</th><th class="n">tiempo</th></tr></thead><tbody>${table}</tbody></table>
        <div class="actions">${
          room.isHost
            ? '<button id="again" class="bt bo">Jugar otra vez</button>'
            : '<span class="muted">El host puede iniciar otra partida.</span>'
        } <button id="exit" class="bt bw">Salir de la sala</button></div>
      </div>`;
    document.getElementById("again")?.addEventListener("click", () => room?.reset());
    document.getElementById("exit")?.addEventListener("click", () => {
      history.replaceState(null, "", location.pathname);
      showHome();
    });
  }
}

// ---------- solo ----------
function showSolo(): void {
  cleanup();
  phase = "home";
  lastText = randomText(lang, lastText);
  engine = new TypingEngine(lastText);
  app.innerHTML = `
    ${sign(brand(), `<div class="langs">${langButtons("data-lang")}</div><button id="back">Inicio</button>`)}
    <main class="wrap game">
      ${hudHtml()}
      <div id="typing"></div>
      <p class="hint" id="hint">Haz clic en el texto y empieza a escribir. El cronómetro arranca con la primera tecla.</p>
      <div id="result" class="solo-result" hidden></div>
      <div class="primary-row"><button id="restart" class="bt bo">Nuevo texto</button></div>
    </main>`;
  typing = mountTyping(
    document.getElementById("typing")!,
    engine,
    {
      onUpdate: paintHud,
      onFinish: (s) => {
        const r = document.getElementById("result")!;
        r.hidden = false;
        r.innerHTML = `Terminaste: <b>${Math.round(s.wpm)}</b> ppm · <b>${Math.round(s.accuracy)}%</b> de precisión · <b>${s.errors}</b> errores · <b>${(s.elapsedMs / 1000).toFixed(1)}</b> s`;
        document.getElementById("hint")!.hidden = true;
      },
    },
    true,
  );
  document.querySelectorAll<HTMLButtonElement>("[data-lang]").forEach((b) =>
    b.addEventListener("click", () => {
      setLang(b.dataset.lang as Lang);
      showSolo();
    }),
  );
  document.querySelector("#restart")!.addEventListener("click", showSolo);
  document.querySelector("#back")!.addEventListener("click", () => showHome());
}

showHome();
