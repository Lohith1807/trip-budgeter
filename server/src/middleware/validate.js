import { Errors } from '../utils/response.js';

export function validate({ body, query, params } = {}) {
  return (req, _res, next) => {
    try {
      if (params) {
        const parsed = params.safeParse(req.params);
        if (!parsed.success) {
          return next(Errors.unprocessable('Invalid route parameters', parsed.error.flatten().fieldErrors));
        }
        req.params = parsed.data;
      }
      if (query) {
        const parsed = query.safeParse(req.query);
        if (!parsed.success) {
          return next(Errors.unprocessable('Invalid query parameters', parsed.error.flatten().fieldErrors));
        }
        req.query = parsed.data;
      }
      if (body) {
        const parsed = body.safeParse(req.body);
        if (!parsed.success) {
          return next(Errors.unprocessable('Invalid request body', parsed.error.flatten().fieldErrors));
        }
        req.body = parsed.data;
      }
      return next();
    } catch (err) {
      return next(err);
    }
  };
}
