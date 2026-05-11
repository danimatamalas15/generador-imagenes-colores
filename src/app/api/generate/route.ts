import { NextResponse } from 'next/server';
import OpenAI from 'openai';

export const maxDuration = 60;

export async function POST(request: Request) {
  try {
    const openai = new OpenAI({
      apiKey: process.env.OPENAI_API_KEY || 'dummy_key_to_prevent_build_error',
    });

    const { image1 } = await request.json();

    if (!image1) {
      return NextResponse.json({ error: 'Falta la imagen 1 (muestras de color)' }, { status: 400 });
    }

    const colorsPrompt = `
      Analiza esta imagen detalladamente. La imagen muestra un catálogo de prendas de ropa con diferentes colores.
      Debes extraer el color REAL de cada prenda muestreando visualmente los píxeles de la tela (el color principal de la prenda en una zona con luz neutra), NO te bases en el nombre escrito.
      Si hay un color negro, no devuelvas #000000, devuelve el gris oscuro real de la tela (ej. #222222).
      INSTRUCCIÓN ESPECIAL SOLO PARA EL VERDE: Si hay un color verde (como "Fog green"), es crucial que devuelvas su tono oliva oscuro/desaturado exacto (ej. #6b755c) y no un verde brillante. El resto de colores deben mantener su viveza natural.
      Devuelve un JSON estrictamente con el siguiente formato:
      {
        "colors": [
          {
            "name": "string", // Nombre del color (puedes usar el texto de la imagen si lo hay)
            "hex": "string", // Código HEX EXACTO extraído visualmente de la tela de la prenda
            "is_dark": boolean // true si es un color oscuro, false si es claro
          }
        ]
      }
      Solo devuelve el JSON, sin markdown, sin backticks y sin texto adicional.
    `;

    const colorsResponse = await openai.chat.completions.create({
      model: "gpt-4o",
      messages: [
        {
          role: "user",
          content: [
            { type: "text", text: colorsPrompt },
            { type: "image_url", image_url: { url: image1 } },
          ],
        },
      ],
      max_tokens: 1000,
    });

    let colorsDataText = colorsResponse.choices[0].message.content || "{}";
    colorsDataText = colorsDataText.replace(/```json/g, '').replace(/```/g, '').trim();
    const colorsData = JSON.parse(colorsDataText);
    const colorsList = colorsData.colors || [];
    
    if (colorsList.length === 0) {
      return NextResponse.json({ error: 'No se encontraron colores en la Imagen 1.' }, { status: 400 });
    }

    return NextResponse.json({ colors: colorsList });

  } catch (error: unknown) {
    console.error("Error extracting colors:", error);
    const message = error instanceof Error ? error.message : 'Internal server error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
