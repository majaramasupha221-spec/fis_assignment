const crypto = require('crypto');
const { promisify } = require('util');
const mongoose = require('mongoose');

const scrypt = promisify(crypto.scrypt);
const SESSION_DURATION_MS = 8 * 60 * 60 * 1000;
const roles = ['executive', 'finance', 'operations', 'it', 'customer'];

const userSchema = new mongoose.Schema({
    name: { type: String, required: true, trim: true, maxlength: 100 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, required: true, enum: roles },
    active: { type: Boolean, default: true },
}, { timestamps: true });

const sessionSchema = new mongoose.Schema({
    tokenHash: { type: String, required: true, unique: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    expiresAt: { type: Date, required: true, expires: 0 },
}, { timestamps: true });

const User = mongoose.models.User || mongoose.model('User', userSchema);
const AuthSession = mongoose.models.AuthSession || mongoose.model('AuthSession', sessionSchema);

function hashToken(token) {
    return crypto.createHash('sha256').update(token).digest('hex');
}

async function hashPassword(password) {
    const salt = crypto.randomBytes(16).toString('hex');
    const derivedKey = await scrypt(password, salt, 64);
    return `${salt}:${derivedKey.toString('hex')}`;
}

async function verifyPassword(password, passwordHash) {
    const [salt, storedKey] = String(passwordHash || '').split(':');
    if (!salt || !storedKey || !/^[a-f\d]{128}$/i.test(storedKey)) return false;
    const derivedKey = await scrypt(password, salt, 64);
    return crypto.timingSafeEqual(Buffer.from(storedKey, 'hex'), derivedKey);
}

function getSessionToken(req) {
    const cookies = (req.headers.cookie || '').split(';');
    const sessionCookie = cookies.map(cookie => cookie.trim()).find(cookie => cookie.startsWith('pl_session='));
    return sessionCookie ? decodeURIComponent(sessionCookie.slice('pl_session='.length)) : '';
}

function setSessionCookie(res, token) {
    const production = process.env.NODE_ENV === 'production';
    const secure = production ? '; Secure' : '';
    const sameSite = 'Strict';
    res.setHeader('Set-Cookie', `pl_session=${encodeURIComponent(token)}; HttpOnly; Path=/api; SameSite=${sameSite}; Max-Age=${SESSION_DURATION_MS / 1000}${secure}`);
}

function clearSessionCookie(res) {
    const production = process.env.NODE_ENV === 'production';
    const secure = production ? '; Secure' : '';
    const sameSite = 'Strict';
    res.setHeader('Set-Cookie', `pl_session=; HttpOnly; Path=/api; SameSite=${sameSite}; Max-Age=0${secure}`);
}

async function authenticate(req, res, next) {
    try {
        const token = getSessionToken(req);
        if (!token) return res.status(401).json({ error: 'Sign in to continue.' });
        const session = await AuthSession.findOne({ tokenHash: hashToken(token), expiresAt: { $gt: new Date() } })
            .populate('userId', 'name email role active')
            .lean();
        if (!session || !session.userId || !session.userId.active) {
            clearSessionCookie(res);
            return res.status(401).json({ error: 'Your session has expired. Sign in again.' });
        }
        req.user = session.userId;
        req.sessionId = session._id;
        return next();
    } catch (error) {
        console.error('Error validating session:', error);
        return res.status(500).json({ error: 'Could not verify your session.' });
    }
}

function requireRoles(...allowedRoles) {
    return (req, res, next) => {
        if (!req.user || !allowedRoles.includes(req.user.role)) {
            return res.status(403).json({ error: 'You do not have permission to perform this action.' });
        }
        return next();
    };
}

module.exports = {
    AuthSession,
    SESSION_DURATION_MS,
    User,
    authenticate,
    clearSessionCookie,
    hashPassword,
    hashToken,
    requireRoles,
    roles,
    setSessionCookie,
    verifyPassword,
};
