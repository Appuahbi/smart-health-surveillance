// controllers/ashaController.js — FIXED: ObjectId in aggregate $match
const { validationResult } = require('express-validator');
const mongoose  = require('mongoose');
const AshaReport = require('../models/AshaReport');
const path = require('path');
const fs   = require('fs');

const CSV_PATH   = path.join(__dirname,'../../ml-service/data/toy_dataset.csv');
const CSV_HEADER = 'rainfall_mm,temperature_c,flood_event,cases_reported,diarrhea_count,typhoid_count,cholera_count,sanitation_score,population_density,ph_level,turbidity_ntu,tds_ppm,water_source_type,outbreak_risk';

function appendRealDataRow(row) {
  try {
    if (!fs.existsSync(CSV_PATH)) fs.writeFileSync(CSV_PATH, CSV_HEADER+'\n','utf8');
    const line=[row.rainfall_mm??0,row.temperature_c??28,row.flood_event??0,row.cases_reported??0,row.diarrhea_count??0,row.typhoid_count??0,row.cholera_count??0,row.sanitation_score??0.5,row.population_density??400,row.ph_level??'',row.turbidity_ntu??'',row.tds_ppm??'',row.water_source_type??'well',row.outbreak_risk??0].join(',');
    fs.appendFileSync(CSV_PATH, line+'\n','utf8');
  } catch(err) { console.error('CSV append error:',err.message); }
}

function aggregateReports(reports, period) {
  if (!reports.length) return null;
  const sanMap={good:0.8,moderate:0.5,poor:0.15};
  let d=0,t=0,ch=0,total=0;
  for(const r of reports) for(const c of(r.cases||[])){total+=c.count||0;if(c.symptom==='diarrhea')d+=c.count||0;if(c.symptom==='typhoid')t+=c.count||0;if(c.symptom==='cholera')ch+=c.count||0;}
  const sanScore=reports.reduce((a,r)=>a+(sanMap[r.sanitation_obs]??0.5),0)/reports.length;
  return {_period:period,village_code:reports[0].village_code,rainfall_mm:0,temperature_c:28,flood_event:0,cases_reported:total,diarrhea_count:d,typhoid_count:t,cholera_count:ch,sanitation_score:parseFloat(sanScore.toFixed(3)),population_density:400,ph_level:null,turbidity_ntu:null,tds_ppm:null,water_source_type:'well',outbreak_risk:(total>=10||ch>=2||t>=3)?1:0};
}

async function tryMonthlyRollup(villageCode, weekDate) {
  try {
    const d=new Date(weekDate), mStart=new Date(d.getFullYear(),d.getMonth(),1), mEnd=new Date(d.getFullYear(),d.getMonth()+1,0,23,59,59);
    const wr=await AshaReport.find({village_code:villageCode,collection_period:'weekly',period_start:{$gte:mStart,$lte:mEnd}});
    if(wr.length<3) return;
    const mp=path.join(__dirname,'../../ml-service/data/rollup_markers.json');
    let markers={};
    if(fs.existsSync(mp)) markers=JSON.parse(fs.readFileSync(mp,'utf8'));
    const mk=`${villageCode}_${d.getFullYear()}_${d.getMonth()+1}_monthly`;
    if(markers[mk]) return;
    const row=aggregateReports(wr,'monthly');
    if(row){appendRealDataRow(row);markers[mk]=new Date().toISOString();fs.writeFileSync(mp,JSON.stringify(markers,null,2));}
  } catch(err){console.error('Monthly rollup error:',err.message);}
}

const submitReport = async (req,res) => {
  const errors=validationResult(req);
  if(!errors.isEmpty()) return res.status(400).json({errors:errors.array()});
  try {
    const{village_code,households_visited,cases,water_quality_obs,sanitation_obs,notes,period_start,period_end}=req.body;
    const report=await AshaReport.create({ashaId:req.user.id,village_code:village_code.toUpperCase(),households_visited,cases:cases||[],water_quality_obs,sanitation_obs,notes,period_start:period_start||new Date(),period_end:period_end||new Date(),collection_period:'weekly'});
    const sanMap={good:0.8,moderate:0.5,poor:0.15};
    const d=(cases||[]).filter(c=>c.symptom==='diarrhea').reduce((a,c)=>a+c.count,0);
    const t=(cases||[]).filter(c=>c.symptom==='typhoid').reduce((a,c)=>a+c.count,0);
    const ch=(cases||[]).filter(c=>c.symptom==='cholera').reduce((a,c)=>a+c.count,0);
    const total=(cases||[]).reduce((a,c)=>a+c.count,0);
    appendRealDataRow({_period:'weekly',village_code:village_code.toUpperCase(),cases_reported:total,diarrhea_count:d,typhoid_count:t,cholera_count:ch,sanitation_score:sanMap[sanitation_obs]??0.5,outbreak_risk:(total>=5||ch>=1)?1:0});
    setImmediate(()=>tryMonthlyRollup(village_code.toUpperCase(),period_start||new Date()));
    res.status(201).json({msg:'Weekly field report submitted successfully.',report});
  } catch(err){console.error(err);res.status(500).json({msg:'Server error.'});}
};

// KEY FIX: use new mongoose.Types.ObjectId() in aggregate $match
const villageTrends = async (req,res) => {
  try {
    const{village_code}=req.query;
    const findQ={};
    if(village_code) findQ.village_code=village_code.toUpperCase();
    if(req.user.role==='ASHA') findQ.ashaId=req.user.id;
    const reports=await AshaReport.find(findQ).sort({period_start:-1}).limit(52).populate('ashaId','name location');

    // Aggregation needs ObjectId — string won't match
    const aggQ={};
    if(village_code) aggQ.village_code=village_code.toUpperCase();
    if(req.user.role==='ASHA') aggQ.ashaId=new mongoose.Types.ObjectId(req.user.id);

    const villageStats=await AshaReport.aggregate([
      {$match:aggQ},
      {$unwind:'$cases'},
      {$group:{_id:'$village_code',total_cases:{$sum:'$cases.count'},total_households:{$sum:'$households_visited'},report_count:{$sum:1}}},
      {$sort:{total_cases:-1}},
    ]);
    res.json({reports,villageStats});
  } catch(err){console.error(err);res.status(500).json({msg:'Server error.'});}
};

const myReports = async (req,res) => {
  try {
    const page=parseInt(req.query.page)||1,limit=parseInt(req.query.limit)||10,skip=(page-1)*limit;
    const reports=await AshaReport.find({ashaId:req.user.id}).sort({createdAt:-1}).skip(skip).limit(limit);
    const total=await AshaReport.countDocuments({ashaId:req.user.id});
    res.json({reports,total,page,pages:Math.ceil(total/limit)});
  } catch(err){res.status(500).json({msg:'Server error.'});}
};

const updateReport = async (req,res) => {
  try {
    const report=await AshaReport.findOne({_id:req.params.id,ashaId:req.user.id});
    if(!report) return res.status(404).json({msg:'Report not found.'});
    Object.assign(report,req.body);
    await report.save();
    res.json({msg:'Report updated.',report});
  } catch(err){res.status(500).json({msg:'Server error.'});}
};

const deleteReport = async (req,res) => {
  try {
    const report=await AshaReport.findOneAndDelete({_id:req.params.id,ashaId:req.user.id});
    if(!report) return res.status(404).json({msg:'Report not found.'});
    res.json({msg:'Report deleted.'});
  } catch(err){res.status(500).json({msg:'Server error.'});}
};

module.exports={submitReport,villageTrends,myReports,updateReport,deleteReport};
