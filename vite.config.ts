import { defineConfig } from "vite";
export default defineConfig({
  base: "./",
  plugins: [
    {
      name: "keep-project-entry-independent",
      transformIndexHtml: {
        order: "post",
        handler(html, context) {
          if (!context.bundle || context.path !== "/index.html") return html;
          // The critical project link must paint even when the 3D application's CSS stalls.
          return html.replace(/<link\b[^>]*rel="stylesheet"[^>]*>/g, (link) =>
            link.replace(
              'rel="stylesheet"',
              'rel="stylesheet" media="print" onload="this.media=\'all\'"',
            ),
          );
        },
      },
    },
  ],
  server: { port: 5173, strictPort: true },
  build: {
    chunkSizeWarningLimit: 650,
    rollupOptions: {
      input: {
        main: "index.html",
        projects: "projects/index.html",
        oldWorld: "old-world/index.html",
      },
      output: {
        manualChunks: (id: string) => {
          const normalized = id.replace(/\\/g, "/");
          if (
            normalized.includes("/node_modules/three/") &&
            !normalized.includes("GLTFLoader") &&
            !normalized.includes("meshopt_decoder")
          ) {
            return "three";
          }
          return undefined;
        },
      },
    },
  },
});
