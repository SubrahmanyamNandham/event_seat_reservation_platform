import { defineConfig } from "vite"
import react from "@vitejs/plugin-react"
import tailwindcss from "@tailwindcss/postcss"
import path from "path"

export default defineConfig({
  plugins: [react()],
  base: "./",
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "./src"),
      "@/lib": path.resolve(import.meta.dirname, "./src/lib"),
      "@/features": path.resolve(import.meta.dirname, "./src/features"),
      "@/components": path.resolve(import.meta.dirname, "./src/components"),
      "@/schemas": path.resolve(import.meta.dirname, "./src/schemas"),
      "@/types": path.resolve(import.meta.dirname, "./src/types"),
      "@/hooks": path.resolve(import.meta.dirname, "./src/hooks"),
    },
  },
  css: {
    postcss: {
      plugins: [tailwindcss()],
    },
  },
})
