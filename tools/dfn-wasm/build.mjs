// Сеть для «Приглушить оригинал»: официальный libDF (github.com/Rikorose/DeepFilterNet, MIT / Apache-2.0) в WebAssembly.
// node tools/dfn-wasm/build.mjs пустая_рабочая_папка
// Нужны: git, cargo с целью wasm32-unknown-unknown (rustup target add wasm32-unknown-unknown) и
// wasm-bindgen 0.2.92 в PATH (cargo install wasm-bindgen-cli --version 0.2.92).
// Пишет: models/dfn3.wasm.gz, models/DeepFilterNet3_onnx.tar.gz и их размеры и SHA-256 (вписать в VOICE в tools/rikilib.py)
// и пустая_рабочая_папка/voice-glue.js: обвязку держит репозиторий плеера, при смене COMMIT перенести туда.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { gzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..'), COMMIT = '7b14b895fe7fc42cab72b4a4c1e49c982bd6404b';
const work = resolve(process.argv[2]), src = join(work, 'DeepFilterNet');
const run = (cmd, args, opt = {}) => execFileSync(cmd, args, { stdio: 'inherit', ...opt });

mkdirSync(src, { recursive: true });
run('git', ['init', '-q'], { cwd: src });
run('git', ['fetch', '-q', '--depth', '1', 'https://github.com/Rikorose/DeepFilterNet', COMMIT], { cwd: src });
run('git', ['checkout', '-q', 'FETCH_HEAD'], { cwd: src });
// пороги как у программы deep-filter: у wasm.rs свои, и звук расходится с ней
const rs = join(src, 'libDF/src/wasm.rs'), old = 'RuntimeParams::default_with_ch(channels).with_atten_lim(atten_lim);';
const text = readFileSync(rs, 'utf8');
if (!text.includes(old)) throw new Error('wasm.rs изменился, правку надо проверить');
writeFileSync(rs, text.replace(old, old.slice(0, -1) + '.with_thresholds(-15., 35., 35.);'));

run('cargo', ['build', '--profile', 'release-lto', '-p', 'deep_filter', '--no-default-features', '--features', 'wasm', '--target', 'wasm32-unknown-unknown', '--target-dir', join(work, 'target')],
  { cwd: src, env: { ...process.env, RUSTFLAGS: '-C target-feature=+simd128' } });
const out = join(work, 'bind');
run('wasm-bindgen', ['--target', 'no-modules', '--no-typescript', '--out-dir', out, '--out-name', 'df', '--remove-name-section', '--remove-producers-section',
  join(work, 'target/wasm32-unknown-unknown/release-lto/df.wasm')]);

const glue = readFileSync(join(out, 'df.js'), 'utf8').replace(/\/\*\*[\s\S]*?\*\/\n/g, '').replace(/\n{2,}/g, '\n');
writeFileSync(join(work, 'voice-glue.js'),
  '//! обвязка libDF (DeepFilterNet, MIT / Apache-2.0) от wasm-bindgen; создана tools/dfn-wasm/build.mjs, руками не править\n'
  + '// уходит в Worker текстом функции: await df(байты wasm), потом df.df_create(модель, 100) и df.df_process_frame\nfunction voiceGlue() {\n' + glue + 'return wasm_bindgen;\n}\n');

mkdirSync(join(ROOT, 'models'), { recursive: true });
writeFileSync(join(ROOT, 'models/dfn3.wasm.gz'), gzipSync(readFileSync(join(out, 'df_bg.wasm')), { level: 9 }));
copyFileSync(join(src, 'models/DeepFilterNet3_onnx.tar.gz'), join(ROOT, 'models/DeepFilterNet3_onnx.tar.gz'));
for (const name of ['dfn3.wasm.gz', 'DeepFilterNet3_onnx.tar.gz']) {
  const data = readFileSync(join(ROOT, 'models', name));
  console.log(name, data.length, createHash('sha256').update(data).digest('hex'));
}
