import { create } from 'zustand';

export const useStore = create((set) => ({
  // Services state
  services: [],
  setServices: (services) => set({ services }),
  
  // Selected service
  selectedServiceId: null,
  setSelectedServiceId: (id) => set({ selectedServiceId: id }),
  
  // UI state
  sidebarOpen: true,
  setSidebarOpen: (open) => set({ sidebarOpen: open }),
  
  // Logs for each service
  serviceLogs: {},
  addLog: (serviceId, log) => set((state) => ({
    serviceLogs: {
      ...state.serviceLogs,
      [serviceId]: [...(state.serviceLogs[serviceId] || []), log]
    }
  })),
  clearLogs: (serviceId) => set((state) => ({
    serviceLogs: {
      ...state.serviceLogs,
      [serviceId]: []
    }
  }))
}));

