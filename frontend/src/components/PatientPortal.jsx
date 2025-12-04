import { useState } from 'react';
import axios from 'axios';
import { jsPDF } from 'jspdf';

const API_BASE = 'http://localhost:4000';

function PatientPortal() {
  const [visitId, setVisitId] = useState('');
  const [visit, setVisit] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [language, setLanguage] = useState('en');
  const [translatedSummary, setTranslatedSummary] = useState('');
  const [showPrescriptionDetails, setShowPrescriptionDetails] = useState(false);

  async function fetchVisit(e) {
    e.preventDefault();
    if (!visitId) return;
    setError('');
    setLoading(true);
    try {
      const res = await axios.get(`${API_BASE}/api/patient/visit/${visitId}`);
      setVisit(res.data);
      setLanguage(res.data.language || 'en');
      setTranslatedSummary(res.data.dischargeSummary || '');
    } catch (err) {
      setVisit(null);
      setError(err.response?.data?.error || 'Visit not found');
    } finally {
      setLoading(false);
    }
  }

  async function changeLanguage(lang) {
    if (!visit) return;
    setLanguage(lang);
    // For admitted patients we show structured doctor notes (not stored in
    // `dischargeSummary` on the backend). Perform a lightweight client-side
    // translation prefix so the UI remains responsive. For OPD (non-admitted)
    // preserve the existing backend translation behaviour.
    try {
      if (((visit.status || '').toLowerCase() === 'admitted')) {
        const assembled = assembleDoctorNotes(visit);
        // simple stub translation to match backend behavior
        if (lang === 'hi') setTranslatedSummary(`[Hindi] ${assembled}`);
        else if (lang === 'kn') setTranslatedSummary(`[Kannada] ${assembled}`);
        else setTranslatedSummary(assembled);
      } else {
        const res = await axios.post(
          `${API_BASE}/api/patient/visit/${visit.id}/language`,
          { language: lang },
        );
        setTranslatedSummary(res.data.dischargeSummary || '');
      }
    } catch {
      // ignore translation errors
    }
  }

  function speak() {
    const textToSpeak = ((visit && ((visit.status || '').toLowerCase() === 'admitted'))
      ? (translatedSummary || assembleDoctorNotes(visit))
      : translatedSummary);
    if (!textToSpeak) return;
    const synth = window.speechSynthesis;
    if (!synth) return;
    const utter = new SpeechSynthesisUtterance(textToSpeak);
    synth.speak(utter);
  }

  function assembleDoctorNotes(v) {
    if (!v) return '';
    const fields = [
      { k: 'chiefComplaints', label: 'Chief Complaints' },
      { k: 'history', label: 'History' },
      { k: 'clinicalFindings', label: 'Clinical Findings' },
      { k: 'provisionalDiagnosis', label: 'Provisional Diagnosis' },
      { k: 'labInvestigations', label: 'Lab Investigations' },
      { k: 'finalDiagnosis', label: 'Final Diagnosis' },
      { k: 'treatmentPlan', label: 'Treatment Plan' },
      { k: 'surgicalProcedure', label: 'Surgical Procedure' },
      { k: 'preoperativeMedications', label: 'Pre-op Medications' },
      { k: 'postoperativeMedications', label: 'Post-op Medications' },
      { k: 'followupInstructions', label: 'Follow-up Instructions' },
    ];

    const parts = [];
    for (const f of fields) {
      const val = v[f.k] || '';
      parts.push(`${f.label}:\n${val || '-'}\n`);
    }

    // Append prescription rows in a readable format
    if (v.prescriptionRows && v.prescriptionRows.length > 0) {
      parts.push('\nMedications:\n');
      v.prescriptionRows.forEach((r, i) => {
        parts.push(`${i + 1}. ${r.medication || '-'} | ${r.dosage || '-'} | ${r.duration || '-'}\n`);
      });
    }

    return parts.join('\n');
  }

  function downloadAsPdf(v) {
    try {
      const doc = new jsPDF({ unit: 'pt', format: 'a4' });
      const margin = 40;
      let y = 40;
      doc.setFontSize(16);
      doc.text(`${v.patientName || 'Patient'} - Discharge Summary`, margin, y);
      y += 24;
      doc.setFontSize(10);

      const fields = [
        { k: 'chiefComplaints', label: 'Chief Complaints' },
        { k: 'history', label: 'History' },
        { k: 'clinicalFindings', label: 'Clinical Findings' },
        { k: 'provisionalDiagnosis', label: 'Provisional Diagnosis' },
        { k: 'labInvestigations', label: 'Lab Investigations' },
        { k: 'finalDiagnosis', label: 'Final Diagnosis' },
        { k: 'treatmentPlan', label: 'Treatment Plan' },
        { k: 'surgicalProcedure', label: 'Surgical Procedure' },
        { k: 'preoperativeMedications', label: 'Pre-op Medications' },
        { k: 'postoperativeMedications', label: 'Post-op Medications' },
        { k: 'followupInstructions', label: 'Follow-up Instructions' },
      ];

      for (const f of fields) {
        const text = `${f.label}: ${v[f.k] || '-'} `;
        const split = doc.splitTextToSize(text, 520);
        if (y + split.length * 12 > 800) {
          doc.addPage();
          y = 40;
        }
        doc.setFontSize(11);
        doc.text(f.label + ':', margin, y);
        y += 14;
        doc.setFontSize(10);
        doc.text(split, margin + 8, y);
        y += split.length * 12 + 8;
      }

      // Prescriptions
      if (v.prescriptionRows && v.prescriptionRows.length > 0) {
        if (y + 30 > 800) { doc.addPage(); y = 40; }
        doc.setFontSize(12);
        doc.text('Medications:', margin, y);
        y += 16;
        doc.setFontSize(10);
        v.prescriptionRows.forEach((r, i) => {
          const line = `${i + 1}. ${r.medication || '-'} | ${r.dosage || '-'} | ${r.duration || '-'} `;
          const split = doc.splitTextToSize(line, 520);
          if (y + split.length * 12 > 800) { doc.addPage(); y = 40; }
          doc.text(split, margin + 8, y);
          y += split.length * 12 + 6;
        });
      }

      doc.save(`${v.patientName || 'discharge'}-${v.id || 'summary'}.pdf`);
    } catch (err) {
      console.error('PDF generation failed', err);
      alert('Could not generate PDF');
    }
  }

  function downloadDischargeAsPdf(v) {
    try {
      const doc = new jsPDF({ unit: 'pt', format: 'a4' });
      const margin = 40;
      const pageWidth = 595;
      const contentWidth = pageWidth - 2 * margin;
      let y = 40;

      // Helper to add horizontal line
      const addLine = () => {
        doc.setDrawColor(200, 200, 200);
        doc.line(margin, y, pageWidth - margin, y);
        y += 10;
      };

      // HEADER SECTION
      doc.setFontSize(20);
      doc.setFont(undefined, 'bold');
      doc.text('DISCHARGE SUMMARY', margin, y);
      y += 28;

      // Hospital branding placeholder
      doc.setFontSize(9);
      doc.setFont(undefined, 'normal');
      doc.setTextColor(100, 100, 100);
      doc.text('Medical Center - Patient Discharge Report', margin, y);
      y += 12;
      addLine();
      doc.setTextColor(0, 0, 0);

      // PATIENT INFORMATION SECTION
      doc.setFontSize(11);
      doc.setFont(undefined, 'bold');
      doc.text('PATIENT INFORMATION', margin, y);
      y += 14;

      doc.setFont(undefined, 'normal');
      doc.setFontSize(10);
      const infoLines = [
        `Name: ${v.patientName}`,
        `Age & Gender: ${v.age} years, ${v.gender}`,
        `OPD/Admission ID: ${v.id}`,
        `Date of Discharge: ${v.dateOfDischarge}`,
        `Department: ${v.departmentName || 'General'}`,
      ];
      infoLines.forEach((line) => {
        doc.text(line, margin, y);
        y += 11;
      });
      y += 6;
      addLine();

      // DIAGNOSIS SECTION
      doc.setFont(undefined, 'bold');
      doc.setFontSize(11);
      doc.text('CLINICAL DIAGNOSIS', margin, y);
      y += 14;

      doc.setFont(undefined, 'normal');
      doc.setFontSize(10);
      doc.text('Diagnosis at Admission:', margin, y);
      y += 10;
      const admitDxSplit = doc.splitTextToSize(v.dischargeSummary.diagnosisAtAdmission || '-', contentWidth - 20);
      doc.text(admitDxSplit, margin + 15, y);
      y += Math.max(10, admitDxSplit.length * 10) + 8;

      doc.text('Diagnosis at Discharge:', margin, y);
      y += 10;
      const dischargeDxSplit = doc.splitTextToSize(v.dischargeSummary.diagnosisAtDischarge || '-', contentWidth - 20);
      doc.text(dischargeDxSplit, margin + 15, y);
      y += Math.max(10, dischargeDxSplit.length * 10) + 12;
      addLine();

      // CLINICAL COURSE SECTION
      if (v.clinicalCourse) {
        doc.setFont(undefined, 'bold');
        doc.setFontSize(11);
        doc.text('CLINICAL COURSE', margin, y);
        y += 14;

        doc.setFont(undefined, 'normal');
        doc.setFontSize(10);
        const courseSplit = doc.splitTextToSize(v.clinicalCourse, contentWidth);
        doc.text(courseSplit, margin, y);
        y += courseSplit.length * 10 + 12;
        addLine();
      }

      // OPERATIVE PROCEDURE SECTION
      if (v.dischargeSummary.procedure) {
        doc.setFont(undefined, 'bold');
        doc.setFontSize(11);
        doc.text('SURGICAL PROCEDURE PERFORMED', margin, y);
        y += 14;

        doc.setFont(undefined, 'normal');
        doc.setFontSize(10);
        const procSplit = doc.splitTextToSize(v.dischargeSummary.procedure, contentWidth);
        doc.text(procSplit, margin, y);
        y += procSplit.length * 10 + 12;
        addLine();
      }

      // INTRAOPERATIVE FINDINGS SECTION
      if (v.dischargeSummary.intraoperativeFindings) {
        doc.setFont(undefined, 'bold');
        doc.setFontSize(11);
        doc.text('INTRAOPERATIVE FINDINGS', margin, y);
        y += 14;

        doc.setFont(undefined, 'normal');
        doc.setFontSize(10);
        const findSplit = doc.splitTextToSize(v.dischargeSummary.intraoperativeFindings, contentWidth);
        doc.text(findSplit, margin, y);
        y += findSplit.length * 10 + 12;
        addLine();
      }

      // INVESTIGATIONS SECTION
      if (v.dischargeSummary.investigations) {
        doc.setFont(undefined, 'bold');
        doc.setFontSize(11);
        doc.text('INVESTIGATIONS & FINDINGS', margin, y);
        y += 14;

        doc.setFont(undefined, 'normal');
        doc.setFontSize(10);
        const invSplit = doc.splitTextToSize(v.dischargeSummary.investigations, contentWidth);
        doc.text(invSplit, margin, y);
        y += invSplit.length * 10 + 12;
        addLine();
      }

      // LAB RESULTS SECTION
      if (v.labResults && v.labResults.length > 0) {
        if (y > 680) { doc.addPage(); y = 40; }

        doc.setFont(undefined, 'bold');
        doc.setFontSize(12);
        doc.text('LAB INVESTIGATION RESULTS', margin, y);
        y += 16;

        doc.setFont(undefined, 'normal');
        doc.setFontSize(10);

        v.labResults.forEach((testGroup, groupIdx) => {
          // Check if we need a new page before this test group
          if (y > 700) { doc.addPage(); y = 40; }

          // Test group header with background color effect
          doc.setFont(undefined, 'bold');
          doc.setFontSize(11);
          doc.setTextColor(40, 80, 120); // Dark blue color
          doc.text(testGroup.testType, margin, y);
          doc.setTextColor(0, 0, 0); // Reset to black
          y += 14;

          // Define column positions and widths
          const colX = {
            name: margin + 5,
            result: margin + 85,
            unit: margin + 130,
            range: margin + 160
          };

          // Table header row
          doc.setFont(undefined, 'bold');
          doc.setFontSize(10);
          doc.setDrawColor(80, 120, 160);
          doc.setLineWidth(0.5);
          
          // Header background (light blue)
          doc.setFillColor(220, 235, 250);
          doc.rect(margin, y - 8, contentWidth + 10, 12, 'F');
          
          // Header text
          doc.setTextColor(0, 0, 0);
          doc.text('Test Name', colX.name, y);
          doc.text('Result', colX.result, y);
          doc.text('Unit', colX.unit, y);
          doc.text('Reference Range', colX.range, y);
          
          // Header border
          doc.setDrawColor(80, 120, 160);
          doc.setLineWidth(0.5);
          doc.line(margin, y + 2, margin + contentWidth + 5, y + 2);
          y += 14;

          // Table rows
          doc.setFont(undefined, 'normal');
          doc.setFontSize(9.5);
          let rowCount = 0;

          testGroup.tests.forEach((test, testIdx) => {
            // Check page break - need space for at least 1 row + footer
            if (y > 740) { 
              doc.addPage(); 
              y = 40;
              
              // Repeat header on new page
              doc.setFont(undefined, 'bold');
              doc.setFontSize(10);
              doc.setFillColor(220, 235, 250);
              doc.rect(margin, y - 8, contentWidth + 10, 12, 'F');
              doc.setTextColor(0, 0, 0);
              doc.text('Test Name', colX.name, y);
              doc.text('Result', colX.result, y);
              doc.text('Unit', colX.unit, y);
              doc.text('Reference Range', colX.range, y);
              doc.setDrawColor(80, 120, 160);
              doc.setLineWidth(0.5);
              doc.line(margin, y + 2, margin + contentWidth + 5, y + 2);
              y += 14;
              
              doc.setFont(undefined, 'normal');
              doc.setFontSize(9.5);
            }

            // Alternate row background color
            if (rowCount % 2 === 0) {
              doc.setFillColor(245, 248, 252);
              doc.rect(margin, y - 7, contentWidth + 5, 11, 'F');
            }

            // Cell borders (bottom line)
            doc.setDrawColor(200, 210, 220);
            doc.setLineWidth(0.3);

            // Wrap reference range to fit
            const rangeLines = doc.splitTextToSize(test.range || '-', 75);
            const rowHeight = Math.max(10, rangeLines.length * 4.5 + 4);

            // Draw cell contents
            doc.setTextColor(0, 0, 0);
            doc.text(test.name || '-', colX.name, y);
            doc.text(test.value || '-', colX.result, y);
            doc.text(test.unit || '-', colX.unit, y);
            
            // Reference range with wrapping
            doc.setFontSize(8.5);
            doc.text(rangeLines, colX.range, y);
            doc.setFontSize(9.5);

            // Bottom border for row
            doc.line(margin, y + rowHeight - 3, margin + contentWidth + 5, y + rowHeight - 3);
            
            y += rowHeight;
            rowCount++;
          });

          // Add spacing after test group (10px minimum)
          y += 12;

          // Add grouping line after last test group
          if (groupIdx < v.labResults.length - 1) {
            doc.setDrawColor(150, 150, 150);
            doc.setLineWidth(0.3);
            doc.line(margin, y - 2, margin + contentWidth + 5, y - 2);
            y += 6;
          }
        });

        // Final separator line after all labs
        y += 4;
        doc.setDrawColor(150, 150, 150);
        doc.setLineWidth(1);
        doc.line(margin, y, margin + contentWidth + 5, y);
        y += 12;
      }

      // OPD e-Prescription / Medications (only for OPD / consultation-complete visits)
      if (((v.status || '').toLowerCase() !== 'admitted') && v.prescriptionRows && v.prescriptionRows.length > 0) {
        if (y > 700) { doc.addPage(); y = 40; }

        doc.setFont(undefined, 'bold');
        doc.setFontSize(12);
        doc.text('E-PRESCRIPTION / MEDICATIONS', margin, y);
        y += 16;

        // Column layout (compact to fit timings)
        const col = {
          sl: margin + 5,
          med: margin + 35,
          dosage: margin + 285,
          duration: margin + 365,
          t1: margin + 425,
          t2: margin + 449,
          t3: margin + 473,
          t4: margin + 497,
        };

        // Header
        doc.setFont(undefined, 'bold');
        doc.setFontSize(10);
        doc.setFillColor(240, 245, 250);
        doc.rect(margin, y - 10, contentWidth + 10, 14, 'F');
        doc.setTextColor(0, 0, 0);
        doc.text('Sl.', col.sl, y);
        doc.text('Medication', col.med, y);
        doc.text('Dosage', col.dosage, y);
        doc.text('Duration', col.duration, y);
        doc.text('M', col.t1, y);
        doc.text('A', col.t2, y);
        doc.text('E', col.t3, y);
        doc.text('N', col.t4, y);
        y += 14;

        // Rows
        doc.setFont(undefined, 'normal');
        doc.setFontSize(9);
        let pRow = 0;

        v.prescriptionRows.forEach((row, idx) => {
          // page break check
          if (y > 740) {
            doc.addPage();
            y = 40;
            // repeat header
            doc.setFont(undefined, 'bold');
            doc.setFontSize(10);
            doc.setFillColor(240, 245, 250);
            doc.rect(margin, y - 10, contentWidth + 10, 14, 'F');
            doc.setTextColor(0, 0, 0);
            doc.text('Sl.', col.sl, y);
            doc.text('Medication', col.med, y);
            doc.text('Dosage', col.dosage, y);
            doc.text('Duration', col.duration, y);
            doc.text('M', col.t1, y);
            doc.text('A', col.t2, y);
            doc.text('E', col.t3, y);
            doc.text('N', col.t4, y);
            y += 14;
            doc.setFont(undefined, 'normal');
            doc.setFontSize(9);
          }

          // alternate row background
          if (pRow % 2 === 0) {
            doc.setFillColor(250, 252, 255);
            doc.rect(margin, y - 8, contentWidth + 5, 12, 'F');
          }

          // Medication text wrap
          const medLines = doc.splitTextToSize(row.medication || '-', 250);
          const dosageLines = doc.splitTextToSize(row.dosage || '-', 70);
          const durationLines = doc.splitTextToSize(row.duration || '-', 50);
          const rowHeight = Math.max(10, medLines.length * 10, dosageLines.length * 10, durationLines.length * 10);

          doc.setTextColor(0, 0, 0);
          doc.text(String(idx + 1), col.sl, y);
          doc.text(medLines, col.med, y);
          doc.text(dosageLines, col.dosage, y);
          doc.text(durationLines, col.duration, y);

          // Timing columns - show BF/AF markers where present
          const morning = [];
          if (row.morningBF) morning.push('✓BF');
          if (row.morningAF) morning.push('✓AF');
          const afternoon = [];
          if (row.afternoonBF) afternoon.push('✓BF');
          if (row.afternoonAF) afternoon.push('✓AF');
          const evening = [];
          if (row.eveningBF) evening.push('✓BF');
          if (row.eveningAF) evening.push('✓AF');
          const night = [];
          if (row.nightBF) night.push('✓BF');
          if (row.nightAF) night.push('✓AF');

          doc.text(morning.join(' '), col.t1, y);
          doc.text(afternoon.join(' '), col.t2, y);
          doc.text(evening.join(' '), col.t3, y);
          doc.text(night.join(' '), col.t4, y);

          y += rowHeight + 6;
          pRow++;
        });

        y += 8;
        // small separator after prescription table
        doc.setDrawColor(180, 180, 180);
        doc.setLineWidth(0.5);
        doc.line(margin, y, margin + contentWidth + 5, y);
        y += 10;
      }

      // MEDICATIONS SECTION
      if (v.dischargeSummary.medications && v.dischargeSummary.medications.length > 0) {
        if (y > 680) { doc.addPage(); y = 40; }

        doc.setFont(undefined, 'bold');
        doc.setFontSize(11);
        doc.text('DISCHARGE MEDICATIONS', margin, y);
        y += 14;

        doc.setFont(undefined, 'normal');
        doc.setFontSize(10);
        v.dischargeSummary.medications.forEach((med, idx) => {
          if (y > 750) { doc.addPage(); y = 40; }
          const medText = `${idx + 1}. ${med.medication || '-'} – ${med.dosage || '-'} × ${med.duration || 'as per requirement'}`;
          const medSplit = doc.splitTextToSize(medText, contentWidth - 20);
          doc.text(medSplit, margin + 10, y);
          y += Math.max(10, medSplit.length * 10) + 6;
        });
        y += 6;
        addLine();
      }

      // ADVICE SECTION
      if (v.dischargeSummary.advice) {
        if (y > 680) { doc.addPage(); y = 40; }

        doc.setFont(undefined, 'bold');
        doc.setFontSize(11);
        doc.text('CARE INSTRUCTIONS & ADVICE', margin, y);
        y += 14;

        doc.setFont(undefined, 'normal');
        doc.setFontSize(10);
        const adviceSplit = doc.splitTextToSize(v.dischargeSummary.advice, contentWidth);
        doc.text(adviceSplit, margin, y);
        y += adviceSplit.length * 10 + 12;
        addLine();
      }

      // FOLLOW-UP SECTION
      if (v.followUpDate) {
        if (y > 680) { doc.addPage(); y = 40; }

        doc.setFont(undefined, 'bold');
        doc.setFontSize(11);
        doc.text('FOLLOW-UP APPOINTMENT', margin, y);
        y += 14;

        doc.setFont(undefined, 'normal');
        doc.setFontSize(10);
        doc.text(`OPD Visit on: ${v.followUpDate}`, margin + 15, y);
        y += 12;
        if (v.departmentName) {
          doc.text(`Department: ${v.departmentName}`, margin + 15, y);
          y += 12;
        }
        y += 6;
        addLine();
      }

      // FOOTER SECTION
      if (y > 700) { doc.addPage(); y = 40; }
      doc.setFontSize(9);
      doc.setFont(undefined, 'bold');
      doc.text('CERTIFYING CONSULTANT', margin, y);
      y += 12;
      doc.setFont(undefined, 'normal');
      doc.text(v.doctorName || 'Dr. [Name]', margin, y);
      y += 10;
      doc.text(v.departmentName || '[Department]', margin, y);
      y += 20;

      // Footer note
      doc.setFontSize(8);
      doc.setTextColor(150, 150, 150);
      doc.text('This is a computer-generated discharge summary. For any clarifications, please contact the hospital.', margin, y);

      doc.save(`${v.patientName}-Discharge-${v.id}.pdf`);
    } catch (err) {
      console.error('PDF generation failed', err);
      alert('Could not generate PDF');
    }
  }

  return (
    <div className="max-w-xl mx-auto bg-white rounded-xl shadow-sm border border-slate-200 p-5">
      <h2 className="text-lg font-semibold text-slate-900 mb-1">
        Patient Dashboard
      </h2>
      <p className="text-sm text-slate-500 mb-4">
        Track your visit status, see doctor comments and discharge summary,
        and listen to it in your language.
      </p>

      <form onSubmit={fetchVisit} className="flex gap-2 mb-4">
        <input
          type="text"
          value={visitId}
          onChange={(e) => setVisitId(e.target.value)}
          className="flex-1 rounded-md border-slate-200 shadow-sm text-sm px-3 py-2 focus:outline-none focus:ring-2 focus:ring-slate-900/80 font-mono"
          placeholder="Enter your OPD ID"
        />
        <button
          type="submit"
          disabled={loading}
          className="px-4 py-2 rounded-md bg-slate-900 text-white text-sm font-medium shadow-sm hover:bg-slate-800 disabled:opacity-60"
        >
          {loading ? 'Loading…' : 'View'}
        </button>
      </form>
      {error && <p className="text-xs text-red-600 mb-2">{error}</p>}

      {visit && (
        <div className="space-y-4">
          <div className="border border-slate-100 rounded-lg p-3">
            <div className="flex items-baseline justify-between">
              <div>
                <p className="text-sm font-semibold text-slate-900">
                  {visit.patientName}
                </p>
                <p className="text-xs text-slate-500">
                  OPD ID: <span className="font-mono">{visit.id}</span>
                </p>
              </div>
              <div className="text-xs text-right text-slate-500 space-y-1">
                <p>
                  Status:{' '}
                  <span className="font-medium uppercase">
                    {visit.status}
                  </span>
                </p>
                {visit.prediction && (
                  <p>
                    Predicted discharge:{' '}
                    <span className="font-medium">
                      {visit.prediction.predicted_date}{' '}
                      {visit.prediction.predicted_time}
                    </span>
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* For OPD patients: show e-Prescription card (replaces doctor comments) */}
          {((visit.status || '').toLowerCase() !== 'admitted') && visit.prescriptionRows && visit.prescriptionRows.length > 0 && (
            <div className="border border-slate-100 rounded-lg p-3 bg-blue-50">
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-sm font-semibold text-slate-900">
                  e-Prescription
                </h3>
                <button
                  type="button"
                  onClick={() => setShowPrescriptionDetails((s) => !s)}
                  className="text-xs px-2 py-1 rounded-full border border-slate-200 hover:bg-white"
                >
                  {showPrescriptionDetails ? 'Hide' : 'View'}
                </button>
              </div>

              {!showPrescriptionDetails ? (
                <p className="text-xs text-slate-700">This visit has {visit.prescriptionRows.length} prescribed medication(s). Click View to open full prescription.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-[10px] border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200">
                        <th className="text-left px-1 py-1 font-medium text-slate-700">Sl.</th>
                        <th className="text-left px-1 py-1 font-medium text-slate-700">Medication</th>
                        <th className="text-left px-1 py-1 font-medium text-slate-700">Dosage</th>
                        <th className="text-left px-1 py-1 font-medium text-slate-700">Duration</th>
                        <th className="text-center px-1 py-1 font-medium text-slate-700">Morning</th>
                        <th className="text-center px-1 py-1 font-medium text-slate-700">Afternoon</th>
                        <th className="text-center px-1 py-1 font-medium text-slate-700">Evening</th>
                        <th className="text-center px-1 py-1 font-medium text-slate-700">Night</th>
                      </tr>
                    </thead>
                    <tbody>
                      {visit.prescriptionRows.map((row, idx) => (
                        <tr key={idx} className="border-b border-slate-200">
                          <td className="px-1 py-1">{idx + 1}</td>
                          <td className="px-1 py-1 text-slate-900">{row.medication}</td>
                          <td className="px-1 py-1 text-slate-900">{row.dosage}</td>
                          <td className="px-1 py-1 text-slate-900">{row.duration}</td>
                          <td className="px-1 py-1 text-center">
                            {(row.morningBF || row.morningAF) && (
                              <span className="text-[9px]">
                                {row.morningBF ? '☑ BF' : ''} {row.morningAF ? '☑ AF' : ''}
                              </span>
                            )}
                          </td>
                          <td className="px-1 py-1 text-center">
                            {(row.afternoonBF || row.afternoonAF) && (
                              <span className="text-[9px]">
                                {row.afternoonBF ? '☑ BF' : ''} {row.afternoonAF ? '☑ AF' : ''}
                              </span>
                            )}
                          </td>
                          <td className="px-1 py-1 text-center">
                            {(row.eveningBF || row.eveningAF) && (
                              <span className="text-[9px]">
                                {row.eveningBF ? '☑ BF' : ''} {row.eveningAF ? '☑ AF' : ''}
                              </span>
                            )}
                          </td>
                          <td className="px-1 py-1 text-center">
                            {(row.nightBF || row.nightAF) && (
                              <span className="text-[9px]">
                                {row.nightBF ? '☑ BF' : ''} {row.nightAF ? '☑ AF' : ''}
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              <p className="text-[10px] text-slate-500 mt-2">
                BF = Before Food | AF = After Food
              </p>
            </div>
          )}

          {/* For admitted IPD patients: show saved doctor notes, prediction and medication alongside Discharge Summary */}
          {((visit.status || '').toLowerCase() === 'admitted') && (
            <div className="border border-slate-100 rounded-lg p-3 bg-white">
              <h3 className="text-sm font-semibold text-slate-900 mb-2">Doctor notes & medications (IPD)</h3>
              <div className="text-xs text-slate-700 mb-2">
                Doctor notes are available in the Discharge Summary below.
              </div>
              {visit.prediction && (
                <div className="mb-2 text-[11px] text-slate-600">
                  <strong>Prediction:</strong> {visit.prediction.predicted_date} {visit.prediction.predicted_time}
                </div>
              )}
              {visit.prescriptionRows && visit.prescriptionRows.length > 0 && (
                <div className="overflow-x-auto">
                  <table className="w-full text-[10px] border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200">
                        <th className="text-left px-1 py-1 font-medium text-slate-700">Sl.</th>
                        <th className="text-left px-1 py-1 font-medium text-slate-700">Medication</th>
                        <th className="text-left px-1 py-1 font-medium text-slate-700">Dosage</th>
                        <th className="text-left px-1 py-1 font-medium text-slate-700">Duration</th>
                        <th className="text-center px-1 py-1 font-medium text-slate-700">Morning</th>
                        <th className="text-center px-1 py-1 font-medium text-slate-700">Afternoon</th>
                        <th className="text-center px-1 py-1 font-medium text-slate-700">Evening</th>
                        <th className="text-center px-1 py-1 font-medium text-slate-700">Night</th>
                      </tr>
                    </thead>
                    <tbody>
                      {visit.prescriptionRows.map((row, idx) => (
                        <tr key={idx} className="border-b border-slate-200">
                          <td className="px-1 py-1">{idx + 1}</td>
                          <td className="px-1 py-1 text-slate-900">{row.medication}</td>
                          <td className="px-1 py-1 text-slate-900">{row.dosage}</td>
                          <td className="px-1 py-1 text-slate-900">{row.duration}</td>
                          <td className="px-1 py-1 text-center">
                            {(row.morningBF || row.morningAF) && (
                              <span className="text-[9px]">{row.morningBF ? '☑ BF' : ''} {row.morningAF ? '☑ AF' : ''}</span>
                            )}
                          </td>
                          <td className="px-1 py-1 text-center">
                            {(row.afternoonBF || row.afternoonAF) && (
                              <span className="text-[9px]">{row.afternoonBF ? '☑ BF' : ''} {row.afternoonAF ? '☑ AF' : ''}</span>
                            )}
                          </td>
                          <td className="px-1 py-1 text-center">
                            {(row.eveningBF || row.eveningAF) && (
                              <span className="text-[9px]">{row.eveningBF ? '☑ BF' : ''} {row.eveningAF ? '☑ AF' : ''}</span>
                            )}
                          </td>
                          <td className="px-1 py-1 text-center">
                            {(row.nightBF || row.nightAF) && (
                              <span className="text-[9px]">{row.nightBF ? '☑ BF' : ''} {row.nightAF ? '☑ AF' : ''}</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* Discharge summary: only show structured content for admitted patients. */}
          {((visit.status || '').toLowerCase() === 'admitted') ? (
            <div className="border border-slate-100 rounded-lg p-3">
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-sm font-semibold text-slate-900">
                  Discharge summary
                </h3>
                <div className="flex items-center gap-2 text-xs">
                  <select
                    value={language}
                    onChange={(e) => changeLanguage(e.target.value)}
                    className="border-slate-200 rounded-md px-2 py-1 text-xs"
                  >
                    <option value="en">English</option>
                    <option value="hi">Hindi</option>
                    <option value="kn">Kannada</option>
                  </select>
                  <button
                    type="button"
                    onClick={speak}
                    className="px-2 py-1 rounded-full border border-slate-200 hover:bg-slate-50"
                  >
                    Read aloud
                  </button>
                  <button
                    type="button"
                    onClick={() => downloadAsPdf(visit)}
                    className="px-2 py-1 rounded-md bg-slate-900 text-white text-xs"
                  >
                    Download as PDF
                  </button>
                </div>
              </div>

              <div className="text-xs text-slate-700 whitespace-pre-wrap">
                {translatedSummary || assembleDoctorNotes(visit)}
              </div>
            </div>
          ) : (
            // OPD / consultation-complete: do not show discharge summary content.
            <div className="border border-slate-100 rounded-lg p-3 bg-yellow-50">
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-sm font-semibold text-slate-900">Discharge summary</h3>
                <div className="text-xs text-slate-500">Not available for OPD visits</div>
              </div>
              <p className="text-xs text-slate-700">Discharge summary will be available only if the patient is admitted to IPD.</p>
            </div>
          )}

          {/* Formal Discharge Summary Card (only for discharged patients) */}
          {((visit.status || '').toLowerCase() === 'discharged') && visit.dischargeSummary && (
            <div className="border border-slate-100 rounded-lg p-4 bg-slate-50">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-semibold text-slate-900">Final Discharge Summary</h3>
                <button
                  type="button"
                  onClick={() => downloadDischargeAsPdf(visit)}
                  className="px-3 py-1.5 rounded-md bg-slate-900 text-white text-xs font-medium hover:bg-slate-800"
                >
                  📥 Download PDF
                </button>
              </div>

              <div className="space-y-3 text-xs text-slate-700">
                {/* Header Info */}
                <div className="pb-3 border-b border-slate-200">
                  <p className="font-semibold">🏥 DISCHARGE SUMMARY</p>
                  <div className="grid grid-cols-2 gap-2 mt-2">
                    <div>
                      <span className="font-medium">Name:</span> {visit.patientName}
                    </div>
                    <div>
                      <span className="font-medium">Age:</span> {visit.age} {visit.gender}
                    </div>
                    <div>
                      <span className="font-medium">OPD No:</span> {visit.id}
                    </div>
                    <div>
                      <span className="font-medium">DOD:</span> {visit.dateOfDischarge}
                    </div>
                  </div>
                </div>

                {/* Diagnosis */}
                <div>
                  <p className="font-medium text-slate-900 mb-1">Diagnosis at Admission</p>
                  <p>{visit.dischargeSummary.diagnosisAtAdmission || '-'}</p>
                </div>

                <div>
                  <p className="font-medium text-slate-900 mb-1">Diagnosis at Discharge</p>
                  <p>{visit.dischargeSummary.diagnosisAtDischarge || '-'}</p>
                </div>

                {/* Procedure */}
                {visit.dischargeSummary.procedure && (
                  <div>
                    <p className="font-medium text-slate-900 mb-1">Operative Procedure</p>
                    <p>{visit.dischargeSummary.procedure}</p>
                  </div>
                )}

                {/* Intraoperative Findings */}
                {visit.dischargeSummary.intraoperativeFindings && (
                  <div>
                    <p className="font-medium text-slate-900 mb-1">Intraoperative Findings</p>
                    <p>{visit.dischargeSummary.intraoperativeFindings}</p>
                  </div>
                )}

                {/* Clinical Course */}
                {visit.clinicalCourse && (
                  <div>
                    <p className="font-medium text-slate-900 mb-1">Clinical Course</p>
                    <p>{visit.clinicalCourse}</p>
                  </div>
                )}

                {/* Investigations */}
                {visit.dischargeSummary.investigations && (
                  <div>
                    <p className="font-medium text-slate-900 mb-1">Investigations</p>
                    <p>{visit.dischargeSummary.investigations}</p>
                  </div>
                )}

                {/* Lab Results */}
                {visit.labResults && visit.labResults.length > 0 && (
                  <div>
                    <p className="font-medium text-slate-900 mb-2">Lab Investigation Results</p>
                    <div className="space-y-2">
                      {visit.labResults.map((testGroup, groupIdx) => (
                        <div key={groupIdx} className="bg-white p-2 rounded border border-slate-200">
                          <p className="font-medium text-slate-800 mb-1">{testGroup.testType}</p>
                          <div className="overflow-x-auto">
                            <table className="w-full text-[11px] border-collapse">
                              <thead>
                                <tr className="border-b border-slate-300 bg-slate-100">
                                  <th className="text-left px-1 py-0.5 font-medium">Test Name</th>
                                  <th className="text-left px-1 py-0.5 font-medium">Result</th>
                                  <th className="text-left px-1 py-0.5 font-medium">Unit</th>
                                  <th className="text-left px-1 py-0.5 font-medium">Reference Range</th>
                                </tr>
                              </thead>
                              <tbody>
                                {testGroup.tests.map((test, testIdx) => (
                                  <tr key={testIdx} className="border-b border-slate-200">
                                    <td className="px-1 py-0.5">{test.name}</td>
                                    <td className="px-1 py-0.5 font-medium">{test.value || '-'}</td>
                                    <td className="px-1 py-0.5">{test.unit}</td>
                                    <td className="px-1 py-0.5 text-slate-600">{test.range}</td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Medications on Discharge */}
                {visit.dischargeSummary.medications && visit.dischargeSummary.medications.length > 0 && (
                  <div>
                    <p className="font-medium text-slate-900 mb-1">Medications on Discharge</p>
                    <ul className="list-disc list-inside space-y-0.5">
                      {visit.dischargeSummary.medications.map((med, idx) => (
                        <li key={idx}>
                          {med.medication || '-'} {med.dosage ? `${med.dosage}` : ''} {med.duration ? `× ${med.duration}` : ''}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Advice */}
                {visit.dischargeSummary.advice && (
                  <div>
                    <p className="font-medium text-slate-900 mb-1">Advice</p>
                    <p>{visit.dischargeSummary.advice}</p>
                  </div>
                )}

                {/* Follow-up */}
                {visit.followUpDate && (
                  <div>
                    <p className="font-medium text-slate-900 mb-1">Follow-up</p>
                    <p>OPD visit on {visit.followUpDate}</p>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default PatientPortal;


