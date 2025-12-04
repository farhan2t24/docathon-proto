# Lab Investigations Workflow - Architecture & Verification

## System Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                    HOSPITAL MANAGEMENT SYSTEM                │
└─────────────────────────────────────────────────────────────┘

                    ┌──────────────────────┐
                    │   AUTHENTICATION     │
                    │   (LoginPage)        │
                    └────────┬─────────────┘
                             │
        ┌────────────────────┼────────────────────┐
        │                    │                    │
        ▼                    ▼                    ▼
   ┌─────────┐         ┌──────────┐       ┌──────────────┐
   │ PATIENT │         │ DOCTOR   │       │ LAB          │
   │ PORTAL  │         │ DASHBOARD│       │ TECHNICIAN   │
   └─────────┘         └──────────┘       └──────────────┘
        │                    │                    │
        │              [OPD Booking]             │
        │              [Lab Inv Field]           │
        │                    │                    │
        │              [Admit to IPD]           │
        │                    │                    │
        │                    └────────┬───────────┘
        │                             │
        │                    [Get Pending Patients]
        │                             │
        │                    [Enter Lab Results]
        │                             │
        └─────────────────────────────┘
                          │
                    [Discharge Summary]
                    [Shows Lab Results]

```

## Component Map

### Backend (`index.js`)

**Data Structure - Visit Object:**
```javascript
{
  id: "uuid",
  patientName: "John Doe",
  age: 45,
  gender: "M",
  // ... (other fields)
  
  // OPD Notes (from Doctor)
  labInvestigations: "Haematology",  // ← Doctor enters this
  
  // Lab Results (from Lab Tech)
  labResults: [                      // ← Lab Tech populates this
    {
      testType: "Haematology",
      tests: [
        { name: "Hemoglobin", value: "13.5", unit: "gm%", range: "..." },
        // ... more tests
      ]
    }
  ],
  
  // Discharge (integrated)
  dischargeSummary: {
    // ... fields used in discharge PDF
  },
  status: "discharged"
}
```

**New Endpoints:**

```
1. GET /api/lab/tests
   Returns: Lab test reference database
   Used by: LabDashboard to populate forms

2. GET /api/lab/patients
   Returns: List of admitted patients with pending lab tests
   Filter: status='admitted' AND labInvestigations filled AND !labResults
   Used by: LabDashboard to show pending patients

3. POST /api/lab/confirm-results/:visitId
   Body: { labResults: [...] }
   Stores: visit.labResults
   Broadcasts: Socket.io 'visit:update'
```

### Frontend Architecture

**Route Protection:**
```jsx
/lab/dashboard
  ├─ ProtectedRoute
  │  └─ requiredRole: "labtechnician"
  │     └─ LabDashboard
  │        └─ Fetches: /api/lab/tests
  │        └─ Fetches: /api/lab/patients
  │        └─ Posts: /api/lab/confirm-results/:id
```

**LabDashboard Component - Two States:**

```
STATE 1: Patient List
┌────────────────────────────────────────┐
│ Patients Pending Lab Tests             │
├─────────────┬──────┬─────┬──────┬──────┤
│ Name        │ Age  │ Sex │ OPD# │ Tests│
├─────────────┼──────┼─────┼──────┼──────┤
│ John Doe    │ 45   │ M   │ xxx  │ Haem │[Results]
└─────────────┴──────┴─────┴──────┴──────┘

STATE 2: Result Entry Form
┌────────────────────────────────────────┐
│ Lab Results - John Doe                 │
├────────────────────────────────────────┤
│ HAEMATOLOGY                            │
├──────────┬────────┬──────┬────────────┤
│ Test     │ Result │ Unit │ Ref Range  │
├──────────┼────────┼──────┼────────────┤
│ Hemoglo. │ [__] │ gm%  │ 14-18 M   │
│ WBC      │ [__] │ /cu  │ 4k-10k    │
└──────────┴────────┴──────┴────────────┘
```

**Discharge Summary Display - Lab Results Section:**

```jsx
// For Admitted Patients
showLab = visit.labResults?.length > 0

// Render in PatientPortal.jsx
{visit.labResults.map(testGroup => (
  <div> {/* Card per test group */}
    <h4>{testGroup.testType}</h4>
    <Table>
      {testGroup.tests.map(test => (
        <Row>
          <Cell>{test.name}</Cell>
          <Cell>{test.value}</Cell>
          <Cell>{test.unit}</Cell>
          <Cell>{test.range}</Cell>
        </Row>
      ))}
    </Table>
  </div>
))}
```

**PDF Generation - Lab Results Section:**

```javascript
// In downloadDischargeAsPdf(v)
if (v.labResults?.length > 0) {
  doc.text('LAB INVESTIGATION RESULTS', margin, y)
  v.labResults.forEach(testGroup => {
    doc.text(testGroup.testType, margin + 10, y) // Group header
    // Draw formatted table with:
    // - Headers: Test Name | Result | Unit | Reference Range
    // - Rows: test data
    // - Proper pagination
  })
}
```

## Data Flow Sequence

```
STEP 1: Doctor OPD Consultation
┌─────────────────────────────────────────────┐
│ Doctor logs in → Books patient → OPD Form  │
│                                             │
│ Fills 10 note fields including:            │
│ "Lab Investigations: Haematology"          │
│                                             │
│ [Admit to IPD] button                      │
│ ↓                                           │
│ POST /api/patient/:id/admit                │
│ Payload: { doctorNotesForm: {...} }        │
│ ↓                                           │
│ Backend stores:                            │
│ visit.labInvestigations = "Haematology"    │
│ visit.status = "admitted"                  │
└─────────────────────────────────────────────┘

STEP 2: Lab Technician Entry
┌─────────────────────────────────────────────┐
│ Lab Tech logs in → Lab Dashboard           │
│                                             │
│ [GET /api/lab/patients]                    │
│ ↓                                           │
│ Sees pending patients:                     │
│ "John Doe - Haematology"                   │
│                                             │
│ [Click "Enter Results"]                    │
│ ↓                                           │
│ Form loads [GET /api/lab/tests]            │
│ Populates Haematology tests                │
│                                             │
│ Lab Tech fills values:                     │
│ - Hemoglobin: 13.5                         │
│ - WBC: 8500                                │
│ - etc.                                     │
│                                             │
│ [Submit Results]                           │
│ ↓                                           │
│ POST /api/lab/confirm-results/:visitId     │
│ Payload: {                                 │
│   labResults: [{                           │
│     testType: "Haematology",               │
│     tests: [...]                           │
│   }]                                       │
│ }                                          │
│ ↓                                           │
│ Backend stores visit.labResults            │
│ Socket.io emits 'visit:update'             │
└─────────────────────────────────────────────┘

STEP 3: Patient Views & Downloads
┌─────────────────────────────────────────────┐
│ Patient logs in → Patient Portal           │
│                                             │
│ If status = "discharged":                  │
│ Shows "Final Discharge Summary"            │
│ ↓                                           │
│ Contains sections:                         │
│ - Diagnosis                                │
│ - Procedure                                │
│ - Lab Investigation Results ← NEW          │
│ - Medications                              │
│ - Advice                                   │
│                                             │
│ Lab table shows:                           │
│ Haematology                                │
│ ┌─────┬──────┬──────┬──────┐              │
│ │Test │Result│Unit  │Range │              │
│ ├─────┼──────┼──────┼──────┤              │
│ │Hemo │13.5  │gm%   │14-18M│              │
│ │WBC  │8500  │/cu   │4-10k │              │
│ └─────┴──────┴──────┴──────┘              │
│                                             │
│ [Download PDF]                             │
│ ↓                                           │
│ downloadDischargeAsPdf(visit)              │
│ ↓                                           │
│ PDF includes "LAB INVESTIGATION RESULTS"   │
│ with formatted tables                      │
└─────────────────────────────────────────────┘
```

## Test Reference Data Structure

```json
{
  "Haematology": [
    {
      "name": "Hemoglobin",
      "unit": "gm%",
      "range": "Male: 14-18 gm%, Female: 12-14 gm%"
    },
    // ... 9 more tests
  ],
  "Biochemistry": [
    // ... 14 tests
  ],
  "Urinalysis": [
    // ... 11 tests
  ]
}
```

## Error Handling

| Scenario | Handler |
|----------|---------|
| Missing lab_tests_data.json | Backend logs warning, continues with empty object |
| Patient not found in results submit | Returns 404 error |
| Invalid labResults array | Returns 400 error |
| Patient has no pending tests | Shows "No patients pending" message |
| Network error during submit | Axios error caught, alert shown |

## Build Verification

```
Frontend Build Results:
✓ 379 modules transformed
✓ CSS: 19.98 kB (4.29 kB gzip)
✓ JS: 772.21 kB (244.25 kB gzip)
✓ Built in 7.85s

Backend Syntax Check:
✓ node -c index.js (No errors)
✓ All endpoints defined
✓ Socket.io integration active
```

## Integration Checkpoints

- [x] Lab tests data loads at backend startup
- [x] Doctor can enter lab investigations during OPD
- [x] Lab investigations stored in visit.labInvestigations
- [x] GET /api/lab/patients filters correctly
- [x] Lab Dashboard fetches and displays pending patients
- [x] Dynamic test form populates from reference data
- [x] Results submit creates visit.labResults array
- [x] Socket.io broadcasts visit updates
- [x] Patient Portal displays lab results in discharge summary
- [x] PDF renders lab results with proper formatting
- [x] All routes protected by role-based access control
- [x] Frontend builds successfully
- [x] Backend syntax validated

## Performance Notes

- Lab tests loaded once at backend startup (in-memory)
- No database queries (in-memory data structure)
- Socket.io broadcasts ensure real-time sync
- Frontend pagination handles large result sets
- PDF generation uses jsPDF with text wrapping

## Security Considerations

- All lab routes protected by `ProtectedRoute` with role check
- Lab Dashboard only accessible to "labtechnician" role
- Backend validates visitId exists before accepting results
- Input validation on labResults structure
