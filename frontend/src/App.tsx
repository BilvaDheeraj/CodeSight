import { MotionConfig } from "framer-motion";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import Layout from "./components/Layout";
import { ThemeProvider } from "./context/ThemeContext";
import AnalyticsPage from "./pages/AnalyticsPage";
import ComparePage from "./pages/ComparePage";
import LandingPage from "./pages/LandingPage";
import MemoryStudioPage from "./pages/MemoryStudioPage";
import OverviewPage from "./pages/OverviewPage";
import RepositoriesPage from "./pages/RepositoriesPage";
import RepositoryDetailPage from "./pages/RepositoryDetailPage";
import ReviewDetailPage from "./pages/ReviewDetailPage";
import ReviewsPage from "./pages/ReviewsPage";
import SettingsPage from "./pages/SettingsPage";

function WorkspaceRoutes() {
  return (
    <Layout>
      <Routes>
        <Route path="/overview" element={<OverviewPage />} />
        <Route path="/dashboard" element={<Navigate to="/overview" replace />} />
        <Route path="/repositories" element={<RepositoriesPage />} />
        <Route path="/repositories/:repoId" element={<RepositoryDetailPage />} />
        <Route path="/reviews" element={<ReviewsPage />} />
        <Route path="/reviews/:reviewId" element={<ReviewDetailPage />} />
        <Route
          path="/reviews/compare/:statelessId/:hindsightId"
          element={<ComparePage />}
        />
        <Route path="/memory" element={<MemoryStudioPage />} />
        <Route path="/analytics" element={<AnalyticsPage />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Layout>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <MotionConfig reducedMotion="user">
        <BrowserRouter>
          <Routes>
            <Route path="/" element={<LandingPage />} />
            <Route path="/*" element={<WorkspaceRoutes />} />
          </Routes>
        </BrowserRouter>
      </MotionConfig>
    </ThemeProvider>
  );
}
