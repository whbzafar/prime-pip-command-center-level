// PrimePipFX Autonomous System Health Sentinel (Section 23)
// Real-time automated subsystem diagnostics, incident recording, and self-healing verification

export interface HealthMetric {
  subsystem: string;
  category: 'API' | 'DATABASE' | 'AUTH' | 'STORAGE' | 'PERFORMANCE' | 'WORKERS' | 'SECURITY' | 'INTEGRATION';
  status: 'HEALTHY' | 'DEGRADED' | 'RECOVERED' | 'CRITICAL';
  latencyMs: number;
  uptimePercent: number;
  details: string;
  lastChecked: number;
}

export interface HealthIncident {
  id: string;
  timestamp: number;
  subsystem: string;
  detectedIssue: string;
  diagnostic: string;
  recoveryAction: string;
  verificationOutcome: 'RECOVERY_VERIFIED' | 'MANUAL_INTERVENTION_REQUIRED';
  downtimeMs: number;
}

export class SelfHealthMonitor {
  private metrics: HealthMetric[] = [];
  private incidents: HealthIncident[] = [];

  constructor() {
    this.runInitialDiagnostics();
  }

  public runInitialDiagnostics(): HealthMetric[] {
    // No probes have contributed observations yet.
    return this.metrics;
  }

  public getSystemHealthSummary(): {
    status: 'UNKNOWN' | 'OPTIMAL' | 'DEGRADED' | 'CRITICAL';
    healthyCount: number;
    totalCount: number;
    overallUptime: number|null;
    metrics: HealthMetric[];
    recentIncidents: HealthIncident[];
  } {
    const healthyCount = this.metrics.filter((m) => m.status === 'HEALTHY' || m.status === 'RECOVERED').length;
    const avgUptime = this.metrics.reduce((acc, m) => acc + m.uptimePercent, 0) / (this.metrics.length || 1);

    return {
      status: !this.metrics.length ? 'UNKNOWN' : this.metrics.some(m=>m.status==='CRITICAL')?'CRITICAL': healthyCount === this.metrics.length ? 'OPTIMAL' : 'DEGRADED',
      healthyCount,
      totalCount: this.metrics.length,
      overallUptime: this.metrics.length?Number(avgUptime.toFixed(2)):null,
      metrics: this.metrics,
      recentIncidents: this.incidents,
    };
  }

  public recordIncident(incident: Omit<HealthIncident, 'id' | 'timestamp'>): HealthIncident {
    const item: HealthIncident = {
      id: `inc-${Date.now()}`,
      timestamp: Date.now(),
      ...incident,
    };
    this.incidents.unshift(item);
    return item;
  }
}
