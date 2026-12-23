import { defineConfig } from 'vite';
import fs from 'fs';
import path from 'path';

const glbDir = path.resolve(__dirname, '..');

export default defineConfig({
  base: './',
  build: {
    outDir: 'dist',
    emptyOutDir: true
  },
  plugins: [
    {
      name: 'serve-parent-glbs',
      configureServer(server) {
        server.middlewares.use('/glb', (req, res, next) => {
          const fileName = decodeURIComponent((req.url || '').replace(/^\/+/, ''));
          const fullPath = path.join(glbDir, fileName);
          if (fullPath.startsWith(glbDir) && fs.existsSync(fullPath) && fs.statSync(fullPath).isFile()) {
            res.setHeader('Content-Type', 'model/gltf-binary');
            fs.createReadStream(fullPath).pipe(res);
            return;
          }
          next();
        });
      }
    }
  ]
});
