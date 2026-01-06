import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { componentTagger } from "lovable-tagger";
import { VitePWA } from "vite-plugin-pwa";
import fs from "fs";

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => ({
  server: {
    host: "::",
    port: 8080,
  },
  plugins: [
    react(),
    VitePWA({
      strategies: "injectManifest",
      srcDir: "src",
      filename: "sw.js",
      registerType: "prompt",
      includeAssets: ["favicon.ico", "apple-touch-icon.png", "masked-icon.svg"],
      manifest: {
        name: "Controle Financeiro",
        short_name: "Finanças",
        description: "Controle Financeiro Pessoal",
        theme_color: "#ffffff",
        icons: [
          {
            src: "pwa-192x192.png",
            sizes: "192x192",
            type: "image/png",
          },
          {
            src: "pwa-512x512.png",
            sizes: "512x512",
            type: "image/png",
          },
        ],
      },
      devOptions: {
        enabled: true,
        type: "module",
        // navigateFallback: "index.html", // Geralmente não necessário em dev com injectManifest se configurado corretamente, mas pode ser útil
        suppressWarnings: true,
      },
    }),
    {
      name: "generate-version-json",
      writeBundle(options) {
        if (options.dir) {
          const version = process.env.npm_package_version || "1.0.0";
          const filePath = path.resolve(options.dir, "version.json");
          fs.writeFileSync(filePath, JSON.stringify({ version }));
        }
      },
    },
    mode === "development" && componentTagger(),
  ].filter(Boolean),
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  define: {
    __APP_VERSION__: JSON.stringify(process.env.npm_package_version || "1.0.0"),
    __APP_BUILD_DATE__: JSON.stringify(new Date().toISOString()),
  },
}));
