import sharp from 'sharp';
for (const f of process.argv.slice(2)) { const { data, info } = await sharp(f).raw().toBuffer({ resolveWithObject: true });
  const at = (u, v) => { let r=[0,0,0]; const X=Math.floor(u*info.width),Y=Math.floor(v*info.height); for(let y=-6;y<=6;y++)for(let x=-6;x<=6;x++){const i=((Math.min(info.height-1,Math.max(0,Y+y)))*info.width+Math.min(info.width-1,Math.max(0,X+x)))*info.channels;for(let c=0;c<3;c++)r[c]+=data[i+c];} return r.map(v=>Math.round(v/169)).join(','); };
  console.log(f.split(/[\\/]/).pop(), 'TL', at(.03,.05), 'BL', at(.03,.95), 'BR', at(.97,.95), 'midL', at(.1,.7), 'midR', at(.75,.75), 'shadow', at(.62,.9), 'page 236,235,230'); }
