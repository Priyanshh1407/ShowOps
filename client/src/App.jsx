import { Route, Routes } from 'react-router-dom';
import Shell from './components/Shell.jsx';
import Home from './pages/Home.jsx';
import Dashboard from './pages/Dashboard.jsx';
import IncidentPage from './pages/Incident.jsx';
import { EmptyState } from './components/ui.jsx';

const SHOW_LINKS = [{ label: 'Dashboard', to: (id) => `/shows/${id}`, end: true }];

export default function App() {
  return (
    <Routes>
      <Route path="/shows/:id" element={<Shell links={SHOW_LINKS} />}>
        <Route index element={<Dashboard />} />
      </Route>
      <Route element={<Shell />}>
        <Route path="/" element={<Home />} />
        <Route path="/incidents/:id" element={<IncidentPage />} />
        <Route
          path="*"
          element={
            <EmptyState
              title="Page not found."
              hint="Check the address, or go back to the dashboard."
            />
          }
        />
      </Route>
    </Routes>
  );
}
