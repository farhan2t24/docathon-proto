const express = require('express');
const http = require('http');
const cors = require('cors');
const { Server } = require('socket.io');
const { v4: uuidv4 } = require('uuid');
const fs = require('fs');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST'],
  },
});

app.use(cors());
app.use(express.json());

// In-memory "DB"
const departments = [
  {
    id: 'gm',
    name: 'General Medicine',
    doctors: [
      { id: 'gm1', name: 'Dr. farhan' },
      { id: 'gm2', name: 'Dr. ' },
    ],
  },
  {
    id: 'gs',
    name: 'General Surgery',
    doctors: [
      { id: 'gs1', name: 'Dr. Kapoor' },
      { id: 'gs2', name: 'Dr. Singh' },
    ],
  },
  {
    id: 'er',
    name: 'Emergency',
    doctors: [
      { id: 'er1', name: 'Dr. Iyer' },
      { id: 'er2', name: 'Dr. Fernandes' },
    ],
  },
];

// Visit structure:
// {
//   id, patientName, age, gender,
//   departmentId, departmentName,
//   doctorId, doctorName,
//   preferredTime,
//   symptoms,
//   status: 'scheduled' | 'admitted' | 'discharged',
//   diagnosisCategory,
//   severity,
//   comorbidities: [],
//   onIV, onO2,
//   clinicalTrend,
//   prediction: { predicted_date, predicted_time, confidence },
//   doctorNotes,
//   dischargeSummary,
//   language: 'en' | 'hi' | 'kn'
// }

const visits = [];

// Load lab tests reference data
let labTestsData = {};
try {
  const labTestsPath = path.join(__dirname, 'lab_tests_data.json');
  const rawData = fs.readFileSync(labTestsPath, 'utf8');
  labTestsData = JSON.parse(rawData);
} catch (err) {
  console.warn('Could not load lab_tests_data.json:', err.message);
}

// --------- Utility stubs ----------

function fakeMlPredict(features) {
  // Simple rule-based: more severe -> later discharge
  const baseHours = features.severity === 'Severe' ? 72 : features.severity === 'Moderate' ? 48 : 24;
  const comorbidityPenalty = (features.comorbidities || []).length * 12;
  const trendBonus =
    features.clinicalTrend === 'Improving' ? -12 : features.clinicalTrend === 'Deteriorating' ? 24 : 0;

  const totalHours = Math.max(6, baseHours + comorbidityPenalty + trendBonus);

  const now = new Date();
  const dischargeDate = new Date(now.getTime() + totalHours * 60 * 60 * 1000);

  const yyyy = dischargeDate.getFullYear();
  const mm = String(dischargeDate.getMonth() + 1).padStart(2, '0');
  const dd = String(dischargeDate.getDate()).padStart(2, '0');
  const hh = String(dischargeDate.getHours()).padStart(2, '0');
  const min = String(dischargeDate.getMinutes()).padStart(2, '0');

  const confidence = Math.max(
    0.5,
    0.95 - (features.comorbidities || []).length * 0.05 - (features.severity === 'Severe' ? 0.1 : 0)
  );

  return {
    predicted_date: `${yyyy}-${mm}-${dd}`,
    predicted_time: `${hh}:${min}`,
    confidence: Number(confidence.toFixed(2)),
  };
}

function translateText(text, targetLang) {
  // Simple stub: prefix with language name
  if (targetLang === 'hi') return `[Hindi] ${text}`;
  if (targetLang === 'kn') return `[Kannada] ${text}`;
  return text;
}

// --------- API routes ----------

app.get('/api/departments', (req, res) => {
  res.json(departments);
});

app.post('/api/patient/book', (req, res) => {
  const { patientName, age, gender, departmentId, doctorId, preferredTime, symptoms } = req.body;

  const department = departments.find((d) => d.id === departmentId);
  const doctor = department?.doctors.find((doc) => doc.id === doctorId);

  if (!department || !doctor) {
    return res.status(400).json({ error: 'Invalid department or doctor' });
  }

  const visit = {
    id: uuidv4(),
    patientName,
    age,
    gender,
    departmentId,
    departmentName: department.name,
    doctorId,
    doctorName: doctor.name,
    preferredTime,
    symptoms,
    status: 'admitted', // for prototype assume admitted
    diagnosisCategory: null,
    severity: null,
    comorbidities: [],
    onIV: false,
    onO2: false,
    clinicalTrend: null,
    prediction: null,
    doctorNotes: '',
    dischargeSummary: '',
    language: 'en',
  };

  visits.push(visit);

  // Notify doctor and nurse dashboards
  io.emit('visit:new', visit);

  res.json({ visit });
});

app.get('/api/doctor/visits', (req, res) => {
  const active = visits.filter((v) => v.status !== 'discharged');
  res.json(active);
});

app.get('/api/nurse/visits', (req, res) => {
  const admitted = visits.filter((v) => v.status === 'admitted');
  res.json(admitted);
});

app.get('/api/patient/visit/:id', (req, res) => {
  const visit = visits.find((v) => v.id === req.params.id);
  if (!visit) return res.status(404).json({ error: 'Visit not found' });
  res.json(visit);
});

app.post('/api/doctor/visit/:id/notes', (req, res) => {
  const visit = visits.find((v) => v.id === req.params.id);
  if (!visit) return res.status(404).json({ error: 'Visit not found' });
  visit.doctorNotes = req.body.doctorNotes || '';
  io.emit('visit:update', visit);
  res.json(visit);
});

app.post('/api/doctor/visit/:id/predict', (req, res) => {
  const visit = visits.find((v) => v.id === req.params.id);
  if (!visit) return res.status(404).json({ error: 'Visit not found' });

  const {
    diagnosisCategory,
    severity,
    comorbidities = [],
    onIV = false,
    onO2 = false,
    clinicalTrend,
  } = req.body;

  visit.diagnosisCategory = diagnosisCategory;
  visit.severity = severity;
  visit.comorbidities = comorbidities;
  visit.onIV = onIV;
  visit.onO2 = onO2;
  visit.clinicalTrend = clinicalTrend;

  const prediction = fakeMlPredict({
    severity,
    comorbidities,
    onIV,
    onO2,
    clinicalTrend,
  });

  visit.prediction = prediction;

  io.emit('prediction:done', { visitId: visit.id, prediction, visit });

  res.json(prediction);
});

app.post('/api/doctor/visit/:id/discharge-summary', (req, res) => {
  const visit = visits.find((v) => v.id === req.params.id);
  if (!visit) return res.status(404).json({ error: 'Visit not found' });
  visit.dischargeSummary = req.body.dischargeSummary || '';
  io.emit('visit:update', visit);
  res.json(visit);
});

app.post('/api/doctor/visit/:id/discharge', (req, res) => {
  const visit = visits.find((v) => v.id === req.params.id);
  if (!visit) return res.status(404).json({ error: 'Visit not found' });

  visit.status = 'discharged';

  io.emit('discharge:done', { visitId: visit.id });
  io.emit('visit:update', visit);

  res.json(visit);
});

app.post('/api/patient/:id/admit', (req, res) => {
  const visit = visits.find((v) => v.id === req.params.id);
  if (!visit) return res.status(404).json({ error: 'Visit not found' });

  const { doctorNotesForm, diagnosisCategory } = req.body;

  visit.status = 'admitted';
  
  // Store full doctor notes form
  if (doctorNotesForm) {
    visit.chiefComplaints = doctorNotesForm.chiefComplaints || '';
    visit.history = doctorNotesForm.history || '';
    visit.clinicalFindings = doctorNotesForm.clinicalFindings || '';
    visit.provisionalDiagnosis = doctorNotesForm.provisionalDiagnosis || '';
    visit.labInvestigations = doctorNotesForm.labInvestigations || '';
    visit.finalDiagnosis = doctorNotesForm.finalDiagnosis || '';
    visit.treatmentPlan = doctorNotesForm.treatmentPlan || '';
    visit.surgicalProcedure = doctorNotesForm.surgicalProcedure || '';
    visit.preoperativeMedications = doctorNotesForm.preoperativeMedications || '';
    visit.postoperativeMedications = doctorNotesForm.postoperativeMedications || '';
    visit.followupInstructions = doctorNotesForm.followupInstructions || '';
    // Also store as doctorNotes for backward compatibility
    visit.doctorNotes = JSON.stringify(doctorNotesForm);
  }
  
  if (diagnosisCategory) visit.diagnosisCategory = diagnosisCategory;

  // Notify dashboards and nurses about the new admission
  io.emit('visit:update', visit);
  io.emit('nurse:bed-alert', {
    opdId: visit.id,
    patientName: visit.patientName,
    doctorName: visit.doctorName,
    message: `New admission: ${visit.patientName} | OPD ID: ${visit.id}`,
    timestamp: new Date(),
  });

  res.json(visit);
});

app.post('/api/patient/visit/:id/language', (req, res) => {
  const visit = visits.find((v) => v.id === req.params.id);
  if (!visit) return res.status(404).json({ error: 'Visit not found' });
  const { language } = req.body;
  visit.language = language || 'en';
  const translated = translateText(visit.dischargeSummary, language);
  res.json({ language, dischargeSummary: translated });
});

app.get('/api/doctor/visit/:id/tts', (req, res) => {
  const visit = visits.find((v) => v.id === req.params.id);
  if (!visit) return res.status(404).json({ error: 'Visit not found' });
  // For now just return text to be fed to external TTS such as OLAMA
  res.json({
    visitId: visit.id,
    language: visit.language || 'en',
    ttsText: translateText(visit.dischargeSummary, visit.language || 'en'),
  });
});

// Simple health check
app.get('/health', (req, res) => {
  res.send('OK');
});

// Alert nurse to prepare bed for IPD admission
app.post('/api/alerts/nurse', (req, res) => {
  const { opdId, message } = req.body;

  if (!opdId || !message) {
    return res.status(400).json({ error: 'opdId and message are required' });
  }

  // Broadcast alert to all connected clients (nurse dashboard)
  io.emit('nurse:bed-alert', {
    opdId,
    message,
    timestamp: new Date(),
  });

  res.json({ success: true, message: 'Nurse alerted' });
});

// Nurse marks bed ready for a given visit
app.post('/api/nurse/bed-ready/:visitId', (req, res) => {
  const visit = visits.find((v) => v.id === req.params.visitId);
  if (!visit) return res.status(404).json({ error: 'Visit not found' });

  visit.bedReady = true;
  visit.bedReadyAt = new Date();

  // Record nurse message
  if (!visit.nurseMessages) visit.nurseMessages = [];
  const msg = {
    id: uuidv4(),
    type: 'bed',
    message: '🛏️ Bed ready confirmed.',
    timestamp: new Date().toISOString(),
  };
  visit.nurseMessages.push(msg);

  io.emit('visit:update', visit);
  io.emit('nurse:bed-ready', { visitId: visit.id, bedReady: true, visit });
  io.emit('nurse:message', { visitId: visit.id, message: msg });

  res.json({ success: true, visit });
});

// Nurse confirms patient is ready for final discharge (vitals checked)
app.post('/api/nurse/discharge-ready/:visitId', (req, res) => {
  const visit = visits.find((v) => v.id === req.params.visitId);
  if (!visit) return res.status(404).json({ error: 'Visit not found' });

  visit.dischargeReady = true;
  visit.dischargeReadyAt = new Date();
  // Lock status to awaiting_final_discharge
  visit.status = 'awaiting_final_discharge';

  // Record nurse message
  if (!visit.nurseMessages) visit.nurseMessages = [];
  const msg = {
    id: uuidv4(),
    type: 'ready',
    message: '✅ Patient ready for discharge.',
    timestamp: new Date().toISOString(),
  };
  visit.nurseMessages.push(msg);

  io.emit('visit:update', visit);
  io.emit('nurse:discharge-ready', { visitId: visit.id, dischargeReady: true, visit });
  io.emit('nurse:message', { visitId: visit.id, message: msg });

  // Optionally notify doctor
  io.emit('doctor:notification', {
    visitId: visit.id,
    message: `Patient ${visit.patientName} is ready for discharge review (confirmed by nurse).`,
    timestamp: new Date(),
  });

  res.json({ success: true, visit });
});

// Nurse submits vitals for a visit
app.post('/api/nurse/vitals/:visitId', (req, res) => {
  const visit = visits.find((v) => v.id === req.params.visitId);
  if (!visit) return res.status(404).json({ error: 'Visit not found' });

  const { temperature, pulse, bloodPressure, weight, vitalsWithinRange } = req.body;

  const entry = {
    id: uuidv4(),
    temperature: temperature || null,
    pulse: pulse || null,
    bloodPressure: bloodPressure || null,
    weight: weight || null,
    vitalsWithinRange: Boolean(vitalsWithinRange),
    recordedAt: new Date(),
  };

  visit.vitals = visit.vitals || [];
  visit.vitals.push(entry);
  visit.latestVitals = entry;

  // Record nurse message
  if (!visit.nurseMessages) visit.nurseMessages = [];
  const vitalText = [
    temperature && `Temp: ${temperature}°F`,
    pulse && `Pulse: ${pulse} bpm`,
    bloodPressure && `BP: ${bloodPressure}`,
    weight && `Weight: ${weight} kg`,
  ].filter(Boolean).join(', ');
  const msg = {
    id: uuidv4(),
    type: 'vitals',
    message: `🩺 Vitals recorded: ${vitalText || 'N/A'}. ${vitalsWithinRange ? 'Within normal range.' : 'Flagged for review.'}`,
    timestamp: new Date().toISOString(),
  };
  visit.nurseMessages.push(msg);

  io.emit('visit:update', visit);
  io.emit('nurse:vitals-recorded', { visitId: visit.id, vitals: entry });
  io.emit('nurse:message', { visitId: visit.id, message: msg });

  res.json({ success: true, entry, visit });
});

// Discharge patient from IPD
app.post('/api/patient/:id/discharge', (req, res) => {
  const visit = visits.find((v) => v.id === req.params.id);
  if (!visit) return res.status(404).json({ error: 'Visit not found' });

  const { doctorNotes, prescription, followUpDate, clinicalCourse } = req.body;

  const now = new Date();
  const dateOfDischarge = `${now.getDate().toString().padStart(2, '0')}/${(now.getMonth() + 1)
    .toString()
    .padStart(2, '0')}/${now.getFullYear()}`;

  visit.status = 'discharged';
  visit.dateOfDischarge = dateOfDischarge;
  visit.followUpDate = followUpDate || '';
  visit.clinicalCourse = clinicalCourse || '';

  // Build discharge summary object
  visit.dischargeSummary = {
    diagnosisAtAdmission: doctorNotes?.provisionalDiagnosis || '',
    diagnosisAtDischarge: doctorNotes?.finalDiagnosis || '',
    procedure: doctorNotes?.surgicalProcedure || '',
    intraoperativeFindings: doctorNotes?.clinicalFindings || '',
    investigations: doctorNotes?.labInvestigations || '',
    advice: doctorNotes?.followupInstructions || '',
    medications: prescription || [],
  };

  io.emit('visit:update', visit);

  // Notify nurse of discharge
  io.emit('nurse:bed-alert', {
    opdId: visit.id,
    message: `Discharge patient: ${visit.patientName} | OPD ID: ${visit.id} — please confirm bed release.`,
    timestamp: new Date(),
  });

  res.json(visit);
});

// Get all lab tests reference data
app.get('/api/lab/tests', (req, res) => {
  res.json(labTestsData);
});

// Get patients pending lab tests (admitted patients with labInvestigations field filled)
app.get('/api/lab/patients', (req, res) => {
  const pendingLab = visits.filter((v) => 
    v.status === 'admitted' && 
    v.labInvestigations && 
    v.labInvestigations.trim() !== '' &&
    (!v.labResults || v.labResults.length === 0)
  ).map((v) => ({
    id: v.id,
    patientName: v.patientName,
    age: v.age,
    gender: v.gender,
    opdId: v.id,
    labInvestigations: v.labInvestigations,
  }));
  
  res.json(pendingLab);
});

// Submit lab results for a patient
app.post('/api/lab/confirm-results/:visitId', (req, res) => {
  const visit = visits.find((v) => v.id === req.params.visitId);
  if (!visit) return res.status(404).json({ error: 'Visit not found' });

  const { labResults } = req.body;
  
  if (!labResults || !Array.isArray(labResults)) {
    return res.status(400).json({ error: 'labResults must be an array' });
  }

  visit.labResults = labResults;
  
  io.emit('visit:update', visit);

  res.json({ success: true, visit });
});

io.on('connection', (socket) => {
  console.log('Client connected', socket.id);

  socket.on('disconnect', () => {
    console.log('Client disconnected', socket.id);
  });
});

const PORT = process.env.PORT || 4000;
server.listen(PORT, () => {
  console.log(`Backend server running on port ${PORT}`);
});


