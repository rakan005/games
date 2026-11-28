import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  // Relative paths support both GitHub Pages project URLs and custom domains.
  base: './',
  plugins: [react()],
})
