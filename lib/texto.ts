/** «1 colegiado», «3 colegiados». Si el plural no termina en «s» se indica explícitamente. */
export const plural = (n: number, singular: string, pluralTxt = singular + (/[aeiouáéó]$/i.test(singular) ? "s" : "es")) =>
  `${n} ${n === 1 ? singular : pluralTxt}`
