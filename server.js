const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');

const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors({ origin: ['http://localhost:3000', 'http://127.0.0.1:3000', 'https://unifinderapp.netlify.app'] }));
app.use(express.json());

const UNIVERSITIES_PATH = path.join(__dirname, 'data', 'universities.json');

function loadUniversities() {
  const raw = fs.readFileSync(UNIVERSITIES_PATH, 'utf-8');
  return JSON.parse(raw);
}

/**
 * Normalizes a string for flexible matching (case-insensitive, trimmed).
 */
function normalize(str) {
  return String(str || '').toLowerCase().trim();
}

/**
 * Checks if value matches filter (supports partial match for strings, exact for numbers).
 */
function matchesFilter(value, filterValue, isNumeric = false) {
  if (filterValue === undefined || filterValue === null || filterValue === '') {
    return true;
  }

  if (isNumeric) {
    const numVal = Number(value);
    const numFilter = Number(filterValue);
    return !Number.isNaN(numVal) && !Number.isNaN(numFilter) && numVal === numFilter;
  }

  const v = normalize(value);
  const f = normalize(filterValue);
  return v.includes(f) || f.includes(v);
}

/**
 * Checks if tuition fee falls within range (min-max in USD).
 */
function tuitionInRange(tuition, minFee, maxFee) {
  if ((minFee === undefined || minFee === '' || minFee === null) &&
      (maxFee === undefined || maxFee === '' || maxFee === null)) {
    return true;
  }
  const t = Number(tuition);
  if (Number.isNaN(t)) return false;
  const min = minFee !== undefined && minFee !== '' && minFee !== null ? Number(minFee) : -Infinity;
  const max = maxFee !== undefined && maxFee !== '' && maxFee !== null ? Number(maxFee) : Infinity;
  return t >= min && t <= max;
}

/**
 * Checks if ranking falls within range.
 */
function rankingInRange(ranking, minRank, maxRank) {
  if ((minRank === undefined || minRank === '' || minRank === null) &&
      (maxRank === undefined || maxRank === '' || maxRank === null)) {
    return true;
  }
  const r = Number(ranking);
  if (Number.isNaN(r)) return false;
  const min = minRank !== undefined && minRank !== '' && minRank !== null ? Number(minRank) : -Infinity;
  const max = maxRank !== undefined && maxRank !== '' && maxRank !== null ? Number(maxRank) : Infinity;
  return r >= min && r <= max;
}

/**
 * Checks if established year falls within range.
 */
function yearInRange(year, minYear, maxYear) {
  if ((minYear === undefined || minYear === '' || minYear === null) &&
      (maxYear === undefined || maxYear === '' || maxYear === null)) {
    return true;
  }
  const y = Number(year);
  if (Number.isNaN(y)) return false;
  const min = minYear !== undefined && minYear !== '' && minYear !== null ? Number(minYear) : -Infinity;
  const max = maxYear !== undefined && maxYear !== '' && maxYear !== null ? Number(maxYear) : Infinity;
  return y >= min && y <= max;
}

/**
 * Checks if IELTS score meets minimum requirement.
 */
function ieltsMeetsMinimum(universityMinIelts, userMinIelts) {
  if (userMinIelts === undefined || userMinIelts === '' || userMinIelts === null) {
    return true;
  }
  const required = Number(userMinIelts);
  const uniMin = Number(universityMinIelts);
  return !Number.isNaN(uniMin) && !Number.isNaN(required) && uniMin <= required;
}

/**
 * Checks if university offers the specified course (partial match).
 */
function hasCourse(universityCourses, courseFilter) {
  if (!courseFilter || courseFilter === '') return true;
  const courses = universityCourses || [];
  const filter = normalize(courseFilter);
  return courses.some((c) => normalize(c).includes(filter) || filter.includes(normalize(c)));
}

/**
 * Checks scholarship filter.
 */
function matchesScholarship(hasScholarship, filterValue) {
  if (filterValue === undefined || filterValue === '' || filterValue === null) {
    return true;
  }
  const wantScholarship = String(filterValue).toLowerCase() === 'true' || filterValue === '1' || filterValue === 'yes';
  return !wantScholarship || hasScholarship === true;
}

/**
 * GET /api/universities
 * Query params: name, country, location, tuitionMin, tuitionMax, rankingMin, rankingMax,
 *               establishedMin, establishedMax, minIelts, course, scholarships
 */
app.get('/api/universities', (req, res) => {
  try {
    const universities = loadUniversities();
    const {
      name,
      country,
      location,
      tuitionMin,
      tuitionMax,
      rankingMin,
      rankingMax,
      establishedMin,
      establishedMax,
      minIelts,
      course,
      scholarships,
    } = req.query;

    const filtered = universities.filter((u) => {
      if (!matchesFilter(u.name, name)) return false;
      if (!matchesFilter(u.country, country)) return false;
      if (!matchesFilter(u.location, location)) return false;
      if (!tuitionInRange(u.tuitionFee, tuitionMin, tuitionMax)) return false;
      if (!rankingInRange(u.ranking, rankingMin, rankingMax)) return false;
      if (!yearInRange(u.establishedYear, establishedMin, establishedMax)) return false;
      if (!ieltsMeetsMinimum(u.minIeltsScore, minIelts)) return false;
      if (!hasCourse(u.courses, course)) return false;
      if (!matchesScholarship(u.scholarshipsAvailable, scholarships)) return false;
      return true;
    });

    res.json({ universities: filtered, total: filtered.length });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch universities' });
  }
});

/**
 * GET /api/universities/:id
 */
app.get('/api/universities/:id', (req, res) => {
  try {
    const universities = loadUniversities();
    const id = req.params.id;
    const university = universities.find((u) => u.id === id);
    if (!university) {
      return res.status(404).json({ error: 'University not found' });
    }
    res.json(university);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch university' });
  }
});

/**
 * GET /api/filters - returns unique values for filter dropdowns
 */
app.get('/api/filters', (req, res) => {
  try {
    const universities = loadUniversities();
    const countries = [...new Set(universities.map((u) => u.country))].sort();
    const courses = [...new Set(universities.flatMap((u) => u.courses || []))].sort();
    const ieltsScores = [5.0, 5.5, 6.0, 6.5, 7.0, 7.5, 8.0];
    res.json({ countries, courses, ieltsScores });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch filter options' });
  }
});

app.listen(PORT, () => {
  console.log(`Backend API running at http://localhost:${PORT}`);
});
