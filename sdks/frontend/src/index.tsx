/**
 * Local Cloud in a Box - Frontend Widget SDK
 */

import React from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';

export interface WidgetConfig {
  apiBase?: string;
  tenant?: string;
}

const API_BASE = typeof window !== 'undefined' && (window as any).electronAPI
  ? 'http://localhost:3001/api'
  : '/api';

/**
 * API Client for widgets
 */
class WidgetAPIClient {
  constructor(private config: WidgetConfig = {}) {}

  private getApiBase(): string {
    return this.config.apiBase || API_BASE;
  }

  async request(endpoint: string, options: RequestInit = {}): Promise<any> {
    const response = await fetch(`${this.getApiBase()}${endpoint}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...options.headers,
      },
      credentials: 'include',
    });

    if (!response.ok) {
      throw new Error(`API request failed: ${response.statusText}`);
    }

    return response.json();
  }

  // Storage operations
  async storageGet(key: string): Promise<any> {
    const data = await this.request(`/kv-store/${key}`);
    return data.value;
  }

  async storageSet(key: string, value: any): Promise<void> {
    await this.request(`/kv-store/${key}`, {
      method: 'POST',
      body: JSON.stringify({ value }),
    });
  }

  async storageDelete(key: string): Promise<void> {
    await this.request(`/kv-store/${key}`, {
      method: 'DELETE',
    });
  }

  async storageList(prefix: string = ''): Promise<string[]> {
    const params = prefix ? `?prefix=${encodeURIComponent(prefix)}` : '';
    const data = await this.request(`/kv-store${params}`);
    return data.keys || [];
  }

  // Queue operations
  async queueEnqueue(queueName: string, message: any, priority: number = 0): Promise<any> {
    return this.request(`/queue/${queueName}/enqueue`, {
      method: 'POST',
      body: JSON.stringify({ message, priority }),
    });
  }

  async queueDequeue(queueName: string): Promise<any> {
    const data = await this.request(`/queue/${queueName}/dequeue`, {
      method: 'POST',
    });
    return data.message;
  }

  async queueSize(queueName: string): Promise<number> {
    const data = await this.request(`/queue/${queueName}/size`);
    return data.size || 0;
  }

  // Event bus operations
  async eventPublish(topic: string, event: string, data: any = {}): Promise<any> {
    return this.request(`/event-bus/${topic}/publish`, {
      method: 'POST',
      body: JSON.stringify({ event, data }),
    });
  }

  async eventSubscribe(topic: string, since?: string): Promise<any[]> {
    const params = since ? `?since=${encodeURIComponent(since)}` : '';
    const data = await this.request(`/event-bus/${topic}/subscribe${params}`);
    return data.events || [];
  }

  // Function invocation
  async functionInvoke(functionName: string, params: any = {}): Promise<any> {
    const data = await this.request(`/function-runner/${functionName}/execute`, {
      method: 'POST',
      body: JSON.stringify({ params }),
    });
    return data.result;
  }
}

/**
 * React Hook for Storage
 */
export function useStorage(key: string, config: WidgetConfig = {}) {
  const apiClient = new WidgetAPIClient(config);

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['storage', key],
    queryFn: () => apiClient.storageGet(key),
  });

  const setMutation = useMutation({
    mutationFn: (value: any) => apiClient.storageSet(key, value),
    onSuccess: () => refetch(),
  });

  const deleteMutation = useMutation({
    mutationFn: () => apiClient.storageDelete(key),
    onSuccess: () => refetch(),
  });

  return {
    value: data,
    isLoading,
    error,
    set: setMutation.mutate,
    delete: deleteMutation.mutate,
    refetch,
  };
}

/**
 * React Hook for Queue
 */
export function useQueue(queueName: string, config: WidgetConfig = {}) {
  const apiClient = new WidgetAPIClient(config);

  const { data: size, refetch: refetchSize } = useQuery({
    queryKey: ['queue', queueName, 'size'],
    queryFn: () => apiClient.queueSize(queueName),
    refetchInterval: 5000,
  });

  const enqueueMutation = useMutation({
    mutationFn: (message: any) => apiClient.queueEnqueue(queueName, message),
    onSuccess: () => refetchSize(),
  });

  const dequeueMutation = useMutation({
    mutationFn: () => apiClient.queueDequeue(queueName),
    onSuccess: () => refetchSize(),
  });

  return {
    size: size || 0,
    enqueue: enqueueMutation.mutate,
    dequeue: dequeueMutation.mutate,
    refetch: refetchSize,
  };
}

/**
 * React Hook for Event Bus
 */
export function useEventBus(topic: string, config: WidgetConfig = {}) {
  const apiClient = new WidgetAPIClient(config);

  const { data: events, refetch } = useQuery({
    queryKey: ['event-bus', topic],
    queryFn: () => apiClient.eventSubscribe(topic),
    refetchInterval: 5000,
  });

  const publishMutation = useMutation({
    mutationFn: ({ event, data }: { event: string; data?: any }) =>
      apiClient.eventPublish(topic, event, data),
    onSuccess: () => refetch(),
  });

  return {
    events: events || [],
    publish: publishMutation.mutate,
    refetch,
  };
}

/**
 * React Hook for Function Invocation
 */
export function useFunction(functionName: string, config: WidgetConfig = {}) {
  const apiClient = new WidgetAPIClient(config);

  const invokeMutation = useMutation({
    mutationFn: (params: any) => apiClient.functionInvoke(functionName, params),
  });

  return {
    invoke: invokeMutation.mutate,
    result: invokeMutation.data,
    isLoading: invokeMutation.isPending,
    error: invokeMutation.error,
  };
}

/**
 * Base Widget Component
 */
export interface WidgetProps {
  config?: WidgetConfig;
  [key: string]: any;
}

export function createWidget<P extends WidgetProps>(
  Component: React.ComponentType<P>
): React.ComponentType<P> {
  return Component;
}

/**
 * Widget API Client instance
 */
export function createAPIClient(config: WidgetConfig = {}): WidgetAPIClient {
  return new WidgetAPIClient(config);
}

export { WidgetAPIClient };

