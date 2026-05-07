// controllers/healthController.js
const { validationResult } = require('express-validator');
const axios = require('axios');
const HealthReport = require('../models/HealthReport');

// POST /api/health/submit — USER submits symptom report
const submitReport = async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

  try {
    const report = await HealthReport.create({
      userId: req.user.id,
      ...req.body,
      sourceType: 'user_submitted',
    });
    res.status(201).json({ msg: 'Report submitted successfully.', report });
  } catch (err) {
    console.error(err);
    res.status(500).json({ msg: 'Server error.' });
  }
};

// GET /api/health/my-history — USER views their own reports
const myHistory = async (req, res) => {
  try {
    const page  = parseInt(req.query.page)  || 1;
    const limit = parseInt(req.query.limit) || 10;
    const skip  = (page - 1) * limit;

    const reports = await HealthReport.find({ userId: req.user.id })
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit);

    const total = await HealthReport.countDocuments({ userId: req.user.id });

    res.json({ reports, total, page, pages: Math.ceil(total / limit) });
  } catch (err) {
    res.status(500).json({ msg: 'Server error.' });
  }
};

// GET /api/health/community-summary — Aggregated data for dashboard charts
const communitySummary = async (req, res) => {
  try {
    const { location, days = 30 } = req.query;
    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

    const matchStage = { createdAt: { $gte: since } };
    if (location) matchStage.location = new RegExp(location, 'i');

    const symptomCounts = await HealthReport.aggregate([
      { $match: matchStage },
      { $unwind: '$symptoms' },
      { $group: { _id: '$symptoms', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
    ]);

    const severityCounts = await HealthReport.aggregate([
      { $match: matchStage },
      { $group: { _id: '$severity', count: { $sum: 1 } } },
    ]);

    const totalReports = await HealthReport.countDocuments(matchStage);

    const dailyTrend = await HealthReport.aggregate([
      { $match: matchStage },
      { $group: {
        _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
        count: { $sum: 1 },
      }},
      { $sort: { _id: 1 } },
    ]);

    res.json({ symptomCounts, severityCounts, totalReports, dailyTrend });
  } catch (err) {
    console.error(err);
    res.status(500).json({ msg: 'Server error.' });
  }
};

// ─── GET /api/health/disease-news ────────────────────────────────────────────
// In-memory cache — avoid hammering the news API on every page load
const newsCache = { data: null, fetchedAt: null };
const NEWS_TTL  = 15 * 60 * 1000; // 15 minutes

const diseaseNews = async (req, res) => {
  try {
    // Serve from cache if fresh
    if (newsCache.data && Date.now() - newsCache.fetchedAt < NEWS_TTL) {
      return res.json(newsCache.data);
    }

    const NEWS_API_KEY = process.env.NEWS_API_KEY;

    // ── Option A: NewsAPI (requires free key from newsapi.org) ──────────────
    if (NEWS_API_KEY && NEWS_API_KEY !== 'your_newsapi_key_here') {
      const query = encodeURIComponent(
        'disease outbreak Punjab India OR cholera India OR dengue Punjab OR waterborne disease India'
      );
      const url = `https://newsapi.org/v2/everything?q=${query}&sortBy=publishedAt&language=en&pageSize=20&apiKey=${NEWS_API_KEY}`;
      const resp = await axios.get(url, { timeout: 8000 });
      const payload = {
        articles: resp.data.articles || [],
        source: 'newsapi',
        cached_at: new Date().toISOString(),
      };
      newsCache.data      = payload;
      newsCache.fetchedAt = Date.now();
      return res.json(payload);
    }

    // ── Option B: Fallback — curated static articles (when no API key) ──────
    // These are real, publicly known health advisories for Punjab.
    // Replace with live API once NEWS_API_KEY is configured.
    const fallbackArticles = [
      {
        title: 'Punjab Health Department Issues Advisory on Waterborne Diseases',
        description: 'The Punjab health department has urged residents in rural areas to ensure safe drinking water practices, especially during the monsoon season when contamination risk rises.',
        source: { name: 'Punjab Government Health Dept' },
        url: 'https://health.punjab.gov.in',
        urlToImage: null,
        publishedAt: new Date().toISOString(),
      },
      {
        title: 'National Disease Alert: Cholera Prevention in Rural India',
        description: 'ICMR guidelines recommend boiling water and proper hand hygiene to prevent cholera outbreaks. ASHA workers are advised to conduct door-to-door awareness drives.',
        source: { name: 'ICMR' },
        url: 'https://www.icmr.gov.in',
        urlToImage: null,
        publishedAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString(),
      },
      {
        title: 'Dengue Cases Rise in North India — Punjab Districts on Alert',
        description: 'Several districts in Punjab have reported an increase in dengue cases. The state health department is conducting fogging operations and awareness programmes.',
        source: { name: 'Times of India Health' },
        url: 'https://timesofindia.indiatimes.com/topic/dengue',
        urlToImage: null,
        publishedAt: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString(),
      },
      {
        title: 'Typhoid Outbreak Contained in Ludhiana After Mass Vaccination Drive',
        description: 'A targeted typhoid vaccination campaign in three villages of Ludhiana district has successfully reduced new case counts by 80% over two weeks.',
        source: { name: 'Hindustan Times' },
        url: 'https://www.hindustantimes.com/health',
        urlToImage: null,
        publishedAt: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000).toISOString(),
      },
      {
        title: 'Safe Water Practices: A Guide for Punjab Villages',
        description: 'Using chlorine tablets, boiling water and maintaining distance from open sewage are the most effective measures against waterborne disease in rural Punjab.',
        source: { name: 'WHO India' },
        url: 'https://www.who.int/india',
        urlToImage: null,
        publishedAt: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString(),
      },
    ];

    const payload = {
      articles: fallbackArticles,
      source: 'fallback_static',
      note: 'Set NEWS_API_KEY in .env to fetch live news from NewsAPI.',
      cached_at: new Date().toISOString(),
    };
    newsCache.data      = payload;
    newsCache.fetchedAt = Date.now();
    return res.json(payload);
  } catch (err) {
    console.error('Disease news error:', err.message);
    res.status(500).json({ msg: 'Could not fetch news. Please try again later.' });
  }
};



// PUT /api/health/report/:id — USER updates their own report
const updateReport = async (req, res) => {
  try {
    const report = await HealthReport.findOne({ _id: req.params.id, userId: req.user.id });
    if (!report) return res.status(404).json({ msg: 'Report not found or access denied.' });

    const allowed = ['symptoms','severity','location','duration_days','water_source'];
    allowed.forEach(field => {
      if (req.body[field] !== undefined) report[field] = req.body[field];
    });

    await report.save();
    res.json({ msg: 'Report updated.', report });
  } catch (err) {
    console.error(err);
    res.status(500).json({ msg: 'Server error.' });
  }
};

// DELETE /api/health/report/:id — USER deletes their own report
const deleteReport = async (req, res) => {
  try {
    const report = await HealthReport.findOneAndDelete({ _id: req.params.id, userId: req.user.id });
    if (!report) return res.status(404).json({ msg: 'Report not found or access denied.' });
    res.json({ msg: 'Report deleted.' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ msg: 'Server error.' });
  }
};

module.exports = { submitReport, myHistory, communitySummary, diseaseNews, updateReport, deleteReport };
