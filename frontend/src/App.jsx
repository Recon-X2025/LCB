import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { useState, useEffect } from 'react';
import Layout from './components/Layout';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import ServiceDetail from './pages/ServiceDetail';
import Functions from './pages/Functions';
import Storage from './pages/Storage';
import Cluster from './pages/Cluster';
import EdgeDashboard from './pages/EdgeDashboard';
import ModelAudit from './pages/ModelAudit';
import Plugins from './pages/Plugins';
import Users from './pages/Users';
import Compute from './pages/Compute';
import Monitoring from './pages/Monitoring';
import Secrets from './pages/Secrets';
import Containers from './pages/Containers';
import Packages from './pages/Packages';
import Billing from './pages/Billing';
import Automations from './pages/Automations';
import Sync from './pages/Sync';
import Compliance from './pages/Compliance';
import Alerts from './pages/Alerts';
import AuditLog from './pages/AuditLog';
import RegionMigration from './pages/RegionMigration';
import Federation from './pages/Federation';
import ServiceMesh from './pages/ServiceMesh';
import SearchConsole from './pages/SearchConsole';
import AnalyticsDashboard from './pages/AnalyticsDashboard';
import PolicyEditor from './pages/PolicyEditor';
import Notebook from './pages/Notebook';
import Tenants from './pages/Tenants';

function PrivateRoute({ children }) {
  const [isAuthenticated, setIsAuthenticated] = useState(null);

  useEffect(() => {
    // Check authentication status
    fetch('/api/auth/me', { 
      credentials: 'include',
      headers: {
        'Accept': 'application/json'
      }
    })
      .then(res => {
        if (res.ok) {
          return res.json().then(data => {
            setIsAuthenticated(true);
            // Store user in localStorage for quick access
            if (data.user) {
              localStorage.setItem('user', JSON.stringify(data.user));
            }
          });
        } else {
          setIsAuthenticated(false);
          localStorage.removeItem('user');
        }
      })
      .catch(() => {
        setIsAuthenticated(false);
        localStorage.removeItem('user');
      });
  }, []);

  if (isAuthenticated === null) {
    return (
      <div className="flex items-center justify-center h-screen">
        <div className="text-gray-500">Loading...</div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  return children;
}

function App() {
  return (
    <BrowserRouter
      future={{
        v7_startTransition: true,
        v7_relativeSplatPath: true
      }}
    >
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route
          path="/*"
          element={
            <PrivateRoute>
              <Layout>
                <Routes>
                  <Route path="/" element={<Navigate to="/dashboard" replace />} />
                  <Route path="/dashboard" element={<Dashboard />} />
                  <Route path="/services/:serviceId" element={<ServiceDetail />} />
                  <Route path="/functions" element={<Functions />} />
                  <Route path="/storage" element={<Storage />} />
                  <Route path="/cluster" element={<Cluster />} />
                  <Route path="/edge/dashboard" element={<EdgeDashboard />} />
                  <Route path="/models/audit" element={<ModelAudit />} />
                  <Route path="/plugins" element={<Plugins />} />
                  <Route path="/users" element={<Users />} />
                  <Route path="/compute" element={<Compute />} />
                  <Route path="/monitoring" element={<Monitoring />} />
                  <Route path="/secrets" element={<Secrets />} />
                  <Route path="/containers" element={<Containers />} />
                  <Route path="/packages" element={<Packages />} />
                  <Route path="/billing" element={<Billing />} />
                  <Route path="/automations" element={<Automations />} />
                  <Route path="/sync" element={<Sync />} />
                  <Route path="/compliance" element={<Compliance />} />
                  <Route path="/alerts" element={<Alerts />} />
                  <Route path="/audit-log" element={<AuditLog />} />
                  <Route path="/settings/regions" element={<RegionMigration />} />
                  <Route path="/cluster/federation" element={<Federation />} />
                  <Route path="/mesh" element={<ServiceMesh />} />
                  <Route path="/search" element={<SearchConsole />} />
                  <Route path="/analytics" element={<AnalyticsDashboard />} />
                  <Route path="/policy" element={<PolicyEditor />} />
                  <Route path="/notebook" element={<Notebook />} />
                  <Route path="/tenants" element={<Tenants />} />
                </Routes>
              </Layout>
            </PrivateRoute>
          }
        />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
