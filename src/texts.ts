export type Lang = "es" | "en";

export const LANG_LABEL: Record<Lang, string> = { es: "Español", en: "English" };

const TEXTS: Record<Lang, string[]> = {
  es: [
    "La práctica constante convierte lo difícil en hábito, y el hábito en velocidad. Cada tecla correcta te acerca un poco más a la meta.",
    "Nadie recuerda quién llegó segundo, pero todos recuerdan la carrera. Respira hondo, mira el texto y deja que tus dedos hagan el resto.",
    "Una buena idea escrita a tiempo vale más que mil planes perfectos que nunca salen del cuaderno. Empieza ahora y corrige después.",
    "El viento movía las hojas del viejo roble mientras el niño contaba las estrellas, seguro de que mañana el cielo seguiría allí.",
    "Las mejores historias empiezan con una sola frase. Escríbela sin miedo, porque siempre habrá tiempo de borrar, pero nunca de recuperar un buen comienzo.",
    "En la ciudad, la lluvia lavó las calles y dejó olor a tierra mojada. Los faroles se encendieron uno a uno, como si alguien contara despacio hasta diez.",
    "Aprender a tipear rápido no es cuestión de fuerza, sino de ritmo. Relaja los hombros, confía en tus manos y mira siempre hacia adelante.",
    "Quien siembra paciencia cosecha precisión. Un error no es un fracaso, es solo una tecla que te recuerda que sigues aprendiendo.",
    "Desde la cima de la montaña se veían los techos del pueblo, el río plateado y un camino largo que invitaba a seguir caminando sin prisa.",
    "El café se enfrió mientras ella terminaba la última línea. Afuera ya era de noche, pero adentro las ideas todavía brillaban como luciérnagas.",
  ],
  en: [
    "Steady practice turns the difficult into habit, and habit into speed. Every correct key brings you a little closer to the finish line.",
    "Nobody remembers who came second, but everyone remembers the race. Take a deep breath, read the text, and let your fingers do the rest.",
    "A good idea written down in time is worth more than a thousand perfect plans that never leave the notebook. Start now and fix it later.",
    "The wind moved the leaves of the old oak while the boy counted the stars, sure that tomorrow the sky would still be there.",
    "The best stories begin with a single sentence. Write it without fear, because there will always be time to delete, but never to recover a good beginning.",
    "In the city, the rain washed the streets and left the smell of wet earth. The lamps lit up one by one, as if someone were slowly counting to ten.",
    "Learning to type fast is not about strength but about rhythm. Relax your shoulders, trust your hands, and always keep looking ahead.",
    "Whoever plants patience harvests precision. A mistake is not a failure, it is just a key reminding you that you are still learning.",
    "From the top of the mountain you could see the village roofs, the silver river, and a long road inviting you to keep walking without hurry.",
    "The coffee went cold while she finished the last line. Outside it was already night, but inside the ideas still glowed like fireflies.",
  ],
};

export function randomText(lang: Lang, avoid?: string): string {
  const pool = TEXTS[lang].filter((t) => t !== avoid);
  return pool[Math.floor(Math.random() * pool.length)];
}
