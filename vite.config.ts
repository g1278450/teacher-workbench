import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';

// 打包成單一 HTML，老師點兩下就能開
export default defineConfig({
  plugins: [react(), viteSingleFile()],
  build: { outDir: 'dist' },
});
