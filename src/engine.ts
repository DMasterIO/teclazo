export interface Stats {
  /** Caracteres correctos escritos (posición actual). */
  position: number;
  total: number;
  /** Pulsaciones incorrectas. */
  errors: number;
  /** Pulsaciones totales (correctas + incorrectas). */
  keystrokes: number;
  /** Precisión 0-100. */
  accuracy: number;
  /** Palabras por minuto (5 caracteres = 1 palabra). */
  wpm: number;
  elapsedMs: number;
  finished: boolean;
}

/**
 * Motor de tipeo: solo avanza cuando la tecla es correcta;
 * las incorrectas se cuentan como error. Sin dependencias del DOM.
 */
export class TypingEngine {
  private pos = 0;
  private errors = 0;
  private keystrokes = 0;
  private startedAt: number | null = null;
  private endedAt: number | null = null;

  constructor(
    readonly target: string,
    private now: () => number = () => performance.now(),
  ) {}

  /** Procesa un carácter. Devuelve true si fue correcto. */
  type(char: string): boolean {
    if (this.endedAt !== null) return false;
    if (this.startedAt === null) this.startedAt = this.now();
    this.keystrokes++;
    if (char === this.target[this.pos]) {
      this.pos++;
      if (this.pos >= this.target.length) this.endedAt = this.now();
      return true;
    }
    this.errors++;
    return false;
  }

  /** Arranca el cronómetro sin esperar la primera tecla (cuenta regresiva). */
  start(): void {
    if (this.startedAt === null) this.startedAt = this.now();
  }

  get started(): boolean {
    return this.startedAt !== null;
  }

  stats(): Stats {
    const end = this.endedAt ?? this.now();
    const elapsedMs = this.startedAt === null ? 0 : end - this.startedAt;
    const minutes = elapsedMs / 60000;
    return {
      position: this.pos,
      total: this.target.length,
      errors: this.errors,
      keystrokes: this.keystrokes,
      accuracy: this.keystrokes === 0 ? 100 : ((this.keystrokes - this.errors) / this.keystrokes) * 100,
      wpm: minutes > 0 ? this.pos / 5 / minutes : 0,
      elapsedMs,
      finished: this.endedAt !== null,
    };
  }
}
