const $=id=>document.getElementById(id);
const read=(key,fallback)=>{try{return JSON.parse(localStorage.getItem(key))??fallback}catch{return fallback}};
const status=t=>{$('s6status').textContent=t};
function save(key,value){try{localStorage.setItem(key,JSON.stringify(value));return true}catch{status('Opslag mislukt. Maak een export of maak ruimte vrij.');return false}}
const dateKey=(d=new Date())=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const START='2026-12-26', key='sixpack-lifestyle-v1', fields={steps:[0,150000],distance:[0,150],sleep:[0,24],activeKcal:[0,10000],heart:[25,250],weight:[30,250]};
let db=read(key,{health:{},checks:{},food:{},water:{},rest:{},body:{},shopping:{},photos:[]});
for(const [k,v] of Object.entries({health:{},checks:{},food:{},water:{},rest:{},body:{},shopping:{},photos:[]}))db[k]??=v;
const persist=()=>save(key,db);const validDate=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&!isNaN(Date.parse(d+'T12:00:00'))&&dateKey(new Date(d+'T12:00:00'))===d&&d<=dateKey();
function cleanRow(row){if(!row||!validDate(row.date))throw Error('Ongeldige datum (gebruik JJJJ-MM-DD).');let out={date:row.date};for(const [k,[min,max]] of Object.entries(fields)){if(row[k]===undefined||row[k]===null||String(row[k]).trim()==='')continue;let n=Number(String(row[k]).replace(',','.'));if(!Number.isFinite(n)||n<min||n>max)throw Error('Ongeldige waarde voor '+k);out[k]=k==='steps'?Math.round(n):Math.round(n*100)/100}if(Object.keys(out).length<2)throw Error('Geen meetgegevens.');return out}
function parseImport(text){let t=text.trim();if(t.length>200000)throw Error('Importtekst te groot.');if(t.startsWith('{')||t.startsWith('[')){let j=JSON.parse(t);return (Array.isArray(j)?j:[j]).map(cleanRow)}return t.split(/\r?\n/).filter(Boolean).map(line=>{let [tag,date,steps,distance,sleep,activeKcal,heart,weight]=line.split(';');if(tag.trim()!=='S6HEALTH')throw Error('Gebruik het S6HEALTH-formaat uit de installatiehandleiding.');return cleanRow({date:date?.trim(),steps,distance,sleep,activeKcal,heart,weight})})}
function mergeRows(rows,source){for(const {date,...values} of rows)db.health[date]={...db.health[date],...values,source,updated:new Date().toISOString()};if(!persist())return;status(rows.length+' dag(en) verwerkt. Laatste import: '+new Date().toLocaleString('nl-NL'));render()}
function doImport(text){try{mergeRows(parseImport(text),'Opdrachten/import')}catch(e){status('Import niet gelukt: '+e.message)}}
$('s6shortcut').onclick=()=>{location.href='shortcuts://run-shortcut?name='+encodeURIComponent('SIXPACK Gezondheid')};
$('s6import').onclick=()=>doImport($('s6paste').value);
$('s6clipboard').onclick=async()=>{try{const t=await navigator.clipboard.readText();$('s6paste').value=t;doImport(t)}catch{status('Klembord niet toegankelijk. Plak de tekst in het importveld en tik op Importeer.')}};
function fragment(){if(!location.hash.startsWith('#health='))return;let raw=location.hash.slice(8);try{const t=decodeURIComponent(raw);doImport(t)}catch{status('Ongeldige koppeling.')}history.replaceState(null,'',location.pathname+location.search+'#daily')}
window.addEventListener('hashchange',fragment);
const defs={HKQuantityTypeIdentifierStepCount:'steps',HKQuantityTypeIdentifierDistanceWalkingRunning:'distance',HKCategoryTypeIdentifierSleepAnalysis:'sleep',HKQuantityTypeIdentifierActiveEnergyBurned:'activeKcal',HKQuantityTypeIdentifierHeartRate:'heart',HKQuantityTypeIdentifierBodyMass:'weight'};
let xmlGroups={};
function appleDate(t){return new Date(t.replace(/^(\d{4}-\d\d-\d\d) (\d\d:\d\d:\d\d) ([+-]\d\d)(\d\d)$/,'$1T$2$3:$4'))}
$('s6xml').onchange=async()=>{let f=$('s6xml').files[0];if(!f)return;try{if(f.size>80000000)throw Error('Export groter dan 80 MB. Gebruik de Opdracht voor dagelijkse import.');const text=await f.text();const doc=new DOMParser().parseFromString(text,'application/xml');if(doc.querySelector('parsererror')||doc.documentElement.nodeName!=='HealthData')throw Error('Kies export.xml uit de Apple Gezondheid-export.');let since=new Date();since.setDate(since.getDate()-30);since.setHours(0,0,0,0);xmlGroups={};for(const r of doc.getElementsByTagName('Record')){let k=defs[r.getAttribute('type')];if(!k)continue;let start=appleDate(r.getAttribute('startDate')||''),end=appleDate(r.getAttribute('endDate')||'');if(isNaN(start)||isNaN(end)||end<since||start>new Date())continue;let src=(r.getAttribute('sourceName')||'Onbekend')+' · '+(r.getAttribute('device')||'').slice(0,250);let val=r.getAttribute('value'),unit=r.getAttribute('unit');if(k==='sleep'&&!/Asleep/i.test(val))continue;if(k!=='sleep'){val=Number(val);if(!Number.isFinite(val)||val<0)continue;if(k==='distance'){if(unit==='m')val/=1000;else if(unit==='mi')val*=1.609344;else if(unit!=='km')continue}if(k==='weight'){if(unit==='lb')val*=0.45359237;else if(unit!=='kg')continue}if(k==='activeKcal'){if(unit==='kJ')val/=4.184;else if(unit!=='kcal')continue}}((xmlGroups[k]??={})[src]??=[]).push({start:+start,end:+end,val})}let host=$('s6sources');host.replaceChildren();for(const [k,sources] of Object.entries(xmlGroups)){let label=document.createElement('label');label.textContent=k+' – bron';let sel=document.createElement('select');sel.dataset.metric=k;sel.add(new Option('Niet importeren',''));for(const [src,records] of Object.entries(sources).sort((a,b)=>b[1].length-a[1].length))sel.add(new Option(src.slice(0,150)+' ('+records.length+')',src));if(Object.keys(sources).length===1)sel.selectedIndex=1;label.append(sel);host.append(label)}$('s6xmlapply').hidden=!Object.keys(xmlGroups).length;status('XML gelezen. Kies één bron per meettype. Geen upload.')}catch(e){status('XML niet verwerkt: '+e.message)}};
$('s6xmlapply').onclick=()=>{let result={};for(const sel of $('s6sources').querySelectorAll('select')){if(!sel.value)continue;let k=sel.dataset.metric, rows=xmlGroups[k][sel.value]||[],days={};for(const r of rows){let d=dateKey(new Date(k==='sleep'?r.end:r.start));if(!validDate(d))continue;(days[d]??=[]).push(r)}for(const [date,rs] of Object.entries(days)){let n;if(k==='sleep'){let spans=rs.map(r=>[r.start,r.end]).sort((a,b)=>a[0]-b[0]);let end=0,total=0;for(const [a,b] of spans){if(b>Math.max(a,end))total+=b-Math.max(a,end);end=Math.max(end,b)}n=total/3600000}else if(k==='heart')n=rs.reduce((s,r)=>s+r.val,0)/rs.length;else if(k==='weight')n=rs.sort((a,b)=>b.end-a.end)[0].val;else{let unique=new Map(rs.map(r=>[r.start+':'+r.end+':'+r.val,r]));n=[...unique.values()].reduce((s,r)=>s+r.val,0)}try{Object.assign(result[date]??={date},cleanRow({date,[k]:n}))}catch{}}}let rows=Object.values(result).filter(r=>Object.keys(r).length>1);if(rows.length)mergeRows(rows,'Apple XML · gekozen bron');else status('Geen geldige gegevens geselecteerd.');xmlGroups={};$('s6xmlapply').hidden=true;$('s6sources').replaceChildren();$('s6xml').value=''};
const day=()=>dateKey();const getDay=()=>db.health[day()]||{};const num=(n,s='')=>n===undefined||n===null?'—':n.toLocaleString('nl-NL',{maximumFractionDigits:2})+s;
function el(tag,txt){let e=document.createElement(tag);if(txt!==undefined)e.textContent=txt;return e}function btn(txt,fn){let e=el('button',txt);e.type='button';e.onclick=fn;return e}
function graph(host,title,values,unit){let box=el('div');box.className='lifePanel';box.append(el('h3',title));let good=values.filter(x=>Number.isFinite(x.v));if(!good.length){box.append(el('p','Nog geen metingen.'));host.append(box);return}let min=Math.min(...good.map(x=>x.v)),max=Math.max(...good.map(x=>x.v)),den=max-min||1;for(const p of good.slice(-7)){let line=el('div');line.className='s6list';let label=el('small',p.d),bar=el('progress');bar.max=1;bar.value=max===min?1:0.1+0.9*(p.v-min)/den;bar.style.flex='1';line.append(label,bar,el('span',num(p.v,unit)));box.append(line)}host.append(box)}
function render(){const t=day(),h=getDay(),c=db.checks[t],hist=read('sixpack-history',[]),practice=read('sixpack-practice',[]),meas=read('sixpack-measure',[]);let cards=$('s6cards');cards.replaceChildren();for(const [label,val] of [['Stappen',num(h.steps)],['Afstand',num(h.distance,' km')],['Slaap',num(h.sleep,' uur')],['Actieve energie',num(h.activeKcal,' kcal')],['Hartslag (import)',num(h.heart,' bpm')],['Gewicht (import)',num(h.weight,' kg')]]){let a=el('article');a.append(el('small',label),el('strong',val));cards.append(a)}
let completed=new Set(hist.filter(x=>x.complete).map(x=>(x.block??0)+':'+x.session));let practiceDays=new Set(practice.filter(x=>x.complete).map(x=>dateKey(new Date(x.date))));let xp=completed.size*100+practiceDays.size*50+Object.keys(db.food).filter(d=>db.food[d].length).length*25+Object.keys(db.checks).length*15+Object.keys(db.rest).filter(d=>db.rest[d]).length*25+Object.keys(db.body).length*25;let level=1+Math.floor(xp/500);$('s6xp').textContent='Level '+level+' · '+xp+' XP · '+(500-xp%500)+' tot volgend level';$('s6level').value=xp%500;$('s6awards').textContent=[completed.size?'🏅 Eerste training':'Eerste training: nog te behalen',practiceDays.size?'🛡 Techniekstarter':'',completed.size>=36?'🏆 12-wekenheld':'',Object.keys(db.rest).length?'✓ Herstel telt mee':''].filter(Boolean).join(' · ');
$('s6coach').textContent=t<START?'Morgen begint je missie. Vandaag kun je de app testen.':c?.back==='bad'?'Stel de training uit en laat je klachten beoordelen.':c?.energy==='1'?'Vandaag is herstel ook vooruitgang.':c?.work==='heavy'||c?.back==='mild'||c?.sleepq==='poor'?'Kies eventueel Week 0 of een lichte training. Techniek gaat voor.':'Klaar voor een nieuwe dag? Kies een haalbare training of geplande rust.';
let meals=db.food[t]||[],water=db.water[t]||0;let kcal=meals.filter(m=>m.kcal!==null),prot=meals.filter(m=>m.protein!==null);$('s6foodtotal').textContent=meals.length+' registraties · '+(kcal.length?num(kcal.reduce((s,m)=>s+m.kcal,0),' kcal (ingevoerd)'):'Geen kcal ingevuld')+' · '+(prot.length?num(prot.reduce((s,m)=>s+m.protein,0),' g eiwit (ingevoerd)'):'Geen eiwit ingevuld')+' · '+num(water,' ml water');let fl=$('s6foodlog');fl.replaceChildren();meals.forEach((m,i)=>{let r=el('div');r.className='s6list';r.append(el('span',m.meal+': '+m.text+(m.kcal!=null?' · '+(m.coachId?'± ':'')+num(m.kcal,' kcal'):'')+(m.protein!=null?' · '+(m.coachId?'± ':'')+num(m.protein,' g eiwit'):'')),btn('Wis',()=>{db.food[t].splice(i,1);persist();render()}));fl.append(r)});if(water)fl.append(btn('Laatste glas ongedaan maken',()=>{db.water[t]=Math.max(0,water-250);persist();render()}));
let host=$('s6graphs');host.replaceChildren();let days=Object.entries(db.health).sort(([a],[b])=>a.localeCompare(b));for(const [k,label,unit] of [['steps','Stappen',''],['sleep','Slaap',' u'],['distance','Loopafstand',' km'],['weight','Gewicht (Apple Gezondheid)',' kg']])graph(host,label,days.map(([d,v])=>({d:d.slice(5),v:v[k]})),unit);graph(host,'Gewicht (eigen metingen)',meas.map(m=>({d:m.date,v:Number(m.weight)})),' kg');graph(host,'Buikomtrek',meas.filter(m=>m.waist).map(m=>({d:m.date,v:Number(m.waist)})),' cm');for(const [k,n] of [['chest','Borstomtrek'],['arm','Bovenarm']])graph(host,n,Object.entries(db.body).sort().map(([d,v])=>({d:d.slice(5),v:v[k]})),' cm');let logs=read('sixpack-loads',[]);for(const [k,n] of [['squat','Goblet squat'],['pressfloor','Floor press'],['row','Dumbbell row']])graph(host,n,logs.filter(l=>l.key===k&&Number.isFinite(l.load)&&!l.light&&['easy','good'].includes(l.effort)).map(l=>({d:dateKey(new Date(l.date)).slice(5),v:l.load})),' kg');
let photos=$('s6photos');photos.className='s6photogrid';photos.replaceChildren();db.photos.forEach((p,i)=>{let a=el('div'),img=el('img');img.className='s6photo';img.src=p.data;img.alt='Privé voortgangsfoto '+p.date;a.append(el('small',p.date),img,btn('Verwijder',()=>{db.photos.splice(i,1);persist();render()}));photos.append(a)});}
$('s6check').onclick=()=>{let t=day();let c={energy:$('s6energy').value,work:$('s6work').value,back:$('s6back').value,sleepq:$('s6sleepq').value};db.checks[t]=c;persist();$('pain').value=c.back;$('light').checked=c.work==='heavy'||c.energy==='1'||c.energy==='2'||c.back==='mild'||c.sleepq==='poor';status(c.back==='bad'?'Training uitstellen.':c.energy==='1'?'Overweeg een hersteldag.':'Dagcheck opgeslagen en trainingsopties aangepast.');render()};
$('s6rest').onclick=()=>{db.rest[day()]=true;persist();render();status('Hersteldag geregistreerd. Geen straf voor rust.')};
$('s6addfood').onclick=()=>{let text=$('s6food').value.trim();if(!text||!$('s6kcal').checkValidity()||!$('s6protein').checkValidity())return;let t=day();(db.food[t]??=[]).push({meal:$('s6meal').value,text,kcal:$('s6kcal').value===''?null:Number($('s6kcal').value),protein:$('s6protein').value===''?null:Number($('s6protein').value)});persist();for(const k of ['s6food','s6kcal','s6protein'])$(k).value='';render()};
$('s6water').onclick=()=>{let t=day();db.water[t]=(db.water[t]||0)+250;persist();render()};
/* Private, local Coach import. Stable IDs make repeat imports idempotent. */
const foodImportStatus=t=>{$('s6foodimportstatus').textContent=t};
function parseCoachFood(raw){
  if(typeof raw!=='string'||raw.length>50000)throw Error('Importtekst ontbreekt of is te groot.');
  const cleaned=raw.trim().replace(/^```(?:json)?\s*/i,'').replace(/\s*```$/,'');
  const data=JSON.parse(cleaned);
  if(!data||data.type!=='S6FOOD'||!validDate(data.date)||!Array.isArray(data.meals)||data.meals.length>50)throw Error('Gebruik het S6FOOD-overzicht van je coach, met datum en maaltijden.');
  const ids=new Set(), allowed=new Set(['Ontbijt','Lunch','Avondeten','Tussendoor']);
  function optionalNumber(n,max,label){
    if(n===undefined||n===null)return null;
    if(typeof n!=='number'||!Number.isFinite(n)||n<0||n>max)throw Error('Ongeldige '+label+'.');
    return Math.round(n*10)/10;
  }
  const meals=data.meals.map(m=>{
    if(!m||typeof m.id!=='string'||!/^[a-zA-Z0-9_-]{1,60}$/.test(m.id)||ids.has(m.id)||!allowed.has(m.meal)||typeof m.text!=='string'||!m.text.trim()||m.text.trim().length>160)throw Error('Onvolledige of dubbele maaltijd in het overzicht.');
    ids.add(m.id);
    return {coachId:m.id,meal:m.meal,text:m.text.trim(),kcal:optionalNumber(m.kcal,4000,'calorieën'),protein:optionalNumber(m.protein,250,'eiwit')};
  });
  const waterMl=optionalNumber(data.waterMl,10000,'waterhoeveelheid');
  if(!meals.length&&waterMl===null)throw Error('Geen maaltijden of water om te importeren.');
  return {date:data.date,meals,waterMl};
}
function importCoachFood(raw){
  try{
    const data=parseCoachFood(raw), old=db.food[data.date]??[], current=old.slice();
    let added=0, updated=0, skipped=0;
    const normal=s=>String(s??'').trim().replace(/\s+/g,' ').toLocaleLowerCase('nl-NL');
    for(const meal of data.meals){
      const importedIndex=current.findIndex(m=>m.coachId===meal.coachId);
      if(importedIndex>=0){
        if(JSON.stringify(current[importedIndex])===JSON.stringify(meal))skipped++;
        else{current[importedIndex]={...current[importedIndex],...meal};updated++}
      }else if(current.some(m=>!m.coachId&&m.meal===meal.meal&&normal(m.text)===normal(meal.text))){
        skipped++;
      }else{current.push(meal);added++}
    }
    const previousWater=Number(db.water[data.date])||0;
    const newWater=data.waterMl===null?previousWater:Math.max(previousWater,data.waterMl);
    const next={...db,food:{...db.food,[data.date]:current},water:{...db.water}};
    if(data.waterMl!==null)next.water[data.date]=newWater;
    if(!save(key,next)){foodImportStatus('Opslag mislukt. Er is niets geïmporteerd.');return false}
    db=next;render();$('s6foodpaste').value='';
    const waterMessage=data.waterMl===null?'':newWater>previousWater?' · waterdagtotaal bijgewerkt.':' · bestaand waterdagtotaal behouden.';
    foodImportStatus(data.date+': '+added+' toegevoegd, '+updated+' bijgewerkt, '+skipped+' al aanwezig.'+waterMessage+(data.date!==day()?' Eerdere datum opgeslagen.':''));
    return true;
  }catch(e){foodImportStatus('Import niet gelukt: '+(e instanceof SyntaxError?'kopieer het volledige S6FOOD-overzicht.':e.message));return false}
}
$('s6foodimport').onclick=()=>importCoachFood($('s6foodpaste').value);
$('s6foodclipboard').onclick=async()=>{
  let t;
  try{t=await navigator.clipboard.readText()}catch{foodImportStatus('Klembord niet toegankelijk. Plak het overzicht in het veld en tik Importeer.');return}
  $('s6foodpaste').value=t;importCoachFood(t);
};

for(const item of ['Kwark / sojayoghurt','Havermout','Fruit','Volkorenbrood','Eieren / hummus','Groenten','Aardappelen / zilvervliesrijst','Kip / vis / peulvruchten','Ongezouten noten']){let l=el('label'),c=el('input');c.type='checkbox';c.checked=!!db.shopping[item];c.onchange=()=>{db.shopping[item]=c.checked;persist()};l.append(c,document.createTextNode(' '+item));$('s6shopping').append(l)}
$('s6measure').onclick=()=>{let a=$('s6chest'),b=$('s6arm');if(!a.checkValidity()||!b.checkValidity()||(!a.value&&!b.value))return;let t=day();db.body[t]={...db.body[t],...(a.value?{chest:Number(a.value)}:{}),...(b.value?{arm:Number(b.value)}:{})};persist();render()};
$('s6photo').onchange=()=>{let f=$('s6photo').files[0];if(!f)return;if(db.photos.length>=12){status('Maximaal 12 foto’s. Verwijder er eerst één.');return}let u=URL.createObjectURL(f),im=new Image();im.onload=()=>{try{let c=document.createElement('canvas'),s=Math.min(1,640/Math.max(im.width,im.height));c.width=Math.max(1,Math.round(im.width*s));c.height=Math.max(1,Math.round(im.height*s));c.getContext('2d').drawImage(im,0,0,c.width,c.height);db.photos.push({date:day(),data:c.toDataURL('image/jpeg',.65)});if(!persist())db.photos.pop();render()}finally{URL.revokeObjectURL(u);$('s6photo').value=''}};im.onerror=()=>{URL.revokeObjectURL(u);status('Fotoformaat niet ondersteund. Kies JPEG of PNG.')};im.src=u};
$('s6backup').onclick=()=>{let keys=['sixpack-history','sixpack-measure','sixpack-blocks','sixpack-loads','sixpack-practice','sixpack-inventory','sixpack-bases'];let data={version:3,lifestyle:{...db,photos:[]},training:Object.fromEntries(keys.map(k=>[k,read(k,null)]))};let a=el('a'),u=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));a.href=u;a.download='sixpack-backup-'+day()+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)};
window.addEventListener('s6refresh',render);window.addEventListener('storage',()=>{db=read(key,db);render()});document.addEventListener('visibilitychange',()=>{if(!document.hidden){db=read(key,db);render()}});
if(db.checks[day()]){let c=db.checks[day()];for(const [id,k] of [['s6energy','energy'],['s6work','work'],['s6back','back'],['s6sleepq','sleepq']])$(id).value=c[k]}
render();fragment();
