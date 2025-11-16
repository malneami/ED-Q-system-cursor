import { prisma } from '../prisma';

export interface MetricsQuery {
  startDate: Date;
  endDate: Date;
  zoneId?: string;
}

export interface TriageWaitTimeMetric {
  zoneName: string;
  averageMinutes: number;
  patientCount: number;
  goalMet: boolean; // < 10 minutes
}

export interface VisitDurationMetric {
  averageMinutes: number;
  patientCount: number;
  byCtasLevel: Array<{
    ctasLevel: number;
    averageMinutes: number;
    patientCount: number;
  }>;
}

export interface ThroughputMetric {
  patientsPerHour: number;
  patientsPerDay: number;
  totalPatients: number;
  registeredCount: number;
  completedCount: number;
}

export interface CtasDistribution {
  ctasLevel: number;
  count: number;
  percentage: number;
}

export interface DoorToDoctorMetric {
  averageMinutes: number;
  patientCount: number;
  ctas4_5_Count: number;
  ctas4_5_AverageMinutes: number;
  ctas4_5_GoalMet: boolean; // < 60 minutes for CTAS 4-5
}

export interface AncillaryUtilization {
  lab: {
    none: number;
    ordered: number;
    pending: number;
    completed: number;
    total: number;
  };
  radiology: {
    none: number;
    ordered: number;
    pending: number;
    completed: number;
    total: number;
  };
  nebulization: {
    none: number;
    ordered: number;
    pending: number;
    completed: number;
    total: number;
  };
}

export interface MetricsResponse {
  triageWaitTime: TriageWaitTimeMetric[];
  visitDuration: VisitDurationMetric;
  throughput: ThroughputMetric;
  ctasDistribution: CtasDistribution[];
  doorToDoctorTime: DoorToDoctorMetric;
  ancillaryUtilization: AncillaryUtilization;
  period: {
    startDate: string;
    endDate: string;
  };
}

/**
 * Calculate average triage wait time per zone
 * (Time from registration to first triage call)
 */
export async function calculateTriageWaitTime(query: MetricsQuery): Promise<TriageWaitTimeMetric[]> {
  const zones = await prisma.zone.findMany({
    select: { id: true, name: true }
  });

  // Find all zones that contain 'triage' in their name
  const triageZones = zones.filter(z => z.name.toLowerCase().includes('triage'));
  
  if (triageZones.length === 0) {
    return [];
  }

  const results: TriageWaitTimeMetric[] = [];

  for (const triageZone of triageZones) {
    // Get all tickets that were called from this triage zone
    const triageCallEvents = await prisma.callEvent.findMany({
      where: {
        zoneId: triageZone.id,
        action: 'call',
        at: {
          gte: query.startDate,
          lte: query.endDate
        }
      },
      include: {
        ticket: {
          select: {
            id: true,
            registrationDate: true
          }
        }
      },
      orderBy: {
        at: 'asc'
      }
    });

    // Calculate wait times for this zone
    const waitTimes: number[] = [];
    const ticketFirstCall = new Map<string, Date>();

    for (const event of triageCallEvents) {
      if (!ticketFirstCall.has(event.ticketId)) {
        ticketFirstCall.set(event.ticketId, event.at);
        const waitTimeMs = event.at.getTime() - event.ticket.registrationDate.getTime();
        const waitTimeMinutes = waitTimeMs / (1000 * 60);
        if (waitTimeMinutes >= 0) {
          waitTimes.push(waitTimeMinutes);
        }
      }
    }

    const averageMinutes = waitTimes.length > 0
      ? waitTimes.reduce((sum, time) => sum + time, 0) / waitTimes.length
      : 0;

    results.push({
      zoneName: triageZone.name,
      averageMinutes: Math.round(averageMinutes * 10) / 10,
      patientCount: waitTimes.length,
      goalMet: averageMinutes < 10
    });
  }

  return results;
}

/**
 * Calculate average visit duration (call to completion)
 */
export async function calculateVisitDuration(query: MetricsQuery): Promise<VisitDurationMetric> {
  const completedTickets = await prisma.ticket.findMany({
    where: {
      completedAt: {
        gte: query.startDate,
        lte: query.endDate
      },
      status: 'completed'
    },
    include: {
      callEvents: {
        orderBy: {
          at: 'asc'
        }
      }
    }
  });

  const durations: number[] = [];
  const durationsByCtas: Map<number, number[]> = new Map();

  for (const ticket of completedTickets) {
    const firstCall = ticket.callEvents.find(e => e.action === 'call');
    if (firstCall && ticket.completedAt) {
      const durationMs = ticket.completedAt.getTime() - firstCall.at.getTime();
      const durationMinutes = durationMs / (1000 * 60);
      
      if (durationMinutes >= 0) {
        durations.push(durationMinutes);
        
        if (ticket.ctasLevel) {
          if (!durationsByCtas.has(ticket.ctasLevel)) {
            durationsByCtas.set(ticket.ctasLevel, []);
          }
          durationsByCtas.get(ticket.ctasLevel)!.push(durationMinutes);
        }
      }
    }
  }

  const averageMinutes = durations.length > 0
    ? durations.reduce((sum, time) => sum + time, 0) / durations.length
    : 0;

  const byCtasLevel = Array.from(durationsByCtas.entries()).map(([ctasLevel, times]) => ({
    ctasLevel,
    averageMinutes: Math.round((times.reduce((sum, t) => sum + t, 0) / times.length) * 10) / 10,
    patientCount: times.length
  })).sort((a, b) => a.ctasLevel - b.ctasLevel);

  return {
    averageMinutes: Math.round(averageMinutes * 10) / 10,
    patientCount: durations.length,
    byCtasLevel
  };
}

/**
 * Calculate patient throughput
 */
export async function calculateThroughput(query: MetricsQuery): Promise<ThroughputMetric> {
  const [registeredCount, completedCount] = await Promise.all([
    prisma.ticket.count({
      where: {
        registrationDate: {
          gte: query.startDate,
          lte: query.endDate
        }
      }
    }),
    prisma.ticket.count({
      where: {
        completedAt: {
          gte: query.startDate,
          lte: query.endDate
        },
        status: 'completed'
      }
    })
  ]);

  const periodHours = (query.endDate.getTime() - query.startDate.getTime()) / (1000 * 60 * 60);
  const periodDays = periodHours / 24;

  return {
    patientsPerHour: periodHours > 0 ? Math.round((completedCount / periodHours) * 10) / 10 : 0,
    patientsPerDay: periodDays > 0 ? Math.round((completedCount / periodDays) * 10) / 10 : 0,
    totalPatients: registeredCount,
    registeredCount,
    completedCount
  };
}

/**
 * Calculate CTAS distribution
 */
export async function calculateCtasDistribution(query: MetricsQuery): Promise<CtasDistribution[]> {
  const tickets = await prisma.ticket.findMany({
    where: {
      registrationDate: {
        gte: query.startDate,
        lte: query.endDate
      },
      ctasLevel: {
        not: null
      }
    },
    select: {
      ctasLevel: true
    }
  });

  const distribution = new Map<number, number>();
  let total = 0;

  for (const ticket of tickets) {
    if (ticket.ctasLevel) {
      distribution.set(ticket.ctasLevel, (distribution.get(ticket.ctasLevel) || 0) + 1);
      total++;
    }
  }

  return [1, 2, 3, 4, 5].map(level => ({
    ctasLevel: level,
    count: distribution.get(level) || 0,
    percentage: total > 0 ? Math.round(((distribution.get(level) || 0) / total) * 1000) / 10 : 0
  }));
}

/**
 * Calculate door-to-doctor time
 * (Time from registration to physician call after triage assignment)
 */
export async function calculateDoorToDoctorTime(query: MetricsQuery): Promise<DoorToDoctorMetric> {
  // Find zones that are not Triage (destination zones after triage)
  const zones = await prisma.zone.findMany({
    select: { id: true, name: true }
  });

  const destinationZoneIds = zones
    .filter(z => !z.name.toLowerCase().includes('triage'))
    .map(z => z.id);

  // Get call events from destination zones (physician calls)
  const physicianCalls = await prisma.callEvent.findMany({
    where: {
      zoneId: {
        in: destinationZoneIds
      },
      action: 'call',
      at: {
        gte: query.startDate,
        lte: query.endDate
      }
    },
    include: {
      ticket: {
        select: {
          id: true,
          registrationDate: true,
          ctasLevel: true
        }
      }
    }
  });

  const doorToDoctorTimes: number[] = [];
  const ctas4_5_Times: number[] = [];
  const ticketFirstPhysicianCall = new Map<string, Date>();

  for (const event of physicianCalls) {
    if (!ticketFirstPhysicianCall.has(event.ticketId)) {
      ticketFirstPhysicianCall.set(event.ticketId, event.at);
      
      // Calculate time from REGISTRATION to physician call (not from triage call)
      const timeMs = event.at.getTime() - event.ticket.registrationDate.getTime();
      const timeMinutes = timeMs / (1000 * 60);
      
      if (timeMinutes >= 0) {
        doorToDoctorTimes.push(timeMinutes);
        
        if (event.ticket.ctasLevel === 4 || event.ticket.ctasLevel === 5) {
          ctas4_5_Times.push(timeMinutes);
        }
      }
    }
  }

  const averageMinutes = doorToDoctorTimes.length > 0
    ? doorToDoctorTimes.reduce((sum, time) => sum + time, 0) / doorToDoctorTimes.length
    : 0;

  const ctas4_5_Average = ctas4_5_Times.length > 0
    ? ctas4_5_Times.reduce((sum, time) => sum + time, 0) / ctas4_5_Times.length
    : 0;

  return {
    averageMinutes: Math.round(averageMinutes * 10) / 10,
    patientCount: doorToDoctorTimes.length,
    ctas4_5_Count: ctas4_5_Times.length,
    ctas4_5_AverageMinutes: Math.round(ctas4_5_Average * 10) / 10,
    ctas4_5_GoalMet: ctas4_5_Average < 60
  };
}

/**
 * Calculate ancillary service utilization
 */
export async function calculateAncillaryUtilization(query: MetricsQuery): Promise<AncillaryUtilization> {
  // Get ancillary orders from TicketAncillaryOrder table
  const ancillaryOrders = await prisma.ticketAncillaryOrder.findMany({
    where: {
      ticket: {
        registrationDate: {
          gte: query.startDate,
          lte: query.endDate
        }
      }
    },
    select: {
      orderType: true,
      status: true
    }
  });

  const lab = { none: 0, ordered: 0, pending: 0, completed: 0, total: 0 };
  const radiology = { none: 0, ordered: 0, pending: 0, completed: 0, total: 0 };
  const nebulization = { none: 0, ordered: 0, pending: 0, completed: 0, total: 0 };

  for (const order of ancillaryOrders) {
    let target = order.orderType === 'LAB' ? lab : order.orderType === 'RADIOLOGY' ? radiology : nebulization;
    
    target.total++;
    
    switch (order.status) {
      case 'NONE':
        target.none++;
        break;
      case 'ORDERED':
        target.ordered++;
        break;
      case 'PENDING':
        target.pending++;
        break;
      case 'COMPLETED':
        target.completed++;
        break;
    }
  }

  return { lab, radiology, nebulization };
}

/**
 * Get all metrics for a given time period
 */
export async function getMetrics(query: MetricsQuery): Promise<MetricsResponse> {
  const [
    triageWaitTime,
    visitDuration,
    throughput,
    ctasDistribution,
    doorToDoctorTime,
    ancillaryUtilization
  ] = await Promise.all([
    calculateTriageWaitTime(query),
    calculateVisitDuration(query),
    calculateThroughput(query),
    calculateCtasDistribution(query),
    calculateDoorToDoctorTime(query),
    calculateAncillaryUtilization(query)
  ]);

  return {
    triageWaitTime,
    visitDuration,
    throughput,
    ctasDistribution,
    doorToDoctorTime,
    ancillaryUtilization,
    period: {
      startDate: query.startDate.toISOString(),
      endDate: query.endDate.toISOString()
    }
  };
}

/**
 * Save metrics snapshot to database
 */
export async function saveMetricsSnapshot(
  date: Date,
  granularity: 'HOURLY' | 'DAILY',
  metrics: MetricsResponse
): Promise<void> {
  await prisma.metricsSnapshot.upsert({
    where: {
      date_granularity: {
        date,
        granularity
      }
    },
    create: {
      date,
      granularity,
      payload: JSON.stringify(metrics)
    },
    update: {
      payload: JSON.stringify(metrics)
    }
  });
}

/**
 * Get cached metrics snapshot
 */
export async function getMetricsSnapshot(
  date: Date,
  granularity: 'HOURLY' | 'DAILY'
): Promise<MetricsResponse | null> {
  const snapshot = await prisma.metricsSnapshot.findUnique({
    where: {
      date_granularity: {
        date,
        granularity
      }
    }
  });

  if (!snapshot) {
    return null;
  }

  return JSON.parse(snapshot.payload);
}
