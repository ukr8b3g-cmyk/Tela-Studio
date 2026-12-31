import {crc32,deflateSync} from 'node:zlib';

// The single-shot Tela HUD sends small RGB24 frames via the Kitty protocol.
// Convert them to the same in-memory PNG representation as the resident API.
function chunk(name,data){
  const out=Buffer.alloc(12+data.length);
  out.writeUInt32BE(data.length);
  out.write(name,4,4,'ascii');
  data.copy(out,8);
  out.writeUInt32BE(crc32(out.subarray(4,-4)),out.length-4);
  return out;
}
function png(width,height,pixels){
  const header=Buffer.alloc(13);
  header.writeUInt32BE(width);
  header.writeUInt32BE(height,4);
  header[8]=8;header[9]=2;
  const stride=width*3;
  const rows=Buffer.alloc((stride+1)*height);
  for(let y=0;y<height;y++)pixels.copy(rows,(stride+1)*y+1,stride*y,stride*(y+1));
  return Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',header),
    chunk('IDAT',deflateSync(rows,{level:1})),chunk('IEND',Buffer.alloc(0))]);
}

export function cliPreviewFilter(receive){
  const start='\x1b_G',end='\x1b\\';
  let partial='',encoded='',width=0,height=0,previous='',seq=0,last=-Infinity;
  function consume(packet){
    const sep=packet.indexOf(';');
    const fields=Object.fromEntries(packet.slice(0,sep).split(',').map(pair=>pair.split('=')));
    if(fields.a||sep<0){
      encoded='';width=height=0;
      if(fields.a!=='T'||fields.f!=='24'||sep<0)return;
      width=Number(fields.s);height=Number(fields.v);
    }
    // Native preview scaling has a maximum side of 256 * 4 pixels.
    if(![width,height].every(n=>Number.isInteger(n)&&n>0&&n<=1024))return;
    encoded+=packet.slice(sep+1);
    if(encoded.length>width*height*4){encoded='';width=height=0;return;}
    if(fields.m==='1')return;
    const now=performance.now();
    if(encoded.length===width*height*4&&encoded!==previous&&now-last>=200){
      const pixels=Buffer.from(encoded,'base64');
      if(pixels.length===width*height*3){
        receive({bytes:png(width,height,pixels),seq:++seq});
        previous=encoded;last=now;
      }
    }
    encoded='';width=height=0;
  }
  return data=>{
    let text=partial+data,plain='',pos;
    partial='';
    while((pos=text.indexOf(start))>=0){
      plain+=text.slice(0,pos);
      const stop=text.indexOf(end,pos+start.length);
      if(stop<0){
        // Payloads are split by Tela every 4,096 base64 characters.
        if(text.length-pos<=8192)partial=text.slice(pos);
        return plain;
      }
      consume(text.slice(pos+start.length,stop));
      text=text.slice(stop+end.length);
    }
    if(text.endsWith('\x1b_'))partial='\x1b_';
    else if(text.endsWith('\x1b'))partial='\x1b';
    return plain+text.slice(0,text.length-partial.length);
  };
}
