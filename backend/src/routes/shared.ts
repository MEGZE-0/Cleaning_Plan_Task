import type { FastifyRequest } from 'fastify';
import { ApiError } from '../utils/errors.js';
export function currentUser(request: FastifyRequest) {
  if (!request.user) throw new ApiError(401, 'Unauthorized', 'A valid authenticated session is required.');
  return request.user;
}
export function supabaseMessage(message: string): { statusCode: number; error: string; message: string } {
  const code = message.toUpperCase();
  if (code.includes('INVALID_QR')) return { statusCode: 400, error: 'Bad Request', message: 'The QR code is invalid or no longer active.' };
  if (code.includes('STAFF_ONLY')) return { statusCode: 403, error: 'Forbidden', message: 'Only an authenticated staff member can confirm a cleaning.' };
  if (code.includes('ROOM_INACTIVE')) return { statusCode: 409, error: 'Conflict', message: 'This room is inactive.' };
  if (code.includes('NOT_ASSIGNED')) return { statusCode: 403, error: 'Forbidden', message: 'You are not assigned to an eligible cleaning occurrence for this room and time.' };
  if (code.includes('OCCURRENCE_ALREADY_COMPLETED')) return { statusCode: 409, error: 'Conflict', message: 'This scheduled occurrence has already been completed.' };
  if (code.includes('SCAN_ID_CONFLICT')) return { statusCode: 409, error: 'Conflict', message: 'This scan ID was already used with different scan data.' };
  if (code.includes('INVALID_SCAN_TIMESTAMP')) return { statusCode: 400, error: 'Bad Request', message: 'The scan timestamp is outside the accepted range.' };
  if (code.includes('AMBIGUOUS_SCHEDULE')) return { statusCode: 409, error: 'Conflict', message: 'More than one schedule matches this scan time; ask an administrator to resolve the overlap.' };
  if (code.includes('PHOTO_FORBIDDEN')) return { statusCode: 403, error: 'Forbidden', message: 'You can only attach evidence to your own scan.' };
  if (code.includes('PHOTO_ALREADY_ATTACHED')) return { statusCode: 409, error: 'Conflict', message: 'A proof photo is already attached to this cleaning record.' };
  if (code.includes('SCAN_NOT_FOUND')) return { statusCode: 404, error: 'Not Found', message: 'The cleaning record was not found.' };
  if (code.includes('INVALID_STORAGE_KEY')) return { statusCode: 400, error: 'Bad Request', message: 'The evidence storage reference is invalid.' };
  return { statusCode: 400, error: 'Bad Request', message: 'The scan could not be accepted.' };
}
export function throwRpcError(message: string, code?: string): never {
  const normalized = message.toUpperCase();
  const knownDomainFailure = ['INVALID_SCAN', 'INVALID_QR', 'ROOM_INACTIVE', 'NOT_ASSIGNED', 'OCCURRENCE_ALREADY_COMPLETED', 'SCAN_ID_CONFLICT', 'INVALID_SCAN_TIMESTAMP', 'AMBIGUOUS_SCHEDULE', 'PHOTO_FORBIDDEN', 'PHOTO_ALREADY_ATTACHED', 'SCAN_NOT_FOUND', 'INVALID_STORAGE_KEY', 'STAFF_ONLY'].some((value) => normalized.includes(value));
  if (code === '23505') {
    const mapped = supabaseMessage('OCCURRENCE_ALREADY_COMPLETED');
    throw new ApiError(mapped.statusCode, mapped.error, mapped.message);
  }
  if (code === '23514') throw new ApiError(409, 'Conflict', 'The requested update conflicts with a recorded cleaning occurrence.');
  if (code === '42501') throw new ApiError(403, 'Forbidden', 'The requested cleaning operation is not permitted.');
  if (code !== 'P0001' && !knownDomainFailure) throw new ApiError(503, 'Service Unavailable', 'The database could not complete this operation. Retry when connectivity returns.');
  const mapped = supabaseMessage(message);
  throw new ApiError(mapped.statusCode, mapped.error, mapped.message);
}
