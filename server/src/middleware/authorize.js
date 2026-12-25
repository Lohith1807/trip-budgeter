import mongoose from 'mongoose';
import { TripMember } from '../modules/members/member.model.js';
import { Trip } from '../modules/trips/trip.model.js';
import { ROLE_RANK } from '../utils/constants.js';
import { Errors } from '../utils/response.js';

/**
 * Verifies the authenticated user is an active member of `:tripId` (or custom tripId extractor)
 * and meets the required minimum role (MEMBER < ADMIN < OWNER).
 * Attaches `req.trip` and `req.membership` for downstream controllers/services.
 */
export function requireTripRole(minRole = 'MEMBER', getTripId = (req) => req.params.tripId) {
  return async (req, _res, next) => {
    try {
      const tripId = getTripId(req);
      if (!tripId || !mongoose.Types.ObjectId.isValid(tripId)) {
        return next(Errors.badRequest('Invalid trip ID'));
      }

      const [trip, membership] = await Promise.all([
        Trip.findById(tripId).lean(),
        TripMember.findOne({ tripId, userId: req.user.id }).lean(),
      ]);

      if (!trip) {
        return next(Errors.notFound('Trip not found'));
      }
      if (!membership) {
        return next(Errors.forbidden('You are not a member of this trip'));
      }
      if (ROLE_RANK[membership.role] < ROLE_RANK[minRole]) {
        return next(Errors.forbidden(`This action requires ${minRole} role or higher`));
      }

      req.trip = trip;
      req.membership = membership;
      return next();
    } catch (err) {
      return next(err);
    }
  };
}
