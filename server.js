require('dotenv').config();
const express=require('express');
const helmet=require('helmet');
const rateLimit=require('express-rate-limit');
const Database=require('better-sqlite3');
const jwt=require('jsonwebtoken');
const cron=require('node-cron');
const path=require('path');
const fs=require('fs');
const app=express();
const PORT=Number(process.env.PORT||3000);
const db=new Database(process.env.DB_PATH||path.join(__dirname,'metric.sqlite'));
db.pragma('journal_mode = WAL');
db.exec(`CREATE TABLE IF NOT EXISTS events(id INTEGER PRIMARY KEY,visitor TEXT,kind TEXT,city_a TEXT,city_b TEXT,created_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE INDEX IF NOT EXISTS events_created ON events(created_at);
CREATE TABLE IF NOT EXISTS feedback(id INTEGER PRIMARY KEY,name TEXT,email TEXT,category TEXT NOT NULL,message TEXT NOT NULL,status TEXT DEFAULT 'new',created_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS data_cache(key TEXT PRIMARY KEY,value TEXT,updated_at TEXT DEFAULT CURRENT_TIMESTAMP);`);
app.use(helmet({contentSecurityPolicy:false}));
app.use(express.json({limit:'30kb'}));
app.use('/api/',rateLimit({windowMs:60*1000,max:100,standardHeaders:true,legacyHeaders:false}));
const SITE_URL=(process.env.SITE_URL||'https://YOUR-DOMAIN.com').replace(/\/$/,'');
const htmlEscape=v=>String(v).replace(/[&<>\"]+/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;'}[c]));
app.get('/robots.txt',(req,res)=>res.type('text/plain').send('User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /api/admin\nSitemap: '+SITE_URL+'/sitemap.xml\n'));
app.get('/sitemap.xml',(req,res)=>{const pairs=[['تهران','پاریس'],['تهران','استانبول'],['تهران','دبی'],['لندن','نیویورک'],['پاریس','رم'],['توکیو','سئول']];const urls=[SITE_URL+'/',SITE_URL+'/privacy.html',SITE_URL+'/terms.html',...pairs.map(p=>SITE_URL+'/compare/'+encodeURIComponent(p[0])+'/'+encodeURIComponent(p[1]))];res.type('application/xml').send('<?xml version=\"1.0\" encoding=\"UTF-8\"?><urlset xmlns=\"http://www.sitemaps.org/schemas/sitemap/0.9\">'+urls.map(u=>'<url><loc>'+u+'</loc></url>').join('')+'</urlset>')});
app.get('/compare/:cityA/:cityB',(req,res)=>{const a=String(req.params.cityA).slice(0,100),b=String(req.params.cityB).slice(0,100);const html=fs.readFileSync(path.join(__dirname,'public','index.html'),'utf8');const url=SITE_URL+'/compare/'+encodeURIComponent(a)+'/'+encodeURIComponent(b);const title='مقایسه '+a+' و '+b+' | فاصله و زمان سفر — متریک';const desc='مقایسه شهرهای '+a+' و '+b+'؛ فاصله مستقیم، مسیر رانندگی، زمان تقریبی سفر، اختلاف ساعت و آب‌وهوا در متریک.';const page=html.replace('value=\"تهران\"','value=\"'+htmlEscape(a)+'\"').replace('value=\"پاریس\"','value=\"'+htmlEscape(b)+'\"').replace(/<title>[^<]*<\/title>/, '<title>'+htmlEscape(title)+'</title>').replace('https://YOUR-DOMAIN.com/',url+'/').replace(/<meta name=\"description\" content=\"[^\"]*\">/, '<meta name=\"description\" content=\"'+htmlEscape(desc)+'\">');res.type('html').send(page)});
const safe=(v,n=100)=>String(v||'').trim().slice(0,n);
app.post('/api/event',(req,res)=>{
 const visitor=safe(req.body.visitor,80),kind=safe(req.body.kind,40),a=safe(req.body.cityA,120),b=safe(req.body.cityB,120);
 if(!visitor||!['page_view','compare'].includes(kind))return res.status(400).json({error:'invalid event'});
 db.prepare('INSERT INTO events(visitor,kind,city_a,city_b) VALUES(?,?,?,?)').run(visitor,kind,a,b);
 res.status(204).end();
});
app.post('/api/feedback',(req,res)=>{
 const name=safe(req.body.name,80),email=safe(req.body.email,160),category=safe(req.body.category,40),message=safe(req.body.message,3000);
 if(message.length<5)return res.status(400).json({error:'پیام کوتاه است'});
 db.prepare('INSERT INTO feedback(name,email,category,message) VALUES(?,?,?,?)').run(name,email,category||'general',message);
 res.json({ok:true,message:'پیام ثبت شد. ممنون از بازخوردت.'});
});
const adminLimiter=rateLimit({windowMs:15*60*1000,max:8,standardHeaders:true,legacyHeaders:false});
app.post('/api/admin/login',adminLimiter,(req,res)=>{
 const u=safe(req.body.username,100),p=String(req.body.password||'');
 if(!process.env.ADMIN_USERNAME||!process.env.ADMIN_PASSWORD||!process.env.JWT_SECRET)return res.status(503).json({error:'تنظیمات مدیر در سرور کامل نیست'});
 if(u!==process.env.ADMIN_USERNAME||p!==process.env.ADMIN_PASSWORD)return res.status(401).json({error:'نام کاربری یا رمز اشتباه است'});
 const token=jwt.sign({role:'admin'},process.env.JWT_SECRET,{expiresIn:'8h'});res.json({token,expiresIn:28800});
});
function admin(req,res,next){try{const h=req.headers.authorization||'';const token=h.startsWith('Bearer ')?h.slice(7):'';const x=jwt.verify(token,process.env.JWT_SECRET);if(x.role!=='admin')throw Error();next()}catch{return res.status(401).json({error:'unauthorized'})}}
app.get('/api/admin/stats',admin,(req,res)=>{
 const days=Math.max(1,Math.min(90,Number(req.query.days)||30));
 const since=`-${days} days`;
 const scalar=(sql,...args)=>db.prepare(sql).get(...args);
 const daily=db.prepare(`SELECT date(created_at) day, count(*) visits, count(DISTINCT visitor) visitors, sum(kind='compare') comparisons FROM events WHERE created_at>=datetime('now',?) GROUP BY date(created_at) ORDER BY day`).all(since);
 const popular=db.prepare(`SELECT city_a,city_b,count(*) count FROM events WHERE kind='compare' AND created_at>=datetime('now',?) GROUP BY city_a,city_b ORDER BY count DESC LIMIT 12`).all(since);
 const totals=scalar(`SELECT count(*) events,count(DISTINCT visitor) visitors,sum(kind='compare') comparisons FROM events WHERE created_at>=datetime('now',?)`,since);
 const feedback=db.prepare('SELECT id,name,email,category,message,status,created_at FROM feedback ORDER BY id DESC LIMIT 100').all();
 res.json({days,totals,daily,popular,feedback});
});
app.patch('/api/admin/feedback/:id',admin,(req,res)=>{const status=['new','read','resolved'].includes(req.body.status)?req.body.status:'new';db.prepare('UPDATE feedback SET status=? WHERE id=?').run(status,Number(req.params.id));res.json({ok:true})});
async function autoGenerateAiNote(sourceRows){
 if(!process.env.OPENAI_API_KEY)return null;
 const source=(sourceRows||[]).slice(0,40);
 const response=await fetch('https://api.openai.com/v1/responses',{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+process.env.OPENAI_API_KEY},body:JSON.stringify({model:process.env.OPENAI_MODEL||'gpt-6-luna',input:[{role:'system',content:'Write a concise Persian and English explanatory note based only on the supplied data. Do not invent, extrapolate, or claim data is current beyond its source year. Clearly mention source and year. Return plain text.'},{role:'user',content:'Dataset refreshed from World Bank / UNESCO; rows: '+JSON.stringify(source)}],max_output_tokens:500})});
 if(!response.ok)throw Error('AI API status '+response.status);const data=await response.json();const note=(data.output||[]).flatMap(x=>x.content||[]).filter(x=>x.type==='output_text').map(x=>x.text).join('\n').slice(0,5000);if(!note)throw Error('AI did not return text');db.prepare('INSERT INTO data_cache(key,value,updated_at) VALUES(?,?,CURRENT_TIMESTAMP) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=CURRENT_TIMESTAMP').run('ai_note',JSON.stringify({text:note,basedOn:new Date().toISOString(),source:'World Bank / UNESCO'}));return note;
}
// Pull fresh, attributable indicator data daily. No AI is allowed to invent missing values.
async function refreshIndicators(){
 try{
  const url='https://api.worldbank.org/v2/country/all/indicator/SE.ADT.LITR.ZS?format=json&mrv=1&per_page=300';
  const r=await fetch(url,{headers:{'User-Agent':'MetricWorld/1.0 contact: admin'}});if(!r.ok)throw Error('World Bank '+r.status);
  const d=await r.json();const rows=(d[1]||[]).filter(x=>x.value!==null).map(x=>({country:x.country?.value,code:x.countryiso3code,year:x.date,value:x.value,source:'World Bank / UNESCO Institute for Statistics',indicator:'Adult literacy rate (% ages 15 and above)'}));
  db.prepare('INSERT INTO data_cache(key,value,updated_at) VALUES(?,?,CURRENT_TIMESTAMP) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=CURRENT_TIMESTAMP').run('adult_literacy',JSON.stringify(rows));
  console.log('Updated literacy indicator:',rows.length);
  if(process.env.OPENAI_API_KEY){try{await autoGenerateAiNote(rows);console.log('AI explanation refreshed')}catch(e){console.error('AI refresh failed:',e.message)}}
 }catch(e){console.error('Indicator refresh failed:',e.message)}
}
app.get('/api/data/literacy',(req,res)=>{const row=db.prepare('SELECT value,updated_at FROM data_cache WHERE key=?').get('adult_literacy');if(!row)return res.status(503).json({error:'indicator not cached yet'});res.set('Cache-Control','public, max-age=3600');res.json({updatedAt:row.updated_at,rows:JSON.parse(row.value)})});
app.post('/api/admin/ai-refresh',admin,async(req,res)=>{if(!process.env.OPENAI_API_KEY)return res.status(503).json({error:'OPENAI_API_KEY در سرور تنظیم نشده'});const row=db.prepare('SELECT value,updated_at FROM data_cache WHERE key=?').get('adult_literacy');if(!row)return res.status(503).json({error:'ابتدا داده منبع رسمی را دریافت کنید'});try{const note=await autoGenerateAiNote(JSON.parse(row.value));res.json({ok:true,note})}catch(e){res.status(502).json({error:'AI refresh failed: '+e.message})}});
app.get('/api/data/ai-note',(req,res)=>{const row=db.prepare('SELECT value,updated_at FROM data_cache WHERE key=?').get('ai_note');if(!row)return res.status(404).json({error:'No generated note yet'});res.set('Cache-Control','public, max-age=3600');res.json({updatedAt:row.updated_at,...JSON.parse(row.value)})});
cron.schedule('17 3 * * *',refreshIndicators,{timezone:'UTC'});
app.get('/admin',(req,res)=>res.sendFile(path.join(__dirname,'public','admin.html')));
app.get('/health',(req,res)=>res.json({ok:true,service:'metric-world'}));
app.use(express.static(path.join(__dirname,'public'),{maxAge:'1h'}));
app.listen(PORT,()=>{console.log(`Metric World listening on ${PORT}`);refreshIndicators()});
