import { button } from "./ui.js";
import { el, reducedMotion } from "./utils/dom.js";

const WIDTH = 960;
const HEIGHT = 540;
const FORMATS = ["video/mp4;codecs=avc1.42001f", "video/mp4", "video/webm;codecs=vp8", "video/webm"];
const GROUPS = [
  { kind: "incident", title: "Relatos que citam a entidade", color: "#ffa486" },
  { kind: "entity", title: "Entidades com registros em comum", color: "#8eb7ff" },
  { kind: "tx", title: "Compras relacionadas", color: "#7ddea8" },
];
let lastVideo = null;

export function clearIntelVideo() {
  lastVideo = null;
}

function fitText(ctx, value, width) {
  if (ctx.measureText(value).width <= width) return value;
  const chars = [...value];
  while (chars.length && ctx.measureText(chars.join("") + "…").width > width) chars.pop();
  return chars.join("") + "…";
}

function makeScenes(graph) {
  const stages = GROUPS.map((group) => {
    const nodes = graph.nodes.slice(1).filter((node) => node.kind === group.kind);
    return { ...group, nodes };
  }).filter(({ nodes }) => nodes.length);
  return [{ title: "Entidade em foco", color: "#8eb7ff", nodes: [] }, ...stages];
}

function drawFrame(ctx, graph, points, scene, entrance) {
  ctx.fillStyle = "#0b1019";
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  ctx.textAlign = "left";
  ctx.font = "600 23px system-ui, sans-serif";
  ctx.fillStyle = scene.color;
  ctx.fillText(scene.title, 44, 44);
  ctx.font = "700 34px system-ui, sans-serif";
  ctx.fillStyle = "#f2f6ff";
  ctx.fillText(fitText(ctx, graph.focus.value, WIDTH - 88), 44, 91);

  const active = new Set(scene.nodes.map(({ id }) => id));
  const cx = WIDTH / 2;
  const cy = 278;
  for (const node of points) {
    const on = active.has(node.id);
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(node.x, node.y);
    ctx.strokeStyle = "#27354a";
    ctx.lineWidth = 1.5;
    ctx.stroke();
    if (!on) continue;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + (node.x - cx) * entrance, cy + (node.y - cy) * entrance);
    ctx.strokeStyle = scene.color;
    ctx.lineWidth = 3;
    ctx.stroke();
  }
  for (const node of points) {
    const on = active.has(node.id);
    ctx.beginPath();
    ctx.arc(node.x, node.y, on ? 10 : 5, 0, Math.PI * 2);
    ctx.fillStyle = on ? scene.color : "#536781";
    ctx.fill();
  }
  ctx.beginPath();
  ctx.arc(cx, cy, 21, 0, Math.PI * 2);
  ctx.fillStyle = "#316dd4";
  ctx.fill();
  ctx.strokeStyle = "#d6e6ff";
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.fillStyle = "#121b29";
  ctx.fillRect(0, 454, WIDTH, HEIGHT - 454);
  ctx.fillStyle = "#e5edfc";
  ctx.font = "500 24px system-ui, sans-serif";
  const labels = scene.nodes.slice(0, 2).map((node) => fitText(ctx, node.label, 350)).join("  ·  ");
  const remaining = scene.nodes.length - 2;
  const caption = scene.nodes.length
    ? labels + (remaining > 0 ? `  ·  +${remaining}` : "")
    : `${graph.shown} ${graph.shown === 1 ? "ligação exibida no mapa" : "ligações exibidas no mapa"}`;
  ctx.fillText(fitText(ctx, caption, WIDTH - 88), 44, 505);
}

async function record(graph, scenes, mimeType, signal, reportProgress) {
  const canvas = el("canvas", { width: WIDTH, height: HEIGHT });
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas indisponível");
  const center = graph.nodes[0];
  const points = graph.nodes.slice(1).map((node) => ({
    id: node.id,
    x: WIDTH / 2 + (node.x - center.x) * 1.28,
    y: 278 + (node.y - center.y) * 0.67,
  }));
  const stream = canvas.captureStream(24);
  let frame;
  let recorder;
  let cancel;
  let interrupt;
  try {
    recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 1_800_000 });
    const chunks = [];
    const secondsPerScene = 2;
    const duration = scenes.length * secondsPerScene * 1000;
    const motion = reducedMotion();
    const start = performance.now();
    const blob = await new Promise((resolve, reject) => {
      cancel = () => reject(signal.reason);
      interrupt = () => {
        if (document.hidden) reject(new Error("Mantenha esta aba aberta ao gerar o vídeo e tente novamente."));
      };
      signal.addEventListener("abort", cancel, { once: true });
      document.addEventListener("visibilitychange", interrupt);
      recorder.addEventListener("error", () => reject(new Error("O navegador interrompeu a gravação. Tente novamente.")), { once: true });
      recorder.addEventListener("dataavailable", ({ data }) => {
        if (data.size) chunks.push(data);
      });
      recorder.addEventListener("stop", () => resolve(new Blob(chunks, { type: recorder.mimeType })), { once: true });
      recorder.start();
      let lastProgress = -1;
      const render = (now) => {
        const elapsed = Math.max(0, now - start);
        if (elapsed >= duration) {
          recorder.stop();
          return;
        }
        const sceneDuration = secondsPerScene * 1000;
        const scene = scenes[Math.floor(elapsed / sceneDuration)];
        const entrance = motion ? 1 : Math.min(1, 0.12 + (elapsed % sceneDuration) / 420);
        drawFrame(ctx, graph, points, scene, entrance);
        const progress = Math.floor(elapsed / duration * 4) * 25;
        if (lastProgress !== progress) {
          reportProgress(progress);
          lastProgress = progress;
        }
        frame = requestAnimationFrame(render);
      };
      render(start);
    });
    if (!blob.size) throw new Error("Vídeo vazio");
    return blob;
  } finally {
    cancelAnimationFrame(frame);
    signal.removeEventListener("abort", cancel);
    document.removeEventListener("visibilitychange", interrupt);
    if (recorder && recorder.state !== "inactive") recorder.stop();
    stream.getTracks().forEach((track) => track.stop());
  }
}

export function createIntelVideo(graph) {
  const key = JSON.stringify(graph.nodes.map(({ id, kind, label, x, y }) => [id, kind, label, x, y]));
  const scenes = makeScenes(graph);
  const video = el("video", { class: "og-video-player", controls: true, playsinline: true, preload: "auto", hidden: true, "aria-label": `Vídeo das ligações de ${graph.focus.value}` });
  const recorderAvailable = typeof MediaRecorder !== "undefined" && typeof HTMLCanvasElement.prototype.captureStream === "function";
  const mimeType = recorderAvailable && FORMATS.find((type) => MediaRecorder.isTypeSupported(type) && video.canPlayType(type));
  const status = el("p", { class: "og-caption", role: "status" }, mimeType ? "" : "Este navegador não consegue gerar o vídeo.");
  const generate = button({ size: "sm", variant: "primary", onClick: build, disabled: !mimeType }, "Gerar vídeo");
  const panel = el("section", { class: "panel og-video", "aria-label": "Vídeo das conexões" },
    el("div", { class: "row og-video-head" }, el("h2", {}, "Vídeo das conexões"), generate),
    status, video,
  );
  let controller;
  let url;
  let entry;

  function release() {
    if (!url) return;
    video.pause();
    if (Number.isFinite(video.currentTime)) entry.time = video.currentTime;
    const previousUrl = url;
    url = null;
    video.removeAttribute("src");
    video.load();
    URL.revokeObjectURL(previousUrl);
  }

  function show(saved) {
    entry = saved;
    url = URL.createObjectURL(entry.blob);
    video.hidden = false;
    generate.hidden = true;
    status.textContent = "";
    video.addEventListener("loadedmetadata", () => {
      if (saved.time > 0 && saved.time < video.duration) video.currentTime = saved.time;
    }, { once: true });
    video.src = url;
  }

  async function build() {
    generate.disabled = true;
    controller = new AbortController();
    const { signal } = controller;
    try {
      const blob = await record(graph, scenes, mimeType, signal, (progress) => {
        status.textContent = `Gerando vídeo… ${progress}%`;
      });
      if (signal.aborted) return;
      lastVideo = { key, blob, time: 0 };
      show(lastVideo);
    } catch (error) {
      if (!signal.aborted) status.textContent = error.message || "O vídeo não pôde ser gerado. Tente novamente.";
    } finally {
      if (!signal.aborted) generate.disabled = false;
    }
  }

  video.addEventListener("error", () => {
    if (!url) return;
    if (lastVideo === entry) clearIntelVideo();
    release();
    video.hidden = true;
    generate.hidden = false;
    status.textContent = "O vídeo não pôde ser carregado. Tente gerar novamente.";
  });
  if (lastVideo?.key === key) show(lastVideo);
  return { panel, pause: () => video.pause(), dispose: () => { controller?.abort(); release(); } };
}
