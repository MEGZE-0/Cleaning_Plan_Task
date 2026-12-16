export class ApiError extends Error {
  constructor(public readonly statusCode: number, public readonly error: string, message: string, public readonly details?: unknown) {
    super(message);
    this.name = 'ApiError';
  }
}
export function badRequest(message: string): never { throw new ApiError(400, 'Bad Request', message); }
export function unauthorized(message = 'A valid authenticated session is required.'): never { throw new ApiError(401, 'Unauthorized', message); }
export function forbidden(message = 'You do not have permission to perform this action.'): never { throw new ApiError(403, 'Forbidden', message); }
export function notFound(message = 'The requested resource was not found.'): never { throw new ApiError(404, 'Not Found', message); }
export function conflict(message: string): never { throw new ApiError(409, 'Conflict', message); }
export function upstreamError(message = 'The identity or data service could not complete the request.'): never { throw new ApiError(502, 'Bad Gateway', message); }
