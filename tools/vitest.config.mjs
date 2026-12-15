import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    include: ['*.test.mjs'],
    environment: 'node',
    // Os arquivos usam o mesmo emulador: um de cada vez
    fileParallelism: false,
    testTimeout: 20_000,
    hookTimeout: 30_000,
  },
})
