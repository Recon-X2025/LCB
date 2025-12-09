/**
 * Onboarding Wizard
 * Guides users through initial setup
 */

import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';
import { apiClient } from '../api/client';
import { toast } from 'react-toastify';

const STEPS = [
  { id: 'welcome', title: 'Welcome' },
  { id: 'admin', title: 'Admin Account' },
  { id: 'tenant', title: 'Tenant Setup' },
  { id: 'storage', title: 'Storage Engine' },
  { id: 'policy', title: 'Policy Profile' },
  { id: 'complete', title: 'Complete' }
];

export default function Onboarding() {
  const [currentStep, setCurrentStep] = useState(0);
  const [formData, setFormData] = useState({
    admin: {
      username: '',
      password: '',
      email: ''
    },
    tenant: {
      name: 'default',
      description: ''
    },
    storage: {
      engine: 'sqlite',
      config: {}
    },
    policy: {
      profile: 'default'
    }
  });

  const navigate = useNavigate();

  const createAdminMutation = useMutation({
    mutationFn: (data) => apiClient.createUser(data),
    onSuccess: () => {
      toast.success('Admin account created');
      setCurrentStep(currentStep + 1);
    },
    onError: (error) => {
      toast.error(`Failed to create admin: ${error.message}`);
    }
  });

  const createTenantMutation = useMutation({
    mutationFn: (data) => apiClient.createTenant(data),
    onSuccess: () => {
      toast.success('Tenant created');
      setCurrentStep(currentStep + 1);
    },
    onError: (error) => {
      toast.error(`Failed to create tenant: ${error.message}`);
    }
  });

  const configureStorageMutation = useMutation({
    mutationFn: (data) => apiClient.configureStorage(data),
    onSuccess: () => {
      toast.success('Storage configured');
      setCurrentStep(currentStep + 1);
    },
    onError: (error) => {
      toast.error(`Failed to configure storage: ${error.message}`);
    }
  });

  const setPolicyMutation = useMutation({
    mutationFn: (data) => apiClient.setComplianceProfile(data),
    onSuccess: () => {
      toast.success('Policy profile set');
      setCurrentStep(currentStep + 1);
    },
    onError: (error) => {
      toast.error(`Failed to set policy: ${error.message}`);
    }
  });

  const handleNext = () => {
    const step = STEPS[currentStep].id;

    switch (step) {
      case 'admin':
        createAdminMutation.mutate({
          ...formData.admin,
          role: 'admin',
          tenant: formData.tenant.name
        });
        break;
      case 'tenant':
        createTenantMutation.mutate(formData.tenant);
        break;
      case 'storage':
        configureStorageMutation.mutate(formData.storage);
        break;
      case 'policy':
        setPolicyMutation.mutate({ profile: formData.policy.profile });
        break;
      default:
        setCurrentStep(currentStep + 1);
    }
  };

  const handleComplete = () => {
    // Mark onboarding as complete
    localStorage.setItem('onboarding_complete', 'true');
    navigate('/dashboard');
  };

  const renderStep = () => {
    const step = STEPS[currentStep].id;

    switch (step) {
      case 'welcome':
        return <WelcomeStep />;
      case 'admin':
        return (
          <AdminStep
            data={formData.admin}
            onChange={(data) => setFormData({ ...formData, admin: { ...formData.admin, ...data } })}
          />
        );
      case 'tenant':
        return (
          <TenantStep
            data={formData.tenant}
            onChange={(data) => setFormData({ ...formData, tenant: { ...formData.tenant, ...data } })}
          />
        );
      case 'storage':
        return (
          <StorageStep
            data={formData.storage}
            onChange={(data) => setFormData({ ...formData, storage: { ...formData.storage, ...data } })}
          />
        );
      case 'policy':
        return (
          <PolicyStep
            data={formData.policy}
            onChange={(data) => setFormData({ ...formData, policy: { ...formData.policy, ...data } })}
          />
        );
      case 'complete':
        return <CompleteStep onComplete={handleComplete} />;
      default:
        return null;
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-lg shadow-xl w-full max-w-2xl">
        {/* Progress Bar */}
        <div className="border-b border-gray-200 p-6">
          <div className="flex items-center justify-between mb-4">
            {STEPS.map((step, index) => (
              <div key={step.id} className="flex items-center">
                <div
                  className={`w-8 h-8 rounded-full flex items-center justify-center ${
                    index <= currentStep
                      ? 'bg-blue-500 text-white'
                      : 'bg-gray-200 text-gray-600'
                  }`}
                >
                  {index + 1}
                </div>
                {index < STEPS.length - 1 && (
                  <div
                    className={`w-16 h-1 mx-2 ${
                      index < currentStep ? 'bg-blue-500' : 'bg-gray-200'
                    }`}
                  />
                )}
              </div>
            ))}
          </div>
          <h2 className="text-xl font-semibold text-gray-800">
            {STEPS[currentStep].title}
          </h2>
        </div>

        {/* Step Content */}
        <div className="p-6">
          {renderStep()}
        </div>

        {/* Navigation */}
        {step !== 'complete' && (
          <div className="border-t border-gray-200 p-6 flex justify-between">
            <button
              onClick={() => setCurrentStep(Math.max(0, currentStep - 1))}
              disabled={currentStep === 0}
              className="px-4 py-2 text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Previous
            </button>
            <button
              onClick={handleNext}
              disabled={
                createAdminMutation.isPending ||
                createTenantMutation.isPending ||
                configureStorageMutation.isPending ||
                setPolicyMutation.isPending
              }
              className="px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 disabled:opacity-50"
            >
              {currentStep === STEPS.length - 2 ? 'Complete' : 'Next'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

function WelcomeStep() {
  return (
    <div className="text-center">
      <h1 className="text-3xl font-bold text-gray-800 mb-4">
        Welcome to Local Cloud in a Box
      </h1>
      <p className="text-gray-600 mb-6">
        Let's get you started with a quick setup wizard. This will only take a few minutes.
      </p>
      <div className="bg-blue-50 rounded-lg p-4 text-left">
        <h3 className="font-semibold text-blue-800 mb-2">What we'll configure:</h3>
        <ul className="list-disc list-inside text-blue-700 space-y-1">
          <li>Admin account</li>
          <li>Tenant setup</li>
          <li>Storage engine</li>
          <li>Policy profile</li>
        </ul>
      </div>
    </div>
  );
}

function AdminStep({ data, onChange }) {
  return (
    <div className="space-y-4">
      <h3 className="text-lg font-semibold text-gray-800 mb-4">Create Admin Account</h3>
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">Username *</label>
        <input
          type="text"
          value={data.username}
          onChange={(e) => onChange({ username: e.target.value })}
          className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
          required
        />
      </div>
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">Password *</label>
        <input
          type="password"
          value={data.password}
          onChange={(e) => onChange({ password: e.target.value })}
          className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
          required
        />
      </div>
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">Email</label>
        <input
          type="email"
          value={data.email}
          onChange={(e) => onChange({ email: e.target.value })}
          className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
      </div>
    </div>
  );
}

function TenantStep({ data, onChange }) {
  return (
    <div className="space-y-4">
      <h3 className="text-lg font-semibold text-gray-800 mb-4">Tenant Setup</h3>
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">Tenant Name *</label>
        <input
          type="text"
          value={data.name}
          onChange={(e) => onChange({ name: e.target.value })}
          className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
          required
        />
      </div>
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
        <textarea
          value={data.description}
          onChange={(e) => onChange({ description: e.target.value })}
          className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
          rows={3}
        />
      </div>
    </div>
  );
}

function StorageStep({ data, onChange }) {
  return (
    <div className="space-y-4">
      <h3 className="text-lg font-semibold text-gray-800 mb-4">Storage Engine</h3>
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">Engine Type *</label>
        <select
          value={data.engine}
          onChange={(e) => onChange({ engine: e.target.value })}
          className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
        >
          <option value="sqlite">SQLite (Recommended)</option>
          <option value="local-kv">Local File-based KV</option>
        </select>
      </div>
      <div className="bg-gray-50 rounded-lg p-4">
        <p className="text-sm text-gray-600">
          SQLite provides better performance and reliability for production use.
        </p>
      </div>
    </div>
  );
}

function PolicyStep({ data, onChange }) {
  return (
    <div className="space-y-4">
      <h3 className="text-lg font-semibold text-gray-800 mb-4">Policy Profile</h3>
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">Profile *</label>
        <select
          value={data.profile}
          onChange={(e) => onChange({ profile: e.target.value })}
          className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
        >
          <option value="default">Default</option>
          <option value="gdpr-lite">GDPR Lite</option>
          <option value="hipaa-lite">HIPAA Lite</option>
        </select>
      </div>
      <div className="bg-gray-50 rounded-lg p-4">
        <p className="text-sm text-gray-600">
          You can change the policy profile later in the Compliance settings.
        </p>
      </div>
    </div>
  );
}

function CompleteStep({ onComplete }) {
  return (
    <div className="text-center">
      <div className="text-6xl mb-4">✓</div>
      <h3 className="text-2xl font-semibold text-gray-800 mb-4">Setup Complete!</h3>
      <p className="text-gray-600 mb-6">
        Your Local Cloud in a Box instance is ready to use.
      </p>
      <button
        onClick={onComplete}
        className="px-6 py-3 bg-blue-500 text-white rounded-lg hover:bg-blue-600"
      >
        Go to Dashboard
      </button>
    </div>
  );
}

