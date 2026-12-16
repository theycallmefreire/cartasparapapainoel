import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// No seu computador: o site roda em http://localhost:5173 e as chamadas
// para /api vão para o Worker rodando com `npm run dev` na pasta worker/.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: { '/api': 'http://localhost:8787' },
  },
})
