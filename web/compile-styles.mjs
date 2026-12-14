import { readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import less from 'less';

async function findModules(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const paths = await Promise.all(entries.map(entry => {
    const filename = path.join(directory, entry.name);
    return entry.isDirectory() ? findModules(filename) : [filename];
  }));
  return paths.flat().filter(filename => filename.endsWith('.module.less'));
}

async function render(filename) {
  const source = await readFile(filename, 'utf8');
  return (await less.render(source, {
    filename: path.resolve(filename),
    javascriptEnabled: true,
  })).css;
}

const globals = [await render('src/index.less')];
for (const filename of (await findModules('src')).sort()) {
  const css = (await render(filename)).replace(/^:global\s+([^{}]+)\{([^{}]*)\}/gm, (_, selector, body) => {
    // Top-level global rules belong in the global sheet for Next CSS Modules.
    globals.push(`${selector.trim()} {${body}}`);
    return '';
  });
  await writeFile(filename.replace(/\.less$/, '.css'), css);
}
await writeFile('src/styles/generated.css', globals.join('\n'));
