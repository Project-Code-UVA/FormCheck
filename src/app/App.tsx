import { Navigate, Route, Routes } from "react-router";
import { AppLayout } from "./AppLayout";
import { HomePage } from "./pages/HomePage";
import { SquatAnalysisPage } from "./pages/SquatAnalysisPage";

export function App() {
  return (
    <Routes>
      <Route element={<AppLayout />}>
        <Route path="/" element={<HomePage />} />
        <Route path="/analysis/squat" element={<SquatAnalysisPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
