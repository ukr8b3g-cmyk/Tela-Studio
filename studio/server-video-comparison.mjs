import {execFile} from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import {promisify} from 'node:util';

const exec = promisify(execFile);
const videoModes = new Set(['fl', 'ref', 'sequence']);
const executable = process.platform === 'win32' ? 'tela-frame-inspect.exe' : 'tela-frame-inspect';

function fail(message, status = 400) {
  throw Object.assign(new Error(message), {status});
}

async function videoFile(location) {
  const directory = await fs.realpath(location.directory).catch(() => null);
  const file = await fs.realpath(location.file).catch(() => null);
  if (directory && file) {
    const relative = path.relative(directory, file);
    if (relative && !path.isAbsolute(relative) && relative.split(path.sep)[0] !== '..' &&
        (await fs.stat(file).catch(() => null))?.isFile()) return file;
  }
  fail('保存された動画が見つかりません。', 404);
}

export async function compareVideos(root, jobs, input, locate) {
  const ids = [input?.left, input?.right];
  if (ids[0] === ids[1] || ids.some(id => typeof id !== 'string')) {
    fail('比較する動画を2本選んでください。');
  }
  const pair = ids.map(id => jobs.get(id));
  if (pair.some(job => job?.state !== 'done' || !videoModes.has(job.shot?.mode))) {
    fail('保存済みの動画を選んでください。');
  }
  const files = await Promise.all(pair.map(job => videoFile(locate(job))));
  const bundled = path.join(root, 'tools', 'frame-inspect', executable);
  const command = process.env.TELA_FRAME_INSPECT_BIN || (
    (await fs.stat(bundled).catch(() => null))?.isFile() ? bundled : executable
  );
  let stdout;
  try {
    ({stdout} = await exec(command, files, {cwd: root, windowsHide: true}));
  } catch (error) {
    if (error.code === 'ENOENT') fail('動画比較ツールが見つかりません。', 503);
    const detail = String(error.stderr || '');
    if (/different dimensions|video dimensions changed/i.test(detail)) {
      fail('動画の解像度が異なるため、画素差を計測できません。', 422);
    }
    if (/different decoded frame counts/i.test(detail)) {
      fail('動画のフレーム数が異なるため、画素差を計測できません。', 422);
    }
    fail('動画の画素差を計測できませんでした。', 422);
  }
  // The sum is a Rust u64. Retain its exact decimal value across JSON.
  let result;
  try {
    result = JSON.parse(stdout.replace(/("pixel_abs_sum"\s*:\s*)(\d+)/, '$1"$2"'));
  } catch {
    fail('動画比較ツールの出力を読み取れませんでした。', 502);
  }
  const {width, height, frames, pixel_abs_sum: sum, mean_absolute_rgb_difference_0_to_255: mean} = result || {};
  if (![width, height, frames].every(value => Number.isSafeInteger(value) && value > 0) ||
      typeof sum !== 'string' || !/^\d+$/.test(sum) || !Number.isFinite(mean) || mean < 0 || mean > 255) {
    fail('動画比較ツールの出力を読み取れませんでした。', 502);
  }
  return {width, height, frames, pixelAbsSum: sum, meanRgbDifference: mean};
}
