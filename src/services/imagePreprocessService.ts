export interface PreprocessedPageImage {
  enhancedDataUrl: string;
  base64: string;
  mimeType: "image/jpeg";
  width: number;
  height: number;
  detectedSkewDeg: number;
  meanBrightness: number;
  adjustmentsAr: string[];
  isTooBlank: boolean;
}

function loadImageElement(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("تعذّر فتح الصورة"));
    };
    img.src = url;
  });
}

function estimateSkewAngle(
  gray: Uint8Array,
  w: number,
  h: number
): number {
  let bestAngle = 0;
  let bestScore = -1;
  const cx = w / 2;
  const cy = h / 2;

  for (let deg = -7; deg <= 7; deg += 1) {
    const rad = (deg * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const rowSums = new Float64Array(h);

    for (let y = 0; y < h; y += 2) {
      let sum = 0;
      const dy = y - cy;
      for (let x = 0; x < w; x += 2) {
        const dx = x - cx;
        const sx = Math.round(dx * cos + dy * sin + cx);
        const sy = Math.round(-dx * sin + dy * cos + cy);
        if (sx >= 0 && sx < w && sy >= 0 && sy < h) {
          sum += 255 - gray[sy * w + sx];
        }
      }
      rowSums[y] = sum;
    }

    let variance = 0;
    for (let y = 2; y < h; y += 2) {
      const diff = rowSums[y] - rowSums[y - 2];
      variance += diff * diff;
    }
    if (variance > bestScore) {
      bestScore = variance;
      bestAngle = deg;
    }
  }

  return bestAngle;
}

export async function preprocessPageImage(
  file: File
): Promise<PreprocessedPageImage> {
  const img = await loadImageElement(file);
  const maxDim = 1350;
  const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
  const width = Math.max(120, Math.round((img.width || 800) * scale));
  const height = Math.max(120, Math.round((img.height || 600) * scale));

  // Step 1: Draw onto working canvas and measure skew on small thumbnail
  const thumbCanvas = document.createElement("canvas");
  const thumbW = 240;
  const thumbH = Math.max(120, Math.round((height / width) * thumbW));
  thumbCanvas.width = thumbW;
  thumbCanvas.height = thumbH;
  const tCtx = thumbCanvas.getContext("2d");
  let detectedSkewDeg = 0;

  if (tCtx) {
    tCtx.fillStyle = "#ffffff";
    tCtx.fillRect(0, 0, thumbW, thumbH);
    tCtx.drawImage(img, 0, 0, thumbW, thumbH);
    const tData = tCtx.getImageData(0, 0, thumbW, thumbH).data;
    const gray = new Uint8Array(thumbW * thumbH);
    for (let i = 0; i < thumbW * thumbH; i++) {
      const idx = i * 4;
      gray[i] = Math.round(
        0.299 * tData[idx] + 0.587 * tData[idx + 1] + 0.114 * tData[idx + 2]
      );
    }
    detectedSkewDeg = estimateSkewAngle(gray, thumbW, thumbH);
  }

  // Step 2: Deskew onto main canvas
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("تعذّر تجهيز الصورة");
  }

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, width, height);

  const adjustmentsAr: string[] = [];
  if (Math.abs(detectedSkewDeg) >= 2) {
    ctx.save();
    ctx.translate(width / 2, height / 2);
    ctx.rotate((-detectedSkewDeg * Math.PI) / 180);
    ctx.drawImage(img, -width / 2, -height / 2, width, height);
    ctx.restore();
    adjustmentsAr.push(`تم تعديل ميلان الصفحة (${Math.abs(detectedSkewDeg)}°)`);
  } else {
    ctx.drawImage(img, 0, 0, width, height);
  }

  // Step 3: Auto-brightness & adaptive contrast stretch
  const imageData = ctx.getImageData(0, 0, width, height);
  const data = imageData.data;
  const hist = new Uint32Array(256);
  let totalLum = 0;
  const pixelCount = width * height;

  for (let i = 0; i < data.length; i += 4) {
    const lum = Math.min(
      255,
      Math.max(0, Math.round(0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]))
    );
    hist[lum]++;
    totalLum += lum;
  }

  const meanBrightness = Math.round(totalLum / Math.max(1, pixelCount));

  // Find 3rd and 96th percentiles for clean contrast stretching
  let acc = 0;
  let lowP = 0;
  let highP = 255;
  const lowTarget = pixelCount * 0.03;
  const highTarget = pixelCount * 0.96;

  for (let v = 0; v < 256; v++) {
    acc += hist[v];
    if (acc >= lowTarget && lowP === 0) lowP = v;
    if (acc >= highTarget) {
      highP = v;
      break;
    }
  }

  const range = Math.max(32, highP - lowP);
  const isDark = meanBrightness < 130;
  const gamma = isDark ? 0.78 : 0.92;

  for (let i = 0; i < data.length; i += 4) {
    for (let c = 0; c < 3; c++) {
      let val = ((data[i + c] - lowP) / range) * 255;
      val = Math.min(255, Math.max(0, val));
      val = 255 * Math.pow(val / 255, gamma);
      data[i + c] = Math.min(255, Math.max(0, Math.round(val)));
    }
  }

  ctx.putImageData(imageData, 0, 0);

  if (isDark) {
    adjustmentsAr.push("تم رفع إضاءة الصورة الداكنة تلقائياً");
  }
  adjustmentsAr.push("تم تحسين التباين ووضوح الحروف");

  // Check if the image is virtually blank / uniform color
  const isTooBlank = highP - lowP < 10;

  const enhancedDataUrl = canvas.toDataURL("image/jpeg", 0.88);
  const base64 = enhancedDataUrl.split(",")[1] || "";

  return {
    enhancedDataUrl,
    base64,
    mimeType: "image/jpeg",
    width,
    height,
    detectedSkewDeg,
    meanBrightness,
    adjustmentsAr,
    isTooBlank,
  };
}
