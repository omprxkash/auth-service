import { Route, Routes } from "react-router-dom";
import { Layout } from "./components/Layout.js";
import { HomePage } from "./pages/HomePage.js";
import { NotesPage } from "./pages/NotesPage.js";
import { CallbackPage } from "./pages/CallbackPage.js";

export function App() {
  return (
    <Layout>
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/notes" element={<NotesPage />} />
        <Route path="/callback" element={<CallbackPage />} />
      </Routes>
    </Layout>
  );
}
