import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';

const at = (p: string) => fileURLToPath(new URL(p, import.meta.url));

// The plugins import their packages by name; here those names point at the copies prepare.sh put in ./vendor.
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: [
      { find: /^@jfillman\/clearance-ui$/, replacement: at('./vendor/clearance-ui/src/index.ts') },
      { find: /^@jfillman\/plugin-clearance$/, replacement: at('./vendor/plugins/clearance/index.ts') },
    ],
  },
});
