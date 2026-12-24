module.exports = {
  plugins: {
    tailwindcss: {},
    // Depois do Tailwind, para pegar também as classes text-[15px]. Caminho completo: o Next só aceita o nome do plugin
    [require.resolve('./postcss-letra.js')]: {},
    autoprefixer: {},
  },
}
