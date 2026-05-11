export interface HSL {
  h: number;
  s: number;
  l: number;
}

export interface RGB {
  r: number;
  g: number;
  b: number;
}

// Convert HEX to RGB
export function hexToRgb(hex: string): RGB {
  // Expand shorthand form (e.g. "03F") to full form (e.g. "0033FF")
  const shorthandRegex = /^#?([a-f\d])([a-f\d])([a-f\d])$/i;
  hex = hex.replace(shorthandRegex, (m, r, g, b) => {
    return r + r + g + g + b + b;
  });

  const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  return result ? {
    r: parseInt(result[1], 16),
    g: parseInt(result[2], 16),
    b: parseInt(result[3], 16)
  } : { r: 0, g: 0, b: 0 };
}

// Convert RGB to HSL
export function rgbToHsl(r: number, g: number, b: number): HSL {
  r /= 255;
  g /= 255;
  b /= 255;

  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let h = 0, s = 0;
  const l = (max + min) / 2;

  if (max === min) {
    h = s = 0; // achromatic
  } else {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);

    switch (max) {
      case r: h = (g - b) / d + (g < b ? 6 : 0); break;
      case g: h = (b - r) / d + 2; break;
      case b: h = (r - g) / d + 4; break;
    }

    h /= 6;
  }

  return { h, s, l };
}

// Convert HSL to RGB
export function hslToRgb(h: number, s: number, l: number): RGB {
  let r, g, b;

  if (s === 0) {
    r = g = b = l; // achromatic
  } else {
    const hue2rgb = (p: number, q: number, t: number) => {
      if (t < 0) t += 1;
      if (t > 1) t -= 1;
      if (t < 1 / 6) return p + (q - p) * 6 * t;
      if (t < 1 / 2) return q;
      if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
      return p;
    };

    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;

    r = hue2rgb(p, q, h + 1 / 3);
    g = hue2rgb(p, q, h);
    b = hue2rgb(p, q, h - 1 / 3);
  }

  return {
    r: Math.round(r * 255),
    g: Math.round(g * 255),
    b: Math.round(b * 255)
  };
}

// Calculate color distance (using YUV space with less weight on Luminance to group shadows better)
export function colorDistance(c1: RGB, c2: RGB): number {
  const y1 = 0.299 * c1.r + 0.587 * c1.g + 0.114 * c1.b;
  const u1 = -0.147 * c1.r - 0.289 * c1.g + 0.436 * c1.b;
  const v1 = 0.615 * c1.r - 0.515 * c1.g - 0.100 * c1.b;

  const y2 = 0.299 * c2.r + 0.587 * c2.g + 0.114 * c2.b;
  const u2 = -0.147 * c2.r - 0.289 * c2.g + 0.436 * c2.b;
  const v2 = 0.615 * c2.r - 0.515 * c2.g - 0.100 * c2.b;

  const dy = y1 - y2;
  const du = u1 - u2;
  const dv = v1 - v2;

  // We weight Luma (dy) at 0.4 so shadows of the same hue don't require huge tolerance
  return Math.sqrt(
    Math.pow(dy * 0.4, 2) + 
    Math.pow(du, 2) + 
    Math.pow(dv, 2)
  );
}
