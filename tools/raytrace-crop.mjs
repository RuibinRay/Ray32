/* A piece of a still at full size: node tools/raytrace-crop.mjs in.jpg out.jpg x y w h [scale] */
import sharp from 'sharp';
const [i, o, x, y, w, h, s = 1] = process.argv.slice(2);
await sharp(i).extract({ left: +x, top: +y, width: +w, height: +h }).resize(Math.round(w * s)).jpeg({ quality: 92 }).toFile(o);
