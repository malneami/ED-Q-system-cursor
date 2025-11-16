import express from 'express';
import cors from 'cors';
import { v4 as uuidv4 } from 'uuid';
import multer from 'multer';
import { parse } from 'csv-parse';
import type { DisplaySnapshot } from '@shared/types';
import { computePriorityScore } from '@shared/priority';
import { prisma } from './prisma';
import * as metricsService from './services/metrics';

const app = express();
app.use(cors());
app.use(express.json());

// SSE clients
type SSEClient = { id: string; res: express.Response };
const sseClients: SSEClient[] = [];

// Config
const NEXT_UP_COUNT = 5;
const PORT = process.env.PORT ? Number(process.env.PORT) : 3000;

// Multer setup for file uploads
const upload = multer({ storage: multer.memoryStorage() });

// Seed zones/rooms on first run
async function seedZonesAndRooms(): Promise<void> {
        const existing = await prisma.zone.count();
        if (existing > 0) return;
        const seed: { name: string; codes: string[] }[] = [
                { name: 'Triage', codes: ['T1', 'T2', 'T3', 'T4'] },
                { name: 'Rapid Assessment', codes: ['RA1', 'RA2', 'RA3', 'RA4'] },
                { name: 'Fast Track', codes: Array.from({ length: 8 }, (_, i) => `FT${i + 1}`) },
                { name: 'Acute', codes: Array.from({ length: 12 }, (_, i) => `A${i + 1}`) },
                { name: 'Resuscitation', codes: ['R1', 'R2', 'R3', 'R4'] },
                { name: 'Pediatrics', codes: Array.from({ length: 6 }, (_, i) => `P${i + 1}`) },
                { name: 'Isolation', codes: ['ISO1', 'ISO2', 'ISO3'] },
                { name: 'Imaging', codes: ['XR1', 'XR2', 'XR3'] },
                { name: 'Procedure', codes: ['PR1', 'PR2', 'PR3'] },
                { name: 'Observation', codes: Array.from({ length: 12 }, (_, i) => `OBS${i + 1}`) },
                { name: 'Discharge', codes: ['DC1', 'DC2', 'DC3'] },
        ];
        for (const z of seed) {
                const zone = await prisma.zone.create({ data: { name: z.name } });
                for (const code of z.codes) {
                        await prisma.room.create({ data: { code, zoneId: zone.id } });
                }
        }
}

async function formatSnapshot(): Promise<DisplaySnapshot> {
        const [zones, waitingTickets, waitingEntries, calledTicketsWithEvents] = await Promise.all([
                prisma.zone.findMany(),
                prisma.ticket.findMany({ where: { status: 'pretriage' }, select: { token: true } }),
                prisma.queueEntry.findMany({
                        where: { status: 'waiting' },
                        include: { ticket: true, zone: true },
                }),
                prisma.ticket.findMany({
                        where: { status: 'called' },
                        include: { 
                                currentZone: true, 
                                currentRoom: true,
                                callEvents: {
                                        where: { OR: [{ action: 'call' }, { action: 'recall' }] },
                                        orderBy: { at: 'desc' },
                                },
                        },
                }),
        ]);

        const waitingForTriage = waitingTickets.map((t) => t.token);

        const waitingByZone: Record<string, string[]> = {};
        const nextUpByZone: Record<string, string[]> = {};

        for (const z of zones) {
                const entriesForZone = waitingEntries.filter((qe) => qe.zoneId === z.id);
                waitingByZone[z.name] = entriesForZone.map((qe) => qe.ticket.token);
                const ranked = rankQueueForZoneSync(entriesForZone);
                nextUpByZone[z.name] = ranked.slice(0, NEXT_UP_COUNT).map((qe) => qe.ticket.token);
        }

        const sortedCalledTickets = calledTicketsWithEvents.sort((a, b) => {
                const aTime = a.callEvents[0]?.at?.getTime() || 0;
                const bTime = b.callEvents[0]?.at?.getTime() || 0;
                return aTime - bTime;
        });

        const nowCalling = sortedCalledTickets.map((t) => ({
                token: t.token,
                zoneName: t.currentZone?.name,
                zoneNameAr: t.currentZone?.nameAr || undefined,
                roomCode: t.currentRoom?.code || undefined,
                roomCodeAr: t.currentRoom?.codeAr || undefined,
                ctasLevel: (t.ctasLevel as 1 | 2 | 3 | 4 | 5 | undefined) || undefined,
                callCount: t.callEvents.length,
        }));

        return { waitingForTriage, waitingByZone, nextUpByZone, nowCalling };
}

async function broadcastSnapshot(): Promise<void> {
        const snapshot = await formatSnapshot();
        const payload = `data: ${JSON.stringify(snapshot)}\n\n`;
        for (const client of sseClients) {
                try {
                        client.res.write(payload);
                } catch {
                        // ignore write errors
                }
        }
}

function rankQueueForZoneSync(entries: Array<any>): Array<any> {
        const now = Date.now();
        const ranked = entries
                .map((qe) => {
                        const t = qe.ticket;
                        const waitingMinutes = Math.max(0, (now - new Date(qe.createdAt).getTime()) / 60000);
                        const score = computePriorityScore({
                                ctasLevel: (t?.ctasLevel as any) || undefined,
                                waitingMinutes,
                                manualBoost: (t?.manualPriorityBoost as any) || 0,
                        });
                        return { ...qe, priorityScore: score };
                })
                .sort((a, b) => {
                        if (b.priorityScore !== a.priorityScore) return b.priorityScore - a.priorityScore;
                        return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
                });
        return ranked;
}

async function findOrCreateTriageZone(): Promise<string> {
        let triageZone = await prisma.zone.findFirst({
                where: { name: { contains: 'Triage', mode: 'insensitive' } },
        });
        
        if (!triageZone) {
                triageZone = await prisma.zone.create({
                        data: { name: 'Triage' },
                });
        }
        
        return triageZone.id;
}

// Routes
app.get('/zones', async (_req, res) => {
        const zones = await prisma.zone.findMany({
                select: {
                        id: true,
                        name: true,
                        nameAr: true,
                        _count: { select: { rooms: true, queues: true } }
                }
        });
        return res.json(zones);
});
app.get('/rooms', async (_req, res) => {
        const rooms = await prisma.room.findMany({
                select: {
                        id: true,
                        code: true,
                        codeAr: true,
                        zoneId: true
                }
        });
        return res.json(rooms);
});

// List tickets (staff)
app.get('/tickets', async (_req, res) => {
        const t = await prisma.ticket.findMany();
        return res.json(t);
});

// Create token
app.post('/tickets', async (req, res) => {
        const { mrn, name } = req.body ?? {};
        try {
                const result = await prisma.$transaction(async (tx) => {
                        let settings = await tx.systemSettings.findFirst();
                        if (!settings) {
                                const autoIncrementStart = 1;
                                settings = await tx.systemSettings.create({
                                        data: {
                                                hospitalName: 'Emergency Department',
                                                tokenPrefix: 'ED',
                                                autoIncrementStart,
                                                displayRefreshRate: 5000,
                                                tokenResetTime: '07:00',
                                                autoDeleteTicketsAfterHours: 24,
                                                currentDailyToken: autoIncrementStart - 1,
                                                lastResetDate: new Date(),
                                        },
                                });
                        }

                        const updatedSettings = await tx.systemSettings.update({
                                where: { id: settings.id },
                                data: { currentDailyToken: { increment: 1 } },
                        });

                        const tokenNumber = updatedSettings.currentDailyToken;
                        const token = `${settings.tokenPrefix}-${tokenNumber}`;

                        const ticket = await tx.ticket.create({
                                data: {
                                        token,
                                        mrn,
                                        name,
                                        status: 'waiting',
                                        registrationDate: new Date(),
                                },
                        });

                        let triageZone = await tx.zone.findFirst({
                                where: { name: { contains: 'Triage', mode: 'insensitive' } },
                        });
                        
                        if (!triageZone) {
                                triageZone = await tx.zone.create({
                                        data: { name: 'Triage' },
                                });
                        }

                        await tx.queueEntry.create({
                                data: {
                                        ticketId: ticket.id,
                                        zoneId: triageZone.id,
                                        status: 'waiting',
                                },
                        });

                        return ticket;
                });

                await broadcastSnapshot();
                return res.json(result);
        } catch (e: any) {
                return res.status(400).json({ error: e?.message || 'create failed' });
        }
});

// Bulk create tokens from CSV
app.post('/tickets/bulk', async (req, res) => {
        const { patients } = req.body ?? {};
        
        if (!Array.isArray(patients) || patients.length === 0) {
                return res.status(400).json({ error: 'patients array is required' });
        }

        try {
                const created = [];
                const failed = [];
                
                for (let i = 0; i < patients.length; i++) {
                        const patient = patients[i];
                        
                        const mrn = patient.mrn ? String(patient.mrn).trim() : '';
                        const name = patient.name ? String(patient.name).trim() : '';
                        
                        if (!mrn || !name) {
                                failed.push({
                                        row: i + 1,
                                        mrn: mrn || '(empty)',
                                        name: name || '(empty)',
                                        error: 'MRN and name are required',
                                });
                                continue;
                        }
                        
                        try {
                                const result = await prisma.$transaction(async (tx) => {
                                        let settings = await tx.systemSettings.findFirst();
                                        if (!settings) {
                                                const autoIncrementStart = 1;
                                                settings = await tx.systemSettings.create({
                                                        data: {
                                                                hospitalName: 'Emergency Department',
                                                                tokenPrefix: 'ED',
                                                                autoIncrementStart,
                                                                displayRefreshRate: 5000,
                                                                tokenResetTime: '07:00',
                                                                autoDeleteTicketsAfterHours: 24,
                                                                currentDailyToken: autoIncrementStart - 1,
                                                                lastResetDate: new Date(),
                                                        },
                                                });
                                        }

                                        const updatedSettings = await tx.systemSettings.update({
                                                where: { id: settings.id },
                                                data: { currentDailyToken: { increment: 1 } },
                                        });

                                        const tokenNumber = updatedSettings.currentDailyToken;
                                        const token = `${settings.tokenPrefix}-${tokenNumber}`;

                                        const ticket = await tx.ticket.create({
                                                data: {
                                                        token,
                                                        mrn,
                                                        name,
                                                        status: 'waiting',
                                                        registrationDate: new Date(),
                                                },
                                        });

                                        let triageZone = await tx.zone.findFirst({
                                                where: { name: { contains: 'Triage', mode: 'insensitive' } },
                                        });
                                        
                                        if (!triageZone) {
                                                triageZone = await tx.zone.create({
                                                        data: { name: 'Triage' },
                                                });
                                        }

                                        await tx.queueEntry.create({
                                                data: {
                                                        ticketId: ticket.id,
                                                        zoneId: triageZone.id,
                                                        status: 'waiting',
                                                },
                                        });

                                        return ticket;
                                });

                                created.push(result);
                        } catch (err: any) {
                                console.error(`Failed to create ticket for ${mrn}:`, err);
                                failed.push({
                                        row: i + 1,
                                        mrn,
                                        name,
                                        error: err.message || 'Creation failed',
                                });
                        }
                }

                await broadcastSnapshot();
                return res.json({ 
                        created, 
                        failed,
                        total: patients.length, 
                        success: created.length,
                        failureCount: failed.length,
                });
        } catch (e: any) {
                return res.status(400).json({ error: e?.message || 'bulk create failed' });
        }
});

// Parse PDF and extract patient data
app.post('/tickets/parse-pdf', upload.single('file'), async (req, res) => {
        let parser: any = null;
        try {
                if (!req.file) {
                        return res.status(400).json({ error: 'No PDF file uploaded' });
                }

                const { PDFParse } = await import('pdf-parse');
                const pdfBuffer = req.file.buffer;
                parser = new PDFParse({ data: pdfBuffer });
                const result = await parser.getText();
                const text = result.text;

                const lines = text.split('\n').map((l: string) => l.trim()).filter((l: string) => l.length > 0);
                
                const patients = [];
                const seen = new Set<string>();

                const mrnPattern = /^\d{2}-\d{2}-\d{2}--$/;
                
                for (let i = 0; i < lines.length - 1; i++) {
                        const line = lines[i];
                        
                        if (mrnPattern.test(line)) {
                                const mrn = line;
                                const name = lines[i + 1];
                                
                                if (name && !seen.has(mrn) && !/^(MALE|FEMALE|Sex|Patient|MR|End|Age)/i.test(name)) {
                                        seen.add(mrn);
                                        patients.push({ mrn, name });
                                }
                        }
                }

                if (patients.length === 0) {
                        return res.status(400).json({ 
                                error: 'No valid patient data found in PDF. Expected format: "MR No. : <value>" and "Patient name : <value>"' 
                        });
                }

                return res.json({ patients, count: patients.length });
        } catch (e: any) {
                console.error('PDF parsing error:', e);
                return res.status(400).json({ error: e?.message || 'PDF parsing failed' });
        } finally {
                if (parser) {
                        try {
                                await parser.destroy();
                        } catch (err) {
                                console.error('Error destroying PDF parser:', err);
                        }
                }
        }
});

// Update ticket (CTAS, destination zone, status)
app.patch('/tickets/:id', async (req, res) => {
        const id = req.params.id;
        const t = await prisma.ticket.findUnique({ where: { id } });
        if (!t) return res.status(404).json({ error: 'not found' });
        const { 
                ctasLevel, 
                destinationZoneId, 
                status, 
                manualPriorityBoost,
                manualPriorityBoostReason
        } = req.body ?? {};
        if (ctasLevel && ![1, 2, 3, 4, 5].includes(ctasLevel)) {
                return res.status(400).json({ error: 'invalid ctasLevel' });
        }
        try {
                const updateData: any = {
                        ctasLevel: ctasLevel ?? t.ctasLevel,
                        status: (status as any) ?? t.status,
                };

                if (typeof manualPriorityBoost === 'number') {
                        updateData.manualPriorityBoost = Math.max(0, Math.min(100, manualPriorityBoost));
                        if (manualPriorityBoost > 0) {
                                if (!manualPriorityBoostReason || typeof manualPriorityBoostReason !== 'string' || !manualPriorityBoostReason.trim()) {
                                        return res.status(400).json({ error: 'manualPriorityBoostReason is required when boosting' });
                                }
                                updateData.manualPriorityBoostReason = manualPriorityBoostReason.trim();
                                updateData.manualPriorityBoostedAt = new Date();
                        } else {
                                updateData.manualPriorityBoostReason = null;
                                updateData.manualPriorityBoostedAt = null;
                                updateData.manualPriorityBoostedById = null;
                        }
                }

                let updated = await prisma.ticket.update({
                        where: { id },
                        data: updateData,
                });
                if (destinationZoneId) {
                        const zone = await prisma.zone.findUnique({ where: { id: destinationZoneId } });
                        if (!zone) return res.status(400).json({ error: 'invalid destination zone' });
                        const newStatus = updated.status === 'pretriage' ? 'waiting' : updated.status;
                        updated = await prisma.ticket.update({
                                where: { id },
                                data: {
                                        currentZoneId: destinationZoneId,
                                        status: newStatus as any,
                                },
                        });
                        
                        // Mark any Triage queue entries as completed (patient is leaving Triage)
                        const triageZone = await prisma.zone.findFirst({
                                where: { name: { contains: 'Triage', mode: 'insensitive' } },
                        });
                        if (triageZone && triageZone.id !== destinationZoneId) {
                                await prisma.queueEntry.updateMany({
                                        where: { 
                                                ticketId: id, 
                                                zoneId: triageZone.id,
                                                status: { not: 'completed' }
                                        },
                                        data: { status: 'completed' },
                                });
                        }
                        
                        // Ensure a waiting queue entry exists for destination zone
                        const existing = await prisma.queueEntry.findFirst({
                                where: { ticketId: id, zoneId: destinationZoneId, status: { not: 'completed' } },
                        });
                        if (existing) {
                                await prisma.queueEntry.update({ where: { id: existing.id }, data: { status: 'waiting' } });
                        } else {
                                await prisma.queueEntry.create({
                                        data: { ticketId: id, zoneId: destinationZoneId, status: 'waiting' },
                                });
                        }
                }
                await broadcastSnapshot();
                return res.json(updated);
        } catch (e: any) {
                return res.status(400).json({ error: e?.message || 'update failed' });
        }
});

// Get ancillary orders for a ticket
app.get('/tickets/:id/ancillary', async (req, res) => {
        const id = req.params.id;
        const ticket = await prisma.ticket.findUnique({ where: { id } });
        if (!ticket) return res.status(404).json({ error: 'Ticket not found' });
        
        const ancillaryOrders = await prisma.ticketAncillaryOrder.findMany({
                where: { ticketId: id },
        });
        return res.json(ancillaryOrders);
});

// Update ancillary orders for a ticket
app.put('/tickets/:id/ancillary', async (req, res) => {
        const id = req.params.id;
        const { orders } = req.body; // Array of { orderType, status, notes }
        
        const ticket = await prisma.ticket.findUnique({ where: { id } });
        if (!ticket) return res.status(404).json({ error: 'Ticket not found' });
        
        try {
                const validOrderTypes = ['LAB', 'RADIOLOGY', 'NEBULIZATION'];
                const validStatuses = ['NONE', 'ORDERED', 'PENDING', 'COMPLETED'];
                
                for (const order of orders) {
                        if (!validOrderTypes.includes(order.orderType)) {
                                return res.status(400).json({ error: `Invalid orderType: ${order.orderType}` });
                        }
                        if (!validStatuses.includes(order.status)) {
                                return res.status(400).json({ error: `Invalid status: ${order.status}` });
                        }
                        
                        await prisma.ticketAncillaryOrder.upsert({
                                where: {
                                        ticketId_orderType: {
                                                ticketId: id,
                                                orderType: order.orderType as any,
                                        },
                                },
                                update: {
                                        status: order.status as any,
                                        notes: order.notes || null,
                                },
                                create: {
                                        ticketId: id,
                                        orderType: order.orderType as any,
                                        status: order.status as any,
                                        notes: order.notes || null,
                                },
                        });
                }
                
                const updatedOrders = await prisma.ticketAncillaryOrder.findMany({
                        where: { ticketId: id },
                });
                
                // Audit log for ancillary order updates
                for (const order of orders) {
                        await prisma.auditLog.create({
                                data: {
                                        action: 'UPDATE_ANCILLARY_ORDER',
                                        targetType: 'TicketAncillaryOrder',
                                        targetId: id,
                                        details: `Updated ${order.orderType} status to ${order.status} for ticket ${ticket.token}`,
                                },
                        });
                }
                
                await broadcastSnapshot();
                return res.json(updatedOrders);
        } catch (e: any) {
                return res.status(400).json({ error: e?.message || 'update failed' });
        }
});

// Get labels for a ticket
app.get('/tickets/:id/labels', async (req, res) => {
        const id = req.params.id;
        const ticket = await prisma.ticket.findUnique({ where: { id } });
        if (!ticket) return res.status(404).json({ error: 'Ticket not found' });
        
        const ticketLabels = await prisma.ticketLabel.findMany({
                where: { ticketId: id },
                include: { label: true },
        });
        return res.json(ticketLabels.map(tl => tl.label));
});

// Add a label to a ticket
app.post('/tickets/:id/labels', async (req, res) => {
        const id = req.params.id;
        const { labelId } = req.body;
        
        const ticket = await prisma.ticket.findUnique({ where: { id } });
        if (!ticket) return res.status(404).json({ error: 'Ticket not found' });
        
        const label = await prisma.label.findUnique({ where: { id: labelId } });
        if (!label) return res.status(404).json({ error: 'Label not found' });
        
        try {
                const ticketLabel = await prisma.ticketLabel.create({
                        data: { ticketId: id, labelId },
                        include: { label: true },
                });
                
                // Audit log for label addition
                await prisma.auditLog.create({
                        data: {
                                action: 'ADD_LABEL',
                                targetType: 'TicketLabel',
                                targetId: id,
                                details: `Added label "${label.name}" to ticket ${ticket.token}`,
                        },
                });
                
                await broadcastSnapshot();
                return res.json(ticketLabel.label);
        } catch (e: any) {
                if (e.code === 'P2002') {
                        return res.status(400).json({ error: 'Label already added to this ticket' });
                }
                return res.status(400).json({ error: e?.message || 'failed to add label' });
        }
});

// Remove a label from a ticket
app.delete('/tickets/:id/labels/:labelId', async (req, res) => {
        const { id, labelId } = req.params;
        
        const ticket = await prisma.ticket.findUnique({ where: { id } });
        if (!ticket) return res.status(404).json({ error: 'Ticket not found' });
        
        try {
                const ticketLabel = await prisma.ticketLabel.findFirst({
                        where: { ticketId: id, labelId },
                        include: { label: true },
                });
                
                if (!ticketLabel) {
                        return res.status(404).json({ error: 'Label not found on this ticket' });
                }
                
                await prisma.ticketLabel.delete({
                        where: { id: ticketLabel.id },
                });
                
                // Audit log for label removal
                await prisma.auditLog.create({
                        data: {
                                action: 'REMOVE_LABEL',
                                targetType: 'TicketLabel',
                                targetId: id,
                                details: `Removed label "${ticketLabel.label.name}" from ticket ${ticket.token}`,
                        },
                });
                
                await broadcastSnapshot();
                return res.json({ success: true });
        } catch (e: any) {
                return res.status(400).json({ error: e?.message || 'failed to remove label' });
        }
});

// Get all available labels
app.get('/labels', async (_req, res) => {
        const labels = await prisma.label.findMany({
                orderBy: { name: 'asc' },
        });
        return res.json(labels);
});

// Enqueue explicitly
app.post('/queues/:zoneId/enqueue', async (req, res) => {
        const { ticketId } = req.body ?? {};
        const zoneId = req.params.zoneId;
        const t = await prisma.ticket.findUnique({ where: { id: ticketId } });
        if (!t) return res.status(404).json({ error: 'ticket not found' });
        const zone = await prisma.zone.findUnique({ where: { id: zoneId } });
        if (!zone) return res.status(400).json({ error: 'invalid zone' });
        await prisma.ticket.update({ where: { id: ticketId }, data: { currentZoneId: zoneId, status: 'waiting' } });
        const qe = await prisma.queueEntry.create({
                data: { ticketId, zoneId, status: 'waiting' },
        });
        await broadcastSnapshot();
        return res.json(qe);
});

// Call next for a room
app.post('/queues/:zoneId/call-next', async (req, res) => {
        const zoneId = req.params.zoneId;
        const { roomCode } = req.query as { roomCode?: string };
        const waitingEntries = await prisma.queueEntry.findMany({
                where: { zoneId, status: 'waiting' },
                include: { ticket: true },
        });
        if (waitingEntries.length === 0) return res.status(404).json({ error: 'no waiting tickets' });
        const ranked = rankQueueForZoneSync(waitingEntries);
        const next = ranked[0];
        const room = roomCode ? await prisma.room.findUnique({ where: { code: roomCode } }) : null;
        const updatedQe = await prisma.queueEntry.update({
                where: { id: next.id },
                data: { status: 'called' },
        });
        const updatedTicket = await prisma.ticket.update({
                where: { id: next.ticketId },
                data: { status: 'called', currentRoomId: room?.id },
        });
        const ev = await prisma.callEvent.create({
                data: {
                        ticketId: updatedTicket.id,
                        zoneId,
                        roomId: room?.id,
                        action: 'call',
                },
        });
        await broadcastSnapshot();
        return res.json({ called: updatedTicket, queueEntry: updatedQe, event: ev });
});

// Recall
app.post('/calls/:ticketId/recall', async (req, res) => {
        const ticketId = req.params.ticketId;
        const t = await prisma.ticket.findUnique({ where: { id: ticketId } });
        if (!t) return res.status(404).json({ error: 'ticket not found' });
        const qe = await prisma.queueEntry.findFirst({ where: { ticketId, status: 'called' } });
        if (!qe) return res.status(400).json({ error: 'ticket is not in called state' });
        const ev = await prisma.callEvent.create({
                data: { ticketId, zoneId: qe.zoneId, roomId: t.currentRoomId || undefined, action: 'recall' },
        });
        await broadcastSnapshot();
        return res.json({ recalled: t, event: ev });
});

// Transfer
app.post('/tickets/:id/transfer', async (req, res) => {
        const id = req.params.id;
        const { toZoneId } = req.body ?? {};
        const t = await prisma.ticket.findUnique({ where: { id } });
        if (!t) return res.status(404).json({ error: 'ticket not found' });
        const zone = await prisma.zone.findUnique({ where: { id: toZoneId } });
        if (!zone) return res.status(400).json({ error: 'invalid zone' });
        await prisma.queueEntry.updateMany({
                where: { ticketId: id, status: { not: 'completed' } },
                data: { status: 'completed' },
        });
        const qe = await prisma.queueEntry.create({
                data: { ticketId: id, zoneId: toZoneId, status: 'waiting' },
        });
        const updated = await prisma.ticket.update({
                where: { id },
                data: { currentZoneId: toZoneId, currentRoomId: null, status: 'waiting' },
        });
        const ev = await prisma.callEvent.create({
                data: { ticketId: id, zoneId: toZoneId, action: 'transfer' },
        });
        await broadcastSnapshot();
        return res.json({ ticket: updated, queueEntry: qe, event: ev });
});

// Complete
app.post('/tickets/:id/complete', async (req, res) => {
        const id = req.params.id;
        const t = await prisma.ticket.findUnique({ where: { id } });
        if (!t) return res.status(404).json({ error: 'ticket not found' });
        const updated = await prisma.ticket.update({ 
                where: { id }, 
                data: { status: 'completed', completedAt: new Date() } 
        });
        await prisma.queueEntry.updateMany({
                where: { ticketId: id, status: { not: 'completed' } },
                data: { status: 'completed' },
        });
        const ev = await prisma.callEvent.create({ data: { ticketId: id, action: 'complete' } });
        await broadcastSnapshot();
        return res.json({ ticket: updated, event: ev });
});

// No-show
app.post('/tickets/:id/noshow', async (req, res) => {
        const id = req.params.id;
        const t = await prisma.ticket.findUnique({ where: { id } });
        if (!t) return res.status(404).json({ error: 'ticket not found' });
        const updated = await prisma.ticket.update({ where: { id }, data: { status: 'noshow' } });
        await prisma.queueEntry.updateMany({
                where: { ticketId: id, status: { not: 'completed' } },
                data: { status: 'noshow' },
        });
        const ev = await prisma.callEvent.create({ data: { ticketId: id, action: 'noshow' } });
        await broadcastSnapshot();
        return res.json({ ticket: updated, event: ev });
});

// Get queue for zone (staff)
app.get('/queues/:zoneId', async (req, res) => {
        const zoneId = req.params.zoneId;
        const zone = await prisma.zone.findUnique({ where: { id: zoneId } });
        if (!zone) return res.status(404).json({ error: 'zone not found' });
        const waitingEntries = await prisma.queueEntry.findMany({
                where: { zoneId, status: 'waiting' },
                include: { ticket: true },
        });
        const calledEntries = await prisma.queueEntry.findMany({
                where: { zoneId, status: 'called' },
                include: { ticket: true },
        });
        const ranked = rankQueueForZoneSync(waitingEntries);
        const waitingQueue = ranked.map((qe) => ({ queueEntry: qe, ticket: qe.ticket }));
        const calledQueue = calledEntries.map((qe) => ({ queueEntry: qe, ticket: qe.ticket }));
        return res.json({ zone, queue: waitingQueue, calledPatients: calledQueue });
});

// Drag-and-drop import (CSV/XLSX/PDF stub) -> bulk token creation
app.post('/import', upload.single('file'), async (req, res) => {
        if (!req.file) return res.status(400).json({ error: 'file is required' });
        const filename = req.file.originalname.toLowerCase();
        const buffer = req.file.buffer;

        let rows: Array<{ mrn?: string; name?: string; token?: string }> = [];

        if (filename.endsWith('.csv')) {
                const csv = await new Promise<string>((resolve) => resolve(buffer.toString('utf8')));
                rows = await new Promise((resolve, reject) => {
                        const out: any[] = [];
                        parse(csv, { columns: true, skip_empty_lines: true })
                                .on('readable', function (this: any) {
                                        let record;
                                        while ((record = this.read())) out.push(record);
                                })
                                .on('end', () => resolve(out))
                                .on('error', reject);
                });
        } else if (filename.endsWith('.xlsx')) {
                try {
                        // Lazy import to avoid hard dependency if not installed
                        // eslint-disable-next-line @typescript-eslint/no-var-requires
                        const xlsx = require('xlsx');
                        const wb = xlsx.read(buffer, { type: 'buffer' });
                        const sheet = wb.Sheets[wb.SheetNames[0]];
                        rows = xlsx.utils.sheet_to_json(sheet);
                } catch {
                        return res.status(400).json({ error: 'XLSX parsing not available on server' });
                }
        } else if (filename.endsWith('.pdf')) {
                try {
                        // eslint-disable-next-line @typescript-eslint/no-var-requires
                        const pdf = require('pdf-parse');
                        const data = await pdf(buffer);
                        const text: string = data.text || '';
                        // Very naive smart extraction: MRN and Name by regex (customize for your format)
                        const lines = text.split('\n').map((s) => s.trim()).filter(Boolean);
                        for (const line of lines) {
                                const mrnMatch = line.match(/MRN[:\s]+([A-Za-z0-9\-]+)/i);
                                const nameMatch = line.match(/Name[:\s]+([A-Za-z ,.'-]+)/i);
                                if (mrnMatch || nameMatch) {
                                        rows.push({ mrn: mrnMatch?.[1], name: nameMatch?.[1] });
                                }
                        }
                        if (rows.length === 0) {
                                return res.status(400).json({ error: 'No patient rows detected in PDF' });
                        }
                } catch {
                        return res.status(400).json({ error: 'PDF parsing/OCR not available on server' });
                }
        } else {
                return res.status(400).json({ error: 'Unsupported file type. Use CSV, XLSX, or PDF.' });
        }

        // Deduplicate by MRN when present
        const created: any[] = [];
        for (const row of rows) {
                const mrn = typeof row.mrn === 'string' ? row.mrn.trim() : undefined;
                const name = typeof row.name === 'string' ? row.name.trim() : undefined;
                // Skip empty rows
                if (!mrn && !name && !row.token) continue;
                // Avoid duplicate MRNs
                if (mrn) {
                        const dup = await prisma.ticket.findFirst({ where: { mrn, status: { not: 'completed' } } });
                        if (dup) continue;
                }
                // Generate token if not provided (prefix 'Q' + count)
                const count = await prisma.ticket.count();
                const token = (row.token && String(row.token).trim()) || `Q-${(count + 1).toString().padStart(3, '0')}`;
                try {
                        const t = await prisma.ticket.create({
                                data: { token, mrn, name, status: 'pretriage' },
                        });
                        created.push(t);
                } catch {
                        // skip row on create error (e.g., duplicate token)
                }
        }
        await broadcastSnapshot();
        return res.json({ created });
});

// Settings - Zones Management
// TODO: Add authentication middleware to verify ADMIN role for all settings endpoints
app.post('/zones', async (req, res) => {
        const { name, nameAr } = req.body;
        if (!name) return res.status(400).json({ error: 'Zone name is required' });
        try {
                const zone = await prisma.zone.create({ data: { name, nameAr }, include: { _count: { select: { rooms: true, queues: true } } } });
                return res.json(zone);
        } catch (err: any) {
                return res.status(400).json({ error: err.message || 'Failed to create zone' });
        }
});

app.patch('/zones/:id', async (req, res) => {
        const { id } = req.params;
        const { name, nameAr } = req.body;
        if (!name) return res.status(400).json({ error: 'Zone name is required' });
        try {
                const data: any = { name };
                if (nameAr !== undefined) data.nameAr = nameAr;
                const zone = await prisma.zone.update({ where: { id }, data });
                return res.json(zone);
        } catch (err: any) {
                return res.status(400).json({ error: err.message || 'Failed to update zone' });
        }
});

app.delete('/zones/:id', async (req, res) => {
        const { id } = req.params;
        try {
                const roomCount = await prisma.room.count({ where: { zoneId: id } });
                if (roomCount > 0) {
                        return res.status(400).json({ error: 'Cannot delete zone with existing rooms. Delete rooms first.' });
                }
                const queueCount = await prisma.queueEntry.count({ where: { zoneId: id } });
                if (queueCount > 0) {
                        return res.status(400).json({ error: 'Cannot delete zone with active patients in queue.' });
                }
                await prisma.zone.delete({ where: { id } });
                return res.json({ ok: true });
        } catch (err: any) {
                return res.status(400).json({ error: err.message || 'Failed to delete zone' });
        }
});

app.get('/zones/:zoneId/rooms', async (req, res) => {
        const { zoneId } = req.params;
        try {
                const rooms = await prisma.room.findMany({
                        where: { zoneId },
                        select: {
                                id: true,
                                code: true,
                                codeAr: true,
                                zoneId: true
                        }
                });
                return res.json(rooms);
        } catch (err: any) {
                return res.status(400).json({ error: err.message || 'Failed to fetch rooms' });
        }
});

// Settings - Rooms Management
app.post('/rooms', async (req, res) => {
        const { code, codeAr, zoneId } = req.body;
        if (!code || !zoneId) return res.status(400).json({ error: 'Room code and zone are required' });
        try {
                const room = await prisma.room.create({ data: { code, codeAr, zoneId } });
                return res.json(room);
        } catch (err: any) {
                return res.status(400).json({ error: err.message || 'Failed to create room' });
        }
});

app.patch('/rooms/:id', async (req, res) => {
        const { id } = req.params;
        const { code, codeAr, zoneId } = req.body;
        const data: any = {};
        if (code) data.code = code;
        if (codeAr !== undefined) data.codeAr = codeAr;
        if (zoneId) data.zoneId = zoneId;
        try {
                const room = await prisma.room.update({ where: { id }, data });
                return res.json(room);
        } catch (err: any) {
                return res.status(400).json({ error: err.message || 'Failed to update room' });
        }
});

app.delete('/rooms/:id', async (req, res) => {
        const { id } = req.params;
        try {
                const assignedTickets = await prisma.ticket.count({ where: { currentRoomId: id, status: { not: 'completed' } } });
                if (assignedTickets > 0) {
                        return res.status(400).json({ error: 'Cannot delete room with patients currently assigned to it.' });
                }
                await prisma.room.delete({ where: { id } });
                return res.json({ ok: true });
        } catch (err: any) {
                return res.status(400).json({ error: err.message || 'Failed to delete room' });
        }
});

// Settings - User Management
app.get('/users', async (_req, res) => {
        try {
                const users = await prisma.user.findMany({ orderBy: { createdAt: 'desc' } });
                return res.json(users);
        } catch (err: any) {
                return res.status(400).json({ error: err.message || 'Failed to fetch users' });
        }
});

app.post('/users', async (req, res) => {
        const { name, email, role } = req.body;
        if (!name) return res.status(400).json({ error: 'User name is required' });
        
        const validRoles = ['ADMIN', 'DOCTOR', 'NURSE', 'RECEPTIONIST'];
        const userRole = role || 'NURSE';
        if (!validRoles.includes(userRole)) {
                return res.status(400).json({ error: 'Invalid role. Must be one of: ADMIN, DOCTOR, NURSE, RECEPTIONIST' });
        }
        
        try {
                const data: any = { name, role: userRole };
                if (email) data.email = email;
                const user = await prisma.user.create({ data });
                return res.json(user);
        } catch (err: any) {
                return res.status(400).json({ error: err.message || 'Failed to create user' });
        }
});

app.patch('/users/:id', async (req, res) => {
        const { id } = req.params;
        const { name, email, role, active } = req.body;
        
        const validRoles = ['ADMIN', 'DOCTOR', 'NURSE', 'RECEPTIONIST'];
        if (role !== undefined && !validRoles.includes(role)) {
                return res.status(400).json({ error: 'Invalid role. Must be one of: ADMIN, DOCTOR, NURSE, RECEPTIONIST' });
        }
        
        const data: any = {};
        if (name !== undefined) data.name = name;
        if (email !== undefined) data.email = email;
        if (role !== undefined) data.role = role;
        if (active !== undefined) data.active = active;
        try {
                const user = await prisma.user.update({ where: { id }, data });
                return res.json(user);
        } catch (err: any) {
                return res.status(400).json({ error: err.message || 'Failed to update user' });
        }
});

// Settings - System Settings
app.get('/settings/system', async (_req, res) => {
        try {
                let settings = await prisma.systemSettings.findFirst();
                if (!settings) {
                        settings = await prisma.systemSettings.create({
                                data: {
                                        hospitalName: 'Emergency Department',
                                        tokenPrefix: 'ED',
                                        autoIncrementStart: 1,
                                        displayRefreshRate: 5000,
                                },
                        });
                }
                return res.json(settings);
        } catch (err: any) {
                return res.status(400).json({ error: err.message || 'Failed to fetch system settings' });
        }
});

app.patch('/settings/system', async (req, res) => {
        try {
                const { hospitalName, tokenPrefix, autoIncrementStart, displayRefreshRate, tokenResetTime, autoDeleteTicketsAfterHours, englishVoiceName, arabicVoiceName, speechRate, speechPitch, speechVolume } = req.body;
                
                const updateData: any = {};
                if (hospitalName !== undefined && typeof hospitalName === 'string') updateData.hospitalName = hospitalName;
                if (tokenPrefix !== undefined && typeof tokenPrefix === 'string') updateData.tokenPrefix = tokenPrefix;
                if (autoIncrementStart !== undefined && typeof autoIncrementStart === 'number') updateData.autoIncrementStart = autoIncrementStart;
                if (displayRefreshRate !== undefined && typeof displayRefreshRate === 'number') updateData.displayRefreshRate = displayRefreshRate;
                if (tokenResetTime !== undefined && typeof tokenResetTime === 'string') updateData.tokenResetTime = tokenResetTime;
                if (autoDeleteTicketsAfterHours !== undefined && typeof autoDeleteTicketsAfterHours === 'number') updateData.autoDeleteTicketsAfterHours = autoDeleteTicketsAfterHours;
                if (englishVoiceName !== undefined && typeof englishVoiceName === 'string') updateData.englishVoiceName = englishVoiceName;
                if (arabicVoiceName !== undefined && typeof arabicVoiceName === 'string') updateData.arabicVoiceName = arabicVoiceName;
                if (speechRate !== undefined && typeof speechRate === 'number' && speechRate >= 0.5 && speechRate <= 2) updateData.speechRate = speechRate;
                if (speechPitch !== undefined && typeof speechPitch === 'number' && speechPitch >= 0.5 && speechPitch <= 2) updateData.speechPitch = speechPitch;
                if (speechVolume !== undefined && typeof speechVolume === 'number' && speechVolume >= 0 && speechVolume <= 1) updateData.speechVolume = speechVolume;
                
                let settings = await prisma.systemSettings.findFirst();
                if (!settings) {
                        settings = await prisma.systemSettings.create({
                                data: {
                                        hospitalName: updateData.hospitalName || 'Emergency Department',
                                        tokenPrefix: updateData.tokenPrefix || 'ED',
                                        autoIncrementStart: updateData.autoIncrementStart || 1,
                                        displayRefreshRate: updateData.displayRefreshRate || 5000,
                                        tokenResetTime: updateData.tokenResetTime || '07:00',
                                        autoDeleteTicketsAfterHours: updateData.autoDeleteTicketsAfterHours || 24,
                                },
                        });
                } else {
                        settings = await prisma.systemSettings.update({ 
                                where: { id: settings.id }, 
                                data: updateData 
                        });
                }
                return res.json(settings);
        } catch (err: any) {
                return res.status(500).json({ error: err.message || 'Failed to update system settings' });
        }
});

// SSE stream for public display
app.get('/display/stream', (req, res) => {
        res.setHeader('Content-Type', 'text/event-stream');
        res.setHeader('Cache-Control', 'no-cache');
        res.setHeader('Connection', 'keep-alive');
        res.flushHeaders?.();

        const id = uuidv4();
        sseClients.push({ id, res });
        // Send initial snapshot
        (async () => {
                const snap = await formatSnapshot();
                res.write(`data: ${JSON.stringify(snap)}\n\n`);
        })();

        req.on('close', () => {
                const idx = sseClients.findIndex((c) => c.id === id);
                if (idx >= 0) sseClients.splice(idx, 1);
        });
});

app.get('/', (_req, res) => {
        res.json({ ok: true });
});

// Background scheduler for token reset and auto-delete
async function checkTokenReset() {
        try {
                const settings = await prisma.systemSettings.findFirst();
                if (!settings) return;

                const now = new Date();
                const currentTime = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
                const lastResetDate = new Date(settings.lastResetDate);
                const daysSinceReset = Math.floor((now.getTime() - lastResetDate.getTime()) / (1000 * 60 * 60 * 24));

                if (currentTime === settings.tokenResetTime && daysSinceReset >= 1) {
                        console.log(`[Token Reset] Resetting daily token counter to start from ${settings.autoIncrementStart} at ${currentTime}`);
                        await prisma.systemSettings.update({
                                where: { id: settings.id },
                                data: {
                                        currentDailyToken: settings.autoIncrementStart - 1,
                                        lastResetDate: now,
                                },
                        });
                }
        } catch (err) {
                console.error('[Token Reset] Error:', err);
        }
}

async function checkAutoDelete() {
        try {
                const settings = await prisma.systemSettings.findFirst();
                if (!settings) return;

                const cutoffDate = new Date();
                cutoffDate.setHours(cutoffDate.getHours() - settings.autoDeleteTicketsAfterHours);

                const allTickets = await prisma.ticket.findMany({
                        select: { id: true, token: true, registrationDate: true, createdAt: true },
                });

                const ticketsToDelete = allTickets.filter(ticket => {
                        const dateToCheck = ticket.registrationDate || ticket.createdAt;
                        return dateToCheck < cutoffDate;
                });

                if (ticketsToDelete.length > 0) {
                        console.log(`[Auto-Delete] Deleting ${ticketsToDelete.length} old tickets`);
                        await prisma.ticket.deleteMany({
                                where: {
                                        id: {
                                                in: ticketsToDelete.map(t => t.id),
                                        },
                                },
                        });
                        await broadcastSnapshot();
                }
        } catch (err) {
                console.error('[Auto-Delete] Error:', err);
        }
}

function startBackgroundScheduler() {
        setInterval(async () => {
                await checkTokenReset();
                await checkAutoDelete();
        }, 60000);
        console.log('[Background Scheduler] Started - checking every minute');
}

// ============================================================
// Metrics Endpoints
// ============================================================

/**
 * GET /metrics
 * Returns metrics for a specified time period
 * Query params: range (today|last24h|week|month|custom), startDate, endDate
 */
app.get('/metrics', async (req, res) => {
        try {
                const { range = 'today', startDate: startDateStr, endDate: endDateStr } = req.query;
                
                let startDate: Date;
                let endDate = new Date();
                
                switch (range) {
                        case 'today': {
                                startDate = new Date();
                                startDate.setHours(0, 0, 0, 0);
                                break;
                        }
                        case 'last24h': {
                                startDate = new Date();
                                startDate.setHours(startDate.getHours() - 24);
                                break;
                        }
                        case 'week': {
                                startDate = new Date();
                                startDate.setDate(startDate.getDate() - 7);
                                startDate.setHours(0, 0, 0, 0);
                                break;
                        }
                        case 'month': {
                                startDate = new Date();
                                startDate.setMonth(startDate.getMonth() - 1);
                                startDate.setHours(0, 0, 0, 0);
                                break;
                        }
                        case 'custom': {
                                if (!startDateStr || !endDateStr) {
                                        return res.status(400).json({ error: 'startDate and endDate required for custom range' });
                                }
                                startDate = new Date(startDateStr as string);
                                endDate = new Date(endDateStr as string);
                                break;
                        }
                        default: {
                                return res.status(400).json({ error: 'Invalid range parameter' });
                        }
                }
                
                const metrics = await metricsService.getMetrics({ startDate, endDate });
                res.json(metrics);
        } catch (err: any) {
                console.error('[Metrics] Error:', err);
                res.status(500).json({ error: err.message || 'Failed to fetch metrics' });
        }
});

/**
 * GET /metrics/stream
 * SSE endpoint for real-time metrics updates
 */
app.get('/metrics/stream', (req, res) => {
        res.setHeader('Content-Type', 'text/event-stream');
        res.setHeader('Cache-Control', 'no-cache');
        res.setHeader('Connection', 'keep-alive');
        res.flushHeaders();

        const clientId = uuidv4();
        const client: SSEClient = { id: clientId, res };
        sseClients.push(client);

        // Send initial metrics
        const sendMetricsUpdate = async () => {
                try {
                        const startDate = new Date();
                        startDate.setHours(0, 0, 0, 0);
                        const endDate = new Date();
                        
                        const metrics = await metricsService.getMetrics({ startDate, endDate });
                        res.write(`data: ${JSON.stringify({ type: 'metrics', data: metrics })}\n\n`);
                } catch (err) {
                        console.error('[Metrics SSE] Error sending metrics update:', err);
                }
        };

        // Send initial metrics
        sendMetricsUpdate();

        // Send metrics every 30 seconds
        const intervalId = setInterval(sendMetricsUpdate, 30000);

        req.on('close', () => {
                clearInterval(intervalId);
                const idx = sseClients.findIndex((c) => c.id === clientId);
                if (idx >= 0) sseClients.splice(idx, 1);
        });
});

seedZonesAndRooms().finally(() => {
        app.listen(PORT, () => {
                // eslint-disable-next-line no-console
                console.log(`ED-Q API listening on http://localhost:${PORT}`);
                startBackgroundScheduler();
        });
});


