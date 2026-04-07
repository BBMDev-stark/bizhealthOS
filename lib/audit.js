/** lib/audit.js — Audit Log Helper (non-blocking, immutable writes) */
const { AuditLog } = require('../models');

async function audit({ req, action, resource, resourceId, oldValue, newValue, period, metadata }) {
  try {
    const changedFields = [];
    if (oldValue && newValue) {
      for (const k of Object.keys({ ...oldValue, ...newValue })) {
        if (JSON.stringify(oldValue?.[k]) !== JSON.stringify(newValue?.[k]))
          changedFields.push(k);
      }
    }
    await AuditLog.create({
      company_id:    req?.companyId,
      user_id:       req?.user?._id,
      user_name:     req?.user?.name,
      user_role:     req?.user?.role,
      action, resource,
      resource_id:   resourceId,
      period,
      old_value:     oldValue,
      new_value:     newValue,
      changed_fields: changedFields,
      ip_address:    req?.headers?.['x-forwarded-for'] || req?.socket?.remoteAddress,
      metadata,
    });
  } catch (e) {
    console.error('[AUDIT]', e.message);
  }
}

module.exports = { audit };
