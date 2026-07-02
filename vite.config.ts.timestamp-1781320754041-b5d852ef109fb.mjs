// vite.config.ts
import { defineConfig } from "file:///C:/Users/ninja/OneDrive/Desktop/pokemon%20dnd/Pokemon%20Dnd%20Manager/pokemon-dnd-app/node_modules/vite/dist/node/index.js";
import react from "file:///C:/Users/ninja/OneDrive/Desktop/pokemon%20dnd/Pokemon%20Dnd%20Manager/pokemon-dnd-app/node_modules/@vitejs/plugin-react/dist/index.js";
import tailwindcss from "file:///C:/Users/ninja/OneDrive/Desktop/pokemon%20dnd/Pokemon%20Dnd%20Manager/pokemon-dnd-app/node_modules/@tailwindcss/vite/dist/index.mjs";
var vite_config_default = defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    watch: {
      ignored: ["**/.tmp.driveupload/**", "**/.tmp.drivedownload/**"]
    }
  },
  // @ts-ignore
  test: {
    globals: true,
    environment: "jsdom",
    setupFiles: "./src/setupTests.ts",
    exclude: ["**/node_modules/**", "**/dist/**", "**/e2e/**"]
  }
});
export {
  vite_config_default as default
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsidml0ZS5jb25maWcudHMiXSwKICAic291cmNlc0NvbnRlbnQiOiBbImNvbnN0IF9fdml0ZV9pbmplY3RlZF9vcmlnaW5hbF9kaXJuYW1lID0gXCJDOlxcXFxVc2Vyc1xcXFxuaW5qYVxcXFxPbmVEcml2ZVxcXFxEZXNrdG9wXFxcXHBva2Vtb24gZG5kXFxcXFBva2Vtb24gRG5kIE1hbmFnZXJcXFxccG9rZW1vbi1kbmQtYXBwXCI7Y29uc3QgX192aXRlX2luamVjdGVkX29yaWdpbmFsX2ZpbGVuYW1lID0gXCJDOlxcXFxVc2Vyc1xcXFxuaW5qYVxcXFxPbmVEcml2ZVxcXFxEZXNrdG9wXFxcXHBva2Vtb24gZG5kXFxcXFBva2Vtb24gRG5kIE1hbmFnZXJcXFxccG9rZW1vbi1kbmQtYXBwXFxcXHZpdGUuY29uZmlnLnRzXCI7Y29uc3QgX192aXRlX2luamVjdGVkX29yaWdpbmFsX2ltcG9ydF9tZXRhX3VybCA9IFwiZmlsZTovLy9DOi9Vc2Vycy9uaW5qYS9PbmVEcml2ZS9EZXNrdG9wL3Bva2Vtb24lMjBkbmQvUG9rZW1vbiUyMERuZCUyME1hbmFnZXIvcG9rZW1vbi1kbmQtYXBwL3ZpdGUuY29uZmlnLnRzXCI7Ly8vIDxyZWZlcmVuY2UgdHlwZXM9XCJ2aXRlc3RcIiAvPlxuaW1wb3J0IHsgZGVmaW5lQ29uZmlnIH0gZnJvbSAndml0ZSdcbmltcG9ydCByZWFjdCBmcm9tICdAdml0ZWpzL3BsdWdpbi1yZWFjdCdcbmltcG9ydCB0YWlsd2luZGNzcyBmcm9tICdAdGFpbHdpbmRjc3Mvdml0ZSdcblxuLy8gaHR0cHM6Ly92aXRlLmRldi9jb25maWcvXG5leHBvcnQgZGVmYXVsdCBkZWZpbmVDb25maWcoe1xuICBwbHVnaW5zOiBbcmVhY3QoKSwgdGFpbHdpbmRjc3MoKV0sXG4gIHNlcnZlcjoge1xuICAgIHdhdGNoOiB7XG4gICAgICBpZ25vcmVkOiBbJyoqLy50bXAuZHJpdmV1cGxvYWQvKionLCAnKiovLnRtcC5kcml2ZWRvd25sb2FkLyoqJ11cbiAgICB9XG4gIH0sXG4gIC8vIEB0cy1pZ25vcmVcbiAgdGVzdDoge1xuICAgIGdsb2JhbHM6IHRydWUsXG4gICAgZW52aXJvbm1lbnQ6ICdqc2RvbScsXG4gICAgc2V0dXBGaWxlczogJy4vc3JjL3NldHVwVGVzdHMudHMnLFxuICAgIGV4Y2x1ZGU6IFsnKiovbm9kZV9tb2R1bGVzLyoqJywgJyoqL2Rpc3QvKionLCAnKiovZTJlLyoqJ11cbiAgfVxufSBhcyBhbnkpXG4iXSwKICAibWFwcGluZ3MiOiAiO0FBQ0EsU0FBUyxvQkFBb0I7QUFDN0IsT0FBTyxXQUFXO0FBQ2xCLE9BQU8saUJBQWlCO0FBR3hCLElBQU8sc0JBQVEsYUFBYTtBQUFBLEVBQzFCLFNBQVMsQ0FBQyxNQUFNLEdBQUcsWUFBWSxDQUFDO0FBQUEsRUFDaEMsUUFBUTtBQUFBLElBQ04sT0FBTztBQUFBLE1BQ0wsU0FBUyxDQUFDLDBCQUEwQiwwQkFBMEI7QUFBQSxJQUNoRTtBQUFBLEVBQ0Y7QUFBQTtBQUFBLEVBRUEsTUFBTTtBQUFBLElBQ0osU0FBUztBQUFBLElBQ1QsYUFBYTtBQUFBLElBQ2IsWUFBWTtBQUFBLElBQ1osU0FBUyxDQUFDLHNCQUFzQixjQUFjLFdBQVc7QUFBQSxFQUMzRDtBQUNGLENBQVE7IiwKICAibmFtZXMiOiBbXQp9Cg==
