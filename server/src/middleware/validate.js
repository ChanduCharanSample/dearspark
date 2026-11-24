import { validationResult } from 'express-validator';
import { ApiError } from '../utils/ApiError.js';

/**
 * Turns express-validator chains into a single 422 response:
 *   { success:false, error:{ message, code:'VALIDATION_ERROR', details:{ field:'msg' } } }
 */
export const validate = (chains = []) => async (req, _res, next) => {
  await Promise.all(chains.map((chain) => chain.run(req)));

  const result = validationResult(req);
  if (result.isEmpty()) return next();

  const details = {};
  for (const error of result.array()) {
    const field = error.path || error.param || 'form';
    if (!details[field]) details[field] = error.msg;
  }

  next(ApiError.validation('Please check the highlighted fields.', details));
};

export default validate;
