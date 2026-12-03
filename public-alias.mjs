// Файлы из public/ доступны и по /x, и по /public/x; /dir/ открывает dir/index.html.
import { cpSync, existsSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const PUBLIC = 'public';

const isFile = (path) => existsSync(path) && statSync(path).isFile();

// dev: переписываем url до того, как его увидит статика Vite
const devRewrite = {
  name: 'public-alias',
  configureServer(server) {
    server.middlewares.use((req, _res, next) => {
      const url = new URL(req.url, 'http://localhost');
      let path = url.pathname.replace(/^\/public(?=\/)/, '');
      if (path.endsWith('/') && isFile(join(PUBLIC, path, 'index.html'))) path += 'index.html';
      if (path !== url.pathname && isFile(join(PUBLIC, path))) req.url = path + url.search;
      next();
    });
  },
};

export default function publicAlias() {
  return {
    name: 'public-alias',
    hooks: {
      'astro:config:setup': ({ updateConfig }) => {
        updateConfig({ vite: { plugins: [devRewrite] } });
      },
      // build: копия public/ в dist/public/ (без CNAME)
      'astro:build:done': ({ dir, logger }) => {
        cpSync(PUBLIC, join(fileURLToPath(dir), 'public'), {
          recursive: true,
          filter: (src) => !src.endsWith('CNAME'),
        });
        logger.info('public/ -> dist/public/');
      },
    },
  };
}
