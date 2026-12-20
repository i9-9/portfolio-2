import { NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';

const IMAGE_EXTENSIONS = new Set(['.png', '.jpg', '.jpeg', '.gif', '.webp', '.svg']);

export async function GET() {
  try {
    const dgPath = path.join(process.cwd(), 'public', 'dg');

    if (!fs.existsSync(dgPath)) {
      return NextResponse.json({ images: [] });
    }

    const imageFiles = fs
      .readdirSync(dgPath, { withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => entry.name)
      .filter((file) => IMAGE_EXTENSIONS.has(path.extname(file).toLowerCase()));

    // Files are numbered (01_name.jpg): keep that order.
    const ordered = imageFiles.sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));

    return NextResponse.json({ images: ordered });
  } catch (error) {
    console.error('Error reading graphics images:', error);
    return NextResponse.json({ images: [] }, { status: 500 });
  }
}
