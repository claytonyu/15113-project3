/** Builds the game and the standalone flashcard import page. */
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

export default defineConfig({
  base: '/quizblade/',
  build: {
    rolldownOptions: {
      input: [
        fileURLToPath(new URL('./index.html', import.meta.url)),
        fileURLToPath(new URL('./import.html', import.meta.url)),
      ],
    },
  },
});
