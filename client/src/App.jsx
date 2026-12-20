import { Route, Routes } from 'react-router-dom';
import Shell from './components/Shell.jsx';
import Shows from './pages/Shows.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Cues from './pages/Cues.jsx';
import Rig from './pages/Rig.jsx';
import Stage from './pages/Stage.jsx';
import Guide from './pages/Guide.jsx';
import Report from './pages/Report.jsx';
import IncidentPage from './pages/Incident.jsx';
import { EmptyState } from './components/ui.jsx';

const SHOW_LINKS = [
  { label: 'Dashboard', to: (id) => `/shows/${id}`, end: true },
  { label: 'Stage', to: (id) => `/shows/${id}/stage` },
  { label: 'Rig', to: (id) => `/shows/${id}/rig` },
  { label: 'Cues', to: (id) => `/shows/${id}/cues` },
  { label: 'Report', to: (id) => `/shows/${id}/report` },
];

export default function App() {
  return (
    <Routes>
      <Route path="/shows/:id" element={<Shell links={SHOW_LINKS} />}>
        <Route index element={<Dashboard />} />
        <Route path="stage" element={<Stage />} />
        <Route path="report" element={<Report />} />
        <Route path="rig" element={<Rig />} />
        <Route path="cues" element={<Cues />} />
      </Route>
      <Route element={<Shell />}>
        <Route path="/" element={<Shows />} />
        <Route path="/shows" element={<Shows />} />
        <Route path="/guide" element={<Guide />} />
        <Route path="/incidents/:id" element={<IncidentPage />} />
        <Route
          path="*"
          element={
            <EmptyState title="Page not found." hint="Check the address, or open the shows list." />
          }
        />
      </Route>
    </Routes>
  );
}
