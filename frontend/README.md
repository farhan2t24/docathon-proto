# Hospital Flow - Frontend

React + Vite-based frontend for the Hospital Flow prototype application.

## ⚠️ Prototype-Only Login System

**IMPORTANT:** This application includes a **prototype-only, non-secure authentication system** for development and demonstration purposes only.

### Prototype Login Features
- **No server-side validation**: Credentials are not validated against a backend
- **No password encryption**: Passwords are stored in plain text in localStorage
- **No registration**: Users can sign in as any role without registration
- **Local-only**: User data stored in localStorage under key `prototype_user`
- **Role-based routing**: Routes to different dashboards based on selected role

### ⚠️ Security Warning
This authentication system is **NOT suitable for production** and should be replaced with a proper authentication system (OAuth, JWT, etc.) before any real user data is processed.

### Supported Roles
- **Patient** → `/patient/dashboard`
- **Doctor** → `/doctor/dashboard`
- **Nurse** → `/nurse/dashboard`
- **Lab Technician** → `/lab/dashboard`

### Login Flow
1. User visits `/` (automatic redirect if not logged in)
2. Select a role from dropdown
3. Enter any email and password (no validation)
4. Optionally enter a display name
5. Click "Continue"
6. Redirected to role-specific dashboard
7. User data persisted in localStorage

### Logout
- Click the "Logout" button in the dashboard header
- Clears localStorage and redirects to login page

## Project Structure

```
frontend/
├── src/
│   ├── auth/
│   │   └── AuthContext.jsx          # Prototype auth provider
│   ├── pages/
│   │   └── LoginPage.jsx            # Login/landing page
│   ├── components/
│   │   ├── ProtectedRoute.jsx       # Route guard component
│   │   ├── PatientAdmission.jsx
│   │   ├── DoctorDashboard.jsx
│   │   ├── NurseDashboard.jsx
│   │   ├── PatientPortal.jsx
│   │   └── ...
│   ├── App.jsx                      # Main app with routing
│   └── main.jsx                     # App entry with AuthProvider
└── public/
    └── auth-hero.jpg                # Login page hero image
```

## Development

### Install Dependencies
```bash
npm install
```

### Start Dev Server
```bash
npm run dev
```

Server will start at `http://localhost:5173`

### Build for Production
```bash
npm run build
```

### Lint
```bash
npm run lint
```

## Features (Unchanged from Original)

- OPD patient admission flow
- Doctor dashboard with appointment management
- Nurse dashboard for patient coordination
- Patient portal for self-service access
- Real-time updates via WebSocket (socket.io)
- ML-based discharge prediction
- PDF export for discharge summaries

## Testing the Prototype Login

See `TESTING_CHECKLIST.js` for complete acceptance criteria and test cases.

Quick test:
1. Navigate to `http://localhost:5173/`
2. Select "Patient" from role dropdown
3. Enter any email (e.g., `test@example.com`)
4. Enter any password
5. Click "Continue"
6. You should see the Patient Dashboard

## Notes for Developers

- AuthContext is located in `src/auth/AuthContext.jsx`
- Protected routes use `ProtectedRoute` component with `requiredRole` prop
- localStorage key: `prototype_user` contains `{ email, role, name }`
- All existing components remain unchanged
- No API or socket changes were made

## Future Work: Real Authentication

Replace this prototype auth with a real authentication system:

1. Implement `/api/auth/login` endpoint in backend
2. Return JWT token from backend
3. Update `AuthContext` to call backend `/api/auth/login`
4. Store JWT in localStorage instead of user object
5. Add JWT validation to protected routes
6. Implement refresh token logic
7. Add logout endpoint to backend


