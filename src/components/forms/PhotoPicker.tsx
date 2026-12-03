import { useRef } from "react";
import { Camera, X } from "lucide-react";

interface Props {
  value?: string;
  onChange: (dataUrl: string | undefined) => void;
}

/**
 * Captures a photo (or picks from gallery), downscales to ≤512px,
 * and stores it as a base64 data URL. Keeps DB rows under ~80 KB even
 * for high-res phone cameras.
 */
export function PhotoPicker({ value, onChange }: Props) {
  const ref = useRef<HTMLInputElement | null>(null);

  function pick() {
    ref.current?.click();
  }

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const dataUrl = await downscale(file, 512, 0.78);
    onChange(dataUrl);
  }

  return (
    <div className="flex items-center gap-3">
      <div className="flex h-20 w-20 items-center justify-center overflow-hidden rounded-full bg-muted">
        {value ? (
          <img src={value} alt="Farmer" className="h-full w-full object-cover" />
        ) : (
          <Camera className="h-6 w-6 text-muted-foreground" />
        )}
      </div>
      <div className="flex gap-2">
        <button
          type="button"
          onClick={pick}
          className="rounded-xl border border-input bg-surface px-4 py-2 text-sm font-medium hover:bg-muted"
        >
          {value ? "Change photo" : "Add photo"}
        </button>
        {value ? (
          <button
            type="button"
            onClick={() => onChange(undefined)}
            className="flex items-center gap-1 rounded-xl border border-input bg-surface px-3 py-2 text-sm font-medium text-destructive hover:bg-muted"
          >
            <X className="h-4 w-4" /> Remove
          </button>
        ) : null}
      </div>
      <input
        ref={ref}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={onFile}
      />
    </div>
  );
}

async function downscale(file: File, max: number, quality: number): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  const w = Math.round(bitmap.width * scale);
  const h = Math.round(bitmap.height * scale);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(bitmap, 0, 0, w, h);
  return canvas.toDataURL("image/jpeg", quality);
}
