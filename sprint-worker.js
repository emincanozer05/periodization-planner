// One worker per clip. Only the runtime and model are fetched, never upload frames.
const cdn = 'https://cdn.jsdelivr.net/npm/';
const vision = cdn + '@mediapipe/tasks-vision@1.5.0';
// Since 1.x the runtime reports usage statistics to Google. Drop them: nothing about a clip leaves the device.
const load = self.fetch.bind(self);
self.fetch = (url, ...rest) =>
  new URL(url.url || url, location).hostname === 'odml.pa.googleapis.com'
    ? Promise.resolve(new Response())
    : load(url, ...rest);
async function analyze({ file, start, end, bitrate = 4000000, maxSide = 1280, fps = 60 }) {
  let input,
    pose,
    output,
    stage = 'Video çözülemedi';
  try {
    const m = await import(cdn + 'mediabunny@1.66.8/dist/bundles/mediabunny.min.mjs');
    input = new m.Input({ formats: [m.MP4, m.QTFF, m.WEBM], source: new m.BlobSource(file) });
    const track = await input.getPrimaryVideoTrack();
    if (!track || !(await track.canDecode())) throw Error();
    const w = await track.getDisplayWidth(),
      h = await track.getDisplayHeight();
    if (!w || !h || w * h > 16777216) throw Error();
    const ratio = Math.min(1, maxSide / Math.max(w, h), 720 / Math.min(w, h));
    const canvas = new OffscreenCanvas(Math.floor((w * ratio) / 2) * 2, Math.floor((h * ratio) / 2) * 2);
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    // Without the model the frames still come back, so the steps can be marked and timed by hand.
    try {
      const { FilesetResolver, PoseLandmarker } = await import(vision + '/vision_bundle.mjs');
      pose = await PoseLandmarker.createFromOptions(await FilesetResolver.forVisionTasks(vision + '/wasm'), {
        baseOptions: {
          modelAssetPath:
            'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_heavy/float16/1/pose_landmarker_heavy.task',
        },
        runningMode: 'VIDEO',
        numPoses: 3,
      });
    } catch {
      pose = null;
    }
    stage = 'Kareler işlenemedi';
    let writer;
    try {
      output = new m.Output({ format: new m.Mp4OutputFormat(), target: new m.BufferTarget() });
      writer = new m.CanvasSource(canvas, { codec: 'avc', bitrate });
      output.addVideoTrack(writer);
      await output.start();
    } catch {
      writer = null;
    }
    const sink = new m.VideoSampleSink(track),
      frames = [];
    const thumb = new OffscreenCanvas(32, 18).getContext('2d', { willReadFrequently: true });
    let previous,
      last = -1,
      offset;
    for await (const sample of sink.samples(start, end)) {
      try {
        const t = sample.timestamp;
        if (t < start || t >= end) continue;
        if (frames.length >= 4000 || t <= frames.at(-1)?.t) throw Error();
        sample.draw(ctx, 0, 0, canvas.width, canvas.height);
        thumb.drawImage(canvas, 0, 0, 32, 18);
        const pixels = thumb.getImageData(0, 0, 32, 18).data;
        const duplicate = !!previous && pixels.every((x, i) => x === previous[i]);
        previous = pixels;
        const found = pose ? pose.detectForVideo(canvas, t * 1000).landmarks : [];
        // Everyone in the picture. SprintMath.track picks the runner once the whole clip is known.
        const people = found.map((body) =>
          body.map(({ x, y, visibility }) => [
            x * w,
            y * h,
            x < 0 || x > 1 || y < 0 || y > 1 ? 0 : visibility,
          ]),
        );
        frames.push({ t, people, duplicate });
        if (offset == null) offset = t;
        if (writer && t - last >= 1 / fps - 0.0001) {
          try {
            await writer.add(t - offset, Math.min(Math.max(sample.duration, 1 / fps), end - t));
            last = t;
          } catch {
            writer = null;
          }
        }
        if (frames.length % 4 === 1) postMessage({ progress: (t - start) / (end - start) });
      } finally {
        sample.close();
      }
    }
    if (!frames.length) throw Error();
    let copy = null;
    if (writer)
      try {
        await output.finalize();
        copy = new Blob([output.target.buffer], { type: 'video/mp4' });
      } catch {}
    postMessage({ model: pose ? 'Pose Landmarker Heavy float16/1' : null, frames, w, h, copy, offset: copy ? offset : 0 });
  } catch {
    postMessage({ error: stage });
  } finally {
    pose?.close();
    input?.dispose();
  }
}
onmessage = (e) => analyze(e.data);
