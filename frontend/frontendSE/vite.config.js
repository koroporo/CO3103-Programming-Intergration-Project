import { defineConfig } from 'vite'
import react, { reactCompilerPreset } from '@vitejs/plugin-react'
import babel from '@rolldown/plugin-babel'
import { fileViewerRenderers } from '@file-viewer/vite-plugin'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    fileViewerRenderers({ copyAssets: true }),
    react(),
    babel({ presets: [reactCompilerPreset()] })
  ],
})
