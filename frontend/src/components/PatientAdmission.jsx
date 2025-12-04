import { useEffect, useState } from 'react';
import axios from 'axios';

const API_BASE = 'http://localhost:4000';

function PatientAdmission() {
  const [departments, setDepartments] = useState([]);
  const [selectedDeptId, setSelectedDeptId] = useState('');
  const [selectedDoctorId, setSelectedDoctorId] = useState('');
  const [form, setForm] = useState({
    patientName: '',
    age: '',
    gender: 'Male',
    preferredTime: '',
    symptoms: '',
  });
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    axios
      .get(`${API_BASE}/api/departments`)
      .then((res) => setDepartments(res.data))
      .catch(() => setDepartments([]));
  }, []);

  const selectedDept = departments.find((d) => d.id === selectedDeptId);

  function handleChange(e) {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setResult(null);
    if (!selectedDeptId || !selectedDoctorId) {
      setError('Please select department and doctor.');
      return;
    }
    if (!form.patientName || !form.preferredTime || !form.symptoms) {
      setError('Please fill all required fields.');
      return;
    }
    setLoading(true);
    try {
      const res = await axios.post(`${API_BASE}/api/patient/book`, {
        ...form,
        age: Number(form.age || 0),
        departmentId: selectedDeptId,
        doctorId: selectedDoctorId,
      });
      setResult(res.data.visit);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to book appointment');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-5 max-w-3xl mx-auto">
      <h2 className="text-lg font-semibold text-slate-900 mb-1">Patient Admission</h2>
      <p className="text-sm text-slate-500 mb-4">
        Book an OPD visit, capture symptoms, and create a visit record with a unique OPD ID.
      </p>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Patient name</label>
            <input
              type="text"
              name="patientName"
              value={form.patientName}
              onChange={handleChange}
              className="w-full rounded-md border-slate-200 shadow-sm text-sm px-3 py-2 focus:outline-none focus:ring-2 focus:ring-slate-900/80"
              placeholder="John Doe"
              required
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Age</label>
              <input
                type="number"
                name="age"
                value={form.age}
                onChange={handleChange}
                className="w-full rounded-md border-slate-200 shadow-sm text-sm px-3 py-2 focus:outline-none focus:ring-2 focus:ring-slate-900/80"
                min={0}
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Gender</label>
              <select
                name="gender"
                value={form.gender}
                onChange={handleChange}
                className="w-full rounded-md border-slate-200 shadow-sm text-sm px-3 py-2 focus:outline-none focus:ring-2 focus:ring-slate-900/80"
              >
                <option>Male</option>
                <option>Female</option>
                <option>Other</option>
              </select>
            </div>
          </div>
        </div>

        <div className="grid sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Department</label>
            <select
              value={selectedDeptId}
              onChange={(e) => {
                setSelectedDeptId(e.target.value);
                setSelectedDoctorId('');
              }}
              className="w-full rounded-md border-slate-200 shadow-sm text-sm px-3 py-2 focus:outline-none focus:ring-2 focus:ring-slate-900/80"
            >
              <option value="">Select department</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="block text-sm font-medium text-slate-700 mb-1">Doctor</label>
            <select
              value={selectedDoctorId}
              onChange={(e) => setSelectedDoctorId(e.target.value)}
              className="w-full rounded-md border-slate-200 shadow-sm text-sm px-3 py-2 focus:outline-none focus:ring-2 focus:ring-slate-900/80"
            >
              <option value="">Select doctor</option>
              {selectedDept?.doctors?.map((doc) => (
                <option key={doc.id} value={doc.id}>
                  {doc.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Preferred time</label>
            <input
              type="datetime-local"
              name="preferredTime"
              value={form.preferredTime}
              onChange={handleChange}
              className="w-full rounded-md border-slate-200 shadow-sm text-sm px-3 py-2 focus:outline-none focus:ring-2 focus:ring-slate-900/80"
              required
            />
          </div>
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">Symptoms</label>
          <textarea
            name="symptoms"
            value={form.symptoms}
            onChange={handleChange}
            rows={3}
            className="w-full rounded-md border-slate-200 shadow-sm text-sm px-3 py-2 focus:outline-none focus:ring-2 focus:ring-slate-900/80"
            placeholder="Fever, cough for 3 days..."
            required
          />
        </div>

        {error && <p className="text-sm text-red-600">{error}</p>}

        <button
          type="submit"
          disabled={loading}
          className="inline-flex items-center justify-center px-4 py-2 rounded-md bg-slate-900 text-white text-sm font-medium shadow-sm hover:bg-slate-800 disabled:opacity-60"
        >
          {loading ? 'Booking...' : 'Book Appointment'}
        </button>
      </form>

      {result && (
        <div className="mt-5 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm">
          <div className="font-semibold text-emerald-900 mb-1">Visit created</div>
          <p className="text-emerald-900">
            OPD ID: <span className="font-mono">{result.id}</span>
          </p>
          <p className="text-emerald-900">
            Doctor: {result.doctorName} ({result.departmentName})
          </p>
        </div>
      )}
    </div>
  );
}

export default PatientAdmission;


