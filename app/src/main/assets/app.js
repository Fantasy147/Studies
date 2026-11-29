const DBKEY='studyforge_v1_local';try{localStorage.removeItem('studyforge_ai_settings')}catch(e){}let docs=[],sets=[],reviewItems=[],stats={sessions:0,correct:0,total:0},activeQuiz=null,quizAnswers=[];
const $=s=>document.querySelector(s);const today=new Date();$('#today').textContent=today.toLocaleDateString('pt-PT',{weekday:'long',day:'numeric',month:'long'});
function save(){try{localStorage.setItem(DBKEY,JSON.stringify({docs,sets,reviewItems,stats}))}catch(e){toast('Não foi possível guardar. O armazenamento pode estar cheio.')}}
function load(){try{const d=JSON.parse(localStorage.getItem(DBKEY)||'{}');docs=d.docs||[];sets=d.sets||[];reviewItems=d.reviewItems||[];stats=d.stats||stats}catch(e){}render()}
function toast(msg){const t=$('#toast');t.textContent=msg;t.classList.add('show');setTimeout(()=>t.classList.remove('show'),2500)}
function nav(view){document.querySelectorAll('.view').forEach(x=>x.classList.remove('visible'));$('#'+view+'-view').classList.add('visible');document.querySelectorAll('.nav').forEach(x=>x.classList.toggle('active',x.dataset.view===view));const titles={home:'Olá! Vamos aprender.',library:'A tua biblioteca',practice:'Os teus exercícios',progress:'O teu progresso'};$('#page-title').textContent=titles[view]||'StudyForge';if(view==='practice')renderPractice();if(view==='progress')renderReviewDashboard()}
document.querySelectorAll('[data-view]').forEach(b=>b.addEventListener('click',()=>nav(b.dataset.view)));document.querySelectorAll('[data-goto]').forEach(b=>b.addEventListener('click',()=>nav(b.dataset.goto)));
$('#file-input').addEventListener('change',async e=>{const f=e.target.files[0];if(!f)return;try{toast('A ler documento…');const text=await extractDocument(f);if(!text.trim()){toast('O ficheiro parece estar vazio.');return}docs.unshift({id:Date.now(),name:f.name,text,kind:f.name.split('.').pop().toLowerCase(),added:new Date().toISOString()});save();render();toast('Documento importado com sucesso!');nav('library')}catch(err){toast(err.message||'Não foi possível ler o documento.')}finally{e.target.value=''}});
function shortText(s){return s.replace(/\s+/g,' ').trim()}
function escapeRegExp(s){return s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')}
const INCOMPLETE_ENDINGS=new Set('a ao aos as com como da das de dentro do dos em entre esta estas este esses para pela pelas pelo pelos por que se sob sobre um uma uns umas vários várias algumas alguns muitos muita muitas qualquer quaisquer seu sua seus suas qual quais que onde como'.split(' '));
function isCompleteSentence(s){const clean=shortText(s),bare=clean.replace(/[.!?…][\"”’'»)]*$/,'').trim(),last=(bare.match(/[A-Za-zÀ-ÿ]+(?:-[A-Za-zÀ-ÿ]+)?$/)||[''])[0].toLowerCase();if(!last||INCOMPLETE_ENDINGS.has(last))return false;return /[.!?…][\"”’'»)]*$/.test(clean)}
function sentences(text){return text.replace(/\r/g,'').split(/(?<=[.!?])\s+|\n+/).map(shortText).filter(s=>s.length>30&&s.split(/\s+/).length>=6&&isCompleteSentence(s)).filter(s=>!/^[\d]+\s*$/.test(s))}
const STOP=new Set('a o os as um uma uns umas de da do das dos em no na nos nas por para com sem sobre entre que quem qual quais como onde quando se ao e é são foi ser estar ter tem têm isto essa esse este esta estão muito mais menos também apenas cada todos todas pode podem-se seu sua seus suas como pois assim então ainda já não sim até desde pela pelo aquilo aqueles aquelas'.split(' '));
function words(sentence){return (sentence.match(/[A-Za-zÀ-ÿ][A-Za-zÀ-ÿ'-]{4,}/g)||[]).filter(w=>!STOP.has(w.toLowerCase()))}
function shuffle(a){for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}
function uniqueByPrompt(arr){
 const seenPrompt=new Set(),seenSource=new Set(),accepted=[];
 const norm=s=>(s||'').toLowerCase().replace(/_+|\s+/g,' ').replace(/[^a-zà-ÿ0-9 ]/gi,'').trim();
 const tokenSet=s=>new Set(norm(s).split(' ').filter(Boolean));
 const similar=(a,b)=>{const A=tokenSet(a),B=tokenSet(b);if(!A.size||!B.size)return false;let common=0;for(const x of A)if(B.has(x))common++;return common/Math.min(A.size,B.size)>=0.9};
 return arr.filter(q=>{const p=norm(q.prompt),src=norm(q.source),kind=q.type||'unknown',sourceKey=kind+'|'+src;
  if(seenPrompt.has(kind+'|'+p)||(src&&seenSource.has(sourceKey))||accepted.some(x=>x.type===q.type&&similar(x.prompt,q.prompt)))return false;
  seenPrompt.add(kind+'|'+p);if(src)seenSource.add(sourceKey);accepted.push(q);return true})
}
function byDifficulty(all,difficulty){ const thresholds={easy:38,medium:55,hard:72}; const selected=all.filter(s=>s.length>=thresholds[difficulty]); return selected.length>=4?selected:all; }
function cleanHeading(line){
 const raw=shortText(line),l=raw.replace(/^#{1,6}\s*/,'').replace(/^[-*]\s*/,'');
 if(!l||l.length>110||l.split(/\s+/).length>14)return false;
 // Trust explicit Markdown heading formatting and standalone question headings first.
 if(/^#{1,6}\s+/.test(raw))return true;
 if(/[?]$/.test(l)&&l.split(/\s+/).length<=14)return true;
 const sentenceSignals=/\b(é|são|foi|foram|era|eram|havia|existem|existe|pode|podem|utiliza|utilizam|consiste|consistem|permite|permitem|inclui|incluem|tem|têm|está|estão|representa|representam|define|definem|significa|significam|funciona|funcionam|acontece|acontecem)\b/i;
 if(sentenceSignals.test(l))return false;
 // A short sentence ending in a colon is NOT automatically a heading. This was
 // causing ordinary prose (e.g. "Havia uma frase curta:") to become a topic.
 // All-caps lines are accepted as headings, as are short interrogative headings.
 if(l===l.toUpperCase()&&/[A-ZÀ-Ý]/.test(l)&&l.split(/\s+/).length<=10)return true;
 if(/[.!;:]$/.test(l)||l.split(/\s+/).length>7)return false;
 return /^o que é\b/i.test(l)||/^como\b/i.test(l)||/^quais?\b/i.test(l)||/^definição\b/i.test(l)||/^tipos? de\b/i.test(l)||/^características? de\b/i.test(l);
}
function topicMap(text){
 const lines=text.replace(/\r/g,'').split('\n');let topic='',map=[];
 for(const raw of lines){const line=shortText(raw);if(!line)continue;
  if(cleanHeading(line)){topic=line.replace(/^#{1,6}\s*/,'').trim();continue;}
  // Only map complete sentence units; fragments must not become question material or context.
  const parts=line.split(/(?<=[.!?])\s+/).map(shortText).filter(x=>x.length>30&&x.split(/\s+/).length>=6&&isCompleteSentence(x));
  for(const sentence of parts)map.push({sentence,topic});
 }
 return map;
}
function topicFor(doc,s){
 const match=topicMap(doc.text).find(x=>x.sentence.toLowerCase()===s.toLowerCase());
 return match?.topic||'';
}
function contextMarkup(q){return q.context?`<div class="question-context"><span>ASSUNTO</span><strong>${esc(q.context)}</strong></div>`:''}
function makeCloze(doc,difficulty='medium'){
 const all=byDifficulty(sentences(doc.text),difficulty),pool=[],seenSources=new Set();
 const norm=s=>shortText(s).toLowerCase().replace(/[^a-zà-ÿ0-9 ]/gi,'').replace(/\s+/g,' ').trim();
 all.forEach(s=>{
  const sourceKey=norm(s);if(seenSources.has(sourceKey))return;seenSources.add(sourceKey);
  const ws=words(s);if(ws.length<3)return;
  // One cloze per original sentence: prevents the same sentence being recycled with different blanks.
  const candidates=[...new Set(ws)].filter(w=>w.length>=5);
  if(!candidates.length)return;
  const counts={};for(const w of candidates)counts[w.toLowerCase()]=(doc.text.match(new RegExp('\\b'+escapeRegExp(w)+'\\b','gi'))||[]).length;
  candidates.sort((a,b)=>{
   const score=w=>w.length*1.25-Math.min(counts[w.toLowerCase()]||1,6)*1.8;
   return score(b)-score(a);
  });
  let target=difficulty==='easy'?candidates[candidates.length-1]:difficulty==='hard'?candidates[0]:candidates[Math.floor(Math.random()*Math.min(3,candidates.length))];
  if(!target)return;
  const re=new RegExp('(^|[^A-Za-zÀ-ÿ])'+escapeRegExp(target)+'(?=$|[^A-Za-zÀ-ÿ])','i');
  const prompt=s.replace(re,'$1_____');
  // Prefer distractors found in the document with a comparable length; cap and ensure distinct options.
  const otherTerms=all.flatMap(words).filter(w=>w.toLowerCase()!==target.toLowerCase()&&w.length>4&&Math.abs(w.length-target.length)<=4);
  const distractors=shuffle([...new Set(otherTerms)]).filter(w=>w.toLowerCase()!==target.toLowerCase()).slice(0,12);
  const opts=shuffle([...new Set([target,...distractors])].slice(0,4));if(opts.length<3)return;
  pool.push({type:'mc',prompt,context:topicFor(doc,s),options:opts,answer:target,explanation:`A palavra correta é «${target}». Consulta a frase original para rever o conceito.`,source:s});
 });
 // Reject prompts whose blank sentence is almost identical to another question's source.
 const unique=[],seen=new Set();for(const q of pool){const k=norm(q.source);if(seen.has(k))continue;seen.add(k);unique.push(q)}
 return unique.slice(0,60)
}
function makeTF(doc,difficulty='medium'){
 const all=byDifficulty(sentences(doc.text),difficulty);
 // True statements remain faithful to the source sentence.
 const truePool=all.map(s=>({type:'tf',prompt:s,context:topicFor(doc,s),options:['Verdadeiro','Falso'],answer:'Verdadeiro',explanation:'A afirmação corresponde ao texto de referência.',source:s}));
 // For false statements, only use conservative grammatical negation of explicit verbs.
 // Do not swap arbitrary words from unrelated sentences: that can create nonsense,
 // or change a word to a synonym while incorrectly labeling the sentence false.
 const falsePool=[];
 const negationRules=[
  [/(?<!não\s)\bé\b/gi,'não é'],
  [/(?<!não\s)\bsão\b/gi,'não são'],
  [/(?<!não\s)\bpode\b/gi,'não pode'],
  [/(?<!não\s)\bpodem\b/gi,'não podem'],
  [/(?<!não\s)\bpermite\b/gi,'não permite'],
  [/(?<!não\s)\bpermitem\b/gi,'não permitem'],
  [/(?<!não\s)\bconsiste\b/gi,'não consiste'],
  [/(?<!não\s)\bconsistem\b/gi,'não consistem'],
  [/(?<!não\s)\btem\b/gi,'não tem'],
  [/(?<!não\s)\btêm\b/gi,'não têm'],
  [/(?<!não\s)\bdefine\b/gi,'não define'],
  [/(?<!não\s)\bdefinem\b/gi,'não definem'],
  [/(?<!não\s)\butiliza\b/gi,'não utiliza'],
  [/(?<!não\s)\butilizam\b/gi,'não utilizam']
 ];
 all.forEach(s=>{
  // Avoid sentences already negated or with modal/logic constructions that make
  // a simple inserted negation unsafe to interpret.
  if(/\b(não|nunca|nem|sem|impossível|incapaz)\b/i.test(s))return;
  for(const [re,replacement] of negationRules){
   if(!re.test(s))continue;
   re.lastIndex=0;
   const altered=s.replace(re,replacement);
   if(altered===s||!isCompleteSentence(altered))continue;
   falsePool.push({type:'tf',prompt:altered,context:topicFor(doc,s),options:['Verdadeiro','Falso'],answer:'Falso',explanation:'Confirma o conceito no texto de referência e verifica se esta afirmação descreve corretamente o que foi explicado.',source:s});
   break;
  }
 });
 const t=uniqueByPrompt(truePool),f=uniqueByPrompt(falsePool);
 const balanced=[];const pairs=Math.min(30,t.length,f.length);
 for(let i=0;i<pairs;i++){balanced.push(t[i],f[i]);}
 // If there are not enough safely transformable false statements, return a smaller
 // balanced set instead of inventing misleading or nonsensical false statements.
 return shuffle(balanced)
}
function render(){const recent=docs.slice(0,3);$('#doc-count').textContent=docs.length;$('#quiz-count').textContent=sets.length;$('#attempt-count').textContent=stats.sessions;$('#p-quizzes').textContent=stats.sessions;$('#p-correct').textContent=stats.correct;$('#p-average').textContent=stats.total?Math.round(stats.correct/stats.total*100)+'%':'—';$('#recent-docs').innerHTML=recent.length?recent.map(card).join(''):'<div class="empty-state"><p>Importa um documento de texto para começar.</p><button class="button primary" data-goto="library">Importar material</button></div>';$('#all-docs').innerHTML=docs.length?docs.map(card).join(''):'<div class="empty-state"><div class="empty-icon">▤</div><h3>A biblioteca está vazia</h3><p>Importa um ficheiro .txt ou .md para começar.</p></div>';bindCards();renderReviewDashboard();}
function card(d){const ext=(d.kind||d.name.split('.').pop()||'txt').toUpperCase();return `<article class="doc-card"><div class="file-icon">${ext==='PDF'?'PDF':'▤'}</div><div class="doc-card-main"><h3>${esc(d.name)}</h3><p>${ext} · ${d.text.length.toLocaleString('pt-PT')} caracteres extraídos</p><div class="doc-actions"><button data-read="${d.id}">Ler material</button><button data-make="${d.id}">Criar exercícios →</button><button class="remove-doc" data-remove="${d.id}">Remover</button></div></div></article>`}
function esc(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function bindCards(){document.querySelectorAll('[data-make]').forEach(b=>b.onclick=()=>setupQuiz(Number(b.dataset.make)));document.querySelectorAll('[data-read]').forEach(b=>b.onclick=()=>openReader(Number(b.dataset.read)));document.querySelectorAll('[data-remove]').forEach(b=>b.onclick=()=>removeDocument(Number(b.dataset.remove)));document.querySelectorAll('[data-goto]').forEach(b=>b.onclick=()=>nav(b.dataset.goto))}
function removeDocument(id){const doc=docs.find(d=>d.id===id);if(!doc)return;if(!confirm(`Remover «${doc.name}» da biblioteca? Os exercícios já concluídos permanecem no progresso.`))return;docs=docs.filter(d=>d.id!==id);save();render();toast('Documento removido da biblioteca.');}
let readerDoc=null,readerParts=[],readerPartIndex=0;
function makeReaderParts(text,maxChars=2400){const paragraphs=text.split(/\n\s*\n/).map(x=>x.trim()).filter(Boolean),parts=[];let current='';for(const para of paragraphs){if(current&&current.length+para.length+2>maxChars){parts.push(current);current='';}current+=(current?'\n\n':'')+para;}if(current)parts.push(current);return parts.length?parts:[text];}
function openReader(id){readerDoc=docs.find(d=>d.id===id);if(!readerDoc)return;readerParts=makeReaderParts(readerDoc.text);readerPartIndex=0;renderReader();}
function renderReader(){let modal=document.getElementById('sf-reader-modal');if(!modal){modal=document.createElement('div');modal.id='sf-reader-modal';modal.className='reader-overlay';modal.innerHTML=`<section class="reader-window" role="dialog" aria-modal="true"><header class="reader-header"><div><small>LEITURA DE MATERIAL</small><h2 id="reader-title"></h2></div><button id="reader-close" class="reader-close" aria-label="Fechar leitor">×</button></header><div class="reader-toolbar"><span id="reader-count"></span><div class="reader-controls"><button id="reader-prev">← Anterior</button><button id="reader-next">Próxima →</button></div></div><article id="reader-text"></article><footer class="reader-footer"><button id="reader-quiz" class="button primary">Criar exercícios deste material</button></footer></section>`;document.body.appendChild(modal);modal.addEventListener('click',e=>{if(e.target===modal)closeReader()});}
modal.querySelector('#reader-title').textContent=readerDoc.name;modal.querySelector('#reader-count').textContent=`Parte ${readerPartIndex+1} de ${readerParts.length} · Texto extraído (offline)`;modal.querySelector('#reader-text').textContent=readerParts[readerPartIndex];modal.querySelector('#reader-prev').disabled=readerPartIndex===0;modal.querySelector('#reader-next').disabled=readerPartIndex===readerParts.length-1;modal.querySelector('#reader-close').onclick=closeReader;modal.querySelector('#reader-prev').onclick=()=>{if(readerPartIndex>0){readerPartIndex--;renderReader()}};modal.querySelector('#reader-next').onclick=()=>{if(readerPartIndex<readerParts.length-1){readerPartIndex++;renderReader()}};modal.querySelector('#reader-quiz').onclick=()=>{const id=readerDoc.id;closeReader();setupQuiz(id)};modal.classList.add('open');}
function closeReader(){const modal=document.getElementById('sf-reader-modal');if(modal)modal.classList.remove('open');readerDoc=null;}
function setupQuiz(id){
 const doc=docs.find(d=>d.id===id);if(!doc)return;nav('practice');const cfg=JSON.parse(localStorage.getItem('studyforge_local_ai_settings')||'{}');
 $('#practice-content').innerHTML=`<div class="quiz-setup"><h3>Preparar sessão</h3><p class="muted">Documento: <b>${esc(doc.name)}</b></p>
 <label>Método de aprendizagem</label><select id="q-type"><option value="mc">Escolha múltipla</option><option value="tf">Verdadeiro ou falso</option><option value="mix">Misto</option><option value="flash">Flashcards — recordar e revelar</option><option value="match">Associação — conceito e frase</option><option value="short">Resposta curta</option><option value="explain">Explicar com as minhas palavras</option></select>
 <label>Dificuldade</label><select id="q-difficulty"><option value="easy">Fácil — frases e termos mais acessíveis</option><option value="medium" selected>Médio — dificuldade equilibrada</option><option value="hard">Difícil — frases mais longas e termos mais exigentes</option></select>
 <label>Número de perguntas/cartões</label><select id="q-number"><option>5</option><option selected>10</option><option>15</option><option>20</option><option>30</option></select>
 <div class="ai-box device-ai-box"><h4>✦ IA local no telemóvel</h4><p>Descarrega uma vez o Qwen 2.5 0.5B (aprox. 490 MB). É uma IA mais leve, pensada para telemóveis com menos RAM; funciona offline depois do download.</p><div class="device-ai-status" id="device-ai-status">A verificar o estado da IA local…</div><div class="device-ai-progress"><div id="device-ai-progress-fill"></div></div><div class="local-ai-actions"><button class="button" id="download-device-ai">Descarregar IA leve (~490 MB)</button><button class="button" id="check-device-ai">Verificar modelo</button></div><label class="device-ai-use"><input type="checkbox" id="use-device-ai" disabled> Usar IA local nesta sessão</label><small>Modelo compacto (~490 MB), guardado no armazenamento privado. Depois do download funciona offline, mas a velocidade e a estabilidade dependem da RAM e do processador.</small></div>
 <div class="ai-box local-ai-box"><h4>✦ IA online (API compatível com OpenAI)</h4><p>Para gerar questões com IA no telefone, configura um serviço de IA online compatível. A chave fica guardada localmente no aparelho. O gerador tradicional continua a funcionar offline.</p>
 <label>URL base do serviço</label><input id="ai-endpoint" value="${esc(cfg.endpoint||'https://api.openai.com/v1')}" placeholder="https://.../v1">
 <label>Modelo</label><input id="ai-model" value="${esc(cfg.model||'gpt-4o-mini')}" placeholder="Nome do modelo">
 <label>Chave API</label><input id="ai-key" type="password" value="${esc(cfg.apiKey||'')}" autocomplete="off" placeholder="API key (não partilhes)">
 <div class="local-ai-actions"><button class="button" id="save-ai">Guardar configuração</button><button class="button" id="clear-ai">Apagar chave</button></div><p class="local-ai-status" id="local-ai-status">A IA precisa de Internet e de uma chave API válida. Sem configuração, usa o gerador offline.</p>
 <small>Este app não inclui uma chave paga. A utilização da IA pode ter custos no fornecedor escolhido. Usa apenas um serviço de confiança.</small></div>
 <div class="setup-actions"><button class="button primary" id="start-quiz">Gerar com IA ✦</button><button class="button" id="start-local">Usar gerador tradicional (offline)</button></div></div>`;
 $('#save-ai').onclick=saveAISettings;$('#clear-ai').onclick=()=>{localStorage.removeItem('studyforge_local_ai_settings');$('#ai-key').value='';toast('Chave removida deste aparelho.');};$('#start-quiz').onclick=()=>startQuiz(doc,true);$('#start-local').onclick=()=>startQuiz(doc,false);$('#download-device-ai').onclick=downloadDeviceAI;$('#check-device-ai').onclick=refreshDeviceAIStatus;refreshDeviceAIStatus();
}
function saveAISettings(){const endpoint=$('#ai-endpoint').value.trim().replace(/\/$/,'')||'https://api.openai.com/v1',model=$('#ai-model').value.trim(),apiKey=$('#ai-key').value.trim();localStorage.setItem('studyforge_local_ai_settings',JSON.stringify({endpoint,model,apiKey}));toast('Configuração da IA guardada neste dispositivo.');}
let localAiCallCounter=0;
window.onLocalAIProgress=function(percent,message){const fill=$('#device-ai-progress-fill'),status=$('#device-ai-status');if(fill)fill.style.width=Math.max(0,Math.min(100,Number(percent)||0))+'%';if(status)status.textContent=message||`Download: ${percent}%`;};
window.onLocalAIResult=function(id,text,error){const pending=window.__sfLocalAiPending&&window.__sfLocalAiPending[id];if(!pending)return;delete window.__sfLocalAiPending[id];if(error)pending.reject(new Error(error));else pending.resolve(text);};
function refreshDeviceAIStatus(){const status=$('#device-ai-status'),btn=$('#download-device-ai'),toggle=$('#use-device-ai');if(!status)return;if(!window.StudyForgeNative){status.textContent='A IA local está disponível apenas na versão Android instalada. Esta versão de navegador não tem o motor nativo.';btn.disabled=true;toggle.disabled=true;return;}try{const info=JSON.parse(window.StudyForgeNative.status()),fill=$('#device-ai-progress-fill');if(fill)fill.style.width=Math.max(0,Math.min(100,Number(info.progress)||0))+'%';if(info.installed){status.textContent='Modelo Qwen 2.5 0.5B instalado ('+(info.sizeBytes?Math.round(info.sizeBytes/1024/1024)+' MB':'')+'). Pronto para uso offline. RAM total: '+Math.round((info.totalRamMb||0)/1024)+' GB. '+((info.totalRamMb||0)<3500?' Nota: em aparelhos com menos de 3,5 GB de RAM, a geração pode ser lenta ou a app pode fechar.':'');btn.textContent='Modelo já descarregado';btn.disabled=true;toggle.disabled=false;toggle.checked=true;}else if(info.downloading){status.textContent=info.status||`A descarregar: ${info.progress}%`;btn.textContent='Download em curso…';btn.disabled=true;toggle.disabled=true;}else{status.textContent=info.status||'Modelo não instalado. Download ~490 MB. Espaço livre no telefone: '+(info.freeStorageMb||0)+' MB; RAM total: '+Math.round((info.totalRamMb||0)/1024)+' GB. '+((info.totalRamMb||0)<3500?' Nota: telemóveis com menos de 3,5 GB de RAM podem ficar lentos.':'');btn.textContent='Descarregar IA leve (~490 MB)';btn.disabled=false;toggle.disabled=true;toggle.checked=false;}}catch(e){status.textContent='Não foi possível verificar o modelo local.';}}
function downloadDeviceAI(){if(!window.StudyForgeNative){toast('Esta função precisa da app Android.');return;}if(!confirm('O modelo leve tem cerca de 490 MB. O download necessita de Internet e 800 MB livres. A geração usa RAM e bateria. Queres continuar?'))return;const started=window.StudyForgeNative.startDownload();if(started){const status=$('#device-ai-status');if(status)status.textContent='Download iniciado. Mantém a app aberta enquanto descarrega o modelo (cerca de 490 MB).';const button=$('#download-device-ai');if(button){button.disabled=true;button.textContent='A descarregar…';}const poll=setInterval(()=>{refreshDeviceAIStatus();try{const i=JSON.parse(window.StudyForgeNative.status());if(!i.downloading){clearInterval(poll);if($('#download-device-ai'))$('#download-device-ai').disabled=!i.installed;}}catch{clearInterval(poll)}},900);}else refreshDeviceAIStatus();}
async function callDeviceAI(prompt,system){if(!window.StudyForgeNative)throw new Error('A IA local só funciona na app Android.');const id='sfai_'+(++localAiCallCounter);return await new Promise((resolve,reject)=>{window.__sfLocalAiPending=window.__sfLocalAiPending||{};let finished=false;const timer=setTimeout(()=>{if(finished)return;finished=true;delete window.__sfLocalAiPending[id];reject(new Error('A IA local demorou mais de 120 segundos. O telemóvel pode não ter capacidade para este modelo. Tenta 3 questões ou usa o gerador offline.'));},120000);window.__sfLocalAiPending[id]={resolve:(text)=>{if(finished)return;finished=true;clearTimeout(timer);resolve(text);},reject:(err)=>{if(finished)return;finished=true;clearTimeout(timer);reject(err);}};try{window.StudyForgeNative.generate(prompt,system,id);}catch(e){finished=true;clearTimeout(timer);delete window.__sfLocalAiPending[id];reject(e);}});}
async function generateAIQuiz(doc,mode,difficulty,n){
 const cfg=JSON.parse(localStorage.getItem('studyforge_local_ai_settings')||'{}'),model=cfg.model||'gpt-4o-mini',useLocal=$('#use-device-ai')?.checked;
 const rules={mc:'Cria questões de escolha múltipla: cada prompt deve ser uma pergunta completa, com exatamente 4 opções plausíveis e relacionadas. answer deve ser uma das opções.',tf:'Cria afirmações verdadeiro/falso equilibradas: algumas verdadeiras e outras falsas, com falsidades subtis mas claramente contraditas pelo documento. options exatamente ["Verdadeiro","Falso"].',mix:'Alterna questões de escolha múltipla (4 opções plausíveis) e verdadeiro/falso, mantendo o type de cada item como mc ou tf.',flash:'Cria cartões de estudo: prompt é uma pergunta clara e direta, answer é uma resposta concisa, options [].',short:'Cria perguntas de resposta curta: prompt é uma pergunta completa, answer é uma resposta objetiva e curta, options [].',explain:'Cria prompts que pedem ao estudante para explicar o conceito por palavras próprias. answer contém uma explicação-modelo, options [].',match:'Cria questões de associação: prompt descreve ou pergunta por um conceito, options contêm 3 ou 4 conceitos/frases plausíveis e answer é uma opção exata.'};
 const system=`És uma especialista pedagógica que cria exercícios de estudo de qualidade em português europeu. Usa apenas a informação do documento fornecido. Não inventes factos, não mistures conceitos de tópicos diferentes, não transformes títulos ou frases introdutórias em perguntas. Evita questões genéricas, incompletas, repetidas ou com opções absurdas. Cada pergunta deve testar compreensão e estar ligada ao trecho-fonte. Se não houver conteúdo suficiente, devolve menos perguntas. Devolve apenas JSON válido, sem Markdown, no formato {"questions":[{"type":"mc|tf|flash|short|explain|match","prompt":"","answer":"","options":[],"context":"","source":"","explanation":""}]} .`;
 const limit=Math.min(Number(n)||10,useLocal?3:30);
 const instruction=`Cria até ${limit} questões únicas, dificuldade ${difficulty}. ${rules[mode]} Cada item inclui context (tópico curto), source (trecho exato do documento que fundamenta) e explanation (explica por que a resposta está correta). Para verdadeiro/falso, usa afirmações que possam ser verificadas pelo texto; não uses falsas apenas por substituir palavras por sinónimos. Não repitas a mesma ideia com pequenas alterações. Se não houver material para ${limit} questões, devolve menos. Devolve JSON puro, sem texto introdutório nem tags de raciocínio.\n\nDOCUMENTO:\n${doc.text.slice(0,useLocal?2500:5000)}`;
 let output='';
 if(useLocal){const status=$('#local-ai-status');if(status)status.textContent='A IA local está a analisar o documento. Isto pode demorar no telemóvel…';output=await callDeviceAI(instruction,system);}
 else {const endpoint=(cfg.endpoint||'https://api.openai.com/v1').replace(/\/$/,'');if(!cfg.apiKey)throw new Error('Configura e guarda uma chave API, ou descarrega o modelo e ativa IA local.');const res=await fetch(endpoint+'/chat/completions',{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+cfg.apiKey},body:JSON.stringify({model,messages:[{role:'system',content:system},{role:'user',content:instruction}],response_format:{type:'json_object'},temperature:0.25,max_tokens:1800})});if(!res.ok){let msg='';try{msg=(await res.json()).error?.message||''}catch{}throw new Error(msg||`Erro da API (${res.status}).`)}const data=await res.json();output=data.choices?.[0]?.message?.content||'';}
 if(!output)throw new Error('O modelo devolveu uma resposta vazia.');

function extractJSON(text){
  text=String(text||'')
    .replace(/<think>[\s\S]*?<\/think>/gi,'')
    .replace(/```(?:json)?/gi,'')
    .trim();

  // Tenta encontrar o objeto JSON mesmo que a IA acrescente texto.
  const start=text.indexOf('{');
  if(start<0)throw new Error('Não foi encontrado nenhum objeto JSON na resposta.');

  let depth=0,inString=false,escaped=false,end=-1;
  for(let i=start;i<text.length;i++){
    const c=text[i];
    if(inString){
      if(escaped)escaped=false;
      else if(c==='\\')escaped=true;
      else if(c==='"')inString=false;
      continue;
    }
    if(c==='"'){inString=true;continue;}
    if(c==='{')depth++;
    if(c==='}'){
      depth--;
      if(depth===0){end=i+1;break;}
    }
  }

  if(end<0)throw new Error('O JSON veio incompleto ou foi cortado pela IA.');
  return text.slice(start,end);
}

function repairJSON(text){
  let s=extractJSON(text);

  // Reparações seguras e comuns
  const repairs=[
    // vírgulas finais antes de fechar objetos ou listas
    [/,(\s*[}\]])/g,'$1'],
    // falta de vírgula entre objetos consecutivos
    [/}\s*{/g,'},{'],
    // falta de vírgula entre objeto e lista
    [/}\s*\[/g,', ['],
    // falta de vírgula entre lista e objeto
    [/]\s*{/g,'],{'],
    // falta de vírgula entre propriedades (ex.: "prompt":"...""answer":"...")
    [/("(?:[^"\\]|\\.)*")\s*("(?:[^"\\]|\\.)*"\s*:)/g,'$1,$2']
  ];

  for(let attempt=0;attempt<5;attempt++){
    try{return JSON.parse(s)}catch(e){
      let changed=false;
      for(const [re,replacement] of repairs){
        const next=s.replace(re,replacement);
        if(next!==s){s=next;changed=true}
      }
      if(!changed)break;
    }
  }

  // Última tentativa: remove texto residual e vírgulas finais.
  s=s.replace(/,\s*([}\]])/g,'$1');
  return JSON.parse(s);
}

let parsed;
try{
  parsed=repairJSON(output);
  if(!parsed||!Array.isArray(parsed.questions)){
    throw new Error('O JSON não contém uma lista de perguntas válida.');
  }
}catch(e){
  throw new Error('A resposta da IA veio mal formatada e não foi possível recuperá-la: '+e.message);
}
 if(mode!=='mix')questions=questions.map(q=>({...q,type:mode}));
 const norm=s=>(s||'').trim().toLocaleLowerCase('pt-PT');
 if(mode==='mc')questions=questions.filter(q=>q.options.length>=3&&q.options.some(o=>norm(o)===norm(q.answer))).map(q=>({...q,answer:q.options.find(o=>norm(o)===norm(q.answer))}));
 if(mode==='tf')questions=questions.filter(q=>['verdadeiro','falso','true','false'].includes(norm(q.answer))).map(q=>({...q,answer:['verdadeiro','true'].includes(norm(q.answer))?'Verdadeiro':'Falso',options:['Verdadeiro','Falso']}));
 if(mode==='mix')questions=questions.filter(q=>q.type==='tf'?['verdadeiro','falso','true','false'].includes(norm(q.answer)):q.type==='mc'&&q.options.length>=3&&q.options.some(o=>norm(o)===norm(q.answer))).map(q=>q.type==='tf'?({...q,answer:['verdadeiro','true'].includes(norm(q.answer))?'Verdadeiro':'Falso',options:['Verdadeiro','Falso']}):({...q,answer:q.options.find(o=>norm(o)===norm(q.answer))}));
 if(mode==='match')questions=questions.filter(q=>q.options.length>=3&&q.options.some(o=>norm(o)===norm(q.answer))).map(q=>({...q,answer:q.options.find(o=>norm(o)===norm(q.answer))}));
 if(['flash','short','explain'].includes(mode))questions=questions.map(q=>({...q,type:mode,options:[]}));
 return shuffle(uniqueByPrompt(questions)).slice(0,limit);
}

async function startQuiz(doc,useAI=true){const type=$('#q-type').value,difficulty=$('#q-difficulty').value,n=Number($('#q-number').value);if(!useAI){startLocalQuiz(doc);return}try{const status=$('#local-ai-status');if(status)status.textContent='A IA está a analisar o documento…';toast($('#use-device-ai')?.checked?'A IA local está a gerar perguntas…':'A IA está a gerar perguntas…');const questions=await generateAIQuiz(doc,type,difficulty,n);if(!questions.length){if(status)status.textContent='O modelo não conseguiu criar questões válidas com este documento. Experimenta reduzir a quantidade ou usar o gerador tradicional.';toast('Não foram criadas questões válidas.');return}activeQuiz={doc,mode:type,questions,index:0,score:0,answered:false,revealed:false};quizAnswers=[];showQuestion();if(questions.length<n)toast(`A IA criou ${questions.length} questões adequadas (máximo 30 nesta versão).`)}catch(err){const status=$('#local-ai-status');if(status)status.textContent='Erro de geração: '+err.message;toast('Erro ao gerar com IA: '+err.message)} }

function startLocalQuiz(doc){const type=$('#q-type').value,difficulty=$('#q-difficulty').value,n=Number($('#q-number').value);let pool=[];if(type==='tf')pool=makeTF(doc,difficulty);else if(type==='mix')pool=shuffle([...makeCloze(doc,difficulty),...makeTF(doc,difficulty)]);else if(type==='flash')pool=makeCloze(doc,difficulty).map(q=>({...q,type:'flash'}));else if(type==='short')pool=makeCloze(doc,difficulty).map(q=>({...q,type:'short',options:[]}));else if(type==='explain')pool=shuffle(sentences(doc.text).map(s=>({type:'explain',prompt:`Explica com as tuas palavras: ${s}`,context:topicFor(doc,s),answer:s,source:s,options:[],explanation:'Compara a tua explicação com o texto de referência. Procura incluir as ideias principais, não decorar a frase.'})));else if(type==='match'){const clozes=makeCloze(doc,difficulty),all=sentences(doc.text);pool=clozes.map(q=>{const targetRe=new RegExp('\b'+escapeRegExp(q.answer)+'\b','i');const wrong=shuffle(all.filter(s=>s!==q.source&&!targetRe.test(s))).slice(0,3);const opts=shuffle([...new Set([q.source,...wrong])]);return{...q,type:'match',prompt:`Que frase corresponde ao conceito «${q.answer}»?`,answer:q.source,options:opts,explanation:'Relaciona o conceito com a frase que o explica no documento.'}}).filter(q=>q.options.length>=2)}else pool=makeCloze(doc,difficulty);pool=uniqueByPrompt(pool);if(type==='mix'){const mixed=[],seenMixedSources=new Set();for(const q of shuffle(pool)){const key=(q.source||q.prompt).toLowerCase().replace(/\s+/g,' ').trim();if(seenMixedSources.has(key))continue;seenMixedSources.add(key);mixed.push(q)}pool=mixed}const questions=shuffle(pool).slice(0,n);if(!questions.length){toast('Não consegui encontrar material suficiente para este método. Experimenta outro método ou um documento maior.');return}activeQuiz={doc,mode:type,questions,index:0,score:0,answered:false,revealed:false};quizAnswers=[];if(questions.length<n)toast(`Consegui criar ${questions.length} itens únicos. Vou usar estes nesta sessão.`);showQuestion()}
function showQuestion(){const q=activeQuiz.questions[activeQuiz.index],ix=activeQuiz.index+1,mode=activeQuiz.mode;const header=`<span class="eyebrow">${esc(activeQuiz.doc.name)} · ${(mode==='flash'||mode==='review')?'CARTÃO':mode==='explain'?'EXPLICAÇÃO':mode==='match'?'ASSOCIAÇÃO':mode==='short'?'RESPOSTA CURTA':'PERGUNTA'} ${ix} / ${activeQuiz.questions.length}</span><div class="progress-line"><div style="width:${ix/activeQuiz.questions.length*100}%"></div></div>`;let body='';if(mode==='flash'||mode==='review'){body=`<h3>Recorda antes de revelar</h3>${contextMarkup(q)}<p class="question-text">${esc(q.prompt)}</p><button class="button primary" id="reveal">Revelar resposta</button><div id="revealed"></div>`}else if(mode==='explain'){body=`<h3>Recupera a ideia e explica-a</h3>${contextMarkup(q)}<p class="question-text">${esc(q.prompt)}</p><textarea id="reflection" placeholder="Escreve a tua explicação aqui (não é avaliada automaticamente)…"></textarea><button class="button primary" id="reveal">Ver texto de referência</button><div id="revealed"></div>`}else if(mode==='short'){body=`<h3>Responde sem opções</h3>${contextMarkup(q)}<p class="question-text">${esc(q.prompt)}</p><input id="short-answer" type="text" placeholder="Escreve a palavra que falta"><button class="button primary" id="check-short">Verificar</button><div id="feedback"></div>`}else{body=`<h3>${mode==='tf'||(mode==='mix'&&q.type==='tf')?'A afirmação seguinte é verdadeira ou falsa?':mode==='match'?'Escolhe a frase que corresponde ao conceito:':mode==='short'?'Responde sem opções:':'Completa a frase:'}</h3>${contextMarkup(q)}<p class="question-text">${esc(q.prompt)}</p><div class="answers">${q.options.map(o=>`<button class="answer" data-answer="${esc(o)}">${esc(o)}</button>`).join('')}</div><div id="feedback"></div>`}$('#practice-content').innerHTML=`<div class="quiz-question">${header}${body}<div class="quiz-footer"><span>${activeQuiz.score} corretas/autoavaliações</span><button id="next-q" disabled>${ix===activeQuiz.questions.length?'Ver resultado':'Próxima pergunta →'}</button></div></div>`;document.querySelectorAll('[data-answer]').forEach(b=>b.onclick=()=>answer(b.dataset.answer));$('#next-q').onclick=nextQuestion;if(mode==='flash'||mode==='review'||mode==='explain')$('#reveal').onclick=()=>revealLearningCard(q,mode);if(mode==='short')$('#check-short').onclick=()=>checkShortAnswer()}
function revealLearningCard(q,mode){if(activeQuiz.revealed)return;activeQuiz.revealed=true;const text=(mode==='flash'||mode==='review')?`<div class="feedback"><b>Resposta: ${esc(q.answer)}</b><p>${esc(q.source||q.prompt)}</p><p>${esc(q.explanation||'')}</p></div>`:`<div class="feedback"><b>Texto de referência</b><p>${esc(q.source||q.answer)}</p><p>${esc(q.explanation||'')}</p></div>`;$('#revealed').innerHTML=text+`<div class="self-rate"><button class="button primary" data-self="Sabia">Sabia / consegui explicar</button><button class="button" data-self="Rever">Preciso de rever</button></div>`;document.querySelectorAll('[data-self]').forEach(b=>b.onclick=()=>answer(b.dataset.self))}
function checkShortAnswer(){const typed=$('#short-answer').value.trim(),q=activeQuiz.questions[activeQuiz.index];if(!typed){toast('Escreve uma resposta antes de verificar.');return}const norm=s=>s.toLocaleLowerCase('pt-PT').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]/g,'');const ok=norm(typed)===norm(q.answer);answer(ok?'__CORRECT__':'__WRONG__')}
function answer(val){if(activeQuiz.answered)return;activeQuiz.answered=true;const q=activeQuiz.questions[activeQuiz.index],mode=activeQuiz.mode;let ok;if(mode==='flash'||mode==='review'||mode==='explain')ok=val==='Sabia';else if(mode==='short')ok=val==='__CORRECT__';else ok=val.toLowerCase()===q.answer.toLowerCase();if(ok)activeQuiz.score++;quizAnswers.push(ok);stats.total++;if(ok)stats.correct++;updateReviewSchedule(q,activeQuiz.doc,ok);save();document.querySelectorAll('[data-answer]').forEach(b=>{b.disabled=true;if(b.dataset.answer.toLowerCase()===q.answer.toLowerCase())b.classList.add('selected')});const feedback=mode==='flash'||mode==='review'||mode==='explain'?`<div class="feedback"><b>${ok?'Marcado como sabido.':'Marcado para rever.'}</b><p>Autoavaliação — a pontuação reflete a tua avaliação, não uma correção automática.</p></div>`:`<div class="feedback"><b>${ok?'Correto!':'Resposta correta: '+esc(q.answer)}</b><p>${esc(q.explanation||'')}</p>${q.source?`<small>Texto de referência: ${esc(q.source)}</small>`:''}</div>`;if($('#feedback'))$('#feedback').innerHTML=feedback;if(mode==='short'){$('#feedback').innerHTML=`<div class="feedback"><b>${ok?'Correto!':'Resposta esperada: '+esc(q.answer)}</b><p>${esc(q.source||'')}</p></div>`;$('#check-short').disabled=true}document.querySelectorAll('[data-self]').forEach(b=>b.disabled=true);$('#next-q').disabled=false;render()}
function nextQuestion(){if(activeQuiz.index+1<activeQuiz.questions.length){activeQuiz.index++;activeQuiz.answered=false;activeQuiz.revealed=false;showQuestion()}else finishQuiz()}
function finishQuiz(){const completed=activeQuiz;stats.sessions++;save();const pct=Math.round(completed.score/completed.questions.length*100);const wrong=completed.questions.filter((q,i)=>!quizAnswers[i]);sets.unshift({id:Date.now(),doc:completed.doc.name,date:new Date().toISOString(),score:completed.score,total:completed.questions.length,pct});activeQuiz=null;save();const selfMode=completed.mode==='flash'||completed.mode==='review'||completed.mode==='explain';const resultLabel=selfMode?'itens autoavaliados':'respostas corretas';$('#practice-content').innerHTML=`<div class="quiz-question empty-state"><div class="empty-icon">✦</div><h2>Sessão concluída!</h2><h3>${completed.score} de ${completed.questions.length} ${resultLabel} · ${pct}%</h3><p>${selfMode?'A percentagem representa a tua autoavaliação (o sistema não avaliou o conteúdo escrito).':pct>=80?'Excelente trabalho!':pct>=50?'Bom progresso. Revê as perguntas que falhaste.':'Continua a praticar; errar também faz parte de aprender.'}</p>${wrong.length?`<div class="feedback"><b>Revisão das perguntas</b>${wrong.map(q=>`<p>${q.context?`<small>Assunto: ${esc(q.context)}</small><br>`:''}<b>${esc(q.prompt)}</b><br>Resposta: ${esc(q.answer)}<br>${esc(q.explanation||'')}</p>`).join('')}</div>`:''}<button class="button primary" id="back-library">Voltar à biblioteca</button></div>`;$('#back-library').onclick=()=>nav('library');render()}
function reviewId(q,doc){
 const norm=s=>(s||'').toLocaleLowerCase('pt-PT').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,' ').trim();
 const basis=norm(q.source||q.prompt),docId=doc?.id??doc?.name??'unknown';
 return `${docId}::${basis}`;
}
function updateReviewSchedule(q,doc,known){
 const id=q.reviewKey||reviewId(q,doc),now=Date.now();let item=reviewItems.find(x=>x.id===id);
 if(!item){item={id,docId:doc?.id??null,doc:doc?.name||'Documento',prompt:q.prompt||q.source||'',answer:q.answer||q.source||'',source:q.source||'',context:q.context||'',mode:q.type||'study',repetitions:0,intervalDays:0,ease:2.3,lapses:0,reviews:0,dueAt:now,lastReviewed:null};reviewItems.push(item)}
 item.prompt=q.prompt||item.prompt;item.answer=q.answer||item.answer;item.source=q.source||item.source;item.context=q.context||item.context;item.reviews=(item.reviews||0)+1;item.lastReviewed=new Date(now).toISOString();
 if(known){item.repetitions=(item.repetitions||0)+1;item.ease=Math.min(2.8,Math.max(1.3,(item.ease||2.3)+0.1));item.intervalDays=item.repetitions===1?1:item.repetitions===2?3:Math.max(1,Math.round((item.intervalDays||3)*item.ease));item.dueAt=now+item.intervalDays*86400000;item.status=item.repetitions>=3?'Consolidado':'Em aprendizagem';}
 else{item.repetitions=0;item.lapses=(item.lapses||0)+1;item.ease=Math.max(1.3,(item.ease||2.3)-0.2);item.intervalDays=0;item.dueAt=now;item.status='A rever imediatamente';}
}
function dueReviewItems(){return reviewItems.filter(x=>(x.dueAt||0)<=Date.now()).sort((a,b)=>(a.dueAt||0)-(b.dueAt||0));}
function renderReviewDashboard(){
 const host=$('#review-dashboard');if(!host)return;
 const due=dueReviewItems(),consolidated=reviewItems.filter(x=>(x.repetitions||0)>=3).length;
 const future=reviewItems.filter(x=>(x.dueAt||0)>Date.now()).sort((a,b)=>a.dueAt-b.dueAt)[0];const next=due.length?'Agora':future?new Date(future.dueAt).toLocaleString('pt-PT'):'Ainda sem cartões';
 host.innerHTML=`<div class="review-panel"><div class="review-summary"><div><span class="eyebrow">REVISÃO ESPAÇADA</span><h3>${due.length} ${due.length===1?'item pronto':'itens prontos'} para rever</h3><p>${reviewItems.length} itens acompanhados · ${consolidated} consolidados</p></div><button class="button primary" id="start-review" ${due.length?'':'disabled'}>Rever agora</button></div><div class="review-meter"><div style="width:${reviewItems.length?Math.round(consolidated/reviewItems.length*100):0}%"></div></div><small>Próxima revisão: ${esc(next)}</small>${due.length?`<div class="review-due-list"><h4>Itens a rever</h4>${due.slice(0,5).map(x=>`<div class="review-due-item"><b>${esc(x.doc)}</b><p>${esc(x.context||x.prompt)}</p><small>${x.lapses?`${x.lapses} falha(s) · `:''}${x.reviews} revisão(ões)</small></div>`).join('')}</div>`:`<div class="review-empty"><p>${reviewItems.length?'Está tudo em dia. Os próximos itens serão apresentados quando chegar a hora da revisão.':'Completa sessões de exercícios ou flashcards. Os itens que estudares serão adicionados aqui para acompanhamento.'}</p></div>`}</div>`;
 const btn=$('#start-review');if(btn)btn.onclick=startReviewSession;
}
function startReviewSession(){
 const due=dueReviewItems().slice(0,20);if(!due.length){toast('Não há itens vencidos para rever neste momento.');return}
 const questions=shuffle(due.map(x=>({type:'review',reviewKey:x.id,prompt:x.prompt,answer:x.answer,source:x.source,context:x.context,explanation:'Revisão espaçada: tenta recordar antes de revelar.'})));
 activeQuiz={doc:{id:null,name:'Revisão inteligente'},mode:'review',questions,index:0,score:0,answered:false,revealed:false};quizAnswers=[];nav('practice');showQuestion();
}
function renderPractice(){if(activeQuiz)return;const recentSets=sets.slice(0,6);$('#practice-content').innerHTML=recentSets.length?recentSets.map(s=>`<article class="doc-card"><div class="file-icon">✓</div><div><h3>${esc(s.doc)}</h3><p>${new Date(s.date).toLocaleDateString('pt-PT')} · ${s.score}/${s.total} · ${s.pct}%</p></div></article>`).join(''):'<div class="empty-state"><div class="empty-icon">✎</div><h3>Ainda não há sessões concluídas</h3><p>Importa um texto e gera o teu primeiro conjunto de exercícios.</p></div>'}
load();
if('serviceWorker' in navigator && location.protocol!=='file:'){navigator.serviceWorker.register('./sw.js').catch(()=>{});}
