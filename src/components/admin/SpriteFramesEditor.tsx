"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, ImagePlus, Loader2, Plus, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { useSettings } from "@/context/SettingsContext";
import { SpriteImage, usePrefersReducedMotion } from "@/components/ui/SpriteImage";
import { MAX_SPRITE_BYTES } from "@/lib/admin/catalog";
import {
  SHEET_FRAME_MS,
  parseFramesHint,
  spriteLoadUrl,
  stripFramesHint,
  withFramesHint,
  withStripHint,
} from "@/lib/pixel/sprite-sheet";
import {
  MAX_UPLOAD_FRAMES,
  computeStripLayout,
  dataUrlBytes,
  moveItem,
  removeItem,
} from "@/lib/pixel/frame-strip";

interface IFrame {
  id: string;
  src: string;
}

const FRAME_OPTIONS = Array.from({ length: 12 }, (_, i) => i + 1);
const ACCEPT = "image/png,image/gif,image/webp,image/jpeg";
let frameSeq = 0;

function newFrame(src: string): IFrame {
  frameSeq += 1;
  return { id: `f${frameSeq}`, src };
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    if (/^https?:\/\//i.test(src)) image.crossOrigin = "anonymous";
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("load"));
    image.src = spriteLoadUrl(src);
  });
}

function readFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(new Error("read"));
    reader.readAsDataURL(file);
  });
}

async function splitStrip(value: string, count: number): Promise<IFrame[]> {
  const image = await loadImage(value);
  const cellW = Math.floor(image.naturalWidth / count);
  const h = image.naturalHeight;
  if (cellW < 1 || h < 1) throw new Error("size");
  const out: IFrame[] = [];
  for (let k = 0; k < count; k++) {
    const canvas = document.createElement("canvas");
    canvas.width = cellW;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("ctx");
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(image, Math.round((k * image.naturalWidth) / count), 0, cellW, h, 0, 0, cellW, h);
    out.push(newFrame(canvas.toDataURL("image/png")));
  }
  return out;
}

async function composeStrip(frames: IFrame[]): Promise<string> {
  const images = await Promise.all(frames.map((f) => loadImage(f.src)));
  const layout = computeStripLayout(images.map((img) => ({ width: img.naturalWidth, height: img.naturalHeight })));
  if (!layout) throw new Error("layout");
  const canvas = document.createElement("canvas");
  canvas.width = layout.stripWidth;
  canvas.height = layout.stripHeight;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("ctx");
  ctx.imageSmoothingEnabled = false;
  images.forEach((img, k) => {
    const p = layout.placements[k];
    ctx.drawImage(img, p.x, p.y, p.width, p.height);
  });
  return withStripHint(canvas.toDataURL("image/png"), frames.length);
}

function isImageFile(file: File): boolean {
  return /^image\/(png|gif|webp|jpeg)$/.test(file.type);
}

export function SpriteFramesEditor({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const { settings } = useSettings();
  const reduced = usePrefersReducedMotion();
  const [frames, setFrames] = useState<IFrame[]>([]);
  const [selected, setSelected] = useState(0);
  const [tick, setTick] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sheetInfo, setSheetInfo] = useState("");
  const emitted = useRef<string | null>(null);
  const addInput = useRef<HTMLInputElement | null>(null);

  const multi = frames.length > 1;
  const playing = multi && settings.animations && !reduced;

  useEffect(() => {
    if (value === emitted.current) return;
    emitted.current = value;
    setError("");
    if (!value) {
      setFrames([]);
      setSelected(0);
      return;
    }
    const count = parseFramesHint(value);
    if (count && count > 1 && value.startsWith("data:")) {
      let cancelled = false;
      splitStrip(value, count)
        .then((list) => {
          if (cancelled) return;
          setFrames(list);
          setSelected(0);
        })
        .catch(() => {
          if (!cancelled) setFrames([newFrame(value)]);
        });
      return () => {
        cancelled = true;
      };
    }
    setFrames([newFrame(value)]);
    setSelected(0);
  }, [value]);

  useEffect(() => {
    if (!playing) {
      setTick(0);
      return;
    }
    const id = window.setInterval(() => setTick((t) => t + 1), SHEET_FRAME_MS);
    return () => window.clearInterval(id);
  }, [playing]);

  const commit = async (next: IFrame[], nextSelected: number) => {
    setError("");
    if (next.length === 0) {
      setFrames([]);
      setSelected(0);
      emitted.current = "";
      onChange("");
      return;
    }
    if (next.length === 1) {
      const single = next[0].src;
      if (dataUrlBytes(single) > MAX_SPRITE_BYTES) {
        setError(`Кадр больше ${Math.round(MAX_SPRITE_BYTES / 1024)} КБ`);
        return;
      }
      setFrames(next);
      setSelected(0);
      emitted.current = single;
      onChange(single);
      return;
    }
    setBusy(true);
    try {
      const strip = await composeStrip(next);
      if (dataUrlBytes(strip) > MAX_SPRITE_BYTES) {
        setError(`Анимация больше ${Math.round(MAX_SPRITE_BYTES / 1024)} КБ — уменьшите кадры или их число`);
        return;
      }
      setFrames(next);
      setSelected(Math.min(Math.max(0, nextSelected), next.length - 1));
      emitted.current = strip;
      onChange(strip);
    } catch {
      setError("Не удалось собрать кадры. Для ссылок нужен доступ CORS — загрузите кадры файлами");
    } finally {
      setBusy(false);
    }
  };

  const addFiles = async (list: FileList | null, replace: boolean) => {
    setError("");
    const files = Array.from(list ?? []);
    if (files.length === 0) return;
    if (files.some((f) => !isImageFile(f))) {
      setError("Только PNG, GIF, WEBP или JPEG");
      return;
    }
    const base = replace ? [] : frames;
    if (base.length + files.length > MAX_UPLOAD_FRAMES) {
      setError(`Не больше ${MAX_UPLOAD_FRAMES} кадров`);
      return;
    }
    try {
      const urls = await Promise.all(files.map(readFile));
      const next = [...base, ...urls.map(newFrame)];
      await commit(next, next.length - 1);
    } catch {
      setError("Не удалось прочитать файл");
    }
  };

  const shown = frames.length === 0 ? null : playing ? frames[tick % frames.length] : frames[Math.min(selected, frames.length - 1)];
  const shownIndex = shown ? frames.indexOf(shown) : -1;
  const textValue = value.startsWith("data:") ? "" : stripFramesHint(value);

  return (
    <div className="adm-sprite adm-sprite-frames">
      <div className="adm-sprite-preview">
        {multi && shown ? (
          <img src={spriteLoadUrl(shown.src)} alt="" className="px-sprite-img" draggable={false} />
        ) : value ? (
          <SpriteImage
            src={value}
            animate
            onLayout={(l) => setSheetInfo(l.frames > 1 ? `Спрайт-лист: ${l.frames} кадр. по ${l.frameWidth}×${l.frameHeight}` : "Одиночный кадр")}
            onError={() => setSheetInfo("Изображение не загружается — будет показан встроенный спрайт")}
            fallback={<ImagePlus className="w-5 h-5 text-[var(--px-red)]" />}
          />
        ) : (
          <ImagePlus className="w-5 h-5 text-[var(--px-muted)]" />
        )}
        {multi && shownIndex >= 0 && (
          <span className="adm-frame-counter">
            {shownIndex + 1} / {frames.length}
          </span>
        )}
      </div>
      <div className="flex-1 min-w-0 flex flex-col gap-1.5">
        <span className="px-label">Спрайт / иконка</span>
        <input
          className="adm-input"
          placeholder="https://... или /miners/x.png"
          value={textValue}
          disabled={busy}
          onChange={(e) => {
            const next = e.target.value;
            emitted.current = null;
            onChange(next ? withFramesHint(next, parseFramesHint(value)) : "");
          }}
        />
        <div className="flex items-center gap-2 flex-wrap">
          <label className={cn("px-btn px-btn-sm px-btn-secondary cursor-pointer", busy && "opacity-50 pointer-events-none")}>
            Файл
            <input
              type="file"
              accept={ACCEPT}
              multiple
              className="hidden"
              onChange={(e) => {
                void addFiles(e.target.files, true);
                e.target.value = "";
              }}
            />
          </label>
          <button
            type="button"
            className="px-btn px-btn-sm px-btn-secondary"
            disabled={busy || frames.length >= MAX_UPLOAD_FRAMES}
            onClick={() => addInput.current?.click()}
            title="Добавить PNG-кадры в конец анимации"
          >
            <Plus className="w-3 h-3" /> Кадр
          </button>
          <input
            ref={addInput}
            type="file"
            accept={ACCEPT}
            multiple
            className="hidden"
            onChange={(e) => {
              void addFiles(e.target.files, false);
              e.target.value = "";
            }}
          />
          {value && !multi && (
            <select
              className="adm-input adm-frames"
              value={parseFramesHint(value) === null ? "" : String(parseFramesHint(value))}
              disabled={busy}
              onChange={(e) => onChange(withFramesHint(value, e.target.value === "" ? null : Number(e.target.value)))}
              title="Сколько кадров в готовом спрайт-листе"
              aria-label="Кадров в спрайт-листе"
            >
              <option value="">Кадры: авто</option>
              {FRAME_OPTIONS.map((n) => (
                <option key={n} value={n}>
                  {n === 1 ? "1 кадр" : `${n} кадр.`}
                </option>
              ))}
            </select>
          )}
          {value && (
            <button type="button" className="px-btn px-btn-sm px-btn-ghost" disabled={busy} onClick={() => void commit([], 0)}>
              Убрать
            </button>
          )}
          {busy && <Loader2 className="w-3 h-3 animate-spin text-[var(--px-muted)]" />}
        </div>

        {multi && (
          <div className="adm-frame-strip" role="listbox" aria-label="Кадры анимации">
            {frames.map((f, i) => (
              <button
                key={f.id}
                type="button"
                role="option"
                aria-selected={i === selected}
                className={cn("adm-frame-thumb", i === selected && "adm-frame-thumb-on")}
                onClick={() => setSelected(i)}
                title={`Кадр ${i + 1}`}
              >
                <img src={spriteLoadUrl(f.src)} alt="" draggable={false} />
                <span>{i + 1}</span>
              </button>
            ))}
          </div>
        )}
        {multi && (
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="px-label">Кадр {selected + 1}:</span>
            <button
              type="button"
              className="px-btn px-btn-sm px-btn-ghost"
              disabled={busy || selected === 0}
              onClick={() => void commit(moveItem(frames, selected, selected - 1), selected - 1)}
              aria-label="Сдвинуть кадр влево"
            >
              <ArrowLeft className="w-3 h-3" />
            </button>
            <button
              type="button"
              className="px-btn px-btn-sm px-btn-ghost"
              disabled={busy || selected >= frames.length - 1}
              onClick={() => void commit(moveItem(frames, selected, selected + 1), selected + 1)}
              aria-label="Сдвинуть кадр вправо"
            >
              <ArrowRight className="w-3 h-3" />
            </button>
            <button
              type="button"
              className="px-btn px-btn-sm px-btn-danger"
              disabled={busy}
              onClick={() => void commit(removeItem(frames, selected), selected - 1)}
              aria-label="Удалить кадр"
            >
              <X className="w-3 h-3" /> Удалить кадр
            </button>
          </div>
        )}

        {value.startsWith("data:") && !multi && <span className="px-label">файл загружен</span>}
        {multi && <span className="text-[10px] text-[var(--px-muted)]">Анимация: {frames.length} кадр. · сохранится одним спрайтом</span>}
        {!multi && value && sheetInfo && <span className="text-[10px] text-[var(--px-muted)]">{sheetInfo}</span>}
        {error && <span className="text-[11px] text-[var(--px-red)]">{error}</span>}
      </div>
    </div>
  );
}
