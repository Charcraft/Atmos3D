import React from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider, useAuth } from './context/AuthContext'
import { Layout } from './components/Layout'
import { LoginPage } from './pages/LoginPage'
import { DashboardPage } from './pages/DashboardPage'
import { PollutionMapPage } from './pages/PollutionMapPage'
import { Terrain3DPage } from './pages/Terrain3DPage'
import { StationsPage } from './pages/StationsPage'
import { MeasurementsPage } from './pages/MeasurementsPage'
import { MeteorologyPage } from './pages/MeteorologyPage'
import { GeographyPage } from './pages/GeographyPage'
import { TemporalPage } from './pages/TemporalPage'
import { ReportsPage } from './pages/ReportsPage'
import { AdminPage } from './pages/AdminPage'

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth()
  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F6F8FA] text-sm text-slate-600">
        Iniciando Atmos3D...
      </div>
    )
  }
  if (!user) return <Navigate to="/login" replace />
  return <Layout>{children}</Layout>
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/" element={<ProtectedRoute><DashboardPage /></ProtectedRoute>} />
          <Route path="/mapa" element={<ProtectedRoute><PollutionMapPage /></ProtectedRoute>} />
          <Route path="/terreno-3d" element={<ProtectedRoute><Terrain3DPage /></ProtectedRoute>} />
          <Route path="/estaciones" element={<ProtectedRoute><StationsPage /></ProtectedRoute>} />
          <Route path="/mediciones" element={<ProtectedRoute><MeasurementsPage /></ProtectedRoute>} />
          <Route path="/meteorologia" element={<ProtectedRoute><MeteorologyPage /></ProtectedRoute>} />
          <Route path="/geografia" element={<ProtectedRoute><GeographyPage /></ProtectedRoute>} />
          <Route path="/comparacion" element={<ProtectedRoute><TemporalPage /></ProtectedRoute>} />
          <Route path="/reportes" element={<ProtectedRoute><ReportsPage /></ProtectedRoute>} />
          <Route path="/admin" element={<ProtectedRoute><AdminPage /></ProtectedRoute>} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  )
}
