// The workbench arrives pre-bundled as app.js/app.css (see README); Vite only resolves React
// and the router from npm and writes dist/.
import { defineConfig } from 'vite';
export default defineConfig({ build: { outDir: 'dist', emptyOutDir: true, target: 'es2022' } });
