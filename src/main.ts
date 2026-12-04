import "./style.css";
import { TypingEngine, type Stats } from "./engine";
import { Room, AVATARS, makeCode, normalizeCode, type Player, type Progress, type StartMsg } from "./net";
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
    <main class="game">
      <header><h1>Teclazo</h1><div class="langs">${langButtons("data-lang")}</div></header>
      <section class="card profile">
        <button id="avatar" class="avatar" title="Cambiar avatar">${avatar}</button>
        <input id="name" maxlength="16" placeholder="Tu nombre" value="${esc(name)}" />
      </section>
      <section class="card actions">
        <button id="solo" class="primary">Jugar solo</button>
        <button id="create">Crear sala</button>
        <div class="join">
          <input id="code" maxlength="5" placeholder="CÓDIGO" value="${preset}" />
          <button id="join">Unirse</button>
        </div>
      </section>
      <p class="error" id="error">${esc(error)}</p>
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

async function enterRoom(code: string | null, errorEl: HTMLElement): Promise<void> {
  errorEl.textContent = "Conectando…";
  document.querySelectorAll<HTMLButtonElement>(".actions button").forEach((b) => (b.disabled = true));
  const me = (): Player => ({ id: myId, name, avatar, joinedAt: Date.now() });
  try {
    let r: Room | null = null;
    if (code) {
      r = await Room.join(code, me());
      if (r.players.length < 2) {
        r.leave();
        throw new Error("No existe una sala con ese código.");
      }
    } else {
      // Crear: busca un código que nadie esté usando.
      for (let i = 0; i < 5 && !r; i++) {
        const candidate = await Room.join(makeCode(), me());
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
    <main class="game">
      <header><h1>Teclazo</h1><button id="leave">Salir</button></header>
      <section class="card lobby">
        <p class="muted">Código de sala</p>
        <div class="code">${esc(r.code)}</div>
        <button id="copy">Copiar enlace</button>
      </section>
      <section class="card">
        <h2>Jugadores (${r.players.length})</h2>
        <ul class="players">${r.players
          .map(
            (p) =>
              `<li>${p.avatar} <span>${esc(p.name)}</span>${p.id === r.hostId ? ' <em class="tag">host</em>' : ""}${p.id === myId ? ' <em class="tag me">tú</em>' : ""}</li>`,
          )
          .join("")}</ul>
      </section>
      ${
        r.isHost
          ? `<section class="card actions"><div class="langs">${langButtons("data-lang")}</div>
             <button id="start" class="primary">Iniciar partida</button></section>`
          : `<p class="muted">Esperando a que el host inicie la partida…</p>`
      }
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
    <main class="game">
      <header><h1>Teclazo</h1></header>
      ${hudHtml()}
      <div id="board" class="board"></div>
      <div class="typing-wrap"><div id="typing"></div><div id="count" class="count"></div></div>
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
  const medals = ["🥇", "🥈", "🥉"];
  board.innerHTML = rows
    .map(({ player, p }, i) => {
      const pct = p && p.total ? (p.pos / p.total) * 100 : 0;
      const done = p?.finished;
      return `<div class="row ${player.id === myId ? "me" : ""}">
        <span class="who">${done ? (medals[i] ?? `${i + 1}.`) : player.avatar} ${esc(player.name)}</span>
        <div class="bar"><div style="width:${pct}%"></div></div>
        <span class="num">${p ? Math.round(p.wpm) : 0} ppm · ${p ? Math.round(p.accuracy) : 100}%${done ? ` · ${(p.elapsedMs / 1000).toFixed(1)} s` : ""}</span>
      </div>`;
    })
    .join("");

  const mine = progress.get(myId);
  const banner = document.getElementById("banner");
  if (banner && mine?.finished) {
    const allDone = rows.length > 0 && rows.every((x) => x.p?.finished);
    const pos = rows.findIndex((x) => x.player.id === myId) + 1;
    banner.hidden = false;
    banner.innerHTML = `${allDone ? "Resultados finales" : "¡Terminaste!"} Quedaste <b>#${pos}</b> · <b>${Math.round(mine.wpm)}</b> ppm · <b>${Math.round(mine.accuracy)}%</b> de precisión · <b>${mine.errors}</b> errores${
      allDone ? "" : " · esperando al resto…"
    }<div class="actions">${
      room.isHost ? '<button id="again" class="primary">Volver a la sala</button>' : "<span class=\"muted\">El host puede iniciar otra partida.</span>"
    } <button id="exit">Salir</button></div>`;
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
    <main class="game">
      <header><h1>Teclazo</h1><div class="langs">${langButtons("data-lang")} <button id="back">Inicio</button></div></header>
      ${hudHtml()}
      <div id="typing"></div>
      <p class="hint" id="hint">Haz clic en el texto y empieza a escribir. El cronómetro arranca con la primera tecla.</p>
      <div id="result" class="result" hidden></div>
      <button id="restart" class="primary">Nuevo texto</button>
    </main>`;
  typing = mountTyping(
    document.getElementById("typing")!,
    engine,
    {
      onUpdate: paintHud,
      onFinish: (s) => {
        const r = document.getElementById("result")!;
        r.hidden = false;
        r.innerHTML = `¡Listo! <b>${Math.round(s.wpm)}</b> ppm · <b>${Math.round(s.accuracy)}%</b> de precisión · <b>${s.errors}</b> errores · <b>${(s.elapsedMs / 1000).toFixed(1)}</b> s`;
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
