// Audio conversion via ffmpeg.
import { spawn } from 'child_process';
import fs from 'fs';
import os from 'os';
import { join } from 'path';

function runFfmpeg(input, output, args) {
  return new Promise((resolve, reject) => {
    const proc = spawn('ffmpeg', ['-y', '-i', input, ...args, output]);
    let stderr = '';
    proc.stderr.on('data', (chunk) => (stderr += chunk));
    proc.on('error', reject);
    proc.on('close', (code) =>
      code === 0
        ? resolve(output)
        : reject(new Error(stderr.trim() || `ffmpeg exited with ${code}`)),
    );
  });
}

// Converts an audio buffer. `format` is 'mp3' (default) or 'ogg' (Opus, for voice notes).
export async function toAudio(buffer, format = 'mp3') {
  const dir = fs.mkdtempSync(join(os.tmpdir(), 'fang-audio-'));
  const input = join(dir, 'input');
  const output = join(dir, format === 'ogg' ? 'output.ogg' : 'output.mp3');
  fs.writeFileSync(input, buffer);

  try {
    const args =
      format === 'ogg'
        ? ['-c:a', 'libopus', '-b:a', '48k', '-ar', '48000', '-ac', '1']
        : ['-c:a', 'libmp3lame', '-q:a', '4'];
    await runFfmpeg(input, output, args);
    const data = fs.readFileSync(output);
    return {
      data,
      filename: output,
      delete: async () => fs.rmSync(dir, { recursive: true, force: true }),
    };
  } catch (error) {
    fs.rmSync(dir, { recursive: true, force: true });
    throw error;
  }
}

// Generic ffmpeg helper used by Mystic plugins: converts `buffer` and
// resolves { data, filename, delete }.
export function ffmpeg(buffer, args = [], ext = '', ext2 = '') {
  return new Promise((resolve, reject) => {
    try {
      const dir = fs.mkdtempSync(join(os.tmpdir(), 'fang-ffmpeg-'));
      const input = join(dir, `${Date.now()}.${ext}`);
      const output = `${input}.${ext2}`;

      fs.promises
        .writeFile(input, buffer)
        .then(() => {
          spawn('ffmpeg', ['-y', '-i', input, ...args, output])
            .on('error', reject)
            .on('close', async (code) => {
              try {
                await fs.promises.unlink(input);
                if (code !== 0) return reject(new Error(`ffmpeg exited with ${code}`));
                resolve({
                  data: await fs.promises.readFile(output),
                  filename: output,
                  delete: () => fs.promises.unlink(output),
                });
              } catch (error) {
                reject(error);
              }
            });
        })
        .catch(reject);
    } catch (error) {
      reject(error);
    }
  });
}

// Audio to WhatsApp voice note (Opus/OGG).
export function toPTT(buffer, ext = 'mp3') {
  return ffmpeg(
    buffer,
    ['-vn', '-c:a', 'libopus', '-b:a', '128k', '-vbr', 'on'],
    ext,
    'ogg',
  );
}

// Audio to a WhatsApp-playable video.
export function toVideo(buffer, ext = 'mp3') {
  return ffmpeg(
    buffer,
    [
      '-c:v', 'libx264',
      '-c:a', 'aac',
      '-ab', '128k',
      '-ar', '44100',
      '-crf', '32',
      '-preset', 'slow',
    ],
    ext,
    'mp4',
  );
}
