// backend/seed.js
// Run: node seed.js  (from inside backend/ folder)
require('dotenv').config();
const mongoose = require('mongoose');
const User          = require('./models/User');
const HealthReport  = require('./models/HealthReport');
const AshaReport    = require('./models/AshaReport');
const Alert         = require('./models/Alert');
const PredictionLog = require('./models/PredictionLog');

if (!process.env.MONGO_URI) { console.error('❌ MONGO_URI missing in .env'); process.exit(1); }

const daysAgo = (n) => new Date(Date.now() - n * 24 * 60 * 60 * 1000);
const rand = (a, b) => Math.floor(Math.random() * (b - a + 1)) + a;
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

async function seed() {
  console.log('\n🔌 Connecting to MongoDB...');
  await mongoose.connect(process.env.MONGO_URI);
  console.log('✅ Connected\n');

  // Remove previous demo data
  const DEMO_EMAILS = ['admin@smarthealth.com','asha1@smarthealth.com','asha2@smarthealth.com','user1@smarthealth.com','user2@smarthealth.com','user3@smarthealth.com'];
  const existing = await User.find({ email: { $in: DEMO_EMAILS } });
  const ids = existing.map(u => u._id);
  if (ids.length) {
    await HealthReport.deleteMany({ userId: { $in: ids } });
    await AshaReport.deleteMany({ ashaId: { $in: ids } });
    await User.deleteMany({ _id: { $in: ids } });
    console.log('🗑  Cleared previous demo users');
  }
  await PredictionLog.deleteMany({});
  await Alert.deleteMany({});
  console.log('🗑  Cleared prediction logs + alerts\n');

  // CREATE USERS — using User.hashPassword() exactly as login uses
  console.log('👤 Creating accounts...');
  const admin = await User.create({ name:'Dr. Rajesh Kumar', email:'admin@smarthealth.com', passwordHash: await User.hashPassword('Admin@1234'), role:'ADMIN', phone:'+919876543210', location:'Ludhiana, Punjab', isActive:true });
  const asha1 = await User.create({ name:'Sunita Devi',      email:'asha1@smarthealth.com', passwordHash: await User.hashPassword('Asha@1234'),  role:'ASHA',  phone:'+919812345678', location:'Ludhiana', isActive:true });
  const asha2 = await User.create({ name:'Priya Sharma',     email:'asha2@smarthealth.com', passwordHash: await User.hashPassword('Asha@1234'),  role:'ASHA',  phone:'+919823456789', location:'Amritsar', isActive:true });
  const user1 = await User.create({ name:'Harpreet Singh',   email:'user1@smarthealth.com', passwordHash: await User.hashPassword('User@1234'),  role:'USER',  phone:'+919834567890', location:'Ludhiana', isActive:true });
  const user2 = await User.create({ name:'Manpreet Kaur',    email:'user2@smarthealth.com', passwordHash: await User.hashPassword('User@1234'),  role:'USER',  phone:'+919845678901', location:'Amritsar', isActive:true });
  const user3 = await User.create({ name:'Gurjeet Pal',      email:'user3@smarthealth.com', passwordHash: await User.hashPassword('User@1234'),  role:'USER',  phone:'+919856789012', location:'Bathinda', isActive:true });
  console.log('  ✅ admin@smarthealth.com  /  Admin@1234');
  console.log('  ✅ asha1@smarthealth.com  /  Asha@1234');
  console.log('  ✅ asha2@smarthealth.com  /  Asha@1234');
  console.log('  ✅ user1@smarthealth.com  /  User@1234\n');

  // HEALTH REPORTS — 30 days
  console.log('🩺 Inserting health reports...');
  const SYMS = ['diarrhea','nausea','vomiting','fever','stomach_pain','headache','typhoid','cholera'];
  const SEVS = ['mild','mild','mild','moderate','moderate','severe'];
  const WS   = ['well','well','river','tap','borehole'];
  const LOCS = ['Ludhiana','Amritsar','Bathinda','Jalandhar','Patiala'];
  const UIDS = [user1._id, user2._id, user3._id];
  const hDocs = [];
  for (let d = 29; d >= 0; d--) {
    for (let j = 0; j < rand(3, 7); j++) {
      const s1 = pick(SYMS); const s2 = pick(SYMS);
      hDocs.push({ userId:pick(UIDS), symptoms:s1===s2?[s1]:[s1,s2], severity:pick(SEVS), duration_days:rand(1,7), location:pick(LOCS), water_source:pick(WS), sourceType:'user_submitted', createdAt:daysAgo(d), updatedAt:daysAgo(d) });
    }
  }
  await HealthReport.insertMany(hDocs);
  console.log(`  ✅ ${hDocs.length} health reports\n`);

  // ASHA REPORTS — 8 weeks × 5 villages
  console.log('📋 Inserting ASHA reports...');
  const VILLAGES = [{code:'PB-LDH-001',asha:asha1},{code:'PB-LDH-002',asha:asha1},{code:'PB-ASR-001',asha:asha2},{code:'PB-ASR-002',asha:asha2},{code:'PB-BTI-001',asha:asha1}];
  const WQO = ['clear','clear','turbid','coloured'];
  const SNO = ['good','moderate','moderate','poor'];
  const aDocs = [];
  for (let w = 7; w >= 0; w--) {
    for (const v of VILLAGES) {
      const d=rand(1,8),t=rand(0,3),c=rand(0,2),f=rand(1,5);
      aDocs.push({
        ashaId:v.asha._id, village_code:v.code, households_visited:rand(15,40),
        cases:[{age_group:'child',symptom:'diarrhea',count:d},{age_group:'adult',symptom:'fever',count:f},...(t>0?[{age_group:'adult',symptom:'typhoid',count:t}]:[]),...(c>0?[{age_group:'adult',symptom:'cholera',count:c}]:[])],
        water_quality_obs:pick(WQO), sanitation_obs:pick(SNO), collection_period:'weekly',
        period_start:daysAgo(w*7+6), period_end:daysAgo(w*7), reviewed:w>3, createdAt:daysAgo(w*7), updatedAt:daysAgo(w*7)
      });
    }
  }
  await AshaReport.insertMany(aDocs);
  console.log(`  ✅ ${aDocs.length} ASHA reports\n`);

  // ALERTS
  console.log('🔔 Inserting alerts...');
  await Alert.insertMany([
    { title:'⚠️ Outbreak Risk — PB-LDH-001', message:'ML model detected 87% outbreak risk in Ludhiana. Immediate investigation needed.', severity:'critical', target_role:'ALL', source:'ml_auto', sentBy:admin._id, createdAt:daysAgo(2), updatedAt:daysAgo(2) },
    { title:'Boil Water Advisory — Ludhiana', message:'Elevated turbidity in open wells. All residents must boil water before drinking.', severity:'high', target_role:'ALL', source:'manual', sentBy:admin._id, createdAt:daysAgo(5), updatedAt:daysAgo(5) },
    { title:'⚠️ Typhoid Rising — Amritsar', message:'9 new typhoid cases reported this week. Extra vigilance required.', severity:'high', target_role:'ALL', source:'ml_auto', sentBy:admin._id, createdAt:daysAgo(3), updatedAt:daysAgo(3) },
    { title:'Cholera Prevention Camp — 25 April', message:'Free health camp at Primary Health Centre. All ASHA workers must attend.', severity:'medium', target_role:'ASHA', source:'manual', sentBy:admin._id, createdAt:daysAgo(7), updatedAt:daysAgo(7) },
    { title:'ORS Tablets Dispatched', message:'ORS packets dispatched to Ludhiana and Amritsar districts. Collect from PHC.', severity:'low', target_role:'ALL', source:'manual', sentBy:admin._id, createdAt:daysAgo(10), updatedAt:daysAgo(10) },
  ]);
  console.log('  ✅ 5 alerts\n');

  // PREDICTION LOGS — 30 days
  console.log('🤖 Inserting prediction logs...');
  const VCL = ['PB-LDH-001','PB-LDH-002','PB-ASR-001','PB-ASR-002','PB-BTI-001'];
  const WST = ['well','river','tap','borehole'];
  const pDocs = [];
  for (let d = 29; d >= 0; d--) {
    for (let p = 0; p < rand(1, 3); p++) {
      const vil = pick(VCL);
      const conf = parseFloat((Math.random() * 0.55 + 0.40).toFixed(4));
      const risk = conf >= 0.65 ? 1 : 0;
      const old = d > 7;
      pDocs.push({
        input_features:{ rainfall_mm:rand(0,90), temperature_c:rand(20,40), flood_event:rand(0,1), cases_reported:rand(2,18), diarrhea_count:rand(1,10), typhoid_count:rand(0,4), cholera_count:rand(0,3), sanitation_score:parseFloat(Math.random().toFixed(2)), population_density:rand(200,900), water_source_type:pick(WST), village_code:vil },
        predicted_risk:risk, confidence:conf,
        flags:['SENSOR_IMPUTED: ph_level=7.2','SENSOR_IMPUTED: turbidity_ntu=3.8','SENSOR_IMPUTED: tds_ppm=280.0','ALL_SENSORS_IMPUTED: no real sensor data was provided'],
        data_source:'asha_only', model_version:'1.0-xgboost', village_code:vil, collection_period:'weekly',
        confirmed_outbreak: old ? (risk===1 ? (Math.random()>0.25) : false) : null,
        confirmed_by: old ? admin._id : undefined,
        confirmed_at: old ? daysAgo(d-1) : undefined,
        createdAt:daysAgo(d), updatedAt:daysAgo(d)
      });
    }
  }
  await PredictionLog.insertMany(pDocs);
  console.log(`  ✅ ${pDocs.length} prediction logs\n`);

  console.log('═══════════════════════════════════════════════════════');
  console.log('✅  SEED COMPLETE');
  console.log('───────────────────────────────────────────────────────');
  console.log('   ADMIN : admin@smarthealth.com  /  Admin@1234');
  console.log('   ASHA  : asha1@smarthealth.com  /  Asha@1234');
  console.log('   ASHA  : asha2@smarthealth.com  /  Asha@1234');
  console.log('   USER  : user1@smarthealth.com  /  User@1234');
  console.log('   USER  : user2@smarthealth.com  /  User@1234');
  console.log('═══════════════════════════════════════════════════════\n');

  await mongoose.disconnect();
  process.exit(0);
}

seed().catch(err => { console.error('\n❌ Seed failed:', err.message); process.exit(1); });
