// One worker per local acceleration trial. mp4box indexes the track. Compressed
// bytes are read from File only as needed, decoded frames never leave this tab.
const fallback = 'Videoyu aynı kare hızını ve tüm kareleri koruyarak H.264 MP4 olarak dışa aktar.';
let clip, pending = null, busy = false, stream = null;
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
  postMessage({ pts: display.map(s => s.cts), timescale, camera: cameraRate(box) });
  return { file, samples, display, index, stamp, config, matrix, codecError };
}

// Android cameras write the rate they really filmed at, also into slow-motion files that play slower.
function cameraRate(box) {
  try {
    const { moov } = box, meta = moov.meta || moov.udta?.meta;
    const at = Object.keys(meta.keys.keys).find(k => meta.keys.keys[k].endsWith('com.android.capture.fps'));
    const fps = Number(meta.ilst.list[at].value);
    return fps > 0 && fps < 5000 ? fps : null;
  } catch {
    return null;
  }
}

function render(frame, matrix, reuse) {
  const scale = Math.min(1, 1280 / Math.max(frame.displayWidth, frame.displayHeight));
  const w = Math.round(frame.displayWidth * scale), h = Math.round(frame.displayHeight * scale);
  // Camera rotation is a track transform and is absent from raw WebCodecs frames.
  const [a, b, , c, d] = Array.from(matrix, x => Math.round(x / 65536));
  const canvas = reuse || new OffscreenCanvas(b ? h : w, b ? w : h);
  const ctx = canvas.getContext('2d');
  ctx.resetTransform();
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.transform(a, b, c, d, 0, 0);
  ctx.drawImage(frame, -w / 2, -h / 2, w, h);
  return canvas;
}

async function decode(target) {
  if (cache.has(target)) return;
  // A short window makes one-frame adjustments cheap without retaining a whole
  // high-speed video. Always decode every dependency from the preceding sync sample.
  const first = Math.max(0, target - 3),
    last = Math.min(clip.display.length - 1, target + 5);
  cache.clear();
  await decodeRange(first, last, (i, frame) => cache.set(i, render(frame, clip.matrix)));
  if (pending === null && !cache.has(target)) throw Error(clip.codecError);
}

// `room` may hold the decoder back, and stops it when it answers false.
async function decodeRange(first, last, consume, room) {
  const { file, samples, display, index, stamp, config, codecError } = clip;
  let start = samples.length,
    end = -1;
  for (let n = first; n <= last; n++) {
    start = Math.min(start, display[n].number);
    end = Math.max(end, display[n].number);
  }
  while (start && !samples[start].is_sync) start--;
  let failed = false,
    processingError;
  const decoder = new VideoDecoder({
    output(frame) {
      try {
        const i = index.get(frame.timestamp);
        if (!failed && i >= first && i <= last) consume(i, frame);
      } catch (e) {
        failed = true;
        processingError = e;
      } finally {
        frame.close();
      }
    },
    error() {
      failed = true;
    },
  });
  try {
    decoder.configure(config);
    for (let n = start; n <= end; n++) {
      if (pending !== null && (pending < first || pending > last)) return;
      if (room && !(await room())) return;
      const s = samples[n];
      const data = await file.slice(s.offset, s.offset + s.size).arrayBuffer();
      if (failed) throw Error();
      decoder.decode(
        new EncodedVideoChunk({
          type: s.is_sync ? 'key' : 'delta',
          timestamp: stamp(s),
          data,
        }),
      );
      while (decoder.decodeQueueSize > 8 && !failed) await new Promise((r) => setTimeout(r, 2));
    }
    await decoder.flush();
    if (failed) throw Error();
  } catch {
    throw processingError || Error(codecError);
  } finally {
    if (decoder.state !== 'closed') decoder.close();
  }
}

// Plays from one frame on without decoding anything twice. Every picture carries its frame number, so
// what is drawn over it always belongs to it. The page acknowledges each picture it has shown.
async function playStream(run) {
  const last = clip.display.length - 1;
  await decodeRange(run.from, last, (i, frame) => {
    if (stream !== run || ((i - run.from) % run.step && i !== last)) return;
    const bitmap = render(frame, clip.matrix).transferToImageBitmap();
    run.ahead++;
    postMessage({ play: run.id, frame: i, bitmap }, [bitmap]);
  }, async () => {
    while (stream === run && run.ahead > 6) await new Promise((r) => setTimeout(r, 4));
    return stream === run;
  });
  if (stream !== run) return;
  stream = null;
  postMessage({ ended: run.id });
}

// An analysis runs in a separate instance so that termination releases the
// decoder, model and WASM heap immediately, leaving manual review available.
async function heavyPose() {
  const vision = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0';
  const model =
    'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_heavy/float16/1/pose_landmarker_heavy.task';
  async function cachedModel() {
    let cache;
    try {
      cache = await caches.open('atletron-heavy-v1');
      const hit = await cache.match(model);
      if (hit?.ok) return hit;
    } catch { /* Private browsing can disable persistent storage. */ }
    const response = await load(model);
    if (!response.ok) throw Error('Heavy');
    if (cache) await cache.put(model, response.clone()).catch(() => {});
    return response;
  }
  // Limit runtime fetches to the static model and WASM. Drop usage reporting.
  const load = self.fetch.bind(self);
  self.fetch = (resource, init) => {
    const url = new URL(resource.url || resource, location).href;
    const get = (init?.method || resource.method || 'GET') === 'GET';
    if (get && url === model) return cachedModel();
    if (get && url.startsWith(vision + '/wasm/')) return load(resource, init);
    return Promise.resolve(new Response());
  };
  try {
    const { FilesetResolver, PoseLandmarker } = await import(vision + '/vision_bundle.mjs');
    return await PoseLandmarker.createFromOptions(await FilesetResolver.forVisionTasks(vision + '/wasm'), {
      baseOptions: { modelAssetPath: model },
      runningMode: 'VIDEO',
      numPoses: 3,
    });
  } catch {
    try { await (await caches.open('atletron-heavy-v1')).delete(model); } catch {}
    throw Error('MediaPipe Heavy yüklenemedi. Bağlantıyı kontrol et ve tekrar dene veya elle işaretle.');
  }
}

// Stable numeric key for deduplication. Hash blocks to bound memory even for
// large originals. Neither a filename nor any file bytes go into the record.
async function clipKey(file) {
  const size = 4 * 1024 * 1024;
  const blocks = new Uint8Array(32 * Math.ceil(file.size / size));
  for (let i = 0; i < file.size; i += size) {
    const bytes = await file.slice(i, i + size).arrayBuffer();
    blocks.set(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), (32 * i) / size);
  }
  const digest = new DataView(await crypto.subtle.digest('SHA-256', blocks));
  return [0, 4, 8, 12].map((offset) => digest.getUint32(offset));
}

async function analyze(fps) {
  const pose = await heavyPose();
  const count = clip.display.length,
    raw = [],
    views = [];
  const thumb = new OffscreenCanvas(64, 36).getContext('2d', { willReadFrequently: true });
  let canvas;
  try {
    await decodeRange(0, count - 1, (i, frame) => {
      if (i !== raw.length) throw Error('Kare sırası bozuk. Orijinal videoyu seç.');
      canvas = render(frame, clip.matrix, canvas);
      const { width: w, height: h } = canvas;
      if (i % Math.max(1, Math.round(fps / 10)) === 0 || i === count - 1) {
        thumb.drawImage(canvas, 0, 0, 64, 36);
        const pixels = thumb.getImageData(0, 0, 64, 36).data;
        const gray = new Uint8Array(64 * 36);
        for (let j = 0; j < gray.length; j++)
          gray[j] = (pixels[4 * j] + 2 * pixels[4 * j + 1] + pixels[4 * j + 2]) / 4;
        views.push(gray);
      }
      const t = i / fps;
      const { landmarks } = pose.detectForVideo(canvas, t * 1000);
      const people = landmarks.map((body) =>
        body.map(({ x, y, visibility }) => [x * w, y * h, x < 0 || x > 1 || y < 0 || y > 1 ? 0 : visibility]),
      );
      raw.push({ t, people });
      if (i % 4 === 0 || i === count - 1) postMessage({ processed: i + 1, count });
    });
    if (raw.length !== count) throw Error('Tüm kareler çözülemedi. Orijinal videoyu seç.');
    const key = await clipKey(clip.file);
    postMessage({ raw, views, w: canvas.width, h: canvas.height, key });
  } finally {
    pose.close();
  }
}

self.onmessage = async ({ data }) => {
  try {
    if (data.file) {
      clip = await openVideo(data.file);
      if (data.analyze) await analyze(data.fps);
      else if (data.verify) postMessage({ key: await clipKey(clip.file) });
      return;
    }
    if (data.ack) {
      if (stream?.id === data.ack) stream.ahead--;
      return;
    }
    stream = data.play ? { id: data.play, from: data.from, step: data.step, ahead: 0 } : null;
    pending = data.frame ?? null;
    if (busy) return;
    busy = true;
    while (pending !== null || stream) {
      if (pending === null) {
        await playStream(stream);
        continue;
      }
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
