/** Менше руху: налаштування «Mniej animacji» або системне prefers-reduced-motion. Для рухів, які малює код, а не CSS (там — motion.css). */
export const lessMotion = (setting: boolean): boolean =>
  setting || (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches);
