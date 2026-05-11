'use client';

import React, { useState, useRef, useEffect, MouseEvent } from 'react';
import ImageUploader from '@/components/ImageUploader';
import { Loader2, Palette, Sparkles, AlertCircle, Crosshair } from 'lucide-react';
import { hexToRgb, rgbToHsl, hslToRgb, RGB, colorDistance } from '@/utils/colorUtils';

interface GeneratedResult {
  id: string;
  name: string;
  hex: string;
  tolerance: number;
  url: string;
}

export default function Home() {
  const [image1, setImage1] = useState<string | null>(null);
  const [image2, setImage2] = useState<string | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [results, setResults] = useState<GeneratedResult[]>([]);
  const [error, setError] = useState<string | null>(null);

  // Recolor settings
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [baseColor, setBaseColor] = useState<RGB | null>(null);
  const [tolerance, setTolerance] = useState<number>(60);
  const [isHoveringCanvas, setIsHoveringCanvas] = useState(false);

  // Draw image 2 to canvas when uploaded
  useEffect(() => {
    if (image2 && canvasRef.current) {
      const img = new Image();
      img.onload = () => {
        const canvas = canvasRef.current!;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          // Set canvas dimensions to match image natural size for accuracy
          canvas.width = img.naturalWidth;
          canvas.height = img.naturalHeight;
          ctx.drawImage(img, 0, 0);
        }
      };
      img.src = image2;
    }
  }, [image2]);

  const handleCanvasClick = (e: MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const rect = canvas.getBoundingClientRect();
    
    // Calculate click coordinates relative to the original image dimensions
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    
    const x = (e.clientX - rect.left) * scaleX;
    const y = (e.clientY - rect.top) * scaleY;

    const ctx = canvas.getContext('2d');
    if (ctx) {
      const pixelData = ctx.getImageData(x, y, 1, 1).data;
      setBaseColor({ r: pixelData[0], g: pixelData[1], b: pixelData[2] });
    }
  };

  const generateSingleCanvas = async (targetHex: string, currentTolerance: number): Promise<string> => {
    if (!image2 || !baseColor) return "";

    const img = new Image();
    img.src = image2;
    await new Promise((resolve) => (img.onload = resolve));

    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return "";

    ctx.drawImage(img, 0, 0);
    const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const data = imgData.data;

    const targetRgb = hexToRgb(targetHex);
    const targetHsl = rgbToHsl(targetRgb.r, targetRgb.g, targetRgb.b);
    const baseHsl = rgbToHsl(baseColor.r, baseColor.g, baseColor.b);

    const feather = 20;

    for (let i = 0; i < data.length; i += 4) {
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const a = data[i + 3];

      if (a === 0) continue;

      const pixelRgb = { r, g, b };
      const dist = colorDistance(pixelRgb, baseColor);

      if (dist <= currentTolerance) {
        let blendFactor = 1.0;
        if (dist > currentTolerance - feather) {
          blendFactor = (currentTolerance - dist) / feather;
          blendFactor = Math.max(0, Math.min(1, blendFactor));
        }

        const pixelHsl = rgbToHsl(r, g, b);
        let newL = pixelHsl.l;

        // Clamp target L to avoid absolute black/white which destroys texture
        const targetL = Math.max(0.08, Math.min(0.92, targetHsl.l));

        if (pixelHsl.l > baseHsl.l) {
          if (1.0 - baseHsl.l > 0.001) {
            newL = targetL + (pixelHsl.l - baseHsl.l) * ((1.0 - targetL) / (1.0 - baseHsl.l));
          } else {
            newL = targetL;
          }
        } else {
          if (baseHsl.l > 0.001) {
            newL = targetL - (baseHsl.l - pixelHsl.l) * (targetL / baseHsl.l);
          } else {
            newL = targetL;
          }
        }

        newL = Math.max(0, Math.min(1, newL));

        // Saturation handling: scale down saturation in dark shadows and bright highlights
        let satFactor = 1.0;
        if (newL < 0.25) {
            satFactor = newL / 0.25; // Smooth fade to 0 in deep shadows
        } else if (newL > 0.75) {
            satFactor = (1.0 - newL) / 0.25; // Smooth fade to 0 in bright highlights
        }
        
        const newS = targetHsl.s * satFactor;

        const newRgb = hslToRgb(targetHsl.h, newS, newL);
        
        data[i] = Math.round(r * (1 - blendFactor) + newRgb.r * blendFactor);
        data[i + 1] = Math.round(g * (1 - blendFactor) + newRgb.g * blendFactor);
        data[i + 2] = Math.round(b * (1 - blendFactor) + newRgb.b * blendFactor);
      }
    }

    ctx.putImageData(imgData, 0, 0);
    return canvas.toDataURL('image/png');
  };

  const processRecolor = async (targetColors: {name: string, hex: string}[]) => {
    if (!image2 || !baseColor) return [];

    const generatedImages: GeneratedResult[] = [];
    for (let i = 0; i < targetColors.length; i++) {
      const color = targetColors[i];
      const url = await generateSingleCanvas(color.hex, tolerance);
      generatedImages.push({
        id: `res-${Date.now()}-${i}`,
        name: color.name,
        hex: color.hex,
        tolerance: tolerance,
        url: url
      });
    }
    return generatedImages;
  };

  const updateIndividualTolerance = async (id: string, newTol: number) => {
    const itemIndex = results.findIndex(r => r.id === id);
    if (itemIndex === -1) return;
    
    const item = results[itemIndex];
    const newUrl = await generateSingleCanvas(item.hex, newTol);
    
    setResults(prev => {
      const newResults = [...prev];
      newResults[itemIndex] = { ...item, tolerance: newTol, url: newUrl };
      return newResults;
    });
  };

  const updateIndividualColor = async (id: string, newHex: string) => {
    const itemIndex = results.findIndex(r => r.id === id);
    if (itemIndex === -1) return;
    
    const item = results[itemIndex];
    
    // Optimizamos: mostramos loader o evitamos renderizado excesivo si es necesario, 
    // pero para un input color el onBlur / onChange suele ser suficiente.
    const newUrl = await generateSingleCanvas(newHex, item.tolerance);
    
    setResults(prev => {
      const newResults = [...prev];
      newResults[itemIndex] = { ...item, hex: newHex, url: newUrl };
      return newResults;
    });
  };

  const handleGenerate = async () => {
    if (!image1 || !image2 || !baseColor) {
      setError("Por favor sube ambas imágenes y haz clic en la Imagen 2 para seleccionar el color a reemplazar.");
      return;
    }

    setIsGenerating(true);
    setError(null);
    setResults([]);

    try {
      // 1. Extraer colores con la API
      const response = await fetch('/api/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ image1 })
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Error extrayendo colores.');
      }

      const colors = data.colors;
      if (!colors || colors.length === 0) {
        throw new Error("No se encontraron colores en la Imagen 1.");
      }

      // 2. Procesar imágenes en local con Canvas
      const recolored = await processRecolor(colors);
      setResults(recolored);

    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Error desconocido.');
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <main className="min-h-screen bg-gradient-to-br from-gray-950 via-gray-900 to-black text-white p-8 font-sans selection:bg-indigo-500/30 pb-20">
      <div className="max-w-6xl mx-auto space-y-12">
        {/* Header */}
        <header className="text-center space-y-4 pt-8">
          <div className="inline-flex items-center justify-center p-3 bg-indigo-500/10 rounded-full mb-4 ring-1 ring-indigo-500/30">
            <Palette className="w-8 h-8 text-indigo-400" />
          </div>
          <h1 className="text-4xl md:text-5xl font-extrabold tracking-tight bg-clip-text text-transparent bg-gradient-to-r from-white via-indigo-200 to-indigo-400">
            Generador de Variaciones (Calco Exacto)
          </h1>
          <p className="text-gray-400 max-w-3xl mx-auto text-lg">
            Extrae los colores de la Imagen 1 usando IA, y reemplaza matemáticamente el color seleccionado de la Imagen 2 conservando resolución, sombras y logos intactos.
          </p>
        </header>

        {/* Upload Section */}
        <section className="grid md:grid-cols-2 gap-8 bg-gray-900/50 p-8 rounded-3xl border border-gray-800 shadow-2xl backdrop-blur-xl">
          <ImageUploader 
            label="Imagen 1: Muestras de Color" 
            description="Sube la imagen de la que extraeremos los colores."
            onImageSelected={setImage1}
            onImageRemoved={() => setImage1(null)}
          />
          
          <div className="space-y-4">
            {!image2 ? (
              <ImageUploader 
                label="Imagen 2: Producto Base (Recomendado PNG)" 
                description="Sube la foto del producto base."
                onImageSelected={setImage2}
                onImageRemoved={() => setImage2(null)}
              />
            ) : (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <label className="text-sm font-semibold text-gray-300">Imagen 2: Selecciona el color a reemplazar</label>
                  <button onClick={() => setImage2(null)} className="text-xs text-red-400 hover:text-red-300">Cambiar imagen</button>
                </div>
                
                <div 
                  className={`relative rounded-xl overflow-hidden border-2 transition-colors cursor-crosshair
                    ${isHoveringCanvas ? 'border-indigo-500' : 'border-gray-700'}
                  `}
                  onMouseEnter={() => setIsHoveringCanvas(true)}
                  onMouseLeave={() => setIsHoveringCanvas(false)}
                >
                  <canvas 
                    ref={canvasRef} 
                    onClick={handleCanvasClick}
                    className="w-full max-h-64 object-contain bg-gray-800/50"
                  />
                  <div className="absolute top-2 left-2 bg-black/70 backdrop-blur px-3 py-1.5 rounded-lg flex items-center gap-2 pointer-events-none text-sm border border-gray-700">
                    <Crosshair size={16} className="text-indigo-400" />
                    <span>Haz clic en la prenda</span>
                  </div>
                </div>

                {/* Color tools */}
                <div className="bg-gray-800/40 border border-gray-700 p-4 rounded-xl space-y-4">
                  <div className="flex items-center gap-4">
                    <div className="flex-1">
                      <p className="text-sm text-gray-400 mb-1">Color seleccionado:</p>
                      <div className="flex items-center gap-3">
                        <div 
                          className="w-10 h-10 rounded-full border-2 border-gray-600 shadow-inner"
                          style={{ backgroundColor: baseColor ? `rgb(${baseColor.r}, ${baseColor.g}, ${baseColor.b})` : 'transparent' }}
                        />
                        <span className="text-sm font-mono text-gray-300">
                          {baseColor ? `RGB(${baseColor.r}, ${baseColor.g}, ${baseColor.b})` : 'Ninguno (Haz clic arriba)'}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div>
                    <div className="flex justify-between text-sm mb-1">
                      <span className="text-gray-400">Tolerancia de reemplazo</span>
                      <span className="text-indigo-400 font-medium">{tolerance}</span>
                    </div>
                    <input 
                      type="range" 
                      min="10" 
                      max="150" 
                      value={tolerance}
                      onChange={(e) => setTolerance(parseInt(e.target.value))}
                      className="w-full h-2 bg-gray-700 rounded-lg appearance-none cursor-pointer accent-indigo-500"
                    />
                    <p className="text-xs text-gray-500 mt-2">
                      Este será el valor inicial para todas las imágenes. Podrás ajustarlo individualmente después.
                    </p>
                  </div>
                </div>
              </div>
            )}
          </div>
        </section>

        {error && (
          <div className="bg-red-500/10 border border-red-500/20 text-red-400 p-4 rounded-xl flex items-center gap-3">
            <AlertCircle className="w-5 h-5 flex-shrink-0" />
            <p>{error}</p>
          </div>
        )}

        {/* Action Button */}
        <div className="flex justify-center">
          <button
            onClick={handleGenerate}
            disabled={isGenerating || !image1 || !image2 || !baseColor}
            className={`
              relative group flex items-center gap-3 px-8 py-4 rounded-full font-bold text-lg transition-all duration-300
              ${isGenerating || !image1 || !image2 || !baseColor
                ? 'bg-gray-800 text-gray-500 cursor-not-allowed' 
                : 'bg-indigo-600 hover:bg-indigo-500 text-white shadow-[0_0_40px_-10px_rgba(99,102,241,0.6)] hover:shadow-[0_0_60px_-15px_rgba(99,102,241,0.8)] hover:-translate-y-1'
              }
            `}
          >
            {isGenerating ? (
              <>
                <Loader2 className="w-6 h-6 animate-spin" />
                <span>Extrayendo y Procesando...</span>
              </>
            ) : (
              <>
                <Sparkles className="w-6 h-6" />
                <span>GENERAR CALCOS</span>
              </>
            )}
          </button>
        </div>

        {/* Results Section */}
        {results.length > 0 && (
          <section className="space-y-8 pt-12 border-t border-gray-800 animate-in fade-in slide-in-from-bottom-8 duration-700">
            <div className="text-center space-y-2">
              <h2 className="text-3xl font-bold">Variaciones Generadas</h2>
              <p className="text-gray-400">Procesadas matemáticamente desde el navegador.</p>
            </div>
            
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {results.map((res) => (
                <ResultCard 
                  key={res.id} 
                  res={res} 
                  onUpdateTolerance={updateIndividualTolerance} 
                  onUpdateColor={updateIndividualColor}
                />
              ))}
            </div>
          </section>
        )}
      </div>
      
      {/* Checkerboard CSS for transparent images */}
      <style dangerouslySetInnerHTML={{__html: `
        .checkerboard {
          background-image: linear-gradient(45deg, #1f2937 25%, transparent 25%), linear-gradient(-45deg, #1f2937 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #1f2937 75%), linear-gradient(-45deg, transparent 75%, #1f2937 75%);
          background-size: 20px 20px;
          background-position: 0 0, 0 10px, 10px -10px, -10px 0px;
        }
      `}} />
    </main>
  );
}

// Componente individual para controlar el slider de tolerancia de cada imagen
function ResultCard({ res, onUpdateTolerance, onUpdateColor }: { res: GeneratedResult, onUpdateTolerance: (id: string, tol: number) => Promise<void>, onUpdateColor: (id: string, hex: string) => Promise<void> }) {
  const [localTol, setLocalTol] = useState(res.tolerance);
  const [localHex, setLocalHex] = useState(res.hex);
  const [isUpdating, setIsUpdating] = useState(false);

  const applyTolerance = async () => {
    if (localTol === res.tolerance) return;
    setIsUpdating(true);
    await onUpdateTolerance(res.id, localTol);
    setIsUpdating(false);
  };

  const handleColorChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setLocalHex(e.target.value);
  };

  const applyColor = async () => {
    if (localHex === res.hex) return;
    setIsUpdating(true);
    await onUpdateColor(res.id, localHex);
    setIsUpdating(false);
  };

  return (
    <div className="group relative rounded-2xl overflow-hidden border border-gray-800 bg-gray-900 shadow-xl transition-all hover:border-indigo-500/50">
      <div className="aspect-square relative flex items-center justify-center p-4 bg-gray-800/30 checkerboard">
        {isUpdating && (
          <div className="absolute inset-0 bg-black/50 z-10 flex items-center justify-center backdrop-blur-sm">
            <Loader2 className="w-8 h-8 animate-spin text-white" />
          </div>
        )}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img 
          src={res.url} 
          alt={`Resultado ${res.name}`} 
          className="max-w-full max-h-full object-contain drop-shadow-xl"
        />
      </div>
      
      <div className="p-4 bg-gray-900 border-t border-gray-800 space-y-3">
        <div className="flex justify-between items-center text-sm">
          <div className="flex items-center gap-2">
            <input 
              type="color" 
              value={localHex}
              onChange={handleColorChange}
              onBlur={applyColor}
              title="Haz clic para ajustar el color exacto"
              className="w-7 h-7 rounded cursor-pointer border-0 p-0 bg-transparent"
            />
            <span className="text-gray-400 font-medium">{res.name}</span>
          </div>
          <span className="text-indigo-400">Tol: {localTol}</span>
        </div>
        <input 
          type="range" 
          min="10" 
          max="150" 
          value={localTol}
          onChange={(e) => setLocalTol(parseInt(e.target.value))}
          onPointerUp={applyTolerance}
          className="w-full h-1.5 bg-gray-700 rounded-lg appearance-none cursor-pointer accent-indigo-500"
        />
        <a 
          href={res.url} 
          download={`variacion-${res.name.toLowerCase().replace(/\s+/g, '-')}.png`}
          className="block w-full py-2 mt-2 bg-indigo-600 hover:bg-indigo-500 text-center rounded-lg font-medium text-sm transition-colors"
        >
          Descargar PNG HD
        </a>
      </div>
    </div>
  );
}
