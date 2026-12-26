import Membership from '../models/Membership.js';

export const requireRole = (...allowedRoles) => async (req, res, next) => {
  try {
    const workspaceId = req.params.workspaceId || req.body.workspaceId;
    if (!workspaceId) {
      return res.status(400).json({ message: 'workspaceId is required' });
    }

    const membership = await Membership.findOne({
      workspaceId,
      userId: req.user.id,
    });

    if (!membership || !allowedRoles.includes(membership.role)) {
      return res.status(403).json({ message: 'Forbidden: Insufficient permissions' });
    }

    req.membership = membership;
    next();
  } catch (err) {
    return res.status(500).json({ message: 'Role check failed' });
  }
};
