import { useState, useEffect } from 'react';
import axios from 'axios';

export default function LabDashboard() {
  const [pendingPatients, setPendingPatients] = useState([]);
  const [labTestsData, setLabTestsData] = useState({});
  const [selectedPatient, setSelectedPatient] = useState(null);
  const [labResults, setLabResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    fetchLabTests();
    fetchPendingPatients();
  }, []);

  const fetchLabTests = async () => {
    try {
      const response = await axios.get('http://localhost:4000/api/lab/tests');
      setLabTestsData(response.data);
    } catch (err) {
      console.error('Error fetching lab tests:', err);
    }
  };

  const fetchPendingPatients = async () => {
    try {
      setLoading(true);
      const response = await axios.get('http://localhost:4000/api/lab/patients');
      setPendingPatients(response.data);
    } catch (err) {
      console.error('Error fetching pending patients:', err);
    } finally {
      setLoading(false);
    }
  };

  const handlePatientSelect = (patient) => {
    setSelectedPatient(patient);
    // Initialize lab results based on requested investigations
    const investigations = patient.labInvestigations.split(',').map(inv => inv.trim());
    const initialResults = investigations.map(testGroup => ({
      testType: testGroup,
      tests: (labTestsData[testGroup] || []).map(test => ({
        name: test.name,
        value: '',
        unit: test.unit,
        range: test.range,
      })),
    }));
    setLabResults(initialResults);
  };

  const handleTestValueChange = (testTypeIndex, testIndex, value) => {
    const updated = [...labResults];
    updated[testTypeIndex].tests[testIndex].value = value;
    setLabResults(updated);
  };

  const handleSubmitResults = async () => {
    if (!selectedPatient) return;

    try {
      setSubmitting(true);
      const response = await axios.post(
        `http://localhost:4000/api/lab/confirm-results/${selectedPatient.id}`,
        { labResults }
      );

      if (response.status === 200) {
        alert('Lab results submitted successfully!');
        setSelectedPatient(null);
        setLabResults([]);
        fetchPendingPatients(); // Refresh the list
      }
    } catch (err) {
      console.error('Error submitting results:', err);
      alert('Failed to submit lab results');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 p-8">
      <div className="max-w-6xl mx-auto">
        <h1 className="text-4xl font-bold text-gray-900 mb-8">Lab Technician Dashboard</h1>

        {!selectedPatient ? (
          <div className="bg-white rounded-lg shadow-md">
            <div className="p-6">
              <h2 className="text-2xl font-semibold text-gray-800 mb-4">Patients Pending Lab Tests</h2>

              {loading ? (
                <p className="text-gray-600">Loading patients...</p>
              ) : pendingPatients.length === 0 ? (
                <p className="text-gray-600">No patients pending lab tests at this time.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse">
                    <thead className="bg-blue-50">
                      <tr>
                        <th className="border border-gray-300 px-4 py-2 text-left font-semibold">Name</th>
                        <th className="border border-gray-300 px-4 py-2 text-left font-semibold">Age</th>
                        <th className="border border-gray-300 px-4 py-2 text-left font-semibold">Gender</th>
                        <th className="border border-gray-300 px-4 py-2 text-left font-semibold">OPD ID</th>
                        <th className="border border-gray-300 px-4 py-2 text-left font-semibold">Lab Tests Required</th>
                        <th className="border border-gray-300 px-4 py-2 text-left font-semibold">Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {pendingPatients.map((patient) => (
                        <tr key={patient.id} className="hover:bg-gray-50">
                          <td className="border border-gray-300 px-4 py-2">{patient.patientName}</td>
                          <td className="border border-gray-300 px-4 py-2">{patient.age}</td>
                          <td className="border border-gray-300 px-4 py-2">{patient.gender}</td>
                          <td className="border border-gray-300 px-4 py-2 font-mono text-sm">{patient.opdId.slice(0, 8)}</td>
                          <td className="border border-gray-300 px-4 py-2">{patient.labInvestigations}</td>
                          <td className="border border-gray-300 px-4 py-2">
                            <button
                              onClick={() => handlePatientSelect(patient)}
                              className="bg-blue-600 hover:bg-blue-700 text-white font-semibold py-1 px-3 rounded transition"
                            >
                              Enter Results
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="bg-white rounded-lg shadow-md">
            <div className="p-6">
              <div className="flex items-center justify-between mb-6">
                <div>
                  <h2 className="text-2xl font-semibold text-gray-800">
                    Lab Results - {selectedPatient.patientName}
                  </h2>
                  <p className="text-sm text-gray-600 mt-1">OPD ID: {selectedPatient.opdId.slice(0, 8)}</p>
                </div>
                <button
                  onClick={() => {
                    setSelectedPatient(null);
                    setLabResults([]);
                  }}
                  className="bg-gray-500 hover:bg-gray-600 text-white font-semibold py-2 px-4 rounded transition"
                >
                  Back
                </button>
              </div>

              <div className="space-y-6">
                {labResults.map((testGroup, testTypeIndex) => (
                  <div key={testTypeIndex} className="border border-gray-300 rounded-lg p-4">
                    <h3 className="text-lg font-semibold text-gray-800 mb-4">{testGroup.testType}</h3>
                    <div className="overflow-x-auto">
                      <table className="w-full border-collapse">
                        <thead className="bg-gray-100">
                          <tr>
                            <th className="border border-gray-300 px-4 py-2 text-left font-semibold">Test Name</th>
                            <th className="border border-gray-300 px-4 py-2 text-left font-semibold">Result</th>
                            <th className="border border-gray-300 px-4 py-2 text-left font-semibold">Unit</th>
                            <th className="border border-gray-300 px-4 py-2 text-left font-semibold">Reference Range</th>
                          </tr>
                        </thead>
                        <tbody>
                          {testGroup.tests.map((test, testIndex) => (
                            <tr key={testIndex} className="hover:bg-gray-50">
                              <td className="border border-gray-300 px-4 py-2 font-medium">{test.name}</td>
                              <td className="border border-gray-300 px-4 py-2">
                                <input
                                  type="text"
                                  value={test.value}
                                  onChange={(e) => handleTestValueChange(testTypeIndex, testIndex, e.target.value)}
                                  placeholder="Enter value"
                                  className="w-full px-2 py-1 border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-500"
                                />
                              </td>
                              <td className="border border-gray-300 px-4 py-2 text-sm text-gray-600">{test.unit}</td>
                              <td className="border border-gray-300 px-4 py-2 text-sm text-gray-600">{test.range}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ))}
              </div>

              <div className="mt-8 flex justify-end gap-4">
                <button
                  onClick={() => {
                    setSelectedPatient(null);
                    setLabResults([]);
                  }}
                  className="bg-gray-500 hover:bg-gray-600 text-white font-semibold py-2 px-6 rounded transition"
                >
                  Cancel
                </button>
                <button
                  onClick={handleSubmitResults}
                  disabled={submitting}
                  className="bg-green-600 hover:bg-green-700 text-white font-semibold py-2 px-6 rounded transition disabled:opacity-50"
                >
                  {submitting ? 'Submitting...' : 'Submit Results'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
