import { useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import { jsPDF } from 'jspdf';
import { socket } from '../lib/socket';

const API_BASE = 'http://localhost:4000';

function NurseDashboard() {
  const [visits, setVisits] = useState([]);
  const [sortBy, setSortBy] = useState('predicted');
  const [alerts, setAlerts] = useState([]);
  const [vitalsOpen, setVitalsOpen] = useState({});
  const [vitalsForm, setVitalsForm] = useState({});
  const [confirming, setConfirming] = useState({});
  const [loadingAction, setLoadingAction] = useState({});

  useEffect(() => {
    axios.get(`${API_BASE}/api/nurse/visits`).then((res) => {
      setVisits(res.data || []);
    });
  }, []);

  useEffect(() => {
    function handleVisitNew(visit) {
      if (visit.status === 'admitted') {
        setVisits((prev) => [...prev, visit]);
      }
    }
    function handleVisitUpdate(visit) {
      if (visit.status === 'admitted') {
        setVisits((prev) => prev.map((v) => (v.id === visit.id ? visit : v)));
      } else {
        setVisits((prev) => prev.filter((v) => v.id !== visit.id));
      }
    }
    function handleDischargeDone({ visitId }) {
      setVisits((prev) => prev.filter((v) => v.id !== visitId));
    }
    function handleNurseBedAlert(payload) {
      const id = payload.opdId || payload.opdCode || payload.visitId || String(new Date().getTime());
      setAlerts((prev) => [
        ...prev,
        { id, patientName: payload.patientName, opdCode: payload.opdId || payload.opdCode, doctorName: payload.doctorName, message: payload.message, timestamp: new Date() },
      ]);
    }

    function handleBedReady(data) {
      // update visit state
      if (!data || !data.visit) return;
      const v = data.visit;
      setVisits((prev) => prev.map((it) => (it.id === v.id ? v : it)));
    }

    function handleDischargeReady(data) {
      if (!data || !data.visit) return;
      const v = data.visit;
      setVisits((prev) => prev.map((it) => (it.id === v.id ? v : it)));
    }

    function handleVitalsRecorded(data) {
      if (!data || !data.visit) return;
      const v = data.visit;
      setVisits((prev) => prev.map((it) => (it.id === v.id ? v : it)));
    }

    socket.on('visit:new', handleVisitNew);
    socket.on('visit:update', handleVisitUpdate);
    socket.on('discharge:done', handleDischargeDone);
    socket.on('nurse:bed-alert', handleNurseBedAlert);
    socket.on('nurse:bed-ready', handleBedReady);
    socket.on('nurse:discharge-ready', handleDischargeReady);
    socket.on('nurse:vitals-recorded', handleVitalsRecorded);

    return () => {
      socket.off('visit:new', handleVisitNew);
      socket.off('visit:update', handleVisitUpdate);
      socket.off('discharge:done', handleDischargeDone);
      socket.off('nurse:bed-alert', handleNurseBedAlert);
      socket.off('nurse:bed-ready', handleBedReady);
      socket.off('nurse:discharge-ready', handleDischargeReady);
      socket.off('nurse:vitals-recorded', handleVitalsRecorded);
    };
  }, []);

  const sortedVisits = useMemo(() => {
    const copy = [...visits];
    if (sortBy === 'predicted') {
      copy.sort((a, b) => {
        const pa = a.prediction;
        const pb = b.prediction;
        if (!pa && !pb) return 0;
        if (!pa) return 1;
        if (!pb) return -1;
        const da = new Date(`${pa.predicted_date}T${pa.predicted_time}`);
        const db = new Date(`${pb.predicted_date}T${pb.predicted_time}`);
        return da - db;
      });
    } else {
      copy.sort((a, b) => (a.patientName || '').localeCompare(b.patientName || ''));
    }
    return copy;
  }, [visits, sortBy]);

  async function confirmBedReady(opdCode) {
    setConfirming((prev) => ({ ...prev, [opdCode]: true }));
    try {
      const res = await axios.post(`${API_BASE}/api/nurse/bed-ready/${opdCode}`);
      // remove alert for this OPD
      setAlerts((prev) => prev.filter((a) => a.opdCode !== opdCode && a.id !== opdCode));
      // update visits list
      if (res.data && res.data.visit) {
        setVisits((prev) => prev.map((v) => (v.id === res.data.visit.id ? res.data.visit : v)));
      }
    } catch (err) {
      console.error('Error confirming bed ready:', err);
    } finally {
      setConfirming((prev) => ({ ...prev, [opdCode]: false }));
    }
  }

  async function confirmDischargeReady(visitId) {
    setLoadingAction((s) => ({ ...s, [visitId]: true }));
    try {
      const res = await axios.post(`${API_BASE}/api/nurse/discharge-ready/${visitId}`);
      if (res.data && res.data.visit) {
        setVisits((prev) => prev.map((v) => (v.id === res.data.visit.id ? res.data.visit : v)));
      }
    } catch (err) {
      console.error('Error confirming discharge ready:', err);
    } finally {
      setLoadingAction((s) => ({ ...s, [visitId]: false }));
    }
  }

  async function submitVitals(visitId) {
    const form = vitalsForm[visitId] || {};
    setLoadingAction((s) => ({ ...s, [`vitals:${visitId}`]: true }));
    try {
      const res = await axios.post(`${API_BASE}/api/nurse/vitals/${visitId}`, form);
      if (res.data && res.data.visit) {
        setVisits((prev) => prev.map((v) => (v.id === res.data.visit.id ? res.data.visit : v)));
        setVitalsOpen((s) => ({ ...s, [visitId]: false }));
      }
    } catch (err) {
      console.error('Error submitting vitals:', err);
    } finally {
      setLoadingAction((s) => ({ ...s, [`vitals:${visitId}`]: false }));
    }
  }

  function downloadPdf(visit) {
    const doc = new jsPDF();
    doc.setFontSize(14);
    doc.text('Discharge Summary', 20, 20);
    doc.setFontSize(11);
    doc.text(`Patient: ${visit.patientName}`, 20, 32);
    doc.text(`OPD ID: ${visit.id}`, 20, 38);
    doc.text(`Doctor: ${visit.doctorName}`, 20, 44);
    doc.text(`Department: ${visit.departmentName}`, 20, 50);
    if (visit.prediction) {
      doc.text(
        `Predicted discharge: ${visit.prediction.predicted_date} ${visit.prediction.predicted_time}`,
        20,
        58,
      );
    }
    doc.text('Summary:', 20, 70);
    const text = visit.dischargeSummary || 'N/A';
    const split = doc.splitTextToSize(text, 170);
    doc.text(split, 20, 78);
    doc.save(`discharge-${visit.id}.pdf`);
  }

  return (
    <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-5">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between mb-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">
            Nurse Dashboard
          </h2>
          <p className="text-sm text-slate-500">
            Real-time list of admitted patients, IPD admissions, and upcoming predicted
            discharges.
          </p>
        </div>
        <div className="flex items-center gap-2 text-xs">
          <span className="text-slate-500">Sort by</span>
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            className="border-slate-200 rounded-md px-2 py-1 text-xs"
          >
            <option value="predicted">Predicted discharge time</option>
            <option value="name">Patient name</option>
          </select>
        </div>
      </div>

      {/* Notifications summary */}
      <div className="flex gap-3 items-center justify-end mb-4">
        <div className="text-xs text-slate-700">🔔 Pending: <strong className="text-slate-900">{visits.filter(v=>!v.bedReady).length}</strong></div>
        <div className="text-xs text-slate-700">🕒 Discharge ready: <strong className="text-slate-900">{visits.filter(v=>v.prediction && !v.dischargeReady).length}</strong></div>
        <div className="text-xs text-slate-700">📋 Vitals due: <strong className="text-slate-900">{visits.filter(v=>!v.latestVitals).length}</strong></div>
      </div>

      {/* IPD Admission Alerts */}
      {alerts.length > 0 && (
        <div className="mb-4 space-y-2">
          <h3 className="text-sm font-semibold text-slate-900">
            🏥 IPD Admission Alerts ({alerts.length})
          </h3>
          <div className="grid gap-2">
            {alerts.map((alert) => (
              <div
                key={alert.id}
                className="border border-amber-200 bg-amber-50 rounded-lg p-3 flex items-center justify-between"
              >
                <div className="text-sm">
                  {alert.message ? (
                    <p className="font-medium text-slate-900">{alert.message}</p>
                  ) : (
                    <>
                      <p className="font-medium text-slate-900">Prepare bed for {alert.patientName}</p>
                      <p className="text-xs text-slate-600">OPD Code: {alert.opdCode} | Doctor: {alert.doctorName}</p>
                    </>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => confirmIPDHandoff(alert.opdCode)}
                  disabled={confirming[alert.opdCode]}
                  className="px-3 py-1.5 rounded-md bg-emerald-600 text-white text-xs font-medium shadow-sm hover:bg-emerald-500 disabled:opacity-60 whitespace-nowrap"
                >
                  {confirming[alert.opdCode] ? 'Confirming…' : '✅ Confirm'}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="overflow-x-auto">
        <table className="min-w-full text-xs">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50">
              <th className="text-left px-3 py-2 font-medium text-slate-700">
                Patient
              </th>
              <th className="text-left px-3 py-2 font-medium text-slate-700">
                Doctor / Dept
              </th>
              <th className="text-left px-3 py-2 font-medium text-slate-700">
                Predicted discharge
              </th>
              <th className="text-left px-3 py-2 font-medium text-slate-700">
                Status
              </th>
              <th className="text-right px-3 py-2 font-medium text-slate-700">
                Actions
              </th>
            </tr>
          </thead>
          <tbody>
            {sortedVisits.map((v) => (
              <tr key={v.id} className="border-b border-slate-100">
                <td className="px-3 py-2">
                  <div className="font-medium text-slate-900">
                    {v.patientName}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Age {v.age || '-'} • OPD {v.id.slice(0, 8)}
                  </div>
                </td>
                <td className="px-3 py-2">
                  <div className="text-[11px] text-slate-700">
                    {v.doctorName}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {v.departmentName}
                  </div>
                </td>
                <td className="px-3 py-2">
                  {v.prediction ? (
                    <div className="text-[11px] text-slate-800">
                      {v.prediction.predicted_date}{' '}
                      {v.prediction.predicted_time}
                      {typeof v.prediction.confidence === 'number' && (
                        <span className="ml-1 text-slate-500">
                          ({Math.round(v.prediction.confidence * 100)}%)
                        </span>
                      )}
                    </div>
                  ) : (
                    <span className="text-[11px] text-slate-400">
                      Awaiting prediction
                    </span>
                  )}
                </td>
                <td className="px-3 py-2">
                  <div className="space-y-1">
                    <div>
                      <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium ${v.bedReady ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>
                        {v.bedReady ? 'Bed Ready' : 'Bed Not Ready'}
                      </span>
                    </div>
                    <div>
                      {v.prediction ? (
                        (() => {
                          const pd = new Date(`${v.prediction.predicted_date}T${v.prediction.predicted_time}`);
                          const now = new Date();
                          const diff = Math.ceil((pd - now) / (1000 * 60 * 60 * 24));
                          return (
                            <div className="text-[11px] text-slate-600">{diff >= 0 ? `${diff} day${diff===1?'':'s'} to discharge` : 'Due for discharge'}</div>
                          );
                        })()
                      ) : (
                        <div className="text-[11px] text-slate-400">No prediction</div>
                      )}
                    </div>
                    <div className="text-[11px]">
                      {v.dischargeReady ? (
                        <span className="text-emerald-700 font-medium">Awaiting Final Discharge</span>
                      ) : null}
                    </div>
                  </div>
                </td>
                <td className="px-3 py-2 text-right">
                  <div className="flex flex-col items-end gap-2">
                    <div className="flex gap-2">
                      {!v.bedReady && (
                        <button
                          type="button"
                          onClick={() => confirmBedReady(v.id)}
                          disabled={confirming[v.id]}
                          className="text-[11px] px-2 py-1 rounded-md bg-amber-600 text-white hover:bg-amber-500 disabled:opacity-60"
                        >
                          {confirming[v.id] ? 'Confirming…' : 'Confirm Bed Ready'}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setVitalsOpen((s) => ({ ...s, [v.id]: !s[v.id] }))}
                        className="text-[11px] px-2 py-1 rounded-md border border-slate-200 hover:bg-slate-50"
                      >
                        {vitalsOpen[v.id] ? 'Hide Vitals' : 'Vitals'}
                      </button>
                    </div>

                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => confirmDischargeReady(v.id)}
                        disabled={loadingAction[v.id]}
                        className="text-[11px] px-2 py-1 rounded-md bg-emerald-600 text-white hover:bg-emerald-500 disabled:opacity-60"
                      >
                        {loadingAction[v.id] ? 'Processing…' : 'Confirm Vitals + Ready for Discharge'}
                      </button>
                      <button
                        type="button"
                        onClick={() => downloadPdf(v)}
                        className="text-[11px] px-2 py-1 rounded-full border border-slate-200 hover:bg-slate-50"
                      >
                        Download
                      </button>
                    </div>

                    {/* Vitals panel */}
                    {vitalsOpen[v.id] && (
                      <div className="mt-2 w-[360px] bg-white p-3 rounded border border-slate-100 text-left text-xs">
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="block text-[11px] text-slate-600">Temperature</label>
                            <input value={vitalsForm[v.id]?.temperature || ''} onChange={(e)=> setVitalsForm((s)=>({ ...s, [v.id]: { ...s[v.id], temperature: e.target.value }}))} className="w-full border px-2 py-1 text-[12px] rounded" />
                          </div>
                          <div>
                            <label className="block text-[11px] text-slate-600">Pulse</label>
                            <input value={vitalsForm[v.id]?.pulse || ''} onChange={(e)=> setVitalsForm((s)=>({ ...s, [v.id]: { ...s[v.id], pulse: e.target.value }}))} className="w-full border px-2 py-1 text-[12px] rounded" />
                          </div>
                          <div>
                            <label className="block text-[11px] text-slate-600">Blood Pressure</label>
                            <input value={vitalsForm[v.id]?.bloodPressure || ''} onChange={(e)=> setVitalsForm((s)=>({ ...s, [v.id]: { ...s[v.id], bloodPressure: e.target.value }}))} className="w-full border px-2 py-1 text-[12px] rounded" />
                          </div>
                          <div>
                            <label className="block text-[11px] text-slate-600">Weight</label>
                            <input value={vitalsForm[v.id]?.weight || ''} onChange={(e)=> setVitalsForm((s)=>({ ...s, [v.id]: { ...s[v.id], weight: e.target.value }}))} className="w-full border px-2 py-1 text-[12px] rounded" />
                          </div>
                        </div>
                        <div className="mt-2 flex items-center gap-2">
                          <input id={`vok-${v.id}`} type="checkbox" checked={!!vitalsForm[v.id]?.vitalsWithinRange} onChange={(e)=> setVitalsForm((s)=>({ ...s, [v.id]: { ...s[v.id], vitalsWithinRange: e.target.checked }}))} />
                          <label htmlFor={`vok-${v.id}`} className="text-[12px] text-slate-700">Vitals within normal range</label>
                        </div>
                        <div className="mt-3 flex justify-end gap-2">
                          <button onClick={()=> setVitalsOpen((s)=> ({ ...s, [v.id]: false }))} className="px-2 py-1 text-[11px] border rounded">Cancel</button>
                          <button onClick={()=> submitVitals(v.id)} disabled={loadingAction[`vitals:${v.id}`]} className="px-3 py-1 text-[11px] bg-slate-900 text-white rounded">{loadingAction[`vitals:${v.id}`] ? 'Saving…' : 'Submit Vitals'}</button>
                        </div>
                      </div>
                    )}
                  </div>
                </td>
              </tr>
            ))}
            {sortedVisits.length === 0 && (
              <tr>
                <td
                  colSpan={5}
                  className="px-3 py-6 text-center text-xs text-slate-500"
                >
                  No admitted patients currently.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default NurseDashboard;


