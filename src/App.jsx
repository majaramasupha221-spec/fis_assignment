import React, { useEffect, useRef, useState } from 'react';
import axios from 'axios';
import { Bar, Doughnut } from 'react-chartjs-2';
import {
  ArcElement,
  BarElement,
  CategoryScale,
  Chart as ChartJS,
  Legend,
  LinearScale,
  Tooltip,
} from 'chart.js';
import './index.css';

ChartJS.register(ArcElement, BarElement, CategoryScale, LinearScale, Tooltip, Legend);

const API_BASE = '/api';
axios.defaults.withCredentials = true;

const roles = [
  { id: 'executive', name: 'Executive', description: 'Enterprise KPIs and financial health' },
  { id: 'finance', name: 'Finance admin', description: 'Balance sheet and financial ratios' },
  { id: 'operations', name: 'Operational manager', description: 'Payment partners and transaction performance' },
  { id: 'it', name: 'IT admin', description: 'Infrastructure, security and system operations' },
  { id: 'customer', name: 'Customer', description: 'Choose a payment partner and simulate a payment' },
];

const assignableRoles = roles;

const accountGroups = [
  {
    title: 'Current assets',
    fields: [
      ['cash', 'Cash & equivalents'],
      ['accountsReceivable', 'Accounts receivable'],
      ['shortTermInvestments', 'Short-term investments'],
      ['prepaidExpenses', 'Prepaid expenses'],
    ],
  },
  {
    title: 'Non-current assets',
    fields: [
      ['propertyEquipment', 'Property & equipment'],
      ['intangibleAssets', 'Intangible assets'],
    ],
  },
  {
    title: 'Current liabilities',
    fields: [
      ['accountsPayable', 'Accounts payable'],
      ['shortTermDebt', 'Short-term debt'],
      ['accruedExpenses', 'Accrued expenses'],
    ],
  },
  {
    title: 'Non-current liabilities',
    fields: [['longTermLoans', 'Long-term loans']],
  },
  {
    title: 'Equity',
    fields: [
      ['shareCapital', 'Share capital'],
      ['retainedEarnings', 'Retained earnings'],
    ],
  },
];

const money = value => `M ${Number(value || 0).toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
const percentage = value => `${Number(value || 0).toFixed(2)}%`;

function getErrorMessage(error, fallback) {
  if (error.response) {
    const detail = error.response.data?.error || error.response.statusText;
    return `Backend returned ${error.response.status}${detail ? `: ${detail}` : '.'}`;
  }
  if (error.request) {
    return `Could not reach the API at ${API_BASE}. Check the MongoDB environment variable and deployment logs.`;
  }
  return error.message || fallback;
}

function downloadCsv(filename, rows) {
  const csv = rows.map(row => row.map(value => `"${String(value ?? '').replace(/"/g, '""')}"`).join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function downloadJson(filename, data) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json;charset=utf-8;' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function MetricCard({ label, value, note, tone = 'brand' }) {
  const toneClasses = {
    brand: 'text-brand-600',
    indigo: 'text-brand-600',
    emerald: 'text-emerald-700',
    red: 'text-red-700',
    sky: 'text-sky-700',
    amber: 'text-amber-700',
  };
  return (
    <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">{label}</p>
      <p className={`mt-3 text-2xl font-bold ${toneClasses[tone]}`}>{value}</p>
      <p className="mt-2 text-sm text-slate-500">{note}</p>
    </article>
  );
}

function PasswordChangeForm({ onUnauthorized }) {
  const [passwords, setPasswords] = useState({ currentPassword: '', newPassword: '', confirmation: '' });
  const [notice, setNotice] = useState('');
  const [saving, setSaving] = useState(false);

  const handleSubmit = async event => {
    event.preventDefault();
    if (passwords.newPassword !== passwords.confirmation) {
      setNotice('The new passwords do not match.');
      return;
    }
    setSaving(true);
    setNotice('');
    try {
      const response = await axios.post(`${API_BASE}/auth/change-password`, {
        currentPassword: passwords.currentPassword,
        newPassword: passwords.newPassword,
      });
      setNotice(response.data.message);
      setPasswords({ currentPassword: '', newPassword: '', confirmation: '' });
    } catch (requestError) {
      console.error('Error changing password:', requestError);
      if (requestError.response?.status === 401) onUnauthorized();
      setNotice(getErrorMessage(requestError, 'Could not change the password.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <h2 className="font-bold text-slate-900">Change your password</h2>
      <p className="mt-1 text-sm text-slate-500">Changing your password signs out other active sessions.</p>
      {notice && <p role="status" className={`mt-4 rounded-xl border p-3 text-sm ${notice.startsWith('Could not') || notice.startsWith('Backend returned') || notice.includes('incorrect') || notice.includes('do not match') ? 'border-red-200 bg-red-50 text-red-800' : 'border-emerald-200 bg-emerald-50 text-emerald-800'}`}>{notice}</p>}
      <form onSubmit={handleSubmit} className="mt-4 grid gap-4 md:grid-cols-3">
        <label className="text-sm font-semibold text-slate-700">
          Current password
          <input required type="password" autoComplete="current-password" value={passwords.currentPassword} onChange={event => setPasswords(current => ({ ...current, currentPassword: event.target.value }))} className="mt-2 w-full rounded-xl border border-slate-300 px-3 py-2.5 font-normal" />
        </label>
        <label className="text-sm font-semibold text-slate-700">
          New password
          <input required maxLength="128" type="password" autoComplete="new-password" value={passwords.newPassword} onChange={event => setPasswords(current => ({ ...current, newPassword: event.target.value }))} className="mt-2 w-full rounded-xl border border-slate-300 px-3 py-2.5 font-normal" />
        </label>
        <label className="text-sm font-semibold text-slate-700">
          Confirm new password
          <input required maxLength="128" type="password" autoComplete="new-password" value={passwords.confirmation} onChange={event => setPasswords(current => ({ ...current, confirmation: event.target.value }))} className="mt-2 w-full rounded-xl border border-slate-300 px-3 py-2.5 font-normal" />
        </label>
        <button type="submit" disabled={saving} className="rounded-xl bg-slate-800 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-900 disabled:cursor-wait disabled:opacity-60 md:col-span-3 md:justify-self-end">
          {saving ? 'Updating…' : 'Update password'}
        </button>
      </form>
    </section>
  );
}

export default function App() {
  const [user, setUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authError, setAuthError] = useState('');
  const [authMode, setAuthMode] = useState('login');
  const [signupName, setSignupName] = useState('');
  const [signupPasswordConfirm, setSignupPasswordConfirm] = useState('');
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginSubmitting, setLoginSubmitting] = useState(false);
  const [adminUsers, setAdminUsers] = useState([]);
  const [adminUsersError, setAdminUsersError] = useState('');
  const [adminUsersNotice, setAdminUsersNotice] = useState('');
  const [accountEdits, setAccountEdits] = useState({});
  const [accountActionId, setAccountActionId] = useState('');
  const [newUser, setNewUser] = useState({ name: '', email: '', role: 'customer', password: '' });
  const [createUserMessage, setCreateUserMessage] = useState('');
  const [creatingUser, setCreatingUser] = useState(false);
  const [data, setData] = useState(null);
  const [channels, setChannels] = useState([]);
  const [recentPayments, setRecentPayments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [channelsLoading, setChannelsLoading] = useState(false);
  const [paymentsLoading, setPaymentsLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [channelsError, setChannelsError] = useState('');
  const [paymentsError, setPaymentsError] = useState('');
  const [editMode, setEditMode] = useState(false);
  const [formData, setFormData] = useState({});
  const [saving, setSaving] = useState(false);
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear());
  const [balanceSheetYears, setBalanceSheetYears] = useState([]);
  const [newBalanceSheetYear, setNewBalanceSheetYear] = useState('');
  const [creatingBalanceSheet, setCreatingBalanceSheet] = useState(false);
  const [transactions, setTransactions] = useState([]);
  const [transactionsLoading, setTransactionsLoading] = useState(false);
  const [transactionForm, setTransactionForm] = useState({
    description: '',
    debitAccount: 'cash',
    creditAccount: 'retainedEarnings',
    amount: '',
  });
  const [savingTransaction, setSavingTransaction] = useState(false);
  const [transactionMessage, setTransactionMessage] = useState('');
  const [customerAmount, setCustomerAmount] = useState('');
  const [selectedChannelId, setSelectedChannelId] = useState('');
  const [customerSubmitting, setCustomerSubmitting] = useState(false);
  const [paymentNotice, setPaymentNotice] = useState(null);
  const [latestPayment, setLatestPayment] = useState(null);
  const [message, setMessage] = useState('');
  const [lastUpdated, setLastUpdated] = useState(null);
  const editModeRef = useRef(editMode);
  const selectedYearRef = useRef(selectedYear);

  useEffect(() => {
    editModeRef.current = editMode;
  }, [editMode]);

  const role = user?.role;
  const expireSession = requestError => {
    if (requestError.response?.status !== 401) return false;
    setUser(null);
    setData(null);
    setChannels([]);
    setRecentPayments([]);
    setAdminUsers([]);
    setAuthMode('login');
    setLoginPassword('');
    return true;
  };

  const handleCreateBalanceSheet = async event => {
    event.preventDefault();
    const year = Number(newBalanceSheetYear);
    if (!Number.isInteger(year) || year < 1900 || year > 2100) {
      setMessage('Enter a valid financial year between 1900 and 2100.');
      return;
    }
    setCreatingBalanceSheet(true);
    setMessage('');
    try {
      const response = await axios.post(`${API_BASE}/balancesheet`, { year });
      const years = [...new Set([year, ...balanceSheetYears])].sort((a, b) => b - a);
      setBalanceSheetYears(years);
      setNewBalanceSheetYear('');
      selectedYearRef.current = year;
      setSelectedYear(year);
      setEditMode(false);
      setMessage(response.data.message);
    } catch (requestError) {
      if (requestedYear !== selectedYearRef.current) return;
      if (expireSession(requestError)) return;
      console.error('Error creating balance sheet:', requestError);
      setMessage(getErrorMessage(requestError, 'Could not create the balance sheet.'));
    } finally {
      setCreatingBalanceSheet(false);
    }
  };

  const handleAddBalanceSheetTransaction = async event => {
    event.preventDefault();
    const amount = Number(transactionForm.amount);
    if (!transactionForm.description.trim() || !Number.isFinite(amount) || amount <= 0) {
      setTransactionMessage('Enter a description and a transaction amount greater than zero.');
      return;
    }
    setSavingTransaction(true);
    setTransactionMessage('');
    try {
      const response = await axios.post(`${API_BASE}/balancesheet/transactions`, {
        ...transactionForm,
        year: selectedYear,
        amount,
      });
      setTransactionForm(current => ({ ...current, description: '', amount: '' }));
      setTransactionMessage(response.data.message);
      await Promise.all([
        fetchBalanceSheet(),
        fetchBalanceSheetTransactions(),
      ]);
    } catch (requestError) {
      if (expireSession(requestError)) return;
      console.error('Error adding balance sheet transaction:', requestError);
      setTransactionMessage(getErrorMessage(requestError, 'Could not add the balance sheet transaction.'));
    } finally {
      setSavingTransaction(false);
    }
  };

  useEffect(() => {
    let active = true;
    axios.get(`${API_BASE}/auth/me`)
      .then(response => {
        if (active) setUser(response.data.user);
      })
      .catch(requestError => {
        if (active && requestError.response?.status !== 401) {
          setAuthError(getErrorMessage(requestError, 'Could not verify your sign-in.'));
        }
      })
      .finally(() => {
        if (active) setAuthLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleLogin = async event => {
    event.preventDefault();
    setLoginSubmitting(true);
    setAuthError('');
    try {
      const response = await axios.post(`${API_BASE}/auth/login`, {
        email: loginEmail,
        password: loginPassword,
      });
      setUser(response.data.user);
      setLoginPassword('');
    } catch (requestError) {
      console.error('Error signing in:', requestError);
      setAuthError(getErrorMessage(requestError, 'Could not sign in.'));
    } finally {
      setLoginSubmitting(false);
    }
  };

  const handleSignup = async event => {
    event.preventDefault();
    if (loginPassword !== signupPasswordConfirm) {
      setAuthError('The passwords do not match.');
      return;
    }

    setLoginSubmitting(true);
    setAuthError('');
    try {
      const response = await axios.post(`${API_BASE}/auth/signup`, {
        name: signupName,
        email: loginEmail,
        password: loginPassword,
      });
      setUser(response.data.user);
      setLoginPassword('');
      setSignupPasswordConfirm('');
    } catch (requestError) {
      console.error('Error creating customer account:', requestError);
      setAuthError(getErrorMessage(requestError, 'Could not create your account.'));
    } finally {
      setLoginSubmitting(false);
    }
  };

  const handleLogout = async () => {
    setAuthError('');
    try {
      await axios.post(`${API_BASE}/auth/logout`);
      setUser(null);
      setData(null);
      setChannels([]);
      setRecentPayments([]);
      setAdminUsers([]);
      setAuthMode('login');
      setLoginPassword('');
    } catch (requestError) {
      console.error('Error signing out:', requestError);
      setAuthError(getErrorMessage(requestError, 'Could not sign out.'));
    }
  };

  const fetchBalanceSheet = async ({ showLoading = false } = {}) => {
    if (showLoading) setLoading(true);
    setError('');
    const requestedYear = selectedYear;
    try {
      const response = await axios.get(`${API_BASE}/balancesheet`, { params: { year: requestedYear } });
      if (requestedYear !== selectedYearRef.current) return;
      setData(response.data);
      if (!editModeRef.current) setFormData(response.data.balanceSheet);
      setLastUpdated(response.data.balanceSheet.updatedAt || new Date().toISOString());
    } catch (requestError) {
      if (expireSession(requestError)) return;
      console.error('Error loading balance sheet:', requestError);
      setError(getErrorMessage(requestError, 'An unexpected error occurred while loading the dashboard.'));
    } finally {
      if (showLoading) setLoading(false);
    }
  };

  const fetchBalanceSheetYears = async () => {
    try {
      const response = await axios.get(`${API_BASE}/balancesheet/years`);
      const years = response.data;
      setBalanceSheetYears(years);
      if (years.length) {
        setSelectedYear(current => {
          const nextYear = years.includes(current) ? current : years[0];
          selectedYearRef.current = nextYear;
          return nextYear;
        });
      }
    } catch (requestError) {
      if (expireSession(requestError)) return;
      console.error('Error loading balance sheet years:', requestError);
      setError(getErrorMessage(requestError, 'Could not load balance sheet years.'));
    }
  };

  const fetchBalanceSheetTransactions = async () => {
    if (role !== 'finance') return;
    setTransactionsLoading(true);
    const requestedYear = selectedYear;
    try {
      const response = await axios.get(`${API_BASE}/balancesheet/transactions`, { params: { year: requestedYear } });
      if (requestedYear !== selectedYearRef.current) return;
      setTransactions(response.data);
    } catch (requestError) {
      if (requestedYear !== selectedYearRef.current) return;
      if (expireSession(requestError)) return;
      console.error('Error loading balance sheet transactions:', requestError);
      setTransactionMessage(getErrorMessage(requestError, 'Could not load balance sheet transactions.'));
    } finally {
      setTransactionsLoading(false);
    }
  };

  const fetchChannels = async ({ showLoading = false } = {}) => {
    if (showLoading) setChannelsLoading(true);
    setChannelsError('');
    try {
      const response = await axios.get(`${API_BASE}/channels`);
      setChannels(response.data);
    } catch (requestError) {
      if (expireSession(requestError)) return;
      console.error('Error loading partner channels:', requestError);
      setChannelsError(getErrorMessage(requestError, 'An unexpected error occurred while loading partner channels.'));
    } finally {
      if (showLoading) setChannelsLoading(false);
    }
  };

  const fetchRecentPayments = async () => {
    setPaymentsLoading(true);
    setPaymentsError('');
    try {
      const response = await axios.get(`${API_BASE}/customer-payments/recent`);
      setRecentPayments(response.data);
    } catch (requestError) {
      if (expireSession(requestError)) return;
      console.error('Error loading recent customer payments:', requestError);
      setPaymentsError(getErrorMessage(requestError, 'Could not load recent customer payments.'));
    } finally {
      setPaymentsLoading(false);
    }
  };

  const fetchAdminUsers = async () => {
    setAdminUsersError('');
    try {
      const response = await axios.get(`${API_BASE}/admin/users`);
      setAdminUsers(response.data);
    } catch (requestError) {
      if (expireSession(requestError)) return;
      console.error('Error loading user accounts:', requestError);
      setAdminUsersError(getErrorMessage(requestError, 'Could not load user accounts.'));
    }
  };

  const getAccountEdit = account => accountEdits[account._id] || {
    role: account.role,
    active: account.active,
    password: '',
  };

  const updateAccountEdit = (account, field, value) => {
    setAccountEdits(current => ({
      ...current,
      [account._id]: { ...getAccountEdit(account), [field]: value },
    }));
  };

  const handleUpdateAccount = async account => {
    const edit = getAccountEdit(account);
    setAccountActionId(account._id);
    setAdminUsersNotice('');
    setAdminUsersError('');
    try {
      const response = await axios.patch(`${API_BASE}/admin/users/${account._id}`, {
        role: edit.role,
        active: edit.active,
      });
      setAdminUsers(current => current.map(item => item._id === account._id ? { ...item, ...response.data.user } : item));
      setAccountEdits(current => ({ ...current, [account._id]: { ...edit, role: response.data.user.role, active: response.data.user.active } }));
      setAdminUsersNotice(`Updated access for ${account.email}.`);
    } catch (requestError) {
      if (expireSession(requestError)) return;
      console.error('Error updating user access:', requestError);
      setAdminUsersError(getErrorMessage(requestError, 'Could not update user access.'));
    } finally {
      setAccountActionId('');
    }
  };

  const handleResetAccountPassword = async account => {
    const edit = getAccountEdit(account);
    if (!edit.password || edit.password.length > 128) {
      setAdminUsersError('Set a temporary password (up to 128 characters) before resetting credentials.');
      return;
    }
    setAccountActionId(account._id);
    setAdminUsersNotice('');
    setAdminUsersError('');
    try {
      const response = await axios.post(`${API_BASE}/admin/users/${account._id}/reset-password`, {
        password: edit.password,
      });
      setAccountEdits(current => ({ ...current, [account._id]: { ...edit, password: '' } }));
      setAdminUsersNotice(`${response.data.message} Share the temporary password securely with ${account.email}.`);
    } catch (requestError) {
      if (expireSession(requestError)) return;
      console.error('Error resetting user credentials:', requestError);
      setAdminUsersError(getErrorMessage(requestError, 'Could not reset the user password.'));
    } finally {
      setAccountActionId('');
    }
  };

  const handleCreateUser = async event => {
    event.preventDefault();
    setCreatingUser(true);
    setCreateUserMessage('');
    try {
      await axios.post(`${API_BASE}/admin/users`, newUser);
      setCreateUserMessage('Account created. Give the sign-in details to the user securely.');
      setNewUser({ name: '', email: '', role: 'customer', password: '' });
      await fetchAdminUsers();
    } catch (requestError) {
      if (expireSession(requestError)) return;
      console.error('Error creating user account:', requestError);
      setCreateUserMessage(getErrorMessage(requestError, 'Could not create the user account.'));
    } finally {
      setCreatingUser(false);
    }
  };

  const refreshAll = async ({ showIndicator = true } = {}) => {
    if (showIndicator) setRefreshing(true);
    try {
      const requests = [];
      if (['executive', 'finance', 'operations', 'it'].includes(role)) requests.push(fetchBalanceSheet());
      if (role === 'finance') requests.push(fetchBalanceSheetTransactions());
      if (['executive', 'finance', 'operations', 'customer'].includes(role)) requests.push(fetchChannels());
      if (['executive', 'finance', 'operations', 'customer'].includes(role)) requests.push(fetchRecentPayments());
      if (role === 'it') requests.push(fetchAdminUsers());
      await Promise.all(requests);
    } finally {
      if (showIndicator) setRefreshing(false);
    }
  };

  useEffect(() => {
    if (!user) return undefined;
    if (['executive', 'finance', 'operations', 'it'].includes(user.role)) {
      fetchBalanceSheet({ showLoading: true });
      fetchBalanceSheetYears();
      if (user.role === 'finance') fetchBalanceSheetTransactions();
    } else {
      setLoading(false);
    }
    if (['executive', 'finance', 'operations', 'customer'].includes(user.role)) {
      fetchChannels({ showLoading: true });
      fetchRecentPayments();
    }
    if (user.role === 'it') fetchAdminUsers();

    const refreshVisibleData = () => {
      if (document.visibilityState === 'visible') refreshAll({ showIndicator: false });
    };
    const intervalId = window.setInterval(refreshVisibleData, 15000);
    window.addEventListener('focus', refreshVisibleData);

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('focus', refreshVisibleData);
    };
  }, [user?.id, selectedYear]);

  useEffect(() => {
    if (channels.length && !channels.some(channel => channel._id === selectedChannelId)) {
      setSelectedChannelId(channels[0]._id);
    }
  }, [channels, selectedChannelId]);

  const handleAccountChange = event => {
    const { name, value } = event.target;
    setFormData(current => ({ ...current, [name]: value === '' ? '' : Number(value) }));
  };

  const handleSaveBalanceSheet = async event => {
    event.preventDefault();
    const hasInvalidValue = accountGroups.some(group =>
      group.fields.some(([key]) => !Number.isFinite(Number(formData[key])) || Number(formData[key]) < 0),
    );
    if (hasInvalidValue) {
      setMessage('Enter a valid non-negative number for every account before saving.');
      return;
    }

    setSaving(true);
    setMessage('');
    try {
      const response = await axios.put(`${API_BASE}/balancesheet`, { ...formData, year: selectedYear });
      setMessage(response.data.message || 'Balance sheet updated successfully.');
      setEditMode(false);
      await refreshAll({ showIndicator: false });
    } catch (requestError) {
      if (expireSession(requestError)) return;
      console.error('Error updating balance sheet:', requestError);
      setMessage(`Could not save changes: ${getErrorMessage(requestError, 'Unexpected error.')}`);
    } finally {
      setSaving(false);
    }
  };

  const handleCustomerPayment = async event => {
    event.preventDefault();
    const amount = Number(customerAmount);
    if (!selectedChannelId || !Number.isFinite(amount) || amount <= 0) {
      setPaymentNotice({ type: 'error', text: 'Choose a payment partner and enter an amount greater than zero.' });
      return;
    }

    setCustomerSubmitting(true);
    setPaymentNotice(null);
    try {
      const response = await axios.post(`${API_BASE}/customer-payments`, {
        partnerChannelId: selectedChannelId,
        amountLSL: amount,
      });
      setLatestPayment(response.data.payment);
      setPaymentNotice({ type: 'success', text: `Saved to MongoDB. ${response.data.message}` });
      setCustomerAmount('');
      await refreshAll({ showIndicator: false });
    } catch (requestError) {
      if (expireSession(requestError)) return;
      console.error('Error recording simulated customer payment:', requestError);
      setPaymentNotice({ type: 'error', text: getErrorMessage(requestError, 'Could not record the simulated payment.') });
    } finally {
      setCustomerSubmitting(false);
    }
  };

  const exportBalanceSheet = () => {
    const rows = [['Account', 'Balance (LSL)']];
    accountGroups.forEach(group => group.fields.forEach(([key, label]) => rows.push([label, data.balanceSheet[key]])));
    rows.push(['Total assets', data.computed.totalAssets]);
    rows.push(['Total liabilities', data.computed.totalLiabilities]);
    rows.push(['Total equity', data.computed.totalEquity]);
    downloadCsv(`pay-lesotho-balance-sheet-${selectedYear}.csv`, rows);
  };

  const exportChannels = () => {
    downloadCsv('pay-lesotho-partner-channels.csv', [
      ['Partner', 'Transactions', 'Gross volume (LSL)', 'Fee rate', 'Success rate', 'Settlement'],
      ...channels.map(channel => [
        channel.partnerName,
        channel.transactionCount,
        channel.grossVolumeLSL,
        channel.feeRate,
        channel.successRate,
        channel.settlementSpeed,
      ]),
    ]);
  };

  const exportCustomerPaymentsCsv = () => {
    downloadCsv('pay-lesotho-recent-customer-payments.csv', [
      ['Reference', 'Partner', 'Amount (LSL)', 'Fee (LSL)', 'Status', 'Recorded at'],
      ...recentPayments.map(payment => [
        payment.reference,
        payment.partnerName,
        payment.amountLSL,
        payment.feeAmountLSL,
        payment.status,
        payment.createdAt,
      ]),
    ]);
  };

  const exportCustomerPaymentsJson = () => {
    downloadJson('pay-lesotho-recent-customer-payments.json', recentPayments);
  };

  const activeRole = roles.find(item => item.id === role);
  const dataSourcesConnected = !loading && !channelsLoading && !error && !channelsError;

  if (authLoading) {
    return <div className="p-10 text-center text-lg font-semibold text-slate-700">Checking sign-in...</div>;
  }

  if (!user) {
    const signingUp = authMode === 'signup';
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-900 px-5 py-10">
        <section className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-800 bg-white shadow-2xl">
          <div className="border-b border-slate-800 bg-black p-6 text-center">
            <img src="/logo.png" alt="Pay Lesotho" className="mx-auto h-14 w-auto object-contain" />
            <p className="mt-2 text-xs font-bold uppercase tracking-[0.2em] text-brand-400">Financial intelligence</p>
          </div>
          <div className="p-8">
            <h1 className="text-2xl font-bold text-slate-950">{signingUp ? 'Create your customer account' : 'Sign in to your dashboard'}</h1>
            <p className="mt-2 text-sm text-slate-600">
              {signingUp
                ? 'Customer accounts can sign up here. Staff dashboards are assigned by an IT administrator.'
                : 'Sign in with your customer account or staff credentials provided by an IT administrator.'}
            </p>
            {authError && <p role="alert" className="mt-5 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">{authError}</p>}
            <form onSubmit={signingUp ? handleSignup : handleLogin} className="mt-6 space-y-4">
              {signingUp && (
                <label className="block text-sm font-semibold text-slate-700">
                  Full name
                  <input
                    type="text"
                    required
                    maxLength="100"
                    autoComplete="name"
                    value={signupName}
                    onChange={event => setSignupName(event.target.value)}
                    className="mt-2 w-full rounded-xl border border-slate-300 px-4 py-3 text-sm font-normal text-slate-800 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100"
                  />
                </label>
              )}
              <label className="block text-sm font-semibold text-slate-700">
                Email
                <input
                  type="email"
                  required
                  maxLength="254"
                  autoComplete="username"
                  value={loginEmail}
                  onChange={event => setLoginEmail(event.target.value)}
                  className="mt-2 w-full rounded-xl border border-slate-300 px-4 py-3 text-sm font-normal text-slate-800 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100"
                />
              </label>
              <label className="block text-sm font-semibold text-slate-700">
                Password
                <input
                  type="password"
                  required
                  maxLength="128"
                  autoComplete={signingUp ? 'new-password' : 'current-password'}
                  value={loginPassword}
                  onChange={event => setLoginPassword(event.target.value)}
                  className="mt-2 w-full rounded-xl border border-slate-300 px-4 py-3 text-sm font-normal text-slate-800 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100"
                />
              </label>
              {signingUp && (
                <label className="block text-sm font-semibold text-slate-700">
                  Confirm password
                  <input
                    type="password"
                    required
                    maxLength="128"
                    autoComplete="new-password"
                    value={signupPasswordConfirm}
                    onChange={event => setSignupPasswordConfirm(event.target.value)}
                    className="mt-2 w-full rounded-xl border border-slate-300 px-4 py-3 text-sm font-normal text-slate-800 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100"
                  />
                </label>
              )}
              <button type="submit" disabled={loginSubmitting} className="w-full rounded-xl bg-brand-500 px-5 py-3 font-semibold text-white shadow-sm hover:bg-brand-600 disabled:cursor-wait disabled:opacity-60 transition-colors">
                {loginSubmitting ? (signingUp ? 'Creating account…' : 'Signing in…') : (signingUp ? 'Create customer account' : 'Sign in')}
              </button>
            </form>
            <p className="mt-5 text-center text-sm text-slate-600">
              {signingUp ? 'Already have an account?' : 'New customer?'}
              {' '}
              <button
                type="button"
                onClick={() => {
                  setAuthMode(signingUp ? 'login' : 'signup');
                  setAuthError('');
                  setLoginPassword('');
                  setSignupPasswordConfirm('');
                }}
                className="font-semibold text-brand-600 hover:text-brand-700"
              >
                {signingUp ? 'Sign in' : 'Create a customer account'}
              </button>
            </p>
          </div>
        </section>
      </main>
    );
  }

  if (loading) {
    return <div className="p-10 text-center text-lg font-semibold text-slate-700">Loading Pay Lesotho dashboard...</div>;
  }

  if (role === 'it') {
    return (
      <div className="min-h-screen bg-slate-50 font-sans text-slate-800">
        <header className="border-b border-slate-800 bg-slate-950 text-white">
          <div className="mx-auto flex max-w-7xl flex-col justify-between gap-4 px-5 py-5 sm:flex-row sm:items-center sm:px-8">
            <div className="flex items-center gap-4">
              <img src="/logo.png" alt="Pay Lesotho" className="h-10 w-auto rounded-lg" />
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.2em] text-brand-400">Pay Lesotho · Administration</p>
                <h1 className="text-xl font-bold sm:text-2xl">User access</h1>
                <p className="mt-0.5 text-xs text-slate-400">Signed in as {user.name} · IT administrator</p>
              </div>
            </div>
            <button onClick={handleLogout} className="self-start rounded-xl border border-slate-700 px-4 py-2.5 text-sm font-semibold hover:bg-slate-800 sm:self-auto">Sign out</button>
          </div>
        </header>
        <main className="mx-auto max-w-7xl space-y-6 px-5 py-8 sm:px-8">
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="text-lg font-bold text-slate-900">Create an account</h2>
            <p className="mt-1 text-sm text-slate-500">Assign each account one dashboard role. IT administrator access is reserved for trusted staff.</p>
            {createUserMessage && (
              <p role="status" className={`mt-4 rounded-xl border p-3 text-sm ${createUserMessage.startsWith('Could not') || createUserMessage.startsWith('Backend returned') ? 'border-red-200 bg-red-50 text-red-800' : 'border-emerald-200 bg-emerald-50 text-emerald-800'}`}>
                {createUserMessage}
              </p>
            )}
            <form onSubmit={handleCreateUser} className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
              <label className="text-sm font-semibold text-slate-700">
                Name
                <input required maxLength="100" value={newUser.name} onChange={event => setNewUser(current => ({ ...current, name: event.target.value }))} className="mt-2 w-full rounded-xl border border-slate-300 px-3 py-2.5 font-normal" />
              </label>
              <label className="text-sm font-semibold text-slate-700">
                Email
                <input type="email" required value={newUser.email} onChange={event => setNewUser(current => ({ ...current, email: event.target.value }))} className="mt-2 w-full rounded-xl border border-slate-300 px-3 py-2.5 font-normal" />
              </label>
              <label className="text-sm font-semibold text-slate-700">
                Dashboard role
                <select value={newUser.role} onChange={event => setNewUser(current => ({ ...current, role: event.target.value }))} className="mt-2 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 font-normal">
                  {assignableRoles.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
                </select>
              </label>
              <label className="text-sm font-semibold text-slate-700">
                Initial password
                <input type="password" required maxLength="128" autoComplete="new-password" value={newUser.password} onChange={event => setNewUser(current => ({ ...current, password: event.target.value }))} className="mt-2 w-full rounded-xl border border-slate-300 px-3 py-2.5 font-normal" />
              </label>
              <button type="submit" disabled={creatingUser} className="self-end rounded-xl bg-brand-500 px-4 py-2.5 font-semibold text-white shadow-sm hover:bg-brand-600 disabled:opacity-60 transition-colors">
                {creatingUser ? 'Creating…' : 'Create account'}
              </button>
            </form>
          </section>
          <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-5">
              <div>
                <h2 className="font-bold text-slate-900">Registered accounts</h2>
                <p className="mt-1 text-sm text-slate-500">Roles and account details are stored in MongoDB. Passwords are stored only as salted hashes.</p>
              </div>
              <button onClick={fetchAdminUsers} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold hover:bg-slate-50">Refresh</button>
            </div>
            {adminUsersError && <p role="alert" className="border-b border-red-100 bg-red-50 px-6 py-4 text-sm text-red-800">{adminUsersError}</p>}
            {adminUsersNotice && <p role="status" className="border-b border-emerald-100 bg-emerald-50 px-6 py-4 text-sm text-emerald-800">{adminUsersNotice}</p>}
            <div className="overflow-x-auto">
              <table className="w-full min-w-[600px] text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                  <tr>{['Name', 'Email', 'Dashboard role', 'Status', 'Account access & credentials'].map(label => <th key={label} className="px-6 py-3 font-semibold">{label}</th>)}</tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {adminUsers.map(account => {
                    const edit = getAccountEdit(account);
                    const isCurrentAccount = String(account._id) === String(user.id);
                    const activeItAdmins = adminUsers.filter(item => item.role === 'it' && item.active).length;
                    const isProtectedAdmin = account.role === 'it' && account.active && activeItAdmins <= 1;
                    return (
                      <tr key={account._id}>
                        <td className="px-6 py-4 font-medium text-slate-900">{account.name}</td>
                        <td className="px-6 py-4">{account.email}</td>
                        <td className="px-6 py-4">
                          <select
                            aria-label={`Role for ${account.email}`}
                            value={edit.role}
                            disabled={isCurrentAccount || isProtectedAdmin}
                            onChange={event => updateAccountEdit(account, 'role', event.target.value)}
                            className="rounded-lg border border-slate-300 bg-white px-2 py-2 disabled:bg-slate-100"
                          >
                            {assignableRoles.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
                          </select>
                        </td>
                        <td className="px-6 py-4">
                          <label className="flex items-center gap-2">
                            <input
                              aria-label={`Active account ${account.email}`}
                              type="checkbox"
                              checked={edit.active}
                              disabled={isCurrentAccount || isProtectedAdmin}
                              onChange={event => updateAccountEdit(account, 'active', event.target.checked)}
                            />
                            {edit.active ? 'Active' : 'Disabled'}
                          </label>
                        </td>
                        <td className="min-w-[320px] px-6 py-4">
                          <div className="flex flex-col gap-2">
                            <button
                              type="button"
                              onClick={() => handleUpdateAccount(account)}
                              disabled={isCurrentAccount || accountActionId === account._id || (edit.role === account.role && edit.active === account.active)}
                              className="self-start rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                            >
                              Save role & status
                            </button>
                            <div className="flex items-center gap-2">
                              <input
                                aria-label={`Temporary password for ${account.email}`}
                                type="password"
                                maxLength="128"
                                autoComplete="new-password"
                                placeholder="Temporary password"
                                value={edit.password}
                                disabled={isCurrentAccount || accountActionId === account._id}
                                onChange={event => updateAccountEdit(account, 'password', event.target.value)}
                                className="min-w-0 flex-1 rounded-lg border border-slate-300 px-2 py-2 text-xs disabled:bg-slate-100"
                              />
                              <button
                                type="button"
                                onClick={() => handleResetAccountPassword(account)}
                                disabled={isCurrentAccount || accountActionId === account._id || !edit.password}
                                className="rounded-lg bg-slate-800 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-900 disabled:cursor-not-allowed disabled:opacity-50"
                              >
                                Reset
                              </button>
                            </div>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {!adminUsers.length && !adminUsersError && <tr><td colSpan="5" className="px-6 py-8 text-center text-slate-500">No accounts found.</td></tr>}
                </tbody>
              </table>
            </div>
          </section>
          <aside className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
            M-Pesa and EcoCash merchant credentials stay in backend environment configuration and are never displayed here. Real payment processing remains disabled until provider APIs and merchant credentials are configured.
          </aside>
          <PasswordChangeForm onUnauthorized={() => expireSession({ response: { status: 401 } })} />
          {authError && <p role="alert" className="text-sm text-red-700">{authError}</p>}
        </main>
      </div>
    );
  }

  if (!data && ['executive', 'finance', 'it'].includes(role)) {
    return (
      <main className="mx-auto max-w-3xl p-8 text-center">
        <h1 className="text-2xl font-bold text-slate-900">Unable to load the dashboard</h1>
        <p className="mt-3 text-red-700">{error}</p>
        <p className="mt-2 text-sm text-slate-500">See backend/README.md for setup instructions.</p>
        <button onClick={() => fetchBalanceSheet({ showLoading: true })} className="mt-6 rounded-xl bg-brand-500 px-5 py-3 font-semibold text-white shadow-sm hover:bg-brand-600 transition-colors">
          Try again
        </button>
      </main>
    );
  }

  const balanceSheet = data?.balanceSheet;
  const computed = data?.computed;
  const chartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: { legend: { position: 'bottom' } },
  };
  const channelVolume = channels.reduce((total, channel) => total + Number(channel.grossVolumeLSL || 0), 0);
  const channelTransactions = channels.reduce((total, channel) => total + Number(channel.transactionCount || 0), 0);
  const averageSuccessRate = channels.length
    ? channels.reduce((total, channel) => total + Number(channel.successRate || 0), 0) / channels.length
    : 0;
  const estimatedFees = channels.reduce(
    (total, channel) => total + Number(channel.grossVolumeLSL || 0) * Number(channel.feeRate || 0),
    0,
  );
  const selectedChannel = channels.find(channel => channel._id === selectedChannelId);
  const estimatedCustomerFee = selectedChannel
    ? Math.round(Number(customerAmount || 0) * Number(selectedChannel.feeRate || 0) * 100) / 100
    : 0;

  return (
    <div className="min-h-screen bg-slate-50 font-sans text-slate-800">
      <header className="border-b border-slate-800 bg-slate-950 text-white">
        <div className="mx-auto flex max-w-7xl flex-col gap-5 px-5 py-5 sm:px-8 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-4">
            <img src="/logo.png" alt="Pay Lesotho" className="h-12 w-auto rounded-lg shadow-sm" />
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.2em] text-brand-400">Pay Lesotho · Financial intelligence</p>
              <h1 className="mt-1 text-2xl font-bold sm:text-3xl">Role-based dashboards</h1>
              <p className="mt-0.5 text-xs text-slate-400">Shared live data · Auto-refreshes every 15 seconds</p>
            </div>
          </div>
          <div className="flex items-center gap-3 self-start rounded-xl border border-slate-800 bg-slate-900/90 px-4 py-3 lg:self-auto">
            <span className={`h-2.5 w-2.5 rounded-full ${dataSourcesConnected ? 'bg-brand-400 shadow-[0_0_8px_#38d076]' : 'bg-amber-400'}`} />
            <div>
              <p className="text-sm font-semibold">{dataSourcesConnected ? 'Live data available' : 'Data connection pending'}</p>
              <p className="text-xs text-slate-400">MongoDB · API refreshes every 15 seconds</p>
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-5 py-8 sm:px-8">
        <section className="mb-8 flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:flex-row sm:items-center">
          <div>
            <h2 className="text-sm font-bold uppercase tracking-wider text-slate-500">Signed-in account</h2>
            <p className="mt-1 text-sm font-semibold text-slate-900">{user.name} · {activeRole.name}</p>
            <p className="mt-1 text-sm text-slate-500">{activeRole.description}</p>
          </div>
          <button onClick={handleLogout} className="self-start rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-100 sm:self-auto">
            Sign out
          </button>
        </section>
        <div className="mb-6">
          <PasswordChangeForm onUnauthorized={() => expireSession({ response: { status: 401 } })} />
        </div>

        <div className="mb-6 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <p className="text-sm font-semibold text-brand-600">{activeRole.name} workspace</p>
            <h2 className="text-2xl font-bold text-slate-950">{activeRole.description}</h2>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {lastUpdated && <span className="text-xs text-slate-500">Balance sheet updated {new Date(lastUpdated).toLocaleString()}</span>}
            <button
              onClick={() => refreshAll()}
              disabled={refreshing || channelsLoading}
              className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-100 disabled:cursor-wait disabled:opacity-60"
            >
              {refreshing ? 'Refreshing…' : 'Refresh all data'}
            </button>
            {['executive', 'finance', 'it'].includes(role) && (
              <button onClick={exportBalanceSheet} className="rounded-xl bg-brand-500 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-brand-600 transition-colors">
                Export CSV
              </button>
            )}
          </div>
        </div>

        {error && (
          <div role="alert" className="mb-6 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
            Could not refresh balance sheet data: {error}
          </div>
        )}

        {message && (
          <div role="status" className={`mb-6 rounded-xl border p-4 text-sm ${message.startsWith('Could not') || message.startsWith('Enter') || message.startsWith('Backend returned') ? 'border-red-200 bg-red-50 text-red-800' : 'border-emerald-200 bg-emerald-50 text-emerald-800'}`}>
            {message}
          </div>
        )}
        {authError && <p role="alert" className="mb-6 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">{authError}</p>}

        {role === 'executive' && (
          <>
            {channelsError && (
              <div role="alert" className="mb-5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
                Could not load executive transaction metrics: {channelsError}
              </div>
            )}
            <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <MetricCard label="Total transaction volume" value={money(channelVolume)} note="Partner-reported gross volume (LSL)" tone="sky" />
              <MetricCard label="Estimated fee revenue" value={money(estimatedFees)} note="Gross volume × partner fee rate; costs not included" tone="emerald" />
              <MetricCard label="Transactions processed" value={channelTransactions.toLocaleString()} note="Partner-reported transaction count" />
              <MetricCard label="Average partner success" value={percentage(averageSuccessRate)} note="Average reported across connected channels" tone="emerald" />
            </section>
            <section className="mt-4 grid gap-4 sm:grid-cols-2">
              <MetricCard label="Platform uptime" value="Not reported" note="Infrastructure telemetry is not connected" tone="amber" />
              <MetricCard label="Queue status" value="Not reported" note="Queue health is not exposed by the current API" tone="amber" />
            </section>
            <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <MetricCard label="Total assets" value={money(computed.totalAssets)} note="Company asset base" />
              <MetricCard label="Working capital" value={money(computed.ratios.workingCapital)} note="Current assets less current liabilities" tone={computed.ratios.workingCapital >= 0 ? 'emerald' : 'red'} />
              <MetricCard label="Debt to equity" value={percentage(computed.ratios.debtToEquity)} note="Total liabilities relative to equity" tone="sky" />
              <MetricCard label="Balance sheet" value={computed.isBalanced ? 'Balanced' : 'Out of balance'} note="Assets compared with liabilities and equity" tone={computed.isBalanced ? 'emerald' : 'red'} />
            </section>
            <section className="mt-6 grid gap-6 lg:grid-cols-5">
              <article className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-3">
                <h3 className="font-bold text-slate-900">Financial position</h3>
                <p className="mt-1 text-sm text-slate-500">Assets compared with liabilities and shareholder equity</p>
                <div className="mt-6 h-72">
                  <Bar
                    data={{
                      labels: ['Financial position'],
                      datasets: [
                        { label: 'Assets', data: [computed.totalAssets], backgroundColor: '#38d076', borderRadius: 6 },
                        { label: 'Liabilities', data: [computed.totalLiabilities], backgroundColor: '#f59e0b', borderRadius: 6 },
                        { label: 'Equity', data: [computed.totalEquity], backgroundColor: '#10b981', borderRadius: 6 },
                      ],
                    }}
                    options={{
                      ...chartOptions,
                      scales: { x: { stacked: true }, y: { stacked: true, beginAtZero: true, ticks: { callback: value => money(value) } } },
                      plugins: { ...chartOptions.plugins, tooltip: { callbacks: { label: context => `${context.dataset.label}: ${money(context.parsed.y)}` } } },
                    }}
                  />
                </div>
              </article>
              <article className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-2">
                <h3 className="font-bold text-slate-900">Executive snapshot</h3>
                <p className="mt-1 text-sm text-slate-500">Liquidity and capital at a glance</p>
                <dl className="mt-5 divide-y divide-slate-100">
                  <div className="flex justify-between gap-4 py-4"><dt className="text-sm text-slate-600">Current ratio</dt><dd className="font-bold">{Number(computed.ratios.currentRatio).toFixed(2)}x</dd></div>
                  <div className="flex justify-between gap-4 py-4"><dt className="text-sm text-slate-600">Quick ratio</dt><dd className="font-bold">{Number(computed.ratios.quickRatio).toFixed(2)}x</dd></div>
                  <div className="flex justify-between gap-4 py-4"><dt className="text-sm text-slate-600">Total liabilities</dt><dd className="font-bold">{money(computed.totalLiabilities)}</dd></div>
                  <div className="flex justify-between gap-4 py-4"><dt className="text-sm text-slate-600">Shareholders’ equity</dt><dd className="font-bold">{money(computed.totalEquity)}</dd></div>
                </dl>
                <p className={`mt-3 rounded-xl p-3 text-sm ${computed.isBalanced ? 'bg-emerald-50 text-emerald-800' : 'bg-amber-50 text-amber-800'}`}>
                  {computed.isBalanced
                    ? 'Assets reconcile with total liabilities and equity.'
                    : `Review the difference of ${money(computed.totalAssets - computed.totalLiabilities - computed.totalEquity)}.`}
                </p>
              </article>
            </section>
          </>
        )}

        {role === 'operations' && (
          <>
            {channelsError && (
              <div role="alert" className="mb-5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
                {channelsError}
                <button onClick={fetchChannels} className="ml-3 font-bold underline">Retry</button>
              </div>
            )}
            <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <MetricCard label="Partner channels" value={channels.length} note="Connected payment partners" />
              <MetricCard label="Gross payment volume" value={money(channelVolume)} note="Includes simulated customer payments" tone="sky" />
              <MetricCard label="Transactions" value={channelTransactions.toLocaleString()} note="Partner totals, including simulations" tone="emerald" />
              <MetricCard label="Estimated partner fees" value={money(estimatedFees)} note={`Average success rate ${percentage(averageSuccessRate)}`} tone="amber" />
            </section>
            {computed && balanceSheet && (
              <section className="mt-4 grid gap-4 sm:grid-cols-3">
                <MetricCard
                  label="Liquid cash (Balance Sheet)"
                  value={money(balanceSheet.cash)}
                  note="Current Assets · Live sales settlement"
                  tone="sky"
                />
                <MetricCard
                  label="Retained earnings (Equity)"
                  value={money(balanceSheet.retainedEarnings)}
                  note="Shareholders' Equity · Net operational profit"
                  tone="emerald"
                />
                <MetricCard
                  label="Balance sheet status"
                  value={computed.isBalanced ? 'Balanced (Reconciled)' : 'Variance Detected'}
                  note={computed.isBalanced ? 'Assets reconcile with Liabilities & Equity' : `Difference: ${money(computed.totalAssets - computed.totalLiabilities - computed.totalEquity)}`}
                  tone={computed.isBalanced ? 'emerald' : 'amber'}
                />
              </section>
            )}
            <section className="mt-6 grid gap-6 lg:grid-cols-5">
              <article className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-3">
                <h3 className="font-bold text-slate-900">Volume by payment partner</h3>
                <p className="mt-1 text-sm text-slate-500">Gross transaction volume, in Lesotho loti</p>
                <div className="mt-6 h-72">
                  {channelsLoading ? <p className="pt-20 text-center text-sm text-slate-500">Loading partner performance…</p> : (
                    <Bar
                      data={{
                        labels: channels.map(channel => channel.partnerName),
                        datasets: [{ label: 'Gross volume (LSL)', data: channels.map(channel => channel.grossVolumeLSL), backgroundColor: '#38d076', borderRadius: 6 }],
                      }}
                      options={{
                        ...chartOptions,
                        plugins: { ...chartOptions.plugins, legend: { display: false }, tooltip: { callbacks: { label: context => money(context.parsed.y) } } },
                        scales: { y: { beginAtZero: true, ticks: { callback: value => money(value) } } },
                      }}
                    />
                  )}
                </div>
              </article>
              <article className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-2">
                <div className="flex items-start justify-between gap-3">
                  <div><h3 className="font-bold text-slate-900">Partner reliability</h3><p className="mt-1 text-sm text-slate-500">Transaction success rate</p></div>
                  <button onClick={exportChannels} disabled={!channels.length} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold hover:bg-slate-50 disabled:opacity-50">Export CSV</button>
                </div>
                <div className="mt-5 h-56">
                  <Doughnut
                    data={{
                      labels: channels.map(channel => channel.partnerName),
                      datasets: [{ data: channels.map(channel => channel.successRate), backgroundColor: ['#38d076', '#10b981', '#06b6d4', '#f59e0b'], borderColor: '#fff', borderWidth: 3 }],
                    }}
                    options={{ ...chartOptions, cutout: '62%', plugins: { ...chartOptions.plugins, tooltip: { callbacks: { label: context => `${context.label}: ${percentage(context.parsed)}` } } } }}
                  />
                </div>
              </article>
            </section>
            <section className="mt-6 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div className="border-b border-slate-100 px-6 py-5"><h3 className="font-bold text-slate-900">Channel operations</h3><p className="mt-1 text-sm text-slate-500">Partner throughput, fees, and settlement speed</p></div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[700px] text-left text-sm">
                  <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                    <tr>{['Partner', 'Transactions', 'Gross volume', 'Fee rate', 'Success rate', 'Settlement'].map(label => <th key={label} className="px-6 py-3 font-semibold">{label}</th>)}</tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {channels.map(channel => (
                      <tr key={channel._id || channel.partnerName}>
                        <td className="px-6 py-4 font-semibold text-slate-900">{channel.partnerName}</td>
                        <td className="px-6 py-4">{Number(channel.transactionCount).toLocaleString()}</td>
                        <td className="px-6 py-4">{money(channel.grossVolumeLSL)}</td>
                        <td className="px-6 py-4">{percentage(Number(channel.feeRate) * 100)}</td>
                        <td className="px-6 py-4">{percentage(channel.successRate)}</td>
                        <td className="px-6 py-4">{channel.settlementSpeed}</td>
                      </tr>
                    ))}
                    {!channels.length && !channelsLoading && !channelsError && <tr><td colSpan="6" className="px-6 py-8 text-center text-slate-500">No partner channel data available.</td></tr>}
                  </tbody>
                </table>
              </div>
            </section>
            <section className="mt-6 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div className="border-b border-slate-100 px-6 py-5">
                <h3 className="font-bold text-slate-900">Recent customer payment simulations</h3>
                <p className="mt-1 text-sm text-slate-500">Customer dashboard activity included in partner transaction and volume totals. No money is transferred.</p>
              </div>
              {paymentsError && <p role="alert" className="px-6 py-4 text-sm text-red-700">{paymentsError}</p>}
              <div className="overflow-x-auto">
                <table className="w-full min-w-[620px] text-left text-sm">
                  <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                    <tr>{['Reference', 'Payment partner', 'Amount', 'Estimated fee', 'Recorded'].map(label => <th key={label} className="px-6 py-3 font-semibold">{label}</th>)}</tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {recentPayments.map(payment => (
                      <tr key={payment._id || payment.reference}>
                        <td className="px-6 py-4 font-mono text-xs text-slate-600">{payment.reference}</td>
                        <td className="px-6 py-4 font-medium text-slate-900">{payment.partnerName}</td>
                        <td className="px-6 py-4">{money(payment.amountLSL)}</td>
                        <td className="px-6 py-4">{money(payment.feeAmountLSL)}</td>
                        <td className="px-6 py-4">{new Date(payment.createdAt).toLocaleString()}</td>
                      </tr>
                    ))}
                    {!recentPayments.length && !paymentsError && <tr><td colSpan="5" className="px-6 py-8 text-center text-slate-500">No customer payment simulations recorded yet.</td></tr>}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        )}

        {role === 'customer' && (
          <>
          <section className="grid items-start gap-6 lg:grid-cols-5">
            <article className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-3">
              <div className="mb-5">
                <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-bold uppercase tracking-wide text-amber-800">Simulation only</span>
                <h3 className="mt-4 text-xl font-bold text-slate-900">Make a sample payment</h3>
                <p className="mt-1 text-sm text-slate-500">Choose a MongoDB-backed partner and enter the payment amount.</p>
              </div>
              {channelsError && (
                <div role="alert" className="mb-5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
                  {channelsError}
                  <button onClick={() => fetchChannels({ showLoading: true })} className="ml-3 font-bold underline">Retry</button>
                </div>
              )}
              {paymentNotice && (
                <div role="status" className={`mb-5 rounded-xl border p-4 text-sm ${paymentNotice.type === 'error' ? 'border-red-200 bg-red-50 text-red-800' : 'border-emerald-200 bg-emerald-50 text-emerald-800'}`}>
                  {paymentNotice.text}
                </div>
              )}
              <form onSubmit={handleCustomerPayment} className="space-y-5">
                <label className="block text-sm font-semibold text-slate-700">
                  Payment partner
                  <select
                    value={selectedChannelId}
                    onChange={event => setSelectedChannelId(event.target.value)}
                    required
                    disabled={channelsLoading || !channels.length}
                    className="mt-2 w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-normal text-slate-800 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100 disabled:bg-slate-100"
                  >
                    {!channels.length && <option value="">{channelsLoading ? 'Loading partners…' : 'No partners available'}</option>}
                    {channels.map(channel => (
                      <option key={channel._id} value={channel._id}>{channel.partnerName} · {channel.settlementSpeed}</option>
                    ))}
                  </select>
                </label>
                <label className="block text-sm font-semibold text-slate-700">
                  Payment amount
                  <span className="mt-2 flex items-center rounded-xl border border-slate-300 focus-within:border-brand-500 focus-within:ring-2 focus-within:ring-brand-100">
                    <span className="pl-4 text-sm text-slate-500">LSL M</span>
                    <input
                      type="number"
                      min="0.01"
                      step="0.01"
                      required
                      value={customerAmount}
                      onChange={event => setCustomerAmount(event.target.value)}
                      placeholder="0.00"
                      className="w-full rounded-xl border-0 bg-transparent px-3 py-3 text-sm outline-none focus:ring-0"
                    />
                  </span>
                </label>
                {selectedChannel && customerAmount && Number(customerAmount) > 0 && (
                  <div className="rounded-xl bg-slate-50 p-4 text-sm">
                    <div className="flex justify-between gap-4"><span className="text-slate-600">Amount recorded</span><strong>{money(customerAmount)}</strong></div>
                    <div className="mt-2 flex justify-between gap-4"><span className="text-slate-600">Estimated partner fee</span><strong>{money(estimatedCustomerFee)}</strong></div>
                    <div className="mt-2 flex justify-between gap-4 font-semibold text-brand-600"><span>Net posted to Balance Sheet</span><strong>{money(Math.max(0, Number(customerAmount) - estimatedCustomerFee))}</strong></div>
                    <p className="mt-3 text-xs text-slate-500">Automatically credits Cash (Asset) and Retained Earnings (Equity) on the live Balance Sheet upon submission.</p>
                  </div>
                )}
                <button
                  type="submit"
                  disabled={customerSubmitting || channelsLoading || !channels.length}
                  className="w-full rounded-xl bg-brand-500 px-5 py-3 font-semibold text-white shadow-sm hover:bg-brand-600 disabled:cursor-not-allowed disabled:opacity-60 transition-colors"
                >
                  {customerSubmitting ? 'Recording simulation…' : 'Simulate payment'}
                </button>
              </form>
              <p className="mt-4 text-xs leading-relaxed text-slate-500">Live integration: this payment simulation is saved in MongoDB, immediately updating the Operational Manager sales visualization and posting to Cash and Retained Earnings on the live Balance Sheet.</p>
            </article>
            <div className="space-y-6 lg:col-span-2">
              <article className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                <h3 className="font-bold text-slate-900">Available payment partners</h3>
                <p className="mt-1 text-sm text-slate-500">Partner options and service estimates from the finance dashboard</p>
                <div className="mt-4 space-y-3">
                  {channels.map(channel => (
                    <div key={channel._id} className={`rounded-xl border p-4 transition-colors ${selectedChannelId === channel._id ? 'border-brand-400 bg-brand-50/70 shadow-sm' : 'border-slate-200'}`}>
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="font-semibold text-slate-900">{channel.partnerName}</p>
                          <p className="mt-1 text-xs text-slate-500">{channel.settlementSpeed}</p>
                        </div>
                        <span className="text-xs font-semibold text-emerald-700">{percentage(channel.successRate)} success</span>
                      </div>
                      <p className="mt-3 text-xs text-slate-500">Indicative partner fee: {percentage(Number(channel.feeRate) * 100)}</p>
                    </div>
                  ))}
                  {!channels.length && !channelsLoading && !channelsError && <p className="text-sm text-slate-500">No payment partners are currently available.</p>}
                </div>
              </article>
              {latestPayment && (
                <article className="rounded-2xl border border-emerald-200 bg-emerald-50 p-6">
                  <p className="text-xs font-bold uppercase tracking-wide text-emerald-800">Latest simulated payment</p>
                  <p className="mt-2 text-lg font-bold text-emerald-950">{money(latestPayment.amountLSL)}</p>
                  <p className="mt-1 text-sm text-emerald-800">{latestPayment.partnerName}</p>
                  <p className="mt-3 break-all font-mono text-xs text-emerald-700">{latestPayment.reference}</p>
                  <p className="mt-3 text-xs text-emerald-800">Finance dashboard totals update automatically.</p>
                </article>
              )}
            </div>
          </section>
          <section className="mt-6 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="flex flex-col justify-between gap-4 border-b border-slate-100 px-6 py-5 sm:flex-row sm:items-center">
              <div>
                <h3 className="font-bold text-slate-900">Recent recorded payment data</h3>
                <p className="mt-1 text-sm text-slate-500">Your latest 20 recorded payment simulations from MongoDB.</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={fetchRecentPayments}
                  disabled={paymentsLoading}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-wait disabled:opacity-60"
                >
                  {paymentsLoading ? 'Loading…' : 'Refresh records'}
                </button>
                <button
                  type="button"
                  onClick={exportCustomerPaymentsCsv}
                  disabled={!recentPayments.length || paymentsLoading}
                  className="rounded-lg bg-brand-500 px-3 py-2 text-sm font-semibold text-white shadow-sm hover:bg-brand-600 disabled:cursor-not-allowed disabled:opacity-50 transition-colors"
                >
                  Export CSV
                </button>
                <button
                  type="button"
                  onClick={exportCustomerPaymentsJson}
                  disabled={!recentPayments.length || paymentsLoading}
                  className="rounded-lg bg-slate-800 px-3 py-2 text-sm font-semibold text-white hover:bg-slate-900 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Export JSON
                </button>
              </div>
            </div>
            {paymentsError && (
              <div role="alert" className="flex flex-col justify-between gap-2 border-b border-red-100 bg-red-50 px-6 py-4 text-sm text-red-800 sm:flex-row sm:items-center">
                <span>Could not load MongoDB payment records: {paymentsError}</span>
                <button type="button" onClick={fetchRecentPayments} className="font-semibold underline">Retry</button>
              </div>
            )}
            <div className="overflow-x-auto">
              <table className="w-full min-w-[700px] text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                  <tr>{['Reference', 'Partner', 'Amount', 'Fee', 'Status', 'Recorded'].map(label => <th key={label} className="px-6 py-3 font-semibold">{label}</th>)}</tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {recentPayments.map(payment => (
                    <tr key={payment._id || payment.reference}>
                      <td className="px-6 py-4 font-mono text-xs text-slate-600">{payment.reference}</td>
                      <td className="px-6 py-4 font-medium text-slate-900">{payment.partnerName}</td>
                      <td className="px-6 py-4">{money(payment.amountLSL)}</td>
                      <td className="px-6 py-4">{money(payment.feeAmountLSL)}</td>
                      <td className="px-6 py-4 capitalize">{payment.status}</td>
                      <td className="px-6 py-4">{new Date(payment.createdAt).toLocaleString()}</td>
                    </tr>
                  ))}
                  {paymentsLoading && !recentPayments.length && <tr><td colSpan="6" className="px-6 py-8 text-center text-slate-500">Loading records from MongoDB…</td></tr>}
                  {!paymentsLoading && !recentPayments.length && !paymentsError && <tr><td colSpan="6" className="px-6 py-8 text-center text-slate-500">No recorded payment simulations found.</td></tr>}
                </tbody>
              </table>
            </div>
          </section>
          </>
        )}

        {role === 'finance' && (
          <>
            <section className="mb-6 flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:flex-row lg:items-end lg:justify-between">
              <label className="text-sm font-semibold text-slate-700">
                Financial year
                <select
                  value={selectedYear}
                  onChange={event => {
                    const year = Number(event.target.value);
                    selectedYearRef.current = year;
                    setSelectedYear(year);
                    setEditMode(false);
                    setMessage('');
                    setTransactionMessage('');
                  }}
                  className="mt-2 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 lg:min-w-48"
                >
                  {balanceSheetYears.map(year => <option key={year} value={year}>{year}</option>)}
                </select>
              </label>
              <form onSubmit={handleCreateBalanceSheet} className="flex flex-col gap-2 sm:flex-row sm:items-end">
                <label className="text-sm font-semibold text-slate-700">
                  Add financial year
                  <input
                    type="number"
                    min="1900"
                    max="2100"
                    step="1"
                    value={newBalanceSheetYear}
                    onChange={event => setNewBalanceSheetYear(event.target.value)}
                    placeholder="e.g. 2027"
                    className="mt-2 block w-full rounded-xl border border-slate-300 px-3 py-2.5 font-normal sm:w-40"
                    required
                  />
                </label>
                <button type="submit" disabled={creatingBalanceSheet} className="rounded-xl bg-brand-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-600 disabled:cursor-wait disabled:opacity-60">
                  {creatingBalanceSheet ? 'Creating…' : 'Create balance sheet'}
                </button>
              </form>
            </section>
            <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
              <MetricCard label="Current ratio" value={`${Number(computed.ratios.currentRatio).toFixed(2)}x`} note="Current assets / current liabilities" tone="sky" />
              <MetricCard label="Quick ratio" value={`${Number(computed.ratios.quickRatio).toFixed(2)}x`} note="Liquid assets / current liabilities" tone="sky" />
              <MetricCard label="Working capital" value={money(computed.ratios.workingCapital)} note="Current assets less current liabilities" tone={computed.ratios.workingCapital >= 0 ? 'emerald' : 'red'} />
              <MetricCard label="Debt to equity" value={percentage(computed.ratios.debtToEquity)} note="Total liabilities / total equity" tone="amber" />
              <MetricCard label="Equity ratio" value={percentage(computed.ratios.equityRatio)} note="Shareholders' equity / total assets" tone="emerald" />
            </section>
            <section className="mt-4 grid gap-4 sm:grid-cols-3">
              <MetricCard label="Total assets" value={money(computed.totalAssets)} note="Current and non-current assets" />
              <MetricCard label="Total liabilities" value={money(computed.totalLiabilities)} note="Current and non-current liabilities" tone="amber" />
              <MetricCard label="Shareholders' equity" value={money(computed.totalEquity)} note="Share capital and retained earnings" tone="sky" />
            </section>
            <section className="mt-6 rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="flex flex-col justify-between gap-4 border-b border-slate-100 px-6 py-5 sm:flex-row sm:items-center">
              <div>
                <h3 className="font-bold text-slate-900">Balance sheet accounts</h3>
                <p className="mt-1 text-sm text-slate-500">Review and update the {selectedYear} financial record.</p>
              </div>
              <button
                onClick={() => {
                  setEditMode(current => !current);
                  setFormData(balanceSheet);
                  setMessage('');
                }}
                className="rounded-xl bg-brand-500 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-brand-600 transition-colors"
              >
                {editMode ? 'Cancel changes' : 'Edit accounts'}
              </button>
            </div>
            {editMode ? (
              <form onSubmit={handleSaveBalanceSheet} className="p-6">
                <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
                  {accountGroups.map(group => (
                    <fieldset key={group.title} className="rounded-xl border border-slate-200 p-4">
                      <legend className="px-2 text-sm font-bold text-slate-800">{group.title}</legend>
                      <div className="space-y-4">
                        {group.fields.map(([key, label]) => (
                          <label key={key} className="block text-sm font-medium text-slate-700">
                            {label}
                            <span className="mt-1 flex items-center rounded-lg border border-slate-300 focus-within:border-brand-500 focus-within:ring-2 focus-within:ring-brand-100">
                              <span className="pl-3 text-sm text-slate-400">M</span>
                              <input
                                type="number"
                                step="0.01"
                                name={key}
                                value={formData[key] ?? ''}
                                onChange={handleAccountChange}
                                className="w-full rounded-lg border-0 bg-transparent px-2 py-2.5 text-sm outline-none focus:ring-0"
                                required
                              />
                            </span>
                          </label>
                        ))}
                      </div>
                    </fieldset>
                  ))}
                </div>
                <div className="mt-6 flex flex-col-reverse justify-end gap-3 sm:flex-row">
                  <button type="button" onClick={() => { setEditMode(false); setFormData(balanceSheet); }} className="rounded-xl border border-slate-300 px-5 py-2.5 text-sm font-semibold hover:bg-slate-50">Discard</button>
                  <button type="submit" disabled={saving} className="rounded-xl bg-brand-500 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-brand-600 disabled:cursor-wait disabled:opacity-60 transition-colors">
                    {saving ? 'Saving…' : 'Save to MongoDB'}
                  </button>
                </div>
              </form>
            ) : (
              <div className="grid gap-4 p-6 md:grid-cols-2 xl:grid-cols-3">
                {accountGroups.map(group => (
                  <article key={group.title} className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                    <h4 className="text-sm font-bold text-slate-800">{group.title}</h4>
                    <dl className="mt-3 space-y-3">
                      {group.fields.map(([key, label]) => (
                        <div key={key} className="flex justify-between gap-4 text-sm">
                          <dt className="text-slate-600">{label}</dt><dd className="font-semibold text-slate-900">{money(balanceSheet[key])}</dd>
                        </div>
                      ))}
                    </dl>
                  </article>
                ))}
                <article className="rounded-xl border border-brand-200 bg-brand-50/70 p-4">
                  <h4 className="text-sm font-bold text-brand-950">Reconciliation totals</h4>
                  <dl className="mt-3 space-y-3">
                    <div className="flex justify-between gap-4 text-sm"><dt className="text-slate-700">Total assets</dt><dd className="font-bold text-slate-900">{money(computed.totalAssets)}</dd></div>
                    <div className="flex justify-between gap-4 text-sm"><dt className="text-slate-700">Total liabilities</dt><dd className="font-bold text-slate-900">{money(computed.totalLiabilities)}</dd></div>
                    <div className="flex justify-between gap-4 text-sm"><dt className="text-slate-700">Total equity</dt><dd className="font-bold text-slate-900">{money(computed.totalEquity)}</dd></div>
                    <div className="border-t border-brand-200 pt-3 text-sm font-bold text-brand-900">{computed.isBalanced ? 'Reconciled' : `Difference: ${money(computed.totalAssets - computed.totalLiabilities - computed.totalEquity)}`}</div>
                  </dl>
                </article>
              </div>
            )}
            </section>
            <section className="mt-6 rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div className="border-b border-slate-100 px-6 py-5">
                <h3 className="font-bold text-slate-900">Transactions · {selectedYear}</h3>
                <p className="mt-1 text-sm text-slate-500">Record a double-entry transaction. Debits and credits are posted to the selected year's balance sheet.</p>
              </div>
              <form onSubmit={handleAddBalanceSheetTransaction} className="grid gap-4 border-b border-slate-100 p-6 sm:grid-cols-2 xl:grid-cols-5">
                <label className="text-sm font-semibold text-slate-700 xl:col-span-2">
                  Description
                  <input
                    required
                    maxLength="200"
                    value={transactionForm.description}
                    onChange={event => setTransactionForm(current => ({ ...current, description: event.target.value }))}
                    placeholder="e.g. Equipment purchase"
                    className="mt-2 w-full rounded-xl border border-slate-300 px-3 py-2.5 font-normal"
                  />
                </label>
                <label className="text-sm font-semibold text-slate-700">
                  Debit account
                  <select
                    value={transactionForm.debitAccount}
                    onChange={event => setTransactionForm(current => ({ ...current, debitAccount: event.target.value }))}
                    className="mt-2 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 font-normal"
                  >
                    {accountGroups.flatMap(group => group.fields).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
                  </select>
                </label>
                <label className="text-sm font-semibold text-slate-700">
                  Credit account
                  <select
                    value={transactionForm.creditAccount}
                    onChange={event => setTransactionForm(current => ({ ...current, creditAccount: event.target.value }))}
                    className="mt-2 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 font-normal"
                  >
                    {accountGroups.flatMap(group => group.fields).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
                  </select>
                </label>
                <label className="text-sm font-semibold text-slate-700">
                  Amount (M)
                  <input
                    required
                    type="number"
                    min="0.01"
                    step="0.01"
                    value={transactionForm.amount}
                    onChange={event => setTransactionForm(current => ({ ...current, amount: event.target.value }))}
                    className="mt-2 w-full rounded-xl border border-slate-300 px-3 py-2.5 font-normal"
                  />
                </label>
                <div className="sm:col-span-2 xl:col-span-5">
                  <button type="submit" disabled={savingTransaction} className="rounded-xl bg-brand-500 px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-600 disabled:cursor-wait disabled:opacity-60">
                    {savingTransaction ? 'Saving transaction…' : 'Add transaction'}
                  </button>
                </div>
              </form>
              {transactionMessage && (
                <p role="status" className={`mx-6 mt-4 rounded-xl border p-3 text-sm ${transactionMessage.startsWith('Transaction added') ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-red-200 bg-red-50 text-red-800'}`}>
                  {transactionMessage}
                </p>
              )}
              <div className="overflow-x-auto">
                <table className="w-full min-w-[700px] text-left text-sm">
                  <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                    <tr>{['Description', 'Debit', 'Credit', 'Amount', 'Recorded'].map(label => <th key={label} className="px-6 py-3 font-semibold">{label}</th>)}</tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {transactions.map(transaction => (
                      <tr key={transaction._id}>
                        <td className="px-6 py-4 font-medium text-slate-900">{transaction.description}</td>
                        <td className="px-6 py-4">{accountGroups.flatMap(group => group.fields).find(([key]) => key === transaction.debitAccount)?.[1] || transaction.debitAccount}</td>
                        <td className="px-6 py-4">{accountGroups.flatMap(group => group.fields).find(([key]) => key === transaction.creditAccount)?.[1] || transaction.creditAccount}</td>
                        <td className="px-6 py-4">{money(transaction.amount)}</td>
                        <td className="px-6 py-4">{new Date(transaction.createdAt).toLocaleString()}</td>
                      </tr>
                    ))}
                    {transactionsLoading && !transactions.length && <tr><td colSpan="5" className="px-6 py-8 text-center text-slate-500">Loading transactions…</td></tr>}
                    {!transactionsLoading && !transactions.length && !transactionMessage && <tr><td colSpan="5" className="px-6 py-8 text-center text-slate-500">No transactions recorded for {selectedYear}.</td></tr>}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        )}

        {role === 'it' && (
          <section className="space-y-6">
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <h3 className="font-bold text-slate-900">Operational data validation</h3>
              <p className="mt-1 text-sm text-slate-500">Balance sheet inputs are checked for numeric values and financial ratios are recalculated by the backend when data is refreshed.</p>
              <div className="mt-4 flex flex-wrap gap-3 text-sm">
                <span className="rounded-lg bg-emerald-50 px-3 py-2 font-medium text-emerald-800">Financial calculations: available</span>
                <span className="rounded-lg bg-amber-50 px-3 py-2 font-medium text-amber-800">Infrastructure security checks: unreported</span>
              </div>
            </section>
          </section>
        )}
      </main>
    </div>
  );
}
