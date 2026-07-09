import { PDFParse } from 'pdf-parse';

const MAX_EXTRACTED_TEXT_LENGTH = 12_000;

export async function extractTextFromPdfBuffer(buffer: Buffer) {
  const parser = new PDFParse({ data: buffer });

  try {
    const result = await parser.getText();
    return result.text.trim().slice(0, MAX_EXTRACTED_TEXT_LENGTH);
  } finally {
    await parser.destroy();
  }
}
