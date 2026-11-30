import { mkdir, readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { sweetoCheckoutStock, sweetoPassStock } from "../src/guest-api/wallet-stamp-sheet.ts";

const assets = new URL("../src/guest-api/wallet-assets/", import.meta.url);
const guest = new URL("../public/assets/sweeto/pass-strips/", import.meta.url);
const edge = "#315b4b";
const strip = {
  name: "strip", width: 375, height: 144, stampTop: 72, stampBottom: 144,
  numberX: 19, baseline: 62, fruitTransform: "translate(283 2) scale(.82)",
};
// Wallet overlays the logo and card type at the top and the QR below the stamps.
// The extra horizontal inset also accommodates aspect-fill cropping on iPhone.
const poster = {
  name: "artwork", width: 358, height: 448, stampTop: 139, stampBottom: 203,
  numberX: 34, baseline: 127, fruitTransform: "translate(216 31) scale(1.20)",
};
const counts = [0, 1, 2, 3, 4, 5, 6];
// Outlines from the original card's Anton font (packages/brand/fonts/Anton.ttf).
const glyphs = {
  "0": ["M506 -16Q283 -16 161.5 109.0Q40 234 40 469V1263Q40 1511 155.5 1643.5Q271 1776 506 1776Q742 1776 857.0 1643.5Q972 1511 972 1263V469Q972 234 851.0 109.0Q730 -16 506 -16ZM506 308Q547 308 570.0 345.0Q593 382 593 428V1297Q593 1359 579.5 1405.5Q566 1452 506 1452Q446 1452 432.5 1405.5Q419 1359 419 1297V428Q419 382 442.5 345.0Q466 308 506 308Z", 1012],
  "1": ["M243 0V1356Q207 1313 144.0 1286.5Q81 1260 25 1260V1541Q78 1549 139.0 1575.5Q200 1602 252.5 1648.5Q305 1695 333 1761H616V0Z", 677],
  "2": ["M62 0V84Q62 215 102.5 319.5Q143 424 207.0 513.5Q271 603 342 689Q411 773 473.5 861.5Q536 950 575.5 1053.5Q615 1157 615 1286Q615 1348 596.5 1392.5Q578 1437 520 1437Q432 1437 432 1280V1065H62Q61 1088 59.5 1117.0Q58 1146 58 1173Q58 1363 98.0 1495.5Q138 1628 239.5 1697.5Q341 1767 525 1767Q744 1767 865.5 1644.0Q987 1521 987 1293Q987 1138 947.0 1021.5Q907 905 841.0 809.5Q775 714 696 619Q640 552 587.5 482.0Q535 412 495 332H975V0Z", 1012],
  "3": ["M484 -20Q251 -20 145.0 103.0Q39 226 39 474V658H400V473Q400 403 417.5 354.5Q435 306 496 306Q558 306 575.0 358.5Q592 411 592 530V574Q592 665 561.5 733.0Q531 801 442 801Q431 801 422.5 800.5Q414 800 408 799V1115Q499 1115 547.0 1155.5Q595 1196 595 1291Q595 1440 509 1440Q453 1440 433.5 1396.5Q414 1353 414 1286V1233H50Q49 1245 48.5 1262.0Q48 1279 48 1295Q48 1537 161.0 1650.0Q274 1763 507 1763Q957 1763 957 1295Q957 1165 922.0 1080.5Q887 996 792 962Q867 926 903.0 870.0Q939 814 950.0 731.0Q961 648 961 530Q961 266 850.5 123.0Q740 -20 484 -20Z", 1012],
  "4": ["M540 -1V278H18V553L351 1761H899V572H993V278H899V-1ZM332 572H540V1459Z", 1012],
  "5": ["M506 -25Q303 -25 174.5 75.5Q46 176 46 384V646H412V495Q412 448 417.5 404.0Q423 360 443.0 332.0Q463 304 506 304Q563 304 581.0 342.5Q599 381 599 441V787Q599 830 593.5 872.0Q588 914 569.0 942.0Q550 970 508 970Q408 970 408 825H85V1761H924V1431H419V1183Q445 1215 489.5 1239.5Q534 1264 594 1264Q714 1264 789.5 1218.0Q865 1172 905.5 1090.0Q946 1008 961.5 900.0Q977 792 977 668Q977 509 960.5 381.5Q944 254 895.5 163.0Q847 72 753.5 23.5Q660 -25 506 -25Z", 1012],
  "6": ["M529 -16Q346 -16 242.5 46.5Q139 109 96.5 235.0Q54 361 54 549V1025Q54 1208 69.5 1348.0Q85 1488 134.0 1583.0Q183 1678 280.0 1727.0Q377 1776 539 1776Q650 1776 746.0 1737.5Q842 1699 901.0 1622.5Q960 1546 960 1431V1241H621V1277Q621 1321 616.5 1365.0Q612 1409 594.0 1438.0Q576 1467 533 1467Q474 1467 451.0 1434.5Q428 1402 428 1341V988Q453 1035 503.0 1063.5Q553 1092 625 1092Q771 1092 849.5 1033.5Q928 975 958.0 859.0Q988 743 988 569Q988 393 945.0 261.5Q902 130 801.5 57.0Q701 -16 529 -16ZM516 308Q578 308 590.0 360.5Q602 413 602 495V637Q602 781 521 781Q428 781 428 656V438Q428 308 516 308Z", 1012],
  "/": ["M29 0 439 1767H803L392 0Z", 830],
};
const corner = 18;
const edgeDepth = 3;
const sealPng = await readFile(new URL("../packages/motion/sweeto-pass/runtime/sweeto-pass-settled.png", import.meta.url));
const sealImage = `data:image/png;base64,${sealPng.toString("base64")}`;
function counter(count, left, baseline) {
  const path = (c, x, size, fill) => `<path transform="translate(${x},${baseline}) scale(${size},${-size})" fill="${fill}" d="${glyphs[c][0]}"/>`;
  const size = 0.029;
  const after = left + glyphs["6"][1] * size + 5;
  return path(count, left, size, "#fff6e6") + path("/", after, .017, "#f8ae73") +
    path("6", after + glyphs["/"][1] * .017 + 4, .017, "#f8ae73");
}
const gift = '<path d="M-7 0h14v8H-7zM-8.5-4h17v4h-17zM0-4v12M0-4c-1-6-6-8-7-4-1 3 3 4 7 4 4 0 8-1 7-4-1-4-6-2-7 4Z" fill="none" stroke="#123c2d" stroke-width="1.9" stroke-linejoin="round"/>';
function stamp(index, earned) {
  const x = 40 + index * 59;
  if (earned) return `<image x="${x-20}" y="88" width="40" height="40" href="${sealImage}"/>`;
  const last = index === 5;
  const ring = last ? '<circle r="18.5" fill="#fff6e6" stroke="#123c2d" stroke-width="1.5"/>'
    : '<circle r="18.5" fill="none" stroke="#718166" stroke-width="1.05" stroke-dasharray="2.2 3"/>';
  const icon = last ? gift : `<text y="5.3" text-anchor="middle" font-family="Arial" font-weight="bold" font-size="15" fill="#123c2d">${index + 1}</text>`;
  return `<g transform="translate(${x},108)">${ring}${icon}</g>`;
}
function banner(count, layout) {
  const { width, height, stampTop, stampBottom, baseline, fruitTransform } = layout;
  // 322 × 203 has the same proportions as the physical-size card in the App Clip.
  const inset = layout === poster ? 18 : 0;
  const radius = layout === poster ? 19 : corner;
  const rowScale = layout === poster ? .89 : 1;
  const rowY = (stampTop + stampBottom) / 2;
  const stock = (bottom, fill) =>
    `<path d="M${inset} ${stampTop} H${width-inset} V${bottom-radius} q0 ${radius} -${radius} ${radius} H${inset+radius} Q${inset} ${bottom} ${inset} ${bottom-radius} Z" fill="${fill}"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
    <rect width="${width}" height="${height}" fill="${layout === poster ? sweetoCheckoutStock : sweetoPassStock}"/>
    <path d="M${inset} ${stampTop} V${radius} Q${inset} 0 ${inset+radius} 0 H${width-inset-radius} Q${width-inset} 0 ${width-inset} ${radius} V${stampTop} Z" fill="${sweetoPassStock}"/>
    <g transform="${fruitTransform} rotate(14 41 44)" fill="none" stroke="#557955" stroke-width="1">
      <path d="M55 23Q57 6 75 3Q77 20 55 23ZM49 18C63 12 70 24 67 44C66 66 66 79 42 83C21 88 6 78 8 63C9 43 34 28 49 18ZM50 29C59 24 57 38 55 51C53 62 53 70 38 73C27 75 19 70 20 62C22 50 38 37 50 29Z"/>
      <rect x="34" y="45" width="7" height="7" rx="2"/><rect x="45" y="50" width="7" height="7" rx="2"/><rect x="25" y="58" width="7" height="7" rx="2"/>
      <g fill="#557955" stroke="none">${[[43,39],[49,44],[39,54],[35,59],[42,63],[34,66]].map(([x,y]) => `<rect x="${x}" y="${y}" width="3.5" height="3.5" rx=".9"/>`).join("")}</g>
    </g>
    ${counter(count, layout.numberX, baseline)}
    ${layout === poster ? stock(stampBottom, "#ffd3a4") : stock(stampBottom, edge) + stock(stampBottom - edgeDepth, "#ffd3a4")}
    <g transform="translate(${width / 2} ${rowY}) scale(${rowScale}) translate(-187.5 -108)">${Array.from({length:6},(_,i)=>stamp(i,i<count)).join("")}</g>
  </svg>`;
}

// Rasterize the paths at twice the target density before downsampling. This keeps
// partial coverage at curved edges, including the small seeds and outlined gift.
async function renderArtwork(layout, count, scale) {
  const {data, info} = await sharp(Buffer.from(banner(count, layout)), {density: 144 * scale})
    .removeAlpha().raw().toBuffer({resolveWithObject: true});
  return sharp(data, {raw: info})
    .resize(layout.width * scale, layout.height * scale, {kernel: "lanczos3"})
    .png({palette: true, colours: 256, dither: 0, compressionLevel: 9, adaptiveFiltering: true})
    .toBuffer();
}

async function guestRow(artwork, count) {
  // The App Clip and web clip their own corners. The interior is the actual 2x Wallet strip.
  const scale = 2;
  const {width, height, stampTop} = strip;
  const tile = {create: {width: corner * scale, height: corner * scale, channels: 3, background: "#ffd3a4"}};
  const bottom = (height - stampTop - corner - edgeDepth) * scale;
  const base = {create: {width: width * scale, height: edgeDepth * scale, channels: 3, background: "#ffd3a4"}};
  await sharp(artwork)
    .extract({left: 0, top: stampTop * scale, width: width * scale, height: (height - stampTop) * scale})
    .composite([{input: tile, left: 0, top: bottom}, {input: tile, left: (width - corner) * scale, top: bottom},
      {input: base, left: 0, top: (height - stampTop - edgeDepth) * scale}])
    .png({compressionLevel: 9}).toFile(fileURLToPath(new URL(`${count}.png`, guest)));
}

await mkdir(guest, {recursive: true});
for (const layout of [strip, poster]) {
  for (const scale of [1, 2, 3]) {
    for (const count of counts) {
      const artwork = await renderArtwork(layout, count, scale);
      const state = count === 0 ? "" : `-${count}`;
      const density = scale === 1 ? "" : `@${scale}x`;
      await writeFile(new URL(`sweeto-${layout.name}${state}${density}.png`, assets), artwork);
      if (layout === strip && scale === 2) await guestRow(artwork, count);
    }
  }
}

// Keep the wordmark at the same optical width as the App Clip header.
const wordmark = await readFile(new URL("../public/assets/sweeto/logo-white.png", import.meta.url));
for (const scale of [1, 2, 3]) {
  const { data: alpha, info } = await sharp(wordmark).trim().resize({width: 105 * scale})
    .extractChannel("alpha").raw().toBuffer({resolveWithObject: true});
  const pixels = Buffer.alloc(alpha.length * 4);
  for (let i = 0; i < alpha.length; i++) {
    pixels.set([255, 246, 230, alpha[i]], i * 4);
  }
  const data = await sharp(pixels, {raw: {width: info.width, height: info.height, channels: 4}}).png().toBuffer();
  const primaryLogo = await sharp(data).png({compressionLevel: 9}).toBuffer();
  await writeFile(new URL(`sweeto-primaryLogo${scale === 1 ? "" : `@${scale}x`}.png`, assets), primaryLogo);
  const logo = await sharp({create: {width: 160 * scale, height: 50 * scale, channels: 4, background: "#00000000"}})
    .composite([{input: data, left: 3 * scale, top: Math.round((50 * scale - info.height) / 2)}])
    .png({compressionLevel: 9}).toBuffer();
  await writeFile(new URL(`sweeto-logo${scale === 1 ? "" : `@${scale}x`}.png`, assets), logo);
}
