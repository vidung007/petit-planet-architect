import { defineConfig } from 'vite';
import tailwindcss from '@tailwindcss/vite';
import { petitPlanetAiPlugin } from './server/aiMiddleware';
import { petitPlanetCompanionPlugin } from './server/companionMiddleware';

export default defineConfig({
  plugins: [tailwindcss(), petitPlanetAiPlugin(), petitPlanetCompanionPlugin()],
  server: {
    port: 5173,
    host: true,
  },
});
