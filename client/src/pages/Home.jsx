import { Navigate } from 'react-router-dom';
import { api } from '../api.js';
import { useApi } from '../hooks/useApi.js';
import { ErrorPanel } from '../components/ui.jsx';
import { PageLoader } from '../components/Loader.jsx';
import Shows from './Shows.jsx';

// Exactly one live show: go straight to its dashboard. Otherwise show the list.
export default function Home() {
  const { data, error, loading, slow, refetch } = useApi(() => api.listShows(), []);
  if (loading) return <PageLoader label="Loading shows" slow={slow} />;
  if (error) return <ErrorPanel error={error} onRetry={refetch} />;
  const live = data.filter((s) => s.status === 'live');
  if (live.length === 1) return <Navigate to={`/shows/${live[0]._id}`} replace />;
  return <Shows />;
}
