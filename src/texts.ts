export type Lang = "es" | "en";

export const LANG_LABEL: Record<Lang, string> = { es: "Español", en: "English" };

const TEXTS: Record<Lang, string[]> = {
  es: [
    "La práctica constante convierte lo difícil en hábito, y el hábito en velocidad. Cada tecla correcta te acerca un poco más a la meta.",
    "Nadie recuerda quién llegó segundo, pero todos recuerdan la carrera. Respira hondo, mira el texto y deja que tus dedos hagan el resto.",
    "Una buena idea escrita a tiempo vale más que mil planes perfectos que nunca salen del cuaderno. Empieza ahora y corrige después.",
    "El viento movía las hojas del viejo roble mientras el niño contaba las estrellas, seguro de que mañana el cielo seguiría allí.",
  ],
  en: [
    "Steady practice turns the difficult into habit, and habit into speed. Every correct key brings you a little closer to the finish line.",
    "Nobody remembers who came second, but everyone remembers the race. Take a deep breath, read the text, and let your fingers do the rest.",
    "A good idea written down in time is worth more than a thousand perfect plans that never leave the notebook. Start now and fix it later.",
    "The wind moved the leaves of the old oak while the boy counted the stars, sure that tomorrow the sky would still be there.",
  ],
};

export function randomText(lang: Lang, avoid?: string): string {
  const pool = TEXTS[lang].filter((t) => t !== avoid);
  return pool[Math.floor(Math.random() * pool.length)];
}
