export interface PriorityParams {
        ctasLevel?: 1 | 2 | 3 | 4 | 5;
        waitingMinutes: number;
        manualBoost?: number;
}

const CTAS_WEIGHTS: Record<1 | 2 | 3 | 4 | 5, number> = {
        1: 100000,
        2: 80000,
        3: 60000,
        4: 40000,
        5: 20000,
};

export function computePriorityScore(params: PriorityParams): number {
        const base = params.ctasLevel ? CTAS_WEIGHTS[params.ctasLevel] : 0;
        const aging = Math.min(Math.max(Math.floor(params.waitingMinutes), 0), 60);
        const boost = Math.min(Math.max(params.manualBoost ?? 0, 0), 100);
        return base + boost * 10 + aging;
}


