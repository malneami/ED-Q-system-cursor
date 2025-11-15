export type Role = 'Reception' | 'TriageNurse' | 'FlowCoordinator' | 'Physician' | 'Admin';

export type TicketStatus =
        | 'pretriage'
        | 'waiting'
        | 'called'
        | 'in_service'
        | 'completed'
        | 'noshow'
        | 'cancelled';

export interface Zone {
        id: string;
        name: string;
}

export interface Room {
        id: string;
        code: string;
        zoneId: string;
}

export interface Ticket {
        id: string;
        token: string;
        mrn?: string;
        name?: string;
        ctasLevel?: 1 | 2 | 3 | 4 | 5;
        status: TicketStatus;
        createdAt: string;
        currentZoneId?: string;
        currentRoomId?: string;
        manualPriorityBoost?: number;
}

export interface QueueEntry {
        id: string;
        ticketId: string;
        zoneId: string;
        status: 'waiting' | 'called' | 'completed' | 'noshow';
        priorityScore: number;
        createdAt: string;
        updatedAt: string;
}

export type CallAction = 'call' | 'recall' | 'call_again' | 'transfer' | 'complete' | 'noshow';

export interface CallEvent {
        id: string;
        ticketId: string;
        zoneId?: string;
        roomId?: string;
        action: CallAction;
        at: string;
        actorUserId?: string;
}

export interface DisplayToken {
        token: string;
        zoneName?: string;
        zoneNameAr?: string;
        roomCode?: string;
        roomCodeAr?: string;
        ctasLevel?: 1 | 2 | 3 | 4 | 5;
        callCount?: number;
}

export interface DisplaySnapshot {
        waitingForTriage: string[]; // tokens only
        waitingByZone: Record<string, string[]>; // zoneName -> tokens
        nextUpByZone: Record<string, string[]>; // top 3-5 tokens per zone
        nowCalling: DisplayToken[]; // token + destination
}


