import { listCategoryFiles } from './src/components/categoryFiles';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig, Plugin} from 'vite';
import { sentenceCaseLabels } from './vite.sentence-case';
import { terminalMap } from './vite.terminal-map';

// LINT.IfChange(aistudio_media_plugin)
function aistudioMediaPlugin(): Plugin {
  return {
    name: 'vite-plugin-aistudio-media',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (req.url && req.url.startsWith('/assets/aistudio/')) {
          const rawPath = req.url.split('?')[0].split('#')[0];
          try {
            const decodedPath = decodeURIComponent(rawPath);
            const relativePath = decodedPath.replace(/^\//, '');
            const aistudioDir = path.resolve(
              __dirname,
              'public',
              'assets',
              'aistudio',
            );
            const filePath = path.resolve(__dirname, 'public', relativePath);
            if (
              filePath.startsWith(aistudioDir + path.sep) &&
              fs.existsSync(filePath) &&
              fs.statSync(filePath).isFile()
            ) {
              const ext = path.extname(filePath).toLowerCase();
              const mimeMap: Record<string, string> = {
                '.jpg': 'image/jpeg',
                '.jpeg': 'image/jpeg',
                '.png': 'image/png',
                '.gif': 'image/gif',
                '.webp': 'image/webp',
                '.svg': 'image/svg+xml',
                '.bmp': 'image/bmp',
                '.ico': 'image/x-icon',
                '.mp4': 'video/mp4',
                '.webm': 'video/webm',
                '.ogv': 'video/ogg',
                '.mp3': 'audio/mpeg',
                '.wav': 'audio/wav',
                '.ogg': 'audio/ogg',
                '.pdf': 'application/pdf',
              };
              res.setHeader(
                'Content-Type',
                mimeMap[ext] || 'application/octet-stream',
              );
              res.setHeader('Cache-Control', 'no-cache');
              fs.createReadStream(filePath).pipe(res);
              return;
            }
          } catch {
            // Fall through if URI decoding or file access fails
          }
        }
        next();
      });
    },
  };
}
// LINT.ThenChange(//depot/google3/java/com/google/alkali/boq/makersuite/applet_dev_service/templates/initializers/react_theme/vite.config.ts:aistudio_media_plugin)

// Unique id per build: baked into the app and written to /version.json, so open tabs can detect a
// newer deployment and offer a one-click reload.
const BUILD_ID = process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 12) || `local-${Date.now()}`;
function versionFilePlugin(): Plugin {
  return {
    name: 'ppfx-version-file',
    apply: 'build',
    transformIndexHtml(_html, ctx) {
      if (!ctx.bundle) return;
      const bundle=ctx.bundle;
      const routeFiles = (name:string) => {
        const files=new Set<string>();
        function visit(file:string) {
          const item=bundle[file];
          if (!item || item.type!=='chunk' || item.isEntry || item.name==='react-runtime' || files.has('/'+file)) return;
          files.add('/'+file);
          item.imports.forEach(visit);
        }
        for(const item of Object.values(bundle)) if(item.type==='chunk' && item.name===name) visit(item.fileName);
        return [...files];
      };
      // Start the likely first screen alongside the main bundle, without executing
      // feature code or requesting any private data before authentication.
      const routes = JSON.stringify([routeFiles('FirstOpenLoginScreen'),routeFiles('MainDashboard')]);
      return [{tag:'script', injectTo:'head', children:`try{
        if(!navigator.connection?.saveData && !location.search.includes('chart=')){
          const dashboard=!!localStorage.getItem('primepipfx_session_token')||localStorage.getItem('primepipfx_demo_mode')==='true';
          for(const href of ${routes}[Number(dashboard)]){
            const link=document.createElement('link');
            link.rel='modulepreload';link.crossOrigin='anonymous';link.fetchPriority='low';link.href=href;document.head.append(link);
          }
        }
      }catch{}`}];
    },
    generateBundle(_options, bundle) {
      const shell = new Set<string>();
      const visit = (name: string) => {
        if (shell.has(name)) return;
        const chunk = bundle[name];
        if (chunk?.type !== 'chunk') return;
        shell.add(name);
        for (const asset of (chunk as typeof chunk & { viteMetadata?: { importedCss: Set<string> } }).viteMetadata?.importedCss || []) shell.add(asset);
        chunk.imports.forEach(visit);
      };
      for (const chunk of Object.values(bundle)) if (chunk.type === 'chunk' && (chunk.isEntry || chunk.name === 'MainDashboard' || chunk.name === 'FirstOpenLoginScreen')) visit(chunk.fileName);
      const cssOf = (c: any) => c.viteMetadata?.importedCss ?? [];
      this.emitFile({ type: 'asset', fileName: `assets/categories-${BUILD_ID}.json`, source: JSON.stringify(listCategoryFiles(bundle as any, cssOf)) });
      this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ build: BUILD_ID, at: new Date().toISOString(), shell: [...shell].map(name => '/' + name) }) });
    },
  };
}

export default defineConfig(() => {
  return {
    // Stable runtime stays in the immutable browser cache across terminal updates.
    build:{rollupOptions:{output:{manualChunks(id){
      if (/\/node_modules\/(react|react-dom|scheduler)\//.test(id)) return 'react-runtime';
    }}}},
    define: { __PPFX_BUILD__: JSON.stringify(BUILD_ID) },
    plugins: [
      sentenceCaseLabels(),
      terminalMap(__dirname),
      react(),
      tailwindcss(),
      aistudioMediaPlugin(),
      versionFilePlugin(),
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      host: '0.0.0.0',
      port: 3000,
      allowedHosts: true as const,
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modifyâfile watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
