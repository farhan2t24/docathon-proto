import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import axios from 'axios';
import { socket } from '../lib/socket';

const API_BASE = 'http://localhost:4000';

const comorbidityOptions = ['Diabetes', 'Hypertension', 'CKD', 'COPD'];

// AI-powered clinical course generator
function generateClinicalCourse(visit) {
  if (!visit) return '';
  const diagnosis = visit.finalDiagnosis || visit.provisionalDiagnosis || 'condition';
  const procedure = visit.surgicalProcedure ? `underwent ${visit.surgicalProcedure}` : 'received treatment';
  const trend = visit.clinicalTrend && visit.clinicalTrend !== 'Stable' 
    ? `${visit.clinicalTrend.toLowerCase()} throughout admission,`
    : 'remained stable,';
  return `Patient was admitted for ${diagnosis}, ${procedure}, ${trend} and is now discharged in stable condition.`;
}

function IPDPatient() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [visit, setVisit] = useState(null);
  const [loading, setLoading] = useState(true);
  const [predicting, setPredicting] = useState(false);
  const [alerting, setAlerting] = useState(false);
  const [alertMessage, setAlertMessage] = useState('');
  const [followUpDate, setFollowUpDate] = useState('');
  const [discharging, setDischarging] = useState(false);
  const [predictionForm, setPredictionForm] = useState({
    diagnosisCategory: '',
    severity: 'Mild',
    comorbidities: [],
    onIV: false,
    onO2: false,
    clinicalTrend: 'Stable',
  });

  // Fetch patient data on load
  useEffect(() => {
    axios
      .get(`${API_BASE}/api/patient/visit/${id}`)
      .then((res) => {
        setVisit(res.data);
        // Prefill prediction form with existing data
        setPredictionForm({
          diagnosisCategory: res.data.diagnosisCategory || '',
          severity: res.data.severity || 'Mild',
          comorbidities: res.data.comorbidities || [],
          onIV: !!res.data.onIV,
          onO2: !!res.data.onO2,
          clinicalTrend: res.data.clinicalTrend || 'Stable',
        });
      })
      .catch((err) => console.error('Error fetching visit:', err))
      .finally(() => setLoading(false));
  }, [id]);

  // Socket listeners for real-time nurse message updates
  useEffect(() => {
    function handleNurseMessage(data) {
      if (data.visitId === id && data.message) {
        setVisit((prev) => {
          if (!prev) return prev;
          const msgs = prev.nurseMessages || [];
          return { ...prev, nurseMessages: [...msgs, data.message] };
        });
      }
    }

    function handleVisitUpdate(updatedVisit) {
      if (updatedVisit.id === id) {
        setVisit(updatedVisit);
      }
    }

    socket.on('nurse:message', handleNurseMessage);
    socket.on('visit:update', handleVisitUpdate);

    return () => {
      socket.off('nurse:message', handleNurseMessage);
      socket.off('visit:update', handleVisitUpdate);
    };
  }, [id]);
  function toggleComorbidity(value) {
    setPredictionForm((prev) => {
      const exists = prev.comorbidities.includes(value);
      return {
        ...prev,
        comorbidities: exists
          ? prev.comorbidities.filter((c) => c !== value)
          : [...prev.comorbidities, value],
      };
    });
  }

  async function handlePredict() {
    if (!visit) return;
    setPredicting(true);
    try {
      const res = await axios.post(
        `${API_BASE}/api/doctor/visit/${id}/predict`,
        predictionForm,
      );
      setVisit((prev) => ({
        ...prev,
        prediction: res.data,
        diagnosisCategory: predictionForm.diagnosisCategory,
        severity: predictionForm.severity,
        comorbidities: predictionForm.comorbidities,
        onIV: predictionForm.onIV,
        onO2: predictionForm.onO2,
        clinicalTrend: predictionForm.clinicalTrend,
      }));
    } catch (err) {
      console.error('Error predicting discharge:', err);
    } finally {
      setPredicting(false);
    }
  }

  async function handleAlertNurse() {
    if (!visit) return;
    setAlerting(true);
    setAlertMessage('');
    try {
      await axios.post(`${API_BASE}/api/alerts/nurse`, {
        opdId: visit.id,
        message: `Prepare bed for patient OPD ID: ${visit.id}`,
      });
      setAlertMessage('✅ Nurse notified to prepare bed.');
      setTimeout(() => setAlertMessage(''), 3000);
    } catch (err) {
      console.error('Error alerting nurse:', err);
      setAlertMessage('❌ Failed to alert nurse. Please try again.');
    } finally {
      setAlerting(false);
    }
  }

  async function handleDischarge() {
    if (!visit || !followUpDate) {
      alert('Please enter a follow-up date before discharging.');
      return;
    }
    setDischarging(true);
    try {
      const clinicalCourse = generateClinicalCourse(visit);
      const payload = {
        doctorNotes: {
          chiefComplaints: visit.chiefComplaints || '',
          history: visit.history || '',
          clinicalFindings: visit.clinicalFindings || '',
          provisionalDiagnosis: visit.provisionalDiagnosis || '',
          labInvestigations: visit.labInvestigations || '',
          finalDiagnosis: visit.finalDiagnosis || '',
          treatmentPlan: visit.treatmentPlan || '',
          surgicalProcedure: visit.surgicalProcedure || '',
          preoperativeMedications: visit.preoperativeMedications || '',
          postoperativeMedications: visit.postoperativeMedications || '',
          followupInstructions: visit.followupInstructions || '',
        },
        prescription: visit.prescriptionRows || [],
        followUpDate,
        clinicalCourse,
      };
      await axios.post(`${API_BASE}/api/patient/${visit.id}/discharge`, payload);
      alert('Patient discharged successfully!');
      navigate('/doctor/dashboard');
    } catch (err) {
      console.error('Error discharging patient:', err);
      alert('Failed to discharge patient. Please try again.');
    } finally {
      setDischarging(false);
    }
  }

  if (loading) {
    return (
      <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-5">
        <p className="text-sm text-slate-500">Loading IPD patient details...</p>
      </div>
    );
  }

  if (!visit) {
    return (
      <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-5">
        <p className="text-sm text-red-600">Patient not found</p>
        <button
          onClick={() => navigate('/doctor/dashboard')}
          className="mt-4 px-3 py-1.5 rounded-md bg-slate-900 text-white text-sm"
        >
          Back to Dashboard
        </button>
      </div>
    );
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr,1fr]">
      {/* Left: Patient Info & Alert Nurse */}
      <section className="bg-white border border-slate-200 rounded-xl shadow-sm p-5">
        <h2 className="text-lg font-semibold text-slate-900 mb-3">
          {visit.patientName} • IPD
        </h2>
        <p className="text-xs text-slate-500 mb-4">
          OPD ID: <span className="font-mono">{visit.id}</span>
        </p>

        {/* Nurse Alerts Panel */}
        <div className="border border-slate-100 rounded-lg p-3 bg-slate-50 mb-4 space-y-2">
          <h3 className="text-sm font-semibold text-slate-900 mb-3">Nurse Alerts</h3>
          
          {visit.nurseMessages && visit.nurseMessages.length > 0 ? (
            <div className="space-y-2 max-h-64 overflow-y-auto">
              {visit.nurseMessages.map((msg, idx) => {
                const ts = new Date(msg.timestamp);
                const timeStr = ts.toLocaleString('en-IN', { month: 'short', day: '2-digit', hour: '2-digit', minute: '2-digit' });
                return (
                  <div key={msg.id || idx} className="border border-slate-200 rounded p-2 bg-white text-xs">
                    <div className="font-medium text-slate-900">{msg.message}</div>
                    <div className="text-[11px] text-slate-500 mt-1">Submitted: {timeStr}</div>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="text-[11px] text-slate-500 italic">No nurse alerts yet.</p>
          )}
        </div>

        {/* Alert Nurse Button */}
        <button
          type="button"
          onClick={handleAlertNurse}
          disabled={alerting}
          className="w-full px-4 py-2 rounded-md bg-amber-600 text-white text-sm font-medium shadow-sm hover:bg-amber-500 disabled:opacity-60 transition"
        >
          {alerting ? '⏳ Alerting…' : '🔔 Alert Nurse to Prepare Bed'}
        </button>

        {alertMessage && (
          <p className={`text-xs mt-2 px-2 py-1 rounded ${
            alertMessage.startsWith('✅') 
              ? 'bg-emerald-50 text-emerald-700' 
              : 'bg-red-50 text-red-700'
          }`}>
            {alertMessage}
          </p>
        )}

        {/* Discharge Patient Section */}
        <div className="mt-4 pt-4 border-t border-slate-200">
          <h3 className="text-sm font-semibold text-slate-900 mb-3">Discharge Patient</h3>
          <div className="mb-3">
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Follow-up Date (DD/MM/YYYY)
            </label>
            <input
              type="text"
              value={followUpDate}
              onChange={(e) => setFollowUpDate(e.target.value)}
              placeholder="e.g. 26/09/2025"
              className="w-full rounded-md border border-slate-200 shadow-sm text-sm px-3 py-2 focus:outline-none focus:ring-2 focus:ring-slate-900/80"
            />
          </div>
          <button
            type="button"
            onClick={handleDischarge}
            disabled={discharging}
            className="w-full px-4 py-2 rounded-md bg-red-600 text-white text-sm font-medium shadow-sm hover:bg-red-500 disabled:opacity-60 transition"
          >
            {discharging ? '⏳ Discharging…' : '🚪 Discharge Patient'}
          </button>
        </div>

        <div className="mt-4 pt-4 border-t border-slate-200">
          <p className="text-xs text-slate-500 mb-2">Patient Info</p>
          <ul className="text-xs text-slate-700 space-y-1">
            <li>
              <strong>Age:</strong> {visit.age || '-'} yrs
            </li>
            <li>
              <strong>Gender:</strong> {visit.gender || '-'}
            </li>
            <li>
              <strong>Department:</strong> {visit.departmentName}
            </li>
            <li>
              <strong>Doctor:</strong> {visit.doctorName}
            </li>
            <li>
              <strong>Chief Complaints:</strong> {visit.symptoms || '-'}
            </li>
          </ul>
        </div>
      </section>

      {/* Right: Discharge Prediction */}
      <section className="bg-white border border-slate-200 rounded-xl shadow-sm p-5">
        <h2 className="text-lg font-semibold text-slate-900 mb-3">
          Discharge Prediction
        </h2>

        <div className="space-y-3 border border-slate-100 rounded-lg p-3 bg-slate-50">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Diagnosis Category
            </label>
            <input
              type="text"
              value={predictionForm.diagnosisCategory}
              onChange={(e) =>
                setPredictionForm((prev) => ({
                  ...prev,
                  diagnosisCategory: e.target.value,
                }))
              }
              className="w-full rounded-md border border-slate-200 shadow-sm text-sm px-3 py-2 focus:outline-none focus:ring-2 focus:ring-slate-900/80"
              placeholder="e.g., Pneumonia, UTI, etc."
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Severity
            </label>
            <select
              value={predictionForm.severity}
              onChange={(e) =>
                setPredictionForm((prev) => ({
                  ...prev,
                  severity: e.target.value,
                }))
              }
              className="w-full rounded-md border border-slate-200 shadow-sm text-sm px-3 py-2 focus:outline-none focus:ring-2 focus:ring-slate-900/80"
            >
              <option value="Mild">Mild</option>
              <option value="Moderate">Moderate</option>
              <option value="Severe">Severe</option>
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Comorbidities
            </label>
            <div className="space-y-1">
              {comorbidityOptions.map((opt) => (
                <label key={opt} className="flex items-center">
                  <input
                    type="checkbox"
                    checked={predictionForm.comorbidities.includes(opt)}
                    onChange={() => toggleComorbidity(opt)}
                    className="w-4 h-4 rounded border-slate-300"
                  />
                  <span className="ml-2 text-sm text-slate-700">{opt}</span>
                </label>
              ))}
            </div>
          </div>

          <div className="flex gap-3">
            <label className="flex items-center">
              <input
                type="checkbox"
                checked={predictionForm.onIV}
                onChange={(e) =>
                  setPredictionForm((prev) => ({
                    ...prev,
                    onIV: e.target.checked,
                  }))
                }
                className="w-4 h-4 rounded border-slate-300"
              />
              <span className="ml-2 text-sm text-slate-700">On IV</span>
            </label>
            <label className="flex items-center">
              <input
                type="checkbox"
                checked={predictionForm.onO2}
                onChange={(e) =>
                  setPredictionForm((prev) => ({
                    ...prev,
                    onO2: e.target.checked,
                  }))
                }
                className="w-4 h-4 rounded border-slate-300"
              />
              <span className="ml-2 text-sm text-slate-700">On O₂</span>
            </label>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Clinical Trend
            </label>
            <select
              value={predictionForm.clinicalTrend}
              onChange={(e) =>
                setPredictionForm((prev) => ({
                  ...prev,
                  clinicalTrend: e.target.value,
                }))
              }
              className="w-full rounded-md border border-slate-200 shadow-sm text-sm px-3 py-2 focus:outline-none focus:ring-2 focus:ring-slate-900/80"
            >
              <option value="Stable">Stable</option>
              <option value="Improving">Improving</option>
              <option value="Deteriorating">Deteriorating</option>
            </select>
          </div>

          <button
            type="button"
            onClick={handlePredict}
            disabled={predicting}
            className="w-full px-3 py-2 rounded-md bg-emerald-600 text-white text-sm font-medium shadow-sm hover:bg-emerald-500 disabled:opacity-60"
          >
            {predicting ? 'Predicting…' : '📊 Predict Discharge'}
          </button>
        </div>

        {/* Predicted Discharge Info */}
        {visit.prediction && (
          <div className="mt-4 pt-4 border-t border-slate-200">
            <h3 className="text-sm font-semibold text-slate-900 mb-2">
              Predicted Discharge
            </h3>
            <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-3 space-y-1">
              <p className="text-sm text-slate-900">
                <strong>Date:</strong> {visit.prediction.predicted_date}
              </p>
              <p className="text-sm text-slate-900">
                <strong>Time:</strong> {visit.prediction.predicted_time}
              </p>
              <p className="text-sm text-slate-900">
                <strong>Confidence:</strong>{' '}
                {Math.round(visit.prediction.confidence * 100)}%
              </p>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

export default IPDPatient;
