const express = require('express');
const session = require('express-session');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const bcrypt = require('bcryptjs');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const app = express();
const PORT = process.env.PORT || 3000;
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
const DB_FILE = path.join(DATA_DIR, 'database.json');
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD;
const SESSION_SECRET = process.env.SESSION_SECRET;
const ADMIN_HASH = ADMIN_PASSWORD ? bcrypt.hashSync(ADMIN_PASSWORD, 10) : null;
if (!ADMIN_PASSWORD || !SESSION_SECRET) {
  console.error('กรุณากำหนด ADMIN_PASSWORD และ SESSION_SECRET ใน Environment Variables');
  process.exit(1);
}
fs.mkdirSync(DATA_DIR, { recursive: true });
const starter = [
  ['zh','你好','Nǐ hǎo',['ขอบคุณ','สวัสดี','ลาก่อน','ขอโทษ'],1,'你好 แปลว่าสวัสดี'],
  ['jp','ありがとう','Arigatou',['ขอบคุณ','สวัสดี','ลาก่อน','ขอโทษ'],0,'ありがとう แปลว่าขอบคุณ'],
  ['zh','老师','Lǎoshī',['นักเรียน','คุณหมอ','คุณครู','ตำรวจ'],2,'老师 หมายถึงคุณครู'],
  ['jp','猫','Neko',['สุนัข','แมว','นก','ปลา'],1,'猫 แปลว่าแมว'],
  ['zh','水','Shuǐ',['ไฟ','ดิน','น้ำ','ลม'],2,'水 แปลว่าน้ำ'],
  ['jp','こんにちは','Konnichiwa',['ราตรีสวัสดิ์','สวัสดี','ขอบคุณ','ลาก่อน'],1,'こんにちは ใช้ทักทายว่าสวัสดี'],
  ['zh','再见','Zàijiàn',['ลาก่อน','สวัสดี','ขอโทษ','ขอบคุณ'],0,'再见 แปลว่าลาก่อน'],
  ['jp','犬','Inu',['แมว','ปลา','สุนัข','ม้า'],2,'犬 แปลว่าสุนัข'],
  ['zh','妈妈','Māma',['พ่อ','แม่','พี่ชาย','น้องสาว'],1,'妈妈 หมายถึงแม่'],
  ['jp','先生','Sensei',['คุณครู','เพื่อน','พ่อ','นักเรียน'],0,'先生 หมายถึงคุณครูหรืออาจารย์'],
  ['en','Hello','เฮล-โล',['ขอบคุณ','สวัสดี','ลาก่อน','ขอโทษ'],1,'Hello แปลว่าสวัสดี'],
  ['en','Thank you','แธงค์-คิว',['ขอบคุณ','สวัสดี','ใช่','ไม่ใช่'],0,'Thank you แปลว่าขอบคุณ'],
  ['en','Teacher','ที-เชอร์',['นักเรียน','คุณครู','คุณหมอ','ตำรวจ'],1,'Teacher หมายถึงคุณครู'],
  ['en','Cat','แคท',['สุนัข','นก','แมว','ปลา'],2,'Cat แปลว่าแมว'],
  ['en','Water','วอ-เทอร์',['ไฟ','น้ำ','ดิน','ลม'],1,'Water แปลว่าน้ำ']
];
if (!fs.existsSync(DB_FILE)) {
  const questions = starter.map((q) => ({id:crypto.randomUUID(),lang:q[0],word:q[1],roman:q[2],answers:q[3],correct:q[4],why:q[5]}));
  fs.writeFileSync(DB_FILE, JSON.stringify({questions,scores:[]}, null, 2));
}
function readDB(){return JSON.parse(fs.readFileSync(DB_FILE,'utf8'));}
function writeDB(db){const tmp=DB_FILE+'.tmp';fs.writeFileSync(tmp,JSON.stringify(db,null,2));fs.renameSync(tmp,DB_FILE);}
app.use(helmet({contentSecurityPolicy:false}));
app.use(express.json({limit:'30kb'}));
app.use(session({secret:SESSION_SECRET,resave:false,saveUninitialized:false,cookie:{httpOnly:true,sameSite:'lax',secure:process.env.NODE_ENV==='production',maxAge:8*60*60*1000}}));
app.use('/api/admin/login',rateLimit({windowMs:15*60*1000,limit:8,standardHeaders:true,legacyHeaders:false}));
const requireAdmin=(req,res,next)=>req.session?.admin?next():res.status(401).json({error:'กรุณาเข้าสู่ระบบแอดมินก่อน'});
app.use(express.static(path.join(__dirname,'public')));
app.get('/api/questions',(req,res)=>res.json({questions:readDB().questions}));
app.post('/api/scores',(req,res)=>{const {score,total,seconds,mode}=req.body||{};if(!Number.isInteger(score)||!Number.isInteger(total)||score<0||total<1||score>total||!Number.isFinite(seconds)||!['mix','zh','jp','en'].includes(mode))return res.status(400).json({error:'ข้อมูลคะแนนไม่ถูกต้อง'});const db=readDB();db.scores.unshift({score,total,seconds,mode,date:new Date().toLocaleString('th-TH')});db.scores=db.scores.slice(0,200);writeDB(db);res.json({ok:true});});
app.post('/api/admin/login',async(req,res)=>{const password=String(req.body?.password||'');if(!await bcrypt.compare(password,ADMIN_HASH))return res.status(401).json({error:'รหัสผ่านไม่ถูกต้อง'});req.session.admin=true;res.json({ok:true});});
app.get('/api/admin/me',requireAdmin,(req,res)=>res.json({ok:true}));
app.post('/api/admin/logout',requireAdmin,(req,res)=>req.session.destroy(()=>res.json({ok:true})));
app.get('/api/admin/dashboard',requireAdmin,(req,res)=>{const db=readDB(),scores=db.scores||[];const avg=scores.length?Math.round(scores.reduce((s,g)=>s+g.score,0)/scores.length*10)/10:0;res.json({questions:db.questions,totalQuestions:db.questions.length,totalGames:scores.length,averageScore:avg,recentGames:scores.slice(0,12)});});
function validate(q){return q&&['zh','jp','en'].includes(q.lang)&&typeof q.word==='string'&&q.word.trim().length>0&&q.word.length<=80&&Array.isArray(q.answers)&&q.answers.length===4&&q.answers.every(a=>typeof a==='string'&&a.trim().length>0&&a.length<=100)&&Number.isInteger(q.correct)&&q.correct>=0&&q.correct<4;}
app.post('/api/admin/questions',requireAdmin,(req,res)=>{const q=req.body;if(!validate(q))return res.status(400).json({error:'กรุณากรอกคำถามและตัวเลือกให้ครบ 4 ข้อ'});const db=readDB();const item={id:crypto.randomUUID(),lang:q.lang,word:q.word.trim(),roman:String(q.roman||'').slice(0,100),answers:q.answers.map(a=>a.trim()),correct:q.correct,why:String(q.why||'').slice(0,300)};db.questions.push(item);writeDB(db);res.json({question:item});});
app.put('/api/admin/questions/:id',requireAdmin,(req,res)=>{const q=req.body;if(!validate(q))return res.status(400).json({error:'ข้อมูลคำถามไม่ถูกต้อง'});const db=readDB(),i=db.questions.findIndex(x=>x.id===req.params.id);if(i<0)return res.status(404).json({error:'ไม่พบคำถาม'});db.questions[i]={...db.questions[i],lang:q.lang,word:q.word.trim(),roman:String(q.roman||'').slice(0,100),answers:q.answers.map(a=>a.trim()),correct:q.correct,why:String(q.why||'').slice(0,300)};writeDB(db);res.json({ok:true});});
app.delete('/api/admin/questions/:id',requireAdmin,(req,res)=>{const db=readDB(),before=db.questions.length;db.questions=db.questions.filter(q=>q.id!==req.params.id);if(db.questions.length===before)return res.status(404).json({error:'ไม่พบคำถาม'});writeDB(db);res.json({ok:true});});
app.get('*',(req,res)=>res.sendFile(path.join(__dirname,'public','index.html')));
app.listen(PORT,()=>console.log(`Language Quest running on port ${PORT}`));
