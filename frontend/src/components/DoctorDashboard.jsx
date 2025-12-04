import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { jsPDF } from 'jspdf';
import { socket } from '../lib/socket';
import SpeechTextarea from './SpeechTextarea';

const API_BASE = 'http://localhost:4000';

const defaultPredictionForm = {
  diagnosisCategory: '',
  severity: 'Mild',
  comorbidities: [],
  onIV: false,
  onO2: false,
  clinicalTrend: 'Stable',
};

const defaultDoctorNotesForm = {
  chiefComplaints: '',
  history: '',
  clinicalFindings: '',
  provisionalDiagnosis: '',
  labInvestigations: '',
  finalDiagnosis: '',
  treatmentPlan: '',
  surgicalProcedure: '',
  preoperativeMedications: '',
  postoperativeMedications: '',
  followupInstructions: '',
};

const defaultPrescriptionRow = {
  medication: '',
  dosage: '',
  duration: '',
  morningBF: false,
  morningAF: false,
  afternoonBF: false,
  afternoonAF: false,
  eveningBF: false,
  eveningAF: false,
  nightBF: false,
  nightAF: false,
};

const comorbidityOptions = ['Diabetes', 'Hypertension', 'Asthama', 'Tuberculosis','Epilepsy'];

function useSpeechToText(initial) {
  const [value, setValue] = useState(initial || '');
  const [listening, setListening] = useState(false);
  const [error, setError] = useState('');

  const start = () => {
    setError('');
    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition || null;
    if (!SpeechRecognition) {
      setError('Browser speech recognition not supported.');
      return;
    }
    const rec = new SpeechRecognition();
    rec.continuous = false;
    rec.interimResults = false;
    rec.lang = 'en-US';
    rec.onresult = (e) => {
      const transcript = Array.from(e.results)
        .map((r) => r[0].transcript)
        .join(' ');
      setValue((prev) => (prev ? `${prev}\n${transcript}` : transcript));
    };
    rec.onerror = () => setError('Speech recognition error');
    rec.onend = () => setListening(false);
    rec.start();
    setListening(true);
  };

  return { value, setValue, listening, start, error };
}

function DoctorDashboard() {
  const navigate = useNavigate();
  const [visits, setVisits] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [predictionForm, setPredictionForm] = useState(defaultPredictionForm);
  const [doctorNotesForm, setDoctorNotesForm] = useState(defaultDoctorNotesForm);
  const [prescriptionRows, setPrescriptionRows] = useState([{ ...defaultPrescriptionRow }]);
  const [predicting, setPredicting] = useState(false);
  const [consultationComplete, setConsultationComplete] = useState(false);
  const [admitting, setAdmitting] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    axios
      .get(`${API_BASE}/api/doctor/visits`)
      .then((res) => {
        setVisits(res.data || []);
        if (res.data?.length && !selectedId) {
          setSelectedId(res.data[0].id);
        }
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    function handleVisitNew(visit) {
      setVisits((prev) => [...prev, visit]);
    }
    function handleVisitUpdate(visit) {
      setVisits((prev) => prev.map((v) => (v.id === visit.id ? visit : v)));
    }
    function handleDischargeDone({ visitId }) {
      setVisits((prev) => prev.filter((v) => v.id !== visitId));
      setSelectedId((prev) => (prev === visitId ? null : prev));
    }
    function handlePredictionDone({ visit }) {
      setVisits((prev) => prev.map((v) => (v.id === visit.id ? visit : v)));
    }

    socket.on('visit:new', handleVisitNew);
    socket.on('visit:update', handleVisitUpdate);
    socket.on('discharge:done', handleDischargeDone);
    socket.on('prediction:done', handlePredictionDone);

    return () => {
      socket.off('visit:new', handleVisitNew);
      socket.off('visit:update', handleVisitUpdate);
      socket.off('discharge:done', handleDischargeDone);
      socket.off('prediction:done', handlePredictionDone);
    };
  }, []);

  const selectedVisit = useMemo(
    () => visits.find((v) => v.id === selectedId) || null,
    [visits, selectedId],
  );

  useEffect(() => {
    if (selectedVisit) {
      setDoctorNotesForm({
        chiefComplaints: selectedVisit.chiefComplaints || '',
        history: selectedVisit.history || '',
        clinicalFindings: selectedVisit.clinicalFindings || '',
        provisionalDiagnosis: selectedVisit.provisionalDiagnosis || '',
        labInvestigations: selectedVisit.labInvestigations || '',
        finalDiagnosis: selectedVisit.finalDiagnosis || '',
        treatmentPlan: selectedVisit.treatmentPlan || '',
        surgicalProcedure: selectedVisit.surgicalProcedure || '',
        preoperativeMedications: selectedVisit.preoperativeMedications || '',
        postoperativeMedications: selectedVisit.postoperativeMedications || '',
        followupInstructions: selectedVisit.followupInstructions || '',
      });
      setPrescriptionRows(
        selectedVisit.prescriptionRows?.length > 0
          ? selectedVisit.prescriptionRows
          : [{ ...defaultPrescriptionRow }],
      );
      setPredictionForm({
        diagnosisCategory: selectedVisit.diagnosisCategory || '',
        severity: selectedVisit.severity || 'Mild',
        comorbidities: selectedVisit.comorbidities || [],
        onIV: !!selectedVisit.onIV,
        onO2: !!selectedVisit.onO2,
        clinicalTrend: selectedVisit.clinicalTrend || 'Stable',
      });
    }
  }, [selectedVisit]);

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

  function addPrescriptionRow() {
    setPrescriptionRows((prev) => [...prev, { ...defaultPrescriptionRow }]);
  }

  function removePrescriptionRow(index) {
    setPrescriptionRows((prev) => prev.filter((_, i) => i !== index));
  }

  function updatePrescriptionRow(index, field, value) {
    setPrescriptionRows((prev) => {
      const updated = [...prev];
      updated[index] = { ...updated[index], [field]: value };
      return updated;
    });
  }

  function updateDoctorNotes(field, value) {
    setDoctorNotesForm((prev) => ({ ...prev, [field]: value }));
  }

  async function saveDoctorNotes() {
    if (!selectedVisit) return;
    await axios.post(
      `${API_BASE}/api/doctor/visit/${selectedVisit.id}/notes`,
      { doctorNotesForm },
    );
  }

  async function handleConsultationComplete() {
    if (!selectedVisit) return;
    setConsultationComplete(true);
    try {
      await saveDoctorNotes();
      await axios.post(
        `${API_BASE}/api/doctor/visit/${selectedVisit.id}/consultation-complete`,
        { prescriptionRows },
      );
      // Remove from visits list
      setVisits((prev) => prev.filter((v) => v.id !== selectedVisit.id));
      setSelectedId(null);
    } catch (err) {
      console.error('Error marking consultation complete:', err);
    } finally {
      setConsultationComplete(false);
    }
  }

  async function handleAdmitToIPD() {
    if (!selectedVisit) return;
    setAdmitting(true);
    try {
      // Save doctor notes first
      await saveDoctorNotes();
      
      // Call backend to admit to IPD and save full doctor notes
      await axios.post(
        `${API_BASE}/api/patient/${selectedVisit.id}/admit`,
        { 
          doctorNotesForm,
          diagnosisCategory: predictionForm.diagnosisCategory,
        },
      );

      // Navigate to IPD patient page for discharge prediction workflow
      navigate(`/doctor/ipd-patient/${selectedVisit.id}`);
    } catch (err) {
      console.error('Error admitting to IPD:', err);
    } finally {
      setAdmitting(false);
    }
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[280px,1fr]">
      <section className="bg-white border border-slate-200 rounded-xl shadow-sm p-4 h-fit max-h-[80vh] overflow-y-auto">
        <h2 className="text-sm font-semibold text-slate-900 mb-3">
          Patients (OPD/IPD)
        </h2>
        {loading && (
          <p className="text-xs text-slate-500">Loading patients...</p>
        )}
        {!loading && visits.length === 0 && (
          <p className="text-xs text-slate-500">
            No active visits yet. Admit a patient from the Patient Admission
            tab.
          </p>
        )}

        <ul className="space-y-2">
          {visits.map((v) => (
            <li key={v.id}>
              <button
                onClick={() => setSelectedId(v.id)}
                className={`w-full text-left px-3 py-2 rounded-lg border text-xs transition ${
                  selectedId === v.id
                    ? 'border-slate-900 bg-slate-900 text-white'
                    : 'border-slate-200 bg-slate-50 hover:bg-slate-100'
                }`}
              >
                <div className="font-medium">
                  {v.patientName} • {v.age || '-'}y
                </div>
                <div className="text-[11px] opacity-90">
                  {v.departmentName} • {v.doctorName}
                </div>
                <div className="text-[11px] mt-1">
                  Status:{' '}
                  <span className="uppercase tracking-wide">
                    {v.status}
                  </span>
                </div>
                {v.prediction && (
                  <div className="text-[11px] mt-1">
                    Pred: {v.prediction.predicted_date}{' '}
                    {v.prediction.predicted_time}
                  </div>
                )}
              </button>
            </li>
          ))}
        </ul>
      </section>

      <section className="bg-white border border-slate-200 rounded-xl shadow-sm p-5">
        {!selectedVisit ? (
          <p className="text-sm text-slate-500">
            Select a patient from the left to view and manage details.
          </p>
        ) : (
          <div className="space-y-5 max-h-[85vh] overflow-y-auto">
            <header className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between">
              <div>
                <h2 className="text-lg font-semibold text-slate-900">
                  {selectedVisit.patientName}{' '}
                  <span className="text-sm text-slate-500">
                    ({selectedVisit.age || '-'} yrs, {selectedVisit.gender})
                  </span>
                </h2>
                <p className="text-xs text-slate-500">
                  {selectedVisit.departmentName} • {selectedVisit.doctorName}
                </p>
                <p className="text-[11px] text-slate-500">
                  OPD ID: <span className="font-mono">{selectedVisit.id}</span>
                </p>
              </div>
              <div className="text-xs text-right text-slate-500 space-y-1">
                <div>
                  Status:{' '}
                  <span className="font-medium uppercase">
                    {selectedVisit.status}
                  </span>
                </div>
              </div>
            </header>

            {/* Chief Complaints */}
            <section>
              <h3 className="text-sm font-semibold text-slate-900 mb-1">
                Chief Complaints
              </h3>
              <p className="text-xs text-slate-600 bg-slate-50 border border-slate-100 rounded-lg px-3 py-2">
                {selectedVisit.chiefComplaints || selectedVisit.symptoms || '-'}
              </p>
            </section>

            {/* Doctor's Notes Form */}
            <section className="border border-slate-100 rounded-lg p-3 space-y-3 bg-slate-50">
              <h3 className="text-sm font-semibold text-slate-900">
                Doctor's Notes
              </h3>
              
              <div className="grid md:grid-cols-2 gap-3">
                <SpeechTextarea
                  label="History"
                  value={doctorNotesForm.history}
                  onChange={(e) => updateDoctorNotes('history', e.target.value)}
                  placeholder="Patient history…"
                  rows={2}
                  appendMode={true}
                />

                <SpeechTextarea
                  label="Clinical Findings"
                  value={doctorNotesForm.clinicalFindings}
                  onChange={(e) => updateDoctorNotes('clinicalFindings', e.target.value)}
                  placeholder="Exam findings…"
                  rows={2}
                  appendMode={true}
                />

                <SpeechTextarea
                  label="Provisional Diagnosis"
                  value={doctorNotesForm.provisionalDiagnosis}
                  onChange={(e) => updateDoctorNotes('provisionalDiagnosis', e.target.value)}
                  placeholder="Initial diagnosis…"
                  rows={2}
                  appendMode={true}
                />

                <SpeechTextarea
                  label="Lab Investigations"
                  value={doctorNotesForm.labInvestigations}
                  onChange={(e) => updateDoctorNotes('labInvestigations', e.target.value)}
                  placeholder="Tests ordered…"
                  rows={2}
                  appendMode={true}
                />

                <SpeechTextarea
                  label="Final Diagnosis"
                  value={doctorNotesForm.finalDiagnosis}
                  onChange={(e) => updateDoctorNotes('finalDiagnosis', e.target.value)}
                  placeholder="Final diagnosis…"
                  rows={2}
                  appendMode={true}
                />

                <SpeechTextarea
                  label="Treatment Plan"
                  value={doctorNotesForm.treatmentPlan}
                  onChange={(e) => updateDoctorNotes('treatmentPlan', e.target.value)}
                  placeholder="Treatment…"
                  rows={2}
                  appendMode={true}
                />

                <SpeechTextarea
                  label="Surgical Procedure"
                  value={doctorNotesForm.surgicalProcedure}
                  onChange={(e) => updateDoctorNotes('surgicalProcedure', e.target.value)}
                  placeholder="Surgery details…"
                  rows={2}
                  appendMode={true}
                />

                <SpeechTextarea
                  label="Pre-operative Medications"
                  value={doctorNotesForm.preoperativeMedications}
                  onChange={(e) => updateDoctorNotes('preoperativeMedications', e.target.value)}
                  placeholder="Pre-op meds…"
                  rows={2}
                  appendMode={true}
                />

                <SpeechTextarea
                  label="Post-operative Medications"
                  value={doctorNotesForm.postoperativeMedications}
                  onChange={(e) => updateDoctorNotes('postoperativeMedications', e.target.value)}
                  placeholder="Post-op meds…"
                  rows={2}
                  appendMode={true}
                />

                <div className="md:col-span-2">
                  <SpeechTextarea
                    label="Follow-up Instructions"
                    value={doctorNotesForm.followupInstructions}
                    onChange={(e) => updateDoctorNotes('followupInstructions', e.target.value)}
                    placeholder="Follow-up plan…"
                    rows={2}
                    appendMode={true}
                  />
                </div>
              </div>
            </section>

            {/* e-Prescription Table */}
            <section className="border border-slate-100 rounded-lg p-3 bg-slate-50">
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-sm font-semibold text-slate-900">
                  e-Prescription
                </h3>
                <button
                  type="button"
                  onClick={addPrescriptionRow}
                  className="text-xs px-2 py-1 rounded-full border border-slate-200 hover:bg-white"
                >
                  + Add Medication
                </button>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-[10px] border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200">
                      <th className="text-left px-2 py-1 font-medium text-slate-700">Sl. No</th>
                      <th className="text-left px-2 py-1 font-medium text-slate-700">Medication</th>
                      <th className="text-left px-2 py-1 font-medium text-slate-700">Dosage</th>
                      <th className="text-left px-2 py-1 font-medium text-slate-700">Duration</th>
                      <th className="text-center px-2 py-1 font-medium text-slate-700">Morning</th>
                      <th className="text-center px-2 py-1 font-medium text-slate-700">Afternoon</th>
                      <th className="text-center px-2 py-1 font-medium text-slate-700">Evening</th>
                      <th className="text-center px-2 py-1 font-medium text-slate-700">Night</th>
                      <th className="text-right px-2 py-1"></th>
                    </tr>
                  </thead>
                  <tbody>
                    {prescriptionRows.map((row, idx) => (
                      <tr key={idx} className="border-b border-slate-200">
                        <td className="px-2 py-1">{idx + 1}</td>
                        <td className="px-2 py-1">
                          <input
                            type="text"
                            value={row.medication}
                            onChange={(e) => updatePrescriptionRow(idx, 'medication', e.target.value)}
                            className="w-full rounded text-[10px] border-slate-200 px-1 py-0.5"
                            placeholder="Medicine"
                          />
                        </td>
                        <td className="px-2 py-1">
                          <input
                            type="text"
                            value={row.dosage}
                            onChange={(e) => updatePrescriptionRow(idx, 'dosage', e.target.value)}
                            className="w-full rounded text-[10px] border-slate-200 px-1 py-0.5"
                            placeholder="e.g. 500mg"
                          />
                        </td>
                        <td className="px-2 py-1">
                          <input
                            type="text"
                            value={row.duration}
                            onChange={(e) => updatePrescriptionRow(idx, 'duration', e.target.value)}
                            className="w-full rounded text-[10px] border-slate-200 px-1 py-0.5"
                            placeholder="e.g. 7 days"
                          />
                        </td>
                        <td className="px-2 py-1">
                          <div className="flex gap-1 justify-center">
                            <label className="flex items-center">
                              <input
                                type="checkbox"
                                checked={row.morningBF}
                                onChange={(e) => updatePrescriptionRow(idx, 'morningBF', e.target.checked)}
                                className="w-3 h-3"
                              />
                              <span className="text-[9px] ml-0.5">BF</span>
                            </label>
                            <label className="flex items-center">
                              <input
                                type="checkbox"
                                checked={row.morningAF}
                                onChange={(e) => updatePrescriptionRow(idx, 'morningAF', e.target.checked)}
                                className="w-3 h-3"
                              />
                              <span className="text-[9px] ml-0.5">AF</span>
                            </label>
                          </div>
                        </td>
                        <td className="px-2 py-1">
                          <div className="flex gap-1 justify-center">
                            <label className="flex items-center">
                              <input
                                type="checkbox"
                                checked={row.afternoonBF}
                                onChange={(e) => updatePrescriptionRow(idx, 'afternoonBF', e.target.checked)}
                                className="w-3 h-3"
                              />
                              <span className="text-[9px] ml-0.5">BF</span>
                            </label>
                            <label className="flex items-center">
                              <input
                                type="checkbox"
                                checked={row.afternoonAF}
                                onChange={(e) => updatePrescriptionRow(idx, 'afternoonAF', e.target.checked)}
                                className="w-3 h-3"
                              />
                              <span className="text-[9px] ml-0.5">AF</span>
                            </label>
                          </div>
                        </td>
                        <td className="px-2 py-1">
                          <div className="flex gap-1 justify-center">
                            <label className="flex items-center">
                              <input
                                type="checkbox"
                                checked={row.eveningBF}
                                onChange={(e) => updatePrescriptionRow(idx, 'eveningBF', e.target.checked)}
                                className="w-3 h-3"
                              />
                              <span className="text-[9px] ml-0.5">BF</span>
                            </label>
                            <label className="flex items-center">
                              <input
                                type="checkbox"
                                checked={row.eveningAF}
                                onChange={(e) => updatePrescriptionRow(idx, 'eveningAF', e.target.checked)}
                                className="w-3 h-3"
                              />
                              <span className="text-[9px] ml-0.5">AF</span>
                            </label>
                          </div>
                        </td>
                        <td className="px-2 py-1">
                          <div className="flex gap-1 justify-center">
                            <label className="flex items-center">
                              <input
                                type="checkbox"
                                checked={row.nightBF}
                                onChange={(e) => updatePrescriptionRow(idx, 'nightBF', e.target.checked)}
                                className="w-3 h-3"
                              />
                              <span className="text-[9px] ml-0.5">BF</span>
                            </label>
                            <label className="flex items-center">
                              <input
                                type="checkbox"
                                checked={row.nightAF}
                                onChange={(e) => updatePrescriptionRow(idx, 'nightAF', e.target.checked)}
                                className="w-3 h-3"
                              />
                              <span className="text-[9px] ml-0.5">AF</span>
                            </label>
                          </div>
                        </td>
                        <td className="px-2 py-1 text-right">
                          {prescriptionRows.length > 1 && (
                            <button
                              type="button"
                              onClick={() => removePrescriptionRow(idx)}
                              className="text-red-600 hover:text-red-700 text-xs"
                            >
                              ✕
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="text-[10px] text-slate-500 mt-2">
                BF = Before Food | AF = After Food
              </p>
            </section>

            {/* Action Buttons */}
            <div className="flex gap-3 pt-3 border-t border-slate-200">
              <button
                type="button"
                onClick={handleConsultationComplete}
                disabled={consultationComplete}
                className="flex-1 px-4 py-2 rounded-md bg-emerald-600 text-white text-sm font-medium shadow-sm hover:bg-emerald-500 disabled:opacity-60"
              >
                {consultationComplete ? 'Completing…' : '✅ Consultation Complete'}
              </button>
              <button
                type="button"
                onClick={handleAdmitToIPD}
                disabled={admitting}
                className="flex-1 px-4 py-2 rounded-md bg-blue-600 text-white text-sm font-medium shadow-sm hover:bg-blue-500 disabled:opacity-60"
              >
                {admitting ? 'Admitting…' : '🏥 Admit to IPD'}
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

export default DoctorDashboard;


