// ==========================================
// server.js (Node.js + Express + MongoDB)
// ==========================================


const express = require('express');
const mongoose = require('mongoose');

const { randomBytes, randomUUID } = require('crypto');
const {
    AuthSession,
    SESSION_DURATION_MS,
    User,
    authenticate,
    clearSessionCookie,
    hashPassword,
    hashToken,
    requireRoles,
    setSessionCookie,
    verifyPassword,
} = require('./auth.cjs');

const app = express();
app.use(express.json({ limit: '16kb' }));
const allowedOrigins = (process.env.FRONTEND_ORIGINS || 'http://localhost:5173,http://127.0.0.1:5173')
    .split(',')
    .map(origin => origin.trim())
    .filter(Boolean);
const failedLoginAttempts = new Map();
const signupAttempts = new Map();
const loginWindowMs = 15 * 60 * 1000;
const maxLoginFailures = 10;
const signupWindowMs = 60 * 60 * 1000;
const maxSignupsPerWindow = 5;
let lastLoginCleanup = 0;
let lastSignupCleanup = 0;
app.use('/api', (req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
});
app.use('/api', (req, res, next) => {
    const origin = req.get('Origin');
    const sameOrigin = origin === `${req.protocol}://${req.get('host')}` || (process.env.VERCEL && origin === `https://${req.get('host')}`);
    if (origin && !sameOrigin && !allowedOrigins.includes(origin)) {
        return res.status(403).json({ error: 'Request origin is not allowed.' });
    }
    return next();
});
// --- Mongoose Schemas & Models ---

// 1. Balance Sheet Schema
const balanceSheetSchema = new mongoose.Schema({
    year: { type: Number, required: true, unique: true },
    cash: { type: Number, required: true },
    accountsReceivable: { type: Number, required: true },
    shortTermInvestments: { type: Number, required: true },
    prepaidExpenses: { type: Number, required: true },
    propertyEquipment: { type: Number, required: true },
    intangibleAssets: { type: Number, required: true },
    accountsPayable: { type: Number, required: true },
    shortTermDebt: { type: Number, required: true },
    accruedExpenses: { type: Number, required: true },
    longTermLoans: { type: Number, required: true },
    shareCapital: { type: Number, required: true },
    retainedEarnings: { type: Number, required: true },
    updatedAt: { type: Date, default: Date.now }
});
const BalanceSheet = mongoose.model('BalanceSheet', balanceSheetSchema);

const balanceSheetTransactionSchema = new mongoose.Schema({
    year: { type: Number, required: true, index: true },
    description: { type: String, required: true, maxlength: 200 },
    debitAccount: { type: String, required: true },
    creditAccount: { type: String, required: true },
    amount: { type: Number, required: true, min: 0.01 },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
}, { timestamps: true });
const BalanceSheetTransaction = mongoose.model('BalanceSheetTransaction', balanceSheetTransactionSchema);

const DEFAULT_BALANCE_SHEET = {
    year: 2026,
    cash: 1250000,
    accountsReceivable: 850000,
    shortTermInvestments: 400000,
    prepaidExpenses: 100000,
    propertyEquipment: 1800000,
    intangibleAssets: 600000,
    accountsPayable: 650000,
    shortTermDebt: 350000,
    accruedExpenses: 200000,
    longTermLoans: 1300000,
    shareCapital: 1500000,
    retainedEarnings: 1000000
};
const BALANCE_SHEET_ACCOUNTS = new Set([
    'cash',
    'accountsReceivable',
    'shortTermInvestments',
    'prepaidExpenses',
    'propertyEquipment',
    'intangibleAssets',
    'accountsPayable',
    'shortTermDebt',
    'accruedExpenses',
    'longTermLoans',
    'shareCapital',
    'retainedEarnings',
]);
const ASSET_ACCOUNTS = new Set([
    'cash',
    'accountsReceivable',
    'shortTermInvestments',
    'prepaidExpenses',
    'propertyEquipment',
    'intangibleAssets',
]);

function isValidBalanceSheetYear(value) {
    const year = Number(value);
    return Number.isInteger(year) && year >= 1900 && year <= 2100;
}

function getBalanceSheetTotals(bs) {
    const currentAssets = bs.cash + bs.accountsReceivable + bs.shortTermInvestments + bs.prepaidExpenses;
    const nonCurrentAssets = bs.propertyEquipment + bs.intangibleAssets;
    const totalAssets = currentAssets + nonCurrentAssets;
    const currentLiabilities = bs.accountsPayable + bs.shortTermDebt + bs.accruedExpenses;
    const nonCurrentLiabilities = bs.longTermLoans;
    const totalLiabilities = currentLiabilities + nonCurrentLiabilities;
    const totalEquity = bs.shareCapital + bs.retainedEarnings;
    return {
        currentAssets,
        nonCurrentAssets,
        totalAssets,
        currentLiabilities,
        nonCurrentLiabilities,
        totalLiabilities,
        totalEquity,
        isBalanced: Math.abs(totalAssets - (totalLiabilities + totalEquity)) < 0.01,
        ratios: {
            currentRatio: currentLiabilities > 0 ? currentAssets / currentLiabilities : 0,
            quickRatio: currentLiabilities > 0 ? (bs.cash + bs.accountsReceivable + bs.shortTermInvestments) / currentLiabilities : 0,
            workingCapital: currentAssets - currentLiabilities,
            debtToEquity: totalEquity > 0 ? (totalLiabilities / totalEquity) * 100 : 0,
            equityRatio: totalAssets > 0 ? (totalEquity / totalAssets) * 100 : 0,
        },
    };
}

// 2. Partner Channel Schema (M-Pesa, EcoCash, Nedbank, X Payments)
const partnerChannelSchema = new mongoose.Schema({
    partnerName: { type: String, required: true },
    transactionCount: { type: Number, required: true },
    grossVolumeLSL: { type: Number, required: true },
    feeRate: { type: Number, required: true },
    successRate: { type: Number, required: true },
    settlementSpeed: { type: String, required: true },
    currencyType: { type: String, default: 'Local (LSL)' }
});
const PartnerChannel = mongoose.model('PartnerChannel', partnerChannelSchema);

const customerPaymentSchema = new mongoose.Schema({
    reference: { type: String, required: true, unique: true },
    partnerChannelId: { type: mongoose.Schema.Types.ObjectId, ref: 'PartnerChannel', required: true },
    customerUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true },
    partnerName: { type: String, required: true },
    amountLSL: { type: Number, required: true, min: 0 },
    feeAmountLSL: { type: Number, required: true, min: 0 },
    status: { type: String, enum: ['simulated'], default: 'simulated' },
}, { timestamps: true });
const CustomerPayment = mongoose.model('CustomerPayment', customerPaymentSchema);

// --- REST API Endpoints ---

app.post('/api/auth/signup', async (req, res) => {
    try {
        const now = Date.now();
        const attemptKey = req.ip;
        if (now - lastSignupCleanup >= signupWindowMs) {
            for (const [key, signupAttempt] of signupAttempts) {
                if (signupAttempt.resetAt <= now) signupAttempts.delete(key);
            }
            lastSignupCleanup = now;
        }

        let attempt = signupAttempts.get(attemptKey);
        if (attempt?.resetAt <= now) {
            signupAttempts.delete(attemptKey);
            attempt = undefined;
        }
        if (attempt?.count >= maxSignupsPerWindow) {
            res.set('Retry-After', String(Math.ceil((attempt.resetAt - now) / 1000)));
            return res.status(429).json({ error: 'Too many sign-up attempts. Try again later.' });
        }
        const currentAttempt = attempt || { count: 0, resetAt: now + signupWindowMs };
        currentAttempt.count += 1;
        signupAttempts.set(attemptKey, currentAttempt);

        const name = String(req.body?.name || '').trim();
        const email = String(req.body?.email || '').trim().toLowerCase();
        const password = String(req.body?.password || '');
        if (!name || name.length > 100 || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            return res.status(400).json({ error: 'Enter your name and a valid email address.' });
        }
        if (!password) {
            return res.status(400).json({ error: 'Enter a password.' });
        }
        if (await User.exists({ email })) {
            return res.status(409).json({ error: 'An account with that email already exists.' });
        }

        let user;
        try {
            user = await User.create({
                name,
                email,
                passwordHash: await hashPassword(password),
                role: 'customer',
            });
        } catch (error) {
            if (error.code === 11000) {
                return res.status(409).json({ error: 'An account with that email already exists.' });
            }
            throw error;
        }

        const token = randomBytes(32).toString('base64url');
        await AuthSession.create({
            tokenHash: hashToken(token),
            userId: user._id,
            expiresAt: new Date(Date.now() + SESSION_DURATION_MS),
        });
        setSessionCookie(res, token);
        return res.status(201).json({
            user: { id: user._id, name: user.name, email: user.email, role: user.role },
        });
    } catch (error) {
        console.error('Error creating customer account:', error);
        return res.status(500).json({ error: 'Could not create your account. Please try again.' });
    }
});

app.post('/api/auth/login', async (req, res) => {
    try {
        const email = String(req.body?.email || '').trim().toLowerCase();
        const password = String(req.body?.password || '');
        if (!email || email.length > 254 || !password) {
            return res.status(400).json({ error: 'Enter your email and password.' });
        }

        const now = Date.now();
        const attemptKey = `${req.ip}:${email}`;
        if (now - lastLoginCleanup >= loginWindowMs) {
            for (const [key, loginAttempt] of failedLoginAttempts) {
                if (loginAttempt.resetAt <= now) failedLoginAttempts.delete(key);
            }
            lastLoginCleanup = now;
        }
        let attempt = failedLoginAttempts.get(attemptKey);
        if (attempt?.resetAt <= now) {
            failedLoginAttempts.delete(attemptKey);
            attempt = undefined;
        }
        if (attempt?.count >= maxLoginFailures) {
            res.set('Retry-After', String(Math.ceil((attempt.resetAt - now) / 1000)));
            return res.status(429).json({ error: 'Too many sign-in attempts. Try again later.' });
        }

        const user = await User.findOne({ email }).select('+passwordHash');
        if (!user || !user.active || !(await verifyPassword(password, user.passwordHash))) {
            const currentAttempt = failedLoginAttempts.get(attemptKey) || { count: 0, resetAt: now + loginWindowMs };
            currentAttempt.count += 1;
            failedLoginAttempts.set(attemptKey, currentAttempt);
            return res.status(401).json({ error: 'Email or password is incorrect.' });
        }
        failedLoginAttempts.delete(attemptKey);

        const token = randomBytes(32).toString('base64url');
        await AuthSession.create({
            tokenHash: hashToken(token),
            userId: user._id,
            expiresAt: new Date(Date.now() + SESSION_DURATION_MS),
        });
        setSessionCookie(res, token);
        return res.json({
            user: { id: user._id, name: user.name, email: user.email, role: user.role },
        });
    } catch (error) {
        console.error('Error signing in:', error);
        return res.status(500).json({ error: 'Could not sign in. Please try again.' });
    }
});

app.post('/api/auth/logout', async (req, res) => {
    try {
        const token = (req.get('Cookie') || '').split(';')
            .map(cookie => cookie.trim())
            .find(cookie => cookie.startsWith('pl_session='));
        if (token) {
            await AuthSession.deleteOne({ tokenHash: hashToken(decodeURIComponent(token.slice('pl_session='.length))) });
        }
        clearSessionCookie(res);
        return res.json({ message: 'Signed out.' });
    } catch (error) {
        console.error('Error signing out:', error);
        return res.status(500).json({ error: 'Could not sign out. Please try again.' });
    }
});

app.use('/api', authenticate);

app.get('/api/auth/me', (req, res) => {
    res.json({
        user: { id: req.user._id, name: req.user.name, email: req.user.email, role: req.user.role },
    });
});

app.post('/api/auth/change-password', async (req, res) => {
    try {
        const currentPassword = String(req.body?.currentPassword || '');
        const newPassword = String(req.body?.newPassword || '');
        if (!newPassword) {
            return res.status(400).json({ error: 'Enter a new password.' });
        }

        const account = await User.findById(req.user._id).select('+passwordHash');
        if (!account || !(await verifyPassword(currentPassword, account.passwordHash))) {
            return res.status(400).json({ error: 'The current password is incorrect.' });
        }
        account.passwordHash = await hashPassword(newPassword);
        await account.save();

        await AuthSession.deleteMany({ userId: account._id });
        const token = randomBytes(32).toString('base64url');
        await AuthSession.create({
            tokenHash: hashToken(token),
            userId: account._id,
            expiresAt: new Date(Date.now() + SESSION_DURATION_MS),
        });
        setSessionCookie(res, token);
        return res.json({ message: 'Password updated. Other active sessions have been signed out.' });
    } catch (error) {
        console.error('Error changing password:', error);
        return res.status(500).json({ error: 'Could not change the password. Please try again.' });
    }
});

app.get('/api/admin/users', requireRoles('it'), async (req, res) => {
    try {
        const users = await User.find().select('name email role active createdAt').sort({ createdAt: -1 }).lean();
        return res.json(users);
    } catch (error) {
        console.error('Error loading users:', error);
        return res.status(500).json({ error: 'Could not load user accounts.' });
    }
});

app.post('/api/admin/users', requireRoles('it'), async (req, res) => {
    try {
        const name = String(req.body?.name || '').trim();
        const email = String(req.body?.email || '').trim().toLowerCase();
        const password = String(req.body?.password || '');
        const role = String(req.body?.role || '');
        const allowedRoles = ['executive', 'finance', 'operations', 'it', 'customer'];
        if (!name || name.length > 100 || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            return res.status(400).json({ error: 'Enter a name and a valid email address.' });
        }
        if (!allowedRoles.includes(role)) {
            return res.status(400).json({ error: 'Select a valid account role.' });
        }
        if (!password) {
            return res.status(400).json({ error: 'Enter a password.' });
        }
        if (await User.exists({ email })) {
            return res.status(409).json({ error: 'An account with that email already exists.' });
        }
        const user = await User.create({ name, email, role, passwordHash: await hashPassword(password) });
        return res.status(201).json({
            user: { id: user._id, name: user.name, email: user.email, role: user.role, active: user.active },
        });
    } catch (error) {
        console.error('Error creating user:', error);
        return res.status(500).json({ error: 'Could not create the user account.' });
    }
});

app.patch('/api/admin/users/:userId', requireRoles('it'), async (req, res) => {
    try {
        const { userId } = req.params;
        if (!mongoose.isValidObjectId(userId)) {
            return res.status(400).json({ error: 'Select a valid user account.' });
        }
        if (String(req.user._id) === userId) {
            return res.status(400).json({ error: 'Your own role cannot be changed here.' });
        }

        const requestedRole = String(req.body?.role || '');
        const active = req.body?.active;
        const allowedRoles = ['executive', 'finance', 'operations', 'it', 'customer'];
        if (!allowedRoles.includes(requestedRole) || typeof active !== 'boolean') {
            return res.status(400).json({ error: 'Select a valid role and account status.' });
        }

        const account = await User.findById(userId);
        if (!account) {
            return res.status(404).json({ error: 'The user account was not found.' });
        }
        if (account.role === 'it' && (requestedRole !== 'it' || !active)) {
            const activeItAdmins = await User.countDocuments({ role: 'it', active: true });
            if (activeItAdmins <= 1) {
                return res.status(400).json({ error: 'At least one active IT administrator must remain.' });
            }
        }

        account.role = requestedRole;
        account.active = active;
        await account.save();
        if (!active) await AuthSession.deleteMany({ userId: account._id });
        return res.json({
            user: { id: account._id, name: account.name, email: account.email, role: account.role, active: account.active },
        });
    } catch (error) {
        console.error('Error updating user account:', error);
        return res.status(500).json({ error: 'Could not update the user account.' });
    }
});

app.post('/api/admin/users/:userId/reset-password', requireRoles('it'), async (req, res) => {
    try {
        const { userId } = req.params;
        if (!mongoose.isValidObjectId(userId)) {
            return res.status(400).json({ error: 'Select a valid user account.' });
        }
        if (String(req.user._id) === userId) {
            return res.status(400).json({ error: 'Use Change your password to update your own credentials.' });
        }

        const password = String(req.body?.password || '');
        if (!password) {
            return res.status(400).json({ error: 'Enter a password.' });
        }

        const account = await User.findById(userId);
        if (!account) {
            return res.status(404).json({ error: 'The user account was not found.' });
        }
        account.passwordHash = await hashPassword(password);
        await account.save();
        await AuthSession.deleteMany({ userId: account._id });
        return res.json({ message: 'Password reset. The user must sign in again using the new password.' });
    } catch (error) {
        console.error('Error resetting user password:', error);
        return res.status(500).json({ error: 'Could not reset the user password.' });
    }
});

app.get('/api/balancesheet/years', async (req, res) => {
    if (!['executive', 'finance', 'operations', 'it'].includes(req.user.role)) {
        return res.status(403).json({ error: 'You do not have permission to view financial statements.' });
    }
    try {
        if (!await BalanceSheet.exists({})) {
            await BalanceSheet.create(DEFAULT_BALANCE_SHEET);
        }
        const years = await BalanceSheet.find({}, { year: 1, _id: 0 }).sort({ year: -1 }).lean();
        return res.json(years.map(item => item.year));
    } catch (err) {
        console.error('Error loading balance sheet years:', err);
        return res.status(500).json({ error: 'Could not load balance sheet years.' });
    }
});

// Get a balance sheet and dynamically compute its financial ratios.
app.get('/api/balancesheet', async (req, res) => {
    if (!['executive', 'finance', 'operations', 'it'].includes(req.user.role)) {
        return res.status(403).json({ error: 'You do not have permission to view financial statements.' });
    }
    try {
        const requestedYear = req.query.year === undefined ? new Date().getFullYear() : Number(req.query.year);
        if (!isValidBalanceSheetYear(requestedYear)) {
            return res.status(400).json({ error: 'Choose a valid balance sheet year between 1900 and 2100.' });
        }
        let bs = await BalanceSheet.findOne({ year: requestedYear });
        if (!bs) {
            return res.status(404).json({ error: `No balance sheet exists for ${requestedYear}. Create it before viewing.` });
        }
        return res.json({
            balanceSheet: bs,
            computed: getBalanceSheetTotals(bs),
        });
    } catch (err) {
        console.error('Error loading balance sheet:', err);
        return res.status(500).json({ error: 'Could not load the balance sheet.' });
    }
});

app.post('/api/balancesheet', async (req, res) => {
    if (req.user.role !== 'finance') {
        return res.status(403).json({ error: 'Only finance administrators can create balance sheets.' });
    }
    const year = Number(req.body?.year);
    if (!isValidBalanceSheetYear(year)) {
        return res.status(400).json({ error: 'Choose a valid balance sheet year between 1900 and 2100.' });
    }
    try {
        const balanceSheet = await BalanceSheet.create({
            ...Object.fromEntries(Object.keys(DEFAULT_BALANCE_SHEET)
                .filter(key => key !== 'year')
                .map(key => [key, 0])),
            year,
        });
        return res.status(201).json({ message: `Balance sheet for ${year} created.`, balanceSheet });
    } catch (err) {
        if (err.code === 11000) {
            return res.status(409).json({ error: `A balance sheet for ${year} already exists.` });
        }
        console.error('Error creating balance sheet:', err);
        return res.status(500).json({ error: 'Could not create the balance sheet.' });
    }
});

// Update a selected year's balance sheet.
app.put('/api/balancesheet', async (req, res) => {
    if (req.user.role !== 'finance') {
        return res.status(403).json({ error: 'Only finance administrators can update the balance sheet.' });
    }
    const year = Number(req.body?.year);
    if (!isValidBalanceSheetYear(year)) {
        return res.status(400).json({ error: 'Choose a valid balance sheet year between 1900 and 2100.' });
    }
    const accountValues = {};
    for (const account of BALANCE_SHEET_ACCOUNTS) {
        const amount = Number(req.body?.[account]);
        if (!Number.isFinite(amount) || amount < 0) {
            return res.status(400).json({ error: 'Enter a valid non-negative amount for every balance sheet account.' });
        }
        accountValues[account] = amount;
    }
    try {
        const bs = await BalanceSheet.findOneAndUpdate(
            { year },
            { $set: { ...accountValues, updatedAt: new Date() } },
            { new: true, runValidators: true },
        );
        if (!bs) return res.status(404).json({ error: `No balance sheet exists for ${year}. Create it before saving.` });
        return res.json({ message: `Balance sheet for ${year} successfully updated in MongoDB!`, bs });
    } catch (err) {
        console.error('Error updating balance sheet:', err);
        return res.status(500).json({ error: 'Could not update the balance sheet.' });
    }
});

app.get('/api/balancesheet/transactions', async (req, res) => {
    if (req.user.role !== 'finance') {
        return res.status(403).json({ error: 'Only finance administrators can view balance sheet transactions.' });
    }
    const year = Number(req.query.year);
    if (!isValidBalanceSheetYear(year)) {
        return res.status(400).json({ error: 'Choose a valid transaction year between 1900 and 2100.' });
    }
    try {
        const transactions = await BalanceSheetTransaction.find({ year })
            .sort({ createdAt: -1 })
            .limit(100)
            .lean();
        return res.json(transactions);
    } catch (err) {
        console.error('Error loading balance sheet transactions:', err);
        return res.status(500).json({ error: 'Could not load balance sheet transactions.' });
    }
});

app.post('/api/balancesheet/transactions', async (req, res) => {
    if (req.user.role !== 'finance') {
        return res.status(403).json({ error: 'Only finance administrators can add balance sheet transactions.' });
    }
    const year = Number(req.body?.year);
    const description = String(req.body?.description || '').trim();
    const { debitAccount, creditAccount } = req.body || {};
    const amount = Number(req.body?.amount);
    const amountInCents = Math.round(amount * 100);
    if (!isValidBalanceSheetYear(year)) {
        return res.status(400).json({ error: 'Choose a valid transaction year between 1900 and 2100.' });
    }
    if (!description || description.length > 200) {
        return res.status(400).json({ error: 'Enter a transaction description of 1 to 200 characters.' });
    }
    if (!BALANCE_SHEET_ACCOUNTS.has(debitAccount) || !BALANCE_SHEET_ACCOUNTS.has(creditAccount) || debitAccount === creditAccount) {
        return res.status(400).json({ error: 'Choose different valid debit and credit accounts.' });
    }
    if (!Number.isFinite(amount) || amount <= 0 || Math.abs(amount * 100 - amountInCents) > 1e-7 || !Number.isSafeInteger(amountInCents)) {
        return res.status(400).json({ error: 'Enter a positive transaction amount with no more than two decimal places.' });
    }

    const session = await mongoose.startSession();
    try {
        let transaction;
        await session.withTransaction(async () => {
            const balanceSheet = await BalanceSheet.findOne({ year }).session(session);
            if (!balanceSheet) {
                const error = new Error(`No balance sheet exists for ${year}. Create it before adding transactions.`);
                error.statusCode = 404;
                throw error;
            }
            const amountLSL = amountInCents / 100;
            const debitChange = ASSET_ACCOUNTS.has(debitAccount) ? amountLSL : -amountLSL;
            const creditChange = ASSET_ACCOUNTS.has(creditAccount) ? -amountLSL : amountLSL;
            const negativeBalance = [
                { account: debitAccount, change: debitChange },
                { account: creditAccount, change: creditChange },
            ].find(({ account, change }) => balanceSheet[account] + change < 0);
            if (negativeBalance) {
                const currentBalance = balanceSheet[negativeBalance.account];
                const error = new Error(
                    `This transaction would make ${negativeBalance.account} negative. ` +
                    `Its current balance is M ${currentBalance.toFixed(2)}, but the transaction would reduce it by M ${(-negativeBalance.change).toFixed(2)}.`,
                );
                error.statusCode = 400;
                throw error;
            }
            await BalanceSheet.updateOne(
                { _id: balanceSheet._id },
                { $inc: { [debitAccount]: debitChange, [creditAccount]: creditChange }, $set: { updatedAt: new Date() } },
                { session },
            );
            [transaction] = await BalanceSheetTransaction.create([{
                year,
                description,
                debitAccount,
                creditAccount,
                amount: amountLSL,
                createdBy: req.user._id,
            }], { session });
        });
        return res.status(201).json({ message: 'Transaction added and balance sheet updated.', transaction });
    } catch (err) {
        console.error('Error recording balance sheet transaction:', err);
        return res.status(err.statusCode || 500).json({ error: err.statusCode ? err.message : 'Could not record the balance sheet transaction.' });
    } finally {
        await session.endSession();
    }
});

// Get Partner Channels
app.get('/api/channels', async (req, res) => {
    if (!['executive', 'finance', 'operations', 'customer'].includes(req.user.role)) {
        return res.status(403).json({ error: 'You do not have permission to view payment partners.' });
    }
    try {
        let channels = await PartnerChannel.find();
        if (channels.length === 0) {
            channels = await PartnerChannel.insertMany([
                { partnerName: 'Vodacom M-Pesa', transactionCount: 85000, grossVolumeLSL: 6200000, feeRate: 0.02, successRate: 99.95, settlementSpeed: 'Instant (120ms)' },
                { partnerName: 'Econet EcoCash', transactionCount: 62000, grossVolumeLSL: 4500000, feeRate: 0.02, successRate: 99.92, settlementSpeed: 'Instant (140ms)' },
                { partnerName: 'Nedbank Lesotho', transactionCount: 22400, grossVolumeLSL: 2850230, feeRate: 0.018, successRate: 99.99, settlementSpeed: 'Real-time (80ms)' },
                { partnerName: 'X Payments (Multi)', transactionCount: 14850, grossVolumeLSL: 1300000, feeRate: 0.025, successRate: 99.88, settlementSpeed: 'Sub-second' }
            ]);
        }
        res.json(channels);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.get('/api/customer-payments/recent', async (req, res) => {
    if (!['executive', 'finance', 'operations', 'customer'].includes(req.user.role)) {
        return res.status(403).json({ error: 'You do not have permission to view payment records.' });
    }
    try {
        const filter = req.user.role === 'customer' ? { customerUserId: req.user._id } : {};
        const payments = await CustomerPayment.find(filter)
            .sort({ createdAt: -1 })
            .limit(20)
            .select('reference partnerName amountLSL feeAmountLSL status createdAt')
            .lean();
        res.json(payments);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.post('/api/customer-payments', async (req, res) => {
    if (req.user.role !== 'customer') {
        return res.status(403).json({ error: 'Only signed-in customer accounts can submit a payment simulation.' });
    }
    const { partnerChannelId, amountLSL } = req.body || {};
    const amount = Number(amountLSL);
    const amountInCents = Math.round(amount * 100);
    const hasExtraPrecision = Number.isFinite(amount) && Math.abs(amount * 100 - amountInCents) > 1e-7;

    if (!mongoose.isValidObjectId(partnerChannelId)) {
        return res.status(400).json({ error: 'Select a valid payment partner.' });
    }
    if (!Number.isFinite(amount) || amount <= 0 || hasExtraPrecision || !Number.isSafeInteger(amountInCents)) {
        return res.status(400).json({ error: 'Enter a positive payment amount with no more than two decimal places.' });
    }

    const normalizedAmount = amountInCents / 100;
    const session = await mongoose.startSession();
    let payment;
    let netAmountLSL = 0;

    try {
        await session.withTransaction(async () => {
            const channel = await PartnerChannel.findById(partnerChannelId).session(session);
            if (!channel) {
                const error = new Error('The selected payment partner was not found.');
                error.statusCode = 404;
                throw error;
            }

            const feeAmountLSL = Math.round(normalizedAmount * channel.feeRate * 100) / 100;
            netAmountLSL = Math.round((normalizedAmount - feeAmountLSL) * 100) / 100;

            [payment] = await CustomerPayment.create([{
                reference: `PL-${randomUUID()}`,
                partnerChannelId: channel._id,
                customerUserId: req.user._id,
                partnerName: channel.partnerName,
                amountLSL: normalizedAmount,
                feeAmountLSL,
                status: 'simulated',
            }], { session });

            const update = await PartnerChannel.updateOne(
                { _id: channel._id },
                { $inc: { transactionCount: 1, grossVolumeLSL: normalizedAmount } },
                { session },
            );
            if (update.matchedCount !== 1) {
                throw new Error('The selected payment partner could not be updated.');
            }

            // Post sale to Balance Sheet (Cash & Retained Earnings)
            const year = new Date().getFullYear();
            let bs = await BalanceSheet.findOne({ year }).session(session);
            if (!bs) {
                await BalanceSheet.create([{
                    ...DEFAULT_BALANCE_SHEET,
                    year,
                    cash: DEFAULT_BALANCE_SHEET.cash + netAmountLSL,
                    retainedEarnings: DEFAULT_BALANCE_SHEET.retainedEarnings + netAmountLSL,
                    updatedAt: new Date(),
                }], { session });
            } else {
                await BalanceSheet.updateOne(
                    { _id: bs._id },
                    {
                        $inc: { cash: netAmountLSL, retainedEarnings: netAmountLSL },
                        $set: { updatedAt: new Date() },
                    },
                    { session },
                );
            }
        });

        res.status(201).json({
            message: `Simulated payment recorded. Net M ${netAmountLSL.toFixed(2)} posted to balance sheet (Cash & Retained Earnings updated).`,
            payment,
            balanceSheetImpact: {
                cashAddedLSL: netAmountLSL,
                retainedEarningsAddedLSL: netAmountLSL,
            },
        });
    } catch (err) {
        res.status(err.statusCode || 500).json({ error: err.message });
    } finally {
        await session.endSession();
    }
});

// Reuse the connection across warm function invocations.
let connectionPromise;
async function handler(req, res) {
    try {
        if (!process.env.MONGODB_URI) throw new Error('MONGODB_URI is missing');
        if (mongoose.connection.readyState !== 1) {
            if (!connectionPromise) connectionPromise = mongoose.connect(process.env.MONGODB_URI, { maxPoolSize: 10, serverSelectionTimeoutMS: 8000 }).finally(() => { connectionPromise = undefined; });
            await connectionPromise;
        }
    } catch (error) {
     console.error('Database connection failed:', error.name, error.message);
        res.statusCode = 503;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ error: 'Database unavailable. Check server configuration.' }));
        return;
    }
    return app(req, res);
}
module.exports = handler;

