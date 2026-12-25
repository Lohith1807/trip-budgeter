import mongoose from 'mongoose';

const auditLogSchema = new mongoose.Schema(
  {
    tripId: { type: mongoose.Schema.Types.ObjectId, ref: 'Trip', index: true, default: null },
    actorUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    action: { type: String, required: true, index: true },
    entityType: { type: String, required: true },
    entityId: { type: mongoose.Schema.Types.ObjectId, default: null },
    metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
    createdAt: { type: Date, default: Date.now, index: true },
  },
  { collection: 'auditLogs', versionKey: false }
);

export const AuditLog = mongoose.models.AuditLog || mongoose.model('AuditLog', auditLogSchema);

export async function recordAudit({ tripId = null, actorUserId, action, entityType, entityId = null, metadata = {} }, session = null) {
  await AuditLog.create(
    [
      {
        tripId,
        actorUserId,
        action,
        entityType,
        entityId,
        metadata,
      },
    ],
    session ? { session } : {}
  );
}
