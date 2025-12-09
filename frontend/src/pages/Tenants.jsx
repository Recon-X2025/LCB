/**
 * Tenants Page
 * Phase 61: Multi-Tenancy Enhancement
 */

import { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import './Tenants.css';

export default function Tenants() {
  const [selectedTenant, setSelectedTenant] = useState(null);
  const queryClient = useQueryClient();

  const { data: tenants, isLoading } = useQuery({
    queryKey: ['tenants'],
    queryFn: async () => {
      const response = await fetch('/api/tenants', {
        credentials: 'include'
      });
      const data = await response.json();
      return data.tenants || [];
    }
  });

  const { data: statistics } = useQuery({
    queryKey: ['tenant-statistics', selectedTenant],
    queryFn: async () => {
      if (!selectedTenant) return null;
      const response = await fetch(`/api/tenants/${selectedTenant}/statistics`, {
        credentials: 'include'
      });
      const data = await response.json();
      return data;
    },
    enabled: !!selectedTenant
  });

  if (isLoading) {
    return <div className="tenants-container">Loading...</div>;
  }

  return (
    <div className="tenants-container">
      <div className="tenants-header">
        <h2>📊 Tenants</h2>
        <button className="btn-primary">Create Tenant</button>
      </div>

      <div className="tenants-content">
        <div className="tenants-list">
          <h3>All Tenants ({tenants?.length || 0})</h3>
          {tenants?.map(tenant => (
            <div
              key={tenant.id}
              className={`tenant-card ${selectedTenant === tenant.id ? 'selected' : ''}`}
              onClick={() => setSelectedTenant(tenant.id)}
            >
              <div className="tenant-name">{tenant.name}</div>
              <div className="tenant-meta">
                <span className="badge">{tenant.billingPlan}</span>
                <span className="badge">{tenant.isolationLevel}</span>
              </div>
            </div>
          ))}
        </div>

        {selectedTenant && statistics && (
          <div className="tenant-details">
            <h3>Tenant Details</h3>
            <div className="statistics">
              <div className="stat-card">
                <div className="stat-label">Storage</div>
                <div className="stat-value">
                  {statistics.usage?.storage?.used || 0} / {statistics.usage?.storage?.limit || 0}
                </div>
                <div className="stat-percentage">{statistics.usage?.storage?.percentage || 0}%</div>
              </div>
              <div className="stat-card">
                <div className="stat-label">Compute</div>
                <div className="stat-value">
                  {statistics.usage?.compute?.used || 0} / {statistics.usage?.compute?.limit || 0}
                </div>
                <div className="stat-percentage">{statistics.usage?.compute?.percentage || 0}%</div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

