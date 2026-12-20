import { Navigate } from 'react-router-dom';
import { api } from '../api.js';
import { useApi } from '../hooks/useApi.js';
import { EmptyState, ErrorPanel } from '../components/ui.jsx';
import { PageLoader } from '../components/Loader.jsx';

// Until the shows list page exists, open the live show (or the first one).
export default function Home() {
  const { data, error, loading, slow, refetch } = useApi(() => api.listShows(), []);
  if (loading) return <PageLoader label="Loading shows" slow={slow} />;
  if (error) return <ErrorPanel error={error} onRetry={refetch} />;
  if (!data.length)
    return <EmptyState title="No shows yet." hint="Run npm run seed to load the demo show." />;
  const target = data.find((s) => s.status === 'live') || data[0];
  return <Navigate to={`/shows/${target._id}`} replace />;
}
