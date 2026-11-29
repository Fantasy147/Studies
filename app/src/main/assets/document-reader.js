/* Offline document readers for StudyForge. DOCX is parsed from its ZIP container.
   PDF extraction supports common text operators and Flate streams; complex scanned PDFs may need OCR (not included). */
async function readDocx(file){
  if(!('DecompressionStream' in window)) throw new Error('Este navegador não suporta a leitura offline de DOCX. Atualiza o Chrome/Edge.');
  const buf=await file.arrayBuffer(), view=new DataView(buf), entries=new Map();let p=0;
  while(p+30<buf.byteLength){if(view.getUint32(p,false)!==0x504b0304)break;const method=view.getUint16(p+8,true),csize=view.getUint32(p+18,true),nlen=view.getUint16(p+26,true),elen=view.getUint16(p+28,true);const name=new TextDecoder().decode(new Uint8Array(buf,p+30,nlen));const dataStart=p+30+nlen+elen;const comp=new Uint8Array(buf,dataStart,csize);entries.set(name,{method,comp});p=dataStart+csize;}
  const entry=entries.get('word/document.xml');if(!entry)throw new Error('Não encontrei o conteúdo principal do Word.');let raw;
  if(entry.method===0)raw=entry.comp;else if(entry.method===8){const ds=new DecompressionStream('deflate-raw');raw=new Uint8Array(await new Response(new Blob([entry.comp]).stream().pipeThrough(ds)).arrayBuffer())}else throw new Error('Formato de compressão DOCX não suportado.');
  const xml=new DOMParser().parseFromString(new TextDecoder().decode(raw),'application/xml');const paras=[...xml.getElementsByTagNameNS('*','p')];return paras.map(p=>{const style=p.getElementsByTagNameNS('*','pStyle')[0];const styleName=style?(style.getAttribute('val')||style.getAttribute('w:val')||''):'';const text=[...p.getElementsByTagNameNS('*','t')].map(t=>t.textContent||'').join('');return /^heading|^title/i.test(styleName)?'# '+text:text;}).filter(x=>x.trim()).join('\n');
}
function decodePdfLiteral(s){let out='';for(let i=0;i<s.length;i++){if(s[i]==='\\'){i++;const c=s[i];if(c==='n')out+='\n';else if(c==='r')out+='\r';else if(c==='t')out+='\t';else if(c==='b')out+='\b';else if(c==='f')out+='\f';else if(/[0-7]/.test(c)){let oct=c;for(let j=0;j<2&&/[0-7]/.test(s[i+1]||'');j++)oct+=s[++i];out+=String.fromCharCode(parseInt(oct,8))}else if(c==='\n'){}else out+=c;}else out+=s[i]}return out}
async function readPdf(file){const bytes=new Uint8Array(await file.arrayBuffer());let latin='';for(let i=0;i<bytes.length;i++)latin+=String.fromCharCode(bytes[i]);let chunks=[];
  const streamRe=/stream\r?\n([\s\S]*?)\r?\nendstream/g;let m;
  while((m=streamRe.exec(latin))){let data=m[1],start=m.index+m[0].indexOf(m[1]);let isFlate=/\/FlateDecode/.test(latin.slice(Math.max(0,m.index-300),m.index));if(isFlate&&'DecompressionStream'in window){try{let b=bytes.slice(start,start+data.length),ds=new DecompressionStream('deflate');let inflated=new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(ds)).arrayBuffer());data='';for(let j=0;j<inflated.length;j++)data+=String.fromCharCode(inflated[j]);}catch{continue}}
    const re=/\(((?:\\.|[^\\)])*)\)\s*Tj|\[((?:.|\n)*?)\]\s*TJ/g;let t;
    while((t=re.exec(data))){if(t[1]!=null)chunks.push(decodePdfLiteral(t[1]));else {const pieces=t[2].match(/\(((?:\\.|[^\\)])*)\)/g)||[];chunks.push(pieces.map(x=>decodePdfLiteral(x.slice(1,-1))).join(''))}}
  }
  const result=chunks.join(' ').replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g,'').replace(/\s+/g,' ').trim();if(!result)throw new Error('Não foi possível extrair texto. Este PDF pode ser digitalizado como imagem ou usar uma codificação não suportada.');return result;
}
async function extractDocument(file){const ext=file.name.split('.').pop().toLowerCase();if(['txt','md'].includes(ext))return file.text();if(ext==='docx')return readDocx(file);if(ext==='pdf')return readPdf(file);throw new Error('Formato não suportado. Escolhe TXT, MD, PDF ou DOCX.');}
