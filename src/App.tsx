import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AuthProvider } from "./lib/auth";
import { ProtectedRoute } from "./components/ProtectedRoute";
import { AppLayout } from "./components/AppLayout";
import { useTheme } from "./lib/theme";
import Login from "./pages/Login";
import ControleGeral from "./pages/ControleGeral";
import RitmoOperacional from "./pages/RitmoOperacional";
import Admin from "./pages/Admin";
import Resumo from "./pages/Resumo";
import Telemetria from "./pages/Telemetria";

export default function App() {
  useTheme(); // aplica o tema salvo em qualquer rota, inclusive /login
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route
            path="/dashboard"
            element={
              <ProtectedRoute>
                <AppLayout fullBleed>
                  <ControleGeral />
                </AppLayout>
              </ProtectedRoute>
            }
          />
          <Route
            path="/ritmo"
            element={
              <ProtectedRoute>
                <AppLayout fullBleed>
                  <RitmoOperacional />
                </AppLayout>
              </ProtectedRoute>
            }
          />
          <Route
            path="/resumo"
            element={
              <ProtectedRoute>
                <AppLayout fullBleed>
                  <Resumo />
                </AppLayout>
              </ProtectedRoute>
            }
          />
          <Route
            path="/telemetria"
            element={
              <ProtectedRoute>
                <AppLayout>
                  <Telemetria />
                </AppLayout>
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin"
            element={
              <ProtectedRoute adminOnly>
                <AppLayout>
                  <Admin />
                </AppLayout>
              </ProtectedRoute>
            }
          />
          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}
