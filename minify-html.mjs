import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { minify } from 'html-minifier-terser';

// демо в public/ не трогаем
const SKIP = ['earth', 'news-intro'];

const OPTIONS = {
  collapseWhitespace: true,
  conservativeCollapse: true,
  removeComments: true,
  removeRedundantAttributes: true,
  removeScriptTypeAttributes: false,
  removeStyleLinkTypeAttributes: true,
  removeEmptyAttributes: true,
  minifyCSS: true,
  minifyJS: false,
  keepClosingSlash: true,
  decodeEntities: false,
};

async function* walk(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) yield* walk(path);
    else if (entry.name.endsWith('.html')) yield path;
  }
}

export default function minifyHtml() {
  return {
    name: 'minify-html',
    hooks: {
      'astro:build:done': async ({ dir, logger }) => {
        const root = fileURLToPath(dir);
        let files = 0;
        let before = 0;
        let after = 0;
        for await (const file of walk(root)) {
          const top = relative(root, file).split(sep)[0];
          if (SKIP.includes(top)) continue;
          const src = await readFile(file, 'utf8');
          const out = await minify(src, OPTIONS);
          await writeFile(file, out);
          files++;
          before += src.length;
          after += out.length;
        }
        logger.info(`${files} html files: ${(before / 1024).toFixed(1)} kB → ${(after / 1024).toFixed(1)} kB`);
      },
    },
  };
}
