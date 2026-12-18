import fs from "node:fs";
import path from "path";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";
import { inspectAttr } from "plugin-inspect-react-code";

const ALLOWED_AISTUDIO_ASSETS = new Set(["coffeebackground_29773a2d.jpeg"]);

/**
 * Copies public/ into dist/ while skipping unreferenced multi-MB attachment
 * uploads under public/assets/aistudio/ so Cloud Run's in-memory tmpfs stays
 * well below the container RAM limit.
 */
function copyPublicTrimmed(): Plugin {
  return {
    name: "copy-public-trimmed",
    apply: "build",
    closeBundle() {
      const srcDir = path.resolve(__dirname, "public");
      const outDir = path.resolve(__dirname, "dist");
      if (!fs.existsSync(srcDir)) return;
      fs.mkdirSync(outDir, { recursive: true });
      const copyRecursive = (from: string, to: string, relBase: string) => {
        for (const entry of fs.readdirSync(from, { withFileTypes: true })) {
          const rel = relBase ? `${relBase}/${entry.name}` : entry.name;
          if (relBase === "assets/aistudio" && !ALLOWED_AISTUDIO_ASSETS.has(entry.name)) {
            continue;
          }
          if (rel.startsWith("guides") || rel.startsWith("campaign") || rel.startsWith("assets/aistudio")) {
            continue;
          }
          const srcPath = path.join(from, entry.name);
          const dstPath = path.join(to, entry.name);
          if (entry.isDirectory()) {
            fs.mkdirSync(dstPath, { recursive: true });
            copyRecursive(srcPath, dstPath, rel);
          } else {
            fs.copyFileSync(srcPath, dstPath);
          }
        }
      };
      copyRecursive(srcDir, outDir, "");
    },
  };
}

const MAPS_JSX_COMPONENTS = new Set([
  "APIProvider",
  "GoogleMap",
  "Map",
  "Map3D",
  "AdvancedMarker",
  "Marker",
  "Marker3D",
  "Pin",
  "InfoWindow",
]);

function shouldInspectJsx(node: unknown): boolean {
  const n = node as {
    type?: string;
    openingElement?: { name?: { type?: string; name?: string } };
  } | null;
  if (n?.type !== "JSXElement") return true;
  const el = n.openingElement?.name;
  if (el?.type === "JSXIdentifier" && el.name && MAPS_JSX_COMPONENTS.has(el.name)) {
    return false;
  }
  return true;
}

// https://vite.dev/config/
export default defineConfig(({ command }) => ({
  // absolute: deep links (/app/learn, /scan/<lot> from a QR code) must load /assets, not /app/assets
  base: "/",
  plugins: [
    ...(command === "serve" ? [inspectAttr({ predicate: shouldInspectJsx }), react()] : [react(), copyPublicTrimmed()]),
  ],
  server: {
    port: 3000,
  },
  optimizeDeps: {
    exclude: ["@mlc-ai/web-llm"],
  },
  // module workers (the map renderer, the offline assistant) are bundled as ES modules
  worker: { format: "es" },
  build: {
    cssMinify: "esbuild",
    copyPublicDir: false,
    reportCompressedSize: false,
    sourcemap: false,
    chunkSizeWarningLimit: 1600,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes("node_modules")) return;
          if (id.includes("node_modules/firebase") || id.includes("node_modules/@firebase")) return "vendor-firebase";
          if (id.includes("node_modules/@supabase")) return "vendor-supabase";
          if (id.includes("node_modules/recharts") || id.includes("node_modules/d3-")) return "vendor-charts";
          if (id.includes("node_modules/framer-motion") || id.includes("node_modules/gsap") || id.includes("node_modules/lenis")) return "vendor-motion";
          if (id.includes("node_modules/lucide-react")) return "vendor-icons";
          if (id.includes("node_modules/@radix-ui")) return "vendor-radix";
          if (id.includes("node_modules/react-dom") || id.includes("node_modules/react/") || id.includes("node_modules/react-router")) return "vendor-react";
        },
      },
    },
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
}));
