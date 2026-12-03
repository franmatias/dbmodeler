import { defineConfig } from 'vitest/config'
import vue from '@vitejs/plugin-vue'
import tailwind from '@tailwindcss/vite'

export default defineConfig({
  base: '/dbmodeler/',
  plugins: [vue(), tailwind()],
  optimizeDeps: { include: ['elkjs/lib/elk.bundled.js'] },
  test: { include: ['tests/unit/**/*.test.ts'] },
})
