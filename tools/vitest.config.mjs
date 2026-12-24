import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  resolve: {
    // Os arquivos do app (../frontend) que importam o Firebase usam o desta pasta: o CI não instala o do app
    alias: [{ find: /^firebase\/firestore$/, replacement: fileURLToPath(import.meta.resolve('firebase/firestore')) }],
  },
  test: {
    include: ['*.test.mjs'],
    environment: 'node',
    // Os arquivos usam o mesmo emulador: um de cada vez
    fileParallelism: false,
    testTimeout: 20_000,
    hookTimeout: 30_000,
  },
})
