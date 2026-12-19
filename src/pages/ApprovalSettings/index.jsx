import React, { useCallback, useEffect, useState } from 'react';
import { toast } from 'react-toastify';
import InfoModal from '../../components/InfoModal';
import RuleEditor, { UpdateResult, departmentLabel } from './RuleEditor';
import ApproversTab from './ApproversTab';
import { getApprovalSettings, importCurrentSetup, errorMessage } from '../../services/approvalSettingsService';

const TABS = ['Departments', 'Level 2', 'Approvers'];

const INSTRUCTIONS = [
  {
    heading: 'How requests are routed',
    items: [
      'A new request goes to its department\'s approvers (step 1) and to the company-wide Level 2 reviewers (step 2). In these two steps everyone listed must approve.',
      'A department can have up to 4 extra steps after step 2 (6 in total). They run in order, and in each one a single approval from anyone listed is enough.',
      'A department not set here uses role-based routing: the managers of that department. The Level 2 list defaults to HR and internal audit.',
      'Only people who already have approval rights can be picked. Approvers on leave are skipped automatically.',
      'If a department ends up with nobody, its requests go to the company-wide fallback, so nothing gets stuck.',
    ],
  },
  {
    heading: 'Changing a rule',
    items: [
      'Saving updates the open requests the rule covers. Approvals already given are kept and nobody is asked twice.',
      'A request whose approvers have all already approved it keeps its chain and is listed after saving.',
      '"Import current setup" saves today\'s role-based routing as rules for every department not set yet, so you can edit from there. Nothing changes for open requests.',
      'Exceptions stop a request from going to someone with a given role, e.g. a Waste Management Manager\'s request never goes to the Facility Manager.',
    ],
  },
  {
    heading: 'Approvers tab',
    items: [
      'Shows how many open requests wait on each approver.',
      '"Reassign" moves someone\'s pending approvals to another person (for example while they are away). It does not change department rules.',
    ],
  },
];

export default function ApprovalSettingsPage() {
  const [tab, setTab] = useState('Departments');
  const [settings, setSettings] = useState(null);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState(null);
  const [lastResult, setLastResult] = useState(null);
  const [importing, setImporting] = useState(false);
  const [showInfo, setShowInfo] = useState(false);
  const [version, setVersion] = useState(0); // remounts the editor with fresh data after a save

  const load = useCallback(async () => {
    setError('');
    try {
      const data = await getApprovalSettings();
      setSettings(data);
      setSelected((current) => current || data?.departments?.[0]?.department || null);
      setVersion((v) => v + 1);
    } catch (err) {
      setError(errorMessage(err, 'Could not load approval settings'));
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const onSaved = (openRequests) => {
    setLastResult(openRequests);
    load();
  };

  const runImport = async () => {
    setImporting(true);
    try {
      const { created = [] } = (await importCurrentSetup()) || {};
      toast.success(created.length ? `Saved current routing for ${created.length} rule(s)` : 'Everything was already set');
      load();
    } catch (err) {
      toast.error(errorMessage(err, 'Could not import'));
    } finally {
      setImporting(false);
    }
  };

  const departments = settings?.departments || [];
  const current = departments.find((d) => d.department === selected);
  const notSet = departments.filter((d) => !d.hasRule).length + (settings && !settings.level2.hasRule ? 1 : 0);

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6 mt-16">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-800">Approval settings</h1>
          <p className="text-sm text-gray-500 mt-1">Who approves purchase requests, for each department and company-wide</p>
        </div>
        <div className="flex items-center gap-2">
          {notSet > 0 && (
            <button
              type="button"
              onClick={runImport}
              disabled={importing}
              className="rounded-md border border-blue-300 px-3 py-1.5 text-sm text-blue-700 hover:bg-blue-50 disabled:opacity-50"
            >
              {importing ? 'Importing…' : 'Import current setup'}
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowInfo(true)}
            className="flex-shrink-0 w-8 h-8 rounded-full border-2 border-blue-300 text-blue-500 hover:bg-blue-50 hover:border-blue-400 transition flex items-center justify-center text-sm font-bold"
            aria-label="How to use this page"
          >
            i
          </button>
        </div>
      </div>

      {showInfo && <InfoModal title="How approval settings work" sections={INSTRUCTIONS} onClose={() => setShowInfo(false)} />}

      <div className="border-b border-gray-200">
        <nav className="flex gap-1" role="tablist">
          {TABS.map((t) => (
            <button
              key={t}
              role="tab"
              aria-selected={tab === t}
              onClick={() => setTab(t)}
              className={`px-5 py-2.5 text-sm font-medium transition border-b-2 -mb-px ${
                tab === t ? 'border-blue-600 text-blue-600' : 'border-transparent text-gray-500 hover:text-gray-700'
              }`}
            >
              {t}
            </button>
          ))}
        </nav>
      </div>

      {lastResult && tab !== 'Approvers' && <UpdateResult result={lastResult} title="Open requests updated" />}
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      {!settings && !error && tab !== 'Approvers' && <p className="text-sm text-gray-500">Loading…</p>}

      {settings && tab === 'Departments' && (
        <div className="grid gap-6 md:grid-cols-[280px_1fr]">
          <ul aria-label="Departments" className="space-y-1">
            {departments.map((d) => (
              <li key={d.department}>
                <button
                  type="button"
                  onClick={() => { setSelected(d.department); setLastResult(null); }}
                  aria-current={d.department === selected ? 'true' : undefined}
                  className={`w-full rounded-lg border px-3 py-2 text-left text-sm transition ${
                    d.department === selected ? 'border-blue-400 bg-blue-50' : 'border-gray-200 hover:bg-gray-50'
                  }`}
                >
                  <span className="flex items-center justify-between gap-2">
                    <span className="font-medium text-gray-800">{departmentLabel(d.department)}</span>
                    {d.warnings.length > 0 && (
                      <span className="rounded-full bg-amber-100 px-2 text-xs text-amber-700" title={d.warnings.join('\n')}>
                        {d.warnings.length} warning{d.warnings.length > 1 ? 's' : ''}
                      </span>
                    )}
                  </span>
                  <span className="block text-xs text-gray-500">
                    {d.approvers.length} approver(s) · {d.openRequests} open · {d.hasRule ? 'set here' : 'role-based'}
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <div className="rounded-xl border border-gray-200 bg-white p-5">
            {current ? (
              <RuleEditor
                key={`${current.department}-${version}`}
                department={current.department}
                view={current}
                roles={settings.roles}
                openRequests={current.openRequests}
                onSaved={onSaved}
              />
            ) : (
              <p className="text-sm text-gray-500">Pick a department.</p>
            )}
          </div>
        </div>
      )}

      {settings && tab === 'Level 2' && (
        <div className="rounded-xl border border-gray-200 bg-white p-5 max-w-3xl">
          <RuleEditor key={`level2-${version}`} isLevel2 view={settings.level2} onSaved={onSaved} />
        </div>
      )}

      {tab === 'Approvers' && <ApproversTab />}
    </div>
  );
}
