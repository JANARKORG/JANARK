// Compile the supplied JanarkNLogo vectors for browser and native asset catalogs.
// Run from repository root with node scripts/build-brand.mjs [--check].
import { readFile, writeFile } from "node:fs/promises";
import sharp from "sharp";
import assert from "node:assert/strict";

const web = "apps/web/";
const logos = web + "public/logo/";
const android = "apps/android/app/src/main/res/";
const ios = "apps/ios/Janark/Assets.xcassets/";
const navy = "#0b1d45";
const check = process.argv.includes("--check");

async function save(path, bytes) {
  if (check) assert.ok(bytes.equals(await readFile(path)), "Stale asset " + path);
  else await writeFile(path, bytes);
}

async function render(variant, size, background, scale = 1) {
  const side = Math.round(size * scale);
  const inset = Math.floor((size - side) / 2);
  const rest = size - inset - side;
  let image = sharp(logos + "JanarkNLogo" + variant + ".svg", { density: 576 })
    .resize(side, side);
  if (side < size) image = image.extend({
    top: inset, left: inset, right: rest, bottom: rest,
    background: { r: 0, g: 0, b: 0, alpha: 0 },
  });
  if (background) image = image.flatten({ background }).removeAlpha();
  return image.png().toBuffer();
}

await save(logos + "janark.png", await render("BlueTrans", 1024));
await save(logos + "janark-solid.png", await render("White", 1254, navy, 0.78));
// Turbopack requires a true RGBA PNG inside a 32-bit ICO, even when opaque.
const favicon = await sharp(await render("SmallWhite", 32, navy))
  .ensureAlpha().png({ palette: false }).toBuffer();
await save(logos + "janark-favicon.png", await render("SmallWhite", 64, navy));
await save(web + "src/app/icon.png", favicon);
await save(web + "src/app/apple-icon.png", await render("White", 180, navy, 0.78));

// ICO directory with a single embedded PNG.
const header = Buffer.from([0,0,1,0,1,0,32,32,0,0,1,0,32,0,0,0,0,0,22,0,0,0]);
header.writeUInt32LE(favicon.length, 14);
for (const dir of ["public/", "src/app/"]) {
  const path = web + dir + "favicon.ico";
  await save(path, Buffer.concat([header, favicon]));
  const ico = await readFile(path);
  const png = ico.subarray(ico.readUInt32LE(18));
  assert.equal(png.length, ico.readUInt32LE(14));
  assert.equal(png[24], 8, path + " requires 8 bits per channel");
  assert.equal(png[25], 6, path + " requires RGBA PNG colour type 6");
  assert.equal((await sharp(png).metadata()).channels, 4);
}

for (const [name, variant, suffix] of [
  ["JanarkLogo", "BlueTrans", ""],
  ["JanarkLogoWhite", "White", "_white"],
  ["JanarkLogoSmall", "BlueTrans", "_small"],
  ["JanarkLogoSmallWhite", "White", "_small_white"],
]) {
  const bytes = await render(variant, 384);
  const file = "janark_logo" + suffix + ".png";
  await save(ios + name + ".imageset/" + file, bytes);
  await save(android + "drawable/" + file, bytes);
}
await save(ios + "AppIcon.appiconset/JanarkNLogo.png", await render("White", 1024, navy, 0.78));
await save(android + "drawable/janark_launcher.png", await render("White", 432, null, 0.62));
await save(android + "drawable/janark_logo_solid.png", await render("White", 384, navy, 0.78));
for (const suffix of ["", "_round"]) {
  await save(android + "mipmap-xxxhdpi/ic_launcher" + suffix + ".png",
    await render("White", 192, navy, 0.78));
}
