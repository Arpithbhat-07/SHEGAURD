import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { PreferencesProvider } from './hooks/usePreferences';
import { AuthProvider } from './hooks/useAuth';
import ProtectedRoute from './components/ProtectedRoute';
import Landing from './pages/Landing';
import Login from './pages/Login';
import Register from './pages/Register';
import Pairing from './pages/Pairing';
import WomanDashboard from './pages/WomanDashboard';
import CaretakerDashboard from './pages/CaretakerDashboard';
import EmergencyContacts from './pages/EmergencyContacts';
import SafeJourney from './pages/SafeJourney';
import NearbyServices from './pages/NearbyServices';
import IncidentReports from './pages/IncidentReports';
import Settings from './pages/Settings';

export default function App() {
  return (
    <PreferencesProvider>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/" element={<Landing />} />
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />

            <Route
              path="/pair"
              element={
                <ProtectedRoute allowedRoles={['woman', 'caretaker']}>
                  <Pairing />
                </ProtectedRoute>
              }
            />

            <Route
              path="/settings"
              element={
                <ProtectedRoute allowedRoles={['woman', 'caretaker']}>
                  <Settings />
                </ProtectedRoute>
              }
            />

            <Route
              path="/woman/dashboard"
              element={
                <ProtectedRoute allowedRoles={['woman']}>
                  <WomanDashboard />
                </ProtectedRoute>
              }
            />

            <Route
              path="/caretaker/dashboard"
              element={
                <ProtectedRoute allowedRoles={['caretaker']}>
                  <CaretakerDashboard />
                </ProtectedRoute>
              }
            />

            <Route
              path="/contacts"
              element={
                <ProtectedRoute allowedRoles={['woman']}>
                  <EmergencyContacts />
                </ProtectedRoute>
              }
            />

            <Route
              path="/journey"
              element={
                <ProtectedRoute allowedRoles={['woman']}>
                  <SafeJourney />
                </ProtectedRoute>
              }
            />

            <Route
              path="/nearby"
              element={
                <ProtectedRoute allowedRoles={['woman', 'caretaker']}>
                  <NearbyServices />
                </ProtectedRoute>
              }
            />

            <Route
              path="/reports"
              element={
                <ProtectedRoute allowedRoles={['woman', 'caretaker']}>
                  <IncidentReports />
                </ProtectedRoute>
              }
            />

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </PreferencesProvider>
  );
}
