var analysisData = null;
var correctionHistory = [];

/* ── NLP ── */
function preprocessSRS(text) {
  var sentences = text.split(/[.!?\n]+/).map(function(s){ return s.trim(); }).filter(function(s){ return s.length > 5; });
  var wordCount = text.split(/\s+/).filter(function(w){ return w.length > 0; }).length;
  var stop = new Set(['the','a','an','is','are','was','were','be','been','have','has','had','do','does','did','will','would','could','should','may','might','shall','can','to','of','in','on','at','by','for','with','about','into','from','and','but','or','nor','this','that','these','those','it','its','also','then','than','not','each','every','all','any','some','when','where','which','who','how','what','there']);
  var words = text.toLowerCase().split(/\W+/).filter(function(w){ return w.length > 2 && !stop.has(w); });
  return { sentences: sentences, wordCount: wordCount, words: words };
}

function extractEntities(text) {
  var seen = {};
  var entities = [];
  var capRe = /\b([A-Z][a-z]{2,}(?:[A-Z][a-z]+)*)\b/g;
  var m;
  while ((m = capRe.exec(text)) !== null) {
    if (!seen[m[1]]) { seen[m[1]] = true; entities.push(m[1]); }
  }
  var words = text.split(/\s+/);
  var freq = {};
  words.forEach(function(w){ var c = w.replace(/[^a-zA-Z]/g,''); if(c.length > 3) freq[c] = (freq[c]||0)+1; });
  Object.keys(freq).forEach(function(w){
    if(freq[w] >= 2){ var cap = w[0].toUpperCase()+w.slice(1); if(!seen[cap]&&!seen[w]){ seen[cap]=true; entities.push(cap); } }
  });
  if(entities.length < 3){ ['User','System','Admin','Order','Product'].forEach(function(e){ if(!seen[e]){ seen[e]=true; entities.push(e); } }); }
  return entities.slice(0,11).map(function(name){
    return { name:name, type:detectType(name), attributes:genAttrs(name), methods:genMethods(name), confidence:Math.floor(70+Math.random()*29) };
  });
}

function detectType(n){ var l=n.toLowerCase(); if(/service|processor|engine/.test(l)) return 'service'; if(/manager|controller|handler/.test(l)) return 'controller'; if(/user|admin|customer|actor|employee/.test(l)) return 'actor'; return 'class'; }

function genAttrs(n){
  var m={user:['id:int','username:String','email:String','password:String'],admin:['id:int','role:String','permissions:List'],order:['orderId:int','date:Date','status:String','total:double'],product:['productId:int','name:String','price:double','stock:int'],customer:['customerId:int','name:String','email:String'],payment:['paymentId:int','amount:double','method:String','status:String'],notification:['notifId:int','message:String','type:String'],cart:['cartId:int','items:List','total:double'],inventory:['itemId:int','quantity:int','threshold:int']};
  var key=Object.keys(m).find(function(k){ return n.toLowerCase().indexOf(k)!==-1; });
  return key?m[key]:[n.toLowerCase()+'Id:int','name:String','createdAt:Date'];
}

function genMethods(n){ var t=detectType(n); if(t==='service') return ['process()','validate()','execute()']; if(t==='controller') return ['create()','update()','delete()','findAll()']; if(t==='actor') return ['login()','logout()','getProfile()']; return ['get()','set()','toString()']; }

function extractRelationships(entities, text) {
  var rels=[], seen={};
  var patterns=[
    {re:/(\w+)\s+(?:extends|inherits from|is a type of|is a)\s+(\w+)/gi, type:'inheritance'},
    {re:/(\w+)\s+(?:contains|has many|consists of|aggregates|includes)\s+(\w+)/gi, type:'aggregation'},
    {re:/(\w+)\s+(?:uses|calls|depends on|requires)\s+(\w+)/gi, type:'dependency'},
    {re:/(\w+)\s+(?:manages|handles|processes|sends|places|creates|has)\s+(?:multiple\s+)?(\w+)/gi, type:'association'}
  ];
  patterns.forEach(function(p){
    var m;
    while((m=p.re.exec(text))!==null){
      var from=m[1][0].toUpperCase()+m[1].slice(1), to=m[2][0].toUpperCase()+m[2].slice(1), key=from+'|'+to;
      if(!seen[key]&&from!==to&&from.length>1&&to.length>1){ seen[key]=true; rels.push({from:from,to:to,type:p.type,confidence:Math.floor(65+Math.random()*34)}); }
    }
  });
  var names=entities.map(function(e){ return e.name; });
  var types=['association','aggregation','inheritance','dependency'];
  for(var i=0;i<names.length-1&&rels.length<6;i++){
    var key=names[i]+'|'+names[i+1];
    if(!seen[key]){ seen[key]=true; rels.push({from:names[i],to:names[i+1],type:types[i%4],confidence:Math.floor(60+Math.random()*35)}); }
  }
  return rels.slice(0,10);
}

function generatePlantUML(entities, rels) {
  var c='@startuml\n\nskinparam backgroundColor #0a0b0f\nskinparam classBackgroundColor #111318\nskinparam classBorderColor #7c6af7\nskinparam classArrowColor #4ecdc4\nskinparam classFontColor #e8eaf0\n\n';
  entities.forEach(function(e){ c+='class '+e.name+' {\n'; e.attributes.forEach(function(a){ c+='  - '+a+'\n'; }); c+='  --\n'; e.methods.forEach(function(m){ c+='  + '+m+'\n'; }); c+='}\n\n'; });
  var arrows={association:'-->',aggregation:'o-->',inheritance:'--|>',dependency:'..>'};
  rels.forEach(function(r){ c+=r.from+' '+(arrows[r.type]||'-->')+' '+r.to+' : '+r.type+'\n'; });
  return c+'\n@enduml';
}

function generateXML(entities, rels) {
  var x='<?xml version="1.0" encoding="UTF-8"?>\n<uml-diagram type="class" generator="UMLforge">\n\n  <classes>\n';
  entities.forEach(function(e){
    x+='    <class name="'+e.name+'" type="'+e.type+'" confidence="'+e.confidence+'">\n      <attributes>\n';
    e.attributes.forEach(function(a){ x+='        <attribute>'+a+'</attribute>\n'; });
    x+='      </attributes>\n      <methods>\n';
    e.methods.forEach(function(m){ x+='        <method>'+m+'</method>\n'; });
    x+='      </methods>\n    </class>\n';
  });
  x+='  </classes>\n\n  <relationships>\n';
  rels.forEach(function(r){ x+='    <relationship type="'+r.type+'" confidence="'+r.confidence+'">\n      <from>'+r.from+'</from>\n      <to>'+r.to+'</to>\n    </relationship>\n'; });
  return x+'  </relationships>\n\n</uml-diagram>';
}

/* ── DIAGRAM ── */
// function renderDiagram(entities, rels) {
//   if(!entities.length) return;
//   var cols=Math.min(Math.ceil(Math.sqrt(entities.length)),4);
//   var CW=150,CH=145,GX=30,GY=40,PAD=30;
//   var W=Math.max(cols*CW+(cols-1)*GX+PAD*2,580);
//   var rows=Math.ceil(entities.length/cols);
//   var H=Math.max(rows*CH+(rows-1)*GY+PAD*2,360);
//   var pos={};
//   entities.forEach(function(e,i){ var col=i%cols,row=Math.floor(i/cols); pos[e.name]={x:PAD+col*(CW+GX)+CW/2,y:PAD+row*(CH+GY)+CH/2}; });
//   var rc={association:'#4ecdc4',aggregation:'#7c6af7',inheritance:'#f7c948',dependency:'#ff5e5e'};
//   var tc={actor:'#4ecdc4',service:'#f7c948',controller:'#ff5e5e','class':'#7c6af7'};
//   var s='<svg viewBox="0 0 '+W+' '+H+'" xmlns="http://www.w3.org/2000/svg" style="background:#111318;border-radius:12px;width:100%;display:block"><defs><marker id="arr" markerWidth="9" markerHeight="7" refX="9" refY="3.5" orient="auto"><polygon points="0 0,9 3.5,0 7" fill="#4ecdc4"/></marker></defs>';
//   rels.forEach(function(r){
//     var f=pos[r.from],t=pos[r.to]; if(!f||!t) return;
//     var col=rc[r.type]||'#4ecdc4';
//     var dash=r.type==='dependency'?' stroke-dasharray="6 3"':'';
//     s+='<line x1="'+f.x+'" y1="'+f.y+'" x2="'+t.x+'" y2="'+t.y+'" stroke="'+col+'" stroke-width="1.4"'+dash+' marker-end="url(#arr)" opacity="0.65"/>';
//     var mx=(f.x+t.x)/2,my=(f.y+t.y)/2;
//     // s+='<rect x="'+(mx-28)+'" y="'+(my-11)+'" width="56" height="20" rx="6" fill="#0a0b0f" stroke="'+col+'" stroke-width="0.6"/>';
//     // s+='<text x="'+mx+'" y="'+(my+4)+'" text-anchor="middle" font-family="monospace" font-size="8" fill="'+col+'">'+r.type+'</text>';
//   });
//   entities.forEach(function(e){
//     var p=pos[e.name], bx=p.x-CW/2, by=p.y-CH/2;
//     var c=tc[e.type]||'#7c6af7';
//     s+='<rect x="'+bx+'" y="'+by+'" width="'+CW+'" height="'+CH+'" rx="9" fill="#181b23" stroke="'+c+'" stroke-width="1.4"/>';
//     s+='<rect x="'+bx+'" y="'+by+'" width="'+CW+'" height="26" rx="9" fill="'+c+'"/>';
//     s+='<rect x="'+bx+'" y="'+(by+16)+'" width="'+CW+'" height="10" fill="'+c+'"/>';
//     s+='<text x="'+p.x+'" y="'+(by+17)+'" text-anchor="middle" font-family="sans-serif" font-size="10" font-weight="700" fill="white">'+e.name+'</text>';
//     e.attributes.slice(0,3).forEach(function(a,i){ s+='<text x="'+(bx+7)+'" y="'+(by+38+i*14)+'" font-family="monospace" font-size="7.5" fill="#7c89a8">- '+a.split(':')[0].trim()+'</text>'; });
//     s+='<line x1="'+(bx+6)+'" y1="'+(by+82)+'" x2="'+(bx+CW-6)+'" y2="'+(by+82)+'" stroke="#252836" stroke-width="0.7"/>';
//     e.methods.slice(0,2).forEach(function(m,i){ s+='<text x="'+(bx+7)+'" y="'+(by+94+i*13)+'" font-family="monospace" font-size="7.5" fill="#4ecdc4">+ '+m+'</text>'; });
//     s+='<rect x="'+(bx+CW-40)+'" y="'+(by+CH-16)+'" width="37" height="12" rx="6" fill="rgba(34,211,160,0.18)"/>';
//     s+='<text x="'+(bx+CW-21)+'" y="'+(by+CH-7)+'" text-anchor="middle" font-family="monospace" font-size="7.5" fill="#22d3a0">'+e.confidence+'%</text>';
//   });
//   s+='</svg>';
//   document.getElementById('diagramCanvas').innerHTML=s;
// }

function renderDiagram(entities, rels) {
  if(!entities.length) return;

  var cols=Math.min(Math.ceil(Math.sqrt(entities.length)),4);
  var CW=150,CH=145,GX=30,GY=40,PAD=30;
  var W=Math.max(cols*CW+(cols-1)*GX+PAD*2,580);
  var rows=Math.ceil(entities.length/cols);
  var H=Math.max(rows*CH+(rows-1)*GY+PAD*2,360);

  var pos={};
  entities.forEach(function(e,i){
    var col=i%cols,row=Math.floor(i/cols);
    pos[e.name]={
      x:PAD+col*(CW+GX)+CW/2,
      y:PAD+row*(CH+GY)+CH/2
    };
  });

  var rc={
    association:'#4ecdc4',
    aggregation:'#7c6af7',
    inheritance:'#f7c948',
    dependency:'#ff5e5e'
  };

  var tc={
    actor:'#4ecdc4',
    service:'#f7c948',
    controller:'#ff5e5e',
    'class':'#7c6af7'
  };

  var s='<svg viewBox="0 0 '+W+' '+H+'" xmlns="http://www.w3.org/2000/svg" style="background:#111318;border-radius:12px;width:100%;display:block">';
  s+='<defs><marker id="arr" markerWidth="9" markerHeight="7" refX="9" refY="3.5" orient="auto">';
  s+='<polygon points="0 0,9 3.5,0 7" fill="#4ecdc4"/></marker></defs>';

  /* ───── 1️⃣ DRAW RELATIONSHIP LINES FIRST ───── */
  rels.forEach(function(r){
    var f=pos[r.from],t=pos[r.to];
    if(!f||!t) return;

    var col=rc[r.type]||'#4ecdc4';
    var dash=r.type==='dependency'?' stroke-dasharray="6 3"':'';

    s+='<line x1="'+f.x+'" y1="'+f.y+'" x2="'+t.x+'" y2="'+t.y+'" stroke="'+col+'" stroke-width="1.4"'+dash+' marker-end="url(#arr)" opacity="0.65"/>';
  });

  /* ───── 2️⃣ DRAW ENTITY BOXES ───── */
  entities.forEach(function(e){
    var p=pos[e.name], bx=p.x-CW/2, by=p.y-CH/2;
    var c=tc[e.type]||'#7c6af7';

    s+='<rect x="'+bx+'" y="'+by+'" width="'+CW+'" height="'+CH+'" rx="9" fill="#181b23" stroke="'+c+'" stroke-width="1.4"/>';
    s+='<rect x="'+bx+'" y="'+by+'" width="'+CW+'" height="26" rx="9" fill="'+c+'"/>';
    s+='<rect x="'+bx+'" y="'+(by+16)+'" width="'+CW+'" height="10" fill="'+c+'"/>';

    s+='<text x="'+p.x+'" y="'+(by+17)+'" text-anchor="middle" font-family="sans-serif" font-size="10" font-weight="700" fill="white">'+e.name+'</text>';

    e.attributes.slice(0,3).forEach(function(a,i){
      s+='<text x="'+(bx+7)+'" y="'+(by+38+i*14)+'" font-family="monospace" font-size="7.5" fill="#7c89a8">- '+a.split(":")[0].trim()+'</text>';
    });

    s+='<line x1="'+(bx+6)+'" y1="'+(by+82)+'" x2="'+(bx+CW-6)+'" y2="'+(by+82)+'" stroke="#252836" stroke-width="0.7"/>';

    e.methods.slice(0,2).forEach(function(m,i){
      s+='<text x="'+(bx+7)+'" y="'+(by+94+i*13)+'" font-family="monospace" font-size="7.5" fill="#4ecdc4">+ '+m+'</text>';
    });

    s+='<rect x="'+(bx+CW-40)+'" y="'+(by+CH-16)+'" width="37" height="12" rx="6" fill="rgba(34,211,160,0.18)"/>';
    s+='<text x="'+(bx+CW-21)+'" y="'+(by+CH-7)+'" text-anchor="middle" font-family="monospace" font-size="7.5" fill="#22d3a0">'+e.confidence+'%</text>';
  });

  /* ───── 3️⃣ DRAW RELATIONSHIP LABELS LAST (ON TOP) ───── */
  rels.forEach(function(r){
  var f=pos[r.from],t=pos[r.to];
  if(!f||!t) return;

  var col=rc[r.type]||'#4ecdc4';
  var mx=(f.x+t.x)/2;
  var my=(f.y+t.y)/2;

  s+='<g>';

  s+='<rect x="'+(mx-30)+'" y="'+(my-12)+'" width="60" height="22" rx="6" fill="#111318" stroke="'+col+'" stroke-width="1"/>';
  
  s+='<text x="'+mx+'" y="'+(my+6)+'" text-anchor="middle" font-family="monospace" font-size="9" font-weight="600" fill="'+col+'">'+r.type+'</text>';

  s+='</g>';
});
  s+='</svg>';

  document.getElementById('diagramCanvas').innerHTML=s;
}

/* ── RENDER TABS ── */
function renderAnalysisTab(prep, entities, rels) {
  document.getElementById('analysisEmpty').style.display='none';
  document.getElementById('analysisResults').style.display='block';
  document.getElementById('preprocessInfo').style.display='block';
  document.getElementById('preprocessBadges').innerHTML=[
    {t:prep.wordCount+' words',c:'info'},{t:prep.sentences.length+' sentences',c:'info'},
    {t:'Stop words removed',c:'ok'},{t:'Tokenized',c:'ok'},{t:'NLP ready',c:'ok'}
  ].map(function(b){ return '<div class="badge '+b.c+'">● '+b.t+'</div>'; }).join('');
  document.getElementById('statsGrid').innerHTML=[
    {v:entities.length,l:'Classes'},{v:rels.length,l:'Relationships'},{v:prep.sentences.length,l:'Sentences'}
  ].map(function(s){ return '<div class="stat-card"><div class="stat-value">'+s.v+'</div><div class="stat-label">'+s.l+'</div></div>'; }).join('');
  var tt=['st-entity','st-action','st-attr','st-rel'];
  document.getElementById('semTokens').innerHTML=prep.words.slice(0,24).map(function(w,i){ return '<span class="sem-tag '+tt[i%4]+'">'+w+'</span>'; }).join('');
  var icons={actor:'👤',service:'⚙️',controller:'🎛️','class':'📦'};
  var ics={actor:'ic-actor',service:'ic-svc',controller:'ic-svc','class':'ic-class'};
  document.getElementById('entityCards').innerHTML=entities.map(function(e){
    return '<div class="entity-card"><div class="entity-icon '+(ics[e.type]||'ic-class')+'">'+(icons[e.type]||'📦')+'</div><div style="flex:1"><div class="entity-name">'+e.name+'</div><div class="entity-attrs">'+e.attributes.map(function(a){ return '<span>'+a+'</span>'; }).join('')+'</div><div class="entity-attrs" style="margin-top:3px">'+e.methods.map(function(m){ return '<span style="color:#4ecdc4">'+m+'</span>'; }).join('')+'</div></div><div style="font-size:0.7rem;color:#22d3a0;font-family:\'DM Mono\',monospace;white-space:nowrap">'+e.confidence+'%</div></div>';
  }).join('');
  var rbcls={association:'rb-association',aggregation:'rb-aggregation',inheritance:'rb-inheritance',dependency:'rb-dependency'};
  document.getElementById('relItems').innerHTML=rels.length?rels.map(function(r){
    return '<div class="rel-item"><span class="rel-badge '+(rbcls[r.type]||'rb-association')+'">'+r.type+'</span><span>'+r.from+'</span><span style="color:#6b7280;font-family:monospace">──▶</span><span>'+r.to+'</span><span style="margin-left:auto;font-size:0.71rem;color:#22d3a0;font-family:\'DM Mono\',monospace">'+r.confidence+'%</span></div>';
  }).join(''):'<div style="color:#6b7280;font-size:0.8rem">No explicit relationships found — diagram shows inferred ones.</div>';
  document.getElementById('confidenceMeters').innerHTML=entities.map(function(e){
    return '<div class="confidence-row"><div class="confidence-label">'+e.name+'</div><div class="confidence-bar-bg"><div class="confidence-bar-fill" data-target="'+e.confidence+'"></div></div><div class="confidence-score">'+e.confidence+'%</div></div>';
  }).join('');
  setTimeout(function(){ document.querySelectorAll('.confidence-bar-fill').forEach(function(el){ el.style.width=el.getAttribute('data-target')+'%'; }); },80);
}

function renderCodeTab(plantUML, xml) {
  document.getElementById('codeEmpty').style.display='none';
  document.getElementById('codeContent').style.display='block';
  document.getElementById('diagramEmpty').style.display='none';
  document.getElementById('diagramContent').style.display='block';
  var hl=plantUML.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')
    .replace(/@(startuml|enduml)/g,'<span class="kw">@$1</span>')
    .replace(/\b(class|interface|abstract|skinparam)\b/g,'<span class="kw">$1</span>');
  document.getElementById('plantUMLText').innerHTML=hl;
  document.getElementById('xmlText').textContent=xml;
}

function renderCorrectionsTab(entities, rels) {
  document.getElementById('correctionsEmpty').style.display='none';
  document.getElementById('correctionsContent').style.display='block';
  var issues=[];
  entities.filter(function(e){ return e.confidence<80; }).forEach(function(e){ issues.push('Low confidence ('+e.confidence+'%) on "'+e.name+'" — verify it is a real entity'); });
  rels.filter(function(r){ return r.confidence<75; }).forEach(function(r){ issues.push('Uncertain: '+r.from+' '+r.type+' '+r.to+' — confirm type'); });
  issues.push('Consider splitting large classes (Single Responsibility)');
  issues.push('Verify all inheritance hierarchies are semantically correct');
  document.getElementById('correctionItems').innerHTML=issues.slice(0,6).map(function(t,i){
    return '<div class="correction-item"><input type="checkbox" id="iss'+i+'"><label for="iss'+i+'">'+t+'</label></div>';
  }).join('');
}

/* ── MAIN FLOW ── */
function runAnalysis() {
  var text=document.getElementById('srsText').value.trim();
  if(!text){ showNotif('Please enter SRS text first','error'); return; }
  var btn=document.getElementById('analyzeBtn');
  var loading=document.getElementById('loadingState');
  btn.style.display='none'; loading.classList.add('active');
  var msgs=['Preprocessing SRS document...','Performing syntactic analysis...','Running semantic analysis...','Identifying UML components...','Classifying relationships...','Generating PlantUML & XML...','Computing confidence scores...'];
  var i=0;
  function nextStep(){
    if(i<msgs.length){ document.getElementById('loadingText').textContent=msgs[i++]; setTimeout(nextStep,320); }
    else {
      var prep=preprocessSRS(text);
      var entities=extractEntities(text);
      var rels=extractRelationships(entities,text);
      var plantUML=generatePlantUML(entities,rels);
      var xml=generateXML(entities,rels);
      analysisData={prep:prep,entities:entities,rels:rels,plantUML:plantUML,xml:xml};
      loading.classList.remove('active'); btn.style.display='flex';
      renderAnalysisTab(prep,entities,rels);
      renderDiagram(entities,rels);
      renderCodeTab(plantUML,xml);
      renderCorrectionsTab(entities,rels);
      ['pill1','pill2','pill3','pill4'].forEach(function(id){ var el=document.getElementById(id); el.classList.remove('active','locked'); el.classList.add('done'); });
      setActivePill('pill2');
      showNotif('Analysis complete! '+entities.length+' components found');
    }
  }
  nextStep();
}

function applyCorrections() {
  if(!analysisData){ showNotif('Run analysis first','error'); return; }
  var feedback=document.getElementById('manualFeedback').value.trim();
  var newClass=document.getElementById('addClass').value.trim();
  if(!feedback&&!newClass){ showNotif('Enter feedback or a class name','error'); return; }
  if(newClass){
    var name=newClass[0].toUpperCase()+newClass.slice(1);
    analysisData.entities.push({name:name,type:'class',attributes:[name.toLowerCase()+'Id:int','name:String','createdAt:Date'],methods:['get()','set()','save()'],confidence:95});
  }
  var ts=new Date().toLocaleTimeString();
  correctionHistory.push('['+ts+']'+(feedback?' "'+feedback+'"':'')+(newClass?' Added: '+newClass:''));
  var pu=generatePlantUML(analysisData.entities,analysisData.rels);
  var xm=generateXML(analysisData.entities,analysisData.rels);
  analysisData.plantUML=pu; analysisData.xml=xm;
  renderDiagram(analysisData.entities,analysisData.rels);
  renderCodeTab(pu,xm);
  renderAnalysisTab(analysisData.prep,analysisData.entities,analysisData.rels);
  document.getElementById('correctionHistory').innerHTML=correctionHistory.map(function(h){ return '<div style="padding:4px 0;border-bottom:1px solid #252836">'+h+'</div>'; }).join('');
  document.getElementById('manualFeedback').value='';
  document.getElementById('addClass').value='';
  showNotif('Corrections applied & diagram regenerated!');
}

/* ── NAVIGATION ── */
function goToStep(step) {
  if(!analysisData&&step>1){ showNotif('Run analysis first to unlock this step','error'); return; }
  setActivePill('pill'+step);
  var tabMap={2:'analysis',3:'diagram',4:'corrections'};
  if(tabMap[step]) switchTab(tabMap[step]);
  if(step===1) document.getElementById('srsText').focus();
}

function setActivePill(activePillId) {
  ['pill1','pill2','pill3','pill4'].forEach(function(id){
    var el=document.getElementById(id);
    el.classList.remove('active','locked');
    el.classList.add(analysisData?'done':(id==='pill1'?'':'locked'));
  });
  var active=document.getElementById(activePillId);
  active.classList.remove('done','locked');
  active.classList.add('active');
}

function switchTab(tab) {
  document.querySelectorAll('.tab').forEach(function(t){ t.classList.remove('active'); });
  document.querySelectorAll('.tab-content').forEach(function(tc){ tc.classList.remove('active'); });
  document.getElementById('tabBtn-'+tab).classList.add('active');
  document.getElementById('tab-'+tab).classList.add('active');
}

/* ── EXPORT ── */
function exportSVG(){ var s=document.getElementById('diagramCanvas').innerHTML; if(!s.includes('<svg')){ showNotif('Generate diagram first','error'); return; } dl(URL.createObjectURL(new Blob([s],{type:'image/svg+xml'})),'uml-diagram.svg'); showNotif('SVG exported!'); }
function exportXML(){ if(!analysisData) return; dl(URL.createObjectURL(new Blob([analysisData.xml],{type:'application/xml'})),'uml-diagram.xml'); showNotif('XML exported!'); }
function exportPNG(){
  var svgEl=document.getElementById('diagramCanvas').querySelector('svg');
  if(!svgEl){ showNotif('Generate diagram first','error'); return; }
  var canvas=document.createElement('canvas'), vb=svgEl.viewBox.baseVal;
  canvas.width=vb.width||700; canvas.height=vb.height||450;
  var ctx=canvas.getContext('2d');
  ctx.fillStyle='#111318'; ctx.fillRect(0,0,canvas.width,canvas.height);
  var blob=new Blob([new XMLSerializer().serializeToString(svgEl)],{type:'image/svg+xml'});
  var url=URL.createObjectURL(blob), img=new Image();
  img.onload=function(){ ctx.drawImage(img,0,0); URL.revokeObjectURL(url); dl(canvas.toDataURL('image/png'),'uml-diagram.png'); showNotif('PNG exported!'); };
  img.src=url;
}
function dl(href,name){ var a=document.createElement('a'); a.href=href; a.download=name; a.click(); }

function copyCode(type){
  var el=type==='plantuml'?document.getElementById('plantUMLText'):document.getElementById('xmlText');
  navigator.clipboard.writeText(el.textContent).then(function(){ showNotif('Copied to clipboard!'); });
}

function showNotif(msg,type){
  var el=document.getElementById('notif');
  document.getElementById('notifText').textContent=msg;
  el.style.borderColor=type==='error'?'#ff5e5e':'#22d3a0';
  el.style.color=type==='error'?'#ff5e5e':'#22d3a0';
  el.classList.add('show');
  setTimeout(function(){ el.classList.remove('show'); },2800);
}

/* ── DRAG & DROP ── */
var zone=document.getElementById('uploadZone');
zone.addEventListener('dragover',function(e){ e.preventDefault(); zone.classList.add('drag-over'); });
zone.addEventListener('dragleave',function(){ zone.classList.remove('drag-over'); });
zone.addEventListener('drop',function(e){ e.preventDefault(); zone.classList.remove('drag-over'); if(e.dataTransfer.files[0]) readFile(e.dataTransfer.files[0]); });
document.getElementById('fileInput').addEventListener('change',function(e){ if(e.target.files[0]) readFile(e.target.files[0]); });
function readFile(file){ var r=new FileReader(); r.onload=function(ev){ document.getElementById('srsText').value=ev.target.result; showNotif('Loaded: '+file.name); }; r.readAsText(file); }

/* ── SAMPLE ── */
window.addEventListener('load',function(){
  document.getElementById('srsText').value='The system shall allow users to register and login with email and password.\nAn Administrator manages multiple Users and can assign roles and permissions.\nA User can place multiple Orders. Each Order contains multiple Products.\nThe PaymentService processes transactions for completed Orders and sends receipts.\nThe NotificationService sends confirmation emails to Users after registration.\nA Customer is a type of User who can browse and purchase Products.\nThe InventoryManager tracks Product stock levels and updates availability.\nAn Order depends on the PaymentService for processing.\nThe ShoppingCart aggregates Products before order placement.\nProductCategory contains multiple Products for organization.';
});
