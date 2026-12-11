// Still Good! The Yogurt's 3 A.M. Protest — entry program.
//
// The fridge at 3 a.m., from the yogurt's side of the shelf. The cup is two
// days past the date printed on its own foil lid (BEST BEFORE DEC 09, and
// the morning it was made it is already Dec 11), so it holds up a
// hand-lettered cardboard sign — STILL GOOD — under the warm fridge bulb,
// wide pleading eyes, a bead of condensation for a sweat drop, the milk
// carton dozing on the shelf behind it.
//
// What this program does: it takes the one AI-generated picture shipped in
// this repository (yogurt.jpg) and writes it, byte for byte, to
// <output-dir>/entry.png. <output-dir> comes from $MAKEFUN_OUTPUT_DIR and
// falls back to /output. Nothing is fetched, nothing is random, nothing
// depends on an argument, so running it twice writes the same file twice.
//
// The house gate wants /output/entry.png to be a whole PNG or JPEG of at
// most 1,048,576 bytes and at most 1024 by 1024 pixels. yogurt.jpg is a
// 1024x1024 JPEG of 183,832 bytes, inside every cap. The program checks
// the caps twice — once on the source bytes, once on the bytes it just
// wrote — and stops with a plain error message instead of a half entry
// if either check fails.

import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const BYTE_CAP = 1_048_576;
const SIDE_CAP = 1024;

type Size = { width: number; height: number };

// Everything wrong with a candidate file, collected up front so one run
// reports all of the problems instead of stopping at the first.
function gateProblems(bytes: Buffer): string[] {
  const problems: string[] = [];
  if (bytes.length > BYTE_CAP) {
    problems.push(`yogurt.jpg is ${bytes.length} bytes, over the 1,048,576 byte cap`);
  }
  const size = jpegSize(bytes);
  if (size === null) {
    problems.push("yogurt.jpg has no JPEG Start-of-Frame marker to read a size from");
  } else if (size.width > SIDE_CAP || size.height > SIDE_CAP) {
    problems.push(`yogurt.jpg is ${size.width}x${size.height}, over the 1024x1024 cap`);
  }
  return problems;
}

function isFrameMarker(marker: number): boolean {
  // Frame markers live at C0-CF, skipping the Huffman (C4), arithmetic
  // (C8) and restart (CC) markers, which carry no dimensions.
  return marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;
}

// Walk the JPEG markers until the Start-of-Frame one gives up the size.
// Returns null instead of throwing: the caller decides how to complain.
function jpegSize(buf: Buffer): Size | null {
  if (buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8 || buf[2] !== 0xff) {
    return null;
  }
  let cursor = 2;
  while (cursor + 9 < buf.length) {
    if (buf[cursor] !== 0xff) return null;
    const marker = buf[cursor + 1];
    const span = buf.readUInt16BE(cursor + 2);
    if (isFrameMarker(marker)) {
      return { height: buf.readUInt16BE(cursor + 5), width: buf.readUInt16BE(cursor + 7) };
    }
    cursor += 2 + span;
  }
  return null;
}

function outputDir(): string {
  const envDir = process.env.MAKEFUN_OUTPUT_DIR?.trim();
  return envDir ? envDir : "/output";
}

function abort(problems: string[]): never {
  for (const problem of problems) console.error(`error: ${problem}`);
  process.exit(1);
}

// Read back the file just written and make sure it is still the same whole
// JPEG, still inside the caps. The gate grades the file on disk, so this
// second look is the one that counts.
function confirmWritten(target: string, expected: Buffer): Size {
  const onDisk = readFileSync(target);
  const problems: string[] = [];
  if (!onDisk.equals(expected)) problems.push("written entry.png differs from yogurt.jpg");
  if (statSync(target).size !== expected.length) {
    problems.push(`wrote ${statSync(target).size} bytes but expected ${expected.length}`);
  }
  const size = jpegSize(onDisk);
  if (size === null) problems.push("written entry.png has no JPEG Start-of-Frame marker");
  if (problems.length > 0) abort(problems);
  return size as Size;
}

function main(): void {
  const here = dirname(fileURLToPath(import.meta.url));
  const sourcePath = join(here, "yogurt.jpg");
  if (!existsSync(sourcePath)) abort([`missing image file: ${sourcePath}`]);

  const bytes = readFileSync(sourcePath);
  const problems = gateProblems(bytes);
  if (problems.length > 0) abort(problems);
  const size = jpegSize(bytes) as Size;

  const dir = outputDir();
  mkdirSync(dir, { recursive: true });
  const target = join(dir, "entry.png");
  writeFileSync(target, bytes);
  const confirmed = confirmWritten(target, bytes);
  if (confirmed.width !== size.width || confirmed.height !== size.height) {
    abort([`written entry.png is ${confirmed.width}x${confirmed.height}, expected ${size.width}x${size.height}`]);
  }

  console.log(`wrote ${target} (${size.width}x${size.height} JPEG, ${bytes.length} bytes)`);
}

main();
