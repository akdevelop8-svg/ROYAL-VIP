import React, { useState } from 'react';
import { CreditCard, Edit3, Plus, Save, X } from 'lucide-react';
import { StatusText } from '../StatusText';
import type { DemoConfig, PaymentMethodSetting } from '../../types';
import { formatDateTime } from '../../utils/format';

interface AdminPaymentSettingsSectionProps {
  methods: PaymentMethodSetting[];
  config: DemoConfig | null;
  onCreateMethod: (input: {
    direction: 'deposit' | 'withdrawal';
    methodName: string;
    accountName: string;
    accountNumber: string;
    instructions?: string;
  }) => Promise<void>;
  onUpdateMethod: (
    id: string,
    updates: Partial<{
      methodName: string;
      accountName: string;
      accountNumber: string;
      instructions: string;
      isEnabled: boolean;
    }>
  ) => Promise<void>;
  onSaveConfig: (updates: Partial<DemoConfig>) => Promise<void>;
}

export function AdminPaymentSettingsSection({
  methods,
  config,
  onCreateMethod,
  onUpdateMethod,
  onSaveConfig,
}: AdminPaymentSettingsSectionProps) {
  const [direction, setDirection] = useState<'deposit' | 'withdrawal'>('deposit');
  const [methodName, setMethodName] = useState('');
  const [accountName, setAccountName] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [instructions, setInstructions] = useState('');
  const [creating, setCreating] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState({
    methodName: '',
    accountName: '',
    accountNumber: '',
    instructions: '',
  });

  const [cfgState, setCfgState] = useState<DemoConfig | null>(config);
  React.useEffect(() => {
    setCfgState(config);
  }, [config]);

  const depositMethods = methods.filter((m) => m.direction === 'deposit');
  const withdrawalMethods = methods.filter((m) => m.direction === 'withdrawal');

  const handleAddMethod = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!methodName.trim() || !accountName.trim() || !accountNumber.trim()) return;
    setCreating(true);
    try {
      await onCreateMethod({
        direction,
        methodName: methodName.trim(),
        accountName: accountName.trim(),
        accountNumber: accountNumber.trim(),
        instructions: instructions.trim() || undefined,
      });
      setMethodName('');
      setAccountName('');
      setAccountNumber('');
      setInstructions('');
    } finally {
      setCreating(false);
    }
  };

  const startEdit = (m: PaymentMethodSetting) => {
    setEditingId(m.id);
    setEditDraft({
      methodName: m.methodName,
      accountName: m.accountName,
      accountNumber: m.accountNumber,
      instructions: m.instructions || '',
    });
  };

  const saveEdit = async (id: string) => {
    await onUpdateMethod(id, editDraft);
    setEditingId(null);
  };

  const renderMethodGroup = (title: string, subtitle: string, list: PaymentMethodSetting[]) => (
    <section className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3.5">
      <div>
        <h2 className="text-base font-extrabold text-slate-950">{title}</h2>
        <p className="text-xs text-slate-500">{subtitle}</p>
      </div>

      {list.length === 0 ? (
        <p className="text-xs text-slate-500 py-4 text-center border border-dashed border-slate-200 rounded-xl">
          No methods configured yet.
        </p>
      ) : (
        <div className="space-y-3">
          {list.map((m) => {
            const isEditing = editingId === m.id;
            return (
              <div key={m.id} className="rounded-xl border border-slate-200 p-4 space-y-3 bg-slate-50/50">
                {isEditing ? (
                  <div className="space-y-2.5">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <input
                        type="text"
                        aria-label="Method name"
                        value={editDraft.methodName}
                        onChange={(e) => setEditDraft((p) => ({ ...p, methodName: e.target.value }))}
                        placeholder="Method (e.g. CBE)"
                        className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs"
                      />
                      <input
                        type="text"
                        aria-label="Account name"
                        value={editDraft.accountName}
                        onChange={(e) => setEditDraft((p) => ({ ...p, accountName: e.target.value }))}
                        placeholder="Account holder / channel"
                        className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs"
                      />
                      <input
                        type="text"
                        aria-label="Account number"
                        value={editDraft.accountNumber}
                        onChange={(e) => setEditDraft((p) => ({ ...p, accountNumber: e.target.value }))}
                        placeholder="Account number / channel"
                        className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs tabular-nums"
                      />
                    </div>
                    <input
                      type="text"
                      aria-label="Instructions"
                      value={editDraft.instructions}
                      onChange={(e) => setEditDraft((p) => ({ ...p, instructions: e.target.value }))}
                      placeholder="Instructions for customers"
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs"
                    />
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => saveEdit(m.id)}
                        className="h-8 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Save className="w-3.5 h-3.5" />
                        <span>Save</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="h-8 px-3 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                        <span>Cancel</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-1 text-xs">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-extrabold text-slate-950">{m.methodName}</span>
                        <StatusText status={m.isEnabled ? 'active' : 'inactive'} label={m.isEnabled ? 'Enabled' : 'Disabled'} />
                      </div>
                      <p className="text-slate-700">
                        Account Name: <strong>{m.accountName}</strong> · Number / Channel:{' '}
                        <strong className="tabular-nums">{m.accountNumber}</strong>
                      </p>
                      {m.instructions && <p className="text-slate-500">{m.instructions}</p>}
                      <p className="text-[11px] text-slate-400 tabular-nums">Updated: {formatDateTime(m.updatedAt)}</p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => startEdit(m)}
                        className="h-8 px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onUpdateMethod(m.id, { isEnabled: !m.isEnabled })}
                        className={`h-8 px-3 rounded-lg text-xs font-bold cursor-pointer ${
                          m.isEnabled
                            ? 'border border-red-200 bg-red-50 hover:bg-red-100 text-red-800'
                            : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                        }`}
                      >
                        {m.isEnabled ? 'Disable' : 'Enable'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );

  return (
    <div className="space-y-6">
      {/* Add Payment Method */}
      <section className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
        <div className="flex items-center gap-2.5">
          <CreditCard className="w-5 h-5 text-royal-800" />
          <div>
            <h1 className="text-lg font-extrabold text-slate-950">Payment Settings Management</h1>
            <p className="text-xs text-slate-500">
              Manage active deposit accounts and withdrawal methods. Changes sync immediately to customers and record to the Audit Log.
            </p>
          </div>
        </div>

        <form onSubmit={handleAddMethod} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
          <div>
            <label htmlFor="pm-dir" className="block text-xs font-semibold text-slate-700 mb-1">
              Type
            </label>
            <select
              id="pm-dir"
              value={direction}
              onChange={(e) => setDirection(e.target.value as 'deposit' | 'withdrawal')}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs bg-white"
            >
              <option value="deposit">Deposit Account</option>
              <option value="withdrawal">Withdrawal Method</option>
            </select>
          </div>
          <div>
            <label htmlFor="pm-name" className="block text-xs font-semibold text-slate-700 mb-1">
              Method Name
            </label>
            <input
              id="pm-name"
              type="text"
              value={methodName}
              onChange={(e) => setMethodName(e.target.value)}
              placeholder="e.g. Telebirr / CBE"
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs"
            />
          </div>
          <div>
            <label htmlFor="pm-acc-name" className="block text-xs font-semibold text-slate-700 mb-1">
              Account / Channel Name
            </label>
            <input
              id="pm-acc-name"
              type="text"
              value={accountName}
              onChange={(e) => setAccountName(e.target.value)}
              placeholder="ROYAL Treasury"
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs"
            />
          </div>
          <div>
            <label htmlFor="pm-acc-num" className="block text-xs font-semibold text-slate-700 mb-1">
              Account Number / Info
            </label>
            <input
              id="pm-acc-num"
              type="text"
              value={accountNumber}
              onChange={(e) => setAccountNumber(e.target.value)}
              placeholder="1000..."
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs tabular-nums"
            />
          </div>
          <button
            type="submit"
            disabled={creating}
            className="min-h-[38px] px-4 py-2 rounded-xl royal-shiny-gold text-slate-950 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{creating ? 'Adding...' : 'Add Method'}</span>
          </button>
          <div className="sm:col-span-2 lg:col-span-5">
            <input
              type="text"
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              placeholder="Optional customer payment instructions"
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs"
            />
          </div>
        </form>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {renderMethodGroup(
          'Deposit Payment Settings',
          'Shown to customers on the Recharge / Deposit screen.',
          depositMethods
        )}
        {renderMethodGroup(
          'Withdrawal Payment Settings',
          'Allowed payout bank/mobile methods on Security Setup & Withdraw.',
          withdrawalMethods
        )}
      </div>

      {/* Global Limits & Schedule */}
      {cfgState && (
        <section className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
          <h2 className="text-base font-extrabold text-slate-950">Global Limits, Fee &amp; Schedule</h2>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await onSaveConfig(cfgState);
            }}
            className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-6 gap-3 items-end"
          >
            <div>
              <label htmlFor="cfg-min-dep" className="block text-xs font-semibold text-slate-700 mb-1">
                Min Deposit (Br)
              </label>
              <input
                id="cfg-min-dep"
                type="number"
                value={cfgState.minRechargeAmount}
                onChange={(e) => setCfgState({ ...cfgState, minRechargeAmount: Number(e.target.value) })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="cfg-min-w" className="block text-xs font-semibold text-slate-700 mb-1">
                Min Withdraw (Br)
              </label>
              <input
                id="cfg-min-w"
                type="number"
                value={cfgState.minWithdrawalAmount}
                onChange={(e) => setCfgState({ ...cfgState, minWithdrawalAmount: Number(e.target.value) })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="cfg-fee" className="block text-xs font-semibold text-slate-700 mb-1">
                Withdraw Fee (%)
              </label>
              <input
                id="cfg-fee"
                type="number"
                value={Math.round(cfgState.withdrawalFeeRate * 100)}
                onChange={(e) =>
                  setCfgState({ ...cfgState, withdrawalFeeRate: Math.max(0, Number(e.target.value)) / 100 })
                }
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="cfg-start" className="block text-xs font-semibold text-slate-700 mb-1">
                Open Hour (0–23)
              </label>
              <input
                id="cfg-start"
                type="number"
                min={0}
                max={23}
                value={cfgState.withdrawalWindowStartHour}
                onChange={(e) =>
                  setCfgState({ ...cfgState, withdrawalWindowStartHour: Number(e.target.value) })
                }
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="cfg-end" className="block text-xs font-semibold text-slate-700 mb-1">
                Close Hour (0–23)
              </label>
              <input
                id="cfg-end"
                type="number"
                min={0}
                max={23}
                value={cfgState.withdrawalWindowEndHour}
                onChange={(e) =>
                  setCfgState({ ...cfgState, withdrawalWindowEndHour: Number(e.target.value) })
                }
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs tabular-nums"
              />
            </div>
            <button
              type="submit"
              className="min-h-[38px] px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold cursor-pointer"
            >
              Save Settings
            </button>
          </form>
        </section>
      )}
    </div>
  );
}
