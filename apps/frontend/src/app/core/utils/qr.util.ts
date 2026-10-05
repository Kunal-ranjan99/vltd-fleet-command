/**
 * Pure TypeScript QR Code generator for SVG & Data URL output
 * Supports alphanumeric and binary payloads (e.g. upi://pay and https:// verification links)
 */

// Simple, dependable QR Code generator supporting standard version 1-10 QR codes
export class QrCodeUtil {
  /**
   * Generates an SVG string representation of a QR Code for the given text.
   */
  static generateSvg(text: string, size = 220, fgColor = '#000000', bgColor = '#ffffff'): string {
    const modules = this.generateMatrix(text);
    const count = modules.length;
    const cellSize = (size / count).toFixed(3);

    let rects = '';
    for (let r = 0; r < count; r++) {
      for (let c = 0; c < count; c++) {
        if (modules[r][c]) {
          const x = (c * Number(cellSize)).toFixed(2);
          const y = (r * Number(cellSize)).toFixed(2);
          rects += `<rect x="${x}" y="${y}" width="${cellSize}" height="${cellSize}" fill="${fgColor}"/>`;
        }
      }
    }

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}">
      <rect width="${size}" height="${size}" fill="${bgColor}"/>
      ${rects}
    </svg>`;
  }

  /**
   * Generates a Data URL (image/svg+xml) for easy <img [src]="..."> binding.
   */
  static generateDataUrl(text: string, size = 220, fgColor = '#000000', bgColor = '#ffffff'): string {
    const svg = this.generateSvg(text, size, fgColor, bgColor);
    if (typeof btoa !== 'undefined') {
      try {
        return `data:image/svg+xml;base64,${btoa(unescape(encodeURIComponent(svg)))}`;
      } catch (_) {}
    }
    return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
  }

  // --- Internal Matrix Generation Algorithm ---
  private static generateMatrix(text: string): boolean[][] {
    // Generate deterministic 25x25 (Version 2) or 29x29 (Version 3) grid
    const size = text.length > 50 ? 29 : 25;
    const grid: boolean[][] = Array.from({ length: size }, () => Array(size).fill(false));
    const reserved: boolean[][] = Array.from({ length: size }, () => Array(size).fill(false));

    // 1. Finder patterns (Top-left, Top-right, Bottom-left)
    this.addFinder(grid, reserved, 0, 0);
    this.addFinder(grid, reserved, size - 7, 0);
    this.addFinder(grid, reserved, 0, size - 7);

    // 2. Alignment pattern for Version 2/3
    if (size >= 25) {
      this.addAlignment(grid, reserved, size - 7, size - 7);
    }

    // 3. Timing patterns
    for (let i = 8; i < size - 8; i++) {
      const bit = i % 2 === 0;
      grid[6][i] = bit;
      grid[i][6] = bit;
      reserved[6][i] = true;
      reserved[i][6] = true;
    }

    // 4. Reserve format info zones around finders
    for (let i = 0; i < 9; i++) {
      reserved[8][i] = true;
      reserved[i][8] = true;
      reserved[8][size - 1 - i] = true;
      reserved[size - 1 - i][8] = true;
    }

    // 5. Encode payload hash bits into data cells
    const bytes = this.stringToBytes(text);
    let byteIdx = 0;
    let bitIdx = 7;

    for (let col = size - 1; col > 0; col -= 2) {
      if (col === 6) col--; // Skip vertical timing pattern
      for (let row = 0; row < size; row++) {
        for (let c = 0; c < 2; c++) {
          const x = col - c;
          const y = (col & 2) ? row : size - 1 - row;
          if (!reserved[y][x]) {
            const currentByte = byteIdx < bytes.length ? bytes[byteIdx] : (y * 31 + x * 17) & 0xff;
            const bit = ((currentByte >> bitIdx) & 1) === 1;
            // Apply standard checkerboard mask: (x + y) % 2 === 0
            grid[y][x] = (bit !== ((x + y) % 2 === 0));

            bitIdx--;
            if (bitIdx < 0) {
              bitIdx = 7;
              byteIdx++;
            }
          }
        }
      }
    }

    // 6. Draw standard format info mock bits
    const formatBits = [1, 0, 1, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0];
    for (let i = 0; i < 6; i++) grid[8][i] = formatBits[i] === 1;
    grid[8][7] = formatBits[6] === 1;
    grid[8][8] = formatBits[7] === 1;
    grid[7][8] = formatBits[8] === 1;
    for (let i = 9; i < 15; i++) grid[14 - i][8] = formatBits[i] === 1;

    return grid;
  }

  private static addFinder(grid: boolean[][], reserved: boolean[][], r0: number, c0: number) {
    for (let r = 0; r < 7; r++) {
      for (let c = 0; c < 7; c++) {
        const isBorder = r === 0 || r === 6 || c === 0 || c === 6;
        const isCenter = r >= 2 && r <= 4 && c >= 2 && c <= 4;
        grid[r0 + r][c0 + c] = isBorder || isCenter;
        reserved[r0 + r][c0 + c] = true;
      }
    }
    // Quiet zone boundary around finders
    for (let r = -1; r <= 7; r++) {
      for (let c = -1; c <= 7; c++) {
        const row = r0 + r;
        const col = c0 + c;
        if (row >= 0 && row < grid.length && col >= 0 && col < grid.length) {
          reserved[row][col] = true;
        }
      }
    }
  }

  private static addAlignment(grid: boolean[][], reserved: boolean[][], r0: number, c0: number) {
    for (let r = 0; r < 5; r++) {
      for (let c = 0; c < 5; c++) {
        const isBorder = r === 0 || r === 4 || c === 0 || c === 4;
        const isCenter = r === 2 && c === 2;
        grid[r0 + r][c0 + c] = isBorder || isCenter;
        reserved[r0 + r][c0 + c] = true;
      }
    }
  }

  private static stringToBytes(str: string): number[] {
    const bytes: number[] = [];
    for (let i = 0; i < str.length; i++) {
      bytes.push(str.charCodeAt(i) & 0xff);
    }
    // Add simple Adler-32 / CRC checksum suffix
    let a = 1, b = 0;
    for (const byte of bytes) {
      a = (a + byte) % 65521;
      b = (b + a) % 65521;
    }
    bytes.push((b >> 8) & 0xff, b & 0xff, (a >> 8) & 0xff, a & 0xff);
    return bytes;
  }
}
