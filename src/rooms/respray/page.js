/*
 * The one page. Its words, order and links never change: every design in css/rooms/respray.css dresses these same tags.
 * The empty <i> elements are blank canvases a design may use for its artwork, or leave alone.
 */
const G = 'https://ruibinray.github.io/';
export const WORKS = [
  ['holdfast', 'Holdfast', 'Shoes', 'WebDesign4'], ['horae', 'Horæ', 'Watches', 'WebDesign8'],
  ['racimo', 'Racimo', 'Plantain chips', 'WebDesign3'], ['kalypt', 'Kalypt', 'Pixel hoodies', 'WebDesign5'],
  ['fragua', 'Fragua', 'Knives', 'WebDesign6'], ['longhand', 'Longhand', 'Noodles', 'WebDeign7'],
  ['rica-beef', 'Rica Beef', 'Beef crisps', 'WebDesign2'], ['hola-ola', 'Hola Ola', 'Soda', 'WebDesign1'],
];
/** id, name, year, the colour in the tin, and the fonts the design needs before it can stand in for its picture. */
export const DESIGNS = [
  { id: 'swiss', name: 'Swiss poster', year: 1959, c: '#e2231a', fonts: ['700 40px "Inter Tight"', '500 18px "Inter Tight"'] },
  { id: 'book', name: 'Picture book', year: 1965, c: '#7cc9ec', fonts: ['700 40px Besley', '500 18px Besley'] },
  { id: 'bill', name: 'Playbill', year: 1878, c: '#ffc61a', fonts: ['40px Ultra', '40px "League Gothic"', '40px Sancreek', '18px "Old Standard TT"', 'italic 18px "Old Standard TT"', '700 18px "Old Standard TT"'] },
  { id: 'scent', name: 'Perfume', year: 1994, c: '#4a1230', fonts: ['400 40px "Bodoni Moda"', 'italic 400 40px "Bodoni Moda"', '400 16px "Tenor Sans"'] },
  { id: 'metro', name: 'Transit map', year: 1972, c: '#ffffff', fonts: ['800 40px Overpass', '600 18px Overpass', '400 18px Overpass'] },
  { id: 'desk', name: 'Home computer', year: 1995, c: '#008080', fonts: ['700 40px Tinos', '400 18px Tinos', '400 14px Arimo', '700 14px Arimo'] },
  { id: 'riso', name: 'Riso zine', year: 2024, c: '#ff5cae', fonts: ['40px "Bagel Fat One"', '700 18px "Familjen Grotesk"'] },
  { id: 'plan', name: 'Blueprint', year: 1935, c: '#1c46b4', fonts: ['400 40px Jost', '500 18px Jost'] },
];
export const pageHTML = () => `
<i class="a" aria-hidden="true"></i><i class="b" aria-hidden="true"></i><i class="c" aria-hidden="true"></i><i class="d" aria-hidden="true"></i>
<h1><b>Ray</b> <span>makes</span> <em>websites</em> <span>with</span> <strong>AI.</strong></h1>
<p class="intro">Ray writes a short brief and AI builds the site. These eight are live right now, so open one and look around.</p>
<h2>Eight websites</h2>
<ol>${WORKS.map(([id, name, kind, url]) => `<li><a href="${G}${url}/" draggable="false"><img src="../assets/respray/w-${id}.webp" alt="" width="480" height="360" draggable="false"><b>${name}</b> <span>${kind}</span></a></li>`).join('')}</ol>
<p class="state"><span>You felt this page</span> <span>before you read it.</span></p>
<a class="cta" href="../index.html" draggable="false"><span>See all 32 rooms</span></a>`;
