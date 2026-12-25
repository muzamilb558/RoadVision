import path from "node:path";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          react: ["react", "react-dom", "react-router-dom"],
          motion: ["framer-motion"],
          charts: ["recharts"],
          map: ["leaflet"],
          icons: ["@hugeicons/react", "@hugeicons/core-free-icons"],
        },
      },
    },
  },
  server: {
    port: 5173,
    strictPort: true,
    host: "localhost",
  },
});
