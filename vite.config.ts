import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    proxy: {
      "/api": "http://localhost:3005",
      "/reports": "http://localhost:3005",
      "/review-analysis-reports": "http://localhost:3005",
      "/category-reports": "http://localhost:3005",
      "/keyword-reports": "http://localhost:3005",
      "/product-research-reports": "http://localhost:3005",
    },
  },
});
