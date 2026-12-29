import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Download,
  Loader2,
  RotateCcw,
  Save,
  SlidersHorizontal,
  Sparkles,
  X,
} from 'lucide-react';
import { hasAccessToken, sarvamApi } from '../../services/sarvamApi';

const DEFAULT_SETTINGS = {
  autoLevels: true,
  deFade: 45,
  warmth: 12,
  contrast: 18,
  brightness: 8,
  denoise: 20,
  sharpen: 28,
};

function clamp(v) {
  return v < 0 ? 0 : v > 255 ? 255 : v;
}

function applyRestorationPipeline(sourceImage, settings) {
  const maxDim = 1400;
  const scale = Math.min(1, maxDim / Math.max(sourceImage.naturalWidth || 1, sourceImage.naturalHeight || 1));
  const width = Math.max(1, Math.round((sourceImage.naturalWidth || 800) * scale));
  const height = Math.max(1, Math.round((sourceImage.naturalHeight || 600) * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(sourceImage, 0, 0, width, height);

  const imgData = ctx.getImageData(0, 0, width, height);
  const data = imgData.data;
  const totalPixels = width * height;

  // Compute percentile histograms for auto-levels and faded-cast neutralization
  const histR = new Uint32Array(256);
  const histG = new Uint32Array(256);
  const histB = new Uint32Array(256);
  for (let i = 0; i < data.length; i += 4) {
    histR[data[i]] += 1;
    histG[data[i + 1]] += 1;
    histB[data[i + 2]] += 1;
  }

  const findPercentile = (hist, pct) => {
    const target = totalPixels * pct;
    let sum = 0;
    for (let i = 0; i < 256; i += 1) {
      sum += hist[i];
      if (sum >= target) return i;
    }
    return 255;
  };

  const loR = settings.autoLevels ? findPercentile(histR, 0.015) : 0;
  const hiR = settings.autoLevels ? Math.max(loR + 1, findPercentile(histR, 0.985)) : 255;
  const loG = settings.autoLevels ? findPercentile(histG, 0.015) : 0;
  const hiG = settings.autoLevels ? Math.max(loG + 1, findPercentile(histG, 0.985)) : 255;
  const loB = settings.autoLevels ? findPercentile(histB, 0.015) : 0;
  const hiB = settings.autoLevels ? Math.max(loB + 1, findPercentile(histB, 0.985)) : 255;

  const deFadeStrength = settings.deFade / 100;
  const brightnessOffset = (settings.brightness / 100) * 42;
  const contrastFactor = Math.pow((100 + settings.contrast) / 100, 1.35);
  const warmthShift = (settings.warmth / 100) * 18;

  for (let i = 0; i < data.length; i += 4) {
    let r = data[i];
    let g = data[i + 1];
    let b = data[i + 2];

    if (settings.autoLevels) {
      const nr = ((r - loR) / (hiR - loR)) * 255;
      const ng = ((g - loG) / (hiG - loG)) * 255;
      const nb = ((b - loB) / (hiB - loB)) * 255;
      r = r * (1 - deFadeStrength) + nr * deFadeStrength;
      g = g * (1 - deFadeStrength) + ng * deFadeStrength;
      b = b * (1 - deFadeStrength) + nb * deFadeStrength;
    }

    // Subtle faded yellow/sepia neutralization + gentle heirloom warmth balance
    r += warmthShift;
    b -= warmthShift * 0.55;

    // Contrast & brightness
    r = (r - 128) * contrastFactor + 128 + brightnessOffset;
    g = (g - 128) * contrastFactor + 128 + brightnessOffset;
    b = (b - 128) * contrastFactor + 128 + brightnessOffset;

    data[i] = clamp(r);
    data[i + 1] = clamp(g);
    data[i + 2] = clamp(b);
  }

  // Light neighborhood noise softening (box blur blend)
  const denoiseMix = (settings.denoise / 100) * 0.45;
  if (denoiseMix > 0.01) {
    const copy = new Uint8ClampedArray(data);
    for (let y = 1; y < height - 1; y += 1) {
      for (let x = 1; x < width - 1; x += 1) {
        const idx = (y * width + x) * 4;
        for (let c = 0; c < 3; c += 1) {
          const avg =
            (copy[idx + c - width * 4] +
              copy[idx + c + width * 4] +
              copy[idx + c - 4] +
              copy[idx + c + 4] +
              copy[idx + c] * 2) /
            6;
          data[idx + c] = clamp(copy[idx + c] * (1 - denoiseMix) + avg * denoiseMix);
        }
      }
    }
  }

  // Subtle unsharp mask for faded face/edge clarity
  const sharpAmount = (settings.sharpen / 100) * 0.9;
  if (sharpAmount > 0.02) {
    const copy = new Uint8ClampedArray(data);
    for (let y = 1; y < height - 1; y += 1) {
      for (let x = 1; x < width - 1; x += 1) {
        const idx = (y * width + x) * 4;
        for (let c = 0; c < 3; c += 1) {
          const laplacian =
            copy[idx + c] * 4 -
            copy[idx + c - width * 4] -
            copy[idx + c + width * 4] -
            copy[idx + c - 4] -
            copy[idx + c + 4];
          data[idx + c] = clamp(copy[idx + c] + laplacian * sharpAmount * 0.35);
        }
      }
    }
  }

  ctx.putImageData(imgData, 0, 0);
  return canvas;
}

export function PhotoRestoreModal({ photo, onClose, onSaveRestored, onShowToast }) {
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const [splitPct, setSplitPct] = useState(50);
  const [restoredDataUrl, setRestoredDataUrl] = useState('');
  const [processing, setProcessing] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const imgRef = useRef(null);
  const canvasRef = useRef(null);

  const runRestore = useCallback((nextSettings) => {
    const img = imgRef.current;
    if (!img || !img.complete || !img.naturalWidth) return;
    setProcessing(true);
    setError('');
    try {
      const canvas = applyRestorationPipeline(img, nextSettings);
      canvasRef.current = canvas;
      setRestoredDataUrl(canvas.toDataURL('image/png'));
    } catch {
      setError('Could not process this image in the browser. It may be from a restricted origin.');
    } finally {
      setProcessing(false);
    }
  }, []);

  useEffect(() => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      imgRef.current = img;
      runRestore(DEFAULT_SETTINGS);
    };
    img.onerror = () => {
      setProcessing(false);
      setError('Unable to load the original photograph for restoration.');
    };
    img.src = photo.imageUrl;
  }, [photo.imageUrl, runRestore]);

  useEffect(() => {
    if (!imgRef.current) return undefined;
    const timer = window.setTimeout(() => runRestore(settings), 90);
    return () => window.clearTimeout(timer);
  }, [settings, runRestore]);

  const handleDownload = () => {
    if (!restoredDataUrl) return;
    const link = document.createElement('a');
    link.href = restoredDataUrl;
    const safeName = (photo.title || 'family-photo').toLowerCase().replace(/[^a-z0-9]+/g, '-');
    link.download = `${safeName}-restored.png`;
    link.click();
    onShowToast?.('Restored photograph downloaded');
  };

  const handleSave = async () => {
    if (!restoredDataUrl || !canvasRef.current) return;
    setSaving(true);
    setError('');
    try {
      let persistedUrl = restoredDataUrl;
      if (photo.backendId && hasAccessToken()) {
        const blob = await new Promise((resolve) =>
          canvasRef.current.toBlob((b) => resolve(b), 'image/png')
        );
        if (blob) {
          const res =
            photo.apiVersion === 'photos'
              ? await sarvamApi.uploadRestoredPhotoV2(photo.backendId, blob, 'restored.png')
              : await sarvamApi.uploadRestoredPhoto(photo.backendId, blob, 'restored.png');
          if (res.ok && res.data?.restored_url) {
            persistedUrl = res.data.restored_url;
          } else if (!res.ok) {
            setError(res.error || 'Could not save restored copy right now.');
          }
        }
      }
      onSaveRestored(photo.id, persistedUrl);
      onShowToast?.('Restored version saved alongside the original');
      onClose();
    } catch {
      setError('Failed to save the restored photograph.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Old Photo Restoration Studio"
    >
      <div className="relative flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-3xl bg-[#FFFDF9] shadow-2xl md:flex-row">
        <button
          type="button"
          onClick={onClose}
          className="absolute right-4 top-4 z-20 flex h-9 w-9 items-center justify-center rounded-full bg-white/95 text-[#3B261C] shadow-md transition hover:bg-[#F3ECE1]"
          aria-label="Close restoration studio"
        >
          <X className="h-4 w-4" />
        </button>

        {/* Interactive Original vs. Restored comparison */}
        <div className="flex flex-1 flex-col justify-center bg-[#2A1F19] p-5">
          <div className="mb-3 flex items-center justify-between text-xs text-[#E8DDD0]">
            <span className="inline-flex items-center gap-1.5 font-medium">
              <Sparkles className="h-3.5 w-3.5 text-[#E8A87C]" />
              Original vs. Restored Comparison
            </span>
            <span>Drag slider to compare</span>
          </div>

          <div className="relative mx-auto aspect-[4/3] w-full max-w-2xl overflow-hidden rounded-2xl bg-[#1D1511]">
            {/* Restored (base layer) */}
            {restoredDataUrl ? (
              <img
                src={restoredDataUrl}
                alt={`Restored ${photo.title}`}
                className="absolute inset-0 h-full w-full object-contain select-none"
              />
            ) : (
              <img
                src={photo.imageUrl}
                alt={photo.title}
                className="absolute inset-0 h-full w-full object-contain opacity-60 select-none"
              />
            )}

            {/* Original clipped overlay */}
            <div
              className="absolute inset-0 overflow-hidden"
              style={{ clipPath: `inset(0 ${100 - splitPct}% 0 0)` }}
            >
              <img
                src={photo.imageUrl}
                alt={`Original ${photo.title}`}
                className="h-full w-full object-contain select-none"
              />
            </div>

            {/* Split handle line */}
            <div
              className="pointer-events-none absolute inset-y-0 w-0.5 bg-white/90 shadow"
              style={{ left: `${splitPct}%` }}
            >
              <div className="absolute left-1/2 top-1/2 flex h-8 w-8 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-white text-[11px] font-bold text-[#3B261C] shadow-md">
                ↔
              </div>
            </div>

            <span className="pointer-events-none absolute left-3 top-3 rounded-full bg-black/60 px-2.5 py-1 text-[11px] font-medium text-white">
              Original
            </span>
            <span className="pointer-events-none absolute right-3 top-3 rounded-full bg-[#C46838]/90 px-2.5 py-1 text-[11px] font-medium text-white">
              Restored
            </span>

            <input
              type="range"
              min={0}
              max={100}
              value={splitPct}
              onChange={(e) => setSplitPct(Number(e.target.value))}
              aria-label="Comparison slider between original and restored photo"
              className="absolute inset-0 h-full w-full cursor-ew-resize opacity-0"
            />

            {processing && (
              <div className="absolute inset-0 flex items-center justify-center bg-black/30">
                <span className="inline-flex items-center gap-2 rounded-full bg-white/95 px-3.5 py-1.5 text-xs font-medium text-[#3B261C]">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[#C46838]" />
                  Restoring tones...
                </span>
              </div>
            )}
          </div>

          {error && (
            <p className="mt-3 rounded-xl bg-[#FDF0EC] px-3 py-2 text-xs text-[#9C4221]">{error}</p>
          )}
        </div>

        {/* Controls panel */}
        <div className="flex w-full flex-col overflow-y-auto p-6 md:w-80">
          <div className="flex items-center gap-2 text-[#5B3A29]">
            <SlidersHorizontal className="h-4 w-4 text-[#C46838]" />
            <h2 className="font-serif text-xl font-semibold text-[#2E1E16]">Restore Old Photo</h2>
          </div>
          <p className="mt-1 text-xs leading-relaxed text-[#7A6356]">
            Pixel-level tone recovery runs directly in your browser. Your original photograph is always preserved untouched.
          </p>

          <div className="mt-5 space-y-4">
            <label className="flex items-center justify-between rounded-xl border border-[#EAE1D5] bg-[#FBF8F3] px-3.5 py-2.5 text-xs font-medium text-[#3B261C]">
              <span>Auto-levels &amp; color cast fix</span>
              <input
                type="checkbox"
                checked={settings.autoLevels}
                onChange={(e) =>
                  setSettings((prev) => ({ ...prev, autoLevels: e.target.checked }))
                }
                className="h-4 w-4 accent-[#C46838]"
              />
            </label>

            {[
              { key: 'deFade', label: 'Fade recovery strength', min: 0, max: 100 },
              { key: 'contrast', label: 'Contrast clarity', min: -20, max: 60 },
              { key: 'brightness', label: 'Exposure lift', min: -30, max: 40 },
              { key: 'warmth', label: 'Warmth balance', min: -40, max: 40 },
              { key: 'denoise', label: 'Grain softening', min: 0, max: 100 },
              { key: 'sharpen', label: 'Edge sharpening', min: 0, max: 100 },
            ].map((ctrl) => (
              <div key={ctrl.key}>
                <div className="mb-1 flex items-center justify-between text-xs text-[#5B3A29]">
                  <span>{ctrl.label}</span>
                  <span className="font-medium text-[#8C7568]">{settings[ctrl.key]}</span>
                </div>
                <input
                  type="range"
                  min={ctrl.min}
                  max={ctrl.max}
                  value={settings[ctrl.key]}
                  onChange={(e) =>
                    setSettings((prev) => ({ ...prev, [ctrl.key]: Number(e.target.value) }))
                  }
                  className="w-full accent-[#C46838]"
                />
              </div>
            ))}
          </div>

          <div className="mt-6 flex flex-col gap-2.5 border-t border-[#EEE6DC] pt-4">
            <button
              type="button"
              onClick={handleSave}
              disabled={saving || processing || !restoredDataUrl}
              className="btn-primary flex w-full items-center justify-center gap-2 py-2.5 text-sm disabled:opacity-60"
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              {saving ? 'Saving...' : 'Save Restored Version'}
            </button>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={handleDownload}
                disabled={!restoredDataUrl}
                className="btn-secondary flex flex-1 items-center justify-center gap-1.5 py-2 text-xs disabled:opacity-60"
              >
                <Download className="h-3.5 w-3.5" />
                Download
              </button>
              <button
                type="button"
                onClick={() => setSettings(DEFAULT_SETTINGS)}
                className="btn-secondary flex flex-1 items-center justify-center gap-1.5 py-2 text-xs"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
