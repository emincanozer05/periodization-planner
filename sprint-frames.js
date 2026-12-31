// One worker per local acceleration trial. mp4box indexes the track. Compressed
// bytes are read from File only as needed, decoded frames never leave this tab.
const fallback = 'Videoyu aynı kare hızını ve tüm kareleri koruyarak H.264 MP4 olarak dışa aktar.';
let clip, pending = null, busy = false;
const cache = new Map();

async function openVideo(file) {
  if (!self.VideoDecoder || !self.EncodedVideoChunk || !self.OffscreenCanvas)
    throw Error('WebCodecs desteği gerekli. Siteyi HTTPS üzerinden güncel Chrome veya Edge ile aç.');
  const mp4 = await import('https://cdn.jsdelivr.net/npm/mp4box@2.3.0/dist/mp4box.all.js')
    .catch(() => { throw Error('MP4 okuyucusu yüklenemedi. İnternet bağlantısını kontrol et ve yeniden dene.'); });
  const box = mp4.createFile(false);
  let track, samples;
  try {
    box.onError = () => { throw Error(); };
    for (let start = 0; start < file.size;) {
      const block = await file.slice(start, start + 1024 * 1024).arrayBuffer();
      block.fileStart = start;
      const next = box.appendBuffer(block);
      // Skip over mdat when the index is at the end of a large camera file.
      start = Math.max(start + block.byteLength, next || 0);
      postMessage({ progress: Math.min(1, start / file.size) });
    }
    box.flush();
    [track] = box.getInfo().videoTracks;
    samples = box.getTrackSamplesInfo(track.id);
    if (!samples?.length || !samples[0].is_sync || samples.some(s =>
      s.description_index !== samples[0].description_index ||
      !(s.size > 0 && s.offset >= 0 && s.offset + s.size <= file.size))) throw Error();
  } catch {
    throw Error('MP4/MOV video dizini okunamadı. ' + fallback);
  }
  const { codec, timescale, video, matrix } = track;
  const hevc = /^(hvc1|hev1)/i.test(codec);
  const codecError = (hevc ? 'HEVC (H.265)' : codec || 'Bu video') +
    ' bu tarayıcıda çözülemedi. ' + fallback;
  const desc = samples[0].description;
  const config = { codec, codedWidth: video.width, codedHeight: video.height };
  const header = desc.avcC || desc.hvcC || desc.av1C;
  if (header) {
    const stream = new mp4.DataStream();
    header.write(stream);
    config.description = stream.buffer.slice(8); // remove ISO box size and type
  }
  const support = await VideoDecoder.isConfigSupported(config).catch(() => null);
  if (!support?.supported) throw Error(codecError);
  // Samples arrive in decode order. The slider and all saved marks use display order.
  const display = samples.slice().sort((a, b) => a.cts - b.cts);
  const stamp = s => Math.round(s.cts * 1e6 / timescale);
  const index = new Map(display.map((s, i) => [stamp(s), i]));
  if (index.size !== samples.length) throw Error('Kare zamanları tekrarlı. Orijinal videoyu seç.');
  postMessage({ pts: display.map(s => s.cts), timescale });
  return { file, samples, display, index, stamp, config, matrix, codecError };
}

function render(frame, matrix) {
  const scale = Math.min(1, 1280 / Math.max(frame.displayWidth, frame.displayHeight));
  const w = Math.round(frame.displayWidth * scale), h = Math.round(frame.displayHeight * scale);
  // Camera rotation is a track transform and is absent from raw WebCodecs frames.
  const [a, b, , c, d] = Array.from(matrix, x => Math.round(x / 65536));
  const canvas = new OffscreenCanvas(b ? h : w, b ? w : h);
  const ctx = canvas.getContext('2d');
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.transform(a, b, c, d, 0, 0);
  ctx.drawImage(frame, -w / 2, -h / 2, w, h);
  return canvas;
}

async function decode(target) {
  const { file, samples, display, index, stamp, config, matrix, codecError } = clip;
  if (cache.has(target)) return;
  // A short window makes one-frame adjustments cheap without retaining a whole
  // high-speed video. Always decode every dependency from the preceding sync sample.
  const first = Math.max(0, target - 3), last = Math.min(display.length - 1, target + 5);
  const numbers = display.slice(first, last + 1).map(s => s.number);
  let start = Math.min(...numbers);
  while (start && !samples[start].is_sync) start--;
  const end = Math.max(...numbers);
  cache.clear();
  let failed = false;
  const decoder = new VideoDecoder({
    output(frame) {
      try {
        const i = index.get(frame.timestamp);
        if (i >= first && i <= last) cache.set(i, render(frame, matrix));
      } catch { failed = true; }
      finally { frame.close(); }
    },
    error() { failed = true; },
  });
  try {
    decoder.configure(config);
    for (let n = start; n <= end; n++) {
      if (pending !== null && (pending < first || pending > last)) return;
      const s = samples[n];
      const data = await file.slice(s.offset, s.offset + s.size).arrayBuffer();
      if (failed) throw Error();
      decoder.decode(new EncodedVideoChunk({
        type: s.is_sync ? 'key' : 'delta', timestamp: stamp(s), data,
      }));
      while (decoder.decodeQueueSize > 8 && !failed) await new Promise(r => setTimeout(r, 2));
    }
    await decoder.flush();
    if (failed || !cache.has(target)) throw Error();
  } catch {
    throw Error(codecError);
  } finally {
    if (decoder.state !== 'closed') decoder.close();
  }
}

self.onmessage = async ({ data }) => {
  try {
    if (data.file) {
      clip = await openVideo(data.file);
      return;
    }
    pending = data.frame;
    if (busy) return;
    busy = true;
    while (pending !== null) {
      const frame = pending;
      pending = null;
      await decode(frame);
      if (pending !== null) continue;
      const bitmap = await createImageBitmap(cache.get(frame));
      postMessage({ frame, bitmap }, [bitmap]);
    }
    busy = false;
  } catch (error) {
    postMessage({ error: error.message || 'Video okunamadı. ' + fallback });
  }
};
