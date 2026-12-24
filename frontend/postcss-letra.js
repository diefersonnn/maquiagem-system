/**
 * Letra que acompanha o celular: troca px por rem no tamanho da fonte (font-size) do CSS final.
 * As telas continuam escritas em px (text-[15px]), mas quem aumenta a letra no navegador ou no
 * sistema vê o texto crescer. 16px = 1rem. Outras medidas (espaços, bordas, ícones) ficam em px.
 */
const PX = /(-?\d*\.?\d+)px\b/g

const toRem = value => value.replace(PX, (_, n) => `${Number((Number(n) / 16).toFixed(4))}rem`)

module.exports = () => ({
  postcssPlugin: 'letra-em-rem',
  Declaration: {
    'font-size': decl => { decl.value = toRem(decl.value) },
  },
})
module.exports.postcss = true
module.exports.toRem = toRem
