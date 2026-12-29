import jwt from 'jsonwebtoken';import User from '../models/User.js';
export default async function auth(req,res,next){
  const [scheme, token, ...extra] = (req.get('authorization') || '').trim().split(/\s+/);
  if (!token) return res.status(401).json({ code: 'AUTH_REQUIRED', message: 'Authentication required. Please log in again.' });
  if (scheme?.toLowerCase() !== 'bearer' || extra.length) return res.status(401).json({ code: 'AUTH_INVALID', message: 'Invalid authorization format. Please log in again.' });
  let payload;
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET);
  } catch (error) {
    const expired = error?.name === 'TokenExpiredError';
    return res.status(401).json({ code: expired ? 'AUTH_EXPIRED' : 'AUTH_INVALID', message: expired ? 'Your session has expired. Please log in again.' : 'Your session is invalid. Please log in again.' });
  }
  try {
    req.user = await User.findById(payload.id).select('-password');
  } catch (error) {
    return next(error);
  }
  if (!req.user) return res.status(401).json({ code: 'AUTH_INVALID', message: 'Your account could not be found. Please log in again.' });
  return next();
}
